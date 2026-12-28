import { describe, expect, it } from "vitest";
import { getCompatibilityIssues, cleanseSelection, buildProgress } from "../data/compatibility";
import type { BuildSelection, Part } from "../types";
import { useBuildStore } from "../store/useBuildStore";
import type { UrlCacheEntry } from "../store/useBuildStore";

// ─── Helpers genéricos ──────────────────────────────────────────────────────

/** Crea una pieza custom mínima con las propiedades que se quieran probar. */
function makePart(overrides: Partial<Part>): Part {
  return {
    id: "custom:test",
    name: "Test Component",
    category: "cpu",
    brand: "Test",
    price: 0,
    image: "generic",
    accent: "#000",
    highlights: [],
    isCustom: true,
    ...overrides,
  };
}

function emptyBuild(): BuildSelection {
  return {};
}

// ─── getCompatibilityIssues: reglas genéricas ───────────────────────────────

describe("getCompatibilityIssues — reglas de compatibilidad", () => {
  it("detecta socket mismatch CPU ↔ placa base", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    const mb = makePart({
      category: "motherboard",
      socket: "AM4",
      ramType: "DDR4",
      formFactor: "ATX",
    });
    const build: BuildSelection = { cpu, motherboard: mb };

    const issues = getCompatibilityIssues(cpu, build);
    expect(issues).toContain("Socket AM5 no coincide con el AM4 de la placa base");
  });

  it("detecta socket mismatch placa base ↔ CPU", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const cpu = makePart({ category: "cpu", socket: "LGA1700", tdp: 125 });
    const build: BuildSelection = { cpu, motherboard: mb };

    const issues = getCompatibilityIssues(mb, build);
    expect(issues).toContain("Socket AM5 no coincide con el LGA1700 de la CPU");
  });

  it("detecta RAM mismatch placa base ↔ RAM", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const ram = makePart({ category: "ram", ramType: "DDR4" });
    const build: BuildSelection = { motherboard: mb, ram };

    const issues = getCompatibilityIssues(ram, build);
    expect(issues).toContain("Es DDR4 y la placa base solo admite DDR5");
  });

  it("detecta formato placa base incompatible con chasis", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const cs = makePart({
      category: "case",
      caseFormFactors: ["ITX"],
      maxGpuLength: 300,
      maxCoolerHeight: 150,
    });
    const build: BuildSelection = { motherboard: mb, case: cs };

    const issues = getCompatibilityIssues(mb, build);
    expect(issues).toContain("Formato ATX no cabe en el chasis");
  });

  it("detecta GPU demasiado larga para el chasis", () => {
    const gpu = makePart({ category: "gpu", length: 380, tdp: 575 });
    const cs = makePart({ category: "case", maxGpuLength: 330, maxCoolerHeight: 150 });
    const build: BuildSelection = { gpu, case: cs };

    const issues = getCompatibilityIssues(gpu, build);
    expect(issues).toContain("Mide 380 mm y la caja admite GPUs hasta 330 mm");
  });

  it("detecta fuente insuficiente para la GPU", () => {
    const gpu = makePart({ category: "gpu", tdp: 575 });
    const psu = makePart({ category: "psu", wattage: 450 });
    const build: BuildSelection = { gpu, psu };

    const issues = getCompatibilityIssues(gpu, build);
    // El caso gpu emite su propio aviso con los vatios concretos (el mensaje
    // «Potencia insuficiente» es del caso psu): se comprueba su contenido en
    // vez de un "length > 0" que pasaría con cualquier cadena.
    expect(
      issues.some((i) => i.includes("Requiere ~") && i.includes("la fuente actual da 450W")),
    ).toBe(true);
  });

  it("detecta disipador sin soporte para socket de la CPU", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    const cooler = makePart({
      category: "cooler",
      supportedSockets: ["AM4", "LGA1700"],
      tdpRating: 200,
      coolerType: "air",
      height: 158,
    });
    const build: BuildSelection = { cpu, cooler };

    const issues = getCompatibilityIssues(cooler, build);
    expect(issues).toContain("No soporta el socket AM5");
  });

  it("detecta disipador con TDP insuficiente para la CPU", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    const cooler = makePart({
      category: "cooler",
      supportedSockets: ["AM5", "LGA1700"],
      tdpRating: 150,
      coolerType: "air",
      height: 155,
    });
    const build: BuildSelection = { cpu, cooler };

    const issues = getCompatibilityIssues(cooler, build);
    expect(issues).toContain("Solo rinde hasta 150W y la CPU disipa 170W");
  });

  it("detecta disipador de aire demasiado alto para el chasis", () => {
    const cs = makePart({
      category: "case",
      caseFormFactors: ["ITX"],
      maxGpuLength: 300,
      maxCoolerHeight: 150,
    });
    const cooler = makePart({
      category: "cooler",
      supportedSockets: ["AM5", "LGA1700"],
      tdpRating: 250,
      coolerType: "air",
      height: 165,
    });
    const build: BuildSelection = { cooler, case: cs };

    const issues = getCompatibilityIssues(cooler, build);
    expect(issues).toContain("Altura de 165 mm: la caja permite 150 mm");
  });

  it("detecta fuente insuficiente para la build completa", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    const gpu = makePart({ category: "gpu", tdp: 575 });
    const psu = makePart({ category: "psu", wattage: 450 });
    const build: BuildSelection = { cpu, gpu, psu };

    const issues = getCompatibilityIssues(psu, build);
    expect(issues.some((i) => i.includes("Potencia insuficiente"))).toBe(true);
  });

  it("build compatible → issues vacía", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 120 });
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const ram = makePart({ category: "ram", ramType: "DDR5" });
    const gpu = makePart({ category: "gpu", tdp: 300 });
    const psu = makePart({ category: "psu", wattage: 850 });
    const build: BuildSelection = { cpu, motherboard: mb, ram, gpu, psu };

    expect(getCompatibilityIssues(cpu, build)).toEqual([]);
    expect(getCompatibilityIssues(mb, build)).toEqual([]);
    expect(getCompatibilityIssues(ram, build)).toEqual([]);
    expect(getCompatibilityIssues(gpu, build)).toEqual([]);
    expect(getCompatibilityIssues(psu, build)).toEqual([]);
  });

  it("no marca incompatible lo que no tiene socket que comparar", () => {
    // CPU traída por enlace sin socket deducible: la placa no debe quedar
    // bloqueada. Igual al revés, con una placa sin socket.
    const cpu = makePart({ category: "cpu", tdp: 65 });
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const build: BuildSelection = { cpu, motherboard: mb };

    expect(getCompatibilityIssues(mb, build)).toEqual([]);

    const unknownMb = makePart({
      category: "motherboard",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    expect(getCompatibilityIssues(cpu, { motherboard: unknownMb })).toEqual([]);
  });

  it("no genera falsos positivos con build vacía", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    expect(getCompatibilityIssues(cpu, emptyBuild())).toEqual([]);
  });

  it("no marca incompatible lo que no tiene tipo de RAM ni formato que comparar", () => {
    // Piezas custom sin ramType/caseFormFactors: el dato falta, no es un
    // choque. Ambas direcciones (placa→pieza y pieza→placa) deben coincidir
    // para que cleanseSelection no deje un par que una rama ve incompatible
    // y la otra no.
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const ram = makePart({ category: "ram" });
    const cs = makePart({ category: "case" });

    expect(getCompatibilityIssues(mb, { ram, case: cs })).toEqual([]);
    expect(getCompatibilityIssues(ram, { motherboard: mb })).toEqual([]);
    expect(getCompatibilityIssues(cs, { motherboard: mb })).toEqual([]);
  });
});

