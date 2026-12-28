import { CATEGORY_ORDER } from "../types";
import type { Part, PartCategory } from "../types";
import { getPartRepository, setPartRepository } from "./repository";
import { getPartsByCategory as getLocalParts } from "./catalog";

/**
 * Integración con la API MCP gratuita de TechPowerUp (subconjunto curado,
 * fines académicos/demostración). Cubre CPU, GPU y SSD; el resto de
 * categorías se mantienen con el catálogo local.
 *
 * Fuente: https://www.techpowerup.com/database-licensing/
 * Atribución mostrada en el footer de la app.
 */

/**
 * Categorías que cubre TPU: unión con nombre compartida por
 * MCP_ENDPOINTS, TPU_CATEGORIES, mcpCall y fetchTpuCategory. Un endpoint
 * nuevo no puede colarse: MCP_ENDPOINTS rechaza claves ajenas a la unión
 * y TPU_TOOLS/TPU_MAPPERS (Records con clave obligatoria) fuerzan a
 * declarar herramienta y mapper de la categoría añadida.
 */
type TpuCategory = "cpu" | "gpu" | "storage";

const MCP_ENDPOINTS: Partial<Record<TpuCategory, string>> = {
  cpu: "https://www.techpowerup.com/cpu-specs/api/mcp",
  gpu: "https://www.techpowerup.com/gpu-specs/api/mcp",
  storage: "https://www.techpowerup.com/ssd-specs/api/mcp",
};

// Categorías que produce TPU: derivadas de las claves de MCP_ENDPOINTS,
// sin duplicar la lista a mano. La caché de sesión solo acepta estas:
// el resto de categorías vienen del catálogo local. El cast es seguro:
// las claves solo pueden ser miembros de TpuCategory (ninguna otra
// compila contra el tipo de MCP_ENDPOINTS).
const TPU_CATEGORIES: ReadonlyArray<TpuCategory> = Object.keys(MCP_ENDPOINTS) as TpuCategory[];

// Timeout de las llamadas MCP de TPU (ms): evita que la hidratación
// quede colgada en silencio si el servicio no responde.
const TPU_TIMEOUT_MS = 10_000;

// Caché de sesión de las piezas ya mapeadas (cpu/gpu/storage): evita
// repetir los 3 endpoints de TPU en cada recarga de la app.
// Al cambiar los heurísticos de mapeo/precio, subir TPU_SCHEMA_VERSION:
// la clave vieja deja de leerse y la caché se reconstruye por red en vez
// de servir material obsoleto hasta que expire el TTL (12 h).
const TPU_SCHEMA_VERSION = 1;
// Exportada para que los tests de la caché de sesión usen la clave real en
// vez de un literal duplicado que se desincronice al subir la versión.
export const TPU_CACHE_KEY = `pc-factory:tpu:v${TPU_SCHEMA_VERSION}`;
const TPU_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

type McpResult = {
  result?: { content?: Array<{ type: string; text: string }> };
  error?: { message?: string };
};

async function mcpCall<T>(
  category: TpuCategory,
  tool: string,
  args: Record<string, unknown>,
): Promise<T | null> {
  const url = MCP_ENDPOINTS[category];
  if (!url) return null;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      signal: AbortSignal.timeout(TPU_TIMEOUT_MS),
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: tool, arguments: args },
      }),
    });
  } catch (err) {
    // Aborto por timeout: se relanza con un mensaje legible conservando el
    // error original como cause (la motivación es el diagnóstico, no colgar:
    // Promise.allSettled solo se cuelga de promesas que nunca se resuelven,
    // no de una rejection). AbortSignal.timeout rechaza con "TimeoutError"
    // (no "AbortError"), así que se aceptan ambos nombres.
    if (
      err instanceof DOMException &&
      (err.name === "TimeoutError" || err.name === "AbortError")
    ) {
      throw new Error("TPU MCP timeout: " + category, { cause: err });
    }
    throw err;
  }
  if (!res.ok) throw new Error(`TPU MCP ${category} ${res.status}`);
  const json = (await res.json()) as McpResult;
  if (json.error) throw new Error(json.error.message ?? "MCP error");
  const text = json.result?.content?.find((c) => c.type === "text")?.text;
  if (!text) return null;
  return JSON.parse(text) as T;
}

