"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { TIPOS_REPORTABLES, type TipoFalta } from "@/lib/faltas";

type Resultado = { error?: string; success?: boolean };

/** Reportar a la otra persona de una ronda. Entra "en revisión" para el admin. */
export async function reportarFalta(requestId: string, tipo: TipoFalta, descripcion: string): Promise<Resultado> {
  await requireProfile();
  if (!TIPOS_REPORTABLES.includes(tipo)) return { error: "Elige qué pasó." };
  if (!descripcion.trim()) return { error: "Cuéntanos qué pasó." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reportar_falta", {
    p_request_id: requestId,
    p_tipo: tipo,
    p_descripcion: descripcion.trim(),
  });
  revalidatePath("/mis-rondas");
  revalidatePath("/admin/faltas");
  if (error) return { error: error.message };
  return { success: true };
}

/** Apelar una falta confirmada (14 días). */
export async function apelarFalta(faltaId: string, texto: string): Promise<Resultado> {
  await requireProfile();
  if (!texto.trim()) return { error: "Explica por qué apelas." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("apelar_falta", { p_falta_id: faltaId, p_texto: texto.trim() });
  revalidatePath("/perfil");
  revalidatePath("/admin/faltas");
  if (error) return { error: error.message };
  return { success: true };
}
