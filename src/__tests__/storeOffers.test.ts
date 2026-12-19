import { describe, expect, it } from "vitest";
import {
  STORES,
  effectivePartPrice,
  isValidHttpUrl,
  isValidIsoDate,
  isValidStoreOffer,
  isStoreId,
  offerPrice,
  partReferencePrice,
  priceInfo,
  priceOverrideFor,
  storeLinks,
} from "../data/storeOffers";
import type { Part, StoreOffer } from "../types";

function makePart(overrides: Partial<Part> = {}): Part {
  return {
    id: "cpu-test",
    name: "AMD Ryzen 7 9800X3D",
    category: "cpu",
    brand: "AMD",
    price: 479,
    image: "amd",
    accent: "#ff5c35",
    highlights: ["8 núcleos", "AM5"],
    ...overrides,
  };
}

describe("STORES", () => {
  it("define las cuatro tiendas del MVP en orden estable", () => {
    expect(STORES.map((s) => s.id)).toEqual(["pccomponentes", "amazon", "coolmod", "pcbox"]);
    expect(STORES.map((s) => s.label)).toEqual([
      "PcComponentes",
      "Amazon",
      "Coolmod",
      "PCBox",
    ]);
  });

  it("genera búsquedas https con el término codificado", () => {
    const query = 'Ryzen 7 9800X3D "especial" & gráfica';
    const encoded = encodeURIComponent(query);
    for (const store of STORES) {
      const url = store.searchUrl(query);
      expect(url.startsWith("https://")).toBe(true);
      expect(url).toContain(encoded);
      expect(() => new URL(url)).not.toThrow();
    }
    expect(STORES[0].searchUrl("Ryzen 7 9800X3D")).toBe(
      "https://www.pccomponentes.com/buscar/?query=Ryzen%207%209800X3D",
    );
    expect(STORES[1].searchUrl("RTX 5070")).toBe("https://www.amazon.es/s?k=RTX%205070");
    expect(STORES[2].searchUrl("RTX 5070")).toBe(
      "https://www.coolmod.com/#01cc/fullscreen/m=and&q=RTX%205070",
    );
    expect(STORES[3].searchUrl("RTX 5070")).toBe(
      "https://www.pcbox.com/search?q=RTX%205070",
    );
  });
});

describe("oferta más barata y precio de referencia", () => {
  it("sin ofertas usa el precio base", () => {
    const part = makePart();
    expect(offerPrice(part)).toBeUndefined();
    expect(partReferencePrice(part)).toBe(479);
  });

  it("elige la oferta más barata en la moneda de la pieza", () => {
    const part = makePart({
      offers: {
        pccomponentes: { price: 469, url: "https://www.pccomponentes.com/cpu" },
        amazon: { price: 459 },
        coolmod: { price: 450, currency: "USD" },
        pcbox: { price: 475 },
      },
    });
    expect(offerPrice(part)).toBe(459);
    expect(partReferencePrice(part)).toBe(459);
    expect(priceInfo(part)).toMatchObject({ value: 459, origin: "offer", store: "amazon" });
  });

  it("asume la moneda de la pieza si la oferta no trae moneda", () => {
    const eur = makePart({ offers: { coolmod: { price: 440 } } });
    expect(offerPrice(eur)).toBe(440);

    const usd = makePart({ price: 500, currency: "USD", offers: { coolmod: { price: 420 } } });
    expect(offerPrice(usd)).toBe(420);

    const otherCurrency = makePart({
      price: 500,
      currency: "USD",
      offers: { coolmod: { price: 420, currency: "EUR" } },
    });
    expect(offerPrice(otherCurrency)).toBeUndefined();
    expect(partReferencePrice(otherCurrency)).toBe(500);
  });

  it("descarta importes no válidos y resuelve empates por orden de tiendas", () => {
    const part = makePart({
      offers: {
        pccomponentes: { price: Number.NaN },
        amazon: { price: 400 },
        coolmod: { price: 400 },
        pcbox: { price: -5 },
      },
    });
    expect(priceInfo(part)).toEqual({ value: 400, origin: "offer", store: "amazon" });
  });

  it("incluye la fecha de comprobación de la oferta elegida", () => {
    const part = makePart({
      offers: { amazon: { price: 389, checkedAt: "2026-12-19T10:00:00.000Z" } },
    });
    expect(priceInfo(part)).toEqual({
      value: 389,
      origin: "offer",
      store: "amazon",
      checkedAt: "2026-12-19T10:00:00.000Z",
    });
  });
});

