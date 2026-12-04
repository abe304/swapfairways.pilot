"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { cancelarOferta, cambiarHorarioOferta } from "../actions";

function hoyMx() {
  return new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/**
 * Cancelar o cambiar el horario de una ronda propia. Solo se muestra
 * mientras nadie la haya pedido; la base lo vuelve a validar (0029).
 */
export function AdministrarOferta({
  offerId,
  fechaFlexible,
  fecha,
  hora,
  alCancelar,
}: {
  offerId: string;
  fechaFlexible: boolean;
  fecha: string | null;
  hora: string | null;
  /** A dónde ir después de cancelar (p. ej. desde la página de la oferta). */
  alCancelar?: string;
}) {
  const [editando, setEditando] = useState(false);
  const [nuevaFecha, setNuevaFecha] = useState(fecha ?? "");
  const [nuevaHora, setNuevaHora] = useState(hora?.slice(0, 5) ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const correr = (fn: () => Promise<{ error?: string }>, despues?: () => void) =>
    startTransition(async () => {
      setError(null);
      const r = await fn();
      if (r?.error) {
        setError(r.error);
        return;
      }
      despues?.();
      router.refresh();
    });

  return (
    <div className="space-y-2">
      {editando ? (
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor={`fecha-${offerId}`}>Nueva fecha</Label>
            <Input
              id={`fecha-${offerId}`}
              type="date"
              min={hoyMx()}
              value={nuevaFecha}
              onChange={(e) => setNuevaFecha(e.target.value)}
            />
          </div>
          <div className="w-32">
            <Label htmlFor={`hora-${offerId}`}>Hora</Label>
            <Input
              id={`hora-${offerId}`}
              type="time"
              value={nuevaHora}
              onChange={(e) => setNuevaHora(e.target.value)}
            />
          </div>
          <Button
            disabled={pending}
            onClick={() =>
              correr(() => cambiarHorarioOferta(offerId, nuevaFecha, nuevaHora), () => setEditando(false))
            }
          >
            {pending ? "Guardando..." : "Guardar"}
          </Button>
          <Button variant="ghost" disabled={pending} onClick={() => setEditando(false)}>
            No cambiar
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {!fechaFlexible ? (
            <Button variant="secondary" disabled={pending} onClick={() => setEditando(true)}>
              Cambiar fecha u hora
            </Button>
          ) : null}
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("¿Cancelar esta ronda? Dejará de aparecer para los demás socios.")) return;
              correr(
                () => cancelarOferta(offerId),
                () => {
                  if (alCancelar) router.push(alCancelar);
                },
              );
            }}
          >
            {pending ? "Cancelando..." : "Cancelar ronda"}
          </Button>
        </div>
      )}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
