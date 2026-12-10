import { describe, expect, it } from "vitest";
import {
  MANUAL_LIMITS,
  cleanText,
  draftToPart,
  normalizeHttpUrl,
  resolveStoreHost,
  resolveStoreInput,
  storeLogoUrl,
  validateManualEntry,
  validateName,
  validatePrice,
  validateStoreInput,
} from "../data/productUrl";

describe("cleanText", () => {
  it("quita controles y marcas invisibles, y colapsa espacios", () => {
    const dirty = "  AMD\u0000 Ryzen\u200B   7 7800X3D  ";
    expect(cleanText(dirty, 100)).toBe("AMD Ryzen 7 7800X3D");
  });

  it("recorta al máximo indicado", () => {
    expect(cleanText("abcdef", 4)).toBe("abcd");
  });
});

describe("normalizeHttpUrl", () => {
  it("añade https a un dominio pegado sin esquema", () => {
    expect(normalizeHttpUrl("www.coolmod.com/producto")).toBe("https://www.coolmod.com/producto");
  });

  it("respeta los enlaces http y https", () => {
    expect(normalizeHttpUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(normalizeHttpUrl("http://example.com/")).toBe("http://example.com/");
  });

  it("rechaza esquemas peligrosos, texto suelto y vacíos", () => {
    expect(normalizeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeHttpUrl("data:text/html,hola")).toBeNull();
    expect(normalizeHttpUrl("mucho texto sin dominio")).toBeNull();
    expect(normalizeHttpUrl("")).toBeNull();
    expect(normalizeHttpUrl("https://")).toBeNull();
  });

  it("rechaza enlaces por encima del límite", () => {
    expect(normalizeHttpUrl("https://example.com/" + "a".repeat(MANUAL_LIMITS.urlMax))).toBeNull();
  });
});

describe("resolveStoreInput", () => {
  it("deja el valor vacío como Manual", () => {
    expect(resolveStoreInput("   ")).toEqual({ store: "Manual" });
  });

  it("reconoce nombres de tienda con su host", () => {
    expect(resolveStoreInput("Coolmod")).toEqual({ store: "Coolmod", host: "coolmod.com" });
    expect(resolveStoreInput("pc componentes")).toEqual({
      store: "pc componentes",
      host: "pccomponentes.com",
    });
  });

  it("trata un dominio suelto como tienda, sin enlace de compra", () => {
    const result = resolveStoreInput("www.coolmod.com");
    expect(result.store).toBe("coolmod.com");
    expect(result.host).toBe("coolmod.com");
    expect(result.url).toBeUndefined();
  });

  it("usa la URL como enlace de compra y su host como tienda", () => {
    const result = resolveStoreInput("https://www.coolmod.com/msi-rtx-5070-ti/?x=1");
    expect(result.store).toBe("coolmod.com");
    expect(result.host).toBe("coolmod.com");
    expect(result.url).toBe("https://www.coolmod.com/msi-rtx-5070-ti/?x=1");
  });

  it("conserva nombres desconocidos sin inventar host ni enlace", () => {
    expect(resolveStoreInput("Tienda de barrio")).toEqual({
      store: "Tienda de barrio",
      host: undefined,
    });
  });
});

describe("validaciones de campos", () => {
  it("exige un nombre con contenido real y limita su longitud", () => {
    expect(validateName("")).toMatch(/Escribe/);
    expect(validateName("ab")).toMatch(/Al menos/);
    expect(validateName("¡¡¡!!!")).toMatch(/no parece/);
    expect(validateName("a".repeat(MANUAL_LIMITS.nameMax + 1))).toMatch(/Como máximo/);
    expect(validateName("Ryzen 7 7800X3D")).toBeUndefined();
  });

  it("exige un precio positivo y con tope de cordura", () => {
    expect(validatePrice(null)).toMatch(/Escribe/);
    expect(validatePrice(0)).toMatch(/mayor que 0/);
    expect(validatePrice(-10)).toMatch(/mayor que 0/);
    expect(validatePrice(Number.NaN)).toMatch(/mayor que 0/);
    expect(validatePrice(MANUAL_LIMITS.priceMax + 1)).toMatch(/Como máximo/);
    expect(validatePrice(1299.95)).toBeUndefined();
  });

  it("acepta tienda vacía o válida y rechaza enlaces peligrosos", () => {
    expect(validateStoreInput("")).toBeUndefined();
    expect(validateStoreInput("Coolmod")).toBeUndefined();
    expect(validateStoreInput("https://www.pccomponentes.com/x")).toBeUndefined();
    expect(validateStoreInput("javascript:alert(1)")).toMatch(/http/);
    expect(validateStoreInput("ftp://x.com/a")).toMatch(/http/);
    expect(validateStoreInput("https://")).toMatch(/no es válido/);
    expect(validateStoreInput("a".repeat(MANUAL_LIMITS.storeMax + 1))).toMatch(/Como máximo/);
  });
});

describe("validateManualEntry", () => {
  it("acepta nombre, precio y categoría, con la tienda vacía", () => {
    const result = validateManualEntry({
      name: "  Fuente  850W ",
      price: 120,
      category: "psu",
    });

    expect(result.ok).toBe(true);
    expect(result.values).toEqual({
      name: "Fuente 850W",
      price: 120,
      category: "psu",
      store: "Manual",
      url: "",
    });
  });

  it("guarda el enlace del producto cuando se pega en la tienda", () => {
    const result = validateManualEntry({
      name: "MSI RTX 5070 Ti",
      price: 1699.95,
      category: "gpu",
      store: "https://www.coolmod.com/msi-rtx-5070-ti/",
    });

    expect(result.ok).toBe(true);
    expect(result.values.store).toBe("coolmod.com");
    expect(result.values.url).toBe("https://www.coolmod.com/msi-rtx-5070-ti/");
  });

  it("marca los tres campos cuando faltan datos", () => {
    const result = validateManualEntry({ name: "", price: null, category: "gpu" });

    expect(result.ok).toBe(false);
    expect(result.errors.name).toBeDefined();
    expect(result.errors.price).toBeDefined();
    expect(result.errors.store).toBeUndefined();
  });

  it("limpia controles y rechaza tiendas con esquema no http", () => {
    const result = validateManualEntry({
      name: "SSD\u0000 NVMe 2 TB",
      price: 90,
      category: "storage",
      store: "javascript:alert(1)",
    });

    expect(result.values.name).toBe("SSD NVMe 2 TB");
    expect(result.ok).toBe(false);
    expect(result.errors.store).toBeDefined();
  });
});

describe("alta manual en la build", () => {
  const base = { url: "", store: "Coolmod", title: "", price: null, candidates: [] };

  it("deduce el socket del modelo y lo marca como inferido", () => {
    const part = draftToPart(base, {
      name: "AMD Ryzen 7 7800X3D",
      price: 320,
      category: "cpu",
    });

    expect(part.isCustom).toBe(true);
    expect(part.brand).toBe("AMD");
    expect(part.socket).toBe("AM5");
    expect(part.source?.url).toBe("");
    expect(part.source?.store).toBe("Coolmod");
    expect(part.source?.confidence).toBe("manual");
    expect(part.highlights).toEqual(["Coolmod", "AM5 · inferido"]);
  });

  it("deja sin specs lo que no se puede deducir", () => {
    const part = draftToPart(base, {
      name: "Fuente Seasonic Focus 850W",
      price: 120,
      category: "psu",
    });

    expect(part.socket).toBeUndefined();
    expect(part.highlights).toEqual(["Coolmod", "añadido a mano"]);
  });

  it("genera un id estable para el mismo componente", () => {
    const input = { name: "Fuente 850W", price: 120, category: "psu" as const };
    const a = draftToPart(base, input);
    const b = draftToPart(base, input);

    expect(a.id).toBe(b.id);
    expect(draftToPart(base, { ...input, name: "Fuente 750W" }).id).not.toBe(a.id);
  });
});

describe("iconos de tienda", () => {
  it("resuelve nombres conocidos y dominios al host del favicon", () => {
    expect(resolveStoreHost("Coolmod")).toBe("coolmod.com");
    expect(resolveStoreHost("Media Markt")).toBe("mediamarkt.es");
    expect(resolveStoreHost("www.coolmod.com")).toBe("coolmod.com");
    expect(resolveStoreHost("Tienda de barrio")).toBeUndefined();
  });

  it("no pide favicon para textos que no son tiendas", () => {
    expect(storeLogoUrl(undefined)).toBeUndefined();
    expect(storeLogoUrl("Manual")).toBeUndefined();
    expect(storeLogoUrl("Coolmod")).toContain("domain=coolmod.com");
  });
});
