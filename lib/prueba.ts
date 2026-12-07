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
