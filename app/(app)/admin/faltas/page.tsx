import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { dbServicio } from "@/lib/equipo/datos";
import { Badge, Card } from "@/components/ui/Card";
import { CONSECUENCIA, ESTADO_FALTA, TIPOS_FALTA, vigente, type Falta } from "@/lib/faltas";
import { fechaDeRonda, fechaHoraLabel } from "@/lib/rondas";
import { ResolverFalta } from "./ResolverFalta";

const corta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "";

// Cola de faltas: reportes y reseñas bajas por confirmar, apelaciones y el
// historial por socio. Lee con la service role; solo admins.
export default async function AdminFaltasPage() {
  await requireAdmin();
  const db = await dbServicio();

  const [{ data: faltasRaw, error }, { data: perfiles }] = await Promise.all([
    db.from("faltas").select("*").order("created_at", { ascending: false }),
    db.from("profiles").select("id, nombre, es_prueba, suspendido_hasta, en_revision, dado_de_baja_at"),
  ]);
  const faltas = (faltasRaw ?? []) as Falta[];

  const requestIds = [...new Set(faltas.map((f) => f.request_id).filter((x): x is string => !!x))];
  const { data: solicitudes } = requestIds.length
    ? await db
        .from("requests")
        .select("id, fecha, hora, tee_time_offers(fecha, hora, fecha_flexible, clubs(nombre))")
        .in("id", requestIds)
    : { data: [] };

  type Perfil = {
    id: string;
    nombre: string;
    es_prueba: boolean;
    suspendido_hasta: string | null;
    en_revision: boolean;
    dado_de_baja_at: string | null;
  };
  const perfil = new Map(((perfiles ?? []) as Perfil[]).map((p) => [p.id, p]));
  const ronda = new Map(
    ((solicitudes ?? []) as unknown as Array<{
      id: string;
      fecha: string | null;
      hora: string | null;
      tee_time_offers: { fecha: string | null; hora: string | null; fecha_flexible: boolean; clubs: { nombre: string } | null } | null;
    }>).map((s) => {
      const f = fechaDeRonda(s, s.tee_time_offers);
      return [s.id, `${s.tee_time_offers?.clubs?.nombre ?? "Ronda"} · ${fechaHoraLabel(f.fecha, f.hora)}`];
    }),
  );

  const pendientes = faltas.filter((f) => f.estado === "pendiente");
  const apeladas = faltas.filter((f) => f.estado === "apelada");
  const historial = faltas.filter((f) => f.estado !== "pendiente" && f.estado !== "apelada");
  const sancionados = [...perfil.values()].filter(
    (p) => (p.suspendido_hasta && new Date(p.suspendido_hasta) > new Date()) || p.en_revision || p.dado_de_baja_at,
  );

  const Nombre = ({ id }: { id: string | null }) => {
    if (!id) return <span>Automática</span>;
    const p = perfil.get(id);
    return (
      <>
        <Link href={`/perfil/${id}`} className="font-medium text-swf-verde underline">
          {p?.nombre ?? "—"}
        </Link>
        {p?.es_prueba ? (
          <span className="ml-1">
            <Badge tone="gold">prueba</Badge>
          </span>
        ) : null}
      </>
    );
  };

  const vigentesDe = (userId: string) => faltas.filter((f) => f.user_id === userId && vigente(f)).length;

  const Item = ({ f, children }: { f: Falta; children?: React.ReactNode }) => (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Nombre id={f.user_id} />
        <Badge tone="danger">{TIPOS_FALTA[f.tipo]?.label ?? f.tipo}</Badge>
        <Badge tone={f.estado === "confirmada" ? "danger" : f.estado === "pendiente" || f.estado === "apelada" ? "warning" : "default"}>
          {ESTADO_FALTA[f.estado]}
        </Badge>
        {f.consecuencia && f.estado !== "anulada" ? <Badge>{CONSECUENCIA[f.consecuencia]}</Badge> : null}
        <span className="text-xs text-swf-verde/60">
          {vigentesDe(f.user_id)} vigente{vigentesDe(f.user_id) === 1 ? "" : "s"}
        </span>
      </div>
      <p className="mt-1 text-xs text-swf-verde/60">
        {f.request_id ? `${ronda.get(f.request_id) ?? "Ronda"} · ` : ""}
        {f.origen === "reporte" ? (
          <>
            reportó <Nombre id={f.reportado_por} />
          </>
        ) : f.origen === "resena" ? (
          <>
            reseña de <Nombre id={f.reportado_por} />
          </>
        ) : (
          "automática"
        )}{" "}
        · {corta(f.created_at)}
        {f.vence_at ? ` · vence ${corta(f.vence_at)}` : ""}
      </p>
      {f.descripcion ? <p className="mt-1 text-sm text-swf-verde/85">“{f.descripcion}”</p> : null}
      {f.apelacion ? (
        <p className="mt-1 rounded bg-swf-dorado/10 px-2 py-1 text-sm text-swf-verde">
          <strong>Apelación:</strong> {f.apelacion}
        </p>
      ) : null}
      {f.nota_admin ? <p className="mt-1 text-xs text-swf-verde/60">Nota: {f.nota_admin}</p> : null}
      {children}
    </li>
  );

  return (
    <div>
      <Link href="/admin" className="text-sm text-swf-verde/60 hover:text-swf-verde">
        ← Administración
      </Link>
      <h1 className="mb-1 mt-2 text-2xl font-semibold text-swf-verde">Faltas y amonestaciones</h1>
      <p className="mb-6 text-sm text-swf-verde/70">
        Confirma o descarta los reportes y las reseñas bajas. Al confirmar se aplica la escalera de las{" "}
        <Link href="/reglas#amonestaciones" className="underline">reglas</Link> y se avisa al socio por correo.
      </p>

      {error ? (
        <Card>
          <p className="text-sm text-red-700">
            No se pudieron cargar las faltas ({error.message}). Revisa que la migración{" "}
            <code>0031_faltas_y_usuario_prueba.sql</code> esté corrida.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <h2 className="font-semibold text-swf-verde">Por revisar ({pendientes.length})</h2>
            {pendientes.length === 0 ? (
              <p className="mt-2 text-sm text-swf-verde/60">No hay reportes pendientes.</p>
            ) : (
              <ul className="divide-y divide-swf-verde/10">
                {pendientes.map((f) => (
                  <Item key={f.id} f={f}>
                    <ResolverFalta faltaId={f.id} modo="falta" />
                  </Item>
                ))}
              </ul>
            )}
          </Card>

          {apeladas.length > 0 ? (
            <Card>
              <h2 className="font-semibold text-swf-verde">Apelaciones ({apeladas.length})</h2>
              <ul className="divide-y divide-swf-verde/10">
                {apeladas.map((f) => (
                  <Item key={f.id} f={f}>
                    <ResolverFalta faltaId={f.id} modo="apelacion" />
                  </Item>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card>
            <h2 className="font-semibold text-swf-verde">Socios con sanción ({sancionados.length})</h2>
            {sancionados.length === 0 ? (
              <p className="mt-2 text-sm text-swf-verde/60">Nadie está suspendido, en revisión ni dado de baja.</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {sancionados.map((p) => (
                  <li key={p.id}>
                    <Nombre id={p.id} /> ·{" "}
                    {p.dado_de_baja_at
                      ? "dado de baja"
                      : p.en_revision
                        ? "en revisión"
                        : `suspendido hasta ${corta(p.suspendido_hasta)}`}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="font-semibold text-swf-verde">Historial ({historial.length})</h2>
            {historial.length === 0 ? (
              <p className="mt-2 text-sm text-swf-verde/60">Sin faltas resueltas todavía.</p>
            ) : (
              <ul className="divide-y divide-swf-verde/10">
                {historial.map((f) => (
                  <Item key={f.id} f={f} />
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
