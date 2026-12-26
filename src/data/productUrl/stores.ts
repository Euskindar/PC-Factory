/**
 * Ajustes por tienda en la URL que se manda al lector.
 *
 * Amazon es la excepción conocida: la ficha de escritorio devuelve su muro
 * anti-bot («Lo sentimos.»), mientras que la versión móvil (`/gp/aw/d/ASIN`)
 * se lee sin problema con el mismo lector. Se prueba la móvil primero y la
 * original como respaldo.
 */

const AMAZON_HOST = /^(?:www\.)?amazon\.(?:es|com|de|fr|it|co\.uk|nl|se|pl)$/i;

/** Código ASIN de un producto de Amazon (`/dp/B0BTZB7F88`). */
export function amazonAsin(url: URL): string | undefined {
  if (!AMAZON_HOST.test(url.hostname)) return undefined;
  const match = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i.exec(
    url.pathname + url.search,
  );
  return match?.[1]?.toUpperCase();
}

/** URLs que merece la pena pedir al lector, en orden. */
export function readerCandidates(url: URL): URL[] {
  const asin = amazonAsin(url);
  if (!asin) return [url];

  const mobile = new URL("/gp/aw/d/" + asin, url.origin);
  return [mobile, url];
}

/**
 * Tiendas con icono propio. La clave es el nombre normalizado (minúsculas,
 * sin acentos y con espacios simples) y el valor, el host del que se pide
 * el favicon. Así «Coolmod», «coolmod» y «Coolmod.com» acaban en el mismo
 * icono, y el alta manual puede ofrecer el logo sin inventar dominios.
 */
const KNOWN_STORES: Record<string, string> = {
  amazon: "amazon.es",
  aliexpress: "aliexpress.com",
  "pc componentes": "pccomponentes.com",
  pccomponentes: "pccomponentes.com",
  coolmod: "coolmod.com",
  "media markt": "mediamarkt.es",
  mediamarkt: "mediamarkt.es",
  wipoid: "wipoid.com",
  neobyte: "neobyte.es",
  aussar: "aussar.es",
  alternate: "alternate.es",
  ldlc: "ldlc.com",
  izarmicro: "izarmicro.net",
  "vs gamers": "vsgamers.es",
  vsgamers: "vsgamers.es",
  "el corte ingles": "elcorteingles.es",
  elcorteingles: "elcorteingles.es",
};

/** Host de una tienda conocida a partir de su nombre comercial. */
export function knownStoreHost(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const key = name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9. ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return KNOWN_STORES[key];
}

/**
 * Host del que pedir el favicon: un dominio tal cual o el de una tienda
 * conocida por su nombre.
 */
export function resolveStoreHost(store: string | undefined): string | undefined {
  const raw = store
    ?.trim()
    .toLowerCase()
    .replace(/^www\./, "");
  if (!raw) return undefined;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(raw)) return raw;
  return knownStoreHost(raw);
}

/**
 * Logo de la tienda. Se usa el servicio de favicons de Google, que devuelve
 * el icono del dominio; si no existe, la imagen falla y la miniatura cae al
 * icono propio de la app. Acepta dominios y nombres de tienda conocidos.
 */
export function storeLogoUrl(store: string | undefined): string | undefined {
  const host = resolveStoreHost(store);
  if (!host) return undefined;
  return "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(host) + "&sz=128";
}
