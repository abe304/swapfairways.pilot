import type { Metadata } from "next";
import Link from "next/link";
import { GUIAS } from "@/lib/guias";

export const metadata: Metadata = {
  title: "Guías · SwapFairways",
  description: "Guías para anfitriones e invitados de SwapFairways.",
};

export default function GuiasPage() {
  const categorias = [...new Set(GUIAS.map((g) => g.categoria))];
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
      <h1 className="text-3xl font-semibold text-swf-verde">Guías</h1>
      <p className="mt-2 text-swf-verde/70">
        Todo lo que necesitas para anfitrionar, ser un gran invitado y cuidar la comunidad. Las reglas completas están
        en <Link href="/reglas" className="underline">Reglas y amonestaciones</Link>.
      </p>
      {categorias.map((cat) => (
        <section key={cat} className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-swf-verde/60">{cat}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {GUIAS.filter((g) => g.categoria === cat).map((g) => (
              <Link
                key={g.slug}
                href={`/guias/${g.slug}`}
                className="rounded-lg border border-swf-verde/10 bg-white p-4 transition-shadow hover:shadow-md"
              >
                <p className="font-semibold text-swf-verde">{g.titulo}</p>
                <p className="mt-1 text-sm text-swf-verde/70">{g.resumen}</p>
                <p className="mt-2 text-xs text-swf-verde/50">{g.minutos} min de lectura</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
