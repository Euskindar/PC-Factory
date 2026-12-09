import { describe, expect, it } from "vitest";
import { hasProductTitle } from "../data/productUrl";
import type { ProductDraft } from "../data/productUrl";

function draft(overrides: Partial<ProductDraft> = {}): ProductDraft {
  return {
    url: "https://www.coolmod.com/producto/",
    store: "coolmod.com",
    title: "Tarjeta gráfica",
    price: 1699.95,
    candidates: [{ value: 1699.95, source: "jina", confidence: "high", raw: "1.699,95 €" }],
    ...overrides,
  };
}

describe("hasProductTitle", () => {
  it("considera un título real aunque venga repetido de la tienda", () => {
    expect(hasProductTitle(draft({ title: "Coolmod RTX 5070" }))).toBe(true);
    expect(hasProductTitle(draft({ title: "   " }))).toBe(false);
  });

  it("no toma el dominio de la tienda por un título de producto", () => {
    expect(hasProductTitle(draft({ title: "coolmod.com" }))).toBe(false);
    expect(hasProductTitle(draft({ title: "COOLMOD.COM", store: "coolmod.com" }))).toBe(false);
  });
});
