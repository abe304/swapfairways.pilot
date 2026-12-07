import { NivelBadge } from "@/components/NivelBadge";
import { accesoLabel, creditosRonda, formatCreditos, invitadoPagaGreenFee, type ClubAcceso, type ClubNivel } from "@/lib/niveles";
import { avisoAlCancelar, fechaDeRonda, fechaHoraLabel } from "@/lib/rondas";
import { CancelarRonda } from "../../mis-rondas/CancelarRonda";
import { ElegirFecha } from "../../mis-rondas/ElegirFecha";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { Card, Badge } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { formatFecha, formatHora, formatMoneda, mapsUrl, momentoSalida } from "@/lib/utils";
import { RequestButton } from "./RequestButton";
import { AdministrarOferta } from "./AdministrarOferta";
import { docTipoLabel } from "@/lib/clubes";
import { OFFER_DETAIL_SELECT } from "@/lib/queries";
import { COSTO_CONCEPTOS, parteInvitado, totalCostos, type Costos, type CostoKey } from "@/lib/offers";

const ESTADO_LABEL: Record<string, string> = {
  pendiente: "Solicitud enviada — esperando al anfitrión",
  contrapropuesta: "Tu anfitrión propone otras fechas",
  aprobado: "¡Confirmado! Revisa los detalles de encuentro abajo",
  rechazado: "El anfitrión no aprobó esta solicitud",
  jugado: "Ronda jugada",
  cancelado: "Solicitud cancelada",
};

type OfferClub = {
  nombre: string;
  ciudad: string | null;
  direccion: string | null;
  tipo: string;
  latitud: number | null;
  longitud: number | null;
  reglamento: string | null;
  requiere_caddie_invitado: boolean;
  carrito_obligatorio: boolean;
  requiere_ghin: boolean;
  recomendacion_llegada: string | null;
  costo_creditos: number;
  nivel: ClubNivel;
  acceso: ClubAcceso;
};