describe("precio efectivo y procedencia", () => {
  it("sin ofertas ni override es estimado", () => {
    const part = makePart();
    expect(effectivePartPrice(part)).toBe(479);
    expect(priceInfo(part)).toEqual({ value: 479, origin: "estimated" });
  });

  it("el override manual manda sobre la oferta más barata", () => {
    const part = makePart({ offers: { amazon: { price: 389 } } });
    expect(effectivePartPrice(part, 370)).toBe(370);
    expect(priceInfo(part, 370)).toEqual({ value: 370, origin: "override" });
  });

  it("solo lee overrides propios y válidos", () => {
    expect(priceOverrideFor({ "cpu-test": 370 }, "cpu-test")).toBe(370);
    expect(priceOverrideFor({ "cpu-test": 0 }, "cpu-test")).toBeUndefined();
    expect(priceOverrideFor({ "cpu-test": Number.NaN }, "cpu-test")).toBeUndefined();
    const inherited = Object.create({ "cpu-test": 300 }) as Record<string, number>;
    expect(priceOverrideFor(inherited, "cpu-test")).toBeUndefined();
    expect(priceOverrideFor(undefined, "cpu-test")).toBeUndefined();
  });
});

describe("storeLinks", () => {
  it("sin ofertas ofrece búsquedas en todas las tiendas con el nombre de la pieza", () => {
    const links = storeLinks(makePart());
    expect(links.map((l) => l.store)).toEqual(["pccomponentes", "amazon", "coolmod", "pcbox"]);
    expect(links.every((l) => l.price === null && !l.direct && !l.best)).toBe(true);
    const query = encodeURIComponent("AMD Ryzen 7 9800X3D");
    expect(links[0].href).toBe(`https://www.pccomponentes.com/buscar/?query=${query}`);
    expect(links[1].href).toBe(`https://www.amazon.es/s?k=${query}`);
    expect(links[2].href).toBe(
      `https://www.coolmod.com/#01cc/fullscreen/m=and&q=${query}`,
    );
    expect(links[3].href).toBe(`https://www.pcbox.com/search?q=${query}`);
  });

  it("usa query curada si existe (recortada) y si no el nombre", () => {
    const links = storeLinks(makePart({ query: "  RTX 5070 Ti  " }));
    expect(links[1].href).toBe("https://www.amazon.es/s?k=RTX%205070%20Ti");

    const blank = storeLinks(makePart({ query: "   " }));
    expect(blank[1].href).toContain(encodeURIComponent("AMD Ryzen 7 9800X3D"));
  });

  it("ordena por precio, enlaza a la ficha si hay URL y marca solo la más barata", () => {
    const part = makePart({
      offers: {
        pccomponentes: {
          price: 160,
          url: "https://www.pccomponentes.com/cpu",
          checkedAt: "2026-12-19T10:00:00.000Z",
        },
        amazon: { price: 150, url: "https://www.amazon.es/dp/B0TEST" },
        coolmod: { price: 170 },
      },
    });
    const links = storeLinks(part);
    expect(links.map((l) => l.store)).toEqual(["amazon", "pccomponentes", "coolmod", "pcbox"]);

    const [amazon, pccomponentes, coolmod, pcbox] = links;
    expect(amazon).toMatchObject({
      price: 150,
      currency: "EUR",
      href: "https://www.amazon.es/dp/B0TEST",
      direct: true,
      best: true,
    });
    expect(pccomponentes).toMatchObject({
      price: 160,
      href: "https://www.pccomponentes.com/cpu",
      direct: true,
      best: false,
    });
    expect(coolmod).toMatchObject({ price: 170, direct: false, best: false });
    expect(coolmod.href).toBe(
      "https://www.coolmod.com/#01cc/fullscreen/m=and&q=AMD%20Ryzen%207%209800X3D",
    );
    expect(pcbox).toMatchObject({ price: null, direct: false, best: false });
    expect(pcbox.href).toContain("https://www.pcbox.com/search?q=");
  });

  it("no marca más barata si solo hay una oferta con precio", () => {
    const links = storeLinks(
      makePart({ offers: { amazon: { price: 150, url: "https://www.amazon.es/dp/B0TEST" } } }),
    );
    expect(links[0].store).toBe("amazon");
    expect(links[0].best).toBe(false);
    expect(links.slice(1).map((l) => l.store)).toEqual(["pccomponentes", "coolmod", "pcbox"]);
  });

  it("las ofertas en otra moneda no compiten como mejor precio", () => {
    const part = makePart({
      offers: {
        pccomponentes: { price: 470, currency: "EUR" },
        amazon: { price: 100, currency: "USD" },
        coolmod: { price: 450, currency: "EUR" },
      },
    });
    expect(offerPrice(part)).toBe(450);
    const links = storeLinks(part);
    expect(links.find((l) => l.store === "amazon")).toMatchObject({
      price: 100,
      currency: "USD",
      best: false,
    });
    expect(links.find((l) => l.store === "coolmod")).toMatchObject({ best: true });
    expect(links.find((l) => l.store === "pccomponentes")).toMatchObject({ best: false });
  });

  it("para una pieza custom usa source.url como ficha directa de su tienda", () => {
    const part = makePart({
      isCustom: true,
      price: 1699.95,
      name: "MSI GeForce RTX 5070 Ti",
      source: {
        url: "https://www.coolmod.com/msi-rtx-5070-ti",
        store: "coolmod.com",
        fetchedAt: "2026-12-07T00:00:00.000Z",
        confidence: "json-ld",
      },
    });
    const links = storeLinks(part);
    expect(links).toHaveLength(4);
    expect(links[0]).toMatchObject({
      store: "coolmod",
      price: null,
      href: "https://www.coolmod.com/msi-rtx-5070-ti",
      direct: true,
      best: false,
    });
    expect(links.slice(1).map((l) => l.store)).toEqual(["pccomponentes", "amazon", "pcbox"]);
    expect(links.slice(1).every((l) => !l.direct)).toBe(true);
  });

  it("si la tienda custom no es fija añade una entrada source directa", () => {
    const part = makePart({
      isCustom: true,
      source: {
        url: "https://www.mediamarkt.es/es/producto/gpu",
        store: "mediamarkt.es",
        fetchedAt: "2026-12-07T00:00:00.000Z",
        confidence: "manual",
      },
    });
    const links = storeLinks(part);
    expect(links).toHaveLength(5);
    expect(links[0]).toMatchObject({
      store: "source",
      label: "mediamarkt.es",
      price: null,
      href: "https://www.mediamarkt.es/es/producto/gpu",
      direct: true,
      best: false,
    });
    expect(links.slice(1).map((l) => l.store)).toEqual([
      "pccomponentes",
      "amazon",
      "coolmod",
      "pcbox",
    ]);
  });

  it("no acepta URLs no http(s) en ofertas ni en la ficha custom", () => {
    const malicious = makePart({
      isCustom: true,
      offers: { amazon: { price: 10, url: "javascript:alert(1)" } },
      source: {
        url: "javascript:alert(2)",
        store: "amazon.es",
        fetchedAt: "2026-12-07T00:00:00.000Z",
        confidence: "manual",
      },
    });
    const links = storeLinks(malicious);
    expect(links).toHaveLength(4);
    expect(links.every((l) => !l.href.startsWith("javascript:"))).toBe(true);
    expect(links.find((l) => l.store === "amazon")).toMatchObject({
      price: 10,
      direct: false,
    });
  });
});

