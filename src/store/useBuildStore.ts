import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BuildSelection, Part, PartCategory } from "../types";
import { CATEGORY_ORDER } from "../types";
import { cleanseSelection } from "../data/compatibility";

interface BuildState {
  build: BuildSelection;
  /** Categoría cuya caja está desplegada. */
  openCategory: PartCategory | null;
  /** Piezas eliminadas por incompatibilidad (para avisar al usuario). */
  clearedParts: Part[];

  selectPart: (part: Part) => void;
  removePart: (category: PartCategory) => void;
  clearBuild: () => void;
  setOpenCategory: (category: PartCategory | null) => void;
  dismissCleared: () => void;
}

export const useBuildStore = create<BuildState>()(
  persist(
    (set) => ({
      build: {},
      openCategory: null,
      clearedParts: [],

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
        set({ build: {}, openCategory: null, clearedParts: [] }),

      setOpenCategory: (category) =>
        set((state) => ({
          openCategory:
            state.openCategory === category ? null : category,
        })),

      dismissCleared: () => set({ clearedParts: [] }),
    }),
    {
      name: "pc-factory-build",
      partialize: (state) => ({
        // Solo se persiste el id de cada pieza por categoría.
        build: CATEGORY_ORDER.reduce<BuildSelection>((acc, cat) => {
          const part = state.build[cat];
          if (part) acc[cat] = part;
          return acc;
        }, {}),
      }),
    },
  ),
);
