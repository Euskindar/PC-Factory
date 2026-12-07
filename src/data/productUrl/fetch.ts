import { extractProduct } from "./extract";
import type { ProductDraft } from "./types";

/**
 * Transporte para leer la página de una tienda.
 *
 * F0 (docs/custom-part-url.md §4.1) demostró que ninguna tienda manda
 * `Access-Control-Allow-Origin` y que ningún transporte gana en todas:
 * MediaMarkt solo responde a un fetch directo, Coolmod y Amazon solo a
 * través de Jina, y PCComponentes bloquea a los dos. Por eso esto es una
 * cascada y el resultado incluye por qué falló, para poder ofrecer el
 * formulario manual con un mensaje útil.
 */

export type Transport = "direct" | "readerProxy";

export type FetchFailure =
  | "bad-url"
  | "blocked"
  | "network"
  | "not-a-product";

export type FetchOutcome =
  | { status: "ok"; draft: ProductDraft; transport: Transport }
  | { status: "error"; reason: FetchFailure; message: string };

const DIRECT_TIMEOUT_MS = 8000;
const PROXY_TIMEOUT_MS = 25000;

/** Lector público que renderiza la página y la devuelve como HTML. */
const READER_PROXY = "https://r.jina.ai/";

/** Descarta payloads absurdos (tiendas que devuelven un bundle de 20 MB). */
const MAX_BODY = 6_000_000;

async function fetchHtml(
  url: string,
  timeoutMs: number,
  headers: Record<string, string> = {},
): Promise<{ ok: true; html: string } | { ok: false; reason: FetchFailure }> {
  if (typeof fetch !== "function") return { ok: false, reason: "network" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { Accept: "text/html,application/xhtml+xml", ...headers },
    });
    if (!response.ok) return { ok: false, reason: "blocked" };
    const html = await response.text();
    if (!html || html.length < 400) return { ok: false, reason: "blocked" };
    return { ok: true, html: html.slice(0, MAX_BODY) };
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}

function normalizeUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * Intenta leer el producto: primero directo (funciona en tiendas que sí
 * mandan CORS o en APIs de producto), luego con el lector público.
 */
export async function fetchProductDraft(rawUrl: string): Promise<FetchOutcome> {
  const url = normalizeUrl(rawUrl);
  if (!url) {
    return {
      status: "error",
      reason: "bad-url",
      message: "Eso no es un enlace http(s) válido.",
    };
  }

  const direct = await fetchHtml(url.href, DIRECT_TIMEOUT_MS);
  if (direct.ok) {
    const draft = extractProduct(direct.html, url.href);
    if (draft && draft.candidates.length > 0) {
      return { status: "ok", draft, transport: "direct" };
    }
  }

  const proxied = await fetchHtml(
    READER_PROXY + url.href,
    PROXY_TIMEOUT_MS,
    // Jina devuelve markdown por defecto; pedimos el HTML para poder
    // leer JSON-LD y microdata.
    { "x-respond-with": "html" },
  );
  if (proxied.ok) {
    const draft = extractProduct(proxied.html, url.href);
    if (draft && draft.candidates.length > 0) {
      return { status: "ok", draft, transport: "readerProxy" };
    }
    if (draft) {
      return {
        status: "error",
        reason: "not-a-product",
        message:
          "La página se leyó, pero no se encontró un precio. Puedes rellenarlo a mano.",
      };
    }
  }

  return {
    status: "error",
    reason: "blocked",
    message:
      "La tienda ha bloqueado la lectura automática (protección anti-bot). Rellena los datos a mano.",
  };
}
