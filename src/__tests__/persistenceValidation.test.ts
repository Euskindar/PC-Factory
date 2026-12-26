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
  vi.resetModules();
  // Igual que en persistence.test.tsx: debouncedStorage se importa antes
  // de sembrar para invalidar los timers pendientes del test anterior.
  await import("../store/debouncedStorage");
  localStorage.clear();
  if (storagePayload !== undefined) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storagePayload));
  }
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

test("una pieza custom con socket, supportedSockets o imageUrl inválidos se descarta", async () => {
  // Campos opcionales que la lógica consume sin revalidar: un `socket`
  // truthy no string (123) hace que `withInferredSocket` salte la
  // inferencia y fluya a las comparaciones string de compatibility;
  // `supportedSockets` no array revienta en `.includes(...)`; `imageUrl`
  // no string pasa directo al render. Coherente con `highlights`: se
  // descarta la pieza entera.
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        "socket-num": customFixture({ id: "socket-num", socket: 123 }),
        "socket-vacio": customFixture({ id: "socket-vacio", socket: "" }),
        "sockets-string": customFixture({ id: "sockets-string", supportedSockets: "LGA1700" }),
        "sockets-elemento-malo": customFixture({
          id: "sockets-elemento-malo",
          supportedSockets: ["AM5", 7],
        }),
        "image-url-num": customFixture({ id: "image-url-num", imageUrl: 5 }),
        valida: customFixture({
          id: "custom-valida",
          socket: "AM5",
          supportedSockets: ["AM5", "LGA1700"],
          imageUrl: "https://ejemplo.com/foto.png",
        }),
      },
    },
  });

  expect(Object.keys(useBuildStore.getState().customParts)).toEqual(["custom-valida"]);
});

test("price negativo se descarta y price 0 se conserva", async () => {
  // `0` es legítimo (`draftToPart` lo usa para el precio a mano); un
  // negativo es dato corrupto: se descarta la pieza en vez de clampar
  // (clampar reescribiría datos del usuario en silencio).
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        negativo: customFixture({ id: "custom-negativo", price: -10 }),
        cero: customFixture({ id: "custom-cero", price: 0 }),
      },
    },
  });

  const { customParts } = useBuildStore.getState();
  expect(Object.keys(customParts)).toEqual(["custom-cero"]);
  expect(customParts["custom-cero"].price).toBe(0);
});

test("un buildIds corrupto no tapa al build legado válido", async () => {
  // `"basura"` y `[]` son truthy: con `??` ganaban a `saved.build` y
  // `sanitizeIds` devolvía {}, dejando la build vacía aunque el payload
  // legado guardara una selección resoluble del catálogo. La forma de
  // ambos candidatos se valida con `asRecord` antes de decidirse.
  const legacyBuild = {
    cpu: { id: "cpu-ryzen5-7600", name: "AMD Ryzen 5 7600", category: "cpu", price: 230 },
  };
  for (const buildIds of ["basura", []]) {
    const useBuildStore = await freshStore({
      version: 3,
      state: { buildIds, build: legacyBuild },
    });
    expect(useBuildStore.getState().build.cpu?.id).toBe("cpu-ryzen5-7600");
  }
});

test("conserva una pieza custom con query y ofertas válidas", async () => {
  const offers = {
    pccomponentes: {
      price: 158,
      url: "https://www.pccomponentes.com/ficha",
      currency: "EUR",
      checkedAt: "2026-12-19T10:00:00.000Z",
      source: "manual",
    },
    amazon: { price: 159 },
  };
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        valida: customFixture({
          id: "custom-valida",
          query: "AMD Ryzen 5 5600",
          offers,
        }),
      },
    },
  });

  const part = useBuildStore.getState().customParts["custom-valida"];
  expect(part?.query).toBe("AMD Ryzen 5 5600");
  expect(part?.offers).toEqual(offers);
});

test("una pieza custom con query u offers inválidos se descarta entera", async () => {
  const validOffer = { price: 100 };
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        valida: customFixture({
          id: "custom-valida",
          query: "RTX 5070",
          offers: { amazon: validOffer },
        }),
        "offers-array": customFixture({ id: "offers-array", offers: [] }),
        "offers-texto": customFixture({ id: "offers-texto", offers: "amazon" }),
        "offers-null": customFixture({ id: "offers-null", offers: null }),
        "store-desconocida": customFixture({
          id: "store-desconocida",
          offers: { mediamarkt: validOffer },
        }),
        "offer-precio-cero": customFixture({
          id: "offer-precio-cero",
          offers: { amazon: { price: 0 } },
        }),
        "offer-precio-texto": customFixture({
          id: "offer-precio-texto",
          offers: { amazon: { price: "100" } },
        }),
        "offer-url-peligrosa": customFixture({
          id: "offer-url-peligrosa",
          offers: { amazon: { price: 100, url: "javascript:alert(1)" } },
        }),
        "offer-moneda-mala": customFixture({
          id: "offer-moneda-mala",
          offers: { amazon: { price: 100, currency: "euros" } },
        }),
        "offer-fecha-mala": customFixture({
          id: "offer-fecha-mala",
          offers: { amazon: { price: 100, checkedAt: "ayer" } },
        }),
        "offer-origen-malo": customFixture({
          id: "offer-origen-malo",
          offers: { amazon: { price: 100, source: "cron" } },
        }),
        "query-vacia": customFixture({ id: "query-vacia", query: "  " }),
        "query-num": customFixture({ id: "query-num", query: 5 }),
      },
    },
  });

  expect(Object.keys(useBuildStore.getState().customParts)).toEqual(["custom-valida"]);
});