export function normalizeSocket(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim();
  // "Intel Socket 1700" -> "LGA1700", "AMD Socket AM5" -> "AM5", "AMD Socket AM4" -> "AM4"
  const intel = s.match(/Intel Socket\s*(\d+)/i);
  if (intel) return `LGA${intel[1]}`;
  const amd = s.match(/AMD Socket\s*(AM\d+|s?TRX?\d*|SP\d+)/i);
  if (amd) return amd[1].toUpperCase();
  return s;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function cpuPerfIndices(cores: number, threads: number, baseClockMhz: number, tdpW: number) {
  // Heurística simple para el subconjunto gratuito (demo). No sustituye benchmarks reales.
  const multi = cores * 2 + threads * 0.8 + baseClockMhz / 500 + tdpW / 30;
  const single = baseClockMhz / 60 + Math.min(cores, 8) * 1.5;
  const cpuIndex = clamp(Math.round((multi / 120) * 100), 25, 100);
  const cpuGameIndex = clamp(Math.round((single / 95) * 100), 25, 100);
  return { cpuIndex, cpuGameIndex };
}

function gpuPerfIndex(
  relativePerformance?: { score: number; isEstimated: boolean } | null,
): number {
  if (!relativePerformance || typeof relativePerformance.score !== "number") return 50;
  // TPU: RTX 3080 = 100. Normalizamos a escala 0-100 usada por la app (4090 ~195 -> 100).
  return clamp(Math.round((relativePerformance.score / 195) * 100), 20, 100);
}

function estimateCpuPrice(cores: number, threads: number): number {
  // Estimación orientativa demo; TPU no expone precios.
  const base = 120 + cores * 18 + threads * 4;
  return Math.round(base / 10) * 10;
}

function estimateGpuPrice(tdp: number, vram: number, perf: number): number {
  const base = 150 + perf * 8 + vram * 6 + tdp * 0.4;
  return Math.round(base / 10) * 10;
}

function estimateSsdPrice(capacityGB: number, seqReadMbs: number): number {
  const base = 40 + (capacityGB / 1000) * 55 + seqReadMbs / 200;
  return Math.round(base / 5) * 5;
}

function brandAccent(brand: string): string {
  const b = brand.toLowerCase();
  if (b.includes("intel")) return "#2e7df6";
  if (b.includes("amd") || b.includes("radeon")) return "#e0523a";
  if (b.includes("nvidia") || b.includes("geforce")) return "#76b900";
  if (b.includes("samsung")) return "#2d7ff9";
  if (b.includes("western") || b.includes("wd")) return "#1a73e8";
  if (b.includes("crucial") || b.includes("micron")) return "#4f8cff";
  // Gris neutro: cuando la paleta se unificó, los fallbacks por categoría
  // (storage, gpu y resto) devolvieron el mismo valor, así que el
  // parámetro `category` quedó muerto y se retiró de la firma.
  return "#9aa0a8";
}

/**
 * Normaliza la fecha de salida a ISO "YYYY-MM-DD" para poder ordenar
 * de forma consistente. TPU devuelve CPU en ISO y GPU/SSD en texto
 * ("Oct 12th, 2022"); se unifica a ISO (las que ya lo son se dejan igual).
 */
function normalizeReleased(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,\s*(\d{4})/);
  if (m) {
    const months: Record<string, string> = {
      jan: "01",
      feb: "02",
      mar: "03",
      apr: "04",
      may: "05",
      jun: "06",
      jul: "07",
      aug: "08",
      sep: "09",
      oct: "10",
      nov: "11",
      dec: "12",
    };
    const month = months[m[1].toLowerCase().slice(0, 3)];
    if (month) {
      const day = m[2].padStart(2, "0");
      return `${m[3]}-${month}-${day}`;
    }
  }
  return undefined;
}

