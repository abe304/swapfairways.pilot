"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { procesarTarjeta, type ResultadoTarjeta } from "@/lib/ghin/tarjetas";

export type TarjetaState = ResultadoTarjeta | undefined;

// El socio sube la captura de su tarjeta USGA GHIN (ver lib/ghin/tarjetas.ts).
export async function subirTarjetaGhin(_prev: TarjetaState, formData: FormData): Promise<TarjetaState> {
  const perfil = await requireProfile();
  const archivo = formData.get("tarjeta");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige la imagen de tu tarjeta." };
  const resultado = await procesarTarjeta(perfil, archivo);
  revalidatePath("/perfil");
  revalidatePath(`/perfil/${perfil.id}`);
  return resultado;
}
