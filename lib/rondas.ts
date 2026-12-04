// Fecha de una ronda y avisos por correo del flujo de solicitud (0028):
// solicitud nueva → (contrapropuesta de 2 fechas) → confirmada → cancelada.
//
// Los avisos son "best-effort": quien los llama los envuelve en try/catch
// para que un correo que falla no deshaga la acción que ya se guardó.
import { formatFecha, formatHora, formatMoneda, mapsUrl } from "@/lib/utils";
import {
  sendEmail,
  nuevaSolicitudEmailHtml,
  contrapropuestaEmailHtml,
  solicitudAprobadaEmailHtml,
  cancelacionEmailHtml,
  fechaElegidaEmailHtml,
  googleCalendarLink,
} from "@/lib/email";
import { sinCorreos } from "@/lib/correos/excluidos";
import { formatCreditos } from "@/lib/niveles";
import { getSiteUrl } from "@/lib/site";

type ConFecha = { fecha?: string | null; hora?: string | null };
type OfertaFecha = { fecha: string | null; hora: string | null; fecha_flexible: boolean };

/** Fecha y hora en que se juega: la de la solicitud (0028) o la de la oferta. */
export function fechaDeRonda(req: ConFecha | null | undefined, offer: OfertaFecha | null | undefined) {
  if (req?.fecha) return { fecha: req.fecha, hora: req.hora ?? offer?.hora ?? null };
  if (offer && !offer.fecha_flexible && offer.fecha) return { fecha: offer.fecha, hora: offer.hora };
  return { fecha: null, hora: null };
}

export function fechaHoraLabel(fecha: string | null | undefined, hora: string | null | undefined) {
  if (!fecha) return "Fecha a coordinar";
  return hora ? `${formatFecha(fecha)} · ${formatHora(hora)}` : formatFecha(fecha);
}

/** ¿Faltan menos de 24 h para la ronda? (hora del centro de México, UTC-6) */
export function faltanMenosDe24h(fecha: string | null, hora: string | null) {
  if (!fecha) return false;
  const inicio = new Date(`${fecha}T${(hora ?? "07:00").slice(0, 5)}:00-06:00`).getTime();
  return inicio - Date.now() < 24 * 60 * 60 * 1000;
}

type Datos = {
  request: {
    id: string;
    guest_id: string;
    estado: string;
    fecha: string | null;
    hora: string | null;
    opciones: { fecha: string; hora: string }[] | null;
    creditos_cobrados: number;
    creditos_anfitrion: number | null;
    cancelado_por: string | null;
    cancelacion_tardia: boolean;
  };
  offer: OfertaFecha & {
    id: string;
    host_id: string;
    nota: string | null;
    costo_estimado: number | null;
    clubs: { nombre: string; direccion: string | null; latitud: number | null; longitud: number | null } | null;
  };
  nombres: Map<string, string>;
  admin: Awaited<ReturnType<typeof clienteAdmin>>;
};

async function clienteAdmin() {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  return createAdminClient();
}

async function cargar(requestId: string): Promise<Datos | null> {
  const admin = await clienteAdmin();
  const { data } = await admin
    .from("requests")
    .select(
      "id, guest_id, estado, fecha, hora, opciones, creditos_cobrados, creditos_anfitrion, cancelado_por, cancelacion_tardia, tee_time_offers(id, host_id, fecha, hora, fecha_flexible, nota, costo_estimado, clubs(nombre, direccion, latitud, longitud))",
    )
    .eq("id", requestId)
    .single();
  if (!data) return null;
  const { tee_time_offers: offer, ...request } = data as unknown as Datos["request"] & {
    tee_time_offers: Datos["offer"] | null;
  };
  if (!offer) return null;
  const { data: perfiles } = await admin
    .from("profiles")
    .select("id, nombre")
    .in("id", [request.guest_id, offer.host_id]);
  const nombres = new Map((perfiles ?? []).map((p) => [p.id as string, p.nombre as string]));
  return { request, offer, nombres, admin };
}