type TpuCpu = {
  id: number;
  url?: string;
  manufacturer: string;
  name: string;
  codename?: string;
  socket?: string;
  cores: number;
  threads: number;
  baseClockMhz: number;
  tdpW: number;
  processNm?: number;
  cacheL1Kb?: number;
  cacheL2Kb?: number;
  cacheL3Kb?: number;
  memChannels?: number;
  memSpeedMhz?: number;
  mobile?: boolean;
  server?: boolean;
  released?: string;
  _type?: string;
};
type TpuGpu = {
  id: number;
  url?: string;
  manufacturer: string;
  name: string;
  released?: string;
  mobile?: boolean;
  workstation?: boolean;
  igp?: boolean;
  chip?: { name: string; architecture?: string };
  shaders?: number;
  tmus?: number;
  rops?: number;
  memSize?: number;
  memType?: string;
  memBusWidth?: number;
  tdp?: number;
  interface?: string;
  slots?: string;
  length?: number;
  powerPlugs?: string;
  outputs?: string;
  relativePerformance?: { score: number; isEstimated: boolean };
  _type?: string;
};
type TpuSsd = {
  id: number;
  url?: string;
  manufacturer: string;
  name: string;
  capacityGB: number;
  interface?: string;
  protocol?: string;
  formFactor?: string;
  seqReadMbs?: number;
  seqWriteMbs?: number;
  enduranceTbw?: number;
  warrantyYears?: number;
  dram?: string;
  hmb?: boolean;
  released?: string;
  _type?: string;
};

export function mapCpu(c: TpuCpu): Part | null {
  if (c._type === "withheld") return null;
  if (c.mobile || c.server) return null; // PC de escritorio
  const socket = normalizeSocket(c.socket);
  if (!socket) return null;
  const { cpuIndex, cpuGameIndex } = cpuPerfIndices(c.cores, c.threads, c.baseClockMhz, c.tdpW);
  return {
    id: `tpu-cpu-${c.id}`,
    name: `${c.manufacturer} ${c.name}`.replace(/\s+/g, " ").trim(),
    category: "cpu",
    brand: c.manufacturer,
    price: estimateCpuPrice(c.cores, c.threads),
    image: c.manufacturer.toLowerCase().includes("intel") ? "intel" : "amd",
    accent: brandAccent(c.manufacturer),
    highlights: [`${c.cores} núcleos · ${c.threads} hilos`, `${socket} · ${c.tdpW}W`],
    socket,
    cores: c.cores,
    threads: c.threads,
    tdp: c.tdpW,
    released: normalizeReleased(c.released),
    cpuIndex,
    cpuGameIndex,
  };
}

export function mapGpu(g: TpuGpu): Part | null {
  if (g._type === "withheld") return null;
  if (g.mobile || g.workstation || g.igp) return null;
  const vramGb = g.memSize ? Math.round(g.memSize / 1024) : undefined;
  const gpuIndex = gpuPerfIndex(g.relativePerformance);
  const tdp = g.tdp ?? 200;
  const name = `${g.manufacturer} ${g.name}`.replace(/\s+/g, " ").trim();
  const brandKey = /nvidia|geforce/i.test(name)
    ? "nvidia"
    : /amd|radeon/i.test(name)
      ? "amd"
      : /intel|arc/i.test(name)
        ? "intel"
        : g.manufacturer.toLowerCase();
  return {
    id: `tpu-gpu-${g.id}`,
    name,
    category: "gpu",
    brand: g.manufacturer,
    price: estimateGpuPrice(tdp, vramGb ?? 8, gpuIndex),
    image: brandKey,
    accent: brandAccent(g.manufacturer),
    highlights: [
      `${vramGb ?? "?"} GB ${g.memType ?? ""}`.trim(),
      `${g.length ? `${g.length} mm · ` : ""}${tdp}W TDP`,
    ],
    vram: vramGb,
    length: g.length,
    tdp,
    released: normalizeReleased(g.released),
    gpuIndex,
  };
}