// ─── cleanseSelection: limpieza iterativa ───────────────────────────────────

describe("cleanseSelection — limpieza iterativa", () => {
  it("elimina la pieza incompatible y deja el resto", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    const mb = makePart({
      category: "motherboard",
      socket: "AM4",
      ramType: "DDR4",
      formFactor: "ATX",
    });
    const build: BuildSelection = { cpu, motherboard: mb };

    const { cleaned, cleared } = cleanseSelection(build);
    expect(cleaned.cpu).toBeUndefined();
    expect(cleaned.motherboard).toBe(mb);
    expect(cleared).toHaveLength(1);
    expect(cleared).toContainEqual(cpu);
  });

  it("mantiene build compatible sin cambios", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 120 });
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const build: BuildSelection = { cpu, motherboard: mb };

    const { cleaned, cleared } = cleanseSelection(build);
    expect(cleaned.cpu).toBe(cpu);
    expect(cleaned.motherboard).toBe(mb);
    expect(cleared).toHaveLength(0);
  });

  it("cadena de incompatibilidades: RAM DDR4 incompatible con placa DDR5", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const ram = makePart({ category: "ram", ramType: "DDR4" });
    const build: BuildSelection = { motherboard: mb, ram };

    const { cleaned, cleared } = cleanseSelection(build);
    expect(cleaned.ram).toBeUndefined();
    expect(cleared).toContainEqual(ram);
    expect(cleaned.motherboard).toBe(mb);
  });

  it("mantiene la placa base y elimina el chasis incompatible", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const cs = makePart({ category: "case", caseFormFactors: ["ITX"], maxGpuLength: 300 });
    const { cleaned, cleared } = cleanseSelection({ motherboard: mb, case: cs });

    expect(cleaned.motherboard).toBe(mb);
    expect(cleaned.case).toBeUndefined();
    expect(cleared).toContainEqual(cs);
  });

  it("mantiene placa y piezas sin datos que comparar (custom)", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const ram = makePart({ category: "ram" });
    const cs = makePart({ category: "case" });
    const { cleaned, cleared } = cleanseSelection({ motherboard: mb, ram, case: cs });

    expect(cleaned.motherboard).toBe(mb);
    expect(cleaned.ram).toBe(ram);
    expect(cleaned.case).toBe(cs);
    expect(cleared).toEqual([]);
  });

  it("build vacía → sin cambios", () => {
    const { cleaned, cleared } = cleanseSelection(emptyBuild());
    expect(cleaned).toEqual({});
    expect(cleared).toEqual([]);
  });
});

