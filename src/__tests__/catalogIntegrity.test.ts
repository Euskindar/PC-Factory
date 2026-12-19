import { describe, expect, it } from "vitest";
import { CATALOG } from "../data/catalog";
import {
  isStoreId,
  isValidHttpUrl,
  isValidIsoDate,
  isValidStoreOffer,
} from "../data/storeOffers";
import { CATEGORY_ORDER } from "../types";

/**
 * Integridad de los datos opcionales del comparador de precios:
 * - toda oferta del catálogo debe ser válida y llevar fecha de comprobación;
 * - las URLs son http(s), las monedas ISO y las tiendas conocidas;
 * - `query` no puede estar vacío si se rellena (se usa en búsquedas).
 */
describe("integridad del catálogo", () => {
  it("no repite ids y cada pieza tiene categoría conocida y precio finito positivo", () => {
    const ids = new Set<string>();
    for (const part of CATALOG) {
      expect(part.id, "id vacío").not.toBe("");
      expect(ids.has(part.id), `id duplicado: ${part.id}`).toBe(false);
      ids.add(part.id);
      expect(CATEGORY_ORDER, `categoría inválida en ${part.id}`).toContain(part.category);
      expect(Number.isFinite(part.price), `precio no finito en ${part.id}`).toBe(true);
      expect(part.price, `precio no positivo en ${part.id}`).toBeGreaterThan(0);
    }
  });

  it("las ofertas del catálogo son válidas, con tienda conocida y fecha ISO", () => {
    let offersCount = 0;
    for (const part of CATALOG) {
      if (part.offers === undefined) continue;
      const entries = Object.entries(part.offers);
      expect(entries.length, `offers vacío en ${part.id}`).toBeGreaterThan(0);
      for (const [store, offer] of entries) {
        offersCount += 1;
        const label = `${part.id} → ${store}`;
        expect(isStoreId(store), `tienda desconocida: ${label}`).toBe(true);
        expect(isValidStoreOffer(offer), `oferta inválida: ${label}`).toBe(true);
        expect(offer.checkedAt, `oferta sin checkedAt: ${label}`).toBeDefined();
        expect(isValidIsoDate(offer.checkedAt), `checkedAt no ISO: ${label}`).toBe(true);
        if (offer.url !== undefined) {
          expect(isValidHttpUrl(offer.url), `url no http(s): ${label}`).toBe(true);
        }
      }
    }
    expect(offersCount).toBeGreaterThan(0);
  });

  it("las búsquedas curadas (`query`) no están vacías", () => {
    for (const part of CATALOG) {
      if (part.query === undefined) continue;
      expect(typeof part.query, `query no string en ${part.id}`).toBe("string");
      expect(part.query.trim(), `query vacía en ${part.id}`).not.toBe("");
    }
  });
});
