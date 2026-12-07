"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { quitarVerificacion, revisionGhin, verificarAMano } from "@/lib/ghin/verificar";
import { rechazarTarjetaAdmin, revisarTarjetaAdmin } from "@/lib/ghin/tarjetas";
import type { DatosTarjetaGhin } from "@/lib/supabase/types";

export type AccionState = { mensaje: string } | undefined;

export async function correrRevisionAhora(_prev: AccionState): Promise<AccionState> {
  await requireAdmin();
  const r = await revisionGhin("manual");
  revalidatePath("/admin/ghin");
  if (r.apagada) return { mensaje: "La fuente está apagada (GHIN_DGT_ACTIVO). No se consultó ningún sitio." };
  if (r.error) return { mensaje: `Error: ${r.error}` };
  return {
    mensaje: `Listo: ${r.verificados} verificados, ${r.noEncontrados} no aparecen, ${r.noCoinciden} no coinciden, ${r.conservados} conservados${r.sinRevisar ? `, ${r.sinRevisar} quedaron para la próxima` : ""}.`,
  };
}

export async function verificar(_prev: AccionState, formData: FormData): Promise<AccionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const texto = String(formData.get("handicap") ?? "").trim().replace(",", ".");
  const handicap = texto ? Number(texto) : null;
  if (texto && (handicap === null || Number.isNaN(handicap) || handicap < -10 || handicap > 54)) {
    return { mensaje: "El handicap debe ser un número entre -10 y 54." };
  }
  const { error } = await verificarAMano(id, handicap);
  revalidatePath("/admin/ghin");
  return error ? { mensaje: error.message } : { mensaje: "Verificado." };
}

export async function quitar(_prev: AccionState, formData: FormData): Promise<AccionState> {
  await requireAdmin();
  const { error } = await quitarVerificacion(String(formData.get("id") ?? ""));
  revalidatePath("/admin/ghin");
  return error ? { mensaje: error.message } : { mensaje: "Se quitó la verificación." };
}

function numero(valor: FormDataEntryValue | null): number | null {
  const texto = String(valor ?? "").trim().replace(",", ".");
  if (!texto) return null;
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

function textoONulo(valor: FormDataEntryValue | null): string | null {
  const texto = String(valor ?? "").trim();
  return texto || null;
}

// El admin captura o corrige lo que dice la tarjeta y la evalúa; con
// "forzar" la aprueba aunque alguna regla no pase.
export async function revisarTarjeta(_prev: AccionState, formData: FormData): Promise<AccionState> {
  const admin = await requireAdmin();
  const datos: DatosTarjetaGhin = {
    nombre: textoONulo(formData.get("nombre")),
    ghin: textoONulo(formData.get("ghin")),
    handicap_index: numero(formData.get("handicap_index")),
    club: textoONulo(formData.get("club")),
    asociacion: textoONulo(formData.get("asociacion")),
    fecha_tarjeta: textoONulo(formData.get("fecha_tarjeta")),
    jugadas_12_meses: numero(formData.get("jugadas_12_meses")),
    jugadas_anio: numero(formData.get("jugadas_anio")),
  };
  const r = await revisarTarjetaAdmin(
    String(formData.get("id") ?? ""),
    datos,
    admin.id,
    formData.get("forzar") === "1",
  );
  revalidatePath("/admin/ghin");
  if ("error" in r) return { mensaje: r.error };
  if (r.estado === "aprobada") return { mensaje: `Aprobada: handicap ${r.handicap}.` };
  if (r.estado === "rechazada") return { mensaje: `No pasa: ${r.motivos.join(" ")}` };
  return { mensaje: "Sigue en revisión." };
}

export async function rechazarTarjeta(_prev: AccionState, formData: FormData): Promise<AccionState> {
  const admin = await requireAdmin();
  const { error } = await rechazarTarjetaAdmin(
    String(formData.get("id") ?? ""),
    admin.id,
    String(formData.get("motivo") ?? "").trim(),
  );
  revalidatePath("/admin/ghin");
  return error ? { mensaje: error.message } : { mensaje: "Rechazada." };
}
