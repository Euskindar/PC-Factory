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
      if (mb && part.socket && mb.socket && part.socket !== mb.socket) {
        issues.push(`Socket ${part.socket} no coincide con el ${mb.socket} de la placa base`);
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
      if (cpu && part.socket && cpu.socket && part.socket !== cpu.socket) {
        issues.push(`Socket ${part.socket} no coincide con el ${cpu.socket} de la CPU`);
      }
      const ram = build.ram;
      // Como en la rama "ram", solo hay choque con ambos tipos presentes:
      // sin `ram.ramType` falta el dato (getCompatibilityChecks lo da por
      // pending) y no se afirma incompatibilidad.
      if (ram && part.ramType && ram.ramType && ram.ramType !== part.ramType) {
        issues.push(`La placa admite ${part.ramType} y la RAM seleccionada es ${ram.ramType}`);
      }
      const cs = build["case"];
      // Como en la rama "case", sin `caseFormFactors` no se puede afirmar
      // que la placa no quepa; la rama contraria exige el mismo dato.
      if (
        cs &&
        part.formFactor &&
        cs.caseFormFactors &&
        !cs.caseFormFactors.includes(part.formFactor)
      ) {
        issues.push(`Formato ${part.formFactor} no cabe en el chasis`);
      }
      break;
    }

    case "gpu": {
      const cs = build["case"];
      if (cs && part.length && cs.maxGpuLength && part.length > cs.maxGpuLength) {
        issues.push(`Mide ${part.length} mm y la caja admite GPUs hasta ${cs.maxGpuLength} mm`);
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
        issues.push(`Potencia insuficiente: se recomiendan ${needed}W para esta build`);
      }
      break;
    }

    case "case": {
      const mb = build.motherboard;
      if (
        mb &&
        part.caseFormFactors &&
        mb.formFactor &&
        !part.caseFormFactors.includes(mb.formFactor)
      ) {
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
          issues.push(`Solo rinde hasta ${part.tdpRating}W y la CPU disipa ${cpu.tdp}W`);
        }
      }
      const cs = build["case"];
      if (
        part.coolerType === "air" &&
        part.height &&
        cs?.maxCoolerHeight &&
        part.height > cs.maxCoolerHeight
      ) {
        issues.push(`Altura de ${part.height} mm: la caja permite ${cs.maxCoolerHeight} mm`);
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
        // El choque no se resuelve desde esta rama: las ramas de cpu, ram
        // y case comprueban también contra la placa (socket, ramType,
        // formFactor), así que la contraria se elimina a sí misma en la
        // misma pasada (cae antes si CATEGORY_ORDER la procesa primero;
        // después si no). Este «continue» solo evita que la placa caiga
        // por un choque que su contraria resolverá.
        // Fijado por customPartCompatibility.test.ts y persistence.test.tsx.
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

/** Categorías con pieza (`filled`) sobre el total de categorías (`total`). */
export function buildProgress(build: BuildSelection): { filled: number; total: number } {
  const filled = CATEGORY_ORDER.filter((c) => build[c]).length;
  return { filled, total: CATEGORY_ORDER.length };
}

/** Identificador estable de cada comprobación de compatibilidad. */
export type CompatibilityCheckId =
  | "socket"
  | "ram"
  | "formFactor"
  | "gpuLength"
  | "coolerHeight"
  | "psu";

export type CompatibilityCheckStatus = "ok" | "fail" | "pending";

export interface CompatibilityCheck {
  id: CompatibilityCheckId;
  label: string;
  status: CompatibilityCheckStatus;
  detail: string;
}

/**
 * Comprobaciones estructuradas para la tarjeta de compatibilidad del resumen.
 * Reutiliza las reglas de `getCompatibilityIssues` y `requiredPsuWatts`.
 * Devuelve siempre los seis checks en orden; `pending` = faltan datos.
 */
export function getCompatibilityChecks(build: BuildSelection): CompatibilityCheck[] {
  const checks: CompatibilityCheck[] = [];
  const cpu = build.cpu;
  const mb = build.motherboard;
  const ram = build.ram;
  const gpu = build.gpu;
  const cs = build["case"];
  const cooler = build.cooler;
  const psu = build.psu;

  // 1. Socket CPU ↔ placa base
  if (!cpu || !mb) {
    checks.push({
      id: "socket",
      label: "Socket CPU",
      status: "pending",
      detail: "Elige CPU y placa base",
    });
  } else if (!cpu.socket || !mb.socket) {
    checks.push({
      id: "socket",
      label: "Socket CPU",
      status: "pending",
      detail: "Sin datos de socket",
    });
  } else {
    const issues = getCompatibilityIssues(cpu, { motherboard: mb });
    checks.push({
      id: "socket",
      label: "Socket CPU",
      status: issues.length > 0 ? "fail" : "ok",
      detail: issues.length > 0 ? issues[0] : `${cpu.socket} en CPU y placa`,
    });
  }

  // 2. Tipo de RAM placa ↔ memoria
  if (!mb || !ram) {
    checks.push({
      id: "ram",
      label: "Tipo de RAM",
      status: "pending",
      detail: "Elige placa base y memoria RAM",
    });
  } else if (!ram.ramType || !mb.ramType) {
    checks.push({
      id: "ram",
      label: "Tipo de RAM",
      status: "pending",
      detail: "Sin datos de tipo de RAM",
    });
  } else {
    const issues = getCompatibilityIssues(ram, { motherboard: mb });
    checks.push({
      id: "ram",
      label: "Tipo de RAM",
      status: issues.length > 0 ? "fail" : "ok",
      detail: issues.length > 0 ? issues[0] : `${ram.ramType} compatible`,
    });
  }

  // 3. Formato placa ↔ chasis
  if (!mb || !cs) {
    checks.push({
      id: "formFactor",
      label: "Formato placa/chasis",
      status: "pending",
      detail: "Elige placa base y chasis",
    });
  } else if (!mb.formFactor || !cs.caseFormFactors?.length) {
    checks.push({
      id: "formFactor",
      label: "Formato placa/chasis",
      status: "pending",
      detail: "Sin datos de formato",
    });
  } else {
    const issues = getCompatibilityIssues(mb, { case: cs });
    checks.push({
      id: "formFactor",
      label: "Formato placa/chasis",
      status: issues.length > 0 ? "fail" : "ok",
      detail: issues.length > 0 ? issues[0] : `${mb.formFactor} admitido por el chasis`,
    });
  }

  // 4. Largo de GPU ↔ chasis
  if (!gpu || !cs) {
    checks.push({
      id: "gpuLength",
      label: "Largo de GPU",
      status: "pending",
      detail: "Elige tarjeta gráfica y chasis",
    });
  } else if (!gpu.length || !cs.maxGpuLength) {
    checks.push({
      id: "gpuLength",
      label: "Largo de GPU",
      status: "pending",
      detail: "Sin medidas de longitud",
    });
  } else {
    // Solo el chasis: la regla de fuente se evalúa en su propio check.
    const issues = getCompatibilityIssues(gpu, { case: cs });
    checks.push({
      id: "gpuLength",
      label: "Largo de GPU",
      status: issues.length > 0 ? "fail" : "ok",
      detail:
        issues.length > 0
          ? issues[0]
          : `${gpu.length} mm · máx. ${cs.maxGpuLength} mm`,
    });
  }

  // 5. Altura del disipador ↔ chasis
  if (!cooler || !cs) {
    checks.push({
      id: "coolerHeight",
      label: "Altura del disipador",
      status: "pending",
      detail: "Elige refrigeración y chasis",
    });
  } else if (!cooler.coolerType) {
    // Tipo desconocido no puede darse por líquido: se informa pending,
    // igual que el resto de checks cuando faltan datos, en vez de afirmar
    // "Líquida" sin haberlo verificado.
    checks.push({
      id: "coolerHeight",
      label: "Altura del disipador",
      status: "pending",
      detail: "Sin datos de tipo",
    });
  } else if (cooler.coolerType === "aio") {
    checks.push({
      id: "coolerHeight",
      label: "Altura del disipador",
      status: "ok",
      detail: "Líquida · sin límite de altura",
    });
  } else if (!cooler.height || !cs.maxCoolerHeight) {
    checks.push({
      id: "coolerHeight",
      label: "Altura del disipador",
      status: "pending",
      detail: "Sin medidas de altura",
    });
  } else {
    const issues = getCompatibilityIssues(cooler, { case: cs });
    checks.push({
      id: "coolerHeight",
      label: "Altura del disipador",
      status: issues.length > 0 ? "fail" : "ok",
      detail:
        issues.length > 0
          ? issues[0]
          : `${cooler.height} mm · máx. ${cs.maxCoolerHeight} mm`,
    });
  }

  // 6. Margen de la fuente
  if (!psu) {
    checks.push({
      id: "psu",
      label: "Margen de fuente",
      status: "pending",
      detail: "Elige una fuente",
    });
  } else if (!psu.wattage) {
    checks.push({
      id: "psu",
      label: "Margen de fuente",
      status: "pending",
      detail: "Sin potencia declarada",
    });
  } else {
    // Contrato de getCompatibilityIssues: `build` NO debe incluir la pieza
    // que se comprueba. Hoy la rama "psu" solo lee vatios y no mira
    // build.psu, pero una regla futura que comparara contra otros
    // componentes se evaluaría contra la propia fuente.
    const issues = getCompatibilityIssues(psu, { ...build, psu: undefined });
    checks.push({
      id: "psu",
      label: "Margen de fuente",
      status: issues.length > 0 ? "fail" : "ok",
      detail:
        issues.length > 0
          ? issues[0]
          : `${psu.wattage} W · necesita ${requiredPsuWatts(build)} W`,
    });
  }

  return checks;
}
