import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BuildIds, BuildSelection, Part, PartCategory } from "../types";
import { CATEGORY_ORDER } from "../types";
import { cleanseSelection } from "../data/compatibility";
import { getPartRepository } from "../data/repository";
import { inferSocket } from "../data/productUrl/specs";

/** Aviso temporal para el usuario (info/error). */
export interface ToastState {
  kind: "info" | "error";
  message: string;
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

export interface BuildState {
  build: BuildSelection;
  /** Piezas añadidas por enlace, fuera del catálogo. */
  customParts: CustomParts;
  /** Precios corregidos a mano, por id de pieza del catálogo. */
  priceOverrides: PriceOverrides;
  /** Servicio de montaje añadido al presupuesto. */
  assemblyService: boolean;
  /** Categoría cuya caja está desplegada. */
  openCategory: PartCategory | null;
  /** Piezas eliminadas por incompatibilidad (para avisar al usuario). */
  clearedParts: Part[];
  /** Cache de extracción: URL → datos leídos (válido 24 h). */
  urlCache: Record<string, UrlCacheEntry>;
  toast: ToastState | null;
  /** Se incrementa al sustituir el repositorio (hidratación TPU),
   *  para que los memo dependientes del catálogo se recalculen. */
  catalogVersion: number;

  selectPart: (part: Part) => void;
  removePart: (category: PartCategory) => void;
  clearBuild: () => void;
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

/** Aplica el precio corregido a una pieza del catálogo, si lo tiene. */
function withPrice(part: Part, priceOverrides: PriceOverrides): Part {
  const override = priceOverrides[part.id];
  return override === undefined || override === part.price ? part : { ...part, price: override };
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
): Pick<BuildState, "build" | "clearedParts" | "openCategory"> {
  const withPart: BuildSelection = { ...build, [part.category]: part };
  const { cleaned, cleared } = cleanseSelection(withPart);
  return { build: cleaned, clearedParts: cleared, openCategory: null };
}

/**
 * Migración de payloads versionados.
 *
 * - v0 (sin `version`): guardaba objetos completos en `build`.
 * - v1: `buildIds`, sin piezas custom.
 * - v2: añade `customParts`.
 */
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

/**
 * Saneado del payload persistido: lo que hay en localStorage no es de
 * fiar (edición a mano, versiones viejas, almacenamiento corrupto), así
 * que no se confía en su forma: se conserva solo lo que pasa la validación
 * y el resto se descarta sin lanzar errores.
 */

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

/** Conserva solo piezas custom con la forma mínima de un `Part`. */
function sanitizeCustomParts(raw: unknown): CustomParts {
  const parts: CustomParts = {};
  const record = asRecord(raw);
  if (!record) return parts;
  for (const value of Object.values(record)) {
    const entry = asRecord(value);
    if (!entry) continue;
    const part = entry as Partial<Part>;
    if (typeof part.id !== "string" || part.id === "") continue;
    // El id se usa como clave de `parts`: uno reservado corrompería el
    // objeto (o su prototipo), así que se descarta la pieza entera.
    if (RESERVED_IDS.has(part.id)) continue;
    if (typeof part.name !== "string") continue;
    if (typeof part.price !== "number" || !Number.isFinite(part.price)) continue;
    if (typeof part.category !== "string" || !CATEGORY_ORDER.includes(part.category)) continue;
    // `brand`, `image` y `accent` son obligatorios en `Part`: sin
    // validarlos, el `as Part` de abajo no estaría respaldado y el render
    // de la pieza reventaría. `image` admite "" (clave SVG vacía = la
    // miniatura cae a la forma de la categoría).
    if (typeof part.brand !== "string" || part.brand === "") continue;
    if (typeof part.image !== "string") continue;
    if (typeof part.accent !== "string" || part.accent === "") continue;
    // `withInferredSocket` itera `highlights` y el render los une con
    // `.join(" · ")` y los pinta como hijos de React: un array vacío,
    // elementos no string o strings vacíos reventarían más abajo, así que
    // se descarta la pieza entera.
    if (
      !Array.isArray(part.highlights) ||
      part.highlights.length === 0 ||
      !part.highlights.every((h) => typeof h === "string" && h !== "")
    ) {
      continue;
    }
    // Se indexa por `part.id` (no por la clave del objeto): es lo que
    // consulta buildFromIds al resolver la selección.
    parts[part.id] = withInferredSocket(part as Part);
  }
  return parts;
}

/** Conserva solo overrides de precio numéricos, finitos y positivos. */
function sanitizePriceOverrides(raw: unknown): PriceOverrides {
  const overrides: PriceOverrides = {};
  const record = asRecord(raw);
  if (!record) return overrides;
  for (const [id, value] of Object.entries(record)) {
    // Una clave vacía o reservada corrompería el objeto al leerlo
    // (`overrides["__proto__"]` es `Object.prototype`, truthy): se
    // descartan igual que en los otros dos saneadores.
    if (id === "" || RESERVED_IDS.has(id)) continue;
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      overrides[id] = value;
    }
  }
  return overrides;
}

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
      toast: null,
      catalogVersion: 0,

