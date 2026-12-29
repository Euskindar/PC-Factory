import { createElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PartPrice } from "../components/PartPrice";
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

  it("resuelve las fronteras de medio céntimo que fallan en binario", () => {
    // 1.005 * 100 = 100.49999999999999 en double; a céntimos debe ser 1,01.
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(1.015)).toBe(1.02);
    expect(roundCents(0.145)).toBe(0.15);
    expect(roundCents(2.675)).toBe(2.68);
  });

  it("es simétrico en signo", () => {
    expect(roundCents(-1.005)).toBe(-1.01);
    expect(roundCents(-1.015)).toBe(-1.02);
    expect(roundCents(-12.344)).toBe(-12.34);
    expect(roundCents(-12.3456)).toBe(-12.35);
    expect(Object.is(roundCents(-0.004), 0)).toBe(true);
  });

  it("normaliza los artefactos binarios de las sumas", () => {
    // 0.1 + 0.2 = 0.30000000000000004 en double; a céntimos es 0,30.
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
  });

  it("es idempotente", () => {
    for (const value of [479, 399.95, 399.999, 1.005, 0.1 + 0.2]) {
      expect(roundCents(roundCents(value))).toBe(roundCents(value));
    }
  });

  it("la cadena del campo editable se redondea antes de emitirse", () => {
    const parsed = parsePrice("399,999");
    expect(parsed).not.toBeNull();
    expect(roundCents(parsed as number)).toBe(400);
  });

  it("PartPrice emite en onCommit el precio redondeado a céntimos", () => {
    const onCommit = vi.fn();
    render(createElement(PartPrice, { value: 479, label: "Precio de CPU", onCommit }));
    const input = screen.getByLabelText("Precio de CPU");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "399,999" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(400);
  });

  it("PartPrice no emite importes que redondean a 0 céntimos", () => {
    const onCommit = vi.fn();
    render(createElement(PartPrice, { value: 479, label: "Precio de CPU", onCommit }));
    const input = screen.getByLabelText("Precio de CPU");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "0,004" } });
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
  });
});