export function mapSsd(s: TpuSsd): Part | null {
  if (s._type === "withheld") return null;
  const capGb = s.capacityGB;
  const capacity = capGb >= 1000 ? `${capGb / 1000} TB` : `${capGb} GB`;
  const iface = /NVMe|PCIe/i.test(`${s.protocol ?? ""} ${s.interface ?? ""}`) ? "NVMe" : "SATA";
  const name = `${s.manufacturer} ${s.name} ${capacity}`.replace(/\s+/g, " ").trim();
  return {
    id: `tpu-ssd-${s.id}`,
    name,
    category: "storage",
    brand: s.manufacturer,
    price: estimateSsdPrice(capGb, s.seqReadMbs ?? 3000),
    image: s.manufacturer.toLowerCase().includes("samsung")
      ? "samsung"
      : /wd|western/i.test(s.manufacturer)
        ? "wd"
        : /crucial|micron/i.test(s.manufacturer)
          ? "crucial"
          : s.manufacturer.toLowerCase().replace(/\s+/g, ""),
    accent: brandAccent(s.manufacturer),
    highlights: [
      `${iface} · ${capacity}`,
      s.seqReadMbs ? `Lectura ${s.seqReadMbs} MB/s` : (s.formFactor ?? "SSD"),
    ],
    storageCapacity: capacity,
    storageInterface: iface,
    released: normalizeReleased(s.released),
  };
}

/**
 * Herramienta y mapper por categoría en Records con clave obligatoria:
 * con un ternario, una categoría nueva de TpuCategory caía en silencio a
 * la rama SSD (search_ssds/mapSsd) y etiquetaba mal las piezas; así no
 * compila hasta declarar herramienta y mapper explícitos.
 */
const TPU_TOOLS: Record<TpuCategory, string> = {
  cpu: "search_cpus",
  gpu: "search_gpu_cards",
  storage: "search_ssds",
};

const TPU_MAPPERS: Record<TpuCategory, (raw: TpuCpu | TpuGpu | TpuSsd) => Part | null> = {
  cpu: (raw) => mapCpu(raw as TpuCpu),
  gpu: (raw) => mapGpu(raw as TpuGpu),
  storage: (raw) => mapSsd(raw as TpuSsd),
};

async function fetchTpuCategory(category: TpuCategory): Promise<Part[]> {
  const data = await mcpCall<{ results?: Array<TpuCpu | TpuGpu | TpuSsd> }>(
    category,
    TPU_TOOLS[category],
    { query: "" },
  );
  const results = data?.results ?? [];
  const mapped = results
    .map((r) => TPU_MAPPERS[category](r))
    .filter((p): p is Part => p !== null);
  return mapped;
}

export interface TpuLoadResult {
  ok: boolean;
  categories: PartCategory[];
  counts: Partial<Record<PartCategory, number>>;
  error?: string;
}

/** Forma guardada en la caché de sesión de TPU. */
type TpuCacheEntry = { savedAt: number; parts: Part[] };

/**
 * Lee la caché de sesión con las piezas ya mapeadas. Devuelve null si no
 * hay entrada, el JSON es inválido, ha caducado el TTL, falla el acceso a
 * sessionStorage (p. ej. modo privado) o, tras validar, no están completas
 * las tres categorías de TPU (en ese caso se recarga por red).
 */
