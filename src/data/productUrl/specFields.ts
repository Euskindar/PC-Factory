import type { FormFactor, Part, PartCategory } from "../../types";

/**
 * Campos de características por categoría para el alta manual.
 *
 * Son opcionales, pero rellenarlos es lo que convierte la pieza en un
 * componente «real» para el motor de compatibilidad (socket, tipo de RAM,
 * longitud, potencia…). Las claves coinciden con las de `Part`.
 */
export type SpecKind = "text" | "number" | "select" | "list";

export interface SpecField {
  key: keyof Part;
  label: string;
  kind: SpecKind;
  options?: string[];
  placeholder?: string;
  unit?: string;
}

export const SPEC_FIELDS: Record<PartCategory, SpecField[]> = {
  cpu: [
    { key: "socket", label: "Socket", kind: "text", placeholder: "AM5, LGA1700…" },
    { key: "tdp", label: "TDP", kind: "number", unit: "W" },
    { key: "cores", label: "Núcleos", kind: "number" },
    { key: "threads", label: "Hilos", kind: "number" },
  ],
  motherboard: [
    { key: "socket", label: "Socket", kind: "text", placeholder: "AM5, LGA1700…" },
    { key: "chipset", label: "Chipset", kind: "text", placeholder: "B650, Z790…" },
    { key: "ramType", label: "Memoria", kind: "select", options: ["DDR4", "DDR5"] },
    { key: "formFactor", label: "Formato", kind: "select", options: ["ATX", "mATX", "ITX"] },
  ],
  gpu: [
    { key: "length", label: "Longitud", kind: "number", unit: "mm" },
    { key: "vram", label: "VRAM", kind: "number", unit: "GB" },
    { key: "tdp", label: "Consumo", kind: "number", unit: "W" },
  ],
  ram: [
    { key: "ramType", label: "Tipo", kind: "select", options: ["DDR4", "DDR5"] },
    { key: "ramCapacity", label: "Capacidad", kind: "text", placeholder: "32 GB" },
    { key: "ramSpeed", label: "Velocidad", kind: "text", placeholder: "6000 MHz" },
  ],
  storage: [
    { key: "storageCapacity", label: "Capacidad", kind: "text", placeholder: "2 TB" },
    { key: "storageInterface", label: "Interfaz", kind: "select", options: ["NVMe", "SATA"] },
  ],
  psu: [{ key: "wattage", label: "Potencia", kind: "number", unit: "W" }],
  case: [
    { key: "maxGpuLength", label: "GPU máx.", kind: "number", unit: "mm" },
    { key: "maxCoolerHeight", label: "Disipador máx.", kind: "number", unit: "mm" },
    { key: "caseFormFactors", label: "Formatos", kind: "list", placeholder: "ATX, mATX, ITX" },
  ],
  cooler: [
    { key: "coolerType", label: "Tipo", kind: "select", options: ["air", "aio"] },
    { key: "supportedSockets", label: "Sockets", kind: "list", placeholder: "AM5, AM4, LGA1700" },
    { key: "tdpRating", label: "Disipa hasta", kind: "number", unit: "W" },
    { key: "height", label: "Altura", kind: "number", unit: "mm" },
  ],
};

function toFormFactor(value: string): FormFactor | undefined {
  const normalized = value.toLowerCase().replace(/[\s-]/g, "");
  if (normalized === "atx") return "ATX";
  if (normalized === "matx" || normalized === "microatx") return "mATX";
  if (normalized === "itx" || normalized === "miniatx") return "ITX";
  return undefined;
}

/** Convierte los textos del formulario en campos de `Part` (solo los rellenos). */
export function parseSpecs(
  category: PartCategory,
  values: Record<string, string>,
): Partial<Part> {
  const out: Record<string, unknown> = {};

  for (const field of SPEC_FIELDS[category]) {
    const raw = (values[field.key] ?? "").trim();
    if (!raw) continue;

    if (field.kind === "number") {
      const value = Number.parseFloat(raw.replace(",", "."));
      if (Number.isFinite(value) && value > 0) out[field.key] = value;
      continue;
    }

    if (field.kind === "select") {
      if (!field.options || field.options.includes(raw)) out[field.key] = raw;
      continue;
    }

    if (field.kind === "list") {
      const items = raw
        .split(/[,;/]+/)
        .map((item) => item.trim())
        .filter(Boolean);

      if (field.key === "caseFormFactors") {
        const formats = items.map(toFormFactor).filter((item): item is FormFactor => !!item);
        if (formats.length > 0) out[field.key] = formats;
      } else if (items.length > 0) {
        out[field.key] = items.map((item) => item.toUpperCase());
      }
      continue;
    }

    out[field.key] = raw;
  }

  return out as Partial<Part>;
}
