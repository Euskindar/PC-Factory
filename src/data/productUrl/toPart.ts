import type { Part, PartCategory, PartSource } from "../../types";
import { DEFAULT_CURRENCY } from "../money";
import { detectBrand } from "./brand";
import { inferSocket } from "./specs";
import type { ProductDraft } from "./types";

/** Acento por categoría para piezas custom (el borrador no trae color propio). */
const ACCENTS: Record<PartCategory, string> = {
  cpu: "#2e7df6",
  motherboard: "#c9734a",
  gpu: "#76b900",
  ram: "#9fb3c8",
  storage: "#4cc9f0",
  psu: "#c9a86a",
  case: "#ff5c35",
  cooler: "#38bdf8",
};

/**
 * Id estable derivado de la URL: pegar dos veces el mismo enlace no
 * duplica la pieza, y la build guardada la encuentra al recargar.
 */
export function customPartId(url: string): string {
  let hash = 5381;
  for (let i = 0; i < url.length; i += 1) {
    hash = ((hash << 5) + hash + url.charCodeAt(i)) >>> 0;
  }
  return "custom-" + hash.toString(36);
}

/** Lo que el usuario puede corregir en la tarjeta de confirmación. */
export interface PartEdits {
  name?: string;
  price?: number | null;
  category?: PartCategory;
  currency?: string;
  brand?: string;
}

/**
 * Convierte el borrador extraído en una pieza del catálogo.
 *
 * Las piezas custom no traen ficha técnica, pero el socket se deduce del
 * modelo o del chipset que aparecen en el nombre (ver `specs.ts`). Es la
 * única spec que se rellena: sin ella, el motor no podía comparar una CPU
 * con las placas base y todas salían incompatibles. El resto sigue sin
 * datos antes que inventarlos.
 */
export function draftToPart(draft: ProductDraft, edits: PartEdits = {}): Part {
  const category = edits.category ?? draft.category ?? "gpu";
  const price = edits.price ?? draft.price ?? 0;
  const name = (edits.name ?? draft.title).trim() || draft.store;
  // La marca del título es la que pinta la miniatura cuando la ficha no
  // publica `brand` (muchas tiendas solo lo esconden en el nombre).
  const brand =
    (
      edits.brand ??
      draft.brand ??
      detectBrand(edits.name) ??
      detectBrand(draft.title) ??
      ""
    ).trim() || draft.store;
  const socket = inferSocket(category, name);
  // Sin URL (alta manual) el id se deriva de los datos para que el mismo
  // componente no se duplique al añadirlo dos veces.
  const idBase = draft.url.trim() || ["manual", category, brand, name].join("|");
  const confidence: PartSource["confidence"] = draft.candidates[0]
    ? draft.candidates[0].source
    : "manual";

  return {
    id: customPartId(idBase),
    name,
    category,
    brand,
    price,
    // La build es en euros: el importe confirmado se guarda en €, aunque
    // la tienda lo publicara en otra divisa (la UI avisa en ese caso).
    currency: edits.currency ?? DEFAULT_CURRENCY,
    image: brand.toLowerCase(),
    accent: ACCENTS[category],
    highlights: [
      draft.store,
      socket
        ? `${socket} · inferido`
        : confidence === "manual"
          ? "añadido a mano"
          : "specs sin verificar",
    ],
    released: draft.url || new Date().toISOString().slice(0, 10),
    isCustom: true,
    imageUrl: draft.imageUrl,
    ...(socket ? { socket } : {}),
    source: {
      url: draft.url,
      store: draft.store,
      fetchedAt: new Date().toISOString(),
      confidence,
      priceText: draft.priceText,
    },
  };
}
