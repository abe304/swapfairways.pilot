import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GUIAS, guiaPorSlug } from "@/lib/guias";

export function generateStaticParams() {
  return GUIAS.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const guia = guiaPorSlug(slug);
  return guia ? { title: `${guia.titulo} · SwapFairways`, description: guia.resumen } : {};
}

export default async function GuiaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guia = guiaPorSlug(slug);
  if (!guia) notFound();
  const otras = GUIAS.filter((g) => g.slug !== guia.slug).slice(0, 3);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <Link href="/guias" className="text-sm text-swf-verde/60 hover:text-swf-verde">
        ← Guías
      </Link>
      <p className="mt-4 text-xs uppercase tracking-wide text-swf-dorado">{guia.categoria}</p>
      <h1 className="mt-1 text-3xl font-semibold text-swf-verde">{guia.titulo}</h1>
      <p className="mt-2 text-swf-verde/70">{guia.resumen}</p>

      <div className="mt-8 space-y-7">
        {guia.bloques.map((b) => (
          <section key={b.titulo}>
            <h2 className="mb-2 text-xl font-semibold text-swf-verde">{b.titulo}</h2>
            {b.parrafos?.map((p) => (
              <p key={p} className="mb-3 leading-relaxed text-swf-verde/85">
                {p}
              </p>
            ))}
            {b.lista ? (
              <ul className="list-disc space-y-1.5 pl-5 leading-relaxed text-swf-verde/85">
                {b.lista.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <div className="mt-12 border-t border-swf-verde/10 pt-6">
        <p className="mb-3 text-sm font-semibold text-swf-verde">Otras guías</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {otras.map((g) => (
            <Link
              key={g.slug}
              href={`/guias/${g.slug}`}
              className="rounded-lg border border-swf-verde/10 bg-white p-3 text-sm text-swf-verde hover:shadow-md"
            >
              {g.titulo}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
