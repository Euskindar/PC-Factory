import { extractJinaProduct, extractProduct } from "./extract";
import type { ProductDraft } from "./types";

/**
 * Transporte para leer la página de una tienda.
 *
 * F0 (docs/custom-part-url.md §4.1) demostró que ninguna tienda manda
 * `Access-Control-Allow-Origin`: el fetch directo solo sirve para APIs que
 * ya exponen CORS, y el resto hay que leerlo con el proxy público.
 *
 * El proxy se usa en modo JSON (`Accept: application/json`). Pedir el HTML
 * con `x-respond-with` obliga a un preflight que el navegador no completa
 * (la petición se queda colgada), así que el extractor trabaja sobre el
 * markdown que Jina incluye en `data.content`.
 */

export type Transport = "direct" | "readerProxy";

export type FetchFailure = "bad-url" | "blocked" | "network" | "not-a-product";

export type FetchOutcome =
  | { status: "ok"; draft: ProductDraft; transport: Transport }
  /** `draft` viene informado cuando se leyó la página pero no el precio. */
  | { status: "error"; reason: FetchFailure; message: string; draft?: ProductDraft };

const DIRECT_TIMEOUT_MS = 8000;
const PROXY_TIMEOUT_MS = 25000;

/** Lector público que renderiza la página y la devuelve como texto/JSON. */
const READER_PROXY = "https://r.jina.ai/";

/** Descarta payloads absurdos (tiendas que devuelven un bundle de 20 MB). */
const MAX_BODY = 6_000_000;

function withTimeout(timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

async function fetchHtml(
  url: string,
  timeoutMs: number,
): Promise<{ ok: true; html: string } | { ok: false; reason: FetchFailure }> {
  if (typeof fetch !== "function") return { ok: false, reason: "network" };

  const { signal, done } = withTimeout(timeoutMs);
  try {
    const response = await fetch(url, {
      signal,
      redirect: "follow",
      headers: { Accept: "text/html,application/xhtml+xml" },
    });
    if (!response.ok) return { ok: false, reason: "blocked" };
    const html = await response.text();
    if (!html || html.length < 400) return { ok: false, reason: "blocked" };
    return { ok: true, html: html.slice(0, MAX_BODY) };
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    done();
  }
}

/**
 * Pide la página al lector en formato JSON.
 *
 * `Accept` es una cabecera segura para CORS, así que no hay preflight y el
 * navegador no bloquea la respuesta.
 */
async function fetchReaderJson(
  url: string,
  timeoutMs: number,
): Promise<{ ok: true; data: unknown } | { ok: false; reason: FetchFailure }> {
  if (typeof fetch !== "function") return { ok: false, reason: "network" };

  const { signal, done } = withTimeout(timeoutMs);
  try {
    const response = await fetch(READER_PROXY + url, {
      signal,
      redirect: "follow",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return { ok: false, reason: "blocked" };
    const text = await response.text();
    if (!text) return { ok: false, reason: "blocked" };
    try {
      return { ok: true, data: JSON.parse(text.slice(0, MAX_BODY)) };
    } catch {
      return { ok: false, reason: "not-a-product" };
    }
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    done();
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

function hasPrice(draft: ProductDraft | null): draft is ProductDraft {
  return draft !== null && draft.candidates.length > 0 && draft.price !== null;
}

/**
 * Intenta leer el producto: primero directo (tiendas con CORS o APIs de
 * producto), luego con el lector público.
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
    if (hasPrice(draft)) {
      return { status: "ok", draft, transport: "direct" };
    }
  }

  const proxied = await fetchReaderJson(url.href, PROXY_TIMEOUT_MS);
  if (proxied.ok) {
    const draft = extractJinaProduct(proxied.data, url.href);
    if (hasPrice(draft)) {
      return { status: "ok", draft, transport: "readerProxy" };
    }
    if (draft) {
      return {
        status: "error",
        reason: "not-a-product",
        message:
          "Se leyó la página, pero el precio no aparece en el texto. Revisa los datos y completa el precio.",
        draft,
      };
    }
  }

  if (!proxied.ok && proxied.reason === "network") {
    return {
      status: "error",
      reason: "network",
      message:
        "No se pudo conectar con la tienda ni con el lector. Comprueba tu conexión y rellena los datos a mano.",
    };
  }

  return {
    status: "error",
    reason: "blocked",
    message:
      "La tienda ha bloqueado la lectura automática. Rellena los datos a mano.",
  };
}
