// Faltas y amonestaciones (migración 0031). Las reglas que aplica la base
// están en aplicar_falta; aquí están los textos que ve la gente.

export type TipoFalta =
  | "no_show"
  | "cancelacion_tardia"
  | "resena_baja"
  | "reglamento_club"
  | "embriaguez"
  | "falta_respeto"
  | "pelea"
  | "cobro_por_fuera"
  | "otra";

export type EstadoFalta = "pendiente" | "confirmada" | "descartada" | "apelada" | "anulada";
export type Consecuencia = "aviso" | "suspension" | "revision" | "baja";

export const TIPOS_FALTA: Record<TipoFalta, { label: string; descripcion: string }> = {
  no_show: { label: "No se presentó", descripcion: "No llegó a la ronda y no avisó." },
  cancelacion_tardia: {
    label: "Canceló con menos de 24 h",
    descripcion: "Canceló una ronda confirmada con menos de 24 horas de anticipación.",
  },
  resena_baja: { label: "Reseña de 1 o 2 estrellas", descripcion: "Recibió una calificación muy baja." },
  reglamento_club: {
    label: "No respetó el reglamento del club",
    descripcion: "Faltó al reglamento o a los estatutos del campo (vestimenta, ritmo, carritos, áreas, etc.).",
  },
  embriaguez: { label: "Se emborrachó en el campo", descripcion: "Estado de ebriedad durante la ronda o en el club." },
  falta_respeto: {
    label: "Falta de respeto",
    descripcion: "Le faltó el respeto a un jugador, caddie, staff, marshal o cualquier otra persona.",
  },
  pelea: { label: "Pelea o amenaza", descripcion: "Se peleó o dio indicios de pelea." },
  cobro_por_fuera: {
    label: "Cobró o pidió dinero por fuera",
    descripcion: "Pidió dinero o pagos fuera de lo que cobra el club.",
  },
  otra: { label: "Otra mala práctica", descripcion: "Otra conducta contraria a las reglas de SwapFairways." },
};

/** Los que un socio puede reportar desde una ronda (los demás los genera la app). */
export const TIPOS_REPORTABLES: TipoFalta[] = [
  "no_show",
  "reglamento_club",
  "embriaguez",
  "falta_respeto",
  "pelea",
  "cobro_por_fuera",
  "otra",
];

export const ESTADO_FALTA: Record<EstadoFalta, string> = {
  pendiente: "En revisión",
  confirmada: "Confirmada",
  descartada: "Descartada",
  apelada: "Apelación en revisión",
  anulada: "Anulada",
};

export const CONSECUENCIA: Record<Consecuencia, string> = {
  aviso: "Aviso",
  suspension: "Suspensión de 30 días",
  revision: "Cuenta en revisión",
  baja: "Baja de SwapFairways",
};

export const DIAS_SUSPENSION = 30;
export const DIAS_PARA_APELAR = 14;
export const MESES_VENCE_PRIMERA = 6;
export const MESES_VENCE_SIGUIENTES = 12;

export type Falta = {
  id: string;
  user_id: string;
  request_id: string | null;
  tipo: TipoFalta;
  origen: "reporte" | "automatica" | "resena" | "admin";
  reportado_por: string | null;
  descripcion: string | null;
  estado: EstadoFalta;
  grave: boolean;
  nivel: number | null;
  consecuencia: Consecuencia | null;
  nota_admin: string | null;
  confirmada_at: string | null;
  vence_at: string | null;
  apelacion: string | null;
  apelada_at: string | null;
  created_at: string;
};

/** ¿Todavía puede apelar? (confirmada hace menos de 14 días) */
export function puedeApelar(f: Pick<Falta, "estado" | "confirmada_at">) {
  if (f.estado !== "confirmada" || !f.confirmada_at) return false;
  return Date.now() - new Date(f.confirmada_at).getTime() < DIAS_PARA_APELAR * 24 * 60 * 60 * 1000;
}

/** Vigente = confirmada (o apelada) y sin vencer. */
export function vigente(f: Pick<Falta, "estado" | "vence_at">) {
  return (f.estado === "confirmada" || f.estado === "apelada") && !!f.vence_at && new Date(f.vence_at) > new Date();
}
