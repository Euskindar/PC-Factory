import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { BuildIds, BuildSelection, Part, PartCategory } from "../types";
import { CATEGORY_ORDER } from "../types";
import { cleanseSelection } from "../data/compatibility";
import { roundCents } from "../data/money";
import { getPartRepository } from "../data/repository";
import { inferSocket } from "../data/productUrl/specs";
import {
  effectivePartPrice,
  isStoreId,
  isValidCurrency,
  isValidHttpUrl,
  isValidIsoDate,
  isValidStoreOffer,
  offerPrice,
  priceOverrideFor,
} from "../data/storeOffers";
import { debouncedStorage } from "./debouncedStorage";

/** Aviso temporal para el usuario (info/error). */
export interface ToastState {
  kind: "info" | "error";
  message: string;
}

/** Build previa a un vaciado manual, para ofrecer «Deshacer». */
export interface ClearedSnapshot {
  build: BuildSelection;
  assemblyService: boolean;
}

/** Piezas añadidas por enlace, indexadas por id. */
export type CustomParts = Record<string, Part>;

/** Precio corregido a mano para piezas del catálogo (id → importe). */
export type PriceOverrides = Record<string, number>;

/** Cache de extracción: URL → datos leídos (válido 24 h). */
export interface UrlCacheEntry {
  title: string;
  /** `null` cuando se leyó la ficha pero no el precio (queda a mano). */
  price: number | null;
  currency: string;
  imageUrl?: string;
  store: string;
  category: PartCategory;
  raw: string;
  fetchedAt: string;
}

/** TTL de la caché de extracción (24 h): más allá no se devuelve ni se conserva. */
const URL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface BuildState {
  build: BuildSelection;
  /** Piezas añadidas por enlace, fuera del catálogo. */
  customParts: CustomParts;
  /** Precios corregidos a mano, por id de pieza del catálogo. */
  priceOverrides: PriceOverrides;
  /** Servicio de montaje añadido al presupuesto. */
  assemblyService: boolean;
  /** Categoría activa en el selector central (solo una a la vez). */
  openCategory: PartCategory | null;
  /** Piezas eliminadas por incompatibilidad (para avisar al usuario). */
  clearedParts: Part[];
  /** Build vaciada a mano; `null` si no hay nada que deshacer. */
  lastCleared: ClearedSnapshot | null;
  /** Cache de extracción: URL → datos leídos (válido 24 h). */
  urlCache: Record<string, UrlCacheEntry>;
  toast: ToastState | null;
  /** Se incrementa al sustituir el repositorio (hidratación TPU),
   *  para que los memo dependientes del catálogo se recalculen. */
  catalogVersion: number;

  selectPart: (part: Part) => void;
  removePart: (category: PartCategory) => void;
  clearBuild: () => void;
  /** Restaura la build vaciada con el último «Vaciar» (aviso con Deshacer). */
  undoClearBuild: () => void;
  /** Cierra el aviso de deshacer sin restaurar nada. */
  dismissUndo: () => void;
  /** Vacía la build y también los datos persistidos (piezas custom y
   *  precios corregidos): recuperación total tras un error de render. */
  clearUserData: () => void;
  setOpenCategory: (category: PartCategory | null) => void;
  setAssemblyService: (enabled: boolean) => void;
  dismissCleared: () => void;
  setToast: (toast: ToastState | null) => void;
  /** Añade (o reemplaza) una pieza traída por enlace y la selecciona. */
  addCustomPart: (part: Part) => void;
  /** Borra una pieza custom del catálogo personal y de la build. */
  deleteCustomPart: (partId: string) => void;
  /** Corrige el precio de una pieza (custom o del catálogo) y lo persiste. */
  setPartPrice: (part: Part, price: number) => void;
  /** Re-resuelve la selección actual contra el repositorio activo (tras cargar TPU/API). */
  refreshFromRepository: () => void;
  /** Guarda un resultado de extracción en la caché de 24 h. */
  cacheUrl: (url: string, entry: Omit<UrlCacheEntry, "fetchedAt">) => void;
  /** Devuelve la entrada cacheada si existe y no ha expirado. */
  getCachedUrl: (url: string) => UrlCacheEntry | null;
}

