// Réplica en JS de las funciones SECURITY DEFINER de
// supabase/migrations/0001_init.sql, para que el modo demo (sin backend
// real) tenga exactamente las mismas reglas de negocio.
import { store, uid, nowIso, applyCreditTx, type MockRow } from "./store";
import { creditosRonda, type ClubAcceso, type ClubNivel } from "@/lib/niveles";

const hoyMx = () => new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

const esPrueba = (id: unknown) => !!store.profiles.find((p) => p.id === id)?.es_prueba;
const suspendido = (id: unknown) => {
  const p = store.profiles.find((x) => x.id === id);
  return !!p && ((!!p.suspendido_hasta && new Date(p.suspendido_hasta as string) > new Date()) || !!p.dado_de_baja_at);
};

function reglasClub(clubId: unknown) {
  return store.clubs.find((c) => c.id === clubId) as
    | { costo_creditos?: number; acceso?: ClubAcceso; nivel?: ClubNivel }
    | undefined;
}

type RpcResult = { data?: MockRow; error?: string };

function findRequest(id: string) {
  return store.requests.find((r) => r.id === id);
}

function findOffer(id: string) {
  return store.tee_time_offers.find((o) => o.id === id);
}

export function create_join_request(
  currentUserId: string,
  args: { p_offer_id: string; p_fecha?: string; p_hora?: string },
): RpcResult {
  if (suspendido(currentUserId)) return { error: "Tu cuenta está suspendida y por ahora no puedes solicitar rondas." };
  const prueba = esPrueba(currentUserId);
  const offer = findOffer(args.p_offer_id);
  if (!offer) return { error: "Oferta no encontrada" };
  if (offer.host_id === currentUserId) {
    return { error: "No puedes solicitar unirte a tu propia oferta" };
  }
  // Regla 0020: primero hay que publicar una ronda propia (activa o cerrada).
  const yaPublico = store.tee_time_offers.some(
    (o) => o.host_id === currentUserId && ["activa", "cerrada"].includes(o.estado as string),
  );
  if (!yaPublico && !prueba) return { error: "Para usar tus créditos primero publica una ronda en tu club." };
  if (offer.estado !== "activa") return { error: "Esta oferta ya no está activa" };
  if (!prueba && (offer.pases_confirmados as number) >= (offer.pases_disponibles as number)) {
    return { error: "No quedan pases disponibles en esta oferta" };
  }
  const activeExisting = store.requests.find(
    (r) =>
      r.offer_id === args.p_offer_id &&
      r.guest_id === currentUserId &&
      ["pendiente", "contrapropuesta", "aprobado", "jugado"].includes(r.estado as string),
  );
  if (activeExisting) return { error: "Ya tienes una solicitud activa para esta oferta" };

  // Regla 0028: en ofertas sin fecha y hora fijas, el invitado propone.
  let fecha = offer.fecha as string | null;
  let hora = offer.hora as string | null;
  if (offer.fecha_flexible || !fecha || !hora) {
    if (!args.p_fecha || !args.p_hora) return { error: "Propón la fecha y la hora en que te gustaría jugar." };
    if (args.p_fecha < hoyMx()) return { error: "La fecha propuesta ya pasó." };
    fecha = args.p_fecha;
    hora = args.p_hora;
  }
  const { invitado: costo, anfitrion: paraAnfitrion } = creditosRonda(reglasClub(offer.club_id), fecha, hora);

  const profile = store.profiles.find((p) => p.id === currentUserId);
  if (!profile || (!prueba && (profile.creditos_balance as number) < costo)) {
    return { error: `No tienes créditos suficientes para solicitar esta ronda (cuesta ${costo} créditos)` };
  }

  const request: MockRow = {
    id: uid("req"),
    offer_id: args.p_offer_id,
    guest_id: currentUserId,
    estado: "pendiente",
    creditos_cobrados: costo,
    creditos_anfitrion: paraAnfitrion,
    fecha,
    hora,
    opciones: null,
    cancelado_at: null,
    cancelado_por: null,
    cancelacion_tardia: false,
    created_at: nowIso(),
    aprobado_at: null,
    jugado_at: null,
  };
  store.requests.push(request);
  return { data: request };
}

