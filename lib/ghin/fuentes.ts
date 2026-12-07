// Fuentes de donde se verifica el GHIN. Ver docs/verificacion-ghin.md.
//
// Digital Golf Tour (agvm.digitalgolftour.com) publica, sin sesión, el
// ranking de su tour para la Asociación de Golf del Valle de México. Las
// páginas de cada club cargan las tablas desde POST /get-ranking (JSON); cada
// fila trae nombre, club, handicap index y la liga a la ficha, cuyo número
// ES el GHIN (/golfista/635237). Con ~10 peticiones se cubre todo AGVM, así
// que no hace falta abrir ficha por ficha.
//
// Quien está registrado en DGT pero no ha jugado el tour no sale en el
// ranking; para esos, POST /search-golfers con el GHIN confirma nombre y club
// (sin handicap).
//
// INTERRUPTOR: los términos de DGT limitan el uso a fines personales y no
// comerciales. La fuente queda APAGADA hasta tener su permiso por escrito;
// se enciende con la variable de entorno GHIN_DGT_ACTIVO=1.

import { MOCK_MODE } from "@/lib/mock/is-mock";
import { normalizarGhin } from "./nombres";

export type JugadorFuente = {
  ghin: string;
  nombre: string;
  club: string | null;
  indiceHandicap: number | null;
  categoria: string | null;
  asociacion: string;
};

export type FuenteGhin = {
  id: "dgt" | "demo";
  /** Todos los jugadores del ranking, por GHIN. */
  ranking(): Promise<Map<string, JugadorFuente>>;
  /** Busca un GHIN que no salió en el ranking (sin handicap). */
  buscar(ghin: string): Promise<JugadorFuente | null>;
};

export function fuenteDgtActiva(): boolean {
  return process.env.GHIN_DGT_ACTIVO?.trim() === "1";
}

/** La fuente que toca usar, o null si está apagada. En la demo, una simulada. */
export function fuenteGhin(): FuenteGhin | null {
  if (MOCK_MODE) return fuenteDemo;
  return fuenteDgtActiva() ? fuenteDgt : null;
}

// ---------- Digital Golf Tour ----------

const DGT_ASOCIACIONES = [
  {
    subdominio: "agvm",
    categorias: [
      "caballeros-camp-hasta-2-3",
      "caballeros-aa-2-4-a-5-5",
      "caballeros-a-5-6-a-9-5",
      "caballeros-b-9-6-a-13-0",
      "caballeros-c-13-1-a-17-4",
      "caballeros-d-17-5-a-21-8",
      "caballeros-e-21-9-a-54-0",
      "damas-a-hasta-14-9",
      "damas-b-15-0-a-29-9",
      "damas-c-30-0-a-54-0",
    ],
  },
];

const LOTE = 500; // filas por petición
const PAUSA_MS = 2000; // entre peticiones, para no saturar el sitio
const LIMITE_ESPERA_MS = 30_000;
const IDENTIFICACION =
  process.env.GHIN_USER_AGENT?.trim() || "Mozilla/5.0 (compatible; verificacion-ghin/1.0)";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pedirJson<T>(url: string, cuerpo: unknown): Promise<T> {
  const respuesta = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8", "User-Agent": IDENTIFICACION },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(LIMITE_ESPERA_MS),
    cache: "no-store",
  });
  if (!respuesta.ok) throw new Error(`${url} respondió ${respuesta.status}`);
  return (await respuesta.json()) as T;
}

type FilaRanking = {
  GolferName?: string;
  HandicapIndex?: number | null;
  ClubName?: string | null;
  ProfileUrl?: string | null;
};

function ghinDeUrl(url: string | null | undefined): string | null {
  const m = /\/golfista\/(\d+)/.exec(url ?? "");
  return m ? normalizarGhin(m[1]) : null;
}

