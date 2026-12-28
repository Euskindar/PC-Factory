import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  initTpuRepository,
  mapCpu,
  mapGpu,
  mapSsd,
  normalizeSocket,
  TPU_CACHE_KEY,
} from "../data/tpu";
import { getPartRepository } from "../data/repository";

/**
 * Pruebas de la integración con TechPowerUp: normalización y mapeo puros de
 * CPU, GPU y SSD, más `initTpuRepository` con `fetch` stubbeado y el
 * `sessionStorage` en memoria de jsdom (sin red real).
 */

test("normalizeSocket normaliza sockets Intel y AMD", () => {
  expect(normalizeSocket("Intel Socket 1700")).toBe("LGA1700");
  expect(normalizeSocket("AMD Socket AM5")).toBe("AM5");
  expect(normalizeSocket("AMD Socket TR4")).toBe("TR4");
});

test("normalizeSocket devuelve undefined con cadena vacía o ausente", () => {
  expect(normalizeSocket("")).toBeUndefined();
  expect(normalizeSocket(undefined)).toBeUndefined();
});

test("mapCpu filtra piezas withheld, mobile y server", () => {
  const base = {
    id: 1,
    manufacturer: "Intel",
    name: "Core i5-14600K",
    socket: "Intel Socket 1700",
    cores: 14,
    threads: 20,
    baseClockMhz: 3700,
    tdpW: 125,
  };
  expect(mapCpu({ ...base, _type: "withheld" })).toBeNull();
  expect(mapCpu({ ...base, mobile: true })).toBeNull();
  expect(mapCpu({ ...base, server: true })).toBeNull();
});

test("mapCpu mapea un CPU de escritorio válido", () => {
  const part = mapCpu({
    id: 14600,
    manufacturer: "Intel",
    name: "Core i5-14600K",
    socket: "Intel Socket 1700",
    cores: 14,
    threads: 20,
    baseClockMhz: 3700,
    tdpW: 125,
    released: "2023-10-17",
  });
  expect(part?.id).toBe("tpu-cpu-14600");
  expect(part?.category).toBe("cpu");
  expect(part?.socket).toBe("LGA1700");
});

test("mapGpu filtra mobile, workstation e igp", () => {
  const base = {
    id: 2,
    manufacturer: "Nvidia",
    name: "GeForce RTX 4070",
    memSize: 12288,
  };
  expect(mapGpu({ ...base, mobile: true })).toBeNull();
  expect(mapGpu({ ...base, workstation: true })).toBeNull();
  expect(mapGpu({ ...base, igp: true })).toBeNull();
});

test("mapGpu calcula vram en GB y aplica el default de tdp", () => {
  const part = mapGpu({
    id: 4070,
    manufacturer: "Nvidia",
    name: "GeForce RTX 4070",
    memSize: 12288, // 12 GB expresados en MB
    length: 244,
  });
  expect(part?.vram).toBe(12); // round(12288 / 1024)
  expect(part?.length).toBe(244);
  expect(part?.tdp).toBe(200); // default del código cuando TPU no trae tdp
});

test("mapSsd formatea la capacidad en TB o GB según el tamaño", () => {
  const tb = mapSsd({
    id: 1,
    manufacturer: "Samsung",
    name: "990 Pro",
    capacityGB: 1000,
  });
  expect(tb?.name).toContain("1 TB");
  expect(tb?.storageCapacity).toBe("1 TB");

  const gb = mapSsd({
    id: 2,
    manufacturer: "Crucial",
    name: "MX500",
    capacityGB: 500,
  });
  expect(gb?.name).toContain("500 GB");
  expect(gb?.storageCapacity).toBe("500 GB");
});

test("mapSsd deduce la interfaz desde protocol o interface", () => {
  const nvme = mapSsd({
    id: 3,
    manufacturer: "Samsung",
    name: "990 Pro",
    capacityGB: 2000,
    protocol: "NVMe",
  });
  expect(nvme?.storageInterface).toBe("NVMe");

  const sata = mapSsd({
    id: 4,
    manufacturer: "Crucial",
    name: "MX500",
    capacityGB: 500,
    interface: "SATA",
  });
  expect(sata?.storageInterface).toBe("SATA");
});

/* ── Caché de sesión de initTpuRepository ─────────────────────────────── */

// La clave versionada vive en src/data/tpu.ts (se importa arriba para no
// duplicar un literal que cambia al subir TPU_SCHEMA_VERSION).
// Clave anterior al versionado explícito del esquema: ya no debe leerse.
const TPU_LEGACY_CACHE_KEY = "pc-factory:tpu";

