// Revisión de GHIN: compara el GHIN que capturó cada socio contra la fuente
// (lib/ghin/fuentes.ts) y actualiza su estado. Corre cada lunes desde
// /api/cron/ghin y a mano desde /admin/ghin. Ver docs/verificacion-ghin.md.
//
// Reglas:
//  * GHIN en la fuente y nombre compatible → verificado (palomita); si la
//    fuente trae handicap, se guarda en handicap_verificado.
//  * GHIN en la fuente con otro nombre → no_coincide (sin palomita), salvo
//    que un admin lo haya verificado a mano.
//  * GHIN que no aparece → no_encontrado, pero si ya estaba verificado se
//    conserva (salir del ranking no invalida un GHIN).
//  * Socios sin GHIN no se tocan: se quedan con el handicap que capturaron.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, GhinEstado, GhinFuente } from "@/lib/supabase/types";
import { MOCK_MODE } from "@/lib/mock/is-mock";
import { createClient } from "@/lib/supabase/server";
import { fuenteGhin, PAUSA_BUSQUEDA_MS, type JugadorFuente } from "./fuentes";
import { nombresCompatibles, normalizarGhin } from "./nombres";

type Db = SupabaseClient<Database>;

const MAX_BUSQUEDAS = 80; // búsquedas individuales por corrida
const PRESUPUESTO_MS = 240_000; // la función tiene 300 s; deja margen

export type ResumenGhin = {
  apagada?: boolean;
  fuente?: string;
  jugadoresEnFuente?: number;
  socios: number;
  verificados: number;
  noEncontrados: number;
  noCoinciden: number;
  conservados: number;
  busquedas: number;
  sinRevisar: number;
  error?: string;
};

async function db(): Promise<Db> {
  if (MOCK_MODE) return (await createClient()) as unknown as Db;
  const { createAdminClient } = await import("@/lib/supabase/admin");
  return createAdminClient();
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Socio = {
  id: string;
  nombre: string;
  ghin_id: string | null;
  ghin_estado: GhinEstado | null;
  ghin_fuente: GhinFuente | null;
  handicap_verificado: number | null;
  ghin_revisado_at: string | null;
};

export async function revisionGhin(origen: "cron" | "manual"): Promise<ResumenGhin> {
  const cliente = await db();
  const resumen: ResumenGhin = {
    socios: 0, verificados: 0, noEncontrados: 0, noCoinciden: 0, conservados: 0, busquedas: 0, sinRevisar: 0,
  };

  const fuente = fuenteGhin();
  if (!fuente) {
    await cliente.from("ghin_corridas").insert({
      origen, estado: "apagada", resumen: { apagada: true },
      inicio: new Date().toISOString(), fin: new Date().toISOString(),
    });
    return { ...resumen, apagada: true };
  }
  resumen.fuente = fuente.id;

  const { data: corrida } = await cliente
    .from("ghin_corridas")
    .insert({ origen, estado: "corriendo", inicio: new Date().toISOString() })
    .select("id")
    .single();
  const inicio = Date.now();

  try {
    const { data: filas, error } = await cliente
      .from("profiles")
      .select("id, nombre, ghin_id, ghin_estado, ghin_fuente, handicap_verificado, ghin_revisado_at");
    if (error) throw new Error(`No se pudieron leer los socios: ${error.message}`);

    // Los que llevan más tiempo sin revisar, primero (por si se acaba el tiempo).
    const socios = ((filas ?? []) as Socio[])
      .filter((s) => s.ghin_id?.trim())
      .sort((a, b) =>
      (a.ghin_revisado_at ?? "").localeCompare(b.ghin_revisado_at ?? ""),
    );
    resumen.socios = socios.length;

    const ranking = await fuente.ranking();
    resumen.jugadoresEnFuente = ranking.size;

    for (const socio of socios) {
      const ghin = normalizarGhin(socio.ghin_id);
      let jugador: JugadorFuente | null = ghin ? ranking.get(ghin) ?? null : null;

      if (ghin && !jugador) {
        if (resumen.busquedas >= MAX_BUSQUEDAS || Date.now() - inicio > PRESUPUESTO_MS) {
          resumen.sinRevisar++;
          continue;
        }
        if (fuente.id !== "demo") await esperar(PAUSA_BUSQUEDA_MS);
        resumen.busquedas++;
        jugador = await fuente.buscar(ghin);
      }

      await aplicar(cliente, socio, jugador, resumen);
    }

    await cliente
      .from("ghin_corridas")
      .update({ estado: "ok", resumen, fin: new Date().toISOString() })
      .eq("id", corrida?.id ?? "");
    return resumen;
  } catch (err) {
    const mensaje = err instanceof Error ? err.message : String(err);
    resumen.error = mensaje;
    await cliente
      .from("ghin_corridas")
      .update({ estado: "error", error: mensaje, resumen, fin: new Date().toISOString() })
      .eq("id", corrida?.id ?? "");
    return resumen;
  }
}

async function aplicar(cliente: Db, socio: Socio, jugador: JugadorFuente | null, resumen: ResumenGhin) {
  const ahora = new Date().toISOString();
  let cambios: Database["public"]["Tables"]["profiles"]["Update"] = { ghin_revisado_at: ahora };

  if (jugador && nombresCompatibles(socio.nombre, jugador.nombre)) {
    cambios = {
      ...cambios,
      ghin_estado: "verificado",
      ghin_fuente: "dgt",
      // La búsqueda individual no trae handicap: conserva el último conocido.
      handicap_verificado: jugador.indiceHandicap ?? socio.handicap_verificado,
      ghin_verificado_at: ahora,
    };
    resumen.verificados++;
    await cliente.from("ghin_jugadores").upsert({
      ghin: jugador.ghin,
      nombre: jugador.nombre,
      club: jugador.club,
      handicap_index: jugador.indiceHandicap,
      categoria: jugador.categoria,
      fuente: "dgt",
      asociacion: jugador.asociacion,
      visto_at: ahora,
    });
  } else if ((socio.ghin_fuente === "admin" || socio.ghin_fuente === "tarjeta") && socio.ghin_estado === "verificado") {
    resumen.conservados++; // lo verificó un admin o su tarjeta GHIN: no se lo quitamos
  } else if (jugador) {
    cambios = { ...cambios, ghin_estado: "no_coincide", ghin_fuente: null, handicap_verificado: null };
    resumen.noCoinciden++;
  } else if (socio.ghin_estado === "verificado") {
    resumen.conservados++; // ya no sale en el ranking, pero su GHIN se verificó antes
  } else {
    cambios = { ...cambios, ghin_estado: "no_encontrado" };
    resumen.noEncontrados++;
  }

  const { error } = await cliente.from("profiles").update(cambios).eq("id", socio.id);
  if (error) throw new Error(`No se pudo actualizar al socio ${socio.id}: ${error.message}`);
}

/** Verificación a mano desde /admin/ghin. handicap null = no cambia el capturado. */
export async function verificarAMano(profileId: string, handicap: number | null) {
  const cliente = await db();
  return cliente
    .from("profiles")
    .update({
      ghin_estado: "verificado",
      ghin_fuente: "admin",
      handicap_verificado: handicap,
      ghin_verificado_at: new Date().toISOString(),
    })
    .eq("id", profileId);
}

export async function quitarVerificacion(profileId: string) {
  const cliente = await db();
  return cliente
    .from("profiles")
    .update({ ghin_estado: "pendiente", ghin_fuente: null, handicap_verificado: null, ghin_verificado_at: null })
    .eq("id", profileId);
}
