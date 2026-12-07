import Link from "next/link";

// Página de documento (reglas, términos, políticas, guías): título, fecha de
// actualización, índice y secciones numeradas.
export type Seccion = { id: string; titulo: string; contenido: React.ReactNode };

export function Documento({
  titulo,
  resumen,
  actualizado,
  secciones,
  aviso,
}: {
  titulo: string;
  resumen?: React.ReactNode;
  actualizado: string;
  secciones: Seccion[];
  aviso?: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <p className="text-xs uppercase tracking-wide text-swf-verde/50">SwapFairways</p>
      <h1 className="mt-1 text-3xl font-semibold text-swf-verde">{titulo}</h1>
      <p className="mt-1 text-sm text-swf-verde/60">Última actualización: {actualizado}</p>
      {resumen ? <div className="mt-4 text-swf-verde/80">{resumen}</div> : null}
      {aviso ? (
        <div className="mt-4 rounded-md border border-swf-dorado/40 bg-swf-dorado/10 px-4 py-3 text-sm text-swf-verde">
          {aviso}
        </div>
      ) : null}

      <nav className="mt-6 rounded-lg border border-swf-verde/10 bg-white p-4">
        <p className="mb-2 text-sm font-semibold text-swf-verde">Contenido</p>
        <ol className="grid gap-1 text-sm sm:grid-cols-2">
          {secciones.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-swf-verde/80 hover:text-swf-dorado">
                {i + 1}. {s.titulo}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-8 space-y-8">
        {secciones.map((s, i) => (
          <section key={s.id} id={s.id} className="scroll-mt-24">
            <h2 className="mb-2 text-xl font-semibold text-swf-verde">
              {i + 1}. {s.titulo}
            </h2>
            <div className="documento space-y-3 text-[15px] leading-relaxed text-swf-verde/85">{s.contenido}</div>
          </section>
        ))}
      </div>

      <p className="mt-12 border-t border-swf-verde/10 pt-6 text-sm text-swf-verde/60">
        Ver también: <Link href="/reglas" className="underline">Reglas y amonestaciones</Link> ·{" "}
        <Link href="/terminos" className="underline">Términos y condiciones</Link> ·{" "}
        <Link href="/politica-creditos" className="underline">Política de créditos</Link> ·{" "}
        <Link href="/privacidad" className="underline">Aviso de privacidad</Link> ·{" "}
        <Link href="/guias" className="underline">Guías</Link>
      </p>
    </main>
  );
}

/** Lista con viñetas para el cuerpo de un documento. */
export function Lista({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}
