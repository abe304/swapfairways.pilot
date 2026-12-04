// Envío de emails transaccionales via Resend (https://resend.com).
// Completamente opcional: si RESEND_API_KEY no está configurada, se
// omite el envío sin romper el flujo que lo dispara — un email de
// notificación que no llega no debe bloquear una acción real del piloto
// (aprobar/solicitar/etc).
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "SwapFairways <onboarding@resend.dev>";

// Las respuestas llegan al correo de contacto (NEXT_PUBLIC_CONTACT_EMAIL).
const REPLY_TO = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || undefined;

// Cambia el nombre que se ve en el remitente sin cambiar la dirección:
// "SwapFairways <hola@x.com>" -> "Abraham de SwapFairways <hola@x.com>".
function conNombre(from: string, nombre: string) {
  const direccion = from.match(/<([^>]+)>/)?.[1] ?? from.trim();
  return `${nombre} <${direccion}>`;
}

export async function sendEmail({
  to,
  subject,
  html,
  fromName,
  headers,
}: {
  to: string;
  subject: string;
  html: string;
  fromName?: string;
  headers?: Record<string, string>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!RESEND_API_KEY) {
    console.log(`[email] RESEND_API_KEY no configurada, se omite: "${subject}" a ${to}`);
    return { ok: false, error: "El envío de correos no está configurado." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromName ? conNombre(FROM_EMAIL, fromName) : FROM_EMAIL,
        to,
        subject,
        html,
        ...(REPLY_TO ? { reply_to: REPLY_TO } : {}),
        ...(headers ? { headers } : {}),
      }),
    });
    if (!res.ok) {
      const detalle = await res.text();
      console.error("[email] Resend devolvió un error:", res.status, detalle);
      let mensaje = detalle;
      try {
        mensaje = (JSON.parse(detalle) as { message?: string }).message ?? detalle;
      } catch {}
      return { ok: false, error: `Resend (${res.status}): ${mensaje}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("[email] No se pudo enviar el correo:", err);
    return { ok: false, error: "No se pudo conectar con el servicio de correo." };
  }
}

export function escapeHtml(texto: string) {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function invitacionEmailHtml(params: {
  nombre: string | null;
  codigo: string;
  enlace: string;
  remitente?: string | null;
}) {
  const saludo = params.nombre ? `Hola ${escapeHtml(params.nombre)},` : "Hola,";
  return `
    <div style="font-family: sans-serif; color: #0E2B20; max-width: 520px;">
      <h2 style="color:#0E2B20;">Te invitamos a SwapFairways</h2>
      <p>${saludo}</p>
      <p>Eres de las primeras personas a las que invitamos a <strong>SwapFairways</strong>, la red de socios de clubes de golf de México para intercambiar rondas: anfitriona en tu club y juega en el de otros socios.</p>
      <p>Tu código de invitación es:</p>
      <p style="font-size:22px;font-weight:bold;letter-spacing:3px;background:#FAF8F5;border:1px solid #C5A059;border-radius:8px;padding:12px 16px;display:inline-block;">${escapeHtml(params.codigo)}</p>
      <p><a href="${escapeHtml(params.enlace)}" style="display:inline-block;background:#C5A059;color:#0E2B20;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold;">Crear mi cuenta</a></p>
      <p style="font-size:13px;color:#555;">Una vez dentro tendrás tu propio código para invitar a otros socios y ganar créditos cuando jueguen su primera ronda.${params.remitente ? `<br/>Cualquier duda, escríbenos a ${escapeHtml(params.remitente)}.` : ""}</p>
    </div>
  `;
}

// México eliminó el horario de verano en 2022 — casi todo el país (incluida
// la zona centro, donde está la mayoría del catálogo) queda en UTC-6 todo
// el año. Es una aproximación: Baja California (UTC-8) y Quintana Roo
// (UTC-5) quedarán con la hora ligeramente corrida en el evento de
// calendario — aceptable para el piloto, se puede afinar por club después.
const MEXICO_UTC_OFFSET_HOURS = 6;

function fechaHoraToUtc(fecha: string, hora: string) {
  const naive = new Date(`${fecha}T${hora}:00Z`);
  return new Date(naive.getTime() + MEXICO_UTC_OFFSET_HOURS * 60 * 60 * 1000);
}

function formatIcsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

export function googleCalendarLink(params: {
  title: string;
  location: string;
  description: string;
  fecha: string;
  hora: string;
  duracionHoras?: number;
}) {
  const start = fechaHoraToUtc(params.fecha, params.hora);
  const end = new Date(start.getTime() + (params.duracionHoras ?? 4.5) * 60 * 60 * 1000);
  const qs = new URLSearchParams({
    action: "TEMPLATE",
    text: params.title,
    dates: `${formatIcsDate(start)}/${formatIcsDate(end)}`,
    details: params.description,
    location: params.location,
  });
  return `https://calendar.google.com/calendar/render?${qs.toString()}`;
}

// ── Correos de la ronda (solicitud, fechas, confirmación, cancelación) ──
// Todos pasan por lib/rondas.ts, que arma los datos.

const BOTON =
  "display:inline-block;background:#C5A059;color:#0E2B20;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold;";

function envoltura(titulo: string, cuerpo: string) {
  return `
    <div style="font-family: sans-serif; color: #0E2B20; max-width: 560px; line-height: 1.5;">
      <h2 style="color:#0E2B20;">${titulo}</h2>
      ${cuerpo}
    </div>
  `;
}

function filas(datos: Array<[string, string | null | undefined]>) {
  const items = datos
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:#555;vertical-align:top;white-space:nowrap;">${escapeHtml(k)}</td><td style="padding:6px 0;font-weight:600;">${v}</td></tr>`,
    )
    .join("");
  return `<table style="border-collapse:collapse;font-size:15px;margin:8px 0 16px;">${items}</table>`;
}

