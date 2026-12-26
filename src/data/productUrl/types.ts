import type { PartCategory } from "../../types";

/** De dónde salió un precio candidato. */
export type PriceSource =
  | "json-ld"
  | "open-graph"
  | "microdata"
  | "amazon"
  | "heuristic"
  | "jina"
  | "cache";

/** Cuánto nos fiamos de un candidato. */
export type PriceConfidence = "high" | "medium" | "low";

export interface PriceCandidate {
  value: number;
  /** ISO 4217 si se pudo detectar. */
  currency?: string;
  /** Texto original del precio en la página ("1.699,95 €"). */
  raw: string;
  source: PriceSource;
  confidence: PriceConfidence;
}

/**
 * Resultado de leer la página de un producto. Es un borrador: la UI lo
 * muestra en una tarjeta editable y NADA se añade sin confirmación.
 */
export interface ProductDraft {
  /** URL normalizada (http/https). */
  url: string;
  /** Hostname sin "www.". */
  store: string;
  title: string;
  price: number | null;
  /** Moneda del precio elegido. */
  currency?: string;
  /** Texto original del precio elegido. */
  priceText?: string;
  imageUrl?: string;
  brand?: string;
  /** Categoría inferida; siempre editable en la UI. */
  category?: PartCategory;
  /** Todos los precios encontrados, ordenados por confianza. */
  candidates: PriceCandidate[];
}