// ─── buildProgress ──────────────────────────────────────────────────────────

describe("buildProgress", () => {
  it("cuenta categorías con pieza", () => {
    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 120 });
    const mb = makePart({
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });
    const build: BuildSelection = { cpu, motherboard: mb };

    const { filled, total } = buildProgress(build);
    expect(filled).toBe(2);
    expect(total).toBe(8);
  });

  it("build vacía → 0/8", () => {
    expect(buildProgress({})).toEqual({ filled: 0, total: 8 });
  });

  it("build completa → 8/8", () => {
    const build: BuildSelection = {
      cpu: makePart({ category: "cpu", socket: "AM5", tdp: 120 }),
      motherboard: makePart({
        category: "motherboard",
        socket: "AM5",
        ramType: "DDR5",
        formFactor: "ATX",
      }),
      gpu: makePart({ category: "gpu", tdp: 300 }),
      ram: makePart({ category: "ram", ramType: "DDR5" }),
      storage: makePart({ category: "storage" }),
      psu: makePart({ category: "psu", wattage: 850 }),
      case: makePart({ category: "case", caseFormFactors: ["ATX"] }),
      cooler: makePart({
        category: "cooler",
        supportedSockets: ["AM5"],
        tdpRating: 250,
        coolerType: "air",
        height: 155,
      }),
    };
    expect(buildProgress(build)).toEqual({ filled: 8, total: 8 });
  });
});

// ─── Store: addCustomPart / deleteCustomPart ────────────────────────────────

describe("addCustomPart / deleteCustomPart — comportamiento del store", () => {
  beforeEach(() => {
    useBuildStore.setState({
      build: {},
      customParts: {},
      urlCache: {},
      assemblyService: false,
      openCategory: null,
      clearedParts: [],
      toast: null,
    });
  });

  it("añade pieza custom y la selecciona en la build", () => {
    const part = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    useBuildStore.getState().addCustomPart(part);

    const state = useBuildStore.getState();
    expect(state.build.cpu).toBe(part);
    expect(state.customParts["custom:test"]).toBe(part);
    expect(state.customParts["custom:test"].isCustom).toBe(true);
  });

  it("reemplaza pieza existente en la misma categoría", () => {
    const cpu1 = makePart({ category: "cpu", socket: "AM5", tdp: 120 });
    const cpu2 = makePart({ category: "cpu", socket: "AM5", tdp: 170 });

    useBuildStore.getState().addCustomPart(cpu1);
    useBuildStore.getState().addCustomPart(cpu2);

    const state = useBuildStore.getState();
    expect(state.build.cpu).toBe(cpu2);
    expect(state.customParts["custom:test"]).toBe(cpu2);
  });

  it("borra pieza custom de la build y del catálogo personal", () => {
    const part = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    useBuildStore.getState().addCustomPart(part);
    useBuildStore.getState().deleteCustomPart("custom:test");

    const state = useBuildStore.getState();
    expect(state.build.cpu).toBeUndefined();
    expect(state.customParts["custom:test"]).toBeUndefined();
  });

  it("no borra pieza de otra categoría", () => {
    const cpu = makePart({ id: "custom:cpu", category: "cpu", socket: "AM5", tdp: 170 });
    const mb = makePart({
      id: "custom:mb",
      category: "motherboard",
      socket: "AM5",
      ramType: "DDR5",
      formFactor: "ATX",
    });

    useBuildStore.getState().addCustomPart(cpu);
    useBuildStore.getState().addCustomPart(mb);
    useBuildStore.getState().deleteCustomPart("custom:cpu");

    const state = useBuildStore.getState();
    expect(state.build.cpu).toBeUndefined();
    expect(state.build.motherboard).toBe(mb);
    expect(state.customParts["custom:cpu"]).toBeUndefined();
    expect(state.customParts["custom:mb"]).toBe(mb);
  });

  it("aplica compatibilidad al añadir pieza", () => {
    const mb = makePart({
      category: "motherboard",
      socket: "AM4",
      ramType: "DDR4",
      formFactor: "ATX",
    });
    useBuildStore.getState().addCustomPart(mb);

    const cpu = makePart({ category: "cpu", socket: "AM5", tdp: 170 });
    useBuildStore.getState().addCustomPart(cpu);

    const state = useBuildStore.getState();
    // La CPU AM5 es incompatible con la placa AM4 → se elimina
    expect(state.build.cpu).toBeUndefined();
    expect(state.build.motherboard).toBe(mb);
    expect(state.clearedParts).toHaveLength(1);
  });
});

