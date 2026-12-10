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

function customRepository(mutate: (p: Part) => Partial<Part>): (repoMod: RepoModule) => void {
  return (repoMod) => {
    const parts = CATALOG.map((p) => ({ ...p, ...mutate(p) }));
    const byId = new Map(parts.map((p) => [p.id, p]));
    repoMod.setPartRepository({
      getPartsByCategory: (category: PartCategory) => parts.filter((p) => p.category === category),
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
  expect(stored.version).toBe(3);
  expect(stored.state.buildIds).toEqual({ cpu: "cpu-ryzen5-7600" });
  expect(stored.state).not.toHaveProperty("build");
});

test("una pieza custom se persiste completa y se rehidrata", async () => {
  const { useBuildStore } = await freshStore();

  const custom: Part = {
    id: "custom-demo",
    name: "GPU de tienda",
    category: "gpu",
    brand: "coolmod.com",
    price: 1699.95,
    currency: "EUR",
    image: "",
    accent: "#76b900",
    highlights: ["coolmod.com", "specs sin verificar"],
    isCustom: true,
    source: {
      url: "https://www.coolmod.com/msi-rtx-5070-ti",
      store: "coolmod.com",
      fetchedAt: "2026-12-07T00:00:00.000Z",
      confidence: "json-ld",
    },
  };

  useBuildStore.getState().addCustomPart(custom);

  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
    version: number;
    state: { customParts: Record<string, Part>; buildIds: Record<string, string> };
  };
  // Una pieza que no está en el catálogo no se puede rehidratar por id:
  // se guarda entera.
  expect(stored.state.customParts["custom-demo"]?.name).toBe("GPU de tienda");
  expect(stored.state.buildIds.gpu).toBe("custom-demo");

  // Al recargar, el id se resuelve contra las custom antes que el catálogo.
  const reloaded = await freshStore(stored);
  const { build } = reloaded.useBuildStore.getState();
  expect(build.gpu?.id).toBe("custom-demo");
  expect(build.gpu?.price).toBe(1699.95);
  expect(build.gpu?.currency).toBe("EUR");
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
    customRepository((p) => (p.id === "cool-noctua-d15" ? { supportedSockets: ["LGA1700"] } : {})),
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
        el?.tagName === "SPAN" && content.includes("Se eliminó una pieza incompatible"),
    ),
  ).toBeInTheDocument();
});

test("rellena el socket de una pieza custom guardada antes de la deducción", async () => {
  const stored = {
    version: 2,
    state: {
      buildIds: { cpu: "custom-vieja" },
      customParts: {
        "custom-vieja": {
          id: "custom-vieja",
          name: "AMD Ryzen 7 7800X3D",
          category: "cpu",
          brand: "AMD",
          price: 320,
          image: "",
          accent: "#000",
          highlights: ["es.aliexpress.com", "añadido a mano"],
          isCustom: true,
        },
      },
    },
  };

  const { useBuildStore } = await freshStore(stored);
  const cpu = useBuildStore.getState().build.cpu;

  expect(cpu?.socket).toBe("AM5");
  expect(cpu?.highlights).toContain("AM5 · inferido");
});

test("el precio corregido de una pieza del catálogo se guarda y se rehidrata", async () => {
  const { useBuildStore } = await freshStore();
  const cpu = getPartById("cpu-ryzen7-9800x3d")!;
  useBuildStore.getState().selectPart(cpu);
  useBuildStore.getState().setPartPrice(cpu, 399.95);

  expect(useBuildStore.getState().build.cpu?.price).toBe(399.95);
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
    version: number;
    state: { priceOverrides: Record<string, number> };
  };
  expect(stored.version).toBe(3);
  expect(stored.state.priceOverrides[cpu.id]).toBe(399.95);

  const reloaded = await freshStore(stored);
  expect(reloaded.useBuildStore.getState().build.cpu?.price).toBe(399.95);
});

test("corregir el precio de una opción no seleccionada se aplica al elegirla", async () => {
  const { useBuildStore } = await freshStore();
  const cpu = getPartById("cpu-ryzen7-9800x3d")!;

  useBuildStore.getState().setPartPrice(cpu, 350);
  expect(useBuildStore.getState().build.cpu).toBeUndefined();

  useBuildStore.getState().selectPart(cpu);
  expect(useBuildStore.getState().build.cpu?.price).toBe(350);
});
