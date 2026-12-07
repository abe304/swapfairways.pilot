// Verificación con la tarjeta de handicap USGA GHIN (migración 0032). Ver
// docs/verificacion-ghin.md.
//
// 1. El socio sube una captura de su tarjeta desde /perfil.
// 2. Se guarda en el bucket privado `tarjetas-ghin` y se registra en
//    ghin_tarjetas.
// 3. Se lee con IA (AI Gateway). Si no se puede (sin créditos, imagen
//    ilegible), queda "en revisión" y la lee un admin en /admin/ghin.
// 4. Se revisan las reglas de abajo. Si todas pasan, el socio queda verificado
//    (palomita) con el handicap de la tarjeta. Si no, se rechaza y se le dice
//    por qué; un admin puede corregir lo leído y aprobarla.
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { Database, DatosTarjetaGhin, Profile } from "@/lib/supabase/types";
import { MOCK_MODE } from "@/lib/mock/is-mock";
import { createClient } from "@/lib/supabase/server";
import { MODELO_AGENTES } from "@/lib/agentes/config";
import { nombresCompatibles, normalizarGhin } from "./nombres";

type Db = SupabaseClient<Database>;

const BUCKET = "tarjetas-ghin";
export const JUGADAS_MINIMAS = 4;
export const DIAS_VIGENCIA_TARJETA = 30;
const MAX_TARJETAS_POR_DIA = 5;
const BYTES_MAX = 4 * 1024 * 1024;
const MODELO_TARJETAS = process.env.TARJETAS_MODELO?.trim() || MODELO_AGENTES;

async function db(): Promise<Db> {
  if (MOCK_MODE) return (await createClient()) as unknown as Db;
  const { createAdminClient } = await import("@/lib/supabase/admin");
  return createAdminClient();
}

// En la demo no hay Storage: las imágenes viven en memoria.
const archivosDemo: Map<string, string> =
  ((globalThis as Record<string, unknown>).__swfTarjetasDemo as Map<string, string>) ??
  ((globalThis as Record<string, unknown>).__swfTarjetasDemo = new Map<string, string>());

// ---------- Reglas ----------

type PerfilTarjeta = Pick<Profile, "id" | "nombre" | "ghin_id">;

/** Devuelve los motivos por los que la tarjeta no pasa (vacío = aprobada). */
export function evaluarTarjeta(
  datos: DatosTarjetaGhin,
  perfil: PerfilTarjeta,
  opciones: { hoy?: Date; ghinDeOtroSocio?: boolean } = {},
): string[] {
  const motivos: string[] = [];
  const hoy = opciones.hoy ?? new Date();

  if (!datos.nombre || !nombresCompatibles(perfil.nombre, datos.nombre)) {
    motivos.push(
      datos.nombre
        ? `El nombre de la tarjeta (${datos.nombre}) no coincide con el de tu perfil (${perfil.nombre}).`
        : "No se pudo leer el nombre en la tarjeta.",
    );
  }

  const ghinTarjeta = normalizarGhin(datos.ghin);
  const ghinPerfil = normalizarGhin(perfil.ghin_id);
  if (!ghinTarjeta) {
    motivos.push("No se pudo leer el número GHIN en la tarjeta.");
  } else if (ghinPerfil && ghinPerfil !== ghinTarjeta) {
    motivos.push(`El GHIN de la tarjeta (${ghinTarjeta}) no es el de tu perfil (${perfil.ghin_id}).`);
  }
  if (opciones.ghinDeOtroSocio) {
    motivos.push("Ese GHIN ya está verificado en la cuenta de otro socio.");
  }

  const hcp = datos.handicap_index;
  if (hcp == null || !Number.isFinite(hcp) || hcp < -10 || hcp > 54) {
    motivos.push("No se pudo leer un handicap index válido en la tarjeta.");
  }

  const fecha = datos.fecha_tarjeta ? new Date(`${datos.fecha_tarjeta}T12:00:00`) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) {
    motivos.push("No se pudo leer la fecha de la tarjeta.");
  } else {
    const dias = (hoy.getTime() - fecha.getTime()) / 86_400_000;
    if (dias > DIAS_VIGENCIA_TARJETA) {
      motivos.push(`La tarjeta es del ${datos.fecha_tarjeta}; sube una de los últimos ${DIAS_VIGENCIA_TARJETA} días.`);
    } else if (dias < -2) {
      motivos.push("La fecha de la tarjeta está en el futuro.");
    }
  }

  const jugadas = datos.jugadas_12_meses;
  if (jugadas == null) {
    motivos.push("No se pudo leer el historial de jugadas.");
  } else if (jugadas < JUGADAS_MINIMAS) {
    motivos.push(`La tarjeta muestra ${jugadas} jugadas en los últimos 12 meses; se necesitan al menos ${JUGADAS_MINIMAS}.`);
  }

  return motivos;
}

// ---------- Lectura con IA ----------

