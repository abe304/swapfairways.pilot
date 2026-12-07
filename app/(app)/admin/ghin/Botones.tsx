"use client";

import { useActionState } from "react";
import { correrRevisionAhora, quitar, verificar } from "./actions";

const boton =
  "rounded-md border border-swf-verde/30 px-3 py-1.5 text-xs font-medium text-swf-verde hover:bg-swf-verde/5 disabled:opacity-50";

export function BotonRevision() {
  const [state, action, pending] = useActionState(correrRevisionAhora, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <button type="submit" disabled={pending} className={boton}>
        {pending ? "Revisando… (puede tardar unos minutos)" : "Correr revisión ahora"}
      </button>
      {state ? <span className="text-xs text-swf-verde/70">{state.mensaje}</span> : null}
    </form>
  );
}

export function VerificarAMano({ id, verificado }: { id: string; verificado: boolean }) {
  const [sv, accionVerificar, pv] = useActionState(verificar, undefined);
  const [sq, accionQuitar, pq] = useActionState(quitar, undefined);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={accionVerificar} className="flex items-center gap-1">
        <input type="hidden" name="id" value={id} />
        <input
          name="handicap"
          inputMode="decimal"
          placeholder="Handicap"
          aria-label="Handicap verificado"
          className="w-20 rounded-md border border-swf-verde/20 px-2 py-1 text-xs"
        />
        <button type="submit" disabled={pv} className={boton}>
          {verificado ? "Actualizar" : "Verificar"}
        </button>
      </form>
      {verificado ? (
        <form action={accionQuitar}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" disabled={pq} className={boton}>
            Quitar
          </button>
        </form>
      ) : null}
      {sv || sq ? <span className="text-xs text-swf-verde/70">{(sv ?? sq)?.mensaje}</span> : null}
    </div>
  );
}
