"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { resolverApelacion, resolverFalta } from "./actions";

/** Botones para confirmar/descartar una falta, o aceptar/rechazar su apelación. */
export function ResolverFalta({ faltaId, modo }: { faltaId: string; modo: "falta" | "apelacion" }) {
  const [nota, setNota] = useState("");
  const [grave, setGrave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const correr = (fn: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      setError(null);
      const r = await fn();
      if (r.error) setError(r.error);
      else router.refresh();
    });

  return (
    <div className="mt-2 space-y-2">
      <Input placeholder="Nota para el socio (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        {modo === "falta" ? (
          <>
            <Button variant="danger" disabled={pending} onClick={() => correr(() => resolverFalta(faltaId, true, grave, nota))}>
              Confirmar falta
            </Button>
            <label className="flex items-center gap-1 text-xs text-swf-verde">
              <input type="checkbox" checked={grave} onChange={(e) => setGrave(e.target.checked)} />
              Grave (baja inmediata)
            </label>
            <Button variant="ghost" disabled={pending} onClick={() => correr(() => resolverFalta(faltaId, false, false, nota))}>
              Descartar
            </Button>
          </>
        ) : (
          <>
            <Button disabled={pending} onClick={() => correr(() => resolverApelacion(faltaId, true, nota))}>
              Aceptar apelación (anular)
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => correr(() => resolverApelacion(faltaId, false, nota))}>
              Rechazar apelación
            </Button>
          </>
        )}
      </div>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