const esquema = z.object({
  esTarjetaGhin: z.boolean().describe("true si la imagen es una tarjeta de handicap USGA GHIN"),
  nombre: z.string().nullable().describe("NAME"),
  ghin: z.string().nullable().describe("GHIN NUMBER, solo dígitos"),
  handicap_index: z.number().nullable().describe("HANDICAP INDEX; los índices '+' van en negativo"),
  club: z.string().nullable().describe("CLUB"),
  asociacion: z.string().nullable().describe("ASSOCIATION"),
  fecha_tarjeta: z.string().nullable().describe("CURRENT DATE en formato AAAA-MM-DD (la tarjeta usa MM/DD/AAAA)"),
  jugadas_anio: z.number().int().nullable().describe("SCORES POSTED del año"),
  meses_historial: z
    .array(z.string())
    .describe("El mes de cada jugada del Score History, en formato AAAA-MM, una entrada por jugada"),
});

async function leerConIA(imagen: Buffer, mediaType: string): Promise<DatosTarjetaGhin | null> {
  const { output } = await generateText({
    model: MODELO_TARJETAS,
    output: Output.object({ schema: esquema }),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "Lee esta tarjeta de handicap USGA GHIN y copia los datos tal como aparecen. " +
              "No inventes nada: si un dato no se ve, devuelve null. Si la imagen no es una tarjeta GHIN, esTarjetaGhin = false.",
          },
          { type: "file", mediaType, data: imagen.toString("base64") },
        ],
      },
    ],
  });
  if (!output.esTarjetaGhin) return null;
  return {
    nombre: output.nombre,
    ghin: output.ghin,
    handicap_index: output.handicap_index,
    club: output.club,
    asociacion: output.asociacion,
    fecha_tarjeta: output.fecha_tarjeta,
    jugadas_anio: output.jugadas_anio,
    jugadas_12_meses: output.fecha_tarjeta ? contarJugadas12Meses(output.meses_historial, output.fecha_tarjeta) : null,
  };
}

/** Cuenta las jugadas del historial (AAAA-MM) en los 12 meses que terminan en la fecha de la tarjeta. */
export function contarJugadas12Meses(meses: string[], fechaTarjeta: string): number {
  const [a, m] = fechaTarjeta.split("-").map(Number);
  if (!a || !m) return 0;
  const fin = a * 12 + (m - 1);
  return meses.filter((mes) => {
    const [ma, mm] = mes.split("-").map(Number);
    if (!ma || !mm) return false;
    const valor = ma * 12 + (mm - 1);
    return valor <= fin && valor > fin - 12;
  }).length;
}

// En la demo no hay IA: se simula una lectura correcta con los datos del
// perfil. Si el archivo se llama "*manual*", la lectura "falla" y la tarjeta
// pasa a revisión del admin.
function leerDemo(perfil: PerfilTarjeta, nombreArchivo: string): DatosTarjetaGhin | null {
  if (/manual/i.test(nombreArchivo)) throw new Error("Lectura simulada fallida (demo)");
  return {
    nombre: perfil.nombre,
    ghin: perfil.ghin_id ?? "4123456",
    handicap_index: 14.0,
    club: "Club FMG",
    asociacion: "Federacion Mexicana de Golf",
    fecha_tarjeta: new Date().toISOString().slice(0, 10),
    jugadas_12_meses: 12,
    jugadas_anio: 12,
  };
}

// ---------- Flujo ----------

export type ResultadoTarjeta =
  | { estado: "aprobada"; handicap: number }
  | { estado: "rechazada"; motivos: string[] }
  | { estado: "revision" }
  | { error: string };

export async function procesarTarjeta(perfil: PerfilTarjeta, archivo: File): Promise<ResultadoTarjeta> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type)) {
    return { error: "Sube una imagen (JPG o PNG) de tu tarjeta GHIN." };
  }
  if (archivo.size > BYTES_MAX) return { error: "La imagen pesa más de 4 MB." };

  const cliente = await db();
  const desde = new Date(Date.now() - 86_400_000).toISOString();
  const { data: recientes } = await cliente
    .from("ghin_tarjetas")
    .select("id, created_at")
    .eq("profile_id", perfil.id)
    .gte("created_at", desde);
  if ((recientes?.length ?? 0) >= MAX_TARJETAS_POR_DIA) {
    return { error: "Ya subiste varias tarjetas hoy. Intenta mañana o escríbenos." };
  }

  const bytes = Buffer.from(await archivo.arrayBuffer());
  const extension = archivo.type === "image/png" ? "png" : archivo.type === "image/webp" ? "webp" : "jpg";
  const ruta = `${perfil.id}/${Date.now()}.${extension}`;
  if (MOCK_MODE) {
    archivosDemo.set(ruta, `data:${archivo.type};base64,${bytes.toString("base64")}`);
  } else {
    const { error } = await cliente.storage.from(BUCKET).upload(ruta, bytes, { contentType: archivo.type });
    if (error) return { error: `No se pudo guardar la imagen (${error.message}).` };
  }

  const { data: fila, error: errorFila } = await cliente
    .from("ghin_tarjetas")
    .insert({ profile_id: perfil.id, archivo: ruta, estado: "leyendo", motivos: [], created_at: new Date().toISOString() })
    .select("id")
    .single();
  if (errorFila || !fila) return { error: "No se pudo registrar la tarjeta." };

  let datos: DatosTarjetaGhin | null;
  try {
    datos = MOCK_MODE ? leerDemo(perfil, archivo.name) : await leerConIA(bytes, archivo.type);
  } catch (err) {
    console.error("[tarjetas-ghin] No se pudo leer con IA:", err instanceof Error ? err.message : err);
    await cliente.from("ghin_tarjetas").update({ estado: "revision" }).eq("id", fila.id);
    return { estado: "revision" };
  }

  if (!datos) {
    const motivos = ["La imagen no parece una tarjeta de handicap USGA GHIN."];
    await cliente
      .from("ghin_tarjetas")
      .update({ estado: "rechazada", leida_por: "ia", motivos, revisada_at: new Date().toISOString() })
      .eq("id", fila.id);
    return { estado: "rechazada", motivos };
  }

  return aplicarLectura(cliente, fila.id, perfil, datos, "ia", null);
}

