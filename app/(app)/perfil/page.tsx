import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { ProfileForm } from "./ProfileForm";
import { Card } from "@/components/ui/Card";
import { InviteCard } from "./InviteCard";
import { HandicapGhin } from "@/components/HandicapGhin";
import { ESTADO_GHIN } from "@/lib/ghin/formato";
import type { Club } from "@/lib/supabase/types";
import Link from "next/link";
import { MisFaltas } from "@/components/faltas/MisFaltas";
import type { Falta } from "@/lib/faltas";

export default async function PerfilPage({
  searchParams,
}: {
  searchParams: Promise<{ bienvenida?: string; contrasena?: string }>;
}) {
  const { bienvenida, contrasena } = await searchParams;
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: clubs } = await supabase.from("clubs").select("*").order("nombre");
  const { data: contact } = await supabase
    .from("profile_contacts")
    .select("telefono")
    .eq("user_id", profile.id)
    .maybeSingle();
  const { data: profileClubsRaw } = await supabase
    .from("profile_clubs")
    .select("clubs(*)")
    .eq("profile_id", profile.id);
  const otrosClubesIniciales = (
    (profileClubsRaw as unknown as { clubs: Club | null }[] | null) ?? []
  )
    .map((pc) => pc.clubs)
    .filter((c): c is Club => c !== null && c.id !== profile.club_id);

  const { data: faltas } = await supabase
    .from("faltas")
    .select("*")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-lg">
      {bienvenida ? (
        <Card className="mb-6 border-swf-dorado bg-swf-dorado/10">
          <p className="text-sm text-swf-verde">
            ¡Bienvenido a SwapFairways! Completa tu perfil y publica tu primera oferta:
            al hacerlo se activan tus 3 créditos de bienvenida para jugar en otros clubes.
          </p>
        </Card>
      ) : null}
      {contrasena ? (
        <Card className="mb-6 border-swf-dorado bg-swf-dorado/10">
          <p className="text-sm text-swf-verde">Listo: tu contraseña se cambió.</p>
        </Card>
      ) : null}
      <h1 className="mb-6 text-2xl font-semibold text-swf-verde">Tu perfil</h1>
      <InviteCard profileId={profile.id} />
      <Card className="mb-6">
        <h2 className="text-sm font-semibold text-swf-verde">Tu handicap</h2>
        <HandicapGhin profile={profile} />
        <p className="mt-2 text-xs text-swf-verde/60">
          {!profile.ghin_id
            ? "Captura tu GHIN abajo para que podamos verificarlo. Sin GHIN se muestra el handicap que escribas."
            : profile.ghin_estado === "verificado"
              ? "Tu GHIN coincide con las listas públicas de handicap. Lo revisamos cada lunes."
              : profile.ghin_estado === "no_encontrado" || profile.ghin_estado === "no_coincide"
                ? `${ESTADO_GHIN[profile.ghin_estado]}. Por ahora se muestra el handicap que capturaste; si crees que es un error, escríbenos.`
                : "Revisamos los GHIN cada lunes. Mientras tanto se muestra el handicap que capturaste."}
        </p>
      </Card>
      <MisFaltas
        faltas={(faltas ?? []) as Falta[]}
        suspendidoHasta={profile.suspendido_hasta ?? null}
        enRevision={!!profile.en_revision}
      />
      <ProfileForm
        profile={profile}
        clubs={clubs ?? []}
        telefono={contact?.telefono ?? ""}
        otrosClubesIniciales={otrosClubesIniciales}
      />
      <p className="mt-6 text-center text-xs text-swf-verde/60">
        <Link href="/reglas" className="underline">Reglas de las salidas</Link> ·{" "}
        <Link href="/guias" className="underline">Guías</Link> ·{" "}
        <Link href="/terminos" className="underline">Términos y condiciones</Link> ·{" "}
        <Link href="/politica-creditos" className="underline">Política de créditos</Link>
      </p>
    </div>
  );
}
