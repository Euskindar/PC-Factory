import type { BuildSelection, Part } from "../types";
import { CATEGORY_ORDER } from "../types";

/**
 * Motor de compatibilidad.
 * Reglas inspiradas en PCPartPicker: socket, tipo de RAM,
 * dimensiones (GPU / disipador / formato), y potencia de la fuente.
 */

/** Consumo estimado de la build en vatios (en carga, aprox.). */
export function estimateTotalDraw(build: BuildSelection): number {
  const cpu = build.cpu?.tdp ?? 65;
  const gpu = build.gpu?.tdp ?? 75; // iGPU por defecto
  const rest = 55; // placa, RAM, almacenamiento, ventiladores
  return Math.round(cpu + gpu + rest);
}

/** Vatios de fuente recomendados (margen 25 %). */
export function requiredPsuWatts(build: BuildSelection): number {
  return Math.ceil(estimateTotalDraw(build) * 1.25);
}

/**
 * Lista de motivos por los que `part` no encaja con `build`.
 * `build` NO debe incluir `part`. Vacía = compatible.
 */
export function getCompatibilityIssues(part: Part, build: BuildSelection): string[] {
  const issues: string[] = [];

  switch (part.category) {
    case "cpu": {
      const mb = build.motherboard;
      if (mb && part.socket && part.socket !== mb.socket) {
        issues.push(
          `Socket ${part.socket} no coincide con el ${mb.socket} de la placa base`,
        );
      }
      const cooler = build.cooler;
      if (cooler && part.socket) {
        if (cooler.supportedSockets && !cooler.supportedSockets.includes(part.socket)) {
          issues.push(`El disipador no soporta el socket ${part.socket}`);
        }
        if (cooler.tdpRating && part.tdp && part.tdp > cooler.tdpRating) {
          issues.push(
            `Disipación insuficiente: la CPU disipa ${part.tdp}W y el disipador rinde hasta ${cooler.tdpRating}W`,
          );
        }
      }
      break;
    }

    case "motherboard": {
      const cpu = build.cpu;
      if (cpu && part.socket && part.socket !== cpu.socket) {
        issues.push(`Socket ${part.socket} no coincide con el ${cpu.socket} de la CPU`);
      }
      const ram = build.ram;
      if (ram && part.ramType && ram.ramType !== part.ramType) {
        issues.push(`La placa admite ${part.ramType} y la RAM seleccionada es ${ram.ramType}`);
      }
      const cs = build["case"];
      if (cs && part.formFactor && !cs.caseFormFactors?.includes(part.formFactor)) {
        issues.push(`Formato ${part.formFactor} no cabe en el chasis`);
      }
      break;
    }

    case "gpu": {
      const cs = build["case"];
      if (cs && part.length && cs.maxGpuLength && part.length > cs.maxGpuLength) {
        issues.push(
          `Mide ${part.length} mm y la caja admite GPUs hasta ${cs.maxGpuLength} mm`,
        );
      }
      const psu = build.psu;
      if (psu && part.tdp && psu.wattage) {
        const needed = requiredPsuWatts({ ...build, gpu: part });
        if (psu.wattage < needed) {
          issues.push(`Requiere ~${needed}W y la fuente actual da ${psu.wattage}W`);
        }
      }
      break;
    }

    case "ram": {
      const mb = build.motherboard;
      if (mb && part.ramType && mb.ramType && part.ramType !== mb.ramType) {
        issues.push(`Es ${part.ramType} y la placa base solo admite ${mb.ramType}`);
      }
      break;
    }

    case "storage":
      // Cualquier NVMe/SATA encaja en el catálogo actual.
      break;

    case "psu": {
      const needed = requiredPsuWatts({ ...build, psu: part });
      if (part.wattage && part.wattage < needed) {
        issues.push(
          `Potencia insuficiente: se recomiendan ${needed}W para esta build`,
        );
      }
      break;
    }

    case "case": {
      const mb = build.motherboard;
      if (mb && part.caseFormFactors && mb.formFactor && !part.caseFormFactors.includes(mb.formFactor)) {
        issues.push(`El chasis no admite placas ${mb.formFactor}`);
      }
      const gpu = build.gpu;
      if (gpu && part.maxGpuLength && gpu.length && gpu.length > part.maxGpuLength) {
        issues.push(`La GPU de ${gpu.length} mm no cabe (máx. ${part.maxGpuLength} mm)`);
      }
      const cooler = build.cooler;
      if (
        cooler &&
        cooler.coolerType === "air" &&
        cooler.height &&
        part.maxCoolerHeight &&
        cooler.height > part.maxCoolerHeight
      ) {
        issues.push(
          `El disipador (${cooler.height} mm) supera la altura máxima de ${part.maxCoolerHeight} mm`,
        );
      }
      break;
    }

    case "cooler": {
      const cpu = build.cpu;
      if (cpu) {
        if (part.supportedSockets && cpu.socket && !part.supportedSockets.includes(cpu.socket)) {
          issues.push(`No soporta el socket ${cpu.socket}`);
        }
        if (part.tdpRating && cpu.tdp && cpu.tdp > part.tdpRating) {
          issues.push(
            `Solo rinde hasta ${part.tdpRating}W y la CPU disipa ${cpu.tdp}W`,
          );
        }
      }
      const cs = build["case"];
      if (
        part.coolerType === "air" &&
        part.height &&
        cs?.maxCoolerHeight &&
        part.height > cs.maxCoolerHeight
      ) {
        issues.push(
          `Altura de ${part.height} mm: la caja permite ${cs.maxCoolerHeight} mm`,
        );
      }
      break;
    }
  }

  return issues;
}

/**
 * Garantiza que la selección sea coherente: elimina cualquier pieza
 * que resulte incompatible con el resto.
 */
export function cleanseSelection(build: BuildSelection): {
  cleaned: BuildSelection;
  cleared: Part[];
} {
  const cleaned: BuildSelection = { ...build };
  const cleared: Part[] = [];

  for (let pass = 0; pass < 12; pass++) {
    let changed = false;
    for (const cat of CATEGORY_ORDER) {
      const part = cleaned[cat];
      if (!part) continue;
      const rest: BuildSelection = { ...cleaned };
      delete rest[cat];
      if (getCompatibilityIssues(part, rest).length > 0) {
        // La placa base es la base de la build: nunca se autoelimina.
        // En un choque con CPU/RAM/disipador, se elimina la otra pieza.
        if (cat === "motherboard") continue;
        delete cleaned[cat];
        cleared.push(part);
        changed = true;
      }
    }
    if (!changed) break;
  }

  return { cleaned, cleared };
}

/** Nº de categorías con pieza seleccionada. */
export function buildProgress(build: BuildSelection): { filled: number; total: number } {
  const filled = CATEGORY_ORDER.filter((c) => build[c]).length;
  return { filled, total: CATEGORY_ORDER.length };
}
