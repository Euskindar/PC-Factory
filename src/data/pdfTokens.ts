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
  accent: "#b4701a",
  accentSoft: "#fdf1e2",
  ink: "#221f1a",
  dim: "#6d675e",
  faint: "#9c968c",
  line: "#e3ddd2",
  headBg: "#f6f1e8",
  zebra: "#fbf8f2",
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
  const value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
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
