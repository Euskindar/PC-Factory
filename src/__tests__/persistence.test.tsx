import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { test, expect, vi } from "vitest";
import type { ComponentType } from "react";
import { CATALOG, getPartById } from "../data/catalog";
import type { Part, PartCategory } from "../types";

/**
 * Pruebas de la capa de persistencia:
 * - localStorage solo guarda ids (`buildIds`), nunca objetos completos.
 * - La rehidratación resuelve siempre desde el repositorio activo
 *   (catálogo local hoy; mañana, API con base de datos actualizada).
 * - Los ids desconocidos se descartan; el formato legado migra a ids;
 *   una build guardada que queda incompatible se limpia con aviso.
 *
 * `freshStore` reinicia los módulos con el payload de localStorage que
 * se quiera simular, de modo que la rehidratación ocurre al importar
 * el store (el persist de zustand hidrata de forma síncrona). App se
 * importa también después del reset: si se importara antes, quedaría
 * unido a otra instancia del store.
 */

const STORAGE_KEY = "pc-factory-build";

import type * as RepoModuleTypes from "../data/repository";
import type * as StoreModuleTypes from "../store/useBuildStore";

type RepoModule = typeof RepoModuleTypes;
type StoreModule = typeof StoreModuleTypes;

interface FreshStoreResult extends RepoModule, StoreModule {
  App: ComponentType;
}

async function freshStore(
  storagePayload?: unknown,
  beforeStoreImport?: (repoMod: RepoModule) => void | Promise<void>,
): Promise<FreshStoreResult> {
  localStorage.clear();
  if (storagePayload !== undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storagePayload));
  }
  vi.resetModules();
  const repoMod = await import("../data/repository");
  if (beforeStoreImport) await beforeStoreImport(repoMod);
  const storeMod = await import("../store/useBuildStore");
  const appMod = await import("../App");
  return {
    ...repoMod,
    ...storeMod,
    App: appMod.default,
  };
}

function customRepository(
  mutate: (p: Part) => Partial<Part>,
): (repoMod: RepoModule) => void {
  return (repoMod) => {
    const parts = CATALOG.map((p) => ({ ...p, ...mutate(p) }));
    const byId = new Map(parts.map((p) => [p.id, p]));
    repoMod.setPartRepository({
      getPartsByCategory: (category: PartCategory) =>
        parts.filter((p) => p.category === category),
      getPartById: (id: string) => byId.get(id),
    });
  };
}

test("rehidrata la build guardada por ids con datos del repositorio actual", async () => {
  const { useBuildStore } = await freshStore({
    state: { buildIds: { cpu: "cpu-ryzen7-9800x3d", psu: "psu-rm1000x" } },
    version: 1,
  });

  const { build } = useBuildStore.getState();
  expect(build.cpu?.id).toBe("cpu-ryzen7-9800x3d");
  expect(build.cpu?.name).toBe("AMD Ryzen 7 9800X3D");
  expect(build.psu?.name).toBe("Corsair RM1000x");
  expect(Object.keys(build)).toHaveLength(2);
});

test("los datos viejos no sobreviven: gana el repositorio (precio cambiado)", async () => {
  const { useBuildStore } = await freshStore(
    { state: { buildIds: { psu: "psu-rm1000x" } }, version: 1 },
    customRepository((p) => (p.id === "psu-rm1000x" ? { price: 250 } : {})),
  );

  expect(useBuildStore.getState().build.psu?.price).toBe(250);
});

test("los ids desconocidos dejan el slot vacío sin romper la build", async () => {
  const { useBuildStore } = await freshStore({
    state: { buildIds: { cpu: "cpu-ya-no-existe", psu: "psu-rm1000x" } },
    version: 1,
  });

  const { build } = useBuildStore.getState();
  expect(build.cpu).toBeUndefined();
  expect(build.psu?.name).toBe("Corsair RM1000x");
});

test("migra el formato legado (objetos completos) a ids usando el catálogo", async () => {
  const { useBuildStore } = await freshStore({
    // Shape v0: sin `version`, `build` con objetos (posiblemente stale).
    state: {
      build: {
        cpu: {
          id: "cpu-ryzen7-9800x3d",
          name: "Nombre antiguo stale",
          price: 999,
          category: "cpu",
        },
      },
    },
  });

  const { build } = useBuildStore.getState();
  // La pieza se resuelve del repositorio, no del objeto guardado.
  expect(build.cpu?.name).toBe("AMD Ryzen 7 9800X3D");
  expect(build.cpu?.price).toBe(479);
});

test("solo persiste ids, nunca objetos completos", async () => {
  const { useBuildStore } = await freshStore();

  const cpu = getPartById("cpu-ryzen5-7600");
  expect(cpu).toBeDefined();
  useBuildStore.getState().selectPart(cpu!);

  const storedRaw = localStorage.getItem(STORAGE_KEY);
  expect(storedRaw).not.toBeNull();
  const stored = JSON.parse(storedRaw!) as {
    version: number;
    state: { buildIds: Record<string, string>; build?: unknown };
  };
  expect(stored.version).toBe(1);
  expect(stored.state.buildIds).toEqual({ cpu: "cpu-ryzen5-7600" });
  expect(stored.state).not.toHaveProperty("build");
});

test("una build guardada que queda incompatible se limpia y avisa", async () => {
  const { useBuildStore, App } = await freshStore(
    {
      state: {
        buildIds: {
          cpu: "cpu-ryzen7-9800x3d",
          cooler: "cool-noctua-d15",
        },
      },
      version: 1,
    },
    // El catálogo "actual" quitó AM5 del NH-D15: la combinación
    // guardada ya no es válida al rehidratar.
    customRepository((p) =>
      p.id === "cool-noctua-d15" ? { supportedSockets: ["LGA1700"] } : {},
    ),
  );

  const { build, clearedParts } = useBuildStore.getState();
  // cleanseSelection elimina, en orden de cajas, la primera pieza que
  // no encaja con el estado ya limpiado: la CPU (AM5) choca con el
  // cooler; al iterar, cuando se revisa el cooler, la CPU ya no está.
  expect(build.cpu).toBeUndefined();
  expect(build.cooler?.id).toBe("cool-noctua-d15");
  expect(clearedParts.map((p) => p.id)).toEqual(["cpu-ryzen7-9800x3d"]);

  // El toast avisa de la limpieza aplicada (singular, gramática correcta).
  render(<App />);
  expect(
    screen.getByText(
      (content, el) =>
        el?.tagName === "SPAN" &&
        content.includes("Se eliminó una pieza incompatible"),
    ),
  ).toBeInTheDocument();
});
