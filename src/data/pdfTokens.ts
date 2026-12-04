/**
 * Tokens visuales compartidos con el tema de la app (src/index.css).
 *
 * En navegador se leen las variables CSS reales de :root, de modo que un
 * cambio de paleta en la app se refleja también en el presupuesto en PDF.
 * Los fallbacks cubren los tests (jsdom no carga index.css) y el SSR.
 *
 * Los fondos claros (headBg/zebra) y la tinta de impresion (ink) no tienen
 * equivalentes en el tema oscuro de la web: se mantienen aqui porque un PDF
 * se imprime sobre papel blanco.
 */

const FALLBACK = {
  accent: "#8b5cf6",
  accentSoft: "#efeafe",
  ink: "#1c1c26",
  dim: "#6b6b80",
  faint: "#9a9ab0",
  line: "#e2e2ec",
  headBg: "#f5f5fa",
  zebra: "#fafafd",
};

export interface PdfTokens {
  accent: string;
  accentSoft: string;
  ink: string;
  dim: string;
  faint: string;
  line: string;
  headBg: string;
  zebra: string;
}

function cssVar(name: string, fallback: string): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return fallback;
  }
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

export function getPdfTokens(): PdfTokens {
  const accent = cssVar("--accent", FALLBACK.accent);
  return {
    // --accent-soft de la web es mas claro que el fondo del banner PDF;
    // para el acento del documento usamos directamente --accent.
    accent,
    accentSoft: FALLBACK.accentSoft,
    ink: FALLBACK.ink,
    dim: FALLBACK.dim,
    faint: FALLBACK.faint,
    line: FALLBACK.line,
    headBg: FALLBACK.headBg,
    zebra: FALLBACK.zebra,
  };
}
