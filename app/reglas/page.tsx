import type { Metadata } from "next";
import Link from "next/link";
import { Documento, Lista } from "@/components/documento/Documento";
import {
  DIAS_PARA_APELAR,
  DIAS_SUSPENSION,
  MESES_VENCE_PRIMERA,
  MESES_VENCE_SIGUIENTES,
  TIPOS_FALTA,
} from "@/lib/faltas";

export const metadata: Metadata = {
  title: "Reglas de las salidas y amonestaciones · SwapFairways",
  description: "Cómo comportarse en una salida de SwapFairways y qué pasa cuando alguien comete una falta.",
};

export default function ReglasPage() {
  return (
    <Documento
      titulo="Reglas de las salidas y amonestaciones"
      actualizado="6 de diciembre de 2026"
      resumen={
        <p>
          SwapFairways funciona porque los socios abren las puertas de su club a otros socios. Estas reglas cuidan esa
          confianza: aplican a anfitriones e invitados en cada salida y forman parte de los{" "}
          <Link href="/terminos" className="underline">Términos y condiciones</Link>.
        </p>
      }
      secciones={[
        {
          id: "antes",
          titulo: "Antes de la salida",
          contenido: (
            <Lista
              items={[
                "Responde las solicitudes en menos de 48 horas. Si no puedes en la fecha propuesta, propón dos opciones.",
                "Lee el reglamento del club en la página de la ronda: código de vestimenta, caddie y carrito obligatorios, GHIN, horarios.",
                "Confirma con tu anfitrión o invitado el punto de encuentro y la hora. El teléfono se comparte cuando la ronda queda confirmada.",
                "Si no puedes ir, cancela desde la app lo antes posible. Con más de 24 horas no tiene costo.",
              ]}
            />
          ),
        },
        {
          id: "durante",
          titulo: "Durante la salida",
          contenido: (
            <Lista
              items={[
                "Llega al menos 30 minutos antes de tu hora de salida.",
                "Respeta el reglamento y los estatutos del club que te recibe: vestimenta, ritmo de juego, uso de carritos, áreas restringidas y horarios.",
                "Trata con respeto a tu anfitrión, a los demás jugadores, caddies, staff, marshals y a cualquier persona del club.",
                "Mantén un buen ritmo de juego y la etiqueta del golf: reparar piques y divots, rastrillar bunkers, silencio en el swing ajeno.",
                "Consume alcohol con moderación. Llegar o jugar en estado de ebriedad es una falta.",
                "Paga directo en el club lo que te corresponde (green fee, caddie, carrito, consumos). SwapFairways no cobra nada por la ronda.",
                "El anfitrión es responsable de presentar a su invitado en el club y el invitado de respetar las reglas que el anfitrión le indique.",
              ]}
            />
          ),
        },
        {
          id: "despues",
          titulo: "Después de la salida",
          contenido: (
            <Lista
              items={[
                "El anfitrión marca la ronda como jugada en Mis rondas. En ese momento se mueven los créditos.",
                "Los dos califican a su compañero de ronda (1 a 5 estrellas). Sé honesto y concreto: las reseñas ayudan a toda la comunidad.",
                "Si algo salió mal, usa el botón Reportar en la ronda. Los reportes los revisa el equipo de SwapFairways antes de contar como falta.",
              ]}
            />
          ),
        },
        {
          id: "cancelaciones",
          titulo: "Cancelaciones",
          contenido: (
            <Lista
              items={[
                "Invitado, con más de 24 horas: cancela sin costo.",
                "Invitado, con menos de 24 horas: se le cobran los créditos de la ronda, los recibe el anfitrión y cuenta como falta.",
                "Anfitrión: puede cancelar sin costo para nadie. Hazlo con la mayor anticipación posible; cancelar seguido afecta tu reputación.",
                "No presentarse sin avisar es una falta (la reporta la otra persona).",
              ]}
            />
          ),
        },
        {
          id: "faltas",
          titulo: "¿Qué cuenta como falta?",
          contenido: (
            <>
              <p>Son faltas, sin limitarse a esta lista:</p>
              <Lista
                items={(
                  [
                    "no_show",
                    "cancelacion_tardia",
                    "reglamento_club",
                    "embriaguez",
                    "falta_respeto",
                    "pelea",
                    "cobro_por_fuera",
                    "resena_baja",
                  ] as const
                ).map((t) => (
                  <>
                    <strong>{TIPOS_FALTA[t].label}.</strong> {TIPOS_FALTA[t].descripcion}
                  </>
                ))}
              />
              <p>
                Son faltas cívicas comunes: cualquier falta de respeto en general, dentro o fuera del campo, hacia
                cualquier persona.
              </p>
            </>
          ),
        },
        {
          id: "amonestaciones",
          titulo: "Amonestaciones",
          contenido: (
            <>
              <p>Cuentan las faltas confirmadas que siguen vigentes:</p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-swf-verde/20 text-left">
                      <th className="py-2 pr-3">Falta</th>
                      <th className="py-2 pr-3">Consecuencia</th>
                      <th className="py-2">Vence</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">1.ª</td>
                      <td className="py-2 pr-3">Aviso por correo.</td>
                      <td className="py-2">A los {MESES_VENCE_PRIMERA} meses</td>
                    </tr>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">2.ª</td>
                      <td className="py-2 pr-3">
                        Suspensión de {DIAS_SUSPENSION} días: no puedes solicitar ni publicar rondas.
                      </td>
                      <td className="py-2">A los {MESES_VENCE_SIGUIENTES} meses</td>
                    </tr>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">3.ª o más</td>
                      <td className="py-2 pr-3">Revisión de tu cuenta por el equipo; puede terminar en baja.</td>
                      <td className="py-2">A los {MESES_VENCE_SIGUIENTES} meses</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3">Grave</td>
                      <td className="py-2 pr-3">
                        Baja inmediata (por ejemplo: agresión, pelea, fraude o cobrar por fuera).
                      </td>
                      <td className="py-2">—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                Los reportes y las reseñas de 1 o 2 estrellas los revisa el equipo antes de contar como falta. La
                cancelación con menos de 24 horas cuenta sola. Te avisamos por correo cada vez que se confirma una
                falta y puedes ver las tuyas en tu perfil.
              </p>
            </>
          ),
        },
        {
          id: "apelaciones",
          titulo: "Apelaciones",
          contenido: (
            <p>
              Si crees que una falta es injusta, apélala desde tu perfil en los {DIAS_PARA_APELAR} días siguientes a
              que se confirmó, explicando qué pasó. El equipo la revisa; si la acepta, la falta se anula junto con su
              consecuencia.
            </p>
          ),
        },
        {
          id: "clubes",
          titulo: "Las reglas de cada club van primero",
          contenido: (
            <p>
              Cada club tiene su reglamento y sus estatutos, y siempre prevalecen dentro de sus instalaciones. Una
              sanción del club (por ejemplo, prohibirle la entrada a un invitado) puede además contar como falta en
              SwapFairways.
            </p>
          ),
        },
      ]}
    />
  );
}
