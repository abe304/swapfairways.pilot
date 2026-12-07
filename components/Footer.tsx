import Link from "next/link";
import { CONTACT_EMAIL, INSTAGRAM_URL } from "@/lib/site";

// Pie de página de todo el sitio: enlaces a guías, reglas y documentos legales.
export function Footer() {
  return (
    <footer className="border-t border-swf-verde/10 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-swf-verde/60">
        <span>© {new Date().getFullYear()} SwapFairways · México</span>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/clubes" className="hover:text-swf-verde">
            Clubes
          </Link>
          <Link href="/guias" className="hover:text-swf-verde">
            Guías
          </Link>
          <Link href="/reglas" className="hover:text-swf-verde">
            Reglas
          </Link>
          <Link href="/terminos" className="hover:text-swf-verde">
            Términos
          </Link>
          <Link href="/politica-creditos" className="hover:text-swf-verde">
            Política de créditos
          </Link>
          <Link href="/privacidad" className="hover:text-swf-verde">
            Privacidad
          </Link>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 hover:text-swf-verde"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="0.75" fill="currentColor" stroke="none" />
            </svg>
            Instagram
          </a>
          {CONTACT_EMAIL ? (
            <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-swf-verde">
              {CONTACT_EMAIL}
            </a>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