export function approve_request(currentUserId: string, args: { p_request_id: string }): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Solicitud no encontrada" };
  const offer = findOffer(request.offer_id as string)!;
  if (offer.host_id !== currentUserId) {
    return { error: "Solo el anfitrión puede aprobar esta solicitud" };
  }
  if (request.estado !== "pendiente") return { error: "Esta solicitud ya fue procesada" };
  const prueba = esPrueba(request.guest_id);
  if (!prueba && (offer.pases_confirmados as number) >= (offer.pases_disponibles as number)) {
    return { error: "No quedan pases disponibles en esta oferta" };
  }

  request.estado = "aprobado";
  request.aprobado_at = nowIso();
  // Regla 0031: el usuario de prueba no ocupa pases.
  if (!prueba) {
    offer.pases_confirmados = (offer.pases_confirmados as number) + 1;
    if ((offer.pases_confirmados as number) >= (offer.pases_disponibles as number)) {
      offer.estado = "cerrada";
    }
  }
  return { data: request };
}

export function reject_request(currentUserId: string, args: { p_request_id: string }): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Solicitud no encontrada" };
  const offer = findOffer(request.offer_id as string)!;
  if (offer.host_id !== currentUserId) {
    return { error: "Solo el anfitrión puede rechazar esta solicitud" };
  }
  if (request.estado !== "pendiente") return { error: "Esta solicitud ya fue procesada" };

  request.estado = "rechazado";
  return { data: request };
}

export function mark_request_played(currentUserId: string, args: { p_request_id: string }): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Solicitud no encontrada" };
  const offer = findOffer(request.offer_id as string)!;
  if (offer.host_id !== currentUserId) {
    return { error: "Solo el anfitrión puede marcar la ronda como jugada" };
  }
  if (request.estado !== "aprobado") {
    return { error: "Solo se puede marcar como jugada una solicitud aprobada" };
  }
  const fechaRonda = (request.fecha as string | null) ?? (offer.fecha_flexible ? null : (offer.fecha as string | null));
  if (fechaRonda && fechaRonda > hoyMx()) {
    return { error: "Aún no es la fecha de la ronda" };
  }

  request.estado = "jugado";
  request.jugado_at = nowIso();
  // Regla 0031: las rondas con el usuario de prueba no mueven créditos.
  if (esPrueba(request.guest_id) || esPrueba(offer.host_id)) return { data: request };

  const creditos = request.creditos_cobrados as number;
  applyCreditTx({
    id: uid("tx"),
    user_id: request.guest_id as string,
    tipo: "gastado",
    monto: -creditos,
    referencia: request.id as string,
    nota: "Ronda jugada",
    created_at: nowIso(),
  });
  applyCreditTx({
    id: uid("tx"),
    user_id: offer.host_id as string,
    tipo: "ganado",
    monto: (request.creditos_anfitrion as number | null | undefined) ?? creditos,
    referencia: request.id as string,
    nota: "Ronda jugada como anfitrión",
    created_at: nowIso(),
  });

  // Quien invitó a alguno de los dos gana créditos la primera vez que esa
  // persona juega una ronda (réplica de la regla de 0012_invitaciones_referidos).
  const recompensa = Number(
    store.app_settings.find((a) => a.key === "recompensa_referido")?.value ?? 1,
  );
  if (recompensa > 0) {
    for (const userId of [request.guest_id as string, offer.host_id as string]) {
      const perfil = store.profiles.find((p) => p.id === userId);
      if (perfil?.invitado_por && !perfil.referido_pagado) {
        applyCreditTx({
          id: uid("tx"),
          user_id: perfil.invitado_por as string,
          tipo: "referido",
          monto: recompensa,
          referencia: request.id as string,
          nota: `Recomendaste a ${perfil.nombre} y ya jugó su primera ronda`,
          created_at: nowIso(),
        });
        perfil.referido_pagado = true;
      }
    }
  }

  return { data: request };
}

// Réplicas de proponer_fechas, elegir_fecha y cancel_request (0028).
export function proponer_fechas(
  currentUserId: string,
  args: { p_request_id: string; p_fecha1: string; p_hora1: string; p_fecha2: string; p_hora2: string },
): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Solicitud no encontrada" };
  const offer = findOffer(request.offer_id as string)!;
  if (offer.host_id !== currentUserId) return { error: "Solo el anfitrión puede proponer otras fechas" };
  if (request.estado !== "pendiente") return { error: "Esta solicitud ya fue procesada" };
  if (!args.p_fecha1 || !args.p_hora1 || !args.p_fecha2 || !args.p_hora2) {
    return { error: "Propón dos fechas con su hora." };
  }
  if (args.p_fecha1 < hoyMx() || args.p_fecha2 < hoyMx()) {
    return { error: "Las fechas propuestas no pueden haber pasado." };
  }
  if (args.p_fecha1 === args.p_fecha2 && args.p_hora1 === args.p_hora2) return { error: "Las dos opciones son iguales." };
  request.estado = "contrapropuesta";
  request.opciones = [
    { fecha: args.p_fecha1, hora: args.p_hora1.slice(0, 5) },
    { fecha: args.p_fecha2, hora: args.p_hora2.slice(0, 5) },
  ];
  return { data: request };
}

