// Corre la revisión de GHIN contra la base real, a mano y una sola vez.
// Uso: npx tsx scripts/verificar-ghin.ts [--solo-ver]
// Lee las claves de .env.live (la base real). Enciende la fuente DGT solo para esta corrida.
import { config } from "dotenv";
config({ path: ".env.live" });

async function main() {
  const soloVer = process.argv.includes("--solo-ver");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const db = createAdminClient();
  const listar = async () => {
    const { data, error } = await db
      .from("profiles")
      .select("nombre, ghin_id, handicap_manual, ghin_estado, handicap_verificado, ghin_verificado_at");
    if (error) throw error;
    const filas = (data ?? []).filter((p) => p.ghin_id?.trim());
    console.log(`${data?.length ?? 0} socios, ${filas.length} con GHIN:`);
    console.table(filas);
  };
  await listar();
  if (soloVer) return;

  process.env.GHIN_DGT_ACTIVO = "1";
  const { revisionGhin } = await import("@/lib/ghin/verificar");
  const resumen = await revisionGhin("manual");
  console.log("Resumen:", resumen);
  await listar();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