export function nuevaSolicitudEmailHtml(params: {
  hostNombre: string;
  guestNombre: string;
  clubNombre: string;
  fechaLabel: string;
  /** true si la fecha la propuso el invitado (oferta sin fecha fija). */
  fechaPropuesta: boolean;
  enlace: string;
}) {
  const e = escapeHtml;
  return envoltura(
    "¡Nueva solicitud en SwapFairways!",
    `<p>Hola ${e(params.hostNombre)},</p>
    <p><strong>${e(params.guestNombre)}</strong> quiere unirse a tu ronda en <strong>${e(params.clubNombre)}</strong>.</p>
    ${filas([[params.fechaPropuesta ? "Fecha que propone" : "Fecha", e(params.fechaLabel)]])}
    <p>${
      params.fechaPropuesta
        ? "Si te queda esa fecha, apruébala. Si no, propón dos fechas que te funcionen y tu invitado elige una."
        : "Entra a la app para aprobar o rechazar la solicitud."
    }</p>
    <p><a href="${e(params.enlace)}" style="${BOTON}">Responder solicitud</a></p>`,
  );
}

export function contrapropuestaEmailHtml(params: {
  guestNombre: string;
  hostNombre: string;
  clubNombre: string;
  opciones: string[];
  enlace: string;
}) {
  const e = escapeHtml;
  return envoltura(
    "Tu anfitrión propone otras fechas",
    `<p>Hola ${e(params.guestNombre)},</p>
    <p><strong>${e(params.hostNombre)}</strong> no puede en la fecha que propusiste para <strong>${e(params.clubNombre)}</strong>, pero te ofrece estas dos:</p>
    <ol style="font-size:15px;font-weight:600;">${params.opciones.map((o) => `<li style="margin:4px 0;">${e(o)}</li>`).join("")}</ol>
    <p>Elige una en la app y tu ronda queda confirmada.</p>
    <p><a href="${e(params.enlace)}" style="${BOTON}">Elegir fecha</a></p>`,
  );
}