export default async function OfertaDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();

  const { data: offer } = await supabase
    .from("tee_time_offers")
    .select(OFFER_DETAIL_SELECT)
    .eq("id", id)
    .single();

  if (!offer) notFound();

  // Regla 0020: para usar créditos primero hay que publicar una ronda propia.
  const { data: propias } = await supabase
    .from("tee_time_offers")
    .select("id")
    .eq("host_id", profile.id)
    .in("estado", ["activa", "cerrada"]);
  const yaPublico = (propias?.length ?? 0) > 0;

  const club = (offer as unknown as { clubs: OfferClub | null }).clubs;
  const host = (
    offer as unknown as {
      profiles: {
        id: string;
        nombre: string;
        handicap_manual: number | null;
        ghin_id: string | null;
      } | null;
    }
  ).profiles;

  const compartidos = { carrito: offer.carrito_compartido, caddie: offer.caddie_compartido };
  const desglose = [
    ...COSTO_CONCEPTOS.map((c) => {
      const completo = (offer as unknown as Record<string, number | null>)[c.key];
      const parte = parteInvitado(c.key, completo, compartidos);
      return {
        label: c.label,
        monto: parte,
        nota: completo && parte !== completo ? `mitad de ${formatMoneda(completo)}, compartido` : "",
      };
    }),
    {
      label: "Otros cargos",
      monto: parteInvitado("costo_otros" as CostoKey, offer.costo_otros),
      nota: offer.concepto_otros ?? "",
    },
  ].filter((d) => d.monto > 0);

  // Si el green fee no aparece en la cuenta, se dice por qué: en clubes de
  // pase no tiene costo; en clubes con green fee lo paga el invitado (el
  // anfitrión nunca lo cubre, 0025) pero el anfitrión no indicó el monto.
  const greenFeeCapturado = (offer.costo_green_fee ?? 0) > 0;
  const notaGreenFee = greenFeeCapturado
    ? null
    : club?.acceso === "pase"
      ? "Sin costo: entras con el pase de invitado del anfitrión"
      : invitadoPagaGreenFee(club?.acceso)
        ? "Lo pagas directo en el club; el anfitrión no indicó el monto"
        : null;
  const montoGreenFee = club?.acceso === "pase" ? "$0" : "Por confirmar";
  const totalInvitado = offer.costo_estimado ?? totalCostos(offer as Costos, compartidos);

  const isHost = offer.host_id === profile.id;
  const cuposLibres = offer.pases_disponibles - offer.pases_confirmados;
  // Salida con fecha fija que ya empezó: "En curso" 15 min y luego ya no se ofrece.
  const momento = momentoSalida(offer);
  const proponerFecha = offer.fecha_flexible || !offer.fecha || !offer.hora;
  const creditosFijos = creditosRonda(club, proponerFecha ? null : offer.fecha, proponerFecha ? null : offer.hora);
  const extraFinDeSemana = proponerFecha && (club?.nivel === "premium" || club?.nivel === "gold");
  const { data: documentosClub } = await supabase
    .from("club_documentos")
    .select("id, tipo, titulo, url")
    .eq("club_id", offer.club_id)
    .order("created_at");
  const documentos = (documentosClub ?? []) as { id: string; tipo: string; titulo: string; url: string }[];

  const tieneReglas =
    documentos.length > 0 ||
    club?.reglamento ||
    club?.requiere_caddie_invitado ||
    club?.carrito_obligatorio ||
    club?.requiere_ghin ||
    club?.recomendacion_llegada;

  // La más reciente: después de cancelar se puede volver a solicitar.
  const { data: misSolicitudes } = await supabase
    .from("requests")
    .select("*")
    .eq("offer_id", id)
    .eq("guest_id", profile.id)
    .order("created_at", { ascending: false })
    .limit(1);
  const myRequest = misSolicitudes?.[0] ?? null;
  const ronda = fechaDeRonda(myRequest, offer);
  const costoCreditos = myRequest ? Number(myRequest.creditos_cobrados) : creditosFijos.invitado;
  const creditosHost = creditosFijos.anfitrion;
  const puedeSolicitar = !myRequest || ["rechazado", "cancelado"].includes(myRequest.estado);

  // ¿Alguien ya pidió la ronda? Mientras no, el anfitrión puede cancelarla o
  // cambiarle el horario (0029).
  const { data: solicitudesActivas } = isHost
    ? await supabase
        .from("requests")
        .select("id")
        .eq("offer_id", id)
        .in("estado", ["pendiente", "contrapropuesta", "aprobado", "jugado"])
    : { data: [] };
  const hostPuedeEditar = isHost && offer.estado === "activa" && (solicitudesActivas ?? []).length === 0;

  const detallesLiberados = isHost || ["aprobado", "jugado"].includes(myRequest?.estado ?? "");

  let hostContact: string | null = null;
  if (detallesLiberados && !isHost) {
    const { data: contact } = await supabase
      .from("profile_contacts")
      .select("telefono")
      .eq("user_id", offer.host_id)
      .maybeSingle();
    hostContact = contact?.telefono ?? null;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <div className="mb-3 flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-swf-verde">{club?.nombre}</h1>
            {club ? (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-swf-verde/70">
                <NivelBadge nivel={club.nivel} />
                <span>{accesoLabel(club.acceso)}</span>
              </p>
            ) : null}
            {club?.ciudad ? <p className="text-sm text-swf-verde/70">{club.ciudad}</p> : null}
            {club?.direccion ? (
              <a
                href={mapsUrl(club.direccion, club)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-sm text-swf-dorado underline"
              >
                Ver ubicación en Google Maps
              </a>
            ) : null}
          </div>
          {momento === "futura" ? (
            <Badge tone={offer.estado === "activa" ? "success" : "default"}>{offer.estado}</Badge>
          ) : (
            <Badge tone="warning">{momento === "en_curso" ? "En curso" : "Ya se jugó"}</Badge>
          )}
        </div>
        <p className="text-lg text-swf-verde">
          {myRequest && ronda.fecha && ["pendiente", "aprobado", "jugado"].includes(myRequest.estado) ? (
            <>
              {myRequest.estado === "pendiente" && proponerFecha ? "Propusiste: " : "Tu ronda: "}
              {fechaHoraLabel(ronda.fecha, ronda.hora)}
            </>
          ) : proponerFecha ? (
            "Fecha a coordinar con el anfitrión"
          ) : (
            `${formatFecha(offer.fecha!)} · ${formatHora(offer.hora!)}`
          )}
        </p>
        <p className="mt-1 text-sm text-swf-verde/70">
          {cuposLibres} de {offer.pases_disponibles} pases disponibles
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {offer.caddie_compartido ? (
            <Badge>
              Caddie compartido
            </Badge>
          ) : null}
          {offer.carrito_compartido ? (
            <Badge>
              Carrito compartido
            </Badge>
          ) : null}
          {totalInvitado > 0 ? (
            <a href="#costos" className="rounded-full focus:outline-none focus:ring-2 focus:ring-swf-dorado">
              <Badge tone="gold">Costo aprox.: {formatMoneda(totalInvitado)} · ver qué incluye</Badge>
            </a>
          ) : null}
          <Badge tone="gold">
            {isHost
              ? `Recibes ${formatCreditos(creditosHost)} por invitado`
              : `Vale ${formatCreditos(costoCreditos)}`}
          </Badge>
          {extraFinDeSemana && !myRequest ? <Badge>+½ crédito sáb y dom de 7 a 11 am</Badge> : null}
          {invitadoPagaGreenFee(club?.acceso) ? <Badge>El green fee lo paga el invitado</Badge> : null}
        </div>

        <div className="mt-4 border-t border-swf-verde/10 pt-4">
          <p className="text-sm text-swf-verde/70">
            Anfitrión:{" "}
            <Link href={`/perfil/${host?.id}`} className="font-medium text-swf-verde underline">
              {host?.nombre}
            </Link>
            {host?.handicap_manual !== null && host?.handicap_manual !== undefined
              ? ` — Handicap ${host.handicap_manual}`
              : ""}
          </p>
        </div>
      </Card>

      <Card id="costos" className="scroll-mt-24">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-swf-verde">¿Qué incluye el costo?</h2>
          {totalInvitado > 0 ? (
            <p className="text-lg font-semibold text-swf-verde">{formatMoneda(totalInvitado)}</p>
          ) : null}
        </div>
        {desglose.length > 0 ? (
          <ul className="divide-y divide-swf-verde/10 text-sm">
            {notaGreenFee ? (
              <li className="flex items-start justify-between gap-3 py-2">
                <span className="text-swf-verde">
                  Green fee
                  <span className="block text-xs text-swf-verde/60">{notaGreenFee}</span>
                </span>
                <span className="shrink-0 text-swf-verde/70">{montoGreenFee}</span>
              </li>
            ) : null}
            {desglose.map((d) => (
              <li key={d.label} className="flex items-start justify-between gap-3 py-2">
                <span className="text-swf-verde">
                  {d.label}
                  {d.nota ? <span className="block text-xs text-swf-verde/60">{d.nota}</span> : null}
                </span>
                <span className="shrink-0 font-medium text-swf-verde">{formatMoneda(d.monto)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {desglose.length === 0 ? (
          <p className="text-sm text-swf-verde/70">
            {notaGreenFee
              ? club?.acceso === "pase"
                ? "El green fee no tiene costo porque entras con el pase de invitado del anfitrión. "
                : "El green fee lo pagas directo en el club; el anfitrión no indicó el monto. "
              : ""}
            {totalInvitado > 0
              ? `El anfitrión no desglosó ${notaGreenFee ? "el resto del" : "este"} monto. Pregúntale qué incluye cuando coordinen la ronda.`
              : `El anfitrión no indicó ${notaGreenFee ? "otros costos" : "costos"} para esta salida. Confírmalos al coordinar la ronda.`}
          </p>
        ) : null}
        <p className="mt-3 rounded-md bg-swf-dorado/10 px-3 py-2 text-xs text-swf-verde/80">
          {totalInvitado > 0
            ? "Son montos aproximados que pagas directo en el club el día de la ronda, no a través de SwapFairways. "
            : ""}
          {costoCreditos === 1
            ? "El crédito de la salida es aparte."
            : `Los ${formatCreditos(costoCreditos)} de la salida son aparte.`}
        </p>
      </Card>

      {tieneReglas ? (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-swf-verde">Reglas del club</h2>
            <Link href="/reglas" className="text-xs text-swf-verde/60 underline">
              Reglas de SwapFairways
            </Link>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {club?.requiere_caddie_invitado ? (
              <Badge tone="warning">Caddie obligatorio para invitados</Badge>
            ) : null}
            {club?.carrito_obligatorio ? (
              <Badge tone="warning">Renta de carrito obligatoria</Badge>
            ) : null}
            {club?.requiere_ghin ? <Badge tone="warning">Debes mostrar tu GHIN</Badge> : null}
          </div>
          {club?.reglamento ? (
            <p className="whitespace-pre-line text-sm text-swf-verde/80">{club.reglamento}</p>
          ) : null}
          {club?.recomendacion_llegada ? (
            <p className="mt-2 text-sm text-swf-verde/70">
              <span className="font-medium">Recomendación de llegada:</span>{" "}
              {club.recomendacion_llegada}
            </p>
          ) : null}
          {documentos.length > 0 ? (
            <div className="mt-3 border-t border-swf-verde/10 pt-3">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-swf-verde/60">
                Estatutos y reglamentos
              </p>
              <ul className="space-y-1 text-sm">
                {documentos.map((d) => (
                  <li key={d.id}>
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-swf-verde underline decoration-swf-dorado underline-offset-2 hover:text-swf-dorado"
                    >
                      {d.titulo}
                    </a>{" "}
                    <span className="text-xs text-swf-verde/50">({docTipoLabel(d.tipo)})</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-2 text-sm font-semibold text-swf-verde">
          Detalles de encuentro y contacto
        </h2>
        {detallesLiberados ? (
          <div className="space-y-2 text-sm text-swf-verde/80">
            <p>{offer.nota || "El anfitrión no dejó una nota adicional."}</p>
            {club?.direccion ? (
              <p>
                <span className="font-medium">Punto de encuentro:</span> {club.direccion}{" "}
                <a
                  href={mapsUrl(club.direccion, club)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-swf-dorado underline"
                >
                  Abrir en Google Maps
                </a>
              </p>
            ) : null}
            {!isHost ? (
              <p>
                <span className="font-medium">Contacto del anfitrión:</span>{" "}
                {hostContact || "No registrado — coordina a través de la app."}
              </p>
            ) : null}
            {isHost && host?.ghin_id ? (
              <p>
                <span className="font-medium">Tu GHIN:</span> {host.ghin_id}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-swf-verde/60">
            El punto de encuentro, código de vestimenta y contacto del anfitrión se
            comparten automáticamente cuando tu solicitud sea aprobada.
          </p>
        )}
      </Card>

      <Card>
        {isHost && offer.estado === "cancelada" ? (
          <p className="text-sm text-swf-verde/70">Cancelaste esta ronda. Ya no aparece para los demás socios.</p>
        ) : isHost && hostPuedeEditar ? (
          <div className="space-y-3 text-sm text-swf-verde/70">
            <p>Esta es tu oferta. Todavía nadie la ha pedido, así que puedes cambiarle el horario o cancelarla.</p>
            <AdministrarOferta
              offerId={offer.id}
              fechaFlexible={offer.fecha_flexible}
              fecha={offer.fecha}
              hora={offer.hora}
              alCancelar="/mis-rondas"
            />
          </div>
        ) : isHost ? (
          <div className="text-sm text-swf-verde/70">
            <p className="mb-3">
              Esta es tu oferta. Como ya tiene solicitudes, no se puede cancelar ni cambiar de horario.
              Administra las solicitudes en:
            </p>
            <LinkButton href="/mis-rondas" variant="secondary">
              Ir a Mis rondas
            </LinkButton>
          </div>
        ) : myRequest && !puedeSolicitar ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-swf-verde">{ESTADO_LABEL[myRequest.estado]}</p>
            {myRequest.estado === "aprobado" && ronda.fecha ? (
              <p className="text-sm text-swf-verde/80">
                <span className="font-medium">{fechaHoraLabel(ronda.fecha, ronda.hora)}</span> ·{" "}
                {formatCreditos(costoCreditos)} (se cobran cuando se juega)
              </p>
            ) : null}
            {myRequest.estado === "contrapropuesta" && myRequest.opciones ? (
              <ElegirFecha
                requestId={myRequest.id}
                opciones={(myRequest.opciones as { fecha: string; hora: string }[]).map((o) => ({
                  label: fechaHoraLabel(o.fecha, o.hora),
                  creditos: formatCreditos(creditosRonda(club, o.fecha, o.hora).invitado),
                }))}
              />
            ) : null}
            {["pendiente", "contrapropuesta", "aprobado"].includes(myRequest.estado) ? (
              <>
                {myRequest.estado === "aprobado" ? (
                  <p className="text-xs text-swf-verde/60">
                    Puedes cancelar sin costo hasta 24 horas antes. Después se te cobran los créditos y los
                    recibe tu anfitrión.
                  </p>
                ) : null}
                <CancelarRonda
                  requestId={myRequest.id}
                  label={myRequest.estado === "aprobado" ? "Cancelar ronda" : "Retirar solicitud"}
                  aviso={avisoAlCancelar({
                    esInvitado: true,
                    estado: myRequest.estado,
                    fecha: ronda.fecha,
                    hora: ronda.hora,
                    creditos: costoCreditos,
                  })}
                />
              </>
            ) : null}
          </div>
        ) : momento !== "futura" ? (
          <p className="text-sm text-swf-verde/60">
            {momento === "en_curso"
              ? "Esta salida ya está empezando; ya no se puede solicitar."
              : "Esta salida ya se jugó."}
          </p>
        ) : cuposLibres > 0 && offer.estado === "activa" && !yaPublico ? (
          <div className="rounded-md bg-swf-dorado/15 px-4 py-3 text-sm text-swf-verde">
            <p className="font-medium">Primero publica una ronda en tu club</p>
            <p className="mt-1 text-swf-verde/70">
              Para usar tus créditos en otros campos necesitas haber anfitrionado: publica una salida en
              tu club y después podrás solicitar esta.
            </p>
            <div className="mt-3">
              <LinkButton href="/ofertas/nueva" variant="secondary">
                Publicar una ronda
              </LinkButton>
            </div>
          </div>
        ) : cuposLibres > 0 && offer.estado === "activa" ? (
          <div className="space-y-3">
            {myRequest ? (
              <p className="text-sm text-swf-verde/70">{ESTADO_LABEL[myRequest.estado]}. Puedes volver a solicitar.</p>
            ) : null}
            <RequestButton
              offerId={offer.id}
              club={club}
              proponerFecha={proponerFecha}
              fechaOferta={offer.fecha}
              horaOferta={offer.hora}
            />
          </div>
        ) : (
          <p className="text-sm text-swf-verde/60">Ya no quedan pases disponibles.</p>
        )}
      </Card>
    </div>
  );
}