function redondear(n: unknown): number | null {
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

const fuenteDgt: FuenteGhin = {
  id: "dgt",

  async ranking() {
    const jugadores = new Map<string, JugadorFuente>();
    let primera = true;
    for (const asoc of DGT_ASOCIACIONES) {
      const url = `https://${asoc.subdominio}.digitalgolftour.com/get-ranking`;
      for (const categoria of asoc.categorias) {
        for (let inicio = 0; inicio < 20_000; inicio += LOTE) {
          if (!primera) await esperar(PAUSA_MS);
          primera = false;
          const r = await pedirJson<{ Ranking?: FilaRanking[]; IsLastBatch?: boolean }>(url, {
            subdomain: asoc.subdominio,
            category: categoria,
            startRow: inicio,
            endRow: inicio + LOTE,
          });
          const filas = r.Ranking ?? [];
          for (const f of filas) {
            const ghin = ghinDeUrl(f.ProfileUrl);
            if (!ghin || !f.GolferName) continue;
            jugadores.set(ghin, {
              ghin,
              nombre: f.GolferName.trim(),
              club: f.ClubName?.trim() || null,
              indiceHandicap: redondear(f.HandicapIndex),
              categoria,
              asociacion: asoc.subdominio,
            });
          }
          if (r.IsLastBatch !== false || filas.length === 0) break;
        }
      }
    }
    return jugadores;
  },

  async buscar(ghin) {
    for (const asoc of DGT_ASOCIACIONES) {
      const r = await pedirJson<{
        Result?: { Name?: string; ProfileUrl?: string; ClubName?: string }[];
      }>(`https://${asoc.subdominio}.digitalgolftour.com/search-golfers`, {
        subdomain: asoc.subdominio,
        filterBy: ghin,
        startRow: 0,
        endRow: 10,
      });
      const encontrado = (r.Result ?? []).find((x) => ghinDeUrl(x.ProfileUrl) === ghin);
      if (encontrado?.Name) {
        return {
          ghin,
          nombre: encontrado.Name.trim(),
          club: encontrado.ClubName?.trim() || null,
          indiceHandicap: null,
          categoria: null,
          asociacion: asoc.subdominio,
        };
      }
    }
    return null;
  },
};

/** Pausa entre búsquedas individuales (la usa verificar.ts). */
export const PAUSA_BUSQUEDA_MS = PAUSA_MS;

// ---------- Demo (sin red) ----------
// Simula la fuente para probar en modo demo. El usuario de prueba (GHIN
// 4123456) sale verificado con otro handicap; "Jorge López" aparece con un
// nombre que no coincide si captura el GHIN 7000002.
const JUGADORES_DEMO: JugadorFuente[] = [
  { ghin: "4123456", nombre: "USUARIO DE PRUEBA", club: "CLUB DE GOLF BOSQUES", indiceHandicap: 14.2, categoria: "caballeros-c-13-1-a-17-4", asociacion: "demo" },
  { ghin: "7000001", nombre: "CARLOS MENDEZ RUIZ", club: "CLUB DE GOLF BOSQUES", indiceHandicap: 8.1, categoria: "caballeros-a-5-6-a-9-5", asociacion: "demo" },
  { ghin: "7000002", nombre: "ROBERTO SANCHEZ GIL", club: "CLUB CAMPESTRE", indiceHandicap: 11.3, categoria: "caballeros-b-9-6-a-13-0", asociacion: "demo" },
];
const BUSQUEDA_DEMO: JugadorFuente[] = [
  { ghin: "7000003", nombre: "SOFIA RAMIREZ LOPEZ", club: "CLUB DE GOLF BOSQUES", indiceHandicap: null, categoria: null, asociacion: "demo" },
];

const fuenteDemo: FuenteGhin = {
  id: "demo",
  async ranking() {
    return new Map(JUGADORES_DEMO.map((j) => [j.ghin, j]));
  },
  async buscar(ghin) {
    return BUSQUEDA_DEMO.find((j) => j.ghin === ghin) ?? null;
  },
};