      selectPart: (part) =>
        set((state) => selectWithCompatibility(state.build, withPrice(part, state.priceOverrides))),

      removePart: (category) =>
        set((state) => {
          const next: BuildSelection = { ...state.build };
          delete next[category];
          return { build: next, clearedParts: [] };
        }),

      clearBuild: () =>
        set({
          build: {},
          assemblyService: false,
          openCategory: null,
          clearedParts: [],
        }),

      clearUserData: () =>
        set({
          build: {},
          customParts: {},
          priceOverrides: {},
          assemblyService: false,
          openCategory: null,
          clearedParts: [],
        }),

      setOpenCategory: (category) =>
        set((state) => ({
          openCategory: state.openCategory === category ? null : category,
        })),

      setAssemblyService: (enabled) => set({ assemblyService: enabled }),

      dismissCleared: () => set({ clearedParts: [] }),

      setToast: (toast) => set({ toast }),

      addCustomPart: (part) =>
        set((state) => ({
          ...selectWithCompatibility(state.build, part),
          customParts: { ...state.customParts, [part.id]: part },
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
          return { customParts, build };
        });
      },

      setPartPrice: (part, price) => {
        if (!Number.isFinite(price) || price <= 0) return;
        const rounded = Math.round(price * 100) / 100;
        set((state) => {
          const build: BuildSelection = { ...state.build };
          const current = build[part.category];
          if (current?.id === part.id) build[part.category] = { ...current, price: rounded };

          const custom = state.customParts[part.id];
          if (custom) {
            return {
              build,
              customParts: { ...state.customParts, [part.id]: { ...custom, price: rounded } },
            };
          }

          const priceOverrides = { ...state.priceOverrides };
          if (rounded === part.price) delete priceOverrides[part.id];
          else priceOverrides[part.id] = rounded;
          return { build, priceOverrides };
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
        set((state) => ({
          ...state,
          urlCache: {
            ...state.urlCache,
            [url]: { ...entry, fetchedAt: new Date().toISOString() },
          },
        })),

      getCachedUrl: (url): UrlCacheEntry | null => {
        const entry = get().urlCache[url];
        if (!entry) return null;
        const age = Date.now() - new Date(entry.fetchedAt).getTime();
        return age < 24 * 60 * 60 * 1000 ? entry : null;
      },
    }),
    {
      name: "pc-factory-build",
      version: 3,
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
        // Mismo guard que la rama v0 de `migratePersistedState`: un array
        // (u otro valor no-objeto) se trata como {}; se reutiliza
        // `asRecord` para que ambos caminos acepten lo mismo.
        const legacyBuild = (asRecord(saved.build) ?? {}) as BuildSelection;
        const ids = sanitizeIds(saved.buildIds ?? idsFromBuild(legacyBuild));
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
