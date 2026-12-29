import { render, screen } from "@testing-library/react";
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
 *
 * Las escrituras a localStorage van debounced (`debouncedStorage`): los
 * tests que lean el almacenamiento llaman a `flush` (devuelto por
 * `freshStore`, de la misma instancia del store) para forzar la escritura
 * sin esperar al timer.
 */

const STORAGE_KEY = "pc-factory-build";

import type * as RepoModuleTypes from "../data/repository";
import type * as StoreModuleTypes from "../store/useBuildStore";
import type * as StorageModuleTypes from "../store/debouncedStorage";

type RepoModule = typeof RepoModuleTypes;
type StoreModule = typeof StoreModuleTypes;
type StorageModule = typeof StorageModuleTypes;

interface FreshStoreResult extends RepoModule, StoreModule, StorageModule {
  App: ComponentType;
}

async function freshStore(
  storagePayload?: unknown,
  beforeStoreImport?: (repoMod: RepoModule) => void | Promise<void>,
): Promise<FreshStoreResult> {
  vi.resetModules();
  // Importar debouncedStorage ANTES de sembrar localStorage: avanza el
  // contador de instancia global, así los timers pendientes del test
  // anterior (aún no obsoletos) descartan su escritura en vez de volcar
  // payload viejo encima del recién sembrado durante los `await` previos
  // a la importación del store (flake en CI).
  await import("../store/debouncedStorage");
  localStorage.clear();
  if (storagePayload !== undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storagePayload));
  }
  const repoMod = await import("../data/repository");
  if (beforeStoreImport) await beforeStoreImport(repoMod);
  const storeMod = await import("../store/useBuildStore");
  const appMod = await import("../App");
  // Misma copia que acaba de importarse: su `flush` vuelca la escritura
  // pendiente de este store.
  const storageMod = await import("../store/debouncedStorage");
  return {
    ...repoMod,
    ...storeMod,
    ...storageMod,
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
  // El catálogo actual trae una oferta verificada (419,99 €) que manda sobre
  // el precio base; el 999 del objeto legado no sobrevive.
  expect(build.cpu?.price).toBe(419.99);
});

test("solo persiste ids, nunca objetos completos", async () => {
  const { useBuildStore, flush } = await freshStore();

  const cpu = getPartById("cpu-ryzen5-7600");
  expect(cpu).toBeDefined();
  useBuildStore.getState().selectPart(cpu!);

  flush();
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
  const { useBuildStore, flush } = await freshStore();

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

  flush();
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
  const { useBuildStore, flush } = await freshStore();
  const cpu = getPartById("cpu-ryzen7-9800x3d")!;
  useBuildStore.getState().selectPart(cpu);
  useBuildStore.getState().setPartPrice(cpu, 399.95);

  expect(useBuildStore.getState().build.cpu?.price).toBe(399.95);
  flush();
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

test("un precio positivo que redondea a 0 céntimos se descarta", async () => {
  const { useBuildStore, flush } = await freshStore();
  const cpu = getPartById("cpu-ryzen7-9800x3d")!;
  useBuildStore.getState().selectPart(cpu);
  const original = useBuildStore.getState().build.cpu?.price;
  useBuildStore.getState().setPartPrice(cpu, 0.004);

  expect(useBuildStore.getState().priceOverrides[cpu.id]).toBeUndefined();
  expect(useBuildStore.getState().build.cpu?.price).toBe(original);
  flush();
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
    state: { priceOverrides: Record<string, number> };
  };
  expect(stored.state.priceOverrides[cpu.id]).toBeUndefined();
});

/** Repositorio de prueba con ofertas multi-tienda en el Ryzen 7 9800X3D. */
function offersRepository(): (repoMod: RepoModule) => void {
  return customRepository((p) =>
    p.id === "cpu-ryzen7-9800x3d"
      ? {
          offers: {
            pccomponentes: {
              price: 399,
              url: "https://www.pccomponentes.com/procesador-amd-ryzen-7-9800x3d",
              checkedAt: "2026-12-19T10:00:00.000Z",
              source: "manual",
            },
            amazon: { price: 389 },
          },
        }
      : {},
  );
}

test("una pieza con ofertas se hidrata con la más barata y el override manda sobre ella", async () => {
  const base = {
    version: 3,
    state: { buildIds: { cpu: "cpu-ryzen7-9800x3d" } },
  };
  const first = await freshStore(base, offersRepository());
  expect(first.useBuildStore.getState().build.cpu?.price).toBe(389);

  const part = first.getPartRepository().getPartById("cpu-ryzen7-9800x3d")!;
  expect(part.offers?.amazon?.price).toBe(389);
  // El precio base del catálogo no se reescribe con la oferta.
  expect(part.price).toBe(479);

  // Editar al precio de la mejor oferta no crea override.
  first.useBuildStore.getState().setPartPrice(part, 389);
  expect(first.useBuildStore.getState().priceOverrides[part.id]).toBeUndefined();
  expect(first.useBuildStore.getState().build.cpu?.price).toBe(389);

  // Cualquier otro importe (aunque sea el de otra tienda) es override manual.
  first.useBuildStore.getState().setPartPrice(part, 399);
  expect(first.useBuildStore.getState().priceOverrides[part.id]).toBe(399);
  expect(first.useBuildStore.getState().build.cpu?.price).toBe(399);

  first.flush();
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
    version: number;
    state: { buildIds: Record<string, string>; priceOverrides: Record<string, number> };
  };
  expect(stored.version).toBe(3);
  expect(stored.state.priceOverrides[part.id]).toBe(399);

  // Al recargar, el override sigue por encima de la oferta.
  const reloaded = await freshStore(stored, offersRepository());
  expect(reloaded.useBuildStore.getState().build.cpu?.price).toBe(399);

  // Volver al precio de referencia elimina el override.
  reloaded.useBuildStore.getState().setPartPrice(
    reloaded.getPartRepository().getPartById("cpu-ryzen7-9800x3d")!,
    389,
  );
  expect(reloaded.useBuildStore.getState().priceOverrides[part.id]).toBeUndefined();
  expect(reloaded.useBuildStore.getState().build.cpu?.price).toBe(389);
});