/** Aplica el precio efectivo (override > oferta más barata > base) a una pieza. */
function withPrice(part: Part, priceOverrides: PriceOverrides): Part {
  // Mismo guard `Object.hasOwn` que `buildFromIds`: un id con nombre de
  // miembro de `Object.prototype` no debe resolver a la función heredada.
  const price = effectivePartPrice(part, priceOverrideFor(priceOverrides, part.id));
  return price === part.price ? part : { ...part, price };
}

/**
 * Resuelve una selección a partir de ids: primero busca en las piezas
 * custom persistidas y, si no, en el repositorio activo.
 */
function buildFromIds(
  ids: BuildIds,
  customParts: CustomParts,
  clearedParts: Part[] = [],
  priceOverrides: PriceOverrides = {},
): Pick<BuildState, "build" | "clearedParts"> {
  const repo = getPartRepository();
  const build: BuildSelection = {};
  for (const category of CATEGORY_ORDER) {
    const id = ids[category];
    if (!id) continue;
    // `Object.hasOwn` evita que un id heredado de `Object.prototype`
    // (`toString`, `valueOf`, `hasOwnProperty`…) resuelva a una función
    // truthy y cuele basura en la build; `RESERVED_IDS` queda como defensa
    // de escritura y el `hasOwn` cierra el caso genérico de lectura.
    const part = Object.hasOwn(customParts, id) ? customParts[id] : repo.getPartById(id);
    // Id desconocido (pieza retirada del catálogo): slot vacío, sin crash.
    if (part) build[category] = withPrice(part, priceOverrides);
  }
  // Guardilla defensiva: un cambio de catálogo puede haber dejado la
  // combinación guardada incompatible; se limpia y se avisa.
  const { cleaned, cleared } = cleanseSelection(build);
  return { build: cleaned, clearedParts: clearedParts.concat(cleared) };
}

/**
 * Mapea una selección a los ids que se guardan en localStorage.
 * Solo los ids: los datos vivos se resuelven del repositorio al cargar,
 * de modo que los cambios de catálogo se reflejan sin datos stale.
 */
function idsFromBuild(build: BuildSelection): BuildIds {
  const ids: BuildIds = {};
  for (const category of CATEGORY_ORDER) {
    const part = build[category];
    if (part) ids[category] = part.id;
  }
  return ids;
}

/** Selecciona una pieza aplicando la compatibilidad de la build actual. */
function selectWithCompatibility(
  build: BuildSelection,
  part: Part,
): Pick<BuildState, "build" | "clearedParts"> {
  const withPart: BuildSelection = { ...build, [part.category]: part };
  const { cleaned, cleared } = cleanseSelection(withPart);
  return { build: cleaned, clearedParts: cleared };
}

/**
 * Reset de la build compartido por `clearBuild` y `clearUserData`: los
 * cuatro campos se reinician igual en los dos, así que viven en un único
 * sitio y no pueden divergir. `toast` se queda fuera a propósito
 * (decisión consciente: no es un dato de usuario que pueda corromperse).
 */
function clearedBuildState(): Pick<
  BuildState,
  "build" | "assemblyService" | "openCategory" | "clearedParts" | "lastCleared"
> {
  return {
    build: {},
    assemblyService: false,
    openCategory: null,
    clearedParts: [],
    lastCleared: null,
  };
}

/**
 * Rellena el socket de las piezas guardadas antes de que existiera la
 * deducción: una CPU/placa antigua sin socket no restringía nada. Solo
 * toca piezas sin socket; si el nombre no lo permite, se queda igual.
 */
function withInferredSocket(part: Part): Part {
  if (part.socket) return part;
  const socket = inferSocket(part.category, part.name);
  if (!socket) return part;
  return {
    ...part,
    socket,
    highlights: part.highlights.map((h) =>
      h === "añadido a mano" || h === "specs sin verificar" ? `${socket} · inferido` : h,
    ),
  };
}

/**
 * Migración de payloads versionados: v0 (sin `version`) guardaba objetos
 * completos en `build`; v1 introdujo `buildIds`; v2 añadió `customParts`;
 * v3 añadió `priceOverrides`. Un v3 intacto se devuelve sin cambios.
 */
