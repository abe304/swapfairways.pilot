"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, escapeHtml } from "@/lib/email";
import { sinCorreos } from "@/lib/correos/excluidos";
import { getSiteUrl } from "@/lib/site";
import { CONSECUENCIA, DIAS_PARA_APELAR, TIPOS_FALTA, type Falta } from "@/lib/faltas";

type Resultado = { error?: string; success?: boolean };

function refrescar() {
  revalidatePath("/admin/faltas");
  revalidatePath("/admin");
}

/** Confirmar o descartar una falta pendiente. Al confirmar se avisa al socio. */
export async function resolverFalta(
  faltaId: string,
  confirmar: boolean,
  grave: boolean,
  nota: string,
): Promise<Resultado> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_resolver_falta", {
    p_falta_id: faltaId,
    p_confirmar: confirmar,
    p_grave: grave,
    p_nota: nota.trim() || null,
  });
  refrescar();
  if (error) return { error: error.message };
  if (confirmar && data) {
    try {
      await avisarFalta(data as Falta);
    } catch (err) {
      console.error("[faltas] No se pudo avisar al socio:", err);
    }
  }
  return { success: true };
}

export async function resolverApelacion(faltaId: string, aceptar: boolean, nota: string): Promise<Resultado> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolver_apelacion", {
    p_falta_id: faltaId,
    p_aceptar: aceptar,
    p_nota: nota.trim() || null,
  });
  refrescar();
  if (error) return { error: error.message };
  return { success: true };
}

// Correo al socio cuando se confirma una falta: qué pasó, la consecuencia y
// cómo apelar.
async function avisarFalta(f: Falta) {
  if (sinCorreos(f.user_id)) return;
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  const [{ data: usuario }, { data: perfil }] = await Promise.all([
    admin.auth.admin.getUserById(f.user_id),
    admin.from("profiles").select("nombre, suspendido_hasta").eq("id", f.user_id).single(),
  ]);
  const to = usuario?.user?.email;
  if (!to) return;
  const sitio = await getSiteUrl();
  const e = escapeHtml;
  const consecuencia = f.consecuencia ? CONSECUENCIA[f.consecuencia] : "Aviso";
  const detalle =
    f.consecuencia === "suspension" && perfil?.suspendido_hasta
      ? `No podrás solicitar ni publicar rondas hasta el ${new Date(perfil.suspendido_hasta).toLocaleDateString("es-MX", { day: "numeric", month: "long" })}.`
      : f.consecuencia === "revision"
        ? "Tu cuenta queda en revisión. El equipo de SwapFairways te contactará."
        : f.consecuencia === "baja"
          ? "Tu cuenta fue dada de baja de SwapFairways."
          : "Es un aviso: no tiene otra consecuencia, pero cuenta para las siguientes.";
  await sendEmail({
    to,
    subject: `SwapFairways: ${consecuencia.toLowerCase()} por una falta`,
    html: `
      <div style="font-family: sans-serif; color: #0E2B20; max-width: 560px; line-height: 1.5;">
        <h2>Se registró una falta en tu cuenta</h2>
        <p>Hola ${e((perfil?.nombre as string) ?? "")},</p>
        <p>Revisamos un caso de una de tus rondas y se confirmó una falta: <strong>${e(TIPOS_FALTA[f.tipo]?.label ?? f.tipo)}</strong>.</p>
        <p><strong>${e(consecuencia)}.</strong> ${e(detalle)}</p>
        ${f.nota_admin ? `<p style="background:#FAF8F5;border-left:3px solid #C5A059;padding:8px 12px;">${e(f.nota_admin)}</p>` : ""}
        <p>Si crees que es un error, puedes apelar desde tu perfil en los próximos ${DIAS_PARA_APELAR} días.</p>
        <p><a href="${e(sitio)}/perfil" style="display:inline-block;background:#C5A059;color:#0E2B20;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold;">Ver mi perfil</a></p>
        <p style="font-size:13px;color:#555;">Las reglas completas están en <a href="${e(sitio)}/reglas">${e(sitio)}/reglas</a>.</p>
      </div>`,
  });
}