export function elegir_fecha(currentUserId: string, args: { p_request_id: string; p_opcion: number }): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Solicitud no encontrada" };
  if (request.guest_id !== currentUserId) return { error: "Solo el invitado puede elegir la fecha" };
  if (request.estado !== "contrapropuesta") return { error: "Esta solicitud no tiene fechas por elegir" };
  const opciones = request.opciones as { fecha: string; hora: string }[] | null;
  const elegida = opciones?.[Number(args.p_opcion) - 1];
  if (!elegida) return { error: "Opción no válida" };
  if (elegida.fecha < hoyMx()) return { error: "Esa fecha ya pasó. Cancela y vuelve a solicitar con otra fecha." };
  const offer = findOffer(request.offer_id as string)!;
  if ((offer.pases_confirmados as number) >= (offer.pases_disponibles as number)) {
    return { error: "Ya no quedan pases disponibles en esta oferta" };
  }
  const { invitado, anfitrion } = creditosRonda(reglasClub(offer.club_id), elegida.fecha, elegida.hora);
  const profile = store.profiles.find((p) => p.id === currentUserId);
  if (!profile || (profile.creditos_balance as number) < invitado) {
    return { error: `No tienes créditos suficientes para esa fecha (cuesta ${invitado} créditos)` };
  }
  Object.assign(request, {
    estado: "aprobado",
    aprobado_at: nowIso(),
    fecha: elegida.fecha,
    hora: elegida.hora,
    creditos_cobrados: invitado,
    creditos_anfitrion: anfitrion,
  });
  offer.pases_confirmados = (offer.pases_confirmados as number) + 1;
  if ((offer.pases_confirmados as number) >= (offer.pases_disponibles as number)) offer.estado = "cerrada";
  return { data: request };
}

// Réplica de la 0029: el anfitrión cancela o cambia el horario de su ronda
// mientras nadie la haya pedido.
function ofertaTieneSolicitudes(offerId: string) {
  return store.requests.some(
    (r) => r.offer_id === offerId && ["pendiente", "contrapropuesta", "aprobado", "jugado"].includes(r.estado as string),
  );
}

export function cancelar_oferta(currentUserId: string, args: { p_offer_id: string }): RpcResult {
  const offer = findOffer(args.p_offer_id);
  if (!offer) return { error: "Oferta no encontrada" };
  if (offer.host_id !== currentUserId) return { error: "Solo el anfitrión puede cancelar esta ronda" };
  if (offer.estado !== "activa") return { error: "Esta ronda ya no está activa" };
  if (ofertaTieneSolicitudes(offer.id as string)) {
    return { error: "Esta ronda ya tiene solicitudes: primero respóndelas o cancélalas desde Mis rondas." };
  }
  offer.estado = "cancelada";
  return { data: offer };
}

export function cambiar_horario_oferta(
  currentUserId: string,
  args: { p_offer_id: string; p_fecha: string; p_hora: string },
): RpcResult {
  const offer = findOffer(args.p_offer_id);
  if (!offer) return { error: "Oferta no encontrada" };
  if (offer.host_id !== currentUserId) return { error: "Solo el anfitrión puede cambiar esta ronda" };
  if (offer.estado !== "activa") return { error: "Esta ronda ya no está activa" };
  if (offer.fecha_flexible) return { error: "Esta ronda tiene fecha flexible: la fecha se acuerda con cada invitado." };
  if (ofertaTieneSolicitudes(offer.id as string)) {
    return { error: "Esta ronda ya tiene solicitudes: ya no se puede cambiar el horario." };
  }
  if (!args.p_fecha || !args.p_hora) return { error: "Elige fecha y hora." };
  if (args.p_fecha < hoyMx()) return { error: "La fecha no puede ser anterior a hoy." };
  offer.fecha = args.p_fecha;
  offer.hora = args.p_hora.slice(0, 5);
  return { data: offer };
}