function readTpuCache(): Part[] | null {
  try {
    const raw = sessionStorage.getItem(TPU_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TpuCacheEntry;
    if (typeof parsed.savedAt !== "number") return null;
    // savedAt en el futuro (clock skew o sessionStorage editado a mano):
    // la diferencia sería negativa y la entrada no caducaría nunca.
    if (parsed.savedAt > Date.now()) return null;
    if (Date.now() - parsed.savedAt > TPU_CACHE_TTL_MS) return null;
    if (!Array.isArray(parsed.parts) || parsed.parts.length === 0) return null;
    // sessionStorage es editable por cualquier código de la página y puede
    // contener piezas de una versión anterior: se descartan las inválidas.
    const parts = parsed.parts.filter(isValidCachedPart);
    // La caché solo se escribe cuando las 3 categorías vinieron de red: si
    // la validación pierde alguna (o no queda ninguna), se trata como miss
    // y se recarga por red en vez de servir un catálogo parcial con ok:true.
    const present = new Set(parts.map((p) => p.category));
    return TPU_CATEGORIES.every((cat) => present.has(cat)) ? parts : null;
  } catch {
    return null;
  }
}

/** Cadena no vacía (campo de texto obligatorio o elemento de highlights). */
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Número finito o campo ausente (los consumidores tienen defaults). */
function isFiniteNumberOrAbsent(value: unknown): boolean {
  return value === undefined || (typeof value === "number" && Number.isFinite(value));
}

/**
 * Campos numéricos opcionales que mapCpu/mapGpu producen y que
 * compatibility.ts consume en comparaciones (`part.tdp > cooler.tdpRating`,
 * `cpu.tdp ?? 65`…): una entrada manipulada con un string u objeto truthy
 * pasaría los guards de verdad y desactivaría en silencio las
 * comprobaciones de disipación/PSU. La ausencia sí es válida: los
 * consumidores ya tienen defaults (?? 65 / ?? 75). El `satisfies` exige que
 * cada nombre sea clave real de Part; añadir un campo numérico al mapeo
 * obliga a incluirlo aquí.
 */
const CACHED_NUMERIC_FIELDS = [
  "cores",
  "threads",
  "tdp",
  "cpuIndex",
  "cpuGameIndex",
  "vram",
  "length",
  "gpuIndex",
] as const satisfies readonly (keyof Part)[];

/**
 * Valida la forma de una pieza leída de la caché de sesión: campos
 * obligatorios, precio finito, categoría dentro de las de TPU,
 * highlights no vacío (siempre se consume como array de strings), el
 * campo que exige la lógica de cada categoría (socket en cpu), los
 * campos numéricos opcionales (si vienen, han de ser números finitos)
 * y `released` (si viene, ha de ser string: el mapeo de red solo produce
 * eso, vía normalizeReleased).
 */
function isValidCachedPart(value: unknown): value is Part {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    isNonEmptyString(p.id) &&
    isNonEmptyString(p.name) &&
    isNonEmptyString(p.brand) &&
    isNonEmptyString(p.image) &&
    isNonEmptyString(p.accent) &&
    typeof p.price === "number" &&
    Number.isFinite(p.price) &&
    typeof p.category === "string" &&
    // TPU solo produce cpu/gpu/storage: una entrada manipulada con otra
    // categoría podría secuestrar el catálogo local de esa categoría.
    TPU_CATEGORIES.includes(p.category as TpuCategory) &&
    Array.isArray(p.highlights) &&
    p.highlights.length > 0 &&
    p.highlights.every(isNonEmptyString) &&
    CACHED_NUMERIC_FIELDS.every((field) => isFiniteNumberOrAbsent(p[field])) &&
    // `released` se consume en el sort de PartBox con localeCompare: una
    // entrada editada a mano con un no-string (123, {...}) reventaría el
    // memo de ordenación. Se rechaza para que la caché caiga a la red.
    (p.released === undefined || typeof p.released === "string") &&
    // mapCpu exige socket: una pieza cpu de caché sin él pasaría la
    // validación y desactivaría en silencio las comprobaciones de
    // socket/PSU en compatibility.ts.
    (p.category !== "cpu" || isNonEmptyString(p.socket))
  );
}

