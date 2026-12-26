import type { PartCategory } from "../../types";

/**
 * Reglas de inferencia de categoría a partir de texto libre (título,
 * categoría de la tienda, breadcrumbs). Deliberadamente conservadoras:
 * si no hay señal clara devuelve `undefined` y la UI deja elegir.
 *
 * Se aplican en dos pasadas:
 *
 * 1. **Sustantivo del producto** («placa base», «procesador»…). Es la
 *    señal más fiable y por eso gana: la ficha de una placa suele hablar de
 *    «procesadores Ryzen compatibles», y sin esta pasada se clasificaba
 *    como CPU. En una placa manda «placa base»; en una CPU, «procesador».
 * 2. **Modelos y palabras sueltas** (B650, RTX, DDR5…), solo si el título
 *    no dice qué es.
 */

const NOUN_RULES: Array<{ category: PartCategory; pattern: RegExp }> = [
  {
    category: "motherboard",
    pattern: /\b(placa base|placas base|motherboard|mainboard)\b/i,
  },
  {
    category: "gpu",
    pattern: /\b(tarjeta grafica|tarjetas graficas|graphics card)\b/i,
  },
  { category: "cpu", pattern: /\b(procesador|procesadores)\b/i },
  {
    category: "ram",
    pattern: /\b(memoria ram|memoria ddr[45]|kit de memoria|modulo de memoria|dimm|so-dimm)\b/i,
  },
  {
    category: "storage",
    pattern: /\b(disco duro|discos duros|unidad ssd|almacenamiento|disco solido)\b/i,
  },
  {
    category: "psu",
    pattern: /\b(fuente de alimentacion|fuente de poder|fuente|power supply)\b/i,
  },
  { category: "case", pattern: /\b(chasis|torre|semitorre|semi-torre)\b/i },
  {
    category: "cooler",
    pattern: /\b(disipador|refrigeracion|refrigeracion liquida|ventilador|ventiladores)\b/i,
  },
];

const MODEL_RULES: Array<{ category: PartCategory; pattern: RegExp }> = [
  {
    category: "gpu",
    pattern: /\b(rtx|gtx|geforce|radeon|nvidia|rx\s?\d{3,4}|arc\s?a\d{3}|gpu)\b/i,
  },
  {
    category: "cpu",
    pattern:
      /\b(ryzen|threadripper|epyc|athlon|core\s?(i[3579]|ultra)|xeon|pentium|celeron|cpu)\b/i,
  },
  {
    category: "motherboard",
    pattern: /\b(chipset|z890|z790|z690|b860|b760|b650e?|b850|x870e?|x670e?|a620)\b/i,
  },
  { category: "ram", pattern: /\b(ddr[45]|ram\b)\b/i },
  { category: "storage", pattern: /\b(ssd|nvme|hdd|m\.2|sata)\b/i },
  { category: "psu", pattern: /\b(psu|80\s?plus|80\+)\b/i },
  { category: "case", pattern: /\b(mid\s?tower|full\s?tower|mini\s?itx case)\b/i },
  {
    category: "cooler",
    pattern: /\b(cooler|aio|liquid cooling|noctua|thermalright|arctic liquid)\b/i,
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

/**
 * Gana el sustantivo que aparece antes en el texto: el título de una ficha
 * empieza por lo que es el producto («Placa Base … compatible con
 * procesadores»), así que la primera mención es la buena.
 */
function firstNoun(haystack: string): PartCategory | undefined {
  let best: { category: PartCategory; index: number } | undefined;
  for (const rule of NOUN_RULES) {
    const match = rule.pattern.exec(haystack);
    if (!match) continue;
    if (!best || match.index < best.index) {
      best = { category: rule.category, index: match.index };
    }
  }
  return best?.category;
}

export function inferCategory(text: string | undefined | null): PartCategory | undefined {
  if (!text) return undefined;
  const haystack = normalize(text);

  const noun = firstNoun(haystack);
  if (noun) return noun;

  for (const rule of MODEL_RULES) {
    if (rule.pattern.test(haystack)) return rule.category;
  }
  return undefined;
}