test("el override de una pieza con ofertas no seleccionada se aplica al elegirla", async () => {
  const { useBuildStore, getPartRepository } = await freshStore(undefined, offersRepository());
  const part = getPartRepository().getPartById("cpu-ryzen7-9800x3d")!;

  useBuildStore.getState().setPartPrice(part, 350);
  expect(useBuildStore.getState().build.cpu).toBeUndefined();

  useBuildStore.getState().selectPart(part);
  expect(useBuildStore.getState().build.cpu?.price).toBe(350);
});

test("una pieza custom con ofertas editada a mano usa override sin tocar su precio base", async () => {
  const payload = {
    version: 3,
    state: {
      buildIds: { cpu: "custom-oferta" },
      customParts: {
        "custom-oferta": {
          id: "custom-oferta",
          name: "Ryzen 5 5600 de tienda",
          category: "cpu",
          brand: "AMD",
          price: 500,
          image: "",
          accent: "#000000",
          highlights: ["AM4"],
          isCustom: true,
          offers: { amazon: { price: 450 } },
        },
      },
    },
  };
  const first = await freshStore(payload);
  const { useBuildStore, flush } = first;
  const custom = useBuildStore.getState().customParts["custom-oferta"];

  expect(useBuildStore.getState().build.cpu?.price).toBe(450);

  // Un importe distinto de la oferta es override manual; el precio base de
  // la pieza custom no se reescribe.
  useBuildStore.getState().setPartPrice(custom, 470);
  expect(useBuildStore.getState().priceOverrides["custom-oferta"]).toBe(470);
  expect(useBuildStore.getState().build.cpu?.price).toBe(470);
  expect(useBuildStore.getState().customParts["custom-oferta"].price).toBe(500);

  flush();
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
    version: number;
    state: { priceOverrides: Record<string, number> };
  };
  expect(stored.version).toBe(3);
  expect(stored.state.priceOverrides["custom-oferta"]).toBe(470);

  // Al recargar, el override sigue ganando; volver a la oferta lo elimina.
  const reloaded = await freshStore(stored);
  expect(reloaded.useBuildStore.getState().build.cpu?.price).toBe(470);
  reloaded.useBuildStore.getState().setPartPrice(
    reloaded.useBuildStore.getState().customParts["custom-oferta"],
    450,
  );
  expect(reloaded.useBuildStore.getState().priceOverrides["custom-oferta"]).toBeUndefined();
  expect(reloaded.useBuildStore.getState().build.cpu?.price).toBe(450);

  // Borrar la pieza se lleva también su override.
  reloaded.useBuildStore.getState().setPartPrice(
    reloaded.useBuildStore.getState().customParts["custom-oferta"],
    470,
  );
  reloaded.useBuildStore.getState().deleteCustomPart("custom-oferta");
  expect(reloaded.useBuildStore.getState().priceOverrides["custom-oferta"]).toBeUndefined();
});
