import type { Metadata } from "next";
import { Documento, Lista } from "@/components/documento/Documento";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Aviso de privacidad · SwapFairways",
  description: "Cómo SwapFairways trata tus datos personales.",
};

export default function PrivacidadPage() {
  const contacto = CONTACT_EMAIL ?? "el correo de contacto de SwapFairways";
  return (
    <Documento
      titulo="Aviso de privacidad"
      actualizado="6 de diciembre de 2026"
      aviso={
        <>
          Borrador del piloto, preparado conforme a la Ley Federal de Protección de Datos Personales en Posesión de los
          Particulares (LFPDPPP). Falta completar los datos del responsable y revisarlo con un abogado.
        </>
      }
      secciones={[
        {
          id: "responsable",
          titulo: "Responsable",
          contenido: (
            <p>
              SwapFairways (razón social y domicilio por completar) es responsable del tratamiento de tus datos
              personales. Contacto para temas de privacidad: {contacto}.
            </p>
          ),
        },
        {
          id: "datos",
          titulo: "Datos que recabamos",
          contenido: (
            <Lista
              items={[
                "Identificación y contacto: nombre, correo electrónico y teléfono.",
                "Perfil de golf: club, handicap, número GHIN, foto y biografía.",
                "Actividad en la app: rondas publicadas y solicitadas, reseñas, reportes, faltas y movimientos de créditos.",
                "Datos técnicos: registros de acceso y de uso necesarios para operar y proteger el servicio.",
              ]}
            />
          ),
        },
        {
          id: "finalidades",
          titulo: "Para qué los usamos",
          contenido: (
            <>
              <p>Finalidades necesarias para el servicio:</p>
              <Lista
                items={[
                  "Crear y administrar tu cuenta y tus créditos.",
                  "Conectar a anfitriones e invitados y coordinar rondas (incluye compartir tu teléfono con tu contraparte cuando una ronda se confirma).",
                  "Enviarte avisos de tus rondas, solicitudes y faltas.",
                  "Verificar tu handicap y GHIN, mantener la seguridad y aplicar las reglas de la comunidad.",
                ]}
              />
              <p>Finalidades adicionales (puedes oponerte sin perder el servicio):</p>
              <Lista
                items={[
                  "Correos de seguimiento y recomendaciones para sacar provecho de SwapFairways.",
                  "Estadísticas internas para mejorar el servicio.",
                ]}
              />
            </>
          ),
        },
        {
          id: "transferencias",
          titulo: "Con quién los compartimos",
          contenido: (
            <p>
              Tu perfil (nombre, club, handicap, reseñas) es visible para otros socios. Tu teléfono solo lo ve tu
              contraparte de una ronda confirmada. Usamos proveedores que tratan datos por nuestra cuenta (alojamiento,
              base de datos, envío de correos) bajo obligaciones de confidencialidad. No vendemos tus datos.
            </p>
          ),
        },
        {
          id: "arco",
          titulo: "Tus derechos ARCO",
          contenido: (
            <p>
              Puedes acceder a tus datos, rectificarlos, cancelarlos u oponerte a su uso, así como revocar tu
              consentimiento, escribiendo a {contacto} con tu nombre, el derecho que quieres ejercer y una copia de tu
              identificación. Respondemos en un máximo de 20 días hábiles. Para dejar de recibir correos de
              seguimiento usa el enlace al final de cada correo.
            </p>
          ),
        },
        {
          id: "cambios",
          titulo: "Cambios a este aviso",
          contenido: <p>Publicaremos cualquier cambio en esta página y te avisaremos por correo si es importante.</p>,
        },
      ]}
    />
  );
}
