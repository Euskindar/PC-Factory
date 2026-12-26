import { extractJinaProduct, extractProduct } from "./extract";
import { readerCandidates } from "./stores";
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

export type FetchFailure = "bad-url" | "blocked" | "network" | "not-a-product" | "region";

export type FetchOutcome =
  | { status: "ok"; draft: ProductDraft; transport: Transport }
  /** `draft` viene informado cuando se leyó la página pero no el precio. */
  | { status: "error"; reason: FetchFailure; message: string; draft?: ProductDraft };

const DIRECT_TIMEOUT_MS = 8000;
const PROXY_TIMEOUT_MS = 18000;
/** Variantes por tienda (Amazon móvil): no deben alargar tanto la espera. */
const FALLBACK_TIMEOUT_MS = 12000;

/** Lector público que renderiza la página y la devuelve como texto/JSON. */
const READER_PROXY = "https://r.jina.ai/";

/**
 * Tope del cuerpo leído en unidades de código UTF-16 (tiendas que
 * devuelven un bundle de 20 MB). No son bytes: con HTML multibyte el
 * tope real en memoria puede llegar a ~3× este valor, aceptable para un
 * límite cuya intención es no materializar bundles enormes. Se aplica
 * durante la lectura, no después: `readBodyCapped` corta y cancela la
 * conexión en cuanto se alcanza, sin materializar el payload entero.
 */
const MAX_BODY_CHARS = 6_000_000;

/**
 * Lee el cuerpo con streaming recortándolo a MAX_BODY_CHARS: un payload
 * enorme nunca se bufferiza entero en memoria y, al superar el límite,
 * se corta la lectura y se cancela el resto de la descarga
 * (`reader.cancel()`). El decoder va en modo `stream: true` para no
 * partir caracteres multibyte entre trozos; el `decode()` final vuelca
 * lo pendiente.
 */
async function readBodyCapped(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    if (text.length >= MAX_BODY_CHARS) {
      // Límite alcanzado: cancel() libera el lock y detiene la descarga.
      await reader.cancel();
      break;
    }
  }
  return (text + decoder.decode()).slice(0, MAX_BODY_CHARS);
}

function withTimeout(timeoutMs: number, external?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (external) {
    // El evento "abort" solo se dispara hacia el futuro: si la señal externa
    // ya está abortada, la petición moriría al timeout en vez de al instante.
    if (external.aborted) controller.abort();
    external.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      // El listener quedaría reteniendo su closure en la señal externa (que
      // vive más que la petición) si no se retira al terminar la lectura.
      external?.removeEventListener("abort", onAbort);
    },
  };
}