test("conserva una pieza custom con released, currency, caseFormFactors o source válidos", async () => {
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        valida: customFixture({
          id: "custom-valida",
          currency: "EUR",
          released: "2026-12-19",
          caseFormFactors: ["ATX", "mATX"],
          source: {
            url: "https://www.coolmod.com/ficha",
            store: "coolmod.com",
            fetchedAt: "2026-12-19T10:00:00.000Z",
            confidence: "json-ld",
            priceText: "1.699,95 €",
          },
        }),
        // `draftToPart` guarda la URL del producto en `released` cuando la
        // ficha no publica fecha, y "" en `source.url` en el alta manual.
        "released-url": customFixture({
          id: "custom-released-url",
          released: "https://www.pccomponentes.com/ficha",
        }),
        "source-manual": customFixture({
          id: "custom-source-manual",
          source: {
            url: "",
            store: "Coolmod",
            fetchedAt: "2026-12-19T10:00:00.000Z",
            confidence: "manual",
          },
        }),
      },
    },
  });

  expect(Object.keys(useBuildStore.getState().customParts)).toEqual([
    "custom-valida",
    "custom-released-url",
    "custom-source-manual",
  ]);
});

test("una pieza custom con released, currency, caseFormFactors o source corruptos se descarta", async () => {
  const validSource = {
    url: "https://www.coolmod.com/ficha",
    store: "coolmod.com",
    fetchedAt: "2026-12-19T10:00:00.000Z",
    confidence: "json-ld",
  };
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        valida: customFixture({ id: "custom-valida" }),
        "released-num": customFixture({ id: "released-num", released: 20261219 }),
        "released-texto": customFixture({ id: "released-texto", released: "ayer" }),
        "currency-baja": customFixture({ id: "currency-baja", currency: "eur" }),
        "currency-larga": customFixture({ id: "currency-larga", currency: "EUROS" }),
        "currency-num": customFixture({ id: "currency-num", currency: 60 }),
        "ff-string": customFixture({ id: "ff-string", caseFormFactors: "ATX" }),
        "ff-elemento": customFixture({ id: "ff-elemento", caseFormFactors: ["ATX", "XL"] }),
        "source-null": customFixture({ id: "source-null", source: null }),
        "source-array": customFixture({ id: "source-array", source: [] }),
        "source-store-num": customFixture({
          id: "source-store-num",
          source: { ...validSource, store: 7 },
        }),
        "source-fecha-mala": customFixture({
          id: "source-fecha-mala",
          source: { ...validSource, fetchedAt: "ayer" },
        }),
        "source-conf-mala": customFixture({
          id: "source-conf-mala",
          source: { ...validSource, confidence: "cron" },
        }),
        "source-url-js": customFixture({
          id: "source-url-js",
          source: { ...validSource, url: "javascript:alert(1)" },
        }),
        "source-priceText-num": customFixture({
          id: "source-priceText-num",
          source: { ...validSource, priceText: 5 },
        }),
      },
    },
  });

  expect(Object.keys(useBuildStore.getState().customParts)).toEqual(["custom-valida"]);
});

test("una pieza custom con tdp string se descarta (evita concatenación en estimateTotalDraw)", async () => {
  // Un tdp:"120" persistido hace que `estimateTotalDraw` concatene strings
  // → "120" + "75" + "55" = "1207555 W". Se descarta la pieza entera.
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      customParts: {
        "tdp-string": customFixture({ id: "tdp-string", tdp: "120" }),
        "wattage-string": customFixture({ id: "wattage-string", wattage: "750" }),
        "vram-string": customFixture({ id: "vram-string", vram: "8192" }),
        "cores-string": customFixture({ id: "cores-string", cores: "16" }),
        "tdp-negative": customFixture({ id: "tdp-negative", tdp: -5 }),
        "tdp-nan": customFixture({ id: "tdp-nan", tdp: NaN }),
        valida: customFixture({ id: "custom-valida", tdp: 120, cores: 16 }),
      },
    },
  });

  const keys = Object.keys(useBuildStore.getState().customParts);
  expect(keys).toEqual(["custom-valida"]);
});

test("un override no se aplica a un id que colisiona con Object.prototype", async () => {
  // `priceOverrides["toString"]` sin propiedad propia resuelve a
  // `Object.prototype.toString` (una función): sin `Object.hasOwn` en
  // `withPrice`, el guard `override === undefined || ...` fallaba y la
  // función se asignaba como precio de la pieza.
  const useBuildStore = await freshStore({
    version: 3,
    state: {
      buildIds: { cpu: "toString" },
      customParts: {
        // "toString" no está en RESERVED_IDS: la pieza sobrevive al
        // saneado y pasa por `withPrice` al resolver la build.
        colision: customFixture({ id: "toString", price: 100 }),
      },
      // Override presente para OTRA pieza: el heredado del prototipo no
      // debe colarse en la pieza con id "toString".
      priceOverrides: { "cpu-x": 5 },
    },
  });

  const { build } = useBuildStore.getState();
  expect(build.cpu?.id).toBe("toString");
  expect(typeof build.cpu?.price).toBe("number");
  expect(build.cpu?.price).toBe(100);
});
