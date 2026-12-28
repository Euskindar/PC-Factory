import { describe, expect, it } from "vitest";
import { roundCents } from "../data/money";
import { parsePrice } from "../data/productUrl/price";

describe("roundCents", () => {
  it("conserva los importes con máximo dos decimales", () => {
    expect(roundCents(479)).toBe(479);
    expect(roundCents(399.95)).toBe(399.95);
    expect(roundCents(0.01)).toBe(0.01);
  });

  it("lleva el tercer decimal y más a céntimos", () => {
    expect(roundCents(399.999)).toBe(400);
    expect(roundCents(12.3456)).toBe(12.35);
    expect(roundCents(12.344)).toBe(12.34);
    expect(roundCents(0.004)).toBe(0);
  });

  it("normaliza los artefactos binarios de las sumas", () => {
    // 0.1 + 0.2 = 0.30000000000000004 en double; a céntimos es 0,30.
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
  });

  it("es idempotente", () => {
    for (const value of [479, 399.95, 399.999, 0.1 + 0.2]) {
      expect(roundCents(roundCents(value))).toBe(roundCents(value));
    }
  });

  it("un precio escrito con 3 decimales se emite a céntimos", () => {
    // Cadena del campo editable: parsePrice("399,999") → 399.999 y el
    // onCommit de PartPrice recibe 400, nunca el valor sin redondear.
    const parsed = parsePrice("399,999");
    expect(parsed).not.toBeNull();
    expect(roundCents(parsed as number)).toBe(400);
  });
});