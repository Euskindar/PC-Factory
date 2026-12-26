import type { Part, PartSource, StoreId, StoreOffer } from "../types";
import { DEFAULT_CURRENCY } from "./money";
import { resolveStoreHost } from "./productUrl/stores";

/**
 * Precios multi-tienda y enlaces de búsqueda por componente.
 *
 * Todo es puro (sin React ni estado): la precedencia de precio y los enlaces
 * viven aquí para que store, UI y PDF no dupliquen reglas. El modelo no
 * scrapea nada en cliente: las ofertas vienen del catálogo (o de una futura
 * API) y el resto de tiendas son búsquedas con `query || name`.
 */

/** Tienda fija del comparador y su plantilla de búsqueda. */
export interface StoreDefinition {
  readonly id: StoreId;
  readonly label: string;
  /** URL de búsqueda en la tienda a partir del término sin codificar. */
  readonly searchUrl: (query: string) => string;
}

/**
 * Tiendas del MVP, en el orden usado para desempatar y listar búsquedas.
 * Las plantillas salen de las URLs de búsqueda observadas en Tukaram; si una
 * tienda las cambia, basta con tocarlas aquí. PcComponentes usa su ruta
 * vigente `/search/?query=` (comprobada el 2026-12-19; `/buscar/?query=`
 * redirige).
 */
export const STORES: readonly StoreDefinition[] = [
  {
    id: "pccomponentes",
    label: "PcComponentes",
    searchUrl: (query) =>
      `https://www.pccomponentes.com/search/?query=${encodeURIComponent(query)}`,
  },
  {
    id: "amazon",
    label: "Amazon",
    searchUrl: (query) => `https://www.amazon.es/s?k=${encodeURIComponent(query)}`,
  },
  {
    id: "coolmod",
    label: "Coolmod",
    searchUrl: (query) =>
      `https://www.coolmod.com/#01cc/fullscreen/m=and&q=${encodeURIComponent(query)}`,
  },
  {
    id: "pcbox",
    label: "PCBox",
    searchUrl: (query) => `https://www.pcbox.com/search?q=${encodeURIComponent(query)}`,
  },
];

export function isStoreId(value: unknown): value is StoreId {
  return typeof value === "string" && STORES.some((store) => store.id === value);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
const ISO_CURRENCY = /^[A-Z]{3}$/;

/** URL http(s) con su host legible (sin `www.`); `undefined` si no sirve. */
function httpLink(raw: unknown): { url: string; host: string } | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (!value) return undefined;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    return { url: value, host: parsed.hostname.toLowerCase().replace(/^www\./, "") };
  } catch {
    // URL inválida: no se usa como enlace.
  }
  return undefined;
}

/** URL http(s) segura; devuelve el texto original (recortado) o `undefined`. */
function safeHttpUrl(raw: unknown): string | undefined {
  return httpLink(raw)?.url;
}

export function isValidHttpUrl(value: unknown): value is string {
  return safeHttpUrl(value) !== undefined;
}

/** ¿Es una fecha ISO 8601 válida (día o instante)? */
export function isValidIsoDate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value) && Number.isFinite(Date.parse(value));
}

/** ¿Es un código de divisa ISO 4217 ("EUR", "USD")? */
export function isValidCurrency(value: unknown): value is string {
  return typeof value === "string" && ISO_CURRENCY.test(value);
}

