import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/Card";
import { dbServicio } from "@/lib/equipo/datos";
import { idsDePrueba } from "@/lib/prueba";

export default async function AdminPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: clubs }, { data: docs }, { data: perfiles }, { data: codigos }, { data: ajuste }, { data: espera }] =
    await Promise.all([
      supabase.from("clubs").select("id, foto_url"),
      supabase.from("club_documentos").select("club_id"),
      supabase.from("profiles").select("id, invitado_por, referido_pagado, ghin_id, ghin_estado"),
      supabase.from("codigos_invitacion").select("codigo, usos, usos_maximos, activo").eq("tipo", "fundador"),
      supabase.from("app_settings").select("value").eq("key", "invite_required").maybeSingle(),
      supabase.from("lista_espera").select("estado"),
    ]);
  // Rondas: con la service role, porque RLS solo deja ver las propias.
  const db = await dbServicio();
  const [{ data: rondasRaw }, { data: solicitudesRaw }, prueba, { data: faltasRaw }] = await Promise.all([
    db.from("tee_time_offers").select("estado, host_id"),
    db.from("requests").select("estado, guest_id"),
    idsDePrueba(db),
    db.from("faltas").select("estado"),
  ]);
  // Los usuarios de prueba no cuentan.
  const rondas = (rondasRaw ?? []).filter((r) => !prueba.has(r.host_id as string));
  const solicitudes = (solicitudesRaw ?? []).filter((s) => !prueba.has(s.guest_id as string));
  const perfilesReales = (perfiles ?? []).filter((p) => !prueba.has(p.id as string));
  const faltasPorRevisar = (faltasRaw ?? []).filter((f) => f.estado === "pendiente" || f.estado === "apelada").length;
  const porResponder = (solicitudes ?? []).filter((s) => s.estado === "pendiente" || s.estado === "contrapropuesta").length;
  const confirmadas = (solicitudes ?? []).filter((s) => s.estado === "aprobado").length;
  const jugadas = (solicitudes ?? []).filter((s) => s.estado === "jugado").length;

  const clubsConDocs = new Set((docs ?? []).map((d) => d.club_id)).size;
  const clubsConFoto = (clubs ?? []).filter((c) => c.foto_url).length;
  const fundadoresUsados = (codigos ?? []).filter((c) => (c.usos as number) > 0).length;
  const referidosPagados = perfilesReales.filter((p) => p.referido_pagado).length;
  const invitados = perfilesReales.filter((p) => p.invitado_por).length;
  const requerido = ajuste?.value === "true";

  const tarjetas = [
    {
      href: "/admin/equipo",
      titulo: "Tablero del equipo",
      detalle: "KPIs de la app en vivo, semáforo por rol, check-ins, compromisos, pipeline y P&L",
    },
    {
      href: "/admin/faltas",
      titulo: "Faltas y amonestaciones",
      detalle: `${faltasPorRevisar} por revisar · reportes, reseñas de 1–2 estrellas, apelaciones y socios suspendidos`,
    },
    {
      href: "/admin/rondas",
      titulo: "Rondas",
      detalle: `${rondas?.length ?? 0} publicadas · ${porResponder} solicitudes por responder · ${confirmadas} confirmadas · ${jugadas} jugadas · fecha, campo, anfitrión e invitados · descargable a Excel`,
    },
    {
      href: "/admin/ghin",
      titulo: "Verificación de GHIN",
      detalle: `${perfilesReales.filter((p) => p.ghin_estado === "verificado").length} de ${perfilesReales.filter((p) => p.ghin_id).length} socios con GHIN verificados · revisión los lunes · verificar a mano`,
    },
    {
      href: "/admin/clubes",
      titulo: "Clubes, fotos y estatutos",
      detalle: `${clubsConDocs} de ${clubs?.length ?? 0} clubes con documentos · ${clubsConFoto} con foto`,
    },
    {
      href: "/admin/usuarios",
      titulo: "Usuarios registrados",
      detalle: `${perfilesReales.length} usuarios · nombre, correo, club, créditos y actividad · descargable a Excel`,
    },
    {
      href: "/admin/lista-espera",
      titulo: "Lista de espera",
      detalle: `${(espera ?? []).filter((e) => e.estado === "pendiente").length} pendientes · ${(espera ?? []).filter((e) => e.estado === "invitado").length} ya invitados · quienes pidieron entrar sin código`,
    },
    {
      href: "/admin/invitaciones",
      titulo: "Invitaciones y fundadores",
      detalle: `${perfilesReales.length} usuarios · ${fundadoresUsados}/${codigos?.length ?? 0} códigos de fundador usados · ${invitados} invitados por socios (${referidosPagados} ya jugaron) · registro ${requerido ? "solo por invitación" : "abierto"}`,
    },
  ];

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-swf-verde">Administración</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {tarjetas.map((t) => (
          <Link key={t.href} href={t.href}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <h2 className="font-semibold text-swf-verde">{t.titulo}</h2>
              <p className="mt-2 text-sm text-swf-verde/70">{t.detalle}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
