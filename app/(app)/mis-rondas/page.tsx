import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { Card, Badge } from "@/components/ui/Card";
import { formatFecha, formatHora, nombreConHc } from "@/lib/utils";
import { HOSTED_OFFERS_SELECT, MY_REQUESTS_SELECT } from "@/lib/queries";
import { approveRequest, rejectRequest, markPlayed } from "./actions";
import { ActionButton } from "./ActionButton";
import { ProponerFechas } from "./ProponerFechas";
import { ElegirFecha } from "./ElegirFecha";
import { CancelarRonda } from "./CancelarRonda";
import { ReportarFalta } from "@/components/faltas/ReportarFalta";
import { AdministrarOferta } from "../ofertas/[id]/AdministrarOferta";
import { avisoAlCancelar, fechaDeRonda, fechaHoraLabel } from "@/lib/rondas";
import { creditosRonda, formatCreditos, type ClubAcceso, type ClubNivel } from "@/lib/niveles";

type Opcion = { fecha: string; hora: string };
type CamposRonda = {
  fecha: string | null;
  hora: string | null;
  opciones: Opcion[] | null;
  creditos_cobrados: number;
  cancelado_por: "invitado" | "anfitrion" | null;
  cancelacion_tardia: boolean;
};

type HostedOffer = {
  id: string;
  fecha: string | null;
  hora: string | null;
  fecha_flexible: boolean;
  estado: string;
  pases_disponibles: number;
  pases_confirmados: number;
  clubs: { nombre: string } | null;
  requests: Array<
    CamposRonda & {
      id: string;
      estado: string;
      guest_id: string;
      created_at: string;
      profiles: { nombre: string; handicap_manual: number | null } | null;
    }
  >;
};

type GuestRequest = CamposRonda & {
  id: string;
  estado: string;
  offer_id: string;
  tee_time_offers: {
    fecha: string | null;
    hora: string | null;
    fecha_flexible: boolean;
    host_id: string;
    clubs: { nombre: string; nivel: ClubNivel; acceso: ClubAcceso; costo_creditos: number } | null;
    profiles: { nombre: string; handicap_manual: number | null } | null;
  } | null;
};

// Con alguna de estas solicitudes la ronda ya no se puede cancelar ni cambiar.
const ESTADOS_QUE_BLOQUEAN = ["pendiente", "contrapropuesta", "aprobado", "jugado"];

function offerFechaLabel(offer: { fecha: string | null; hora: string | null; fecha_flexible: boolean }) {
  if (offer.fecha_flexible || !offer.fecha || !offer.hora) return "Fecha a coordinar";
  return `${formatFecha(offer.fecha)} · ${formatHora(offer.hora)}`;
}

const hoyMx = () => new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString().slice(0, 10);

const ESTADO_LABEL: Record<string, string> = {
  pendiente: "pendiente",
  contrapropuesta: "eligiendo fecha",
  aprobado: "confirmada",
  rechazado: "rechazada",
  jugado: "jugada",
  cancelado: "cancelada",
};

function notaCancelacion(r: CamposRonda, vista: "anfitrion" | "invitado") {
  if (!r.cancelado_por) return null;
  const quien =
    r.cancelado_por === vista ? "Cancelaste" : r.cancelado_por === "invitado" ? "Canceló el invitado" : "Canceló el anfitrión";
  return r.cancelacion_tardia ? `${quien} con menos de 24 h; se cobraron los créditos.` : `${quien}.`;
}

const ESTADO_TONE: Record<string, "default" | "gold" | "success" | "warning" | "danger"> = {
  pendiente: "warning",
  contrapropuesta: "warning",
  aprobado: "success",
  rechazado: "danger",
  jugado: "gold",
  cancelado: "default",
};

