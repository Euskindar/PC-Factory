import type { PartCategory } from "../../types";

/**
 * Deducción de specs desde el nombre del producto.
 *
 * Las piezas traídas por enlace no publican ficha técnica, pero el socket
 * (la spec que decide si una CPU y una placa base encajan) se puede leer
 * del modelo o del chipset, que sí aparecen en el título de la tienda:
 *
 *   «AMD Ryzen 7 7800X3D»          → AM5
 *   «Intel Core i5-14600K»          → LGA1700
 *   «GIGABYTE B650 Eagle»           → AM5
 *
 * Es una heurística conservadora: si el título no da una pista clara,
 * devuelve `undefined` y la compatibilidad no se pronuncia (mejor no
 * bloquear que bloquear con un dato inventado).
 */

/** Socket escrito tal cual en el título («… Socket AM5», «LGA 1700»). */
const EXPLICIT_SOCKET = /\b(AM3\+?|AM4|AM5|sTR5|sTRX4|sTR4|LGA\s?-?\s?\d{3,4})\b/i;

function normalizeSocket(raw: string): string {
  return raw.replace(/\s+/g, "").replace("+", "").toUpperCase();
}

/** Chipset de placa base → socket. Los más recientes primero. */
const MOTHERBOARD_CHIPSETS: Array<[RegExp, string]> = [
  [/\b(X870E?|B850|B840|X670E?|B650E?|A620)\b/i, "AM5"],
  [/\b(X570|B550|A520|X470|B450|A320)\b/i, "AM4"],
  [/\b(Z890|B860|H810|W880)\b/i, "LGA1851"],
  [/\b(Z790|B760|H770|Z690|H670|B660|H610|W680)\b/i, "LGA1700"],
  [/\b(Z590|B560|H570|H510|W580)\b/i, "LGA1200"],
];

/** `Socket AM5` o un `AM4`/`LGA1700` suelto en el título. */
function explicitSocket(text: string): string | undefined {
  const match = EXPLICIT_SOCKET.exec(text);
  return match ? normalizeSocket(match[1]) : undefined;
}

/** Socket de una CPU a partir del modelo. */
export function cpuSocket(text: string): string | undefined {
  const explicit = explicitSocket(text);
  if (explicit) return explicit;

  // Threadripper usa sus propias plataformas.
  if (/\bthreadripper\b/i.test(text)) {
    const tr = /\bthreadripper(?:\s+pro)?\s+(\d)\d{3}/i.exec(text);
    const series = tr?.[1];
    if (series === "7") return "sTR5";
    if (series === "5" || series === "3") return "sTRX4";
    if (series === "2" || series === "1") return "sTR4";
  }

  // Intel Core Ultra 200S (serie 2) → LGA1851.
  if (/\bcore\s+ultra\s+(?:[579]\s+)?2\d{2}[A-Z]{0,2}\b/i.test(text)) {
    return "LGA1851";
  }

  // Intel Core i3/i5/i7/i9-NNNNN: el número de generación manda.
  const intel = /\bi[3579][-\s]?(\d{1,2})\d{3}[A-Z]{0,2}\b/i.exec(text);
  if (intel) {
    const generation = Number(intel[1]);
    if (generation >= 12 && generation <= 14) return "LGA1700";
    if (generation === 10 || generation === 11) return "LGA1200";
    if (generation >= 6 && generation <= 9) return "LGA1151";
  }

  // AMD Ryzen N NNNN: el primer dígito del modelo marca la serie.
  const ryzen = /\bryzen\s+[3579]\s+(\d)\d{3}[A-Z0-9]*\b/i.exec(text);
  if (ryzen) {
    const series = Number(ryzen[1]);
    if (series >= 7) return "AM5";
    if (series >= 2) return "AM4";
  }

  return undefined;
}

/** Socket de una placa base a partir del chipset del título. */
export function motherboardSocket(text: string): string | undefined {
  const explicit = explicitSocket(text);
  if (explicit) return explicit;
  for (const [pattern, socket] of MOTHERBOARD_CHIPSETS) {
    if (pattern.test(text)) return socket;
  }
  return undefined;
}

/** Socket deducible de una pieza, si su categoría lo admite. */
export function inferSocket(category: PartCategory, text: string): string | undefined {
  if (category === "cpu") return cpuSocket(text);
  if (category === "motherboard") return motherboardSocket(text);
  return undefined;
}
