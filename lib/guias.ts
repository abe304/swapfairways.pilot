// Guías de SwapFairways (/guias). Cada guía son secciones con párrafos y
// listas en texto plano; la página las da formato.

export type BloqueGuia = { titulo: string; parrafos?: string[]; lista?: string[] };
export type Guia = {
  slug: string;
  titulo: string;
  categoria: "Empezar" | "Anfitrión" | "Invitado" | "Comunidad";
  resumen: string;
  minutos: number;
  bloques: BloqueGuia[];
};

export const GUIAS: Guia[] = [
  {
    slug: "como-funciona",
    titulo: "Cómo funciona SwapFairways",
    categoria: "Empezar",
    resumen: "Abre tu club, juega en otros: créditos, solicitudes y rondas en cinco minutos.",
    minutos: 4,
    bloques: [
      {
        titulo: "La idea",
        parrafos: [
          "SwapFairways es una red de socios de clubes de golf en México. Cuando invitas a otro socio a jugar en tu club, ganas créditos. Con esos créditos juegas en el club de otro socio.",
          "No hay membresía ni comisiones durante el piloto: solo pagas en el club lo que cobre (caddie, carrito, green fee si aplica).",
        ],
      },
      {
        titulo: "Los pasos",
        lista: [
          "Completa tu perfil: club, handicap, GHIN y teléfono.",
          "Publica tu primera ronda en tu club. Al hacerlo se activan tus 3 créditos de bienvenida.",
          "Explora las rondas de otros clubes y solicita la que te guste.",
          "El anfitrión acepta (o te propone dos fechas) y la ronda queda confirmada con fecha, hora y punto de encuentro.",
          "Se juega, el anfitrión la marca como jugada y se mueven los créditos. Después se califican.",
        ],
      },
      {
        titulo: "Cuánto vale una ronda",
        parrafos: [
          "Premium vale 3 créditos, Gold 2 y Silver 1 cuando entras con pase de invitado. En clubes con green fee o públicos pagas el green fee en el club y la ronda te cuesta 1 crédito. Sábado y domingo de 7 a 11 am, en Gold y Premium, la ronda vale ½ crédito más.",
        ],
      },
    ],
  },
  {
    slug: "primera-ronda-anfitrion",
    titulo: "Tu primera ronda como anfitrión",
    categoria: "Anfitrión",
    resumen: "Cómo publicar, responder solicitudes y recibir a tu invitado en tu club.",
    minutos: 5,
    bloques: [
      {
        titulo: "Antes de publicar",
        lista: [
          "Revisa con tu club cuántos invitados puedes llevar, en qué días y horarios, y cuánto cuesta el pase o green fee.",
          "Elige si tu ronda tiene fecha fija o es \"a coordinar\". Con fecha a coordinar, el invitado te propone el día y la hora.",
          "Escribe los costos aproximados (caddie, carrito, propina). El carrito y el caddie compartidos se dividen a la mitad para el invitado.",
          "En la nota pon lo que tu invitado debe saber: dónde verse, vestimenta, si debe llevar su GHIN.",
        ],
      },
      {
        titulo: "Cuando llega una solicitud",
        lista: [
          "Responde en menos de 48 horas.",
          "Si te queda la fecha, acéptala. Si no, propón dos fechas que te funcionen; tu invitado elige una.",
          "Si no puedes recibirlo, recházala con tiempo para que busque otra ronda.",
        ],
      },
      {
        titulo: "El día de la ronda",
        lista: [
          "Avisa en la recepción del club que llevas un invitado y regístralo como pida tu club.",
          "Preséntale el campo y las reglas locales. Eres su anfitrión durante toda la ronda.",
          "Al terminar, marca la ronda como jugada en Mis rondas para recibir tus créditos, y califica a tu invitado.",
        ],
      },
    ],
  },
  {
    slug: "buen-invitado",
    titulo: "Cómo ser un buen invitado",
    categoria: "Invitado",
    resumen: "Puntualidad, pagos y detalles que hacen que te vuelvan a invitar.",
    minutos: 4,
    bloques: [
      {
        titulo: "Antes",
        lista: [
          "Lee el reglamento del club en la página de la ronda: vestimenta, caddie y carrito obligatorios, GHIN.",
          "Confirma con tu anfitrión el punto de encuentro y la hora. Su teléfono aparece cuando la ronda se confirma.",
          "Si no puedes ir, cancela con más de 24 horas y no te cuesta nada.",
        ],
      },
      {
        titulo: "En el club",
        lista: [
          "Llega 30 minutos antes.",
          "Sigue las indicaciones de tu anfitrión y del staff del club.",
          "Paga lo que te corresponde directo en el club: caddie, carrito, green fee si aplica, propinas y consumos.",
          "Cuida el campo: repara piques, rastrilla bunkers y mantén buen ritmo de juego.",
        ],
      },
      {
        titulo: "Después",
        lista: [
          "Califica a tu anfitrión con una reseña honesta.",
          "Un mensaje de agradecimiento siempre cae bien. La mejor forma de corresponder es invitarlo a tu club.",
        ],
      },
    ],
  },
  {
    slug: "etiqueta-clubes",
    titulo: "Etiqueta en clubes privados",
    categoria: "Comunidad",
    resumen: "Lo básico para que cualquier club te reciba con gusto.",
    minutos: 3,
    bloques: [
      {
        titulo: "Vestimenta",
        lista: [
          "Camisa con cuello, pantalón o bermuda de vestir; nada de mezclilla ni playeras deportivas, salvo que el club diga otra cosa.",
          "Zapatos de golf con spikes suaves.",
          "Algunos clubes tienen reglas para la casa club y el restaurante: pregunta a tu anfitrión.",
        ],
      },
      {
        titulo: "En el campo",
        lista: [
          "Respeta los turnos de salida y el ritmo de juego; deja pasar si van más lento.",
          "Silencio y quietud cuando otro jugador hace su swing.",
          "Respeta las indicaciones del marshal y del staff.",
          "Trata con respeto a los caddies: son parte del club.",
          "Alcohol con moderación. Jugar en estado de ebriedad es una falta.",
        ],
      },
    ],
  },
  {
    slug: "cancelaciones-creditos",
    titulo: "Cancelaciones y créditos",
    categoria: "Empezar",
    resumen: "Cuándo se cobran los créditos y qué pasa si alguien cancela.",
    minutos: 3,
    bloques: [
      {
        titulo: "Cuándo se mueven los créditos",
        parrafos: [
          "Al solicitar y al confirmar no se descuenta nada. Los créditos se cobran al invitado y los recibe el anfitrión cuando el anfitrión marca la ronda como jugada.",
        ],
      },
      {
        titulo: "Si cancelas",
        lista: [
          "Como invitado, con más de 24 horas: sin costo.",
          "Como invitado, con menos de 24 horas: pierdes los créditos de la ronda, los recibe tu anfitrión y cuenta como falta.",
          "Como anfitrión: sin costo para nadie, pero hazlo con tiempo.",
          "No presentarte sin avisar es una falta.",
        ],
      },
    ],
  },
  {
    slug: "resenas-amonestaciones",
    titulo: "Reseñas, reportes y amonestaciones",
    categoria: "Comunidad",
    resumen: "Cómo calificar, cómo reportar una falta y qué pasa después.",
    minutos: 4,
    bloques: [
      {
        titulo: "Reseñas",
        parrafos: [
          "Después de cada ronda jugada, anfitrión e invitado se califican de 1 a 5 estrellas y pueden marcar etiquetas como \"Puntual\" o \"Faltó a la etiqueta\". Las reseñas de 1 o 2 estrellas las revisa el equipo y pueden contar como falta.",
        ],
      },
      {
        titulo: "Reportar",
        parrafos: [
          "Si tu compañero de ronda no se presentó, no respetó el reglamento del club, se emborrachó, faltó el respeto a alguien o se peleó, usa el botón Reportar en la ronda (en Mis rondas). Cuenta qué pasó; el equipo lo revisa antes de que cuente.",
        ],
      },
      {
        titulo: "Amonestaciones",
        lista: [
          "1.ª falta: aviso. Vence a los 6 meses.",
          "2.ª falta: 30 días sin poder solicitar ni publicar rondas. Vence a los 12 meses.",
          "3.ª falta o más: revisión de la cuenta; puede terminar en baja.",
          "Falta grave (agresión, pelea, fraude, cobrar por fuera): baja inmediata.",
          "Puedes apelar desde tu perfil en los 14 días siguientes.",
        ],
      },
    ],
  },
];

export function guiaPorSlug(slug: string) {
  return GUIAS.find((g) => g.slug === slug) ?? null;
}
