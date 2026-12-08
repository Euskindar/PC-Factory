import { describe, expect, it } from "vitest";
import { hasProductTitle, urlFormState } from "../data/productUrl";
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

  it("deja ajustar el precio aunque salga del enlace", () => {
    const state = urlFormState(draft());
    expect(state.priceEditable).toBe(true);
    expect(state.priceFromLink).toBe(true);
  });

  it("abre el formulario completo cuando solo se leyó la tienda", () => {
    const state = urlFormState(draft({ title: "coolmod.com", price: null, candidates: [] }));
    expect(state.nameEditable).toBe(true);
    expect(state.categoryEditable).toBe(true);
    expect(state.priceEditable).toBe(true);
    expect(state.priceFromLink).toBe(false);
    expect(hasProductTitle(draft({ title: "coolmod.com" }))).toBe(false);
  });

  it("considera un título real aunque venga repetido de la tienda", () => {
    expect(hasProductTitle(draft({ title: "Coolmod RTX 5070" }))).toBe(true);
    expect(hasProductTitle(draft({ title: "   " }))).toBe(false);
  });

  it("solo deja confirmar el precio cuando no se pudo leer", () => {
    const state = urlFormState(draft({ price: null, candidates: [] }));
    expect(state.nameEditable).toBe(false);
    expect(state.categoryEditable).toBe(false);
    expect(state.priceEditable).toBe(true);
    expect(state.priceFromLink).toBe(false);
  });
});
