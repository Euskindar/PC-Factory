import { roundCents } from "../money";
import { detectBrand } from "./brand";
import { inferCategory } from "./category";
import { detectCurrency, parsePrice, rankCandidates } from "./price";
import type { PriceCandidate, ProductDraft } from "./types";

/**
 * Extrae un borrador de producto del HTML de una tienda.
 *
 * Es una función pura (sin red, sin estado) para poder testearla con
 * fixtures. La cascada es la misma que describen metascraper y PriceGhost:
 *
 *   1. JSON-LD schema.org/Product   (lo más fiable: lo publican para Google)
 *   2. Amazon (no usa JSON-LD; expone priceAmount en un JSON embebido)
 *   3. Open Graph (og:title, product:price:amount)
 *   4. Microdata (itemprop="price")
 *   5. Heurística (cualquier "price": N del HTML)
 *
 * Devuelve `null` si la página no parece un producto (muro anti-bot,
 * página de error, HTML vacío). Nunca inventa un precio.
 */

const MAX_HTML = 3_000_000;
const PRODUCT_TYPES = new Set(["product", "productgroup", "individualproduct"]);

/** Títulos de páginas de error/mantenimiento: no son una ficha de producto. */
const STORE_ERROR_TITLE =
  /maintaining|mantenimiento|service unavailable|page not found|not found|error\s*\d{3}|access denied|forbidden|internal server|lo sentimos|sorry/i;

/** Páginas de challenge de Cloudflare / captcha: no son un producto. */
const CHALLENGE =
  /just a moment|attention required|checking your browser|access denied|robot check|captcha|too many requests/i;

export function extractProduct(html: string, rawUrl: string): ProductDraft | null {
  const url = toHttpUrl(rawUrl);
  if (!url || !html) return null;

  const source = html.length > MAX_HTML ? html.slice(0, MAX_HTML) : html;
  const doc = parseHtml(source);
  if (!doc) return null;

  const nodes = collectJsonLd(doc).flatMap((block) => findProductNodes(block));
  const candidates: PriceCandidate[] = [];

  let title = "";
  let brand: string | undefined;
  let imageUrl: string | undefined;
  const categoryHints: string[] = [];

  for (const node of nodes) {
    if (!title) title = asText(node.name) ?? "";
    if (!brand) brand = readBrand(node.brand);
    if (!imageUrl) imageUrl = readImage(node.image);
    const hint = [asText(node.category), asText(node.productType), asText(node.description)]
      .filter(Boolean)
      .join(" ");
    if (hint) categoryHints.push(hint);
    candidates.push(...priceCandidatesFromProduct(node));
  }

  const og = readOpenGraph(doc);
  if (!title) title = og.title ?? "";
  // og:image puede ser un píxel de seguimiento de Amazon (cuadrado blanco
  // 1×1): se filtra con el mismo predicado que la ruta Jina. Las URLs
  // protocol-relative (`//host/...`) se resuelven a absolutas contra la
  // base, así que también se filtran (si no, colarseían en el píxel de
  // seguimiento que este bloque rechaza); las rutas puramente relativas se
  // conservan sin filtrar — normalizeImageUrl las resuelve más abajo.
  if (!imageUrl && og.image) {
    if (/^\/\//.test(og.image)) {
      const resolved = normalizeImageUrl(og.image, url);
      if (resolved && isProductImage(resolved)) imageUrl = og.image;
    } else if (!isAbsoluteUrl(og.image) || isProductImage(og.image)) {
      imageUrl = og.image;
    }
  }
  candidates.push(...og.candidates);

  if (!title) title = cleanText(doc.querySelector("h1")?.textContent ?? "");
  if (!title) title = cleanText(doc.title);

  if (!brand) brand = detectBrand(title);

  candidates.push(...microdataCandidates(doc));
  if (isAmazon(url.hostname)) candidates.push(...amazonCandidates(source));

  // La heurística es el último recurso, NO un complemento: si algún
  // extractor fiable ya encontró precio, mirar "price": N en cualquier
  // JSON del HTML solo añadiría el precio tachado a la lista.
  const ranked = rankCandidates(candidates.length > 0 ? candidates : heuristicCandidates(source));
  const best = ranked[0];

  if (!title && !best) return null;
  // Muro anti-bot o página de mantenimiento servida como "normal": se
  // rechaza aunque la heurística haya cogido un número con pinta de
  // precio (la ruta Jina ya hace lo mismo). STORE_ERROR_TITLE solo se
  // aplica cuando no hay ningún nodo JSON-LD Product fiable: sus
  // alternativas genéricas ("not found", "sorry") pueden aparecer en
  // títulos reales de producto, y una página que publica
  // schema.org/Product no es una página de error.
  if (CHALLENGE.test(title)) return null;
  if (nodes.length === 0 && STORE_ERROR_TITLE.test(title)) return null;

  return {
    url: url.href,
    store: storeLabel(url.hostname),
    title: stripStoreSuffix(title || storeLabel(url.hostname), url.hostname),
    price: best ? best.value : null,
    currency: best?.currency ?? detectCurrency(best?.raw),
    priceText: best?.raw,
    imageUrl: normalizeImageUrl(imageUrl, url),
    brand,
    category: inferCategory([title, ...categoryHints].join(" ")),
    candidates: ranked,
  };
}

