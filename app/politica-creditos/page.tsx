import type { Metadata } from "next";
import Link from "next/link";
import { Documento, Lista } from "@/components/documento/Documento";

export const metadata: Metadata = {
  title: "Política de créditos · SwapFairways",
  description: "Cómo se ganan, se usan y se pierden los créditos de SwapFairways.",
};

export default function PoliticaCreditosPage() {
  return (
    <Documento
      titulo="Política de créditos"
      actualizado="6 de diciembre de 2026"
      resumen={
        <p>
          La idea es simple: <strong>abre tu club, juega en otros</strong>. Cada ronda que anfitrionas te da créditos y
          cada ronda que juegas en otro club los usa. Esta política forma parte de los{" "}
          <Link href="/terminos" className="underline">Términos y condiciones</Link>.
        </p>
      }
      secciones={[
        {
          id: "costo",
          titulo: "Cuánto cuesta usar SwapFairways",
          contenido: (
            <p>
              Durante el piloto no hay membresía ni comisiones. Lo único que pagas es lo que cobre el club donde juegas
              (green fee si aplica, caddie, carrito, propinas y consumos), directo en el club.
            </p>
          ),
        },
        {
          id: "valor",
          titulo: "Cuántos créditos vale una ronda",
          contenido: (
            <>
              <p>Depende del nivel del club y de cómo entra el invitado:</p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-swf-verde/20 text-left">
                      <th className="py-2 pr-3">Club</th>
                      <th className="py-2 pr-3">Paga el invitado</th>
                      <th className="py-2">Recibe el anfitrión</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">Premium con pase de invitado</td>
                      <td className="py-2 pr-3">3</td>
                      <td className="py-2">3</td>
                    </tr>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">Gold con pase de invitado</td>
                      <td className="py-2 pr-3">2</td>
                      <td className="py-2">2</td>
                    </tr>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">Silver con pase de invitado</td>
                      <td className="py-2 pr-3">1</td>
                      <td className="py-2">1</td>
                    </tr>
                    <tr className="border-b border-swf-verde/10">
                      <td className="py-2 pr-3">Premium con green fee</td>
                      <td className="py-2 pr-3">1 (y paga el green fee en el club)</td>
                      <td className="py-2">2</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3">Cualquier otro club con green fee o público</td>
                      <td className="py-2 pr-3">1 (y paga el green fee en el club)</td>
                      <td className="py-2">1</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                <strong>Fin de semana temprano:</strong> sábado y domingo de 7:00 a 11:00, en clubes Gold y Premium, la
                ronda vale ½ crédito más para los dos, porque es el horario más difícil de conseguir.
              </p>
              <p>El valor de cada ronda aparece antes de solicitarla.</p>
            </>
          ),
        },
        {
          id: "ganar",
          titulo: "Cómo se ganan",
          contenido: (
            <Lista
              items={[
                "Anfitrionando: recibes los créditos de la ronda cuando la marcas como jugada.",
                "Bienvenida: 3 créditos al publicar tu primera ronda.",
                "Referidos: cuando alguien que invitaste juega su primera ronda, ganas créditos.",
                "Cancelación tardía: si tu invitado cancela con menos de 24 horas, recibes los créditos de la ronda.",
              ]}
            />
          ),
        },
        {
          id: "usar",
          titulo: "Cómo se usan",
          contenido: (
            <Lista
              items={[
                "Para solicitar una ronda necesitas tener los créditos que vale y haber publicado al menos una ronda en tu club.",
                "Los créditos no se descuentan al solicitar ni al confirmar: se cobran cuando el anfitrión marca la ronda como jugada.",
                "Si cancelas con más de 24 horas, o el anfitrión cancela, no se cobra nada.",
              ]}
            />
          ),
        },
        {
          id: "reglas",
          titulo: "Reglas de los créditos",
          contenido: (
            <Lista
              items={[
                "No se compran ni se venden, no tienen valor en dinero y no se pueden cambiar por efectivo.",
                "No se transfieren a otros socios.",
                "No vencen mientras tu cuenta esté activa.",
                "Si cierras tu cuenta o te damos de baja, los créditos se pierden.",
                "SwapFairways puede corregir créditos dados por error y retirar los obtenidos con fraude o abuso (rondas falsas, cuentas duplicadas, referidos inventados).",
                "Los valores por club y horario pueden ajustarse; los cambios aplican a rondas solicitadas después del cambio.",
              ]}
            />
          ),
        },
        {
          id: "dudas",
          titulo: "Dudas o aclaraciones",
          contenido: (
            <p>
              Tu saldo y todos tus movimientos están en <Link href="/creditos" className="underline">Créditos</Link>.
              Si ves un movimiento que no reconoces, escríbenos y lo revisamos.
            </p>
          ),
        },
      ]}
    />
  );
}