export function cancel_request(currentUserId: string, args: { p_request_id: string }): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Solicitud no encontrada" };
  const offer = findOffer(request.offer_id as string)!;
  const esInvitado = request.guest_id === currentUserId;
  if (!esInvitado && offer.host_id !== currentUserId) return { error: "No puedes cancelar esta solicitud" };

  let tardia = false;
  if (["pendiente", "contrapropuesta"].includes(request.estado as string)) {
    if (!esInvitado) return { error: "Para no aceptar una solicitud usa Rechazar" };
  } else if (request.estado === "aprobado") {
    const fecha = (request.fecha as string | null) ?? (offer.fecha_flexible ? null : (offer.fecha as string | null));
    const hora = ((request.hora as string | null) ?? (offer.fecha_flexible ? null : (offer.hora as string | null)) ?? "07:00").slice(0, 5);
    const inicio = fecha ? new Date(`${fecha}T${hora}:00-06:00`).getTime() : null;
    if (esInvitado && inicio !== null && inicio < Date.now()) {
      return { error: "La ronda ya pasó; ya no se puede cancelar" };
    }
    tardia = esInvitado && inicio !== null && inicio - Date.now() < 24 * 60 * 60 * 1000;
    offer.pases_confirmados = Math.max((offer.pases_confirmados as number) - 1, 0);
    if (offer.estado === "cerrada") offer.estado = "activa";
    if (tardia && !esPrueba(request.guest_id) && !esPrueba(offer.host_id)) {
      const creditos = request.creditos_cobrados as number;
      applyCreditTx({
        id: uid("tx"),
        user_id: request.guest_id as string,
        tipo: "gastado",
        monto: -creditos,
        referencia: request.id as string,
        nota: "Cancelaste con menos de 24 h",
        created_at: nowIso(),
      });
      applyCreditTx({
        id: uid("tx"),
        user_id: offer.host_id as string,
        tipo: "ganado",
        monto: (request.creditos_anfitrion as number | null | undefined) ?? creditos,
        referencia: request.id as string,
        nota: "Tu invitado canceló con menos de 24 h",
        created_at: nowIso(),
      });
    }
  } else {
    return { error: "Esta solicitud ya no se puede cancelar" };
  }
  Object.assign(request, {
    estado: "cancelado",
    cancelado_at: nowIso(),
    cancelado_por: esInvitado ? "invitado" : "anfitrion",
    cancelacion_tardia: tardia,
  });
  if (tardia) {
    const falta: MockRow = {
      id: uid("falta"), user_id: request.guest_id, request_id: request.id, tipo: "cancelacion_tardia",
      origen: "automatica", reportado_por: null, descripcion: "Canceló con menos de 24 horas",
      estado: "pendiente", grave: false, created_at: nowIso(),
    };
    store.faltas.push(falta);
    aplicarFalta(falta, false, null, null);
  }
  return { data: request };
}

// ── Faltas (0031) ───────────────────────────────────────────────────────
const MES_MS = 30 * 24 * 60 * 60 * 1000;

function aplicarFalta(falta: MockRow, grave: boolean, admin: string | null, nota: string | null) {
  const vigentes = store.faltas.filter(
    (f) =>
      f.user_id === falta.user_id && f.id !== falta.id && ["confirmada", "apelada"].includes(f.estado as string) &&
      !!f.vence_at && new Date(f.vence_at as string) > new Date(),
  ).length;
  const nivel = vigentes + 1;
  const consecuencia = grave ? "baja" : nivel === 1 ? "aviso" : nivel === 2 ? "suspension" : "revision";
  Object.assign(falta, {
    estado: "confirmada", grave, nivel, consecuencia, confirmada_at: nowIso(),
    vence_at: new Date(Date.now() + (nivel === 1 ? 6 : 12) * MES_MS).toISOString(),
    resuelta_por: admin, nota_admin: nota?.trim() || null,
  });
  const perfil = store.profiles.find((p) => p.id === falta.user_id);
  if (perfil) {
    if (consecuencia === "suspension") perfil.suspendido_hasta = new Date(Date.now() + MES_MS).toISOString();
    if (consecuencia === "revision") perfil.en_revision = true;
    if (consecuencia === "baja") perfil.dado_de_baja_at = nowIso();
  }
  return falta;
}

const esAdmin = (id: string) => !!store.profiles.find((p) => p.id === id)?.is_admin;

