import type { Profile } from "@/lib/supabase/types";
import { formatFechaCorta } from "@/lib/ghin/formato";

type Datos = Pick<
  Profile,
  "handicap_manual" | "ghin_id" | "ghin_estado" | "handicap_verificado" | "ghin_verificado_at"
>;

/** Handicap del socio con la palomita de GHIN verificado (migración 0030). */
export function HandicapGhin({ profile, mostrarGhin = true }: { profile: Datos; mostrarGhin?: boolean }) {
  const verificado = profile.ghin_estado === "verificado";
  const handicap =
    verificado && profile.handicap_verificado != null ? profile.handicap_verificado : profile.handicap_manual;
  const handicapVerificado = verificado && profile.handicap_verificado != null;

  return (
    <div className="mt-1 space-y-0.5 text-sm text-swf-verde/70">
      {handicap != null ? (
        <p>
          Handicap: <span className="font-medium text-swf-verde">{handicap}</span>
          {handicap != null && !handicapVerificado ? <span className="text-xs"> (capturado por el socio)</span> : null}
        </p>
      ) : null}
      {mostrarGhin && profile.ghin_id ? (
        <p className="flex flex-wrap items-center gap-1.5">
          <span>GHIN: {profile.ghin_id}</span>
          {verificado ? <PalomitaGhin /> : null}
        </p>
      ) : null}
      {verificado && profile.ghin_verificado_at ? (
        <p className="text-xs">Actualizado el {formatFechaCorta(profile.ghin_verificado_at)}</p>
      ) : null}
    </div>
  );
}

export function PalomitaGhin() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-swf-verde px-2 py-0.5 text-xs font-medium text-swf-crema"
      title="Su GHIN y su nombre coinciden con las listas públicas de handicap"
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-3 w-3" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z"
          clipRule="evenodd"
        />
      </svg>
      GHIN verificado
    </span>
  );
}
