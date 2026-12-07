import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Card } from "@/components/ui/Card";
import { PalomitaGhin } from "@/components/HandicapGhin";
import { dbServicio } from "@/lib/equipo/datos";
import { fuenteDgtActiva } from "@/lib/ghin/fuentes";
import { ESTADO_GHIN, formatFechaCorta } from "@/lib/ghin/formato";
import { MOCK_MODE } from "@/lib/mock/is-mock";
import { BotonRevision, VerificarAMano } from "./Botones";
import { RevisarTarjeta } from "./RevisarTarjeta";
import { urlTarjeta } from "@/lib/ghin/tarjetas";
import type { GhinTarjeta } from "@/lib/supabase/types";

// Verificación de GHIN: estado de cada socio que capturó su GHIN, últimas
// revisiones y verificación a mano. Ver docs/verificacion-ghin.md.
export default async function AdminGhinPage() {
  await requireAdmin();
  const db = await dbServicio();
  const [{ data: perfiles }, { data: corridas }, { data: tarjetasRaw }] = await Promise.all([
    db
      .from("profiles")
      .select("id, nombre, ghin_id, handicap_manual, ghin_estado, ghin_fuente, handicap_verificado, ghin_verificado_at, ghin_revisado_at")
      .order("nombre"),
    db.from("ghin_corridas").select("*").order("inicio", { ascending: false }).limit(5),
    db.from("ghin_tarjetas").select("*").order("created_at", { ascending: false }).limit(30),
  ]);
  const nombres = new Map((perfiles ?? []).map((p) => [p.id, p.nombre]));
  const tarjetas = await Promise.all(
    ((tarjetasRaw ?? []) as GhinTarjeta[]).map(async (t) => ({ ...t, url: await urlTarjeta(t.archivo) })),
  );
  const porRevisar = tarjetas.filter((t) => t.estado === "revision" || t.estado === "leyendo");
  const recientes = tarjetas.filter((t) => t.estado === "aprobada" || t.estado === "rechazada").slice(0, 10);
  const conGhin = (perfiles ?? []).filter((p) => p.ghin_id?.trim());
  const verificados = conGhin.filter((p) => p.ghin_estado === "verificado").length;
  const activa = MOCK_MODE || fuenteDgtActiva();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin" className="text-sm text-swf-verde/70 hover:underline">
          ← Administración
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-swf-verde">Verificación de GHIN</h1>
        <p className="mt-1 text-sm text-swf-verde/70">
          {conGhin.length} socios con GHIN · {verificados} verificados · revisión automática los lunes a las 6:00 am.
        </p>
      </div>

      <Card className={activa ? "" : "border-swf-dorado bg-swf-dorado/10"}>
        <h2 className="font-semibold text-swf-verde">
          Fuente: Digital Golf Tour (Valle de México) — {MOCK_MODE ? "simulada (demo)" : activa ? "encendida" : "apagada"}
        </h2>
        <p className="mt-1 text-sm text-swf-verde/80">
          {activa
            ? "Cada lunes se comparan los GHIN de los socios con el ranking público de AGVM."
            : "Los términos de Digital Golf Tour piden permiso por escrito para uso comercial. Hasta tenerlo, la revisión no consulta ningún sitio; puedes verificar a mano abajo. Para encenderla, agrega GHIN_DGT_ACTIVO=1 en Vercel."}
        </p>
        <div className="mt-3">
          <BotonRevision />
        </div>
        {corridas?.length ? (
          <ul className="mt-3 space-y-1 text-xs text-swf-verde/70">
            {corridas.map((c) => (
              <li key={c.id}>
                {formatFechaCorta(c.inicio)} · {c.origen} · {c.estado}
                {c.error ? ` · ${c.error}` : ""}
                {c.resumen && c.estado === "ok"
                  ? ` · ${(c.resumen as Record<string, number>).verificados ?? 0} verificados de ${(c.resumen as Record<string, number>).socios ?? 0}`
                  : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </Card>

      <Card>
        <h2 className="font-semibold text-swf-verde">Tarjetas GHIN por revisar ({porRevisar.length})</h2>
        <p className="mt-1 text-xs text-swf-verde/70">
          Las que no se pudieron leer solas. Copia lo que dice la imagen: se aprueba si el nombre y el GHIN
          coinciden con el perfil, trae handicap, es de los últimos 30 días y tiene al menos 4 jugadas en 12 meses.
        </p>
        <div className="mt-3 space-y-4">
          {porRevisar.length === 0 ? <p className="text-sm text-swf-verde/60">No hay tarjetas pendientes.</p> : null}
          {porRevisar.map((t) => (
            <TarjetaFila key={t.id} t={t} nombre={nombres.get(t.profile_id) ?? "—"} editable />
          ))}
        </div>
        {recientes.length ? (
          <>
            <h3 className="mt-6 text-sm font-semibold text-swf-verde">Últimas revisadas</h3>
            <div className="mt-2 space-y-4">
              {recientes.map((t) => (
                <TarjetaFila key={t.id} t={t} nombre={nombres.get(t.profile_id) ?? "—"} editable={t.estado === "rechazada"} />
              ))}
            </div>
          </>
        ) : null}
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-swf-verde/10 text-xs uppercase text-swf-verde/60">
            <tr>
              <th className="px-4 py-2">Socio</th>
              <th className="px-4 py-2">GHIN</th>
              <th className="px-4 py-2">Handicap</th>
              <th className="px-4 py-2">Estado</th>
              <th className="px-4 py-2">Verificar a mano</th>
            </tr>
          </thead>
          <tbody>
            {conGhin.map((p) => (
              <tr key={p.id} className="border-b border-swf-verde/5 align-top">
                <td className="px-4 py-2">
                  <Link href={`/perfil/${p.id}`} className="text-swf-verde hover:underline">
                    {p.nombre}
                  </Link>
                </td>
                <td className="px-4 py-2">{p.ghin_id}</td>
                <td className="px-4 py-2 text-xs">
                  Capturado: {p.handicap_manual ?? "—"}
                  <br />
                  Verificado: {p.handicap_verificado ?? "—"}
                </td>
                <td className="px-4 py-2 text-xs">
                  {p.ghin_estado === "verificado" ? <PalomitaGhin /> : ESTADO_GHIN[p.ghin_estado ?? "pendiente"]}
                  {p.ghin_estado === "verificado" && p.ghin_fuente === "admin" ? <div>a mano</div> : null}
                  {p.ghin_estado === "verificado" && p.ghin_fuente === "tarjeta" ? <div>con su tarjeta</div> : null}
                  {p.ghin_revisado_at ? <div>Revisado el {formatFechaCorta(p.ghin_revisado_at)}</div> : null}
                </td>
                <td className="px-4 py-2">
                  <VerificarAMano id={p.id} verificado={p.ghin_estado === "verificado"} />
                </td>
              </tr>
            ))}
            {conGhin.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-swf-verde/60">
                  Ningún socio ha capturado su GHIN.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function TarjetaFila({
  t,
  nombre,
  editable,
}: {
  t: GhinTarjeta & { url: string | null };
  nombre: string;
  editable: boolean;
}) {
  return (
    <div className="grid gap-3 border-t border-swf-verde/10 pt-3 sm:grid-cols-[200px_1fr]">
      <div>
        {t.url ? (
          <a href={t.url} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={t.url} alt={`Tarjeta GHIN de ${nombre}`} className="w-full rounded border border-swf-verde/10" />
          </a>
        ) : (
          <p className="text-xs text-swf-verde/60">Imagen no disponible</p>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-sm">
          <Link href={`/perfil/${t.profile_id}`} className="font-medium text-swf-verde hover:underline">
            {nombre}
          </Link>{" "}
          <span className="text-xs text-swf-verde/60">
            · {formatFechaCorta(t.created_at)} · {t.estado}
            {t.leida_por ? ` · leída por ${t.leida_por === "ia" ? "IA" : "admin"}` : ""}
          </span>
        </p>
        {t.motivos?.length ? (
          <ul className="ml-4 list-disc text-xs text-red-700">
            {t.motivos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        ) : null}
        {editable ? <RevisarTarjeta id={t.id} datos={t.datos} /> : (
          <p className="text-xs text-swf-verde/70">
            Handicap {t.datos?.handicap_index ?? "—"} · GHIN {t.datos?.ghin ?? "—"} · {t.datos?.jugadas_12_meses ?? "—"} jugadas en 12 meses
          </p>
        )}
      </div>
    </div>
  );
}
