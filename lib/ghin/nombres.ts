// Compara el nombre que el socio puso en SWF con el que trae la fuente
// (Digital Golf Tour publica "NOMBRE APELLIDO1 APELLIDO2" en mayúsculas y
// sin acentos). Es a propósito tolerante: basta con que coincidan dos
// palabras (nombre y un apellido), o una si el socio solo escribió una.

const PARTICULAS = new Set(["DE", "DEL", "LA", "LAS", "LOS", "Y", "VON", "VAN", "DA", "DI"]);

export function normalizarNombre(nombre: string): string[] {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, " ")
    .split(/\s+/)
    .filter((p) => p.length >= 2 && !PARTICULAS.has(p));
}

export function nombresCompatibles(nombreSocio: string, nombreFuente: string): boolean {
  const socio = normalizarNombre(nombreSocio);
  const fuente = new Set(normalizarNombre(nombreFuente));
  if (socio.length === 0 || fuente.size === 0) return false;
  const comunes = new Set(socio.filter((p) => fuente.has(p))).size;
  return socio.length === 1 ? comunes === 1 : comunes >= 2;
}

/** Deja solo los dígitos del GHIN ("GHIN 635-237" → "635237"). */
export function normalizarGhin(ghin: string | null | undefined): string | null {
  const limpio = (ghin ?? "").replace(/\D/g, "");
  return limpio.length >= 5 && limpio.length <= 10 ? limpio : null;
}
