import type { Metadata } from "next";
import Link from "next/link";
import { Documento, Lista } from "@/components/documento/Documento";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Términos y condiciones · SwapFairways",
  description: "Términos y condiciones de uso de SwapFairways.",
};

export default function TerminosPage() {
  const contacto = CONTACT_EMAIL ?? "el correo de contacto de SwapFairways";
  return (
    <Documento
      titulo="Términos y condiciones"
      actualizado="6 de diciembre de 2026"
      aviso={
        <>
          Versión del piloto. Estos términos se revisarán con un abogado antes del lanzamiento general; te avisaremos
          por correo de cualquier cambio importante.
        </>
      }
      resumen={
        <p>
          Estos términos regulan el uso de SwapFairways (el sitio, la app y los servicios relacionados). Al crear una
          cuenta o usar SwapFairways aceptas estos términos, las{" "}
          <Link href="/reglas" className="underline">Reglas de las salidas y amonestaciones</Link>, la{" "}
          <Link href="/politica-creditos" className="underline">Política de créditos</Link> y el{" "}
          <Link href="/privacidad" className="underline">Aviso de privacidad</Link>. Si no estás de acuerdo, no uses
          SwapFairways.
        </p>
      }
      secciones={[
        {
          id: "que-es",
          titulo: "Qué es SwapFairways",
          contenido: (
            <>
              <p>
                SwapFairways es una red que conecta a socios de clubes de golf en México para que se inviten entre sí:
                un socio anfitriona una ronda en su club y, a cambio, gana créditos para jugar en el club de otro
                socio.
              </p>
              <p>
                SwapFairways no es un club de golf, no administra campos, no vende green fees ni reservaciones y no es
                agente de ningún club. Cada ronda es un acuerdo entre el anfitrión y su invitado, sujeto a las reglas
                del club donde se juega.
              </p>
            </>
          ),
        },
        {
          id: "membresia",
          titulo: "Quién puede ser socio",
          contenido: (
            <Lista
              items={[
                "Debes ser mayor de 18 años y tener capacidad legal para aceptar estos términos.",
                "Para anfitrionar debes ser socio (o tener derecho a invitar) del club que registras en tu perfil, y respetar sus reglas sobre invitados.",
                "La información de tu perfil (nombre, club, handicap, GHIN, teléfono) debe ser verdadera y estar actualizada.",
                "Durante el piloto el registro puede requerir un código de invitación. SwapFairways puede aceptar o rechazar solicitudes de registro.",
                "No puedes registrarte si antes te dimos de baja, ni tener más de una cuenta.",
                "Eres responsable de lo que pase con tu cuenta: protege tu contraseña y avísanos si alguien más la usa.",
              ]}
            />
          ),
        },
        {
          id: "anfitrion",
          titulo: "Responsabilidades del anfitrión",
          contenido: (
            <Lista
              items={[
                "Publicar rondas reales, con fecha, hora, pases y costos aproximados lo más exactos posible.",
                "Confirmar que su club permite invitados en esa fecha y hora, y gestionar el pase o la reservación ante el club.",
                "Informar a su invitado las reglas del club (vestimenta, caddie, carrito, GHIN, horarios) y el punto de encuentro.",
                "Presentar a su invitado en el club y acompañarlo durante la ronda.",
                "Marcar la ronda como jugada en la app cuando se juegue.",
              ]}
            />
          ),
        },
        {
          id: "invitado",
          titulo: "Responsabilidades del invitado",
          contenido: (
            <Lista
              items={[
                "Llegar puntual y cumplir el reglamento del club anfitrión y las indicaciones de su anfitrión.",
                "Pagar directo en el club lo que le corresponda: green fee, caddie, carrito, propinas y consumos.",
                "Responder por los daños que cause en las instalaciones del club.",
                "Cancelar desde la app con la mayor anticipación posible.",
              ]}
            />
          ),
        },
        {
          id: "creditos",
          titulo: "Créditos",
          contenido: (
            <>
              <p>
                Los créditos son el sistema con el que se intercambian rondas dentro de SwapFairways. Las reglas
                completas están en la <Link href="/politica-creditos" className="underline">Política de créditos</Link>.
                En resumen:
              </p>
              <Lista
                items={[
                  "Se ganan anfitrionando y se usan para jugar en otros clubes. Se mueven solo cuando la ronda se juega (o cuando un invitado cancela con menos de 24 horas).",
                  "No se compran, no se venden, no se transfieren entre socios y no tienen valor en dinero.",
                  "No vencen mientras tu cuenta esté activa. Si tu cuenta se cierra o te damos de baja, los pierdes.",
                  "SwapFairways puede ajustar el valor de los créditos por club o por horario, y retirar créditos obtenidos con fraude, error o abuso.",
                ]}
              />
            </>
          ),
        },
        {
          id: "pagos",
          titulo: "Pagos y costos",
          contenido: (
            <p>
              Durante el piloto, usar SwapFairways no tiene costo. Los montos que se muestran en una ronda (green fee,
              caddie, carrito, otros) son aproximados, los define el club y se pagan directo ahí; SwapFairways no los
              cobra ni los garantiza. Si en el futuro hay una membresía o cuota, se publicará con anticipación y no se
              cobrará sin tu aceptación.
            </p>
          ),
        },
        {
          id: "cancelaciones",
          titulo: "Solicitudes, confirmaciones y cancelaciones",
          contenido: (
            <Lista
              items={[
                "Una ronda queda confirmada cuando el anfitrión aprueba la solicitud o el invitado elige una de las fechas que propuso el anfitrión.",
                "El invitado puede cancelar sin costo con más de 24 horas de anticipación. Con menos de 24 horas pierde los créditos de la ronda (los recibe el anfitrión) y cuenta como falta.",
                "El anfitrión puede cancelar sin costo. Cancelar seguido afecta su reputación y puede revisarse.",
                "SwapFairways puede cancelar una ronda que incumpla estos términos.",
              ]}
            />
          ),
        },
        {
          id: "resenas",
          titulo: "Reseñas y contenido",
          contenido: (
            <>
              <p>
                Después de cada ronda, anfitrión e invitado se califican. Las reseñas deben ser honestas, basadas en la
                experiencia real y respetuosas. No se permiten reseñas falsas, ofensivas, discriminatorias o a cambio
                de algo.
              </p>
              <p>
                Lo que publicas (fotos, comentarios, notas) es tuyo, pero nos das permiso de mostrarlo dentro de
                SwapFairways para operar el servicio. Podemos quitar contenido que incumpla estos términos.
                SwapFairways no verifica cada reseña y no responde por lo que digan los socios.
              </p>
            </>
          ),
        },
        {
          id: "conducta",
          titulo: "Conducta prohibida",
          contenido: (
            <Lista
              items={[
                "Faltar el respeto, acosar, amenazar o discriminar a cualquier persona.",
                "Pelear o provocar peleas, o jugar en estado de ebriedad.",
                "Incumplir el reglamento o los estatutos de un club.",
                "Cobrar o pedir dinero por invitar, o revender pases o rondas.",
                "Coordinar rondas falsas para ganar créditos, crear cuentas falsas o abusar de las recompensas por referido.",
                "Dar información falsa (club, handicap, GHIN, identidad).",
                "Usar la información de otros socios para fines distintos a coordinar una ronda, o extraer datos de la app de forma automatizada.",
              ]}
            />
          ),
        },
        {
          id: "sanciones",
          titulo: "Faltas, suspensión y baja",
          contenido: (
            <p>
              Las faltas y sus consecuencias (aviso, suspensión de 30 días, revisión y baja) están en las{" "}
              <Link href="/reglas#amonestaciones" className="underline">Reglas de las salidas y amonestaciones</Link>.
              Además, SwapFairways puede suspender o dar de baja una cuenta de inmediato ante una falta grave, un riesgo
              para otras personas, fraude o una obligación legal. Mientras revisamos un caso podemos pausar la cuenta.
              Puedes apelar en los 14 días siguientes escribiendo desde tu perfil o a {contacto}.
            </p>
          ),
        },
        {
          id: "responsabilidad",
          titulo: "Riesgos y responsabilidad",
          contenido: (
            <>
              <p>
                El golf es una actividad física con riesgos (lesiones, golpes de pelota, accidentes con carritos,
                clima). Juegas bajo tu propio riesgo y te recomendamos contar con seguro de gastos médicos y de
                responsabilidad civil.
              </p>
              <p>
                SwapFairways ofrece la plataforma tal como está y no garantiza que siempre esté disponible ni sin
                errores. No somos responsables por lo que hagan los socios, los clubes o terceros, ni por daños,
                lesiones, pérdidas o cargos que ocurran antes, durante o después de una ronda. En la medida que lo
                permita la ley, nuestra responsabilidad total frente a ti se limita a lo que nos hayas pagado en los
                últimos 12 meses (durante el piloto, nada).
              </p>
              <p>
                Te comprometes a responder frente a SwapFairways por reclamaciones de terceros que resulten de tu
                conducta o de incumplir estos términos.
              </p>
            </>
          ),
        },
        {
          id: "privacidad",
          titulo: "Privacidad",
          contenido: (
            <p>
              Tratamos tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de
              los Particulares y a nuestro <Link href="/privacidad" className="underline">Aviso de privacidad</Link>.
              Tu teléfono solo se comparte con tu anfitrión o invitado cuando una ronda queda confirmada.
            </p>
          ),
        },
        {
          id: "cambios",
          titulo: "Cambios al servicio y a estos términos",
          contenido: (
            <p>
              SwapFairways está en piloto y puede cambiar funciones, reglas de créditos o estos términos. Los cambios
              importantes se avisarán por correo o en la app con anticipación; si sigues usando SwapFairways después,
              los aceptas. Puedes cerrar tu cuenta cuando quieras escribiendo a {contacto}.
            </p>
          ),
        },
        {
          id: "ley",
          titulo: "Ley aplicable y controversias",
          contenido: (
            <p>
              Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Antes de cualquier reclamación, te
              pedimos escribirnos para intentar resolverla de buena fe en 30 días. Si no se resuelve, las partes se
              someten a los tribunales competentes de la Ciudad de México, sin perjuicio de los derechos que te
              otorga la Ley Federal de Protección al Consumidor.
            </p>
          ),
        },
        {
          id: "contacto",
          titulo: "Contacto",
          contenido: <p>Dudas sobre estos términos: {contacto}.</p>,
        },
      ]}
    />
  );
}