function migratePersistedState(persisted: unknown, version: number): unknown {
  if (!persisted || typeof persisted !== "object") return persisted;
  const legacy = persisted as Record<string, unknown>;

  if (version < 1) {
    // El build legado puede no ser un objeto no-array (payload corrupto):
    // idsFromBuild lo desreferenciaría, así que se trata como {}.
    const legacyBuild = asRecord(legacy.build);
    return {
      ...legacy,
      build: undefined,
      buildIds: idsFromBuild((legacyBuild ?? {}) as BuildSelection),
      customParts: {},
    };
  }
  if (version < 2) {
    // Las piezas custom no existían: nada que recuperar, pero el campo
    // debe existir para que `merge` no lo reciba undefined.
    return { ...legacy, customParts: {} };
  }
  if (version < 3) return { ...legacy, priceOverrides: {} };
  return persisted;
}

/** Devuelve `raw` si es un objeto no-array; `null` en cualquier otro caso. */
function asRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

/**
 * Claves que, asignadas como propiedad de un objeto plano, reasignan su
 * prototipo o exponen los internos de `Object` (prototype pollution).
 */
const RESERVED_IDS = new Set(["__proto__", "constructor", "prototype"]);

/** Conserva solo ids string no vacíos cuya clave sea una categoría conocida. */
function sanitizeIds(raw: unknown): BuildIds {
  const ids: BuildIds = {};
  const record = asRecord(raw);
  if (!record) return ids;
  for (const category of CATEGORY_ORDER) {
    const value = record[category];
    // Un id reservado se resuelve contra el prototipo al leerlo
    // (`customParts["__proto__"]` es `Object.prototype`, truthy), así que
    // acabaría metiendo basura en la build.
    if (typeof value === "string" && value !== "" && !RESERVED_IDS.has(value)) {
      ids[category] = value;
    }
  }
  return ids;
}

/** Formatos de caja conocidos: subconjunto cerrado de `FormFactor`. */
const CASE_FORM_FACTORS = new Set(["ATX", "mATX", "ITX"]);

/** Extractores de precio conocidos: subconjunto cerrado de `PartSource.confidence`. */
const SOURCE_CONFIDENCES = new Set([
  "json-ld",
  "open-graph",
  "microdata",
  "amazon",
  "heuristic",
  "jina",
  "manual",
  "cache",
]);

/**
 * Una pieza custom solo pasa el saneado si cumple toda la forma mínima
 * esperada: cualquier campo presente con un tipo inválido descarta la
 * pieza entera (coherente con `highlights`), porque el resto de la app
 * los consume sin revalidar. El predicado de tipo respalda el `Part` del
 * llamador (y acota `part.id` para indexar `parts`).
 */