/** Guarda las piezas mapeadas en la caché de sesión; falla en silencio. */
function writeTpuCache(parts: Part[]): void {
  try {
    const entry: TpuCacheEntry = { savedAt: Date.now(), parts };
    sessionStorage.setItem(TPU_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Incluye QuotaExceededError: la caché es una optimización, nunca esencial.
  }
}

/**
 * Construye y registra el repositorio híbrido: las categorías traídas de
 * TPU (red o caché) se sirven de esas piezas y el resto cae al catálogo
 * local. Compartido por el camino de red y el de caché.
 */
function buildRepository(fetched: Partial<Record<PartCategory, Part[]>>): void {
  const byId = new Map<string, Part>();
  for (const cat of Object.keys(fetched) as PartCategory[]) {
    for (const p of fetched[cat] ?? []) byId.set(p.id, p);
  }
  // Las categorías no cubiertas por TPU siguen viniendo del catálogo local:
  // se derivan de CATEGORY_ORDER evitando TPU_CATEGORIES, sin listarlas a mano.
  for (const cat of CATEGORY_ORDER) {
    // `cat` es PartCategory: el cast acota a la unión estrecha para el
    // includes; las categorías fuera de TPU_CATEGORIES dan false y caen
    // al catálogo local, que es justo el comportamiento buscado.
    if (TPU_CATEGORIES.includes(cat as TpuCategory)) continue;
    for (const p of getLocalParts(cat)) byId.set(p.id, p);
  }

  const prev = getPartRepository();
  setPartRepository({
    getPartsByCategory(category: PartCategory): readonly Part[] {
      const tpu = fetched[category];
      if (tpu && tpu.length > 0) return tpu;
      return prev.getPartsByCategory(category);
    },
    getPartById(id: string): Part | undefined {
      return byId.get(id) ?? prev.getPartById(id);
    },
  });
}

/**
 * Agrupa piezas por categoría (en el orden de CATEGORY_ORDER) y cuenta
 * cuántas hay de cada una. Compartido por las ramas de caché y de red.
 */
function groupAndCount(parts: Part[]): {
  fetched: Partial<Record<PartCategory, Part[]>>;
  categories: PartCategory[];
  counts: Partial<Record<PartCategory, number>>;
} {
  const fetched: Partial<Record<PartCategory, Part[]>> = {};
  for (const p of parts) {
    (fetched[p.category] ??= []).push(p);
  }
  const categories = CATEGORY_ORDER.filter((cat) => (fetched[cat]?.length ?? 0) > 0);
  const counts: Partial<Record<PartCategory, number>> = {};
  for (const cat of categories) counts[cat] = fetched[cat]?.length ?? 0;
  return { fetched, categories, counts };
}

/**
 * Carga el subconjunto gratuito de TPU para CPU/GPU/SSD y registra un
 * repositorio híbrido: TPU para esas categorías, catálogo local para el resto.
 * Puede llamarse tras el primer render: main.tsx renderiza primero con el
 * catálogo local y, al terminar esta carga, invoca refreshFromRepository().
 *
 * Si la caché de sesión sigue dentro del TTL, se reutilizan las piezas
 * mapeadas y no se toca la red.
 */
export async function initTpuRepository(): Promise<TpuLoadResult> {
  const categories = TPU_CATEGORIES;

  // Caché de sesión: si hay piezas recientes, se evitan los 3 fetch.
  const cached = readTpuCache();
  if (cached) {
    const { fetched, categories: hitCategories, counts: hitCounts } = groupAndCount(cached);
    buildRepository(fetched);
    return { ok: true, categories: hitCategories, counts: hitCounts, error: undefined };
  }

  const results = await Promise.allSettled(categories.map((c) => fetchTpuCategory(c)));
  const errors: string[] = [];
  const allParts: Part[] = [];
  results.forEach((r, i) => {
    const cat = categories[i];
    if (r.status === "fulfilled" && r.value.length > 0) {
      allParts.push(...r.value);
    } else {
      errors.push(cat);
      // Fallback por categoría: mantener catálogo local
    }
  });

  const { fetched, categories: loadedCategories, counts } = groupAndCount(allParts);
  buildRepository(fetched);

  // Solo se cachea el catálogo completo: guardar una carga parcial dejaría
  // una categoría vacía durante 12 h; si algo falló, el próximo arranque
  // reintenta la red.
  if (errors.length === 0) {
    writeTpuCache(allParts);
  }

  return {
    ok: errors.length < categories.length,
    categories: loadedCategories,
    counts,
    error: errors.length ? `Fallback local en: ${errors.join(", ")}` : undefined,
  };
}

export function isTpuPart(part: Part): boolean {
  return part.id.startsWith("tpu-");
}

export function tpuAttribution(): string {
  return "Datos de CPU/GPU/SSD: TechPowerUp (subconjunto gratuito, fines académicos/demostración).";
}
