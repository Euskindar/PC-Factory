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
  if (!imageUrl) imageUrl = og.image;
  candidates.push(...og.candidates);

  if (!title) title = cleanText(doc.querySelector("h1")?.textContent ?? "");
  if (!title) title = cleanText(doc.title);

  if (!brand) brand = brandFromTitle(title);

  candidates.push(...microdataCandidates(doc));
  if (isAmazon(url.hostname)) candidates.push(...amazonCandidates(source));

  // La heurística es el último recurso, NO un complemento: si algún
  // extractor fiable ya encontró precio, mirar "price": N en cualquier
  // JSON del HTML solo añadiría el precio tachado a la lista.
  const ranked = rankCandidates(candidates.length > 0 ? candidates : heuristicCandidates(source));
  const best = ranked[0];

  if (!title && !best) return null;
  if (!best && CHALLENGE.test(title)) return null;

  return {
    url: url.href,
    store: url.hostname.replace(/^www\./, ""),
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
    isProduct: (meta("og:type") ?? "").toLowerCase() === "product",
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

const KNOWN_BRANDS = [
  "amd",
  "intel",
  "nvidia",
  "asus",
  "msi",
  "gigabyte",
  "asrock",
  "evga",
  "zotac",
  "sapphire",
  "powercolor",
  "xfx",
  "pny",
  "palit",
  "gainward",
  "inno3d",
  "corsair",
  "g.skill",
  "kingston",
  "crucial",
  "samsung",
  "sandisk",
  "western digital",
  "wd",
  "seagate",
  "toshiba",
  "seasonic",
  "be quiet",
  "thermaltake",
  "lian li",
  "nzxt",
  "fractal",
  "noctua",
  "arctic",
  "cooler master",
  "deepcool",
  "thermalright",
];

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

function brandFromTitle(title: string): string | undefined {
  const lower = title.toLowerCase();
  return KNOWN_BRANDS.find((brand) => lower.includes(brand));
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