function isValidCustomPart(part: Partial<Part>): part is Part {
  if (typeof part.id !== "string" || part.id === "") return false;
  // El id se usa como clave de `parts`: uno reservado corrompería el
  // objeto (o su prototipo), así que se descarta la pieza entera.
  if (RESERVED_IDS.has(part.id)) return false;
  if (typeof part.name !== "string") return false;
  // `0` es legítimo (`draftToPart` lo usa para el precio a mano); un
  // negativo es dato corrupto. Se descarta la pieza en vez de clampar a
  // 0: clampar reescribiría datos del usuario en silencio y enmascararía
  // la corrupción; descartar es coherente con el resto del saneado.
  if (typeof part.price !== "number" || !Number.isFinite(part.price) || part.price < 0) {
    return false;
  }
  if (typeof part.category !== "string" || !CATEGORY_ORDER.includes(part.category)) return false;
  // `brand`, `image` y `accent` son obligatorios en `Part`: sin
  // validarlos, el `as Part` del llamador no estaría respaldado y el
  // render de la pieza reventaría. `image` admite "" (clave SVG vacía =
  // la miniatura cae a la forma de la categoría).
  if (typeof part.brand !== "string" || part.brand === "") return false;
  if (typeof part.image !== "string") return false;
  if (typeof part.accent !== "string" || part.accent === "") return false;
  // `withInferredSocket` itera `highlights` y el render los une con
  // `.join(" · ")` y los pinta como hijos de React: un array vacío,
  // elementos no string o strings vacíos reventarían más abajo, así que
  // se descarta la pieza entera.
  if (
    !Array.isArray(part.highlights) ||
    part.highlights.length === 0 ||
    !part.highlights.every((h) => typeof h === "string" && h !== "")
  ) {
    return false;
  }
  // Campos opcionales que la lógica consume sin revalidar:
  // - `socket`: un truthy no string (p. ej. `123`) hace que
  //   `withInferredSocket` salte la inferencia y fluya a las
  //   comparaciones string de `cleanseSelection`.
  // - `supportedSockets`: `cooler.supportedSockets.includes(...)` en
  //   compatibility.ts lanza si no es array; un elemento no string o
  //   vacío falsea el soporte.
  // - `imageUrl`: pasa directo al render de la miniatura remota.
  if (part.socket !== undefined && (typeof part.socket !== "string" || part.socket === "")) {
    return false;
  }
  const sockets = part.supportedSockets;
  if (
    sockets !== undefined &&
    (!Array.isArray(sockets) || !sockets.every((s) => typeof s === "string" && s !== ""))
  ) {
    return false;
  }
  if (part.imageUrl !== undefined && typeof part.imageUrl !== "string") return false;
  // `released` se ordena con `localeCompare` (CategoryPicker): un valor no
  // string revienta la comparación. `draftToPart` guarda ahí la URL del
  // producto cuando la ficha no publica fecha (el alta manual usa la del
  // día), así que se aceptan las dos formas que escribe la app.
  if (
    part.released !== undefined &&
    !isValidIsoDate(part.released) &&
    !isValidHttpUrl(part.released)
  ) {
    return false;
  }
  // `currency` entra en `formatMoney`/`Intl.NumberFormat`: un código que
  // no sea ISO 4217 (3 mayúsculas) pinta un importe con basura o lanza.
  if (part.currency !== undefined && !isValidCurrency(part.currency)) return false;
  // `caseFormFactors` se consume con `.includes(...)` en compatibility.ts:
  // un no array lanza o falsea el formato, y los elementos deben ser
  // formatos conocidos.
  const formFactors = part.caseFormFactors;
  if (
    formFactors !== undefined &&
    (!Array.isArray(formFactors) || !formFactors.every((f) => CASE_FORM_FACTORS.has(f)))
  ) {
    return false;
  }
  // `source` lo pintan CategoryPicker/CategoryRail y lo enlazan
  // storeOffers/pdf, que leen `store`, `fetchedAt`, `confidence` y `url`
  // sin revalidar (`fetchedAt.slice`, `store.trim`, enlaces del PDF).
  // `url` admite "" (alta manual sin enlace); el resto debe ser http(s).
  const source = part.source;
  if (source !== undefined) {
    if (!source || typeof source !== "object" || Array.isArray(source)) return false;
    if (typeof source.store !== "string") return false;
    if (!isValidIsoDate(source.fetchedAt)) return false;
    if (!SOURCE_CONFIDENCES.has(source.confidence)) return false;
    if (typeof source.url !== "string" || (source.url !== "" && !isValidHttpUrl(source.url))) {
      return false;
    }
    if (source.priceText !== undefined && typeof source.priceText !== "string") return false;
  }
  // Campos numéricos opcionales (el Set de abajo): si están presentes deben
  // ser número finito no negativo. Un string persistido (p. ej. "170")
  // concatenaría basura en `estimateTotalDraw` ("1707555 W"), así que se
  // descarta la pieza entera, coherente con el resto del saneado.
  const NUMERIC_OPTIONAL_KEYS = new Set([
    "cores",
    "threads",
    "tdp",
    "cpuIndex",
    "cpuGameIndex",
    "vram",
    "length",
    "gpuIndex",
    "wattage",
    "maxGpuLength",
    "maxCoolerHeight",
    "tdpRating",
    "height",
  ]);
  for (const key of NUMERIC_OPTIONAL_KEYS) {
    const v = (part as Record<string, unknown>)[key];
    if (v !== undefined && !(typeof v === "number" && Number.isFinite(v) && v >= 0)) {
      return false;
    }
  }
  // Campos opcionales del comparador de precios: cualquier valor con forma
  // inválida descarta la pieza entera, coherente con el resto de opcionales.
  if (part.query !== undefined && (typeof part.query !== "string" || part.query.trim() === "")) {
    return false;
  }
  if (part.offers !== undefined) {
    if (!part.offers || typeof part.offers !== "object" || Array.isArray(part.offers)) {
      return false;
    }
    for (const [store, offer] of Object.entries(part.offers as Record<string, unknown>)) {
      if (!isStoreId(store) || !isValidStoreOffer(offer)) return false;
    }
  }
  return true;
}

