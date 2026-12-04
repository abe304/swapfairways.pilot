"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { formatFecha, formatHora, formatMoneda, momentoSalida } from "@/lib/utils";

export type SolicitudAdmin = {
  id: string;
  invitado: string;
  invitadoId: string;
  estado: string;
  fecha: string | null;
  hora: string | null;
  creditos: number;
  creditosAnfitrion: number;
  canceladoPor: string | null;
  tardia: boolean;
  solicitada: string;
};

export type RondaAdmin = {
  id: string;
  club: string;
  ciudad: string | null;
  nivel: string | null;
  acceso: string | null;
  anfitrion: string;
  anfitrionId: string;
  fecha: string | null;
  hora: string | null;
  flexible: boolean;
  estado: string;
  momento: "futura" | "en_curso" | "pasada";
  pasesDisponibles: number;
  pasesConfirmados: number;
  costo: number | null;
  publicada: string;
  solicitudes: SolicitudAdmin[];
};

type Filtro = "proximas" | "solicitudes" | "pasadas" | "canceladas" | "todas";

const FILTROS: { value: Filtro; label: string }[] = [
  { value: "proximas", label: "Próximas" },
  { value: "solicitudes", label: "Con solicitudes" },
  { value: "pasadas", label: "Pasadas" },
  { value: "canceladas", label: "Canceladas" },
  { value: "todas", label: "Todas" },
];

const ESTADO_SOLICITUD: Record<string, { label: string; tone: "default" | "gold" | "success" | "warning" | "danger" }> = {
  pendiente: { label: "pendiente", tone: "warning" },
  contrapropuesta: { label: "eligiendo fecha", tone: "warning" },
  aprobado: { label: "confirmada", tone: "success" },
  rechazado: { label: "rechazada", tone: "danger" },
  jugado: { label: "jugada", tone: "gold" },
  cancelado: { label: "cancelada", tone: "default" },
};

const ACTIVAS = ["pendiente", "contrapropuesta", "aprobado"];

/** Confirmada, ya pasó la hora de salida y el anfitrión no la ha marcado como jugada. */
function faltaMarcar(s: SolicitudAdmin) {
  return s.estado === "aprobado" && !!s.fecha && momentoSalida({ fecha: s.fecha, hora: s.hora }) === "pasada";
}

function fechaLabel(fecha: string | null, hora: string | null) {
  if (!fecha) return "Fecha a coordinar";
  return hora ? `${formatFecha(fecha)} · ${formatHora(hora)}` : formatFecha(fecha);
}

const corta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

/** ¿La ronda (o alguna de sus solicitudes con fecha) sigue por jugarse? */
function esProxima(r: RondaAdmin) {
  if (r.estado === "cancelada") return false;
  if (r.flexible) return r.estado === "activa" || r.solicitudes.some((s) => ACTIVAS.includes(s.estado));
  return r.momento !== "pasada";
}

function estadoRonda(r: RondaAdmin): { label: string; tone: "default" | "gold" | "success" | "warning" | "danger" } {
  if (r.estado === "cancelada") return { label: "cancelada", tone: "danger" };
  if (r.momento === "en_curso") return { label: "en curso", tone: "warning" };
  if (r.momento === "pasada") return { label: "pasada", tone: "default" };
  if (r.estado === "cerrada") return { label: "llena", tone: "gold" };
  return { label: "abierta", tone: "success" };
}

function aCsv(rondas: RondaAdmin[]) {
  const celda = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const titulos = [
    "Fecha ronda", "Hora", "Club", "Ciudad", "Nivel", "Acceso", "Anfitrión", "Estado ronda",
    "Pases", "Costo aprox.", "Publicada", "Invitado", "Estado solicitud", "Fecha acordada",
    "Hora acordada", "Créditos invitado", "Créditos anfitrión", "Canceló", "Cancelación < 24 h", "Solicitada",
  ];
  const filas = [titulos.map(celda).join(",")];
  for (const r of rondas) {
    const base = [
      r.fecha ?? "a coordinar", r.hora?.slice(0, 5) ?? "", r.club, r.ciudad, r.nivel, r.acceso, r.anfitrion,
      estadoRonda(r).label, `${r.pasesConfirmados}/${r.pasesDisponibles}`, r.costo ?? "", r.publicada.slice(0, 10),
    ];
    const lista = r.solicitudes.length ? r.solicitudes : [null];
    for (const s of lista) {
      filas.push(
        [
          ...base,
          s?.invitado ?? "",
          s ? (ESTADO_SOLICITUD[s.estado]?.label ?? s.estado) : "sin solicitudes",
          s?.fecha ?? "",
          s?.hora?.slice(0, 5) ?? "",
          s?.creditos ?? "",
          s?.creditosAnfitrion ?? "",
          s?.canceladoPor ?? "",
          s?.tardia ? "Sí" : "",
          s?.solicitada.slice(0, 10) ?? "",
        ]
          .map(celda)
          .join(","),
      );
    }
  }
  // BOM para que Excel reconozca los acentos.
  return "﻿" + filas.join("\r\n");
}

