/** "8 dic 2026" en hora de CDMX. */
export function formatFechaCorta(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "—";
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Mexico_City",
  }).format(fecha);
}

export const ESTADO_GHIN: Record<string, string> = {
  pendiente: "Pendiente",
  verificado: "Verificado",
  no_encontrado: "No aparece en las listas",
  no_coincide: "El nombre no coincide",
};
