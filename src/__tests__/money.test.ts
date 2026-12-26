import { describe, expect, it } from "vitest";
import { formatMoney, hasMixedCurrencies, totalsByCurrency } from "../data/money";
import { CATALOG } from "../data/catalog";
import { ASSEMBLY_SERVICE } from "../types";
import type { BuildSelection, Part } from "../types";

describe("formatMoney", () => {
  it("formatea en euros con separador de miles a la española", () => {
    expect(formatMoney(479)).toBe("479 €");
    expect(formatMoney(1699.95)).toBe("1.699,95 €");
    expect(formatMoney(3322)).toBe("3.322 €");
    expect(formatMoney(1234567.5)).toBe("1.234.567,5 €");
  });

  it("no inventa decimales que no existen", () => {
    expect(formatMoney(30)).toBe("30 €");
    expect(formatMoney(0)).toBe("0 €");
  });

  it("mantiene la divisa real de una tienda extranjera (sin convertir)", () => {
    // No se convierte: si una tienda publica dólares, se dice.
    expect(formatMoney(338.76, "USD")).toContain("US$");
  });
});

describe("totalsByCurrency", () => {
  const part = (over: Partial<Part>): Part => ({
    ...CATALOG[0],
    ...over,
  });

  it("suma todo en una línea cuando la build es en euros", () => {
    const build: BuildSelection = {
      cpu: part({ price: 479 }),
      gpu: part({ price: 1000, currency: "EUR" }),
    };

    expect(totalsByCurrency(build, true)).toEqual([
      { currency: "EUR", total: 479 + 1000 + ASSEMBLY_SERVICE.price },
    ]);
  });

  it("devuelve 0 € con la build vacía", () => {
    expect(totalsByCurrency({}, false)).toEqual([{ currency: "EUR", total: 0 }]);
  });

  it("separa una pieza en otra divisa en vez de sumarla a ciegas", () => {
    const build: BuildSelection = {
      cpu: part({ price: 479 }),
      gpu: part({ price: 1000, currency: "USD" }),
    };

    const totals = totalsByCurrency(build, false);
    expect(totals).toHaveLength(2);
    expect(totals[0]).toEqual({ currency: "EUR", total: 479 });
    expect(totals[1]).toEqual({ currency: "USD", total: 1000 });
    expect(hasMixedCurrencies(build)).toBe(true);
  });
});
