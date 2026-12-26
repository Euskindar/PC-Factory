import { describe, expect, it } from "vitest";
import { amazonAsin, readerCandidates } from "../data/productUrl";

describe("amazonAsin", () => {
  it.each([
    ["https://www.amazon.es/AMD-Ryzen-7800X3D/dp/B0BTZB7F88", "B0BTZB7F88"],
    ["https://amazon.es/dp/B0BTZB7F88?th=1&psc=1", "B0BTZB7F88"],
    ["https://www.amazon.es/gp/product/B0BTZB7F88/ref=abc", "B0BTZB7F88"],
    ["https://www.amazon.es/gp/aw/d/B0BTZB7F88", "B0BTZB7F88"],
    ["https://www.amazon.es/s?k=ryzen", undefined],
    ["https://www.amazon.es/dp/corto", undefined],
  ])("extrae el ASIN de %s", (url, expected) => {
    expect(amazonAsin(new URL(url))).toBe(expected);
  });

  it("ignora dominios que no son Amazon", () => {
    expect(amazonAsin(new URL("https://www.coolmod.com/amazon/dp/B0BTZB7F88"))).toBeUndefined();
    expect(amazonAsin(new URL("https://amazon.es.ejemplo.com/dp/B0BTZB7F88"))).toBeUndefined();
  });
});

describe("readerCandidates", () => {
  it("prueba la ficha móvil de Amazon antes que la de escritorio", () => {
    const candidates = readerCandidates(
      new URL("https://www.amazon.es/AMD-Ryzen-7800X3D/dp/B0BTZB7F88?psc=1"),
    );

    expect(candidates.map((url) => url.hostname)).toEqual(["www.amazon.es", "www.amazon.es"]);
    expect(candidates[0].pathname).toBe("/gp/aw/d/B0BTZB7F88");
    expect(candidates[1].pathname).toBe("/AMD-Ryzen-7800X3D/dp/B0BTZB7F88");
  });

  it("deja la URL tal cual en el resto de tiendas", () => {
    const url = new URL("https://www.coolmod.com/msi-rtx-5070-ti/");
    expect(readerCandidates(url).map((candidate) => candidate.href)).toEqual([url.href]);
  });

  it("no inventa candidatos para una búsqueda de Amazon", () => {
    const url = new URL("https://www.amazon.es/s?k=ryzen+7800x3d");
    expect(readerCandidates(url)).toHaveLength(1);
  });
});
