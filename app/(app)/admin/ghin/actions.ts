"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { quitarVerificacion, revisionGhin, verificarAMano } from "@/lib/ghin/verificar";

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