async function correoDe(admin: Datos["admin"], userId: string) {
  if (sinCorreos(userId)) return null;
  const { data } = await admin.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

/** Al anfitrión: alguien solicitó su ronda (con la fecha que propone). */
export async function avisarNuevaSolicitud(requestId: string) {
  const d = await cargar(requestId);
  if (!d) return;
  const to = await correoDe(d.admin, d.offer.host_id);
  if (!to) return;
  const sitio = await getSiteUrl();
  const { fecha, hora } = fechaDeRonda(d.request, d.offer);
  const club = d.offer.clubs?.nombre ?? "tu club";
  await sendEmail({
    to,
    subject: `Nueva solicitud para tu ronda en ${club}`,
    html: nuevaSolicitudEmailHtml({
      hostNombre: d.nombres.get(d.offer.host_id) ?? "",
      guestNombre: d.nombres.get(d.request.guest_id) ?? "Un socio",
      clubNombre: club,
      fechaLabel: fechaHoraLabel(fecha, hora),
      fechaPropuesta: d.offer.fecha_flexible || !d.offer.fecha || !d.offer.hora,
      enlace: `${sitio}/mis-rondas`,
    }),
  });
}

/** Al invitado: el anfitrión propone 2 fechas. */
export async function avisarContrapropuesta(requestId: string) {
  const d = await cargar(requestId);
  if (!d) return;
  const to = await correoDe(d.admin, d.request.guest_id);
  if (!to) return;
  const sitio = await getSiteUrl();
  const club = d.offer.clubs?.nombre ?? "el club";
  await sendEmail({
    to,
    subject: `Elige la fecha de tu ronda en ${club}`,
    html: contrapropuestaEmailHtml({
      guestNombre: d.nombres.get(d.request.guest_id) ?? "",
      hostNombre: d.nombres.get(d.offer.host_id) ?? "Tu anfitrión",
      clubNombre: club,
      opciones: (d.request.opciones ?? []).map((o) => fechaHoraLabel(o.fecha, o.hora)),
      enlace: `${sitio}/ofertas/${d.offer.id}`,
    }),
  });
}

/** Al invitado: la ronda quedó confirmada, con todos los detalles. */
export async function avisarConfirmada(requestId: string) {
  const d = await cargar(requestId);
  if (!d) return;
  const to = await correoDe(d.admin, d.request.guest_id);
  if (!to) return;
  const sitio = await getSiteUrl();
  const club = d.offer.clubs;
  const clubNombre = club?.nombre ?? "el club";
  const { fecha, hora } = fechaDeRonda(d.request, d.offer);
  const { data: contacto } = await d.admin
    .from("profile_contacts")
    .select("telefono")
    .eq("user_id", d.offer.host_id)
    .maybeSingle();
  const hostNombre = d.nombres.get(d.offer.host_id) ?? "Tu anfitrión";
  await sendEmail({
    to,
    subject: `¡Confirmado! Tu ronda en ${clubNombre}${fecha ? ` el ${formatFecha(fecha)}` : ""}`,
    html: solicitudAprobadaEmailHtml({
      guestNombre: d.nombres.get(d.request.guest_id) ?? "",
      hostNombre,
      clubNombre,
      fechaLabel: fechaHoraLabel(fecha, hora),
      direccion: club?.direccion ?? null,
      mapsLink: club?.direccion ? mapsUrl(club.direccion, club) : null,
      telefonoAnfitrion: (contacto?.telefono as string | null) ?? null,
      nota: d.offer.nota,
      costoLabel: d.offer.costo_estimado ? formatMoneda(d.offer.costo_estimado) : null,
      creditosLabel: `${formatCreditos(d.request.creditos_cobrados)} (se cobran cuando se juega la ronda)`,
      calendarLink:
        fecha && hora
          ? googleCalendarLink({
              title: `Golf en ${clubNombre} con ${hostNombre}`,
              location: club?.direccion ?? clubNombre,
              description: d.offer.nota || "Ronda coordinada a través de SwapFairways.",
              fecha,
              hora: hora.slice(0, 5),
            })
          : null,
      enlace: `${sitio}/ofertas/${d.offer.id}`,
    }),
  });
}

/** A la otra persona: se canceló la ronda (y qué pasó con los créditos). */
export async function avisarCancelacion(requestId: string) {
  const d = await cargar(requestId);
  if (!d) return;
  const canceloInvitado = d.request.cancelado_por === "invitado";
  const destinatario = canceloInvitado ? d.offer.host_id : d.request.guest_id;
  const quien = canceloInvitado ? d.request.guest_id : d.offer.host_id;
  const to = await correoDe(d.admin, destinatario);
  if (!to) return;
  const sitio = await getSiteUrl();
  const { fecha, hora } = fechaDeRonda(d.request, d.offer);
  const club = d.offer.clubs?.nombre ?? "el club";
  const recibe = d.request.creditos_anfitrion ?? d.request.creditos_cobrados;
  await sendEmail({
    to,
    subject: `Se canceló la ronda en ${club}`,
    html: cancelacionEmailHtml({
      nombre: d.nombres.get(destinatario) ?? "",
      quienCancelo: d.nombres.get(quien) ?? (canceloInvitado ? "Tu invitado" : "Tu anfitrión"),
      clubNombre: club,
      fechaLabel: fechaHoraLabel(fecha, hora),
      notaCreditos:
        canceloInvitado && d.request.cancelacion_tardia
          ? `Como canceló con menos de 24 horas, recibes ${formatCreditos(recibe)}.`
          : canceloInvitado
            ? "El pase quedó libre de nuevo para otro socio."
            : "No se te cobró ningún crédito.",
      enlace: `${sitio}/mis-rondas`,
    }),
  });
}

/** Al anfitrión: el invitado eligió una de sus 2 fechas. */
export async function avisarFechaElegida(requestId: string) {
  const d = await cargar(requestId);
  if (!d) return;
  const to = await correoDe(d.admin, d.offer.host_id);
  if (!to) return;
  const sitio = await getSiteUrl();
  const club = d.offer.clubs;
  const clubNombre = club?.nombre ?? "tu club";
  const { fecha, hora } = fechaDeRonda(d.request, d.offer);
  const guestNombre = d.nombres.get(d.request.guest_id) ?? "Tu invitado";
  await sendEmail({
    to,
    subject: `Confirmado: ${guestNombre} juega contigo en ${clubNombre}`,
    html: fechaElegidaEmailHtml({
      hostNombre: d.nombres.get(d.offer.host_id) ?? "",
      guestNombre,
      clubNombre,
      fechaLabel: fechaHoraLabel(fecha, hora),
      calendarLink:
        fecha && hora
          ? googleCalendarLink({
              title: `Golf en ${clubNombre} con ${guestNombre}`,
              location: club?.direccion ?? clubNombre,
              description: "Ronda coordinada a través de SwapFairways.",
              fecha,
              hora: hora.slice(0, 5),
            })
          : null,
      enlace: `${sitio}/mis-rondas`,
    }),
  });
}

/** Texto de confirmación antes de cancelar, según quién cancela y cuándo. */
export function avisoAlCancelar(params: {
  esInvitado: boolean;
  estado: string;
  fecha: string | null;
  hora: string | null;
  creditos: number;
}) {
  if (params.estado !== "aprobado") return "¿Retirar tu solicitud? No se te cobra nada.";
  if (!params.esInvitado) {
    return "¿Cancelar la ronda con tu invitado? No se cobra ningún crédito y le avisamos por correo.";
  }
  if (faltanMenosDe24h(params.fecha, params.hora)) {
    return `Faltan menos de 24 horas para la ronda. Si cancelas ahora se te cobran ${formatCreditos(params.creditos)} y los recibe tu anfitrión. ¿Cancelar de todos modos?`;
  }
  return "¿Cancelar la ronda? Como faltan más de 24 horas, no se te cobra nada. Le avisamos a tu anfitrión.";
}
