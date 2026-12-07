import type { PartCategory } from "../../types";

/**
 * Reglas de inferencia de categoría a partir de texto libre (título,
 * categoría de la tienda, breadcrumbs). Deliberadamente conservadoras:
 * si no hay señal clara devuelve `undefined` y la UI deja elegir.
 *
 * El orden importa: las señales más específicas van antes que las
 * genéricas ("tarjeta gráfica" antes que "gráfica", "placa base" antes
 * que "base").
 */
const RULES: Array<{ category: PartCategory; pattern: RegExp }> = [
  {
    category: "gpu",
    pattern:
      /\b(rtx|gtx|geforce|radeon|nvidia|rx\s?\d{3,4}|arc\s?a\d{3}|tarjeta grafica|tarjetas graficas|graphics card|gpu)\b/i,
  },
  {
    category: "cpu",
    pattern:
      /\b(ryzen|threadripper|epyc|athlon|core\s?(i[3579]|ultra)|xeon|pentium|celeron|procesador|cpu)\b/i,
  },
  {
    category: "motherboard",
    pattern:
      /\b(placa base|motherboard|mainboard|chipset|z890|z790|z690|b860|b760|b650e?|b850|x870e?|x670e?|a620)\b/i,
  },
  { category: "ram", pattern: /\b(ddr[45]|memoria ram|ram\b|dimm|so-dimm)\b/i },
  { category: "storage", pattern: /\b(ssd|nvme|hdd|disco duro|m\.2|sata|almacenamiento)\b/i },
  {
    category: "psu",
    pattern: /\b(fuente de alimentacion|fuente|psu|power supply|80\s?plus|80\+)\b/i,
  },
  {
    category: "case",
    pattern: /\b(chasis|torre|mid\s?tower|full\s?tower|mini\s?itx case|semi.?tower)\b/i,
  },
  {
    category: "cooler",
    pattern:
      /\b(disipador|refrigeracion|cooler|aio|liquid cooling|ventilador|noctua|thermalright|arctic liquid)\b/i,
  },
];

/**
 * Normaliza tildes para que "gráfica" y "grafica" caigan en la misma
 * regla sin duplicar patrones.
 */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function inferCategory(text: string | undefined | null): PartCategory | undefined {
  if (!text) return undefined;
  const haystack = normalize(text);
  for (const rule of RULES) {
    if (rule.pattern.test(haystack)) return rule.category;
  }
  return undefined;
}