// ─── Store: urlCache 24h ────────────────────────────────────────────────────

/** Entrada reutilizada por las pruebas de urlCache (fetchedAt lo añade cacheUrl). */
const ENTRY: Omit<UrlCacheEntry, "fetchedAt"> = {
  title: "Test Product",
  price: 1699.95,
  currency: "EUR",
  store: "coolmod.com",
  category: "gpu",
  raw: "1.699,95 €",
};

/**
 * Rebobina `ms` el fetchedAt de una URL ya cacheada. Falla si la URL no
 * está en la caché: sin esa comprobación, un cacheUrl que no guardara nada
 * dejaría el test en verde sin haber probado la expiración.
 */
function backdateUrl(url: string, ms: number): void {
  const { urlCache } = useBuildStore.getState();
  const entry = urlCache[url];
  expect(entry).toBeDefined();
  useBuildStore.setState({
    urlCache: {
      ...urlCache,
      [url]: { ...entry, fetchedAt: new Date(Date.now() - ms).toISOString() },
    },
  });
}

describe("urlCache — TTL 24h", () => {
  beforeEach(() => {
    useBuildStore.setState({
      build: {},
      customParts: {},
      urlCache: {},
      assemblyService: false,
      openCategory: null,
      clearedParts: [],
      toast: null,
    });
  });

  it("guarda y recupera entrada cacheada", () => {
    useBuildStore.getState().cacheUrl("https://example.com/product", ENTRY);

    const cached = useBuildStore.getState().getCachedUrl("https://example.com/product");
    expect(cached).not.toBeNull();
    expect(cached?.title).toBe("Test Product");
    expect(cached?.price).toBe(1699.95);
    expect(cached?.store).toBe("coolmod.com");
    expect(cached?.category).toBe("gpu");
    expect(cached?.raw).toBe("1.699,95 €");
  });

  it("recuerda una lectura sin precio para no teclear la ficha otra vez", () => {
    const entry: Omit<UrlCacheEntry, "fetchedAt"> = {
      title: "AMD Ryzen 7 7800X3D",
      price: null,
      currency: "EUR",
      imageUrl: "https://cdn.example/cpu.jpg",
      store: "es.aliexpress.com",
      category: "cpu",
      raw: "",
    };

    useBuildStore.getState().cacheUrl("https://es.aliexpress.com/item/1.html", entry);
    const cached = useBuildStore.getState().getCachedUrl("https://es.aliexpress.com/item/1.html");

    expect(cached?.title).toBe("AMD Ryzen 7 7800X3D");
    expect(cached?.price).toBeNull();
    expect(cached?.category).toBe("cpu");
  });

  it("devuelve null para URL no cacheada", () => {
    expect(useBuildStore.getState().getCachedUrl("https://example.com/nope")).toBeNull();
  });

  it("expira entrada tras 24h", () => {
    useBuildStore.getState().cacheUrl("https://example.com/product", ENTRY);

    // 25 h: una hora de margen por encima del TTL de 24 h.
    backdateUrl("https://example.com/product", 25 * 60 * 60 * 1000);

    expect(useBuildStore.getState().getCachedUrl("https://example.com/product")).toBeNull();
  });

  it("no expira dentro de las 24h", () => {
    useBuildStore.getState().cacheUrl("https://example.com/product", ENTRY);

    // 23 h 59 min: todavía dentro del TTL.
    backdateUrl("https://example.com/product", 23 * 60 * 60 * 1000 + 59 * 60 * 1000);

    expect(useBuildStore.getState().getCachedUrl("https://example.com/product")).not.toBeNull();
  });

  it("al cachear una URL nueva purga las entradas expiradas", () => {
    useBuildStore.getState().cacheUrl("https://example.com/vieja", ENTRY);

    // Se atrasa la entrada 25 h y se cachea una URL nueva: la purga debe
    // tirar la expirada y conservar la vigente.
    backdateUrl("https://example.com/vieja", 25 * 60 * 60 * 1000);

    useBuildStore.getState().cacheUrl("https://example.com/nueva", ENTRY);

    const { urlCache } = useBuildStore.getState();
    expect(Object.keys(urlCache)).toEqual(["https://example.com/nueva"]);
    expect(urlCache["https://example.com/vieja"]).toBeUndefined();
  });
});
