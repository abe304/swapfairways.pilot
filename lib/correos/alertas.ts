// Alertas de correos: si algo falla, le avisa al fundador por correo en vez
// de quedarse callado. Entre el 19 y el 25 de noviembre de 2026 no salió
// ningún correo (la clave de Supabase en Vercel tenía un salto de línea) y
// nadie se enteró en seis días: esto existe para que no vuelva a pasar.
//
// * anotarFalla(): cualquier parte del envío anota aquí lo que falló.
// * La revisión diaria (/api/cron/correos) junta esas fallas más su propio
//   chequeo de salud (registros sin bienvenida, primeras ofertas sin aviso)
//   y, si hay algo, manda UNA alerta a NEXT_PUBLIC_CONTACT_EMAIL.
import { sendEmail, escapeHtml as e } from "@/lib/email";

const fallas: string[] =
  ((globalThis as Record<string, unknown>).__swfFallasCorreos as string[]) ??
  ((globalThis as Record<string, unknown>).__swfFallasCorreos = []);

export function anotarFalla(texto: string) {
  console.error(`[correos] ${texto}`);
  // Tope para no crecer sin límite si la revisión no corre.
  if (fallas.length < 200) fallas.push(texto);
}

// Devuelve las fallas anotadas (sin repetir) y vacía la lista.
export function tomarFallas(): string[] {
  return [...new Set(fallas.splice(0))];
}

export async function enviarAlerta(problemas: string[], sitio: string) {
  const to = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim();
  if (!to) {
    console.error("[ALERTA correos] No hay NEXT_PUBLIC_CONTACT_EMAIL para avisar:", problemas);
    return false;
  }
  const lista = problemas
    .slice(0, 30)
    .map((p) => `<li style="margin:0 0 8px;">${e(p)}</li>`)
    .join("");
  const mas = problemas.length > 30 ? `<p>…y ${problemas.length - 30} más (ver los logs de Vercel).</p>` : "";
  const res = await sendEmail({
    to,
    fromName: "Alertas SwapFairways",
    subject: `Alerta: ${problemas.length === 1 ? "1 problema" : `${problemas.length} problemas`} con los correos de SwapFairways`,
    html: `
<div style="font-family:Helvetica,Arial,sans-serif;font-size:15px;color:#0E2B20;max-width:560px;">
  <p style="font-size:13px;letter-spacing:2px;color:#C5A059;font-weight:bold;">SWAPFAIRWAYS · ALERTA</p>
  <p>La revisión diaria de correos encontró esto:</p>
  <ul style="padding-left:20px;line-height:1.5;">${lista}</ul>
  ${mas}
  <p style="color:#5b6b63;font-size:13px;">Los correos que fallaron se reintentan solos en la siguiente revisión, salvo la bienvenida (T1) y el aviso de créditos (T2), que solo salen en el momento: esos hay que mandarlos a mano.</p>
  <p style="color:#5b6b63;font-size:13px;">Detalle en Vercel → Logs, buscando <code>[correos]</code>. Sitio: ${e(sitio)}</p>
</div>`,
  });
  if (!res.ok) {
    // Si Resend es lo que falla, la alerta tampoco sale: queda en los logs.
    console.error("[ALERTA correos] No se pudo mandar la alerta:", res.error, problemas);
    return false;
  }
  return true;
}