export function solicitudAprobadaEmailHtml(params: {
  guestNombre: string;
  hostNombre: string;
  clubNombre: string;
  fechaLabel: string;
  direccion: string | null;
  mapsLink: string | null;
  telefonoAnfitrion: string | null;
  nota: string | null;
  costoLabel: string | null;
  creditosLabel: string;
  calendarLink: string | null;
  enlace: string;
}) {
  const e = escapeHtml;
  const direccion = params.direccion
    ? `${e(params.direccion)}${params.mapsLink ? ` · <a href="${e(params.mapsLink)}" style="color:#C5A059;">Google Maps</a>` : ""}`
    : null;
  return envoltura(
    "¡Tu ronda quedó confirmada!",
    `<p>Hola ${e(params.guestNombre)},</p>
    <p><strong>${e(params.hostNombre)}</strong> confirmó tu ronda en <strong>${e(params.clubNombre)}</strong>.</p>
    ${filas([
      ["Cuándo", e(params.fechaLabel)],
      ["Dónde", direccion],
      ["Anfitrión", e(params.hostNombre)],
      ["Teléfono", params.telefonoAnfitrion ? e(params.telefonoAnfitrion) : null],
      ["Costo aprox. en el club", params.costoLabel ? e(params.costoLabel) : null],
      ["Créditos", e(params.creditosLabel)],
    ])}
    ${params.nota ? `<p style="background:#FAF8F5;border-left:3px solid #C5A059;padding:8px 12px;">${e(params.nota)}</p>` : ""}
    ${params.calendarLink ? `<p><a href="${e(params.calendarLink)}" style="${BOTON}">Agregar a Google Calendar</a></p>` : ""}
    <p style="font-size:13px;color:#555;">Si no puedes ir, cancela desde la app con más de 24 horas de anticipación y no se te cobra nada. Si cancelas con menos de 24 horas, se te cobran los créditos de la ronda y los recibe tu anfitrión.</p>
    <p><a href="${e(params.enlace)}" style="color:#0E2B20;">Ver la ronda en la app</a></p>`,
  );
}

export function cancelacionEmailHtml(params: {
  nombre: string;
  quienCancelo: string;
  clubNombre: string;
  fechaLabel: string;
  /** Texto sobre créditos, p. ej. "Recibes 2 créditos porque canceló con menos de 24 h." */
  notaCreditos: string | null;
  enlace: string;
}) {
  const e = escapeHtml;
  return envoltura(
    "Se canceló una ronda",
    `<p>Hola ${e(params.nombre)},</p>
    <p><strong>${e(params.quienCancelo)}</strong> canceló la ronda en <strong>${e(params.clubNombre)}</strong> (${e(params.fechaLabel)}).</p>
    ${params.notaCreditos ? `<p>${e(params.notaCreditos)}</p>` : ""}
    <p><a href="${e(params.enlace)}" style="${BOTON}">Ver mis rondas</a></p>`,
  );
}

export function fechaElegidaEmailHtml(params: {
  hostNombre: string;
  guestNombre: string;
  clubNombre: string;
  fechaLabel: string;
  calendarLink: string | null;
  enlace: string;
}) {
  const e = escapeHtml;
  return envoltura(
    "Tu ronda quedó confirmada",
    `<p>Hola ${e(params.hostNombre)},</p>
    <p><strong>${e(params.guestNombre)}</strong> eligió una de las fechas que propusiste para jugar en <strong>${e(params.clubNombre)}</strong>.</p>
    ${filas([["Cuándo", e(params.fechaLabel)]])}
    ${params.calendarLink ? `<p><a href="${e(params.calendarLink)}" style="${BOTON}">Agregar a Google Calendar</a></p>` : ""}
    <p><a href="${e(params.enlace)}" style="color:#0E2B20;">Ver mis rondas</a></p>`,
  );
}
