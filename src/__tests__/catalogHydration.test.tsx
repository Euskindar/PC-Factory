import { screen, act } from "@testing-library/react";
import { test, expect, afterEach, vi } from "vitest";
import { CATALOG, getPartById } from "../data/catalog";
import type { Part } from "../types";
import type * as RepoModuleTypes from "../data/repository";
import type * as StoreModuleTypes from "../store/useBuildStore";
import type * as StorageModuleTypes from "../store/debouncedStorage";

/**
 * Pruebas de la hidratación del catálogo (perf #3: render-first):
 * - `main.tsx` pinta de inmediato con el catálogo local; TPU se hidrata
 *   en background y, al terminar, se re-resuelve la selección.
 * - `refreshFromRepository()` re-resuelve los ids contra el repositorio
 *   activo, conserva las piezas custom y los precios editados.
 * - `catalogVersion` se incrementa en cada refresh (invalida los memo del
 *   catálogo) y nunca se persiste.
 */

const STORAGE_KEY = "pc-factory-build";

type RepoModule = typeof RepoModuleTypes;
type StoreModule = typeof StoreModuleTypes;
type StorageModule = typeof StorageModuleTypes;

interface FreshStoreResult extends RepoModule, StoreModule, StorageModule {}

/** Mock controlado de la carga TPU: cada llamada deja sus resolve/reject
 *  accesibles para resolverla en el momento que decida cada test.
 *  vi.hoisted: la factoría de vi.mock se evalúa antes del código del test. */
const tpuCtl = vi.hoisted(() => ({
  resolve: null as null | ((value: unknown) => void),
  reject: null as null | ((error: unknown) => void),
}));

vi.mock("../data/tpu", () => ({
  initTpuRepository: () =>
    new Promise((resolve, reject) => {
      tpuCtl.resolve = resolve;
      tpuCtl.reject = reject;
    }),
}));

async function freshStore(storagePayload?: unknown): Promise<FreshStoreResult> {
  vi.resetModules();
  // Igual que en persistence.test.tsx: debouncedStorage se importa antes
  // de sembrar para invalidar los timers pendientes del test anterior.
  await import("../store/debouncedStorage");
  localStorage.clear();
  if (storagePayload !== undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storagePayload));
  }
  const repoMod = await import("../data/repository");
  const storeMod = await import("../store/useBuildStore");
  // Misma copia que acaba de importarse: su `flush` vuelca la escritura
  // pendiente de este store.
  const storageMod = await import("../store/debouncedStorage");
  return { ...repoMod, ...storeMod, ...storageMod };
}

const CUSTOM_GPU: Part = {
  id: "custom-demo",
  name: "GPU de tienda",
  category: "gpu",
  brand: "coolmod.com",
  price: 1699.95,
  currency: "EUR",
  image: "",
  accent: "#76b900",
  highlights: ["coolmod.com"],
  isCustom: true,
  source: {
    url: "https://www.coolmod.com/msi-rtx-5070-ti",
    store: "coolmod.com",
    fetchedAt: "2026-12-07T00:00:00.000Z",
    confidence: "json-ld",
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.body.innerHTML = "";
});

test("catalogVersion arranca a 0 y no se persiste", async () => {
  const { useBuildStore, flush } = await freshStore();
  expect(useBuildStore.getState().catalogVersion).toBe(0);

  useBuildStore.getState().selectPart(getPartById("cpu-ryzen5-7600")!);

  flush();
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
    state: Record<string, unknown>;
  };
  expect(stored.state).not.toHaveProperty("catalogVersion");
});

test("cada refresh incrementa catalogVersion para invalidar los memo", async () => {
  const { useBuildStore } = await freshStore();
  useBuildStore.getState().refreshFromRepository();
  expect(useBuildStore.getState().catalogVersion).toBe(1);
  useBuildStore.getState().refreshFromRepository();
  expect(useBuildStore.getState().catalogVersion).toBe(2);
});

