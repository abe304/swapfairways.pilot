"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { proponerFechas } from "./actions";

const hoy = () => new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** El anfitrión no puede en la fecha propuesta y ofrece 2 opciones. */
export function ProponerFechas({ requestId }: { requestId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [opciones, setOpciones] = useState([
    { fecha: "", hora: "08:00" },
    { fecha: "", hora: "08:00" },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!abierto) {
    return (
      <Button variant="ghost" onClick={() => setAbierto(true)}>
        Proponer otras fechas
      </Button>
    );
  }

  const cambiar = (i: number, campo: "fecha" | "hora", valor: string) =>
    setOpciones((ops) => ops.map((o, j) => (j === i ? { ...o, [campo]: valor } : o)));

  return (
    <div className="w-full rounded-md border border-swf-verde/15 bg-swf-crema p-3">
      <p className="mb-2 text-sm font-medium text-swf-verde">Propón dos fechas que te funcionen</p>
      {opciones.map((o, i) => (
        <div key={i} className="mb-2 flex gap-2">
          <span className="w-5 pt-2 text-sm text-swf-verde/60">{i + 1}.</span>
          <Input
            type="date"
            min={hoy()}
            value={o.fecha}
            onChange={(e) => cambiar(i, "fecha", e.target.value)}
            className="flex-1"
            aria-label={`Fecha opción ${i + 1}`}
          />
          <Input
            type="time"
            value={o.hora}
            onChange={(e) => cambiar(i, "hora", e.target.value)}
            className="w-28"
            aria-label={`Hora opción ${i + 1}`}
          />
        </div>
      ))}
      <p className="mb-3 text-xs text-swf-verde/60">Tu invitado elige una y la ronda queda confirmada.</p>
      <div className="flex gap-2">
        <Button
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const r = await proponerFechas(requestId, opciones);
              if (r?.error) setError(r.error);
              else router.refresh();
            })
          }
        >
          {pending ? "Enviando..." : "Enviar opciones"}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
      {error ? <p className="mt-2 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