export function TablaRondas({ rondas }: { rondas: RondaAdmin[] }) {
  const [filtro, setFiltro] = useState<Filtro>("proximas");
  const [q, setQ] = useState("");

  const conteo = useMemo(() => {
    const todas = rondas.flatMap((r) => r.solicitudes);
    return {
      abiertas: rondas.filter((r) => esProxima(r) && r.estado === "activa").length,
      pendientes: todas.filter((s) => s.estado === "pendiente" || s.estado === "contrapropuesta").length,
      confirmadas: rondas.filter(esProxima).flatMap((r) => r.solicitudes).filter((s) => s.estado === "aprobado").length,
      jugadas: todas.filter((s) => s.estado === "jugado").length,
      sinMarcar: todas.filter(faltaMarcar).length,
      canceladas: todas.filter((s) => s.estado === "cancelado").length,
    };
  }, [rondas]);

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    let lista = rondas.filter((r) => {
      if (filtro === "proximas") return esProxima(r);
      if (filtro === "solicitudes") return r.solicitudes.length > 0;
      if (filtro === "pasadas") return r.estado !== "cancelada" && !esProxima(r);
      if (filtro === "canceladas") return r.estado === "cancelada" || r.solicitudes.some((s) => s.estado === "cancelado");
      return true;
    });
    if (t) {
      lista = lista.filter((r) =>
        [r.club, r.ciudad, r.anfitrion, ...r.solicitudes.map((s) => s.invitado)].some((v) =>
          v?.toLowerCase().includes(t),
        ),
      );
    }
    // Próximas: la más cercana primero. El resto: la más reciente primero.
    const clave = (r: RondaAdmin) => r.fecha ?? r.solicitudes.find((s) => s.fecha)?.fecha ?? "9999";
    return filtro === "proximas"
      ? [...lista].sort((a, b) => clave(a).localeCompare(clave(b)))
      : [...lista].sort((a, b) => (b.fecha ?? b.publicada).localeCompare(a.fecha ?? a.publicada));
  }, [rondas, filtro, q]);

  function descargar() {
    const blob = new Blob([aCsv(visibles)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rondas-swapfairways-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const tarjetas = [
    { label: "Rondas abiertas", valor: conteo.abiertas },
    { label: "Solicitudes por responder", valor: conteo.pendientes },
    { label: "Confirmadas por jugar", valor: conteo.confirmadas },
    { label: "Sin marcar como jugadas", valor: conteo.sinMarcar },
    { label: "Jugadas", valor: conteo.jugadas },
    { label: "Solicitudes canceladas", valor: conteo.canceladas },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {tarjetas.map((t) => (
          <Card key={t.label} className="py-3">
            <p className="text-2xl font-semibold text-swf-verde">{t.valor}</p>
            <p className="text-xs text-swf-verde/60">{t.label}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {FILTROS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFiltro(f.value)}
              className={`rounded-full px-3 py-1 text-sm ${
                filtro === f.value
                  ? "bg-swf-verde text-swf-crema"
                  : "border border-swf-verde/20 text-swf-verde hover:bg-swf-verde/5"
              }`}
            >
              {f.label}
            </button>
          ))}
          <Input
            type="search"
            placeholder="Buscar club, ciudad o socio"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="ml-auto w-full sm:w-64"
          />
          <button
            type="button"
            onClick={descargar}
            className="rounded-md border border-swf-verde/30 px-3 py-2 text-sm text-swf-verde hover:bg-swf-verde/5"
          >
            Descargar Excel (CSV)
          </button>
        </div>

        <p className="mb-3 text-xs text-swf-verde/60">
          {visibles.length} ronda{visibles.length === 1 ? "" : "s"}
        </p>

        {visibles.length === 0 ? (
          <p className="text-sm text-swf-verde/60">No hay rondas con este filtro.</p>
        ) : (
          <ul className="divide-y divide-swf-verde/10">
            {visibles.map((r) => {
              const est = estadoRonda(r);
              return (
                <li key={r.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <Link href={`/ofertas/${r.id}`} className="font-semibold text-swf-verde hover:underline">
                        {r.club}
                      </Link>
                      {r.ciudad ? <span className="text-sm text-swf-verde/60"> · {r.ciudad}</span> : null}
                      <p className="text-sm text-swf-verde/80">{fechaLabel(r.fecha, r.hora)}</p>
                      <p className="text-xs text-swf-verde/60">
                        Anfitrión:{" "}
                        <Link href={`/perfil/${r.anfitrionId}`} className="underline">
                          {r.anfitrion}
                        </Link>{" "}
                        · {r.pasesConfirmados}/{r.pasesDisponibles} pases confirmados
                        {r.costo ? ` · aprox. ${formatMoneda(r.costo)}` : ""} · publicada {corta(r.publicada)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {r.nivel ? <Badge>{r.nivel}</Badge> : null}
                      <Badge tone={est.tone}>{est.label}</Badge>
                    </div>
                  </div>
                  {r.solicitudes.length === 0 ? (
                    <p className="mt-2 text-xs text-swf-verde/50">Sin solicitudes.</p>
                  ) : (
                    <ul className="mt-2 space-y-1">
                      {r.solicitudes.map((s) => {
                        const e = ESTADO_SOLICITUD[s.estado] ?? { label: s.estado, tone: "default" as const };
                        return (
                          <li
                            key={s.id}
                            className="flex flex-wrap items-center gap-2 rounded-md bg-swf-crema px-3 py-2 text-sm"
                          >
                            <Link href={`/perfil/${s.invitadoId}`} className="font-medium text-swf-verde underline">
                              {s.invitado}
                            </Link>
                            <Badge tone={e.tone}>{e.label}</Badge>
                            {faltaMarcar(s) ? (
                              <Badge tone="danger">falta marcar jugada</Badge>
                            ) : null}
                            {r.flexible && s.fecha ? (
                              <span className="text-swf-verde/80">{fechaLabel(s.fecha, s.hora)}</span>
                            ) : null}
                            <span className="text-xs text-swf-verde/60">
                              {s.creditos} cr. invitado · {s.creditosAnfitrion} cr. anfitrión · pidió {corta(s.solicitada)}
                              {s.canceladoPor ? ` · canceló el ${s.canceladoPor}` : ""}
                              {s.tardia ? " (< 24 h, se cobró)" : ""}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
