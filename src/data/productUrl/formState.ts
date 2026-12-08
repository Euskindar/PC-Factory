import type { ProductDraft } from "./types";

/**
 * Reglas de la ficha de enlace, aisladas para poder testearlas.
 *
 * Una lectura con título real es una pieza «reconocida»: nombre y categoría
 * vienen de la tienda y no se tocan. El precio siempre se puede ajustar.
 * Si la tienda solo devolvió su nombre (o nada), el formulario se abre
 * completo para escribir los datos a mano.
 */
export interface UrlFormState {
  nameEditable: boolean;
  categoryEditable: boolean;
  priceEditable: boolean;
  /** El precio salió del enlace (no hace falta confirmarlo). */
  priceFromLink: boolean;
}

/**
 * Un borrador con el nombre de la tienda como título no es una ficha: el
 * extractor lo usa como relleno cuando la página no publicó título.
 */
export function hasProductTitle(draft: ProductDraft): boolean {
  const title = draft.title.trim();
  if (!title) return false;
  return title.toLowerCase() !== draft.store.trim().toLowerCase();
}

export function urlFormState(draft: ProductDraft | null): UrlFormState {
  if (!draft || !hasProductTitle(draft)) {
    // Sin lectura no hay nada reconocido: formulario manual completo.
    return {
      nameEditable: true,
      categoryEditable: true,
      priceEditable: true,
      priceFromLink: false,
    };
  }

  return {
    nameEditable: false,
    categoryEditable: false,
    // El importe siempre se puede corregir, venga o no del enlace.
    priceEditable: true,
    priceFromLink: draft.price !== null && draft.candidates.length > 0,
  };
}