test("refresh re-resuelve los ids contra el repositorio nuevo", async () => {
  const { useBuildStore, setPartRepository } = await freshStore({
    state: { buildIds: { cpu: "cpu-ryzen7-9800x3d" } },
    version: 3,
  });
  expect(useBuildStore.getState().build.cpu?.price).toBe(419.99);

  const updated = (part: Part): Part =>
    part.id === "cpu-ryzen7-9800x3d"
      ? { ...part, price: 519, name: "Ryzen 7 (nuevo lote)", offers: undefined }
      : part;
  const byId = new Map(CATALOG.map((p) => [p.id, p]));
  setPartRepository({
    getPartsByCategory: (category) => CATALOG.filter((p) => p.category === category).map(updated),
    getPartById: (id) => {
      const part = byId.get(id);
      return part ? updated(part) : undefined;
    },
  });

  useBuildStore.getState().refreshFromRepository();

  const { build } = useBuildStore.getState();
  expect(build.cpu?.price).toBe(519);
  expect(build.cpu?.name).toBe("Ryzen 7 (nuevo lote)");
});

test("refresh conserva las piezas custom aunque el repositorio las ignore", async () => {
  const { useBuildStore, setPartRepository } = await freshStore();
  useBuildStore.getState().addCustomPart(CUSTOM_GPU);

  setPartRepository({ getPartsByCategory: () => [], getPartById: () => undefined });
  useBuildStore.getState().refreshFromRepository();

  expect(useBuildStore.getState().build.gpu?.id).toBe("custom-demo");
  expect(useBuildStore.getState().build.gpu?.price).toBe(1699.95);
});

test("refresh mantiene el precio editado por encima del del repositorio", async () => {
  const { useBuildStore, setPartRepository } = await freshStore({
    state: { buildIds: { cpu: "cpu-ryzen7-9800x3d" } },
    version: 3,
  });
  useBuildStore.getState().setPartPrice(getPartById("cpu-ryzen7-9800x3d")!, 399.95);
  expect(useBuildStore.getState().build.cpu?.price).toBe(399.95);

  const byId = getPartById;
  setPartRepository({
    getPartsByCategory: () => [],
    getPartById: (id) => {
      const part = byId(id);
      return part ? { ...part, price: 549 } : undefined;
    },
  });

  useBuildStore.getState().refreshFromRepository();

  // El repositorio dice 549, pero el override del usuario manda.
  expect(useBuildStore.getState().build.cpu?.price).toBe(399.95);
});

test("main pinta con el catálogo local antes de que TPU termine", async () => {
  // Mismo orden que freshStore: la copia nueva de debouncedStorage invalida
  // los timers pendientes de la anterior antes de limpiar el storage.
  vi.resetModules();
  await import("../store/debouncedStorage");
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  vi.spyOn(console, "info").mockImplementation(() => {});

  await act(async () => {
    await import("../main");
  });

  // Render-first: la app ya está montada con el catálogo local…
  expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  const { useBuildStore } = await import("../store/useBuildStore");
  // …y TPU todavía no ha refrescado nada.
  expect(useBuildStore.getState().catalogVersion).toBe(0);

  // Hidratación en background: al resolver, refresh + aviso por consola.
  await act(async () => {
    tpuCtl.resolve!({ ok: true, categories: ["cpu", "gpu", "storage"], counts: { cpu: 45 } });
  });
  expect(useBuildStore.getState().catalogVersion).toBe(1);
  expect(console.info).toHaveBeenCalledWith("[PC Factory] Catálogo TPU cargado", { cpu: 45 });
});

test("si TPU falla, main avisa y refresca igual para no quedar colgado", async () => {
  // Mismo orden que freshStore y que el test anterior.
  vi.resetModules();
  await import("../store/debouncedStorage");
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

  await act(async () => {
    await import("../main");
  });
  const { useBuildStore } = await import("../store/useBuildStore");

  await act(async () => {
    tpuCtl.reject!(new Error("network down"));
  });

  expect(useBuildStore.getState().catalogVersion).toBe(1);
  expect(warn).toHaveBeenCalled();
  expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
});
