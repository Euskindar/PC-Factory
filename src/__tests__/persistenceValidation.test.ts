import { test, expect, vi } from "vitest";
import type { Part } from "../types";

/**
 * Pruebas del saneado del payload persistido:
 * localStorage no es de fiar (edición a mano, versiones viejas,
 * almacenamiento corrupto), así que `merge` debe descartar lo que no pasa
 * la validación de forma sin lanzar errores ni colar basura en el estado.
 *
 * Mismo patrón que `persistence.test.tsx`: se fija el payload en
 * localStorage, se resetean los módulos y se reimporta el store (el persist
 * de zustand hidrata de forma síncrona al importar).
 */

const STORAGE_KEY = "pc-factory-build";

async function freshStore(storagePayload?: unknown) {
  localStorage.clear();
  if (storagePayload !== undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storagePayload));
  }
  vi.resetModules();
  const { useBuildStore } = await import("../store/useBuildStore");
  return useBuildStore;
}

test("un payload corrupto deja el estado vacío sin excepciones", async () => {
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      // Basura en las tres formas: array en vez de objeto, string en vez
      // de número y número en vez de id.
      customParts: ["basura"],
      priceOverrides: { "cpu-x": "9" },
      buildIds: { cpu: 5 },
    },
  });

  const { build, customParts, priceOverrides } = useBuildStore.getState();
  expect(build).toEqual({});
  expect(customParts).toEqual({});
  expect(priceOverrides).toEqual({});
});

test("un payload válido conserva la pieza custom y la build la resuelve", async () => {
  const custom: Part = {
    id: "custom-1",
    name: "AMD Ryzen 7 7800X3D",
    category: "cpu",
    brand: "AMD",
    price: 320,
    image: "",
    accent: "#000",
    highlights: ["añadido a mano"],
    socket: "AM5",
    isCustom: true,
  };
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      buildIds: { cpu: "custom-1" },
      customParts: { "custom-1": custom },
      priceOverrides: {},
    },
  });

  const { build, customParts } = useBuildStore.getState();
  // La pieza sobrevive al saneado y la build la resuelve por id.
  expect(customParts["custom-1"]).toBeDefined();
  expect(customParts["custom-1"].price).toBe(320);
  expect(build.cpu?.id).toBe("custom-1");
});

test("ignora las categorías de buildIds que no existen", async () => {
  const useBuildStore = await freshStore({
    version: 3,
    state: { buildIds: { foo: "x", cpu: "cpu-ryzen5-7600" } },
  });

  const { build } = useBuildStore.getState();
  // La categoría desconocida no entra en los ids; la válida se resuelve.
  expect(build.cpu?.id).toBe("cpu-ryzen5-7600");
  expect(Object.keys(build)).toEqual(["cpu"]);
});
