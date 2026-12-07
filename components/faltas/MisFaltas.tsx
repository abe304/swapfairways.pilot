import Link from "next/link";
import { Badge, Card } from "@/components/ui/Card";
import { CONSECUENCIA, ESTADO_FALTA, TIPOS_FALTA, puedeApelar, vigente, type Falta } from "@/lib/faltas";
import { ApelarFalta } from "./ApelarFalta";

const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) : "";

/** Faltas del socio en su perfil, con su estado, consecuencia y la opción de apelar. */
export function MisFaltas({
  faltas,
  suspendidoHasta,
  enRevision,
}: {
  faltas: Falta[];
  suspendidoHasta: string | null;
  enRevision: boolean;
}) {
  const suspendido = !!suspendidoHasta && new Date(suspendidoHasta) > new Date();
  const visibles = faltas.filter((f) => f.estado !== "descartada");
  const vigentes = visibles.filter(vigente).length;

  return (
    <Card className={`mb-6 ${suspendido || enRevision ? "border-red-300" : ""}`}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-swf-verde">Faltas y amonestaciones</h2>
        <Link href="/reglas#amonestaciones" className="text-xs text-swf-verde/60 underline">
          Ver reglas
        </Link>
      </div>
      {suspendido ? (
        <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          Tu cuenta está suspendida hasta el {fecha(suspendidoHasta)}: no puedes solicitar ni publicar rondas.
        </p>
      ) : null}
      {enRevision ? (
        <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
          Tu cuenta está en revisión por acumular faltas. El equipo de SwapFairways te contactará.
        </p>
      ) : null}
      {visibles.length === 0 ? (
        <p className="mt-2 text-sm text-swf-verde/70">No tienes faltas. ¡Gracias por cuidar la comunidad!</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-swf-verde/60">
            {vigentes} vigente{vigentes === 1 ? "" : "s"}. La primera vence a los 6 meses y las siguientes a los 12.
          </p>
          <ul className="mt-3 space-y-2">
            {visibles.map((f) => (
              <li key={f.id} className="rounded-md bg-swf-crema px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-swf-verde">{TIPOS_FALTA[f.tipo]?.label ?? f.tipo}</span>
                  <Badge tone={f.estado === "confirmada" ? "danger" : f.estado === "anulada" ? "default" : "warning"}>
                    {ESTADO_FALTA[f.estado]}
                  </Badge>
                  {f.consecuencia && f.estado !== "anulada" ? <Badge>{CONSECUENCIA[f.consecuencia]}</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-swf-verde/60">
                  {fecha(f.created_at)}
                  {f.vence_at && f.estado !== "anulada" ? ` · vence el ${fecha(f.vence_at)}` : ""}
                  {f.nota_admin ? ` · Nota del equipo: ${f.nota_admin}` : ""}
                </p>
                {puedeApelar(f) ? <ApelarFalta faltaId={f.id} /> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
