import type { ProductDraft } from "./types";

/**
 * Reglas de la ficha de enlace, aisladas para poder testearlas.
 *
 * Una lectura con precio es una pieza «reconocida»: nombre y categoría vienen
 * de la tienda y no se tocan. Si el precio no se pudo leer, el usuario solo
 * confirma el importe; el resto sigue viniendo del enlace.
 */
export interface UrlFormState {
  nameEditable: boolean;
  categoryEditable: boolean;
  priceEditable: boolean;
  /** El precio salió del enlace (no hay que confirmarlo a mano). */
  priceFromLink: boolean;
}

export function urlFormState(draft: ProductDraft | null): UrlFormState {
  if (!draft) {
    // Sin lectura no hay nada reconocido: formulario manual completo.
    return {
      nameEditable: true,
      categoryEditable: true,
      priceEditable: true,
      priceFromLink: false,
    };
  }

  const priceFromLink = draft.price !== null && draft.candidates.length > 0;
  return {
    nameEditable: false,
    categoryEditable: false,
    priceEditable: !priceFromLink,
    priceFromLink,
  };
}
