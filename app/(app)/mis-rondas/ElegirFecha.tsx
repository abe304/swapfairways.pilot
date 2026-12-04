"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { elegirFecha } from "./actions";

/** El invitado elige una de las 2 fechas que propuso el anfitrión. */
export function ElegirFecha({
  requestId,
  opciones,
}: {
  requestId: string;
  /** Etiquetas ya formateadas de las 2 opciones, con sus créditos. */
  opciones: { label: string; creditos: string }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <div className="space-y-2">
      <p className="text-sm text-swf-verde">Tu anfitrión propone estas fechas. Elige una y queda confirmada:</p>
      {opciones.map((o, i) => (
        <Button
          key={i}
          variant={i === 0 ? "primary" : "secondary"}
          className="w-full justify-between text-left"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setElegida(i);
              const r = await elegirFecha(requestId, (i + 1) as 1 | 2);
              if (r?.error) setError(r.error);
              else router.refresh();
            })
          }
        >
          <span>{pending && elegida === i ? "Confirmando..." : o.label}</span>
          <span className="text-xs opacity-80">{o.creditos}</span>
        </Button>
      ))}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
