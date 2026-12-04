import { NextResponse, type NextRequest } from "next/server";
import { MOCK_MODE } from "@/lib/mock/is-mock";
import { getSiteUrl } from "@/lib/site";
import { revisionDiaria, revisarSalud } from "@/lib/correos/enviar";
import { anotarFalla, enviarAlerta, tomarFallas } from "@/lib/correos/alertas";
import { revisionEquipo } from "@/lib/equipo/correos";

// Revisión diaria de correos (T4, T7, T8, S0–S3 y los del equipo E1–E3). La llama Vercel Cron todos los
// días a las 8:00 am de CDMX (ver vercel.json) con el encabezado
// "Authorization: Bearer <CRON_SECRET>". Sin ese secreto no hace nada.
// En modo demo se puede abrir directo en el navegador para probar.
export async function GET(request: NextRequest) {
  if (!MOCK_MODE) {
    const secreto = process.env.CRON_SECRET;
    if (!secreto || request.headers.get("authorization") !== `Bearer ${secreto}`) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
  }

  const sitio = await getSiteUrl();
  // Descarta fallas viejas que hayan quedado de otras llamadas: el chequeo de
  // salud de abajo ya detecta las que importan (T1/T2 sin enviar).
  tomarFallas();

  try {
    const resultado = await revisionDiaria(sitio);
    // Correos internos del equipo (E1–E3). Si fallan no afectan a los de socios.
    let equipo: unknown;
    try {
      equipo = await revisionEquipo(sitio);
    } catch (err) {
      anotarFalla(`Falló la revisión del equipo (E1–E3): ${mensaje(err)}`);
      equipo = { error: "Falló la revisión del equipo" };
    }

    // Alerta: fallas de hoy + chequeo de salud. Una sola alerta por día.
    let salud: string[] = [];
    try {
      salud = await revisarSalud();
    } catch (err) {
      anotarFalla(`No se pudo hacer el chequeo de salud: ${mensaje(err)}`);
    }
    const problemas = [...tomarFallas(), ...salud];
    const alerta = problemas.length ? await enviarAlerta(problemas, sitio) : null;

    console.log("[cron/correos]", JSON.stringify({ ...resultado, equipo, problemas }));
    return NextResponse.json({ ...resultado, equipo, problemas, alertaEnviada: alerta });
  } catch (err) {
    console.error("[cron/correos] Falló la revisión diaria:", err);
    await enviarAlerta([`La revisión diaria se detuvo por un error: ${mensaje(err)}`, ...tomarFallas()], sitio);
    return NextResponse.json({ error: "Falló la revisión diaria" }, { status: 500 });
  }
}

function mensaje(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}