/** Revisa lo leído, guarda el resultado y, si pasa, verifica al socio. */
async function aplicarLectura(
  cliente: Db,
  tarjetaId: string,
  perfil: PerfilTarjeta,
  datos: DatosTarjetaGhin,
  leidaPor: "ia" | "admin",
  adminId: string | null,
  forzar = false,
): Promise<ResultadoTarjeta> {
  const ghin = normalizarGhin(datos.ghin);
  let ghinDeOtroSocio = false;
  if (ghin) {
    const { data: otros } = await cliente
      .from("profiles")
      .select("id, ghin_id, ghin_estado")
      .eq("ghin_estado", "verificado");
    ghinDeOtroSocio = (otros ?? []).some((o) => o.id !== perfil.id && normalizarGhin(o.ghin_id) === ghin);
  }

  const motivos = evaluarTarjeta(datos, perfil, { ghinDeOtroSocio });
  const aprobada = motivos.length === 0 || (forzar && ghin !== null && datos.handicap_index != null);
  const ahora = new Date().toISOString();

  await cliente
    .from("ghin_tarjetas")
    .update({
      estado: aprobada ? "aprobada" : "rechazada",
      datos,
      leida_por: leidaPor,
      motivos,
      revisada_por: adminId,
      revisada_at: ahora,
    })
    .eq("id", tarjetaId);

  if (!aprobada) return { estado: "rechazada", motivos };

  // Si el socio no había capturado su GHIN, se toma de la tarjeta. Va en su
  // propio update: el trigger de la 0030 reinicia la verificación cuando
  // cambia ghin_id, y no debe borrar la que se pone abajo.
  if (ghin && normalizarGhin(perfil.ghin_id) !== ghin) {
    await cliente.from("profiles").update({ ghin_id: ghin }).eq("id", perfil.id);
  }
  const { error } = await cliente
    .from("profiles")
    .update({
      ghin_estado: "verificado",
      ghin_fuente: "tarjeta",
      handicap_verificado: datos.handicap_index,
      ghin_verificado_at: ahora,
    })
    .eq("id", perfil.id);
  if (error) return { error: `No se pudo actualizar tu perfil (${error.message}).` };
  return { estado: "aprobada", handicap: datos.handicap_index as number };
}

/** El admin captura o corrige lo que dice la tarjeta y la evalúa (o la aprueba a la fuerza). */
export async function revisarTarjetaAdmin(
  tarjetaId: string,
  datos: DatosTarjetaGhin,
  adminId: string,
  forzar: boolean,
): Promise<ResultadoTarjeta> {
  const cliente = await db();
  const { data: tarjeta } = await cliente.from("ghin_tarjetas").select("profile_id").eq("id", tarjetaId).maybeSingle();
  if (!tarjeta) return { error: "No encontramos esa tarjeta." };
  const { data: perfil } = await cliente
    .from("profiles")
    .select("id, nombre, ghin_id")
    .eq("id", tarjeta.profile_id)
    .maybeSingle();
  if (!perfil) return { error: "No encontramos al socio." };
  return aplicarLectura(cliente, tarjetaId, perfil, datos, "admin", adminId, forzar);
}

export async function rechazarTarjetaAdmin(tarjetaId: string, adminId: string, motivo: string) {
  const cliente = await db();
  return cliente
    .from("ghin_tarjetas")
    .update({
      estado: "rechazada",
      motivos: [motivo || "Rechazada por un administrador."],
      revisada_por: adminId,
      revisada_at: new Date().toISOString(),
    })
    .eq("id", tarjetaId);
}

/** URL temporal para ver la imagen (solo desde páginas de admin o del dueño). */
export async function urlTarjeta(ruta: string): Promise<string | null> {
  if (MOCK_MODE) return archivosDemo.get(ruta) ?? null;
  const cliente = await db();
  const { data } = await cliente.storage.from(BUCKET).createSignedUrl(ruta, 60 * 60);
  return data?.signedUrl ?? null;
}