export function reportar_falta(
  currentUserId: string,
  args: { p_request_id: string; p_tipo: string; p_descripcion: string },
): RpcResult {
  const request = findRequest(args.p_request_id);
  if (!request) return { error: "Ronda no encontrada" };
  const offer = findOffer(request.offer_id as string)!;
  if (!["aprobado", "jugado", "cancelado"].includes(request.estado as string)) {
    return { error: "Solo se pueden reportar rondas confirmadas, jugadas o canceladas" };
  }
  const reportado =
    currentUserId === request.guest_id ? offer.host_id : currentUserId === offer.host_id ? request.guest_id : null;
  if (!reportado) return { error: "Solo los participantes de la ronda pueden reportar" };
  if (!args.p_descripcion?.trim()) return { error: "Cuéntanos qué pasó." };
  const repetida = store.faltas.some(
    (f) => f.request_id === request.id && f.tipo === args.p_tipo && f.reportado_por === currentUserId,
  );
  if (repetida) return { error: "Ya reportaste esta falta para esta ronda" };
  const falta: MockRow = {
    id: uid("falta"), user_id: reportado, request_id: request.id, tipo: args.p_tipo, origen: "reporte",
    reportado_por: currentUserId, descripcion: args.p_descripcion.trim(), estado: "pendiente", grave: false,
    created_at: nowIso(),
  };
  store.faltas.push(falta);
  return { data: falta };
}

export function admin_resolver_falta(
  currentUserId: string,
  args: { p_falta_id: string; p_confirmar: boolean; p_grave?: boolean; p_nota?: string | null },
): RpcResult {
  if (!esAdmin(currentUserId)) return { error: "Solo administradores" };
  const falta = store.faltas.find((f) => f.id === args.p_falta_id);
  if (!falta) return { error: "Falta no encontrada" };
  if (falta.estado !== "pendiente") return { error: "Esta falta ya fue resuelta" };
  if (args.p_confirmar) return { data: aplicarFalta(falta, !!args.p_grave, currentUserId, args.p_nota ?? null) };
  Object.assign(falta, { estado: "descartada", resuelta_por: currentUserId, nota_admin: args.p_nota?.trim() || null });
  return { data: falta };
}

export function apelar_falta(currentUserId: string, args: { p_falta_id: string; p_texto: string }): RpcResult {
  const falta = store.faltas.find((f) => f.id === args.p_falta_id);
  if (!falta || falta.user_id !== currentUserId) return { error: "Falta no encontrada" };
  if (falta.estado !== "confirmada") return { error: "Esta falta no se puede apelar" };
  if (Date.now() - new Date(falta.confirmada_at as string).getTime() > 14 * 24 * 60 * 60 * 1000) {
    return { error: "El plazo de 14 días para apelar ya terminó" };
  }
  if (!args.p_texto?.trim()) return { error: "Explica por qué apelas." };
  Object.assign(falta, { estado: "apelada", apelacion: args.p_texto.trim(), apelada_at: nowIso() });
  return { data: falta };
}

export function admin_resolver_apelacion(
  currentUserId: string,
  args: { p_falta_id: string; p_aceptar: boolean; p_nota?: string | null },
): RpcResult {
  if (!esAdmin(currentUserId)) return { error: "Solo administradores" };
  const falta = store.faltas.find((f) => f.id === args.p_falta_id);
  if (!falta || falta.estado !== "apelada") return { error: "No hay apelación pendiente" };
  falta.estado = args.p_aceptar ? "anulada" : "confirmada";
  if (args.p_nota?.trim()) falta.nota_admin = args.p_nota.trim();
  const perfil = store.profiles.find((p) => p.id === falta.user_id);
  if (args.p_aceptar && perfil) {
    if (falta.consecuencia === "suspension") perfil.suspendido_hasta = null;
    if (falta.consecuencia === "revision") perfil.en_revision = false;
    if (falta.consecuencia === "baja") perfil.dado_de_baja_at = null;
  }
  return { data: falta };
}

// Réplica de validar_codigo_invitacion (0012): también se llama sin sesión.
export function validarCodigo(codigoRaw: string) {
  const codigo = String(codigoRaw ?? "").trim().toUpperCase();
  const row = store.codigos_invitacion.find((c) => c.codigo === codigo);
  const agotado =
    row && row.usos_maximos != null && (row.usos as number) >= (row.usos_maximos as number);
  if (!row || !row.activo || agotado) return [{ valido: false, invitador: null }];
  const dueno = store.profiles.find((p) => p.id === row.owner_id);
  return [{ valido: true, invitador: (dueno?.nombre as string) ?? null }];
}

export const RPC_FUNCTIONS: Record<
  string,
  (currentUserId: string, args: Record<string, string>) => RpcResult