/** Importe positivo y finito: la definición única de «precio válido». */
function isPositiveAmount(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Valida la forma de una oferta. Sirve para el alta incremental del catálogo
 * y para el saneado de piezas custom persistidas.
 */
export function isValidStoreOffer(value: unknown): value is StoreOffer {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const offer = value as Partial<StoreOffer>;
  if (!isPositiveAmount(offer.price)) {
    return false;
  }
  if (offer.url !== undefined && !isValidHttpUrl(offer.url)) return false;
  // La regla de divisa vive en isValidCurrency (una sola fuente: la
  // consume también el saneado de piezas custom en useBuildStore).
  if (offer.currency !== undefined && !isValidCurrency(offer.currency)) {
    return false;
  }
  if (offer.checkedAt !== undefined && !isValidIsoDate(offer.checkedAt)) return false;
  if (offer.source !== undefined && offer.source !== "manual" && offer.source !== "auto") {
    return false;
  }
  return true;
}

function partCurrency(part: Part): string {
  return part.currency ?? DEFAULT_CURRENCY;
}

function offerCurrency(part: Part, offer: StoreOffer): string {
  return offer.currency ?? partCurrency(part);
}

function isPricedOffer(offer: StoreOffer | undefined): offer is StoreOffer {
  // Las guardas de null/undefined se conservan a propósito: las ofertas
  // llegan de JSON persistido que el compilador no valida, y leer `.price`
  // sobre `null` lanzaría. El chequeo `typeof === "object"` que había
  // sobraba: cualquier valor no objeto da `price` undefined y ya lo
  // rechaza isPositiveAmount. La sanidad numérica vive en un único
  // predicado compartido con isValidStoreOffer para que no diverjan.
  return offer !== undefined && offer !== null && isPositiveAmount(offer.price);
}

/**
 * Ofertas con precio en la moneda de la pieza, en el orden de `STORES`.
 * Fuente única de la regla «compiten solo las ofertas con precio en la
 * moneda de la pieza» (no se convierte nada): de aquí derivan tanto el
 * precio de referencia (`cheapestOffer`) como la insignia `best` de
 * `storeLinks`, así ninguna de las dos puede divergir de la otra si la
 * regla cambia (desempate, frescura, etc.).
 */
function pricedOffersInPieceCurrency(
  part: Part,
): Array<{ store: StoreId; offer: StoreOffer }> {
  const currency = partCurrency(part);
  const priced: Array<{ store: StoreId; offer: StoreOffer }> = [];
  for (const store of STORES) {
    const offer = part.offers?.[store.id];
    if (!isPricedOffer(offer)) continue;
    if (offerCurrency(part, offer) !== currency) continue;
    priced.push({ store: store.id, offer });
  }
  return priced;
}

/**
 * La más barata de `priced`. El desempate lo resuelve el orden de entrada
 * (comparación estricta `<`), que es el orden de `STORES`.
 */
function cheapestOf(
  priced: Array<{ store: StoreId; offer: StoreOffer }>,
): { store: StoreId; offer: StoreOffer } | undefined {
  let best: { store: StoreId; offer: StoreOffer } | undefined;
  for (const item of priced) {
    if (!best || item.offer.price < best.offer.price) best = item;
  }
  return best;
}

/**
 * Oferta más barata en la moneda de la pieza. Las ofertas en otra moneda no
 * compiten (no se convierte nada) y los empates se resuelven por el orden de
 * `STORES`.
 */
function cheapestOffer(part: Part): { store: StoreId; offer: StoreOffer } | undefined {
  return cheapestOf(pricedOffersInPieceCurrency(part));
}

/** Precio de la oferta más barata en la moneda de la pieza, o `undefined`. */
export function offerPrice(part: Part): number | undefined {
  return cheapestOffer(part)?.offer.price;
}

/**
 * Precio de referencia: la oferta más barata si existe; si no, el precio base.
 *
 * Política (decidida en la revisión de la serie v0.9.5): las ofertas manuales
 * con `checkedAt` son autoritativas — una oferta más cara que la base NO se
 * clampea con `Math.min(base, oferta)`. El clamp rompería el caso
 * base-obsoleta-oferta-verdadera: el 990 Pro 2TB tenía una base histórica de
 * 229 € frente a una oferta verificada de 468,31 €, y clampear habría
 * mostrado el precio equivocado (así lo detectó el gate OCR, que corrigió la
 * base en 9e22082). Los outliers los caza la revisión OCR en el push; la
 * corrección se hace en los datos (catálogo/ofertas), no en el código.
 * Ver docs/ocr-backlog.md.
 */
export function partReferencePrice(part: Part): number {
  return offerPrice(part) ?? part.price;
}

/**
 * Override manual guardado para una pieza. Solo lee propiedades propias:
 * un id que colisione con `Object.prototype` no resuelve a la función heredada.
 */
export function priceOverrideFor(
  overrides: Readonly<Record<string, number>> | undefined,
  partId: string,
): number | undefined {
  if (!overrides || !Object.hasOwn(overrides, partId)) return undefined;
  const value = overrides[partId];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}

/** Precio efectivo: override manual > oferta más barata > precio base. */
export function effectivePartPrice(part: Part, override?: number): number {
  return override ?? partReferencePrice(part);
}

/** De dónde viene el precio efectivo de una pieza. */
export type PriceOrigin = "override" | "offer" | "estimated";

export interface PriceInfo {
  value: number;
  origin: PriceOrigin;
  /** Tienda de la oferta más barata (solo si `origin === "offer"`). */
  store?: StoreId;
  /** Fecha de la comprobación de la oferta elegida, si consta. */
  checkedAt?: string;
}

/** Precio efectivo junto a su procedencia, para informar en la UI. */
export function priceInfo(part: Part, override?: number): PriceInfo {
  if (override !== undefined) return { value: override, origin: "override" };
  const best = cheapestOffer(part);
  if (best) {
    return {
      value: best.offer.price,
      origin: "offer",
      store: best.store,
      ...(best.offer.checkedAt ? { checkedAt: best.offer.checkedAt } : {}),
    };
  }
  return { value: part.price, origin: "estimated" };
}

/**
 * Enlace de compra directo de la oferta más barata en la moneda de la
 * pieza: solo si la oferta trae ficha (`url` http(s)); las ofertas sin URL
 * (solo búsqueda) no se enlazan. Lo consume el PDF (`purchaseLink`).
 */
export function bestOfferLink(part: Part): { host: string; url: string } | undefined {
  const best = cheapestOffer(part);
  return best ? httpLink(best.offer.url) : undefined;
}

function storeIdForHost(host: string | undefined): StoreId | undefined {
  if (!host) return undefined;
  if (host === "pccomponentes.com" || host.endsWith(".pccomponentes.com")) return "pccomponentes";
  if (host === "coolmod.com" || host.endsWith(".coolmod.com")) return "coolmod";
  if (host === "pcbox.com" || host.endsWith(".pcbox.com")) return "pcbox";
  if (/(?:^|\.)amazon\.(?:es|com|de|fr|it|co\.uk|nl|se|pl)$/.test(host)) return "amazon";
  return undefined;
}

function sourceStoreId(source: PartSource, host: string | undefined): StoreId | undefined {
  return storeIdForHost(host) ?? storeIdForHost(resolveStoreHost(source.store));
}

/** Tienda de un enlace: las fijas o `"source"` si es custom de otra tienda. */
export type StoreLinkId = StoreId | "source";

export interface StoreLink {
  store: StoreLinkId;
  label: string;
  /** Precio de la oferta o `null` si esa tienda no tiene oferta con precio. */
  price: number | null;
  /** Moneda del precio de la oferta; presente solo si hay precio. */
  currency?: string;
  /** Ficha directa si hay URL de producto; si no, búsqueda en la tienda. */
  href: string;
  /** `true` si `href` es una ficha de producto; `false` si es búsqueda. */
  direct: boolean;
  /**
   * Oferta más barata: solo se marca si hay al menos dos ofertas con precio
   * en la moneda de la pieza (como Tukaram).
   */
  best: boolean;
}

/**
 * Enlaces por tienda para una pieza:
 * - oferta con URL → ficha directa; oferta sin URL → búsqueda con el precio
 *   de referencia de esa tienda;
 * - sin oferta → búsqueda en la tienda con `query || name`;
 * - pieza custom → la tienda de `source.url` es directa (si es una tienda
 *   fija ocupa su entrada; si no, se añade una entrada `"source"`).
 *
 * Orden: ofertas con precio de menor a mayor; después enlaces directos sin
 * precio; por último las búsquedas (en el orden de `STORES`).
 */
export function storeLinks(part: Part): StoreLink[] {
  const query = part.query?.trim() || part.name;
  const sourceLink = part.source ? httpLink(part.source.url) : undefined;
  const sourceUrl = sourceLink?.url;
  const sourceId =
    sourceLink && part.source ? sourceStoreId(part.source, sourceLink.host) : undefined;

  // La insignia `best` sale de la misma selección que el precio de
  // referencia (cheapestOffer): solo se marca si hay al menos dos ofertas
  // con precio en la moneda de la pieza (como Tukaram), y señala la misma
  // tienda que imprime el precio.
  const pricedOffers = pricedOffersInPieceCurrency(part);
  const bestStore = pricedOffers.length >= 2 ? cheapestOf(pricedOffers)?.store : undefined;

  const links: StoreLink[] = STORES.map((store) => {
    const offer = part.offers?.[store.id];
    const priced = isPricedOffer(offer) ? offer : undefined;
    const offerUrl = priced ? safeHttpUrl(priced.url) : undefined;
    const directUrl = offerUrl ?? (sourceId === store.id ? sourceUrl : undefined);
    const price = priced ? priced.price : null;
    const currency = priced ? offerCurrency(part, priced) : undefined;
    return {
      store: store.id,
      label: store.label,
      price,
      ...(price !== null && currency ? { currency } : {}),
      href: directUrl ?? store.searchUrl(query),
      direct: directUrl !== undefined,
      best: bestStore === store.id,
    };
  });

  // Pieza custom de una tienda fuera de las fijas: se conserva su ficha
  // directa como entrada propia para no perder el enlace de compra.
  if (sourceLink && sourceId === undefined && part.source) {
    links.push({
      store: "source",
      label: part.source.store?.trim() || sourceLink.host || "Tienda",
      price: null,
      href: sourceLink.url,
      direct: true,
      best: false,
    });
  }

  const rank = (id: StoreLinkId) =>
    id === "source" ? -1 : STORES.findIndex((store) => store.id === id);

  return links.sort((a, b) => {
    const aPrice = a.price;
    const bPrice = b.price;
    if ((aPrice === null) !== (bPrice === null)) return aPrice === null ? 1 : -1;
    if (aPrice !== null && bPrice !== null && aPrice !== bPrice) return aPrice - bPrice;
    if (a.direct !== b.direct) return a.direct ? -1 : 1;
    return rank(a.store) - rank(b.store);
  });
}
