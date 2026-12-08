import { describe, expect, it } from "vitest";
import { getCompatibilityIssues } from "../data/compatibility";
import { draftToPart, parseSpecs } from "../data/productUrl";
import type { ProductDraft } from "../data/productUrl";

function manualDraft(overrides: Partial<ProductDraft> = {}): ProductDraft {
  return {
    url: "",
    store: "Manual",
    title: "Procesador de prueba",
    price: 150,
    candidates: [],
    ...overrides,
  };
}

describe("parseSpecs", () => {
  it("convierte números aceptando unidades y coma decimal", () => {
    const specs = parseSpecs("cpu", {
      socket: "AM5",
      tdp: "120 W",
      cores: "8",
      threads: "16",
    });

    expect(specs).toMatchObject({ socket: "AM5", tdp: 120, cores: 8, threads: 16 });
  });

  it("descarta valores vacíos o no numéricos", () => {
    const specs = parseSpecs("psu", { wattage: "" });
    expect(specs.wattage).toBeUndefined();
    expect(parseSpecs("psu", { wattage: "mucho" }).wattage).toBeUndefined();
    expect(parseSpecs("psu", { wattage: "0" }).wattage).toBeUndefined();
  });

  it("acepta listas separadas por comas y normaliza los formatos", () => {
    expect(parseSpecs("cooler", { supportedSockets: "am5, lga1700" }).supportedSockets).toEqual([
      "AM5",
      "LGA1700",
    ]);
    expect(parseSpecs("case", { caseFormFactors: "ATX, mATX, itx" }).caseFormFactors).toEqual([
      "ATX",
      "mATX",
      "ITX",
    ]);
  });

  it("solo acepta opciones válidas en los desplegables", () => {
    expect(parseSpecs("ram", { ramType: "DDR5" }).ramType).toBe("DDR5");
    expect(parseSpecs("ram", { ramType: "ddr3" }).ramType).toBeUndefined();
  });
});

describe("alta manual", () => {
  it("crea una pieza custom con las características rellenas", () => {
    const part = draftToPart(manualDraft(), {
      name: "Ryzen 7 7800X3D",
      price: 300,
      category: "cpu",
      specs: parseSpecs("cpu", { socket: "AM5", tdp: "120" }),
    });

    expect(part.isCustom).toBe(true);
    expect(part.source?.confidence).toBe("manual");
    expect(part.source?.url).toBe("");
    expect(part.socket).toBe("AM5");
    expect(part.tdp).toBe(120);
    expect(part.brand).toBe("AMD");
  });

  it("usa las specs para que el motor de compatibilidad detecte choques", () => {
    const cpu = draftToPart(manualDraft(), {
      name: "Ryzen 7 7800X3D",
      category: "cpu",
      specs: parseSpecs("cpu", { socket: "AM5" }),
    });
    const motherboard = draftToPart(
      manualDraft({ title: "Placa base de prueba" }),
      {
        name: "Placa base de prueba",
        category: "motherboard",
        specs: parseSpecs("motherboard", { socket: "LGA1700" }),
      },
    );

    expect(getCompatibilityIssues(cpu, { motherboard })).toHaveLength(1);
  });

  it("genera un id estable por datos y distinto entre piezas", () => {
    const input = { name: "Fuente 850W", category: "psu" as const };
    const a = draftToPart(manualDraft(), input);
    const b = draftToPart(manualDraft(), input);
    const c = draftToPart(manualDraft({ title: "Otra fuente" }), {
      name: "Fuente 750W",
      category: "psu",
    });

    expect(a.id).toBe(b.id);
    expect(a.id).not.toBe(c.id);
  });
});
