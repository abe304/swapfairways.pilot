// Usuarios de prueba (profiles.es_prueba, migración 0031): no cuentan en
// Admin, en los KPIs del equipo ni en lo que leen los agentes.
import type { SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cliente = SupabaseClient<any, any, any>;

/** Ids de los usuarios de prueba. Vacío si la 0031 aún no está corrida. */
export async function idsDePrueba(db: Cliente): Promise<Set<string>> {
  const { data, error } = await db.from("profiles").select("id").eq("es_prueba", true);
  if (error) return new Set();
  return new Set((data ?? []).map((p: { id: string }) => p.id));
}

/**
 * Anfitriones cuyas rondas no debe ver este usuario: las de prueba, salvo
 * para un admin o para otro usuario de prueba (que sí pueden probar con ellas).
 */
export async function anfitrionesOcultos(
  db: Cliente,
  viewer: { is_admin?: boolean; es_prueba?: boolean } | null,
): Promise<Set<string>> {
  if (viewer?.is_admin || viewer?.es_prueba) return new Set();
  return idsDePrueba(db);
}
