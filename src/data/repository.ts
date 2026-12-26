import type { Part, PartCategory } from "../types";
import { getPartById, getPartsByCategory } from "./catalog";

/**
 * Capa de acceso a datos de componentes.
 *
 * La aplicación solo lee componentes a través de esta interfaz:
 * - `CategoryPicker` consulta las opciones por categoría.
 * - El store resuelve los ids persistidos al rehidratar.
 *
 * Hoy la implementa el catálogo estático local (`catalog.ts`). Cuando
 * exista la API con la base de datos actualizada, bastará con
 * implementar esta misma interfaz (p. ej. con una caché local
 * rellenada en el arranque) y registrarla con `setPartRepository`
 * antes del primer render — la UI, el store y las reglas de
 * compatibilidad no cambian.
 *
 * La interfaz es síncrona a propósito: el fetch asincrono vive en el
 * límite (carga inicial), no en cada consulta de la UI.
 */
export interface PartRepository {
  /** Opciones disponibles para una categoría. Lista de solo lectura:
   *  las implementaciones pueden compartirla entre llamadas. */
  getPartsByCategory(category: PartCategory): readonly Part[];
  getPartById(id: string): Part | undefined;
}

export const localCatalogRepository: PartRepository = {
  getPartsByCategory,
  getPartById,
};

let repository: PartRepository = localCatalogRepository;

export function setPartRepository(next: PartRepository): void {
  repository = next;
}

export function getPartRepository(): PartRepository {
  return repository;
}
