"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { avisarNuevaSolicitud } from "@/lib/rondas";
import { insertOffers, parseCostos, totalCostos } from "@/lib/offers";
import { enviarCreditosActivados } from "@/lib/correos/enviar";
import { getSiteUrl } from "@/lib/site";
import { momentoSalida } from "@/lib/utils";
import { invitadoPagaGreenFee, type ClubAcceso, type GreenFeePaga } from "@/lib/niveles";

// Fecha de hoy en hora del centro de México (UTC-6, sin horario de verano):
// el servidor corre en UTC y "hoy" para el socio no es el "hoy" del servidor
// después de las 6pm.
function hoyEnMexico() {
  return new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const MAX_PASES = 3;

export async function createOffer(_prevState: unknown, formData: FormData) {
  const profile = await requireProfile();

  const club_id = String(formData.get("club_id") ?? "");
  const flexible = formData.get("fecha_flexible") === "on";
  const caddie_compartido = formData.get("caddie_compartido") === "on";
  const carrito_compartido = formData.get("carrito_compartido") === "on";
  const nota = String(formData.get("nota") ?? "").trim();

  if (!club_id) {
    return { error: "Selecciona un club de la lista." };
  }
  if (!profile.club_id) {
    return {
      error: "Completa tu club en tu perfil antes de publicar una oferta.",
    };
  }

  // Con disponibilidad flexible no se pide ninguna fecha y los pases son los
  // de esa única oferta. Con fecha fija cada fecha trae sus propios pases
  // ("fecha|hora|pases"), más el par que haya quedado capturado en los campos
  // sin presionar "+ Agregar".
  const pasesValidos = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_PASES;
  const errorPases = `Los pases deben ser un número entre 1 y ${MAX_PASES}.`;

  const pares: Array<{ fecha: string; hora: string; pases: number }> = [];
  let pasesFlexible = 1;
  if (flexible) {
    pasesFlexible = Number(formData.get("pases_disponibles") ?? 1);
    if (!pasesValidos(pasesFlexible)) return { error: errorPases };
  } else {
    for (const pair of formData.getAll("fecha_hora_pairs").map(String)) {
      const [fecha, hora, pasesRaw] = pair.split("|");
      if (!fecha || !hora) continue;
      const pases = Number(pasesRaw ?? 1);
      if (!pasesValidos(pases)) return { error: errorPases };
      pares.push({ fecha, hora, pases });
    }
    const fechaPendiente = String(formData.get("fecha_pendiente") ?? "").trim();
    const horaPendiente = String(formData.get("hora_pendiente") ?? "").trim();
    if (fechaPendiente && horaPendiente) {
      const pases = Number(formData.get("pases_pendiente") ?? 1);
      if (!pasesValidos(pases)) return { error: errorPases };
      pares.push({ fecha: fechaPendiente, hora: horaPendiente, pases });
    } else if (fechaPendiente) {
      return { error: "Falta la hora de la fecha que elegiste." };
    } else if (horaPendiente && pares.length === 0) {
      return { error: "Elige también la fecha para la hora que indicaste." };
    }

    if (pares.length === 0) {
      return {
        error:
          "Agrega al menos una fecha con su hora, o marca \"Disponibilidad flexible\" para publicar sin fecha fija.",
      };
    }
    const hoy = hoyEnMexico();
    if (pares.some((p) => p.fecha < hoy)) {
      return { error: "Una de las fechas ya pasó. Elige fechas de hoy en adelante." };
    }
  }

  const parsed = parseCostos(formData);
  if ("error" in parsed) return { error: parsed.error };
  const { costos } = parsed;

  const supabase = await createClient();

  // En clubes con green fee o públicos el green fee siempre lo paga el
  // invitado: el anfitrión nunca lo cubre (migración 0025).
  const { data: club } = await supabase.from("clubs").select("acceso").eq("id", club_id).single();
  const green_fee_paga: GreenFeePaga | null = invitadoPagaGreenFee(club?.acceso as ClubAcceso | undefined)
    ? "invitado"
    : null;

  const base = {
    host_id: profile.id,
    club_id,
    caddie_compartido,
    carrito_compartido,
    green_fee_paga,
    ...costos,
    // costo_estimado guarda lo que paga el invitado en total: carrito y caddie
    // compartidos ya divididos entre 2 (los costos guardan el monto completo).
    costo_estimado: totalCostos(costos, { carrito: carrito_compartido, caddie: caddie_compartido }),
    nota: nota || null,
  };

  // Fecha flexible: una sola oferta sin fecha/hora fija, a coordinar con
  // quien solicite unirse. Fecha fija: una oferta por cada par fecha+hora
  // (cada fecha puede tener su propia hora; se descartan pares repetidos).
  const unicos = Array.from(new Map(pares.map((p) => [`${p.fecha}|${p.hora}`, p])).values());
  const rows = flexible
    ? [{ ...base, pases_disponibles: pasesFlexible, fecha_flexible: true }]
    : unicos.map(({ fecha, hora, pases }) => ({
        ...base,
        fecha,
        hora,
        pases_disponibles: pases,
        fecha_flexible: false,
      }));

  const { data, error } = await insertOffers(supabase, rows);

  if (error || !data || data.length === 0) {
    console.error("[createOffer] Error publicando oferta:", error);
    return {
      error: error
        ? `No pudimos publicar tu oferta (${error.message}).`
        : "No pudimos publicar tu oferta. Intenta de nuevo.",
    };
  }

  // T2 · si fue su primera oferta, avisa que se activaron sus créditos.
  try {
    await enviarCreditosActivados({
      userId: profile.id,
      nombre: profile.nombre,
      sitio: await getSiteUrl(),
      clubId: club_id,
      ofertas: rows.map((r) => ({
        fecha: "fecha" in r ? r.fecha : null,
        hora: "hora" in r ? r.hora : null,
        fecha_flexible: !!r.fecha_flexible,
      })),
    });
  } catch (err) {
    console.error("[createOffer] No se pudo enviar el aviso de créditos:", err);
  }

  revalidatePath("/ofertas");
  if (data.length === 1) {
    redirect(`/ofertas/${data[0].id}`);
  }
  redirect("/mis-rondas");
}

export async function solicitarUnion(offerId: string, fecha?: string, hora?: string) {
  await requireProfile();
  const supabase = await createClient();
  // Una salida que ya empezó no se puede solicitar (se muestra "En curso").
  const { data: oferta } = await supabase
    .from("tee_time_offers")
    .select("fecha, hora, fecha_flexible")
    .eq("id", offerId)
    .single();
  if (oferta && momentoSalida(oferta) !== "futura") {
    return { error: "Esta salida ya empezó; ya no se puede solicitar." };
  }
  if (fecha && hora && momentoSalida({ fecha, hora }) !== "futura") {
    return { error: "Esa fecha y hora ya pasaron. Propón otra." };
  }
  const { data, error } = await supabase.rpc("create_join_request", {
    p_offer_id: offerId,
    ...(fecha ? { p_fecha: fecha } : {}),
    ...(hora ? { p_hora: hora } : {}),
  });

  revalidatePath(`/ofertas/${offerId}`);
  revalidatePath("/mis-rondas");

  if (error) {
    return { error: error.message };
  }

  try {
    const requestId = (data as { id?: string } | null)?.id;
    if (requestId) await avisarNuevaSolicitud(requestId);
  } catch (err) {
    console.error("[solicitarUnion] No se pudo notificar al anfitrión:", err);
  }

  return { success: true };
}

// ---------- El anfitrión cancela o cambia el horario de su ronda ----------
// Las reglas (solo el anfitrión, ronda activa, nadie la ha pedido, fecha no
// pasada) viven en la base: migración 0029.

export async function cancelarOferta(offerId: string): Promise<{ error?: string; success?: boolean }> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_oferta", { p_offer_id: offerId });
  revalidatePath("/ofertas", "layout");
  revalidatePath("/mis-rondas");
  if (error) return { error: error.message };
  return { success: true };
}

export async function cambiarHorarioOferta(
  offerId: string,
  fecha: string,
  hora: string,
): Promise<{ error?: string; success?: boolean }> {
  await requireProfile();
  if (!fecha || !hora) return { error: "Elige fecha y hora." };
  if (fecha < hoyEnMexico()) return { error: "La fecha no puede ser anterior a hoy." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cambiar_horario_oferta", {
    p_offer_id: offerId,
    p_fecha: fecha,
    p_hora: hora,
  });
  revalidatePath("/ofertas", "layout");
  revalidatePath("/mis-rondas");
  if (error) return { error: error.message };
  return { success: true };
}
