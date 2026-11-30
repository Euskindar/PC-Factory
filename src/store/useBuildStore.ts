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

interface BuildState {
  build: BuildSelection;
  /** Servicio de montaje añadido al presupuesto. */
  assemblyService: boolean;
  /** Categoría cuya caja está desplegada. */
  openCategory: PartCategory | null;
  /** Piezas eliminadas por incompatibilidad (para avisar al usuario). */
  clearedParts: Part[];
  toast: ToastState | null;

  selectPart: (part: Part) => void;
  removePart: (category: PartCategory) => void;
  clearBuild: () => void;
  setOpenCategory: (category: PartCategory | null) => void;
  setAssemblyService: (enabled: boolean) => void;
  dismissCleared: () => void;
  setToast: (toast: ToastState | null) => void;
  /** Re-resuelve la selección actual contra el repositorio activo (tras cargar TPU/API). */
  refreshFromRepository: () => void;
}

/** Resuelve una selección a partir de ids, siempre con datos del repositorio. */
function buildFromIds(
  ids: BuildIds,
  clearedParts: Part[] = [],
): Pick<BuildState, "build" | "clearedParts"> {
  const repo = getPartRepository();
  const build: BuildSelection = {};
  for (const category of CATEGORY_ORDER) {
    const id = ids[category];
    if (!id) continue;
    const part = repo.getPartById(id);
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

/**
 * Migración de payloads versionados (p. ej. v1 → v2 cuando el formato
 * evolucione). Nótese que zustand solo la invoca cuando el estado
 * guardado TIENE un campo `version` numérico distinto; el formato
 * legado v0 (sin `version`) se convierte en `merge`.
 */
function migratePersistedState(persisted: unknown): unknown {
  if (
    persisted &&
    typeof persisted === "object" &&
    "build" in persisted &&
    !("buildIds" in persisted)
  ) {
    const legacy = persisted as Record<string, unknown>;
    return {
      ...legacy,
      build: undefined,
      buildIds: idsFromBuild(legacy.build as BuildSelection),
    };
  }
  return persisted;
}

export const useBuildStore = create<BuildState>()(
  persist(
    (set) => ({
      build: {},
      assemblyService: false,
      openCategory: null,
      clearedParts: [],
      toast: null,

      selectPart: (part) =>
        set((state) => {
          const withPart: BuildSelection = {
            ...state.build,
            [part.category]: part,
          };
          const { cleaned, cleared } = cleanseSelection(withPart);
          return {
            build: cleaned,
            openCategory: null,
            clearedParts: cleared,
          };
        }),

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

      refreshFromRepository: () =>
        set((state) => {
          const ids = idsFromBuild(state.build);
          const { build, clearedParts } = buildFromIds(ids, state.clearedParts);
          return { build, clearedParts };
        }),
    }),
    {
      name: "pc-factory-build",
      version: 1,
      migrate: migratePersistedState,
      partialize: (state) => ({
        // Solo se persisten los ids; los objetos los resuelve
        // `merge` a partir del repositorio activo.
        buildIds: idsFromBuild(state.build),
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
          assemblyService?: boolean;
        };
        // v1 usa `buildIds`; el v0 (sin `version` guardado) se convierte
        // aquí: solo importan los ids, los datos vivos vienen del repo.
        const ids =
          saved.buildIds ??
          (saved.build ? idsFromBuild(saved.build) : {});
        const { build, clearedParts } = buildFromIds(ids, current.clearedParts);
        return {
          ...current,
          build,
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
