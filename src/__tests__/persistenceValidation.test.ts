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

/** Pieza custom completa de referencia, sobrescribible campo a campo. */
function customFixture(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "custom-1",
    name: "Pieza de prueba",
    category: "cpu",
    brand: "Marca",
    price: 100,
    image: "marca",
    accent: "#123456",
    highlights: ["añadido a mano"],
    ...overrides,
  };
}

test("una pieza custom sin brand, image o accent se descarta", async () => {
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        valida: customFixture({ id: "custom-valida" }),
        "sin-brand": customFixture({ id: "sin-brand", brand: undefined }),
        "sin-image": customFixture({ id: "sin-image", image: undefined }),
        "sin-accent": customFixture({ id: "sin-accent", accent: undefined }),
        "brand-vacia": customFixture({ id: "brand-vacia", brand: "" }),
        "accent-vacio": customFixture({ id: "accent-vacio", accent: "" }),
      },
    },
  });

  // Solo sobrevive la pieza completa (el saneado indexa por `part.id`):
  // el `as Part` queda respaldado por la validación de los campos
  // obligatorios de `Part`.
  expect(Object.keys(useBuildStore.getState().customParts)).toEqual(["custom-valida"]);
});

test("los ids peligrosos se descartan sin tocar el prototipo", async () => {
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        evil: customFixture({ id: "__proto__" }),
        "evil-constructor": customFixture({ id: "constructor" }),
        "evil-prototype": customFixture({ id: "prototype" }),
        valida: customFixture({ id: "custom-valida" }),
      },
    },
  });

  const { customParts } = useBuildStore.getState();
  // El prototipo sigue intacto: ninguna asignación lo reasignó.
  expect(Object.getPrototypeOf(customParts)).toBe(Object.prototype);
  // Solo entra la pieza con id seguro.
  expect(Object.keys(customParts)).toEqual(["custom-valida"]);
});

test("un payload v0 con build corrupto no lanza y deja la build vacía", async () => {
  // `version: 0` fuerza la rama v0 de la migración; el `build` legado
  // no es un objeto no-array usable y no debe desreferenciarse.
  for (const build of ["basura", null, 42]) {
    const useBuildStore = await freshStore({ version: 0, state: { build } });
    expect(useBuildStore.getState().build).toEqual({});
    expect(useBuildStore.getState().customParts).toEqual({});
  }
});

test("assemblyService que no es true se convierte a false", async () => {
  const useBuildStore = await freshStore({
    version: 3,
    state: { assemblyService: "yes" },
  });

  expect(useBuildStore.getState().assemblyService).toBe(false);
});
test("un buildId reservado no resuelve contra el prototipo", async () => {
  // `customParts["__proto__"]` devuelve `Object.prototype` (truthy): sin
  // filtrar el id, `buildFromIds` lo trataría como una pieza y la build
  // quedaría con basura en lugar de vacía.
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      buildIds: { cpu: "__proto__", gpu: "constructor", ram: "prototype" },
    },
  });

  expect(useBuildStore.getState().build).toEqual({});
});

test("una pieza custom con highlights inválidos se descarta", async () => {
  // El render hace `part.highlights.join(" · ")` y los pinta como hijos de
  // React: un array vacío, elementos no string o strings vacíos reventarían
  // en render, así que la pieza no debe superar el saneado.
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        "h-vacios": customFixture({ id: "h-vacios", highlights: [] }),
        "h-no-string": customFixture({ id: "h-no-string", highlights: [{}, 1] }),
        "h-cadena-vacia": customFixture({ id: "h-cadena-vacia", highlights: [""] }),
        valida: customFixture({ id: "custom-valida" }),
      },
    },
  });

  expect(Object.keys(useBuildStore.getState().customParts)).toEqual(["custom-valida"]);
});

test("los priceOverrides con claves reservadas o vacías se descartan", async () => {
  // La clave se indexa tal cual: una clave reservada corrompería la lectura
  // (`overrides["__proto__"]` es `Object.prototype`, truthy) y una vacía no
  // identifica ninguna pieza.
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      // Clave computada: define la propiedad propia `__proto__` (en un
      // literal normal fijaría el prototipo y `Object.entries` no la vería).
      priceOverrides: { ["__proto__"]: 9, "": 7, constructor: 3, "cpu-x": 5 },
    },
  });

  const { priceOverrides } = useBuildStore.getState();
  expect(Object.keys(priceOverrides)).toEqual(["cpu-x"]);
  expect(priceOverrides["cpu-x"]).toBe(5);
  // El prototipo sigue intacto: ninguna asignación lo reasignó.
  expect(Object.getPrototypeOf(priceOverrides)).toBe(Object.prototype);
});

test("un buildId heredado de Object.prototype no resuelve a basura", async () => {
  // `customParts["toString"]` devuelve `Object.prototype.toString` (una
  // función, truthy): sin `Object.hasOwn`, `buildFromIds` metería esa
  // función en la build en lugar de dejar el slot vacío.
  const useBuildStore = await freshStore({
    version: 3,
    state: { buildIds: { cpu: "toString", gpu: "valueOf", ram: "hasOwnProperty" } },
  });

  expect(useBuildStore.getState().build).toEqual({});
});
