"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { cancelRequest } from "./actions";

/**
 * Cancelar una solicitud o una ronda confirmada. Antes pide confirmación con
 * el aviso que corresponde (p. ej. que se cobran los créditos si faltan
 * menos de 24 h).
 */
export function CancelarRonda({
  requestId,
  label = "Cancelar ronda",
  aviso,
}: {
  requestId: string;
  label?: string;
  aviso: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <div>
      <Button
        variant="ghost"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(aviso)) return;
          startTransition(async () => {
            setError(null);
            const r = await cancelRequest(requestId);
            if (r?.error) setError(r.error);
            else router.refresh();
          });
        }}
      >
        {pending ? "Cancelando..." : label}
      </Button>
      {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