const CPU_RAW = {
  id: 1,
  manufacturer: "AMD",
  name: "Ryzen 7 7800X3D",
  socket: "AMD Socket AM5",
  cores: 8,
  threads: 16,
  baseClockMhz: 4200,
  tdpW: 120,
};
const GPU_RAW = { id: 2, manufacturer: "NVIDIA", name: "GeForce RTX 4080", memSize: 16384 };
const SSD_RAW = { id: 3, manufacturer: "Samsung", name: "990 Pro", capacityGB: 2000, protocol: "NVMe" };

/** Respuesta MCP (JSON-RPC) con los resultados de una categoría. */
function mcpResponse(results: unknown[]): Response {
  return {
    ok: true,
    json: async () => ({
      result: { content: [{ type: "text", text: JSON.stringify({ results }) }] },
    }),
  } as unknown as Response;
}

/** Mock de fetch que responde por endpoint; las categorías ausentes fallan. */
function mockTpuFetch(payload: { cpu?: unknown[]; gpu?: unknown[]; storage?: unknown[] }) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("cpu-specs") && payload.cpu) return mcpResponse(payload.cpu);
    if (url.includes("gpu-specs") && payload.gpu) return mcpResponse(payload.gpu);
    if (url.includes("ssd-specs") && payload.storage) return mcpResponse(payload.storage);
    return { ok: false, status: 403 } as unknown as Response;
  });
}

/** Escribe una entrada de caché de sesión como si viniera de una carga previa. */
function seedCache(parts: unknown[], savedAt: number = Date.now()): void {
  sessionStorage.setItem(TPU_CACHE_KEY, JSON.stringify({ savedAt, parts }));
}

/**
 * Pieza TPU válida según la validación de caché (los campos que comprueba);
 * los overrides permiten romper un campo concreto para las pruebas negativas.
 */
function cachedPart(
  category: "cpu" | "gpu" | "storage",
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: `tpu-${category}-1`,
    name: `Pieza ${category}`,
    category,
    brand: "Marca",
    price: 100,
    image: "intel",
    accent: "#2e7df6",
    highlights: ["8 núcleos · 16 hilos"],
    // La validación de caché exige socket en cpu (lo consume compatibility.ts).
    ...(category === "cpu" ? { socket: "AM5" } : {}),
    ...overrides,
  };
}

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("una carga parcial de TPU no se cachea (se reintenta al arrancar)", async () => {
  vi.stubGlobal("fetch", mockTpuFetch({ gpu: [GPU_RAW] }));
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(sessionStorage.getItem(TPU_CACHE_KEY)).toBeNull();
});

test("una carga completa se cachea y la siguiente arranca sin red", async () => {
  const first = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", first);
  const loaded = await initTpuRepository();
  expect(loaded.ok).toBe(true);

  const stored = JSON.parse(sessionStorage.getItem(TPU_CACHE_KEY) ?? "null");
  expect(stored?.parts).toHaveLength(3);

  const offline = vi.fn(async () => {
    throw new Error("sin red");
  });
  vi.stubGlobal("fetch", offline);
  const cached = await initTpuRepository();
  expect(cached.ok).toBe(true);
  expect(cached.categories).toHaveLength(3);
  expect(offline).not.toHaveBeenCalled();
});

test("una pieza de caché con highlights inválidos se descarta", async () => {
  // Storage tiene una pieza válida + dos inválidas (sin highlights y con
  // highlights: [1]): la categoría no queda vacía, la caché sigue dando hit,
  // pero las piezas inválidas no llegan al repositorio.
  seedCache([
    cachedPart("cpu"),
    cachedPart("gpu"),
    cachedPart("storage"),
    cachedPart("storage", { id: "tpu-ssd-nohl", highlights: undefined }),
    cachedPart("storage", { id: "tpu-ssd-bad", highlights: [1] }),
  ]);
  const offline = vi.fn(async () => {
    throw new Error("sin red");
  });
  vi.stubGlobal("fetch", offline);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(offline).not.toHaveBeenCalled();
  expect(result.counts.storage).toBe(1);
  const storage = getPartRepository().getPartsByCategory("storage");
  expect(storage.map((p) => p.id)).toEqual(["tpu-storage-1"]);
});

test("si la caché pierde una categoría al validar, se recarga por red", async () => {
  // La única pieza de storage tiene highlights inválidos: tras el filtro
  // falta la categoría, así que la caché completa se ignora.
  seedCache([cachedPart("cpu"), cachedPart("gpu"), cachedPart("storage", { highlights: [1] })]);
  const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", net);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(net).toHaveBeenCalledTimes(3);
  expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
  // La carga completa de red sustituye la caché defectuosa.
  const stored = JSON.parse(sessionStorage.getItem(TPU_CACHE_KEY) ?? "null");
  expect(stored?.parts).toHaveLength(3);
});