> = {
  create_join_request: create_join_request as (
    currentUserId: string,
    args: Record<string, string>,
  ) => RpcResult,
  approve_request: approve_request as (currentUserId: string, args: Record<string, string>) => RpcResult,
  reject_request: reject_request as (currentUserId: string, args: Record<string, string>) => RpcResult,
  mark_request_played: mark_request_played as (
    currentUserId: string,
    args: Record<string, string>,
  ) => RpcResult,
  proponer_fechas: proponer_fechas as (currentUserId: string, args: Record<string, string>) => RpcResult,
  elegir_fecha: elegir_fecha as unknown as (currentUserId: string, args: Record<string, string>) => RpcResult,
  cancel_request: cancel_request as (currentUserId: string, args: Record<string, string>) => RpcResult,
  cancelar_oferta: cancelar_oferta as (currentUserId: string, args: Record<string, string>) => RpcResult,
  cambiar_horario_oferta: cambiar_horario_oferta as (currentUserId: string, args: Record<string, string>) => RpcResult,
  reportar_falta: reportar_falta as (currentUserId: string, args: Record<string, string>) => RpcResult,
  apelar_falta: apelar_falta as (currentUserId: string, args: Record<string, string>) => RpcResult,
  admin_resolver_falta: admin_resolver_falta as unknown as (currentUserId: string, args: Record<string, string>) => RpcResult,
  admin_resolver_apelacion: admin_resolver_apelacion as unknown as (
    currentUserId: string,
    args: Record<string, string>,
  ) => RpcResult,
};

// Despacho común para cualquier cliente mock (con cookies en la app, o fijo
// a un usuario en la simulación automática).
export async function mockRpc(
  currentUserId: string | null,
  name: string,
  args: Record<string, string>,
) {
  if (name === "validar_codigo_invitacion") {
    return { data: validarCodigo(args.p_codigo), error: null };
  }
  if (name === "solicitar_invitacion") {
    const nombre = String(args.p_nombre ?? "").trim();
    const email = String(args.p_email ?? "").trim().toLowerCase();
    if (!nombre) return { data: null, error: { message: "Escribe tu nombre." } };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { data: null, error: { message: "Escribe un correo válido." } };
    }
    if (store.authUsers.some((u) => u.email.toLowerCase() === email)) return { data: "ya_registrado", error: null };
    const datos = {
      nombre,
      telefono: args.p_telefono || null,
      club: args.p_club || null,
      mensaje: args.p_mensaje || null,
      updated_at: nowIso(),
    };
    const existente = store.lista_espera.find(
      (r) => String(r.email).toLowerCase() === email && r.estado === "pendiente",
    );
    if (existente) {
      Object.assign(existente, datos);
      return { data: "actualizado", error: null };
    }
    store.lista_espera.push({
      id: uid("espera"),
      email,
      estado: "pendiente",
      codigo: null,
      created_at: nowIso(),
      ...datos,
    });
    return { data: "nuevo", error: null };
  }
  if (!currentUserId) return { data: null, error: { message: "No autenticado" } };
  if (name === "admin_listar_usuarios") {
    const yo = store.profiles.find((p) => p.id === currentUserId);
    if (!yo?.is_admin) return { data: null, error: { message: "Solo administradores" } };
    const data = store.profiles.map((p) => {
      const auth = store.authUsers.find((u) => u.id === p.id);
      return {
        id: p.id,
        nombre: p.nombre,
        email: auth?.email ?? "",
        telefono: store.profile_contacts.find((c) => c.user_id === p.id)?.telefono ?? null,
        club: store.clubs.find((c) => c.id === p.club_id)?.nombre ?? null,
        creditos: p.creditos_balance,
        is_admin: p.is_admin,
        codigo_usado: p.codigo_usado ?? null,
        invitado_por: store.profiles.find((x) => x.id === p.invitado_por)?.nombre ?? null,
        rondas_publicadas: store.tee_time_offers.filter((o) => o.host_id === p.id).length,
        solicitudes: store.requests.filter((r) => r.guest_id === p.id).length,
        registrado: p.created_at,
        ultimo_acceso: null,
      };
    });
    return { data, error: null };
  }
  const fn = RPC_FUNCTIONS[name];
  if (!fn) return { data: null, error: { message: `RPC ${name} no implementada en modo demo` } };
  const result = fn(currentUserId, args);
  if (result.error) return { data: null, error: { message: result.error } };
  return { data: result.data, error: null };
}
