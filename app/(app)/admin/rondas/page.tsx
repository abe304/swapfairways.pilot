import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { dbServicio } from "@/lib/equipo/datos";
import { Card } from "@/components/ui/Card";
import { fechaDeRonda } from "@/lib/rondas";
import { momentoSalida } from "@/lib/utils";
import { idsDePrueba } from "@/lib/prueba";
import { TablaRondas, type RondaAdmin, type SolicitudAdmin } from "./TablaRondas";

// Todas las rondas publicadas con sus solicitudes, para dar seguimiento.
// Lee con la service role (RLS solo deja ver a los participantes) y por eso
// la página exige ser admin.
export default async function AdminRondasPage() {
  await requireAdmin();
  const db = await dbServicio();

  const [{ data: ofertas, error }, { data: solicitudes }, { data: perfiles }, { data: clubes }] = await Promise.all([
    db
      .from("tee_time_offers")
      .select("id, club_id, host_id, fecha, hora, fecha_flexible, estado, pases_disponibles, pases_confirmados, costo_estimado, created_at")
      .order("created_at", { ascending: false }),
    db
      .from("requests")
      .select("id, offer_id, guest_id, estado, fecha, hora, creditos_cobrados, creditos_anfitrion, cancelado_por, cancelacion_tardia, created_at")
      .order("created_at", { ascending: true }),
    db.from("profiles").select("id, nombre"),
    db.from("clubs").select("id, nombre, ciudad, nivel, acceso"),
  ]);

  // Los usuarios de prueba no aparecen: ni sus rondas ni sus solicitudes.
  const prueba = await idsDePrueba(db);
  const nombre = new Map((perfiles ?? []).map((p) => [p.id as string, p.nombre as string]));
  const club = new Map((clubes ?? []).map((c) => [c.id as string, c]));

  type FilaSolicitud = {
    id: string;
    offer_id: string;
    guest_id: string;
    estado: string;
    fecha: string | null;
    hora: string | null;
    creditos_cobrados: number;
    creditos_anfitrion: number | null;
    cancelado_por: string | null;
    cancelacion_tardia: boolean;
    created_at: string;
  };
  const porOferta = new Map<string, FilaSolicitud[]>();
  for (const s of (solicitudes ?? []) as unknown as FilaSolicitud[]) {
    if (prueba.has(s.guest_id)) continue;
    const lista = porOferta.get(s.offer_id) ?? [];
    lista.push(s);
    porOferta.set(s.offer_id, lista);
  }

  const rondas: RondaAdmin[] = ((ofertas ?? []) as unknown as Array<{
    id: string;
    club_id: string;
    host_id: string;
    fecha: string | null;
    hora: string | null;
    fecha_flexible: boolean;
    estado: string;
    pases_disponibles: number;
    pases_confirmados: number;
    costo_estimado: number | null;
    created_at: string;
  }>).filter((o) => !prueba.has(o.host_id)).map((o) => {
    const c = club.get(o.club_id);
    const lista: SolicitudAdmin[] = (porOferta.get(o.id) ?? []).map((s) => {
      const ronda = fechaDeRonda(s, o);
      return {
        id: s.id,
        invitado: nombre.get(s.guest_id) ?? "—",
        invitadoId: s.guest_id,
        estado: s.estado,
        fecha: ronda.fecha,
        hora: ronda.hora,
        creditos: Number(s.creditos_cobrados),
        creditosAnfitrion: Number(s.creditos_anfitrion ?? s.creditos_cobrados),
        canceladoPor: s.cancelado_por,
        tardia: s.cancelacion_tardia,
        solicitada: s.created_at,
      };
    });
    return {
      id: o.id,
      club: (c?.nombre as string) ?? "—",
      ciudad: (c?.ciudad as string | null) ?? null,
      nivel: (c?.nivel as string | null) ?? null,
      acceso: (c?.acceso as string | null) ?? null,
      anfitrion: nombre.get(o.host_id) ?? "—",
      anfitrionId: o.host_id,
      fecha: o.fecha_flexible ? null : o.fecha,
      hora: o.fecha_flexible ? null : o.hora,
      flexible: o.fecha_flexible,
      estado: o.estado,
      momento: momentoSalida(o),
      pasesDisponibles: o.pases_disponibles,
      pasesConfirmados: o.pases_confirmados,
      costo: o.costo_estimado,
      publicada: o.created_at,
      solicitudes: lista,
    };
  });

  return (
    <div>
      <Link href="/admin" className="text-sm text-swf-verde/60 hover:text-swf-verde">
        ← Administración
      </Link>
      <h1 className="mb-1 mt-2 text-2xl font-semibold text-swf-verde">Rondas</h1>
      <p className="mb-6 text-sm text-swf-verde/70">
        Todas las rondas publicadas con su campo, anfitrión, invitados y estado.
      </p>
      {error ? (
        <Card>
          <p className="text-sm text-red-700">No se pudieron cargar las rondas ({error.message}).</p>
        </Card>
      ) : (
        <TablaRondas rondas={rondas} />
      )}
    </div>
  );
}
