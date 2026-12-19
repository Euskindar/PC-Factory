export type PartCategory =
  | "cpu"
  | "motherboard"
  | "gpu"
  | "ram"
  | "storage"
  | "psu"
  | "case"
  | "cooler";

export type RamType = "DDR4" | "DDR5";
export type FormFactor = "ATX" | "mATX" | "ITX";
export type CoolerType = "air" | "aio";

/**
 * Orden en el que se muestran las cajas de la build.
 */
export const CATEGORY_ORDER: PartCategory[] = [
  "cpu",
  "motherboard",
  "gpu",
  "ram",
  "storage",
  "psu",
  "case",
  "cooler",
];

export const CATEGORY_LABELS: Record<PartCategory, string> = {
  cpu: "Procesador",
  motherboard: "Placa base",
  gpu: "Tarjeta gráfica",
  ram: "Memoria RAM",
  storage: "Almacenamiento",
  psu: "Fuente de poder",
  case: "Chasis",
  cooler: "Refrigeración",
};

/** De dónde salió una pieza añadida por enlace de tienda. */
export interface PartSource {
  url: string;
  /** Hostname sin "www." ("coolmod.com"). */
  store: string;
  /** ISO 8601 del momento de la extracción. */
  fetchedAt: string;
  /** Qué extractor encontró el precio. */
  confidence:
    | "json-ld"
    | "open-graph"
    | "microdata"
    | "amazon"
    | "heuristic"
    | "jina"
    | "manual"
    | "cache";
  /** Texto original del precio ("1.699,95 €"), para poder auditarlo. */
  priceText?: string;
}

/** Tiendas con oferta directa en el comparador de precios. */
export type StoreId = "pccomponentes" | "amazon" | "coolmod" | "pcbox";

/** Oferta verificada de una pieza en una tienda. */
export interface StoreOffer {
  price: number;
  /** Ficha concreta del producto; si falta, el enlace va a la búsqueda. */
  url?: string;
  /** Moneda de la oferta; por defecto la de la pieza. */
  currency?: string;
  /** ISO 8601 de la comprobación que respalda el precio. */
  checkedAt?: string;
  /** Reservado para un futuro sync servidor→catálogo. */
  source?: "manual" | "auto";
}

export interface Part {
  id: string;
  name: string;
  category: PartCategory;
  brand: string;
  price: number;
  /** Moneda ISO 4217 del precio. La app trabaja en "EUR". */
  currency?: string;
  /** Clave del render SVG de miniatura (marca/variante). */
  image: string;
  /** Color de acento para la miniatura y detalles. */
  accent: string;
  /** 1–2 características más relevantes, visibles en la caja cerrada. */
  highlights: string[];
  /** Fecha de salida (ISO "YYYY-MM-DD"), para ordenar el listado. */
  released?: string;

  // ── CPU ──────────────────────────────
  socket?: string;
  cores?: number;
  threads?: number;
  tdp?: number;
  /** Índice 0–100 para productividad (multicore). */
  cpuIndex?: number;
  /** Índice 0–100 para gaming (single-core). */
  cpuGameIndex?: number;

  // ── GPU ──────────────────────────────
  vram?: number;
  /** Largo en mm. */
  length?: number;
  /** Índice 0–100 de rendimiento gráfico. */
  gpuIndex?: number;

  // ── Placa base ───────────────────────
  chipset?: string;
  ramType?: RamType;
  formFactor?: FormFactor;

  // ── RAM ──────────────────────────────
  ramSpeed?: string;
  ramCapacity?: string;

  // ── Almacenamiento ───────────────────
  storageCapacity?: string;
  storageInterface?: "NVMe" | "SATA";

  // ── Fuente ───────────────────────────
  wattage?: number;

  // ── Chasis ───────────────────────────
  maxGpuLength?: number;
  maxCoolerHeight?: number;
  caseFormFactors?: FormFactor[];

  // ── Refrigeración ────────────────────
  coolerType?: CoolerType;
  supportedSockets?: string[];
  /** Vatios que el disipador puede contener. */
  tdpRating?: number;
  /** Altura del disipador en mm (solo aire). */
  height?: number;

  // ── Piezas añadidas por enlace ───────
  /** Pieza añadida por URL, fuera del catálogo. */
  isCustom?: boolean;
  /** Miniatura remota; si falta o falla se usa el SVG de la categoría. */
  imageUrl?: string;
  /** Origen de la pieza (solo en `isCustom`). */
  source?: PartSource;

  // ── Precios multi-tienda ───────────────
  /** Ofertas verificadas por tienda; opcional. */
  offers?: Partial<Record<StoreId, StoreOffer>>;
  /** Frase curada para buscar en tiendas; si falta, se usa `name`. */
  query?: string;
}

/** Servicio opcional que se añade al presupuesto (no es una pieza). */
export interface Service {
  id: string;
  name: string;
  description: string;
  price: number;
}

export const ASSEMBLY_SERVICE: Service = {
  id: "service-assembly",
  name: "Montaje de componentes",
  description: "Ensamblaje, cableado y primer encendido",
  price: 30,
};

/** Selección actual de la build (una pieza por categoría). */
export type BuildSelection = Partial<Record<PartCategory, Part>>;

/**
 * Forma persistida de la build: solo el id de la pieza por categoría.
 * Los datos completos se resuelven siempre desde el repositorio activo
 * (catálogo local hoy, API con base de datos actualizada mañana).
 */
export type BuildIds = Partial<Record<PartCategory, string>>;
