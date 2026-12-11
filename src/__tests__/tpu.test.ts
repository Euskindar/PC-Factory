import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { initTpuRepository, mapCpu, mapGpu, mapSsd, normalizeSocket } from "../data/tpu";

/**
 * Pruebas de las funciones puras de mapeo de TechPowerUp (sin red ni
 * sessionStorage): normalización de socket y transformación/filtrado de
 * CPU, GPU y SSD antes de entrar en el repositorio híbrido.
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

const TPU_CACHE_KEY = "pc-factory:tpu:v1";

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
