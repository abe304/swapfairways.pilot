import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}

export function formatFecha(fecha: string) {
  return new Date(`${fecha}T00:00:00`).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatHora(hora: string) {
  const [h, m] = hora.split(":");
  const d = new Date();
  d.setHours(Number(h), Number(m));
  return d.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
}

export function formatMoneda(monto: number | null) {
  if (!monto) return "Sin costo estimado";
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(monto);
}

export function nombreConHc(nombre: string | undefined | null, hc: number | null | undefined) {
  if (!nombre) return "Socio";
  return hc !== null && hc !== undefined ? `${nombre} (HC ${hc})` : nombre;
}

export function mapsUrl(
  direccion: string,
  coords?: { latitud: number | null; longitud: number | null } | null,
) {
  const query =
    coords?.latitud != null && coords?.longitud != null
      ? `${coords.latitud},${coords.longitud}`
      : direccion;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export const BEHAVIOR_TAGS = [
  "Buen ritmo de juego",
  "Puntual",
  "Buena etiqueta",
  "Gran camaradería",
  "Ritmo lento",
  "Faltó a la etiqueta",
] as const;

// Para buscar sin que importen acentos ni mayúsculas ("Querétaro" = "queretaro").
export function normalizarTexto(texto: string | null | undefined) {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// "Zapopan, Jalisco"; sin repetir cuando ciudad y estado son el mismo ("Ciudad de México").
export function ubicacion(ciudad: string | null | undefined, estado: string | null | undefined) {
  const partes = [ciudad, estado].filter((p): p is string => !!p);
  return partes.filter((p, i) => partes.indexOf(p) === i).join(", ");
}

/** Minutos que una ronda se muestra "En curso" después de su hora de salida. */
export const MINUTOS_EN_CURSO = 15;

/** "Hoy" en el centro de México (UTC-6, sin horario de verano). */
export function hoyMexico() {
  return new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Momento de una salida con fecha fija respecto a ahora:
 * - "futura": todavía no empieza.
 * - "en_curso": empezó hace menos de 15 min; se muestra con aviso.
 * - "pasada": ya no se ofrece (más de 15 min, o un día anterior si no tiene hora).
 * Las rondas sin fecha fija siempre son "futura".
 */
export function momentoSalida(o: { fecha: string | null; hora: string | null; fecha_flexible?: boolean }) {
  if (o.fecha_flexible || !o.fecha) return "futura" as const;
  if (!o.hora) return o.fecha < hoyMexico() ? ("pasada" as const) : ("futura" as const);
  const inicio = new Date(`${o.fecha}T${o.hora.slice(0, 5)}:00-06:00`).getTime();
  const minutos = (Date.now() - inicio) / 60000;
  if (minutos < 0) return "futura" as const;
  return minutos < MINUTOS_EN_CURSO ? ("en_curso" as const) : ("pasada" as const);
}