test("una pieza de caché con categoría fuera de TPU se descarta", async () => {
  // Entrada manipulada con una categoría válida de CATEGORY_ORDER pero que
  // TPU no produce: se descarta y no secuestra el catálogo local de placas.
  seedCache([
    cachedPart("cpu"),
    cachedPart("gpu"),
    cachedPart("storage"),
    cachedPart("storage", { id: "tpu-mb-fake", category: "motherboard" }),
  ]);
  const offline = vi.fn(async () => {
    throw new Error("sin red");
  });
  vi.stubGlobal("fetch", offline);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(offline).not.toHaveBeenCalled();
  expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
  const repo = getPartRepository();
  expect(repo.getPartsByCategory("motherboard").some((p) => p.id === "tpu-mb-fake")).toBe(false);
  expect(repo.getPartById("tpu-mb-fake")).toBeUndefined();
});

test("una caché con solo 2 de las 3 categorías se ignora y se pide red", async () => {
  seedCache([cachedPart("cpu"), cachedPart("gpu")]); // sin storage
  const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", net);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(net).toHaveBeenCalledTimes(3);
  expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
});

test("una caché con savedAt en el futuro se ignora y se pide red", async () => {
  // Clock skew o sessionStorage editado a mano: una diferencia negativa no
  // debe mantener la entrada viva más allá del TTL.
  seedCache([cachedPart("cpu"), cachedPart("gpu"), cachedPart("storage")], Date.now() + 60_000);
  const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", net);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(net).toHaveBeenCalledTimes(3);
  expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
});

test("una entrada con la clave de caché vieja (sin versión) no se sirve", async () => {
  // Semilla bajo la clave pre-versionado: la carga actual solo lee la clave
  // versionada, así que va a red y reescribe bajo la clave nueva.
  sessionStorage.setItem(
    TPU_LEGACY_CACHE_KEY,
    JSON.stringify({
      savedAt: Date.now(),
      parts: [cachedPart("cpu"), cachedPart("gpu"), cachedPart("storage")],
    }),
  );
  const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", net);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(net).toHaveBeenCalledTimes(3);
  expect(sessionStorage.getItem(TPU_CACHE_KEY)).not.toBeNull();
});

test("una pieza cpu de caché sin socket se descarta y se recarga por red", async () => {
  // mapCpu exige socket; sin él la pieza se descarta, falta la categoría
  // y la caché completa se ignora.
  seedCache([cachedPart("cpu", { socket: undefined }), cachedPart("gpu"), cachedPart("storage")]);
  const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", net);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(net).toHaveBeenCalledTimes(3);
  expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
});

test.each([
  ["cores", "cpu"],
  ["threads", "cpu"],
  ["tdp", "cpu"],
  ["cpuIndex", "cpu"],
  ["cpuGameIndex", "cpu"],
  ["vram", "gpu"],
  ["length", "gpu"],
  ["gpuIndex", "gpu"],
] as const)(
  "una pieza de caché con %s corrupto (%s) se descarta y se recarga por red",
  async (field, category) => {
    // sessionStorage es editable por cualquier código de la página: un string
    // truthy pasaría los checks posteriores (compatibility.ts hace
    // `cpu.tdp ?? 65`) y desactivaría en silencio las comprobaciones de
    // disipación/PSU. Al descartarse la pieza falta su categoría, así que la
    // caché completa se ignora y va a red.
    seedCache([
      cachedPart("cpu", category === "cpu" ? { [field]: "95W" } : {}),
      cachedPart("gpu", category === "gpu" ? { [field]: "95W" } : {}),
      cachedPart("storage"),
    ]);
    const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
    vi.stubGlobal("fetch", net);
    const result = await initTpuRepository();
    expect(result.ok).toBe(true);
    expect(net).toHaveBeenCalledTimes(3);
    expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
  },
);

test("una pieza de caché con null numérico también se descarta", async () => {
  // El null (lo que JSON deja tras NaN/Infinity) tampoco es lo que produce
  // el mapeo de red: la caché solo acepta números finitos.
  seedCache([cachedPart("cpu", { tdp: null }), cachedPart("gpu"), cachedPart("storage")]);
  const net = mockTpuFetch({ cpu: [CPU_RAW], gpu: [GPU_RAW], storage: [SSD_RAW] });
  vi.stubGlobal("fetch", net);
  const result = await initTpuRepository();
  expect(result.ok).toBe(true);
  expect(net).toHaveBeenCalledTimes(3);
  expect(result.categories).toEqual(["cpu", "gpu", "storage"]);
});