export default async function MisRondasPage({
  searchParams,
}: {
  searchParams: Promise<{ resena?: string }>;
}) {
  const { resena } = await searchParams;
  const profile = await requireProfile();
  const supabase = await createClient();

  const { data: hostedOffersRaw } = await supabase
    .from("tee_time_offers")
    .select(HOSTED_OFFERS_SELECT)
    .eq("host_id", profile.id)
    .order("fecha", { ascending: true });
  // Las rondas que el anfitrión canceló ya no se muestran.
  const hostedOffers = ((hostedOffersRaw ?? []) as unknown as HostedOffer[]).filter(
    (o) => o.estado !== "cancelada",
  );

  const { data: myRequestsRaw } = await supabase
    .from("requests")
    .select(MY_REQUESTS_SELECT)
    .eq("guest_id", profile.id)
    .order("created_at", { ascending: false });
  const myRequests = (myRequestsRaw ?? []) as unknown as GuestRequest[];

  const jugadoRequestIds = [
    ...hostedOffers.flatMap((o) => o.requests.filter((r) => r.estado === "jugado").map((r) => r.id)),
    ...myRequests.filter((r) => r.estado === "jugado").map((r) => r.id),
  ];

  const { data: myReviews } = jugadoRequestIds.length
    ? await supabase
        .from("reviews")
        .select("request_id")
        .eq("autor_id", profile.id)
        .in("request_id", jugadoRequestIds)
    : { data: [] };

  const reviewedIds = new Set((myReviews ?? []).map((r) => r.request_id));
  const pendingReviewIds = jugadoRequestIds.filter((id) => !reviewedIds.has(id));

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold text-swf-verde">Mis rondas</h1>

      {resena === "enviada" ? (
        <Card className="border-green-300 bg-green-50">
          <p className="text-sm text-green-800">¡Gracias! Tu reseña fue enviada.</p>
        </Card>
      ) : null}

      {pendingReviewIds.length > 0 ? (
        <Card className="border-swf-dorado bg-swf-dorado/10">
          <p className="mb-2 text-sm font-medium text-swf-verde">
            Tienes {pendingReviewIds.length} reseña
            {pendingReviewIds.length === 1 ? "" : "s"} pendiente
            {pendingReviewIds.length === 1 ? "" : "s"} de rondas ya jugadas.
          </p>
          <div className="flex flex-wrap gap-2">
            {pendingReviewIds.map((id) => (
              <Link
                key={id}
                href={`/rondas/${id}/resena`}
                className="text-sm font-medium text-swf-dorado underline"
              >
                Dejar reseña
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-swf-verde">
          Ofertas donde eres anfitrión
        </h2>
        {hostedOffers.length === 0 ? (
          <Card>
            <p className="text-sm text-swf-verde/60">
              Aún no has publicado ninguna ronda.{" "}
              <Link href="/ofertas/nueva" className="text-swf-dorado underline">
                Publica una
              </Link>
              .
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {hostedOffers.map((offer) => {
              return (
                <Card key={offer.id}>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <Link href={`/ofertas/${offer.id}`} className="font-semibold text-swf-verde hover:underline">
                        {offer.clubs?.nombre}
                      </Link>
                      <p className="text-sm text-swf-verde/70">
                        {offerFechaLabel(offer)} · {offer.pases_confirmados}/
                        {offer.pases_disponibles} confirmados
                      </p>
                    </div>
                  </div>

                  {/* Mientras nadie la pida, se puede cancelar o cambiar de horario (0029). */}
                  {offer.estado === "activa" && !offer.requests.some((r) => ESTADOS_QUE_BLOQUEAN.includes(r.estado)) ? (
                    <div className="mb-3">
                      <AdministrarOferta
                        offerId={offer.id}
                        fechaFlexible={offer.fecha_flexible}
                        fecha={offer.fecha}
                        hora={offer.hora}
                      />
                    </div>
                  ) : null}

                  {offer.requests.length === 0 ? (
                    <p className="text-sm text-swf-verde/50">Sin solicitudes todavía.</p>
                  ) : (
                    <ul className="space-y-3">
                      {[...offer.requests]
                        .sort((a, b) => b.created_at.localeCompare(a.created_at))
                        .map((req) => {
                        const ronda = fechaDeRonda(req, offer);
                        const propuso = offer.fecha_flexible || !offer.fecha || !offer.hora;
                        const puedeMarcarJugada = !ronda.fecha || ronda.fecha <= hoyMx();
                        const nota = notaCancelacion(req, "anfitrion");
                        return (
                        <li
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-2 border-t border-swf-verde/10 pt-3"
                        >
                          <div>
                            <Link
                              href={`/perfil/${req.guest_id}`}
                              className="text-sm font-medium text-swf-verde hover:underline"
                            >
                              {nombreConHc(req.profiles?.nombre, req.profiles?.handicap_manual)}
                            </Link>{" "}
                            <Badge tone={ESTADO_TONE[req.estado]}>{ESTADO_LABEL[req.estado] ?? req.estado}</Badge>
                            {ronda.fecha && propuso ? (
                              <p className="mt-1 text-sm text-swf-verde/80">
                                {req.estado === "pendiente" ? "Propone: " : ""}
                                <span className="font-medium">{fechaHoraLabel(ronda.fecha, ronda.hora)}</span>
                              </p>
                            ) : null}
                            {req.estado === "contrapropuesta" && req.opciones ? (
                              <p className="mt-1 text-xs text-swf-verde/60">
                                Le propusiste: {req.opciones.map((o) => fechaHoraLabel(o.fecha, o.hora)).join(" o ")}. Esperando que elija.
                              </p>
                            ) : null}
                            {nota ? <p className="mt-1 text-xs text-swf-verde/60">{nota}</p> : null}
                            {["aprobado", "jugado", "cancelado"].includes(req.estado) ? (
                              <div className="mt-1">
                                <ReportarFalta requestId={req.id} nombre={req.profiles?.nombre ?? "tu invitado"} />
                              </div>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {req.estado === "pendiente" ? (
                              <>
                                <ActionButton
                                  label={propuso && ronda.fecha ? "Aceptar fecha" : "Aprobar"}
                                  pendingLabel="Aprobando..."
                                  requestId={req.id}
                                  action={approveRequest}
                                />
                                {propuso && ronda.fecha ? <ProponerFechas requestId={req.id} /> : null}
                                <ActionButton
                                  label="Rechazar"
                                  pendingLabel="Rechazando..."
                                  variant="ghost"
                                  requestId={req.id}
                                  action={rejectRequest}
                                />
                              </>
                            ) : null}
                            {req.estado === "aprobado" ? (
                              <>
                                <ActionButton
                                  label={puedeMarcarJugada ? "Marcar ronda jugada" : "Disponible el día de la ronda"}
                                  pendingLabel="Guardando..."
                                  variant="secondary"
                                  requestId={req.id}
                                  action={markPlayed}
                                />
                                <CancelarRonda
                                  requestId={req.id}
                                  aviso={avisoAlCancelar({
                                    esInvitado: false,
                                    estado: req.estado,
                                    fecha: ronda.fecha,
                                    hora: ronda.hora,
                                    creditos: req.creditos_cobrados,
                                  })}
                                />
                              </>
                            ) : null}
                            {req.estado === "jugado" ? (
                              <Link
                                href={`/rondas/${req.id}/resena`}
                                className="text-sm text-swf-dorado underline"
                              >
                                Ver / dejar reseña
                              </Link>
                            ) : null}
                          </div>
                        </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-swf-verde">
          Rondas donde solicitaste unirte
        </h2>
        {myRequests.length === 0 ? (
          <Card>
            <p className="text-sm text-swf-verde/60">
              Aún no has solicitado unirte a ninguna ronda.{" "}
              <Link href="/ofertas" className="text-swf-dorado underline">
                Explora ofertas
              </Link>
              .
            </p>
          </Card>
        ) : (
          <div className="space-y-3">
            {myRequests.map((req) => {
              const ronda = fechaDeRonda(req, req.tee_time_offers);
              const nota = notaCancelacion(req, "invitado");
              const club = req.tee_time_offers?.clubs;
              return (
              <Card key={req.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Link href={`/ofertas/${req.offer_id}`} className="font-medium text-swf-verde hover:underline">
                      {club?.nombre}
                    </Link>
                    <p className="text-sm text-swf-verde/70">
                      {req.estado === "pendiente" && ronda.fecha && req.tee_time_offers?.fecha_flexible ? "Propusiste: " : ""}
                      {req.estado === "contrapropuesta" ? "Elige fecha" : fechaHoraLabel(ronda.fecha, ronda.hora)} · Anfitrión:{" "}
                      {nombreConHc(
                        req.tee_time_offers?.profiles?.nombre,
                        req.tee_time_offers?.profiles?.handicap_manual,
                      )}
                    </p>
                    {nota ? <p className="mt-1 text-xs text-swf-verde/60">{nota}</p> : null}
                    {["aprobado", "jugado", "cancelado"].includes(req.estado) ? (
                      <div className="mt-1">
                        <ReportarFalta
                          requestId={req.id}
                          nombre={req.tee_time_offers?.profiles?.nombre ?? "tu anfitrión"}
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ESTADO_TONE[req.estado]}>{ESTADO_LABEL[req.estado] ?? req.estado}</Badge>
                    {req.estado === "jugado" ? (
                      <Link href={`/rondas/${req.id}/resena`} className="text-sm text-swf-dorado underline">
                        Ver / dejar reseña
                      </Link>
                    ) : null}
                    {["pendiente", "contrapropuesta", "aprobado"].includes(req.estado) ? (
                      <CancelarRonda
                        requestId={req.id}
                        label={req.estado === "aprobado" ? "Cancelar ronda" : "Retirar solicitud"}
                        aviso={avisoAlCancelar({
                          esInvitado: true,
                          estado: req.estado,
                          fecha: ronda.fecha,
                          hora: ronda.hora,
                          creditos: req.creditos_cobrados,
                        })}
                      />
                    ) : null}
                  </div>
                </div>
                {req.estado === "contrapropuesta" && req.opciones ? (
                  <div className="mt-3 border-t border-swf-verde/10 pt-3">
                    <ElegirFecha
                      requestId={req.id}
                      opciones={req.opciones.map((o) => ({
                        label: fechaHoraLabel(o.fecha, o.hora),
                        creditos: formatCreditos(creditosRonda(club, o.fecha, o.hora).invitado),
                      }))}
                    />
                  </div>
                ) : null}
              </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
