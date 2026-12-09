import type { ProductDraft } from "./types";

/**
 * Un borrador con el nombre de la tienda como título no es una ficha: el
 * extractor lo usa como relleno cuando la página no publicó título.
 *
 * No hay campos bloqueados: aunque la lectura sea buena, el usuario puede
 * corregir nombre, categoría y precio antes de añadir la pieza. La lectura
 * solo prerrellena; nunca impide arreglar una detección equivocada.
 */
export function hasProductTitle(draft: ProductDraft): boolean {
  const title = draft.title.trim();
  if (!title) return false;
  return title.toLowerCase() !== draft.store.trim().toLowerCase();
}
