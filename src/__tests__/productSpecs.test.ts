import { describe, expect, it } from "vitest";
import { getCompatibilityIssues } from "../data/compatibility";
import { cpuSocket, inferSocket, motherboardSocket } from "../data/productUrl/specs";
import { draftToPart } from "../data/productUrl/toPart";
import type { ProductDraft } from "../data/productUrl/types";

const base: ProductDraft = { url: "", store: "Coolmod", title: "", price: null, candidates: [] };

describe("socket de CPU deducido del modelo", () => {
  it("reconoce las series actuales de AMD", () => {
    expect(cpuSocket("AMD Ryzen 7 7800X3D 8-Core")).toBe("AM5");
    expect(cpuSocket("Procesador AMD Ryzen 9 9950X3D")).toBe("AM5");
    expect(cpuSocket("AMD Ryzen 5 8600G")).toBe("AM5");
    expect(cpuSocket("AMD Ryzen 5 5600X")).toBe("AM4");
    expect(cpuSocket("AMD Ryzen 7 5800X3D")).toBe("AM4");
  });

  it("reconoce Intel por generación", () => {
    expect(cpuSocket("Intel Core i5-14600K")).toBe("LGA1700");
    expect(cpuSocket("Intel Core i7-12700K")).toBe("LGA1700");
    expect(cpuSocket("Intel Core i7-10700K")).toBe("LGA1200");
    expect(cpuSocket("Intel Core i9-9900K")).toBe("LGA1151");
    expect(cpuSocket("Intel Core Ultra 7 265K")).toBe("LGA1851");
  });

  it("respeta el socket escrito en el título", () => {
    expect(cpuSocket("AMD Ryzen 5 5600X (Socket AM4)")).toBe("AM4");
    expect(cpuSocket("Procesador Intel LGA 1700 i5-12400F")).toBe("LGA1700");
  });

  it("no inventa socket cuando el título no dice nada", () => {
    expect(cpuSocket("Procesador AMD Ryzen")).toBeUndefined();
    expect(cpuSocket("Ventilador RGB 120 mm")).toBeUndefined();
  });
});

describe("socket de placa base deducido del chipset", () => {
  it("asigna AM5 a los chipsets AMD actuales", () => {
    expect(motherboardSocket("GIGABYTE B650 Eagle Placa Base")).toBe("AM5");
    expect(motherboardSocket("ASUS ROG STRIX X870E-E Gaming WiFi")).toBe("AM5");
    expect(motherboardSocket("MSI MAG B550 Tomahawk")).toBe("AM4");
  });

  it("asigna LGA1700 y LGA1851 a los chipsets Intel", () => {
    expect(motherboardSocket("ASUS TUF Gaming B760-PLUS WiFi")).toBe("LGA1700");
    expect(motherboardSocket("MSI MPG Z790 Edge")).toBe("LGA1700");
    expect(motherboardSocket("ASUS ROG Maximus Z890 Hero")).toBe("LGA1851");
  });

  it("solo deduce socket en CPU y placa base", () => {
    expect(inferSocket("gpu", "ASUS TUF RTX 4070")).toBeUndefined();
    expect(inferSocket("psu", "Seasonic Focus 850W")).toBeUndefined();
  });
});

describe("pieza traída por enlace con socket inferido", () => {
  it("rellena el socket de la CPU y puede casar con la placa", () => {
    const cpu = draftToPart(base, {
      name: "AMD Ryzen 7 7800X3D",
      price: 320,
      category: "cpu",
    });
    const board = draftToPart(base, {
      name: "GIGABYTE B650 Eagle Placa Base",
      price: 150,
      category: "motherboard",
    });

    expect(cpu.socket).toBe("AM5");
    expect(board.socket).toBe("AM5");
    expect(cpu.highlights).toContain("AM5 · inferido");
    expect(getCompatibilityIssues(cpu, { motherboard: board })).toEqual([]);
    expect(getCompatibilityIssues(board, { cpu })).toEqual([]);
  });

  it("una CPU sin socket no bloquea las placas base", () => {
    const cpu = draftToPart(base, {
      name: "Procesador AMD Ryzen",
      price: 320,
      category: "cpu",
    });
    const board = draftToPart(base, {
      name: "GIGABYTE B650 Eagle Placa Base",
      price: 150,
      category: "motherboard",
    });

    expect(cpu.socket).toBeUndefined();
    expect(getCompatibilityIssues(board, { cpu })).toEqual([]);
  });
});
