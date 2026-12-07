"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { solicitarUnion } from "../actions";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { creditosRonda, formatCreditos, type ClubAcceso, type ClubNivel } from "@/lib/niveles";

const hoy = () => new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function RequestButton({
  offerId,
  club,
  proponerFecha,
  fechaOferta,
  horaOferta,
}: {
  offerId: string;
  club: { costo_creditos: number; nivel: ClubNivel; acceso: ClubAcceso } | null;
  /** true si la oferta no tiene fecha y hora fijas: el invitado propone (0028). */
  proponerFecha: boolean;
  fechaOferta: string | null;
  horaOferta: string | null;
}) {
  const [fecha, setFecha] = useState(fechaOferta ?? "");
  const [hora, setHora] = useState(horaOferta?.slice(0, 5) ?? "08:00");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const usarFecha = proponerFecha ? fecha : fechaOferta;
  const usarHora = proponerFecha ? hora : horaOferta;
  const { invitado } = creditosRonda(club, usarFecha, usarHora);
  const premiumOGold = club?.nivel === "premium" || club?.nivel === "gold";

  return (
    <div>
      {proponerFecha ? (
        <div className="mb-3">
          <p className="mb-2 text-sm text-swf-verde">
            Esta ronda no tiene fecha fija. Propón cuándo te gustaría jugar: el anfitrión la acepta o te
            ofrece dos opciones.
          </p>
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="fecha_propuesta">Fecha</Label>
              <Input
                id="fecha_propuesta"
                type="date"
                min={hoy()}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
            </div>
            <div className="w-32">
              <Label htmlFor="hora_propuesta">Hora</Label>
              <Input id="hora_propuesta" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>
          {premiumOGold ? (
            <p className="mt-2 text-xs text-swf-verde/60">
              Sábado y domingo de 7:00 a 11:00 la ronda vale ½ crédito más.
            </p>
          ) : null}
        </div>
      ) : null}
      <Button
        disabled={pending || (proponerFecha && (!fecha || !hora))}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = proponerFecha
              ? await solicitarUnion(offerId, fecha, hora)
              : await solicitarUnion(offerId);
            if (result?.error) {
              setError(result.error);
            } else {
              router.refresh();
            }
          })
        }
      >
        {pending ? "Enviando..." : `Solicitar unión (${formatCreditos(invitado)})`}
      </Button>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
      <p className="mt-2 text-xs text-swf-verde/60">
        Al solicitar aceptas las{" "}
        <a href="/reglas" className="underline">
          reglas de las salidas
        </a>
        : llegar puntual, respetar el reglamento del club y cancelar con más de 24 horas.
      </p>
    </div>
  );
}
