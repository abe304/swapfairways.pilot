import { NextResponse, type NextRequest } from "next/server";
import { MOCK_MODE } from "@/lib/mock/is-mock";
import { getSiteUrl } from "@/lib/site";
import { revisionGhin } from "@/lib/ghin/verificar";
import { enviarAlerta } from "@/lib/correos/alertas";

// Revisión semanal de GHIN (ver docs/verificacion-ghin.md). La llama Vercel
// Cron los lunes a las 6:00 am de CDMX (vercel.json) con
// "Authorization: Bearer <CRON_SECRET>". Mientras GHIN_DGT_ACTIVO no sea "1"
// solo registra una corrida "apagada" y no toca ningún sitio externo.
// En modo demo se puede abrir directo en el navegador (usa una fuente simulada).
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (!MOCK_MODE) {
    const secreto = process.env.CRON_SECRET;
    if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
  }

  const resumen = await revisionGhin("cron");
  console.log("[cron/ghin]", JSON.stringify(resumen));
  if (resumen.error) {
    await enviarAlerta([`Falló la revisión semanal de GHIN: ${resumen.error}`], await getSiteUrl());
    return NextResponse.json(resumen, { status: 500 });
  }
  return NextResponse.json(resumen);
}
