"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { apelarFalta } from "@/lib/faltas-actions";

export function ApelarFalta({ faltaId }: { faltaId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="text-xs text-swf-verde underline">
        Apelar
      </button>
    );
  }
  return (
    <div className="mt-2">
      <Textarea placeholder="Explica por qué crees que esta falta es injusta." value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div className="mt-2 flex gap-2">
        <Button
          disabled={pending || !texto.trim()}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const r = await apelarFalta(faltaId, texto);
              if (r.error) setError(r.error);
              else router.refresh();
            })
          }
        >
          {pending ? "Enviando..." : "Enviar apelación"}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
      {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
