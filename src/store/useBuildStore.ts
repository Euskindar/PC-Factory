import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  BuildIds,
  BuildSelection,
  Part,
  PartCategory,
} from "../types";
import { CATEGORY_ORDER } from "../types";
import { cleanseSelection } from "../data/compatibility";
import { getPartRepository } from "../data/repository";

/** Aviso temporal para el usuario (info/error). */
export interface ToastState {
  kind: "info" | "error";
  message: string;
}

/** Piezas añadidas por enlace, indexadas por id. */
export type CustomParts = Record<string, Part>;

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
  /** Servicio de montaje añadido al presupuesto. */
  assemblyService: boolean;
  /** Categoría cuya caja está desplegada. */
  openCategory: PartCategory | null;
  /** Piezas eliminadas por incompatibilidad (para avisar al usuario). */
  clearedParts: Part[];
  /** Cache de extracción: URL → datos leídos (válido 24 h). */
  urlCache: Record<string, UrlCacheEntry>;
  toast: ToastState | null;

  selectPart: (part: Part) => void;
  removePart: (category: PartCategory) => void;
  clearBuild: () => void;
  setOpenCategory: (category: PartCategory | null) => void;
  setAssemblyService: (enabled: boolean) => void;
  dismissCleared: () => void;
  setToast: (toast: ToastState | null) => void;
  /** Añade (o reemplaza) una pieza traída por enlace y la selecciona. */
  addCustomPart: (part: Part) => void;
  /** Borra una pieza custom del catálogo personal y de la build. */
  deleteCustomPart: (partId: string) => void;
  /** Re-resuelve la selección actual contra el repositorio activo (tras cargar TPU/API). */
  refreshFromRepository: () => void;
  /** Guarda un resultado de extracción en la caché de 24 h. */
  cacheUrl: (url: string, entry: Omit<UrlCacheEntry, "fetchedAt">) => void;
  /** Devuelve la entrada cacheada si existe y no ha expirado. */
  getCachedUrl: (url: string) => UrlCacheEntry | null;
}

/**
 * Resuelve una selección a partir de ids: primero busca en las piezas
 * custom persistidas y, si no, en el repositorio activo.
 */
function buildFromIds(
  ids: BuildIds,
  customParts: CustomParts,
  clearedParts: Part[] = [],
): Pick<BuildState, "build" | "clearedParts"> {
  const repo = getPartRepository();
  const build: BuildSelection = {};
  for (const category of CATEGORY_ORDER) {
    const id = ids[category];
    if (!id) continue;
    const part = customParts[id] ?? repo.getPartById(id);
    // Id desconocido (pieza retirada del catálogo): slot vacío, sin crash.
    if (part) build[category] = part;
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
function migratePersistedState(persisted: unknown, version: number): unknown {
  if (!persisted || typeof persisted !== "object") return persisted;
  const legacy = persisted as Record<string, unknown>;

  if (version < 1) {
    return {
      ...legacy,
      build: undefined,
      buildIds: idsFromBuild(legacy.build as BuildSelection),
      customParts: {},
    };
  }
  if (version < 2) {
    // Las piezas custom no existían: nada que recuperar, pero el campo
    // debe existir para que `merge` no lo reciba undefined.
    return { ...legacy, customParts: {} };
  }
  return persisted;
}

export const useBuildStore = create<BuildState>()(
  persist(
    (set, get) => ({
      build: {},
      customParts: {},
      urlCache: {},
      assemblyService: false,
      openCategory: null,
      clearedParts: [],
      toast: null,

      selectPart: (part) =>
        set((state) => selectWithCompatibility(state.build, part)),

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

      setOpenCategory: (category) =>
        set((state) => ({
          openCategory:
            state.openCategory === category ? null : category,
        })),

      setAssemblyService: (enabled) =>
        set({ assemblyService: enabled }),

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

      refreshFromRepository: () =>
        set((state) => {
          const ids = idsFromBuild(state.build);
          const { build, clearedParts } = buildFromIds(
            ids,
            state.customParts,
            state.clearedParts,
          );
          return { build, clearedParts };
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
      version: 2,
      migrate: migratePersistedState,
      partialize: (state) => ({
        // Solo se persisten los ids y las piezas custom (que no están en
        // el catálogo, así que no se pueden rehidratar de otro modo).
        buildIds: idsFromBuild(state.build),
        customParts: state.customParts,
        assemblyService: state.assemblyService,
      }),
      merge: (persisted, current) => {
        const saved = (
          persisted && typeof persisted === "object"
            ? persisted
            : {}
        ) as {
          buildIds?: BuildIds;
          /** Shape legado v0: objetos completos. */
          build?: BuildSelection;
          customParts?: CustomParts;
          assemblyService?: boolean;
        };
        // v2 usa `buildIds`; el v0 (sin `version` guardado) se convierte
        // aquí: solo importan los ids, los datos vivos vienen del repo.
        const customParts = saved.customParts ?? {};
        const ids =
          saved.buildIds ??
          (saved.build ? idsFromBuild(saved.build) : {});
        const { build, clearedParts } = buildFromIds(
          ids,
          customParts,
          current.clearedParts,
        );
        return {
          ...current,
          build,
          customParts,
          urlCache: {},
          assemblyService: saved.assemblyService ?? false,
          // La caja desplegada no se persiste; se conserva el valor
          // por defecto (null) salvo que algo la abriera tras cargar.
          openCategory: current.openCategory,
          clearedParts,
        };
      },
    },
  ),
);