/** Payload relevante del lector Jina (JSON). */
export interface JinaProductData {
  title?: string;
  description?: string;
  url?: string;
  finalUrl?: string;
  content?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Extrae un borrador del JSON que devuelve Jina Reader.
 *
 * Jina no manda HTML (ni JSON-LD) por CORS sin preflight; su respuesta
 * JSON trae title, description, metadata (og:image) y content en markdown.
 * El precio se busca en el markdown: importes con moneda, descartando
 * cuotas, envíos y precios tachados.
 */
export function extractJinaProduct(data: unknown, rawUrl: string): ProductDraft | null {
  const url = toHttpUrl(rawUrl);
  if (!url) return null;
  const payload =
    isRecord(data) && isRecord(data.data)
      ? (data.data as JinaProductData)
      : (data as JinaProductData);
  if (!isRecord(payload)) return null;

  const metadata = isRecord(payload.metadata) ? payload.metadata : {};
  const content = typeof payload.content === "string" ? payload.content : "";
  const rawTitle =
    asText(payload.title) ??
    asText(metadata["og:title"]) ??
    asText(metadata.title) ??
    asText(metadata["DC.Title"]) ??
    "";
  const description =
    asText(payload.description) ??
    asText(metadata.description) ??
    asText(metadata["og:description"]) ??
    "";

  const imageRaw =
    [asText(metadata["og:image"]), asText(metadata["twitter:image"]), ...markdownImages(content)]
      .filter((src): src is string => Boolean(src) && isProductImage(src!))
      .sort((a, b) => amazonImageSize(b) - amazonImageSize(a))[0] ?? undefined;

  // Muro anti-bot o página de mantenimiento servida como "normal".
  if (CHALLENGE.test(rawTitle + " " + content.slice(0, 2000))) return null;
  if (STORE_ERROR_TITLE.test(rawTitle)) return null;

  const candidates = jinaPriceCandidates(content, metadata);
  // Amazon sirve a EE. UU. desde el lector: en Amazon.es eso implica precio
  // sin IVA (95,86 × 1,21 = 115,99), que no es lo que paga un comprador
  // español. Se añade el importe con IVA como precio principal y se conserva
  // el original como alternativa.
  const vatPrice = spanishVatPrice(content, url, candidates);
  // `jinaPriceCandidates` añade al final las señales más fiables (buy box y,
  // después, el botón de compra): la última de ellas es el precio elegido.
  // Fuente única de verdad: `best` siempre es `ranked[0]`. Cuando se elige un
  // candidato que no sería el primero tras ordenar (el con IVA o la última
  // señal "high"), se coloca delante del pool para que `price`, `priceText` y
  // `candidates[0]` no puedan discrepar.
  const chosen =
    vatPrice ?? [...candidates].reverse().find((c) => c.confidence === "high");
  const ranked = rankCandidates(chosen ? [chosen, ...candidates] : candidates);
  const best = ranked[0];

  if (!rawTitle && ranked.length === 0) return null;

  return {
    url: url.href,
    store: storeLabel(url.hostname),
    title: stripStoreSuffix(rawTitle || storeLabel(url.hostname), url.hostname),
    price: best ? best.value : null,
    currency: best?.currency ?? detectCurrency(best?.raw),
    priceText: best?.raw,
    imageUrl: normalizeImageUrl(imageRaw, url),
    brand: detectBrand(rawTitle),
    category: inferCategory([rawTitle, description].join(" ")),
    candidates: ranked,
  };
}

/** URL absoluta http(s); `//host/...` (protocol-relative) NO lo es. */
function isAbsoluteUrl(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

const MARKDOWN_IMAGE = /!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

function markdownImages(markdown: string): string[] {
  const out: string[] = [];
  for (const match of markdown.matchAll(MARKDOWN_IMAGE)) {
    const src = match[1];
    if (isAbsoluteUrl(src)) out.push(src);
  }
  return out;
}

/**
 * Amazon mete píxeles de seguimiento (`fls-eu.amazon.es/1/batch/1/OP/…uedata`)
 * como `og:image`. Cargarlos deja un cuadrado blanco de 1×1, así que no
 * cuentan como foto del producto.
 */
function isProductImage(src: string): boolean {
  if (!isAbsoluteUrl(src)) return false;
  return !/(uedata|\/batch\/1\/OP\/|fls-eu\.amazon|transparent|spacer|pixel|\/1x1[./]|analytics|doubleclick|\/images\/G\/|\/sash\/|\.svg(\?|$))/i.test(
    src,
  );
}

/**
 * Tamaño que Amazon declara en el nombre de la imagen (`_AC_SX679_`,
 * `_AC_SL1500_`, `_AC_US40_`). La principal es la más grande; las de los
 * carruseles van a 40 px y las franjas promocionales no llevan marca.
 * Devolver 0 deja las imágenes normales por delante de las pequeñas.
 */
function amazonImageSize(src: string): number {
  const match = /_AC_[A-Z]{2}(\d{2,4})/.exec(src);
  return match ? Number(match[1]) : 0;
}

// El cuantificador `*` sin acotar generaba backtracking superlineal
// (2 000 chars → 13,6 ms; 20 000 → ~960 ms) en contenido Jina acotado a
// 6 MB (fetch.ts). Se limita a 18 caracteres internos, suficiente para un
// importe razonable ≤ 20 símbolos.
const PRICE_AMOUNT = "\\d[\\d.,\\u00a0\\u202f\\u2009 ]{0,18}\\d|\\d";
const CURRENCY = "(€|EUR|USD|GBP|£|\\$)";
const PRICE_PATTERNS: Array<{ re: RegExp; amount: number; currency: number }> = [
  { re: new RegExp("(" + PRICE_AMOUNT + ")\\s*" + CURRENCY, "gi"), amount: 1, currency: 2 },
  { re: new RegExp(CURRENCY + "\\s*(" + PRICE_AMOUNT + ")", "gi"), amount: 2, currency: 1 },
];

interface ScannedPrice {
  raw: string;
  index: number;
  currency?: string;
  value: number;
}

/**
 * Un importe pegado a otro ("95.86 95.86", dos precios sin separador) se
 * corta en el primer hueco que ya sigue a decimales. Los miles con espacio
 * ("1.699 95" o "1 299,95") no se rompen: ahí el tramo izquierdo no termina
 * en dos decimales.
 */
function trimGluedAmount(amount: string): string {
  const parts = amount.split(/[ \u00a0\u202f\u2009]+/);
  if (parts.length < 2) return amount;
  let kept = parts[0];
  for (let i = 1; i < parts.length; i++) {
    if (/[.,]\d{1,2}$/.test(kept)) break;
    kept += " " + parts[i];
  }
  return kept;
}

function scanMarkdownPrices(text: string): ScannedPrice[] {
  const out: ScannedPrice[] = [];
  for (const pattern of PRICE_PATTERNS) {
    pattern.re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.re.exec(text))) {
      const amount = trimGluedAmount(match[pattern.amount] ?? "");
      const currencyText = match[pattern.currency];
      const value = parseLoosePrice(amount);
      // Un 0 € casi siempre es un artefacto (financiación, "coste 0€").
      if (value === null || value <= 0) continue;
      out.push({
        raw: match[0].trim(),
        index: match.index,
        currency: detectCurrency(currencyText ?? match[0]),
        value,
      });
    }
  }
  // Deduplicación O(n): un Set con clave index:value conserva el orden de inserción.
  const seen = new Set<string>();
  const unique: ScannedPrice[] = [];
  for (const price of out) {
    const key = `${price.index}:${price.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(price);
  }
  return unique;
}

function parseLoosePrice(raw: string): number | null {
  const cleaned = raw.replace(/[\u00a0\u202f\u2009]/g, " ").trim();
  if (!cleaned) return null;
  if (/[.,]\d{1,2}$/.test(cleaned)) {
    return parsePrice(cleaned.replace(/ /g, ""));
  }
  // El espacio como separador decimal ("1.699 95" -> 1699.95) solo se repara
  // cuando la izquierda tiene estructura de miles (>= 3 digitos). Un entero
  // pelon ("12 34") no es notacion de miles valida (grupos de 3): se delega
  // en parsePrice para no corromperlo en 12.34.
  const spaced = /^(.*?)[ ](\d{1,2})$/.exec(cleaned);
  if (spaced && spaced[1].replace(/\D/g, "").length >= 3) {
    return parsePrice(spaced[1].replace(/ /g, "") + "," + spaced[2]);
  }
  return parsePrice(cleaned.replace(/ /g, ""));
}

const PRICE_NOISE =
  /(\bmes\b|meses|cuota|financ|cr[eé]dito|\btae\b|\btin\b|monthly|installment|gastos de env[ií]o|shipping|delivery|entrega|ahorro|descuento|dto\.?|impuesto|por ciento|sorteo|plan renove|seguro|garant[ií]a extendida|coste total|importe|\d\s*%|%\s*$|offers?\s+from|otros vendedores|tambi[eé]n comprado)/i;

/**
 * Señales de que un importe está en la ficha de compra y no en un banner:
 * las tiendas añaden estas frases justo detrás del precio final.
 */
const BUYBOX =
  /(iva incluido|iva incl\.?|impuestos incluidos|incl\.? iva|env[ií]o gratis|env[ií]o incluido|free shipping|inkl\. mwst)/i;

/** Moneda declarada en los metadatos (`product:price:currency`, `currency`…). */
function readMetadataCurrency(metadata: Record<string, unknown>): string | undefined {
  for (const [key, value] of Object.entries(metadata)) {
    if (!/currency/i.test(key)) continue;
    const code = detectCurrency(typeof value === "number" ? String(value) : asText(value));
    if (code) return code;
  }
  return undefined;
}

/** Importes seguidos de "IVA incl." / "envío gratis", agrupados por bloque. */
function firstBuyBoxPrice(content: string, plausible: ScannedPrice[]): ScannedPrice | null {
  const hits = plausible.filter((price) => {
    const after = content.slice(
      price.index + price.raw.length,
      price.index + price.raw.length + 90,
    );
    return BUYBOX.test(after);
  });
  if (hits.length === 0) return null;

  const clusters: ScannedPrice[][] = [];
  for (const hit of hits) {
    const current = clusters[clusters.length - 1];
    const previous = current?.[current.length - 1];
    if (current && previous && hit.index - previous.index <= 150) current.push(hit);
    else clusters.push([hit]);
  }

  const first = clusters[0];
  return first[first.length - 1];
}

/** Tasa del IVA español: se aplica sobre el precio sin IVA (1,21×). */
export const SPAIN_VAT_RATE = 1.21;

/**
 * Amazon.es sirve al lector los precios **sin IVA** cuando el envío es a
 * EE. UU. (el lector sale desde allí): 95,86 € × 1,21 = 115,99 €, que es lo
 * que paga un comprador español. Como la app asume siempre envío a España,
 * se añade el 21 % cuando la página declara EE. UU. como destino.
 *
 * El disparador es estrecho a propósito: solo "Deliver to <EE. UU.>", porque
 * un banner "Deliver to Italy/France…", una dirección guardada o una tarjeta
 * de recomendados no deben inflar un precio ya correcto. Solo se infla el
 * candidato que de verdad se elige (el mismo que `best` arriba).
 */
function spanishVatPrice(
  content: string,
  url: URL,
  candidates: PriceCandidate[],
): PriceCandidate | undefined {
  if (!/(^|\.)amazon\.es$/i.test(url.hostname)) return undefined;
  const deliveredToUs =
    /\bdeliver to (united states|u\.s\.a\.?|usa|estados unidos|ee\.?\s?uu\.?)\b/i;
  if (!deliveredToUs.test(content)) return undefined;
  if (/\biva\s+incl/i.test(content)) return undefined;

  const base =
    [...candidates].reverse().find((candidate) => candidate.confidence === "high") ??
    rankCandidates(candidates)[0];
  if (!base || (base.currency && base.currency !== "EUR")) return undefined;

  const value = roundCents(base.value * SPAIN_VAT_RATE);
  if (!Number.isFinite(value) || value <= base.value) return undefined;

  return {
    value,
    currency: "EUR",
    raw: value.toFixed(2).replace(".", ",") + " €",
    source: "jina",
    confidence: "high",
  };
}

function jinaPriceCandidates(content: string, metadata: Record<string, unknown>): PriceCandidate[] {
  const out: PriceCandidate[] = [];
  const metaCurrency = readMetadataCurrency(metadata);

  for (const [key, value] of Object.entries(metadata)) {
    if (!/price|amount/i.test(key)) continue;
    if (/currency/i.test(key)) continue;
    const raw = typeof value === "number" ? String(value) : asText(value);
    if (!raw) continue;
    const parsed = parseLoosePrice(raw);
    if (parsed === null || parsed <= 0) continue;
    out.push({
      value: parsed,
      currency: detectCurrency(raw) ?? metaCurrency,
      raw,
      source: "jina",
      confidence: "medium",
    });
  }

  // Importes que no son el precio del producto: cuotas, financiación, envíos,
  // sorteos, ejemplos de crédito… La ventana es amplia porque esa letra pequeña
  // vive en párrafos largos ("EJEMPLO PARA UNA COMPRA FINANCIADA… 654€").
  const plausible: ScannedPrice[] = [];
  for (const price of scanMarkdownPrices(content)) {
    // La letra pequeña va en su propia línea; mirar más allá confundiría el
    // "Dto. 15%" de la ficha con una cuota.
    const lineStart = content.lastIndexOf("\n", price.index) + 1;
    const lineEnd = content.indexOf("\n", price.index + price.raw.length);
    const line = content.slice(lineStart, lineEnd === -1 ? content.length : lineEnd);
    if (PRICE_NOISE.test(line)) continue;
    plausible.push(price);
    out.push({
      value: price.value,
      currency: price.currency,
      raw: price.raw,
      source: "jina",
      confidence: "low",
    });
  }

  // scanMarkdownPrices devuelve los importes agrupados por patrón, no por
  // posición en la página: se ordenan por index para que "el último importe"
  // (lookup del CTA y clústeres del buy-box) esté bien definido.
  plausible.sort((a, b) => a.index - b.index);

  // Importe pegado a la ficha de compra (IVA, envío incluido…). Las tiendas
  // repiten ese patrón en cada tarjeta de recomendados, así que vale el primer
  // bloque de precios de la página y, dentro de él, el último importe: es el
  // precio final cuando delante hay uno tachado.
  const buyBox = firstBuyBoxPrice(content, plausible);
  if (buyBox) {
    out.push({
      value: buyBox.value,
      currency: buyBox.currency,
      raw: buyBox.raw,
      source: "jina",
      confidence: "high",
    });
  }

  // El importe justo antes del botón de compra es el más fiable de todos, así
  // que se añade el último para que gane a cualquier otra señal.
  const cta =
    /(añadir a la cesta|añadir al carrito|añadir al cesto|comprar ahora|comprar|add to cart|add to basket|add to bag|buy now|in den warenkorb|ajouter au panier|aggiungi al carrello)/i.exec(
      content,
    );
  if (cta) {
    const before = plausible.filter((price) => price.index < cta.index);
    const nearest = before[before.length - 1];
    if (nearest) {
      out.push({
        value: nearest.value,
        currency: nearest.currency,
        raw: nearest.raw,
        source: "jina",
        confidence: "high",
      });
    }
  }

  return out;
}

// ── URL ─────────────────────────────────────────────────────────────

function toHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function storeLabel(hostname: string): string {
  return hostname.replace(/^www\./, "");
}

/** Resuelve rutas relativas y descarta esquemas no http(s). */
function normalizeImageUrl(raw: string | undefined, base: URL): string | undefined {
  if (!raw) return undefined;
  try {
    const resolved = new URL(raw, base);
    return resolved.protocol === "http:" || resolved.protocol === "https:"
      ? resolved.href
      : undefined;
  } catch {
    return undefined;
  }
}

// ── DOM ─────────────────────────────────────────────────────────────

function parseHtml(html: string): Document | null {
  if (typeof DOMParser === "undefined") return null;
  return new DOMParser().parseFromString(html, "text/html");
}

// ── JSON-LD ─────────────────────────────────────────────────────────

function collectJsonLd(doc: Document): unknown[] {
  const blocks = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));
  const parsed: unknown[] = [];
  for (const block of blocks) {
    const text = (block.textContent ?? "")
      .replace(/^\s*<!--/, "")
      .replace(/-->\s*$/, "")
      .trim();
    if (!text) continue;
    try {
      parsed.push(JSON.parse(text));
    } catch {
      // Un bloque mal formado no invalida el resto de la página.
    }
  }
  return parsed;
}

/**
 * Recorre el árbol JSON-LD buscando nodos `Product`. Hace falta porque
 * muchas tiendas envuelven el producto: MediaMarkt publica un
 * `BuyAction` con el `Product` dentro de `object`.
 */
function findProductNodes(
  value: unknown,
  seen = new Set<unknown>(),
): Array<Record<string, unknown>> {
  if (!value || typeof value !== "object") return [];
  if (seen.has(value)) return [];
  seen.add(value);

  if (Array.isArray(value)) {
    return value.flatMap((item) => findProductNodes(item, seen));
  }

  const node = value as Record<string, unknown>;
  const found: Array<Record<string, unknown>> = [];
  if (hasProductType(node)) found.push(node);

  for (const [key, child] of Object.entries(node)) {
    if (key === "@context") continue;
    found.push(...findProductNodes(child, seen));
  }
  return found;
}

function hasProductType(node: Record<string, unknown>): boolean {
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  return types.some((type) => typeof type === "string" && PRODUCT_TYPES.has(type.toLowerCase()));
}

function priceCandidatesFromProduct(node: Record<string, unknown>): PriceCandidate[] {
  const out: PriceCandidate[] = [];
  const nodeCurrency = asText(node.priceCurrency);

  for (const offer of toArray(node.offers ?? node.offer)) {
    if (!isRecord(offer)) continue;
    const currency = asText(offer.priceCurrency) ?? nodeCurrency;
    const rawPrice = isRecord(offer.price)
      ? asText(offer.price.value)
      : (asText(offer.price) ?? asText(offer.lowPrice));
    const value = parsePrice(rawPrice ?? null);

    if (value !== null) {
      out.push({
        value,
        currency: currency ?? detectCurrency(rawPrice),
        raw: rawPrice ?? String(value),
        source: "json-ld",
        confidence: "high",
      });
    }

    // `priceSpecification` puede traer el precio tachado (StrikethroughPrice).
    // Ese NO es el precio de compra: se descarta.
    for (const spec of toArray(offer.priceSpecification)) {
      if (!isRecord(spec)) continue;
      const type = asText(spec.priceType) ?? "";
      if (/strikethrough|listprice/i.test(type)) continue;
      const specRaw = asText(spec.price);
      const specValue = parsePrice(specRaw ?? null);
      if (specValue === null || specValue === value) continue;
      out.push({
        value: specValue,
        currency: asText(spec.priceCurrency) ?? currency,
        raw: specRaw ?? String(specValue),
        source: "json-ld",
        confidence: "medium",
      });
    }
  }

  return out;
}

// ── Open Graph / microdata ──────────────────────────────────────────

function readOpenGraph(doc: Document) {
  const meta = (key: string): string | undefined =>
    doc.querySelector(`meta[property="${key}"], meta[name="${key}"]`)?.getAttribute("content") ??
    undefined;

  const rawPrice = meta("product:price:amount");
  const currency = meta("product:price:currency");
  const value = parsePrice(rawPrice ?? null);
  const candidates: PriceCandidate[] = [];

  if (value !== null) {
    candidates.push({
      value,
      currency: currency ?? detectCurrency(rawPrice),
      raw: rawPrice ?? String(value),
      source: "open-graph",
      confidence: "medium",
    });
  }

  return {
    title: meta("og:title"),
    image: meta("og:image"),
    candidates,
  };
}

function microdataCandidates(doc: Document): PriceCandidate[] {
  const element = doc.querySelector('[itemprop="price"]');
  if (!element) return [];
  const raw = element.getAttribute("content") ?? element.textContent ?? "";
  const value = parsePrice(raw);
  if (value === null) return [];
  const currency = doc.querySelector('[itemprop="priceCurrency"]')?.getAttribute("content");
  return [
    {
      value,
      currency: currency ?? detectCurrency(raw),
      raw: cleanText(raw),
      source: "microdata",
      confidence: "medium",
    },
  ];
}

// ── Amazon ──────────────────────────────────────────────────────────

function isAmazon(hostname: string): boolean {
  return /(^|\.)amazon\./i.test(hostname);
}

/**
 * Amazon no publica JSON-LD de producto. Expone el precio en un JSON
 * interno (`"priceAmount":338.76,"currencySymbol":"€"`) y en el bloque
 * `displayPrice`. Es la única tienda con extractor propio.
 */
function amazonCandidates(html: string): PriceCandidate[] {
  const amount = /"priceAmount"\s*:\s*"?([\d.,]+)"?/.exec(html);
  const value = parsePrice(amount?.[1] ?? null);
  if (value === null) return [];

  const display = /"displayPrice"\s*:\s*"([^"]+)"/.exec(html);
  const symbol = /"currencySymbol"\s*:\s*"([^"]+)"/.exec(html);
  const raw = display?.[1] ?? String(value);

  return [
    {
      value,
      currency: detectCurrency(symbol?.[1] ?? "") ?? detectCurrency(raw),
      raw,
      source: "amazon",
      confidence: "high",
    },
  ];
}

// ── Heurística ──────────────────────────────────────────────────────

function heuristicCandidates(html: string): PriceCandidate[] {
  const out: PriceCandidate[] = [];
  const matches = html.matchAll(/"price"\s*:\s*"?([\d]+(?:[.,]\d+)?)"?/gi);
  for (const match of matches) {
    if (out.length >= 6) break;
    const value = parsePrice(match[1]);
    if (value === null) continue;
    out.push({
      value,
      currency: detectCurrency(match[1]),
      raw: match[1],
      source: "heuristic",
      confidence: "low",
    });
  }
  return out;
}

// ── Texto ───────────────────────────────────────────────────────────

function readBrand(raw: unknown): string | undefined {
  if (typeof raw === "string") return cleanText(raw) || undefined;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const name = readBrand(item);
      if (name) return name;
    }
    return undefined;
  }
  if (isRecord(raw)) return asText(raw.name);
  return undefined;
}

function readImage(raw: unknown): string | undefined {
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const url = readImage(item);
      if (url) return url;
    }
    return undefined;
  }
  if (isRecord(raw)) return asText(raw.url) ?? asText(raw.contentUrl);
  return undefined;
}

/** Quita el sufijo de la tienda: "Producto | COOLMOD" → "Producto". */
function stripStoreSuffix(title: string, hostname: string): string {
  const token = hostname
    .replace(/^www\./, "")
    .split(".")[0]
    .toLowerCase();
  const parts = title.split(/\s+[|·–—]\s+/);

  if (parts.length > 1) {
    const last = parts[parts.length - 1].toLowerCase();
    if (last.includes(token)) return parts.slice(0, -1).join(" | ").trim();
  }

  const colon = title.lastIndexOf(" : ");
  if (colon > 3 && title.slice(colon).toLowerCase().includes(token)) {
    return title.slice(0, colon).trim();
  }

  return title.trim();
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function asText(value: unknown): string | undefined {
  if (typeof value === "string") return cleanText(value) || undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null ? [] : [value];
}
