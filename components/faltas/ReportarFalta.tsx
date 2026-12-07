"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Select, Textarea } from "@/components/ui/Field";
import { reportarFalta } from "@/lib/faltas-actions";
import { TIPOS_FALTA, TIPOS_REPORTABLES, type TipoFalta } from "@/lib/faltas";

/** Botón "Reportar" de una ronda: abre un formulario corto. */
export function ReportarFalta({ requestId, nombre }: { requestId: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<TipoFalta | "">("");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [pending, startTransition] = useTransition();

  if (enviado) {
    return <p className="text-xs text-swf-verde/70">Reporte enviado. Lo revisamos y te avisamos.</p>;
  }
  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="text-xs text-swf-verde/60 underline hover:text-red-700">
        Reportar
      </button>
    );
  }
  return (
    <div className="w-full rounded-md border border-swf-verde/15 bg-swf-crema p-3">
      <p className="mb-2 text-sm font-medium text-swf-verde">Reportar a {nombre}</p>
      <Select value={tipo} onChange={(e) => setTipo(e.target.value as TipoFalta)} aria-label="Qué pasó">
        <option value="">¿Qué pasó?</option>
        {TIPOS_REPORTABLES.map((t) => (
          <option key={t} value={t}>
            {TIPOS_FALTA[t].label}
          </option>
        ))}
      </Select>
      <Textarea
        className="mt-2"
        placeholder="Cuéntanos qué pasó, con el mayor detalle posible."
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      <p className="mt-1 text-xs text-swf-verde/60">
        El equipo de SwapFairways lo revisa antes de que cuente como falta. Ver{" "}
        <a href="/reglas#faltas" className="underline">reglas</a>.
      </p>
      <div className="mt-2 flex gap-2">
        <Button
          variant="danger"
          disabled={pending || !tipo || !texto.trim()}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const r = await reportarFalta(requestId, tipo as TipoFalta, texto);
              if (r.error) setError(r.error);
              else setEnviado(true);
            })
          }
        >
          {pending ? "Enviando..." : "Enviar reporte"}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
      {error ? <p className="mt-2 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
