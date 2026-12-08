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
  const match = /\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?:[/?]|$)/i.exec(url.pathname + url.search);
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
 * Logo de la tienda del enlace. Se usa el servicio de favicons de Google,
 * que devuelve el icono del dominio; si no existe, la imagen falla y la
 * miniatura cae al icono propio de la app.
 */
export function storeLogoUrl(store: string | undefined): string | undefined {
  const host = store
    ?.trim()
    .toLowerCase()
    .replace(/^www\./, "");
  if (!host || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)) return undefined;
  return "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(host) + "&sz=128";
}
