"use client";

import { useActionState } from "react";
import type { DatosTarjetaGhin } from "@/lib/supabase/types";
import { rechazarTarjeta, revisarTarjeta } from "./actions";

const campo = "w-full rounded-md border border-swf-verde/20 px-2 py-1 text-xs";
const boton =
  "rounded-md border border-swf-verde/30 px-3 py-1.5 text-xs font-medium text-swf-verde hover:bg-swf-verde/5 disabled:opacity-50";

export function RevisarTarjeta({ id, datos }: { id: string; datos: DatosTarjetaGhin | null }) {
  const [sr, accionRevisar, pr] = useActionState(revisarTarjeta, undefined);
  const [sx, accionRechazar, px] = useActionState(rechazarTarjeta, undefined);
  const d = datos ?? ({} as Partial<DatosTarjetaGhin>);
  return (
    <div className="space-y-2">
      <form action={accionRevisar} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <input type="hidden" name="id" value={id} />
        <label className="col-span-2 text-xs text-swf-verde/70">
          Nombre
          <input name="nombre" defaultValue={d.nombre ?? ""} className={campo} />
        </label>
        <label className="text-xs text-swf-verde/70">
          GHIN
          <input name="ghin" defaultValue={d.ghin ?? ""} className={campo} />
        </label>
        <label className="text-xs text-swf-verde/70">
          Handicap index
          <input name="handicap_index" inputMode="decimal" defaultValue={d.handicap_index ?? ""} className={campo} />
        </label>
        <label className="text-xs text-swf-verde/70">
          Fecha de la tarjeta
          <input name="fecha_tarjeta" type="date" defaultValue={d.fecha_tarjeta ?? ""} className={campo} />
        </label>
        <label className="text-xs text-swf-verde/70">
          Jugadas últimos 12 meses
          <input name="jugadas_12_meses" inputMode="numeric" defaultValue={d.jugadas_12_meses ?? ""} className={campo} />
        </label>
        <label className="text-xs text-swf-verde/70">
          Club
          <input name="club" defaultValue={d.club ?? ""} className={campo} />
        </label>
        <label className="text-xs text-swf-verde/70">
          Asociación
          <input name="asociacion" defaultValue={d.asociacion ?? ""} className={campo} />
        </label>
        <input type="hidden" name="jugadas_anio" value={d.jugadas_anio ?? ""} />
        <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-4">
          <button type="submit" disabled={pr} className={boton}>
            Revisar y aprobar
          </button>
          <button type="submit" name="forzar" value="1" disabled={pr} className={boton}>
            Aprobar aunque no pase
          </button>
        </div>
      </form>
      <form action={accionRechazar} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input name="motivo" placeholder="Motivo del rechazo (lo ve el socio)" className={`${campo} max-w-xs`} />
        <button type="submit" disabled={px} className={boton}>
          Rechazar
        </button>
      </form>
      {sr || sx ? <p className="text-xs text-swf-verde/80">{(sr ?? sx)?.mensaje}</p> : null}
    </div>
  );
}
