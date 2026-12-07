"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { subirTarjetaGhin, type TarjetaState } from "./tarjeta-actions";

// Reduce la captura a JPEG de máximo 2000 px (legible y de menos de 1 MB).
// Si el navegador no puede leerla, se manda tal cual.
async function prepararImagen(file: File): Promise<File> {
  const LADO_MAX = 2000;
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, LADO_MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (!blob) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "tarjeta";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function SubirTarjeta() {
  const [estado, accion, enviando] = useActionState<TarjetaState, FormData>(subirTarjetaGhin, undefined);
  const [preparando, setPreparando] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const ocupado = enviando || preparando;

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setPreparando(true);
    const listo = await prepararImagen(archivo);
    setPreparando(false);
    const datos = new FormData();
    datos.set("tarjeta", listo);
    startTransition(() => accion(datos));
    if (entrada.current) entrada.current.value = "";
  }

  return (
    <div className="mt-3 rounded-md border border-dashed border-swf-verde/30 p-3">
      <p className="text-sm font-medium text-swf-verde">Verifica tu handicap con tu tarjeta GHIN</p>
      <p className="mt-1 text-xs text-swf-verde/70">
        Abre la app o la página de GHIN, toma una captura de tu tarjeta de handicap (con tu nombre, número GHIN,
        handicap index, fecha e historial de jugadas) y súbela aquí. Debe ser de los últimos 30 días y mostrar al
        menos 4 jugadas en los últimos 12 meses.
      </p>
      <label className="mt-2 inline-flex cursor-pointer items-center rounded-md bg-swf-verde px-3 py-1.5 text-xs font-medium text-swf-crema hover:bg-swf-verde-claro">
        {ocupado ? "Revisando tu tarjeta…" : "Subir captura"}
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={ocupado}
          onChange={alElegir}
        />
      </label>
      {estado && !ocupado ? <Resultado estado={estado} /> : null}
    </div>
  );
}

function Resultado({ estado }: { estado: NonNullable<TarjetaState> }) {
  if ("error" in estado) return <p className="mt-2 text-xs text-red-700">{estado.error}</p>;
  if (estado.estado === "aprobada") {
    return (
      <p className="mt-2 text-xs text-swf-verde">
        ¡Listo! Tu GHIN quedó verificado con handicap {estado.handicap}.
      </p>
    );
  }
  if (estado.estado === "revision") {
    return (
      <p className="mt-2 text-xs text-swf-verde/80">
        Recibimos tu tarjeta. La revisaremos en las próximas horas y te pondremos la palomita si todo coincide.
      </p>
    );
  }
  return (
    <div className="mt-2 text-xs text-red-700">
      <p>No pudimos verificar tu tarjeta:</p>
      <ul className="ml-4 list-disc">
        {estado.motivos.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </div>
  );
}