/** Conserva solo piezas custom con la forma mínima de un `Part`. */
function sanitizeCustomParts(raw: unknown): CustomParts {
  const parts: CustomParts = {};
  const record = asRecord(raw);
  if (!record) return parts;
  // Claves descartadas: alimentan el aviso dev de abajo. Una pieza que
  // creó el usuario puede desaparecer al rehidratar y, sin diagnóstico,
  // es indistinguible de un bug.
  const discarded: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    const entry = asRecord(value);
    if (!entry) {
      discarded.push(key);
      continue;
    }
    const part = entry as Partial<Part>;
    if (!isValidCustomPart(part)) {
      discarded.push(key);
      continue;
    }
    // Se indexa por `part.id` (no por la clave del objeto): es lo que
    // consulta buildFromIds al resolver la selección.
    parts[part.id] = withInferredSocket(part);
  }
  // Aviso solo en dev (sin toast ni UI): el descarte es intencional,
  // pero debe poder diagnosticarse.
  if (import.meta.env.DEV && discarded.length > 0) {
    console.warn("[useBuildStore] piezas custom descartadas al hidratar:", discarded);
  }
  return parts;
}

/** Conserva solo overrides de precio numéricos, finitos y positivos. */
function sanitizePriceOverrides(raw: unknown): PriceOverrides {
  const overrides: PriceOverrides = {};
  const record = asRecord(raw);
  if (!record) return overrides;
  // Claves descartadas: mismo criterio de diagnóstico que en
  // `sanitizeCustomParts` (aviso solo en dev).
  const discarded: string[] = [];
  for (const [id, value] of Object.entries(record)) {
    // Una clave vacía o reservada corrompería el objeto al leerlo
    // (`overrides["__proto__"]` es `Object.prototype`, truthy): se
    // descartan igual que en los otros dos saneadores.
    if (id === "" || RESERVED_IDS.has(id)) {
      discarded.push(id);
      continue;
    }
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      overrides[id] = value;
    } else {
      discarded.push(id);
    }
  }
  if (import.meta.env.DEV && discarded.length > 0) {
    console.warn("[useBuildStore] priceOverrides descartados al hidratar:", discarded);
  }
  return overrides;
}

/** Clave de localStorage donde `persist` guarda el estado (también la usa ErrorBoundary). */
export const PERSIST_KEY = "pc-factory-build";

