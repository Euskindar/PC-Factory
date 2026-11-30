import type { BuildSelection } from "../types";
import { ASSEMBLY_SERVICE, CATEGORY_ORDER } from "../types";

/** Suma de las piezas seleccionadas. */
export function partsTotal(build: BuildSelection): number {
  return CATEGORY_ORDER.reduce((s, c) => s + (build[c]?.price ?? 0), 0);
}

/** Total del presupuesto: piezas + servicio de montaje (si está activo). */
export function budgetTotal(
  build: BuildSelection,
  assemblyService: boolean,
): number {
  return partsTotal(build) + (assemblyService ? ASSEMBLY_SERVICE.price : 0);
}
