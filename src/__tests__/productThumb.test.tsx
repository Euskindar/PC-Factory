import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PartThumb } from "../components/PartThumb";
import { brandLabel, detectBrand, storeLogoUrl } from "../data/productUrl";

describe("detectBrand", () => {
  it.each([
    ["AMD Ryzen 7 7800X3D", "AMD"],
    ["Intel Core i5-14600K", "Intel"],
    ["ASUS TUF Gaming GeForce RTX 5070 Ti", "ASUS"],
    ["MSI GeForce RTX 5070 VENTUS 3X", "MSI"],
    ["Sapphire Nitro+ Radeon RX 7900 XTX", "Sapphire"],
    ["Corsair Vengeance DDR5 32GB", "Corsair"],
    ["Samsung 990 PRO 2TB NVMe", "Samsung"],
    ["be quiet! Pure Power 12 M 850W", "be quiet!"],
    ["Lian Li O11 Dynamic EVO", "Lian Li"],
  ])("reconoce la marca de %s", (title, expected) => {
    expect(detectBrand(title)).toBe(expected);
  });

  it("prefiere el fabricante de la tarjeta al del chip", () => {
    expect(detectBrand("Gigabyte GeForce RTX 4080")).toBe("Gigabyte");
    expect(detectBrand("NVIDIA GeForce RTX 4080 Founders Edition")).toBe("NVIDIA");
  });

  it("no inventa marca cuando el título no la trae", () => {
    expect(detectBrand("Procesador 8 núcleos AM5")).toBeUndefined();
    expect(detectBrand(undefined)).toBeUndefined();
  });
});

describe("brandLabel", () => {
  it("normaliza a mayúsculas", () => {
    expect(brandLabel("asus")).toBe("ASUS");
    expect(brandLabel("Intel")).toBe("INTEL");
  });

  it("descarta dominios de tienda y textos vacíos", () => {
    expect(brandLabel("coolmod.com")).toBeUndefined();
    expect(brandLabel("  ")).toBeUndefined();
    expect(brandLabel(undefined)).toBeUndefined();
  });
});

describe("storeLogoUrl", () => {
  it("apunta al favicon del dominio de la tienda", () => {
    expect(storeLogoUrl("coolmod.com")).toContain("domain=coolmod.com");
    expect(storeLogoUrl("www.amazon.es")).toContain("domain=amazon.es");
  });

  it("ignora valores que no son un dominio", () => {
    expect(storeLogoUrl(undefined)).toBeUndefined();
    expect(storeLogoUrl("")).toBeUndefined();
    expect(storeLogoUrl("no es una tienda")).toBeUndefined();
  });
});

describe("PartThumb", () => {
  it("cae de la foto al logo y del logo al icono con la marca", () => {
    const { container } = render(
      <PartThumb
        category="gpu"
        image="asus"
        accent="#76b900"
        imageUrl="https://cdn.example/gpu.jpg"
        brand="ASUS"
        store="coolmod.com"
      />,
    );

    const photo = container.querySelector("img");
    expect(photo?.getAttribute("src")).toBe("https://cdn.example/gpu.jpg");

    fireEvent.error(photo!);
    const logo = container.querySelector("img");
    expect(logo?.getAttribute("src")).toContain("coolmod.com");

    fireEvent.error(logo!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.textContent).toContain("ASUS");
  });

  it("vuelve a intentar la foto cuando cambia de pieza", () => {
    const { container, rerender } = render(
      <PartThumb
        category="cpu"
        image="intel"
        accent="#2e7df6"
        imageUrl="https://cdn.example/a.jpg"
        brand="Intel"
      />,
    );

    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();

    rerender(
      <PartThumb
        category="cpu"
        image="amd"
        accent="#ff5c35"
        imageUrl="https://cdn.example/b.jpg"
        brand="AMD"
      />,
    );

    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://cdn.example/b.jpg");
  });

  it("sin tienda ni foto pinta el icono de la categoría", () => {
    const { container } = render(<PartThumb category="psu" image="" accent="#c9a86a" />);
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