describe("validadores de ofertas", () => {
  const valid: StoreOffer = {
    price: 158,
    url: "https://www.pccomponentes.com/ficha",
    currency: "EUR",
    checkedAt: "2026-12-19T10:00:00.000Z",
    source: "manual",
  };

  it("acepta ofertas completas y mínimas", () => {
    expect(isValidStoreOffer(valid)).toBe(true);
    expect(isValidStoreOffer({ price: 1 })).toBe(true);
  });

  it.each([
    ["null", null],
    ["array", []],
    ["precio 0", { price: 0 }],
    ["precio negativo", { price: -1 }],
    ["precio NaN", { price: Number.NaN }],
    ["precio texto", { price: "10" }],
    ["url no http", { price: 10, url: "javascript:alert(1)" }],
    ["url vacía", { price: 10, url: "" }],
    ["moneda inválida", { price: 10, currency: "euros" }],
    ["moneda minúscula", { price: 10, currency: "eur" }],
    ["fecha inválida", { price: 10, checkedAt: "ayer" }],
    ["origen inválido", { price: 10, source: "cron" }],
  ])("rechaza %s", (_name, value) => {
    expect(isValidStoreOffer(value)).toBe(false);
  });

  it("reconoce tiendas, URLs http y fechas ISO", () => {
    expect(isStoreId("amazon")).toBe(true);
    expect(isStoreId("mediamarkt")).toBe(false);
    expect(isStoreId(5)).toBe(false);

    expect(isValidHttpUrl("https://www.coolmod.com/x")).toBe(true);
    expect(isValidHttpUrl("http://example.com")).toBe(true);
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpUrl("ftp://example.com")).toBe(false);
    expect(isValidHttpUrl("")).toBe(false);
    expect(isValidHttpUrl(123)).toBe(false);

    expect(isValidIsoDate("2026-12-19")).toBe(true);
    expect(isValidIsoDate("2026-12-19T10:00:00.000Z")).toBe(true);
    expect(isValidIsoDate("2026-12-19T10:00:00+01:00")).toBe(true);
    expect(isValidIsoDate("ayer")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });
});