async function fetchHtml(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<{ ok: true; html: string } | { ok: false; reason: FetchFailure }> {
  if (typeof fetch !== "function") return { ok: false, reason: "network" };

  const { signal: fetchSignal, done } = withTimeout(timeoutMs, signal);
  try {
    const response = await fetch(url, {
      signal: fetchSignal,
      redirect: "follow",
      headers: { Accept: "text/html,application/xhtml+xml" },
    });
    if (!response.ok) return { ok: false, reason: "blocked" };
    const html = await readBodyCapped(response);
    if (!html || html.length < 400) return { ok: false, reason: "blocked" };
    return { ok: true, html };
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
  signal?: AbortSignal,
): Promise<{ ok: true; data: unknown } | { ok: false; reason: FetchFailure }> {
  if (typeof fetch !== "function") return { ok: false, reason: "network" };

  const { signal: fetchSignal, done } = withTimeout(timeoutMs, signal);
  try {
    const response = await fetch(READER_PROXY + url, {
      signal: fetchSignal,
      redirect: "follow",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return { ok: false, reason: "blocked" };
    const text = await readBodyCapped(response);
    if (!text) return { ok: false, reason: "blocked" };
    try {
      return { ok: true, data: JSON.parse(text) };
    } catch {
      return { ok: false, reason: "not-a-product" };
    }
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    done();
  }
}

/** Texto que el lector devolvió para la página (`data.content` en JSON). */
function readerContent(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const payload = (data as { data?: unknown }).data;
  const content = (payload as { content?: unknown } | undefined)?.content;
  return typeof content === "string" ? content : "";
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
 * Algunas tiendas (AliExpress) sirven la ficha solo desde su país: al lector,
 * que sale desde otro, le devuelven una página de recomendados. El título del
 * `og:title` sí es el del producto, pero el texto no lo menciona.
 */
function mentionsTitle(content: string, title: string): boolean {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const words = normalize(title)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4)
    .slice(0, 6);
  if (words.length === 0) return true;
  const haystack = normalize(content);
  const hits = words.filter((word) => haystack.includes(word)).length;
  return hits >= Math.min(2, words.length);
}

function hasPrice(draft: ProductDraft | null): draft is ProductDraft {
  return draft !== null && draft.candidates.length > 0 && draft.price !== null;
}

/**
 * Intenta leer el producto: primero directo (tiendas con CORS o APIs de
 * producto), luego con el lector público.
 */
export async function fetchProductDraft(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<FetchOutcome> {
  // La señal puede llegar ya abortada si el abort llega con la lectura en
  // curso y quien llama vuelve a consultarla; PartUrlInput ignora el
  // resultado tras cancelar, así que este mensaje no aparece en la UI, pero
  // la función debe responder sin lanzar ninguna petición.
  if (signal?.aborted) {
    return { status: "error", reason: "network", message: "Lectura cancelada." };
  }

  const url = normalizeUrl(rawUrl);
  if (!url) {
    return {
      status: "error",
      reason: "bad-url",
      message: "Eso no es un enlace http(s) válido.",
    };
  }

  const direct = await fetchHtml(url.href, DIRECT_TIMEOUT_MS, signal);
  if (direct.ok) {
    const draft = extractProduct(direct.html, url.href);
    if (draft && hasPrice(draft)) {
      return { status: "ok", draft, transport: "direct" };
    }
  }

  // Algunas tiendas necesitan una URL distinta (Amazon: móvil en vez de
  // escritorio). El borrador se construye siempre con la URL del usuario para
  // que la pieza y el PDF guarden el enlace que pegó.
  const candidates = readerCandidates(url);
  let partial: ProductDraft | null = null;
  let failure: FetchFailure = "blocked";

  for (const [index, candidate] of candidates.entries()) {
    // Si el usuario cancela entre candidatos, no seguir pidiendo el resto.
    if (signal?.aborted) break;
    const proxied = await fetchReaderJson(
      candidate.href,
      index === 0 ? PROXY_TIMEOUT_MS : FALLBACK_TIMEOUT_MS,
      signal,
    );
    if (!proxied.ok) {
      failure = proxied.reason;
      continue;
    }

    const draft = extractJinaProduct(proxied.data, url.href);
    if (!draft) {
      failure = "not-a-product";
      continue;
    }

    // Antes que el precio importa saber si el texto es de *esta* ficha: con
    // una página de recomendados, cualquier importe es de otro producto.
    if (!mentionsTitle(readerContent(proxied.data), draft.title)) {
      partial ??= draft;
      failure = "region";
      continue;
    }

    if (hasPrice(draft)) {
      return { status: "ok", draft, transport: "readerProxy" };
    }

    partial ??= draft;
    failure = "not-a-product";
  }

  // La cancelación no es un fallo de la tienda: si el usuario abortó entre
  // candidatos, caer en las ramas genéricas reportaría "bloqueada" o "el
  // precio no aparece en el texto" (con borrador parcial) de una lectura
  // que él mismo detuvo. Mismo mensaje que el chequeo previo de arriba.
  if (signal?.aborted) {
    return { status: "error", reason: "network", message: "Lectura cancelada." };
  }

  if (partial) {
    return failure === "region"
      ? {
          status: "error",
          reason: "region",
          message:
            "La tienda ha enseñado al lector otra página (suele cambiar según el país). Revisa el nombre y escribe el precio a mano.",
          draft: partial,
        }
      : {
          status: "error",
          reason: "not-a-product",
          message:
            "Se leyó la página, pero el precio no aparece en el texto. Revisa el nombre y completa el precio.",
          draft: partial,
        };
  }

  if (failure === "network") {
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
    message: "La tienda ha bloqueado la lectura automática. Rellena los datos a mano.",
  };
}
