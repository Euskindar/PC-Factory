import { describe, expect, it } from "vitest";
import { urlFormState } from "../data/productUrl";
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

describe("urlFormState", () => {
  it("deja todo editable cuando no hay lectura", () => {
    expect(urlFormState(null)).toEqual({
      nameEditable: true,
      categoryEditable: true,
      priceEditable: true,
      priceFromLink: false,
    });
  });

  it("fija nombre y categoría cuando la ficha se leyó", () => {
    const state = urlFormState(draft());
    expect(state.nameEditable).toBe(false);
    expect(state.categoryEditable).toBe(false);
  });

  it("no deja tocar el precio si salió del enlace", () => {
    const state = urlFormState(draft());
    expect(state.priceEditable).toBe(false);
    expect(state.priceFromLink).toBe(true);
  });

  it("solo deja confirmar el precio cuando no se pudo leer", () => {
    const state = urlFormState(draft({ price: null, candidates: [] }));
    expect(state.nameEditable).toBe(false);
    expect(state.categoryEditable).toBe(false);
    expect(state.priceEditable).toBe(true);
    expect(state.priceFromLink).toBe(false);
  });
});
