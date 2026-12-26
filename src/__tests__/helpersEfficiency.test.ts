import { describe, expect, it, vi } from "vitest";
import { detectCurrency } from "../data/productUrl/price";
import { formatMoney } from "../data/money";
import { getPartsByCategory } from "../data/catalog";
import type { Part } from "../types";

describe("detectCurrency (regex precompilados)", () => {
  it("detecta EUR por símbolo", () => {
    expect(detectCurrency("1.699,95 €")).toBe("EUR");
  });

  it("detecta USD por código y por símbolo", () => {
    expect(detectCurrency("USD 19.99")).toBe("USD");
    expect(detectCurrency("$19.99")).toBe("USD");
  });

  it("devuelve undefined sin moneda detectable", () => {
    expect(detectCurrency(undefined)).toBeUndefined();
    expect(detectCurrency("sin moneda")).toBeUndefined();
  });
});

describe("formatMoney (formateadores memoizados)", () => {
  it("formatea EUR con agrupación es-ES", () => {
    expect(formatMoney(1234.5, "EUR")).toBe("1.234,5 €");
  });

  it("memoiza el formateador de USD: Intl.NumberFormat se construye una sola vez", () => {
    // Comparar dos llamadas (`a === b`) no prueba nada: los strings serían
    // iguales con o sin caché. La memoización se observa en que el
    // constructor de Intl solo se invoque una vez por moneda.
    const spy = vi.spyOn(Intl, "NumberFormat");
    try {
      formatMoney(1234.5, "USD");
      formatMoney(6789.01, "USD");
      // La aserción va dentro del try: mockRestore() también limpia el
      // historial de llamadas y un expect fuera vería 0.
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("XXX es un código ISO válido (\"no currency\") y no lanza: se pinta con ¤", () => {
    // Comportamiento real del módulo (igual que antes del memo): ICU acepta
    // XXX y lo formatea con el símbolo genérico ¤, sin pasar por el catch.
    expect(formatMoney(10, "XXX")).toBe("10\u00a0\u00a4");
  });

  it("cae al fallback número + código cuando Intl rechaza la moneda", () => {
    // "US" no es un código ISO 4217 válido → Intl lanza RangeError y
    // formatMoney devuelve el fallback "10 US".
    expect(formatMoney(10, "US")).toContain("US");
    // Segunda llamada con el código ya anotado como no soportado: sin throw.
    expect(formatMoney(20, "US")).toContain("US");
  });
});

describe("getPartsByCategory (precálculo por categoría)", () => {
  it("devuelve [] para categorías servidas por TPU", () => {
    expect(getPartsByCategory("cpu")).toEqual([]);
  });

  it("devuelve solo piezas de la categoría pedida", () => {
    const rams = getPartsByCategory("ram");
    expect(rams.length).toBeGreaterThan(0);
    expect(rams.every((p) => p.category === "ram")).toBe(true);
  });

  it("reutiliza la misma lista entre llamadas (prueba del precálculo)", () => {
    expect(getPartsByCategory("ram")).toBe(getPartsByCategory("ram"));
  });

  it("devuelve la lista congelada: la caché compartida no es mutable", () => {
    const rams = getPartsByCategory("ram");
    expect(Object.isFrozen(rams)).toBe(true);
    // Módulos ESM → strict mode: mutar la lista congelada lanza TypeError.
    expect(() => (rams as Part[]).push(rams[0])).toThrow(TypeError);
  });
});
