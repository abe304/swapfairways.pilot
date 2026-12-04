"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { avisarCancelacion, avisarConfirmada, avisarContrapropuesta, avisarFechaElegida } from "@/lib/rondas";

type Resultado = { error?: string; success?: boolean };

function refrescar() {
  revalidatePath("/mis-rondas");
  revalidatePath("/ofertas", "layout");
  revalidatePath("/creditos");
}

async function callRpc(
  fn: "approve_request" | "reject_request" | "mark_request_played" | "cancel_request",
  requestId: string,
): Promise<Resultado> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_request_id: requestId });
  refrescar();
  if (error) return { error: error.message };
  return { success: true };
}

// Los avisos son best-effort: si fallan (Resend o service role sin
// configurar, modo demo) no deshacen la acción que ya se guardó.
async function avisar(nombre: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    console.error(`[mis-rondas] No se pudo enviar el aviso (${nombre}):`, err);
  }
}

/** El anfitrión acepta la fecha propuesta (o la de la oferta). */
export async function approveRequest(requestId: string) {
  const result = await callRpc("approve_request", requestId);
  if (!result.error) await avisar("confirmada", () => avisarConfirmada(requestId));
  return result;
}

export async function rejectRequest(requestId: string) {
  return callRpc("reject_request", requestId);
}

export async function markPlayed(requestId: string) {
  return callRpc("mark_request_played", requestId);
}

/** Invitado o anfitrión cancelan. El invitado con menos de 24 h paga la ronda. */
export async function cancelRequest(requestId: string) {
  const supabase = await createClient();
  const { data: antes } = await supabase.from("requests").select("estado").eq("id", requestId).single();
  const result = await callRpc("cancel_request", requestId);
  // Solo se avisa si la ronda estaba confirmada (retirar una solicitud
  // pendiente no le importa a nadie más).
  if (!result.error && antes?.estado === "aprobado") {
    await avisar("cancelación", () => avisarCancelacion(requestId));
  }
  return result;
}

/** El anfitrión no puede en la fecha propuesta y ofrece 2 opciones. */
export async function proponerFechas(
  requestId: string,
  opciones: { fecha: string; hora: string }[],
): Promise<Resultado> {
  const [a, b] = opciones;
  if (!a?.fecha || !a?.hora || !b?.fecha || !b?.hora) {
    return { error: "Propón dos fechas, cada una con su hora." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("proponer_fechas", {
    p_request_id: requestId,
    p_fecha1: a.fecha,
    p_hora1: a.hora,
    p_fecha2: b.fecha,
    p_hora2: b.hora,
  });
  refrescar();
  if (error) return { error: error.message };
  await avisar("contrapropuesta", () => avisarContrapropuesta(requestId));
  return { success: true };
}

/** El invitado elige una de las 2 fechas del anfitrión: queda confirmada. */
export async function elegirFecha(requestId: string, opcion: 1 | 2): Promise<Resultado> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("elegir_fecha", { p_request_id: requestId, p_opcion: opcion });
  refrescar();
  if (error) return { error: error.message };
  await avisar("confirmada", () => avisarConfirmada(requestId));
  await avisar("fecha elegida", () => avisarFechaElegida(requestId));
  return { success: true };
}
