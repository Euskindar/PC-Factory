import type { PriceCandidate } from "./types";

/** Símbolos de moneda que aparecen en las tiendas que nos interesan. */
const SYMBOLS: Record<string, string> = {
  "€": "EUR",
  $: "USD",
  "£": "GBP",
  "¥": "JPY",
  "₽": "RUB",
};

/** Códigos ISO que a veces van como texto. */
const CODES = ["EUR", "USD", "GBP", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "RUB"];

// Regex precompilados por código: construirlos dentro de detectCurrency los
// recreaba en cada llamada; al nivel de módulo se crean una sola vez.
const CODE_PATTERNS = CODES.map((code) => [code, new RegExp("\\b" + code + "\\b")] as const);

/** Moneda detectada en un texto libre ("1.699,95 €" → "EUR"). */
export function detectCurrency(input: string | undefined | null): string | undefined {
  if (!input) return undefined;
  for (const [symbol, code] of Object.entries(SYMBOLS)) {
    if (input.includes(symbol)) return code;
  }
  const upper = input.toUpperCase();
  return CODE_PATTERNS.find(([, re]) => re.test(upper))?.[0];
}

/**
 * Convierte el precio tal y como lo pinta la tienda en un número.
 *
 * Soporta los dos formatos habituales y el caso ambiguo:
 * - "1.699,95" → 1699.95   (es-ES: punto de miles, coma decimal)
 * - "$1,699.95" → 1699.95  (en-US: coma de miles, punto decimal)
 * - "1 299,95 €" → 1299.95 (espacio fino / NBSP como separador de miles)
 * - "1.299" → 1299         (un solo punto con 3 dígitos detrás = miles)
 * - "338.76," → 338.76     (restos de puntuación del scraping)
 */
export function parsePrice(input: string | number | undefined | null): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) && input >= 0 ? input : null;

  // Normaliza espacios (incluye NBSP y espacio fino) y se queda con lo numérico.
  const cleaned = input
    .replace(/[\u00a0\u202f\u2009]/g, "")
    .replace(/[^\d.,-]/g, "")
    .replace(/^-/, "")
    .replace(/[.,]+$/, "");

  if (!cleaned || !/\d/.test(cleaned)) return null;

  const lastDot = cleaned.lastIndexOf(".");
  const lastComma = cleaned.lastIndexOf(",");
  let normalized: string;

  if (lastDot >= 0 && lastComma >= 0) {
    // El separador que aparece más a la derecha es el decimal.
    const decimal = lastDot > lastComma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    normalized = cleaned.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma >= 0) {
    normalized = normalizeSingle(cleaned, ",");
  } else if (lastDot >= 0) {
    normalized = normalizeSingle(cleaned, ".");
  } else {
    normalized = cleaned;
  }

  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/** Decide si un único separador es decimal o de miles. */
function normalizeSingle(value: string, separator: string): string {
  const parts = value.split(separator);
  if (parts.length > 2) {
    // Varias apariciones: todas son de miles ("1.299.000").
    return parts.join("");
  }
  const [, decimals = ""] = parts;
  // 3 dígitos detrás de un punto → miles ("1.299"); 1-2 → decimal ("12.5", "338.76").
  const isThousands = separator === "." && decimals.length === 3;
  return isThousands ? parts.join("") : parts.join(".");
}

const CONFIDENCE_ORDER: Record<PriceCandidate["confidence"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/**
 * Deduplica por importe y deja primero los de mayor confianza.
 *
 * Dentro de la misma confianza se conserva el orden en que aparecieron en la
 * página: el precio del producto suele ir antes que los carruseles de
 * recomendados, y ordenar por importe elegía el accesorio más barato.
 *
 * Se deduplica solo por valor (no por moneda) porque el mismo precio
 * suele aparecer con y sin moneda según el extractor; en ese caso se
 * conserva el candidato con moneda y la confianza más alta.
 */
export function rankCandidates(candidates: PriceCandidate[]): PriceCandidate[] {
  const byValue = new Map<string, PriceCandidate>();

  for (const candidate of candidates) {
    const key = String(candidate.value);
    const existing = byValue.get(key);

    if (!existing) {
      byValue.set(key, { ...candidate });
      continue;
    }

    const better = CONFIDENCE_ORDER[candidate.confidence] < CONFIDENCE_ORDER[existing.confidence];
    const merged: PriceCandidate = {
      ...(better ? candidate : existing),
      currency: existing.currency ?? candidate.currency,
      raw: existing.raw || candidate.raw,
    };
    byValue.set(key, merged);
  }

  return [...byValue.values()].sort(
    (a, b) => CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence],
  );
}