export const useBuildStore = create<BuildState>()(
  persist(
    (set, get) => ({
      build: {},
      customParts: {},
      priceOverrides: {},
      urlCache: {},
      assemblyService: false,
      openCategory: null,
      clearedParts: [],
      lastCleared: null,
      toast: null,
      catalogVersion: 0,

      // Invariante: todo mutador que cambia `build` invalida `lastCleared`,
      // para que el deshacer del vaciado nunca pise una selección más nueva
      // que la instantánea guardada (OCR p03).
      selectPart: (part) =>
        set((state) => ({
          ...selectWithCompatibility(state.build, withPrice(part, state.priceOverrides)),
          lastCleared: null,
        })),

      removePart: (category) =>
        set((state) => {
          const next: BuildSelection = { ...state.build };
          delete next[category];
          return { build: next, clearedParts: [], lastCleared: null };
        }),

      clearBuild: () =>
        set((state) => {
          // Un vaciado con piezas guarda la instantánea para el aviso de
          // deshacer; vaciar una build ya vacía no ofrece nada que recuperar.
          const hadContent =
            state.assemblyService || CATEGORY_ORDER.some((category) => !!state.build[category]);
          return {
            ...clearedBuildState(),
            lastCleared: hadContent
              ? { build: state.build, assemblyService: state.assemblyService }
              : null,
          };
        }),

      undoClearBuild: () =>
        set((state) => {
          if (!state.lastCleared) return {};
          // El snapshot se re-deriva desde sus ids con el catálogo, las
          // custom y los overrides vigentes (mismo patrón que
          // `refreshFromRepository`): si la TPU se rehidrató dentro de la
          // ventana de deshacer, restaurar los `Part` crudos dejaría precios
          // obsoletos o piezas retiradas del catálogo (OCR p03).
          const ids = idsFromBuild(state.lastCleared.build);
          const { build, clearedParts } = buildFromIds(
            ids,
            state.customParts,
            state.clearedParts,
            state.priceOverrides,
          );
          return {
            build,
            clearedParts,
            assemblyService: state.lastCleared.assemblyService,
            lastCleared: null,
          };
        }),

      dismissUndo: () => set({ lastCleared: null }),

      clearUserData: () =>
        set({
          ...clearedBuildState(),
          customParts: {},
          priceOverrides: {},
        }),

      // La categoría activa se fija directamente: el rail decide cuándo
      // alternar (pulsar la activa la cierra) y el resumen abre sin cerrar.
      setOpenCategory: (category) => set({ openCategory: category }),

      setAssemblyService: (enabled) => set({ assemblyService: enabled }),

      dismissCleared: () => set({ clearedParts: [] }),

      setToast: (toast) => set({ toast }),

      addCustomPart: (part) =>
        set((state) => ({
          ...selectWithCompatibility(state.build, withPrice(part, state.priceOverrides)),
          customParts: { ...state.customParts, [part.id]: part },
          lastCleared: null,
        })),

      deleteCustomPart: (partId) => {
        set((state) => {
          const partToDelete = state.customParts[partId];
          const customParts = { ...state.customParts };
          delete customParts[partId];

          const build: BuildSelection = { ...state.build };
          if (partToDelete) {
            for (const category of CATEGORY_ORDER) {
              if (
                build[category]?.id === partId &&
                build[category]?.category === partToDelete.category
              ) {
                delete build[category];
              }
            }
          }
          const priceOverrides = { ...state.priceOverrides };
          if (Object.hasOwn(priceOverrides, partId)) delete priceOverrides[partId];
          return { customParts, build, priceOverrides, lastCleared: null };
        });
      },

      setPartPrice: (part, price) => {
        if (!Number.isFinite(price) || price <= 0) return;
        const rounded = roundCents(price);
        // Un importe positivo puede redondear a 0 céntimos (p. ej. 0.004):
        // se descarta igual que un precio no positivo para no persistir un
        // override en 0 que `priceOverrideFor` ignoraría al recargar.
        if (rounded <= 0) return;
        set((state) => {
          const build: BuildSelection = { ...state.build };
          const current = build[part.category];
          if (current?.id === part.id) build[part.category] = { ...current, price: rounded };

          const offer = offerPrice(part);
          const custom = state.customParts[part.id];
          if (custom && offer === undefined) {
            // Sin oferta competitiva el precio vivo es el de la custom: un
            // override residual (p. ej. de cuando la pieza aún tenía oferta)
            // ganaría al nuevo precio manual vía `effectivePartPrice` al
            // recargar, así que se purga (OCR p04).
            const priceOverrides = { ...state.priceOverrides };
            if (Object.hasOwn(priceOverrides, part.id)) delete priceOverrides[part.id];
            return {
              build,
              customParts: { ...state.customParts, [part.id]: { ...custom, price: rounded } },
              priceOverrides,
              lastCleared: null,
            };
          }

          const priceOverrides = { ...state.priceOverrides };
          // El precio de referencia incluye la mejor oferta: escribir ese
          // importe no necesita override; cualquier otro manda sobre ofertas.
          // En una custom con oferta competitiva, el precio base queda como
          // dato de ficha y la corrección manual vive en `priceOverrides`.
          if (rounded === (offer ?? part.price)) delete priceOverrides[part.id];
          else priceOverrides[part.id] = rounded;
          return { build, priceOverrides, lastCleared: null };
        });
      },

      refreshFromRepository: () =>
        set((state) => {
          const ids = idsFromBuild(state.build);
          const { build, clearedParts } = buildFromIds(
            ids,
            state.customParts,
            state.clearedParts,
            state.priceOverrides,
          );
          return { build, clearedParts, catalogVersion: state.catalogVersion + 1 };
        }),

      cacheUrl: (url, entry) =>
        set((state) => {
          const now = Date.now();
          const urlCache: Record<string, UrlCacheEntry> = {};
          // Purga las expiradas: la caché es solo de sesión, pero sin
          // purgar crecería sin límite en una sesión larga. Una fecha no
          // parseable da NaN, que no pasa la comparación y también cae.
          for (const [cachedUrl, cached] of Object.entries(state.urlCache)) {
            const age = now - new Date(cached.fetchedAt).getTime();
            if (age < URL_CACHE_TTL_MS) urlCache[cachedUrl] = cached;
          }
          urlCache[url] = { ...entry, fetchedAt: new Date().toISOString() };
          // Solo el campo modificado: `set` ya fusiona el parcial, y
          // despachar `...state` era redundante (y reescribía campos
          // ajenos con la copia del momento).
          return { urlCache };
        }),

      getCachedUrl: (url): UrlCacheEntry | null => {
        const entry = get().urlCache[url];
        if (!entry) return null;
        const age = Date.now() - new Date(entry.fetchedAt).getTime();
        return age < URL_CACHE_TTL_MS ? entry : null;
      },
    }),
    {
      name: PERSIST_KEY,
      version: 3,
      // Escritura diferida: los cambios se acumulan y se vuelcan ~200 ms
      // después (arrastres, ediciones de precio seguidas). La lectura
      // sigue siendo síncrona: `persist` hidrata el store al importarlo.
      storage: createJSONStorage(() => debouncedStorage),
      migrate: migratePersistedState,
      partialize: (state) => ({
        // Solo se persisten los ids y las piezas custom (que no están en
        // el catálogo, así que no se pueden rehidratar de otro modo).
        buildIds: idsFromBuild(state.build),
        customParts: state.customParts,
        priceOverrides: state.priceOverrides,
        assemblyService: state.assemblyService,
      }),
      merge: (persisted, current) => {
        const saved = (persisted && typeof persisted === "object" ? persisted : {}) as {
          buildIds?: BuildIds;
          /** Shape legado v0: objetos completos. */
          build?: BuildSelection;
          customParts?: CustomParts;
          priceOverrides?: PriceOverrides;
          assemblyService?: boolean;
        };
        // El payload viene de localStorage y no es de fiar: se sanea antes
        // de usarlo; lo que no pasa la validación se descarta.
        const customParts = sanitizeCustomParts(saved.customParts);
        // v2 usa `buildIds`; el v0 (sin `version` guardado) se convierte
        // aquí: solo importan los ids, los datos vivos vienen del repo.
        // `??` solo salta el ausente/null: un `buildIds` corrupto (p. ej.
        // "basura" o un array) es truthy y ganaba al build legado válido,
        // y `sanitizeIds` devolvía {}. Se valida la forma de ambos
        // candidatos con `asRecord` (mismo guard que la rama v0 de
        // `migratePersistedState`): el legado solo se prueba si
        // `buildIds` no es un objeto no-array.
        const savedIds = asRecord(saved.buildIds);
        const legacyBuild = (asRecord(saved.build) ?? {}) as BuildSelection;
        const ids = sanitizeIds(savedIds ?? idsFromBuild(legacyBuild));
        const priceOverrides = sanitizePriceOverrides(saved.priceOverrides);
        const { build, clearedParts } = buildFromIds(
          ids,
          customParts,
          current.clearedParts,
          priceOverrides,
        );
        return {
          ...current,
          build,
          customParts,
          priceOverrides,
          urlCache: {},
          assemblyService: saved.assemblyService === true,
          // La caja desplegada no se persiste; se conserva el valor
          // por defecto (null) salvo que algo la abriera tras cargar.
          openCategory: current.openCategory,
          clearedParts,
        };
      },
    },
  ),
);
