import { describe, expect, it } from "vitest";
import { detectCurrency, extractProduct, inferCategory, parsePrice } from "../data/productUrl";
import coolmodLd from "./fixtures/coolmod-product.jsonld?raw";
import mediamarktLd from "./fixtures/mediamarkt-product.jsonld?raw";
import amazonFragment from "./fixtures/amazon-price-fragment.html?raw";

/** Envuelve un bloque JSON-LD en un HTML mínimo. */
function pageWithLd(ld: string, extraHead = ""): string {
  return `<!doctype html><html><head>${extraHead}<script type="application/ld+json">${ld}</script></head><body></body></html>`;
}

describe("parsePrice", () => {
  const cases: Array<[string | number, number | null]> = [
    ["1.699,95", 1699.95],
    ["$1,699.95", 1699.95],
    ["1 299,95 €", 1299.95],
    ["1699.95", 1699.95],
    ["€338.76", 338.76],
    ["338.76,", 338.76],
    ["1.299", 1299],
    ["1.299.000", 1299000],
    ["12.5", 12.5],
    [1599.99, 1599.99],
    ["", null],
    ["gratis", null],
    ["-", null],
  ];

  it.each(cases)("convierte %o en %o", (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });
});

describe("detectCurrency", () => {
  it("detecta el símbolo del euro", () => {
    expect(detectCurrency("1.699,95 €")).toBe("EUR");
  });

  it("detecta el código ISO", () => {
    expect(detectCurrency("1.299,00 EUR")).toBe("EUR");
  });

  it("devuelve undefined si no hay moneda", () => {
    expect(detectCurrency("1699.95")).toBeUndefined();
  });
});

describe("inferCategory", () => {
  const cases: Array<[string, string | undefined]> = [
    ["Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X 16GB GDDR7", "gpu"],
    ["AMD Ryzen 7 9800X3D 4.7GHz", "cpu"],
    ["Procesador Intel Core i5-14600K", "cpu"],
    ["Memoria RAM Corsair DDR5 32GB 6000MHz", "ram"],
    ["Samsung 990 PRO 2TB NVMe PCIe 4.0", "storage"],
    ["Corsair RM850x 850W 80 Plus Gold", "psu"],
    ["Noctua NH-D15 chromax.black", "cooler"],
    ["ASUS ROG STRIX B650E-F GAMING WIFI", "motherboard"],
    ["Placa base GIGABYTE B650 Eagle compatible con procesadores Ryzen", "motherboard"],
    ["Procesador AMD Ryzen 9 9950X con placa base recomendada", "cpu"],
    ["NZXT H7 Flow", undefined],
    ["", undefined],
  ];

  it.each(cases)("clasifica %o como %o", (text, expected) => {
    expect(inferCategory(text)).toBe(expected);
  });
});

describe("extractProduct", () => {
  it("lee el JSON-LD real de Coolmod y descarta el precio tachado", () => {
    const draft = extractProduct(
      pageWithLd(coolmodLd),
      "https://www.coolmod.com/msi-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss4/",
    );

    expect(draft).not.toBeNull();
    expect(draft?.store).toBe("coolmod.com");
    expect(draft?.title).toContain("MSI GeForce RTX 5070 Ti");
    expect(draft?.price).toBe(1699.95);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.brand).toBe("MSI");
    expect(draft?.category).toBe("gpu");
    expect(draft?.imageUrl).toBe("https://www.coolmod.com/images/product/large/PROD-037764_1.jpg");
    expect(draft?.candidates.map((c) => c.value)).not.toContain(1999.95);
  });

  it("encuentra el Product dentro de un BuyAction (MediaMarkt)", () => {
    const draft = extractProduct(
      pageWithLd(mediamarktLd),
      "https://www.mediamarkt.es/es/product/_tarjeta-grafica-pny-geforce-rtx-5070-ti-gddr7-pci-express-50-x16-174396624.html",
    );

    expect(draft).not.toBeNull();
    expect(draft?.price).toBe(1599.99);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.brand).toBe("PNY");
    expect(draft?.category).toBe("gpu");
    expect(draft?.candidates.map((c) => c.value)).not.toContain(1799.99);
  });

  it("usa el extractor de Amazon cuando no hay JSON-LD", () => {
    const html = `<!doctype html><html><head>
      <title>AMD Ryzen 7 9800X3D : Amazon.es</title>
    </head><body>${amazonFragment}</body></html>`;

    const draft = extractProduct(html, "https://www.amazon.es/dp/B0DKFMSMYK");

    expect(draft).not.toBeNull();
    expect(draft?.price).toBe(338.76);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.category).toBe("cpu");
    expect(draft?.title).toBe("AMD Ryzen 7 9800X3D");
  });

  it("cae a Open Graph cuando no hay JSON-LD", () => {
    const html = `<!doctype html><html><head>
      <meta property="og:type" content="product" />
      <meta property="og:title" content="Corsair Vengeance DDR5 32GB | TiendaX" />
      <meta property="og:image" content="/img/ram.jpg" />
      <meta property="product:price:amount" content="119.90" />
      <meta property="product:price:currency" content="EUR" />
    </head><body></body></html>`;

    const draft = extractProduct(html, "https://www.tiendax.com/ram");

    expect(draft?.title).toBe("Corsair Vengeance DDR5 32GB");
    expect(draft?.price).toBe(119.9);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.imageUrl).toBe("https://www.tiendax.com/img/ram.jpg");
    expect(draft?.category).toBe("ram");
  });

  it("cae a microdata cuando no hay JSON-LD ni Open Graph", () => {
    const html = `<!doctype html><html><head><title>Fuente 750W</title></head><body>
      <div itemscope itemtype="https://schema.org/Product">
        <span itemprop="name">Seasonic Focus 750W</span>
        <meta itemprop="price" content="99.95" />
        <meta itemprop="priceCurrency" content="EUR" />
      </div>
    </body></html>`;

    const draft = extractProduct(html, "https://www.tiendax.com/fuente");

    expect(draft?.price).toBe(99.95);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.category).toBe("psu");
  });

  it("devuelve null ante un challenge de Cloudflare", () => {
    const html = `<!doctype html><html><head><title>Just a moment...</title></head><body>Verifying</body></html>`;
    expect(extractProduct(html, "https://www.pccomponentes.com/x")).toBeNull();
  });

  it("rechaza una página de mantenimiento aunque la heurística encuentre un importe con pinta de precio", () => {
    const html = `<!doctype html><html><head><title>503 Service Unavailable</title></head>
      <body><p>Inténtelo de nuevo más tarde</p><span>19,99 €</span></body></html>`;
    expect(extractProduct(html, "https://www.tiendax.com/x")).toBeNull();
  });

  it("rechaza el challenge de Cloudflare aunque la heurística encuentre un precio", () => {
    const html = `<!doctype html><html><head><title>Just a moment...</title></head>
      <body>Checking your browser… 9,99 €</body></html>`;
    expect(extractProduct(html, "https://www.pccomponentes.com/x")).toBeNull();
  });

  it("ignora el píxel de seguimiento 1×1 de Amazon como og:image", () => {
    const html = `<!doctype html><html><head>
      <meta property="og:title" content="Disco externo" />
      <meta property="og:image" content="https://fls-eu.amazon.es/1/batch/1/OP/uedata" />
      <meta property="product:price:amount" content="119.90" />
      <meta property="product:price:currency" content="EUR" />
    </head><body></body></html>`;
    const draft = extractProduct(html, "https://www.amazon.es/dp/B0TEST");
    expect(draft).not.toBeNull();
    expect(draft?.imageUrl).toBeUndefined();
  });

  it("no detecta una marca dentro de un substring de otra palabra", () => {
    const html = `<!doctype html><html><head><title>Newwd External Drive 2TB</title></head><body></body></html>`;
    const draft = extractProduct(html, "https://www.tiendax.com/x");
    expect(draft?.brand).toBeUndefined();
  });

  it("detecta la marca del título con límites de palabra (fallback sin JSON-LD)", () => {
    const html = `<!doctype html><html><head><title>Gigabyte GeForce RTX 4080</title></head><body></body></html>`;
    const draft = extractProduct(html, "https://www.tiendax.com/x");
    expect(draft?.brand).toBe("Gigabyte");
  });

  it("rechaza URLs que no son http(s)", () => {
    expect(extractProduct("<html></html>", "javascript:alert(1)")).toBeNull();
    expect(extractProduct("<html></html>", "no es una url")).toBeNull();
  });

  it("no inventa precio si la página no lo tiene", () => {
    const html = `<!doctype html><html><head><title>Producto sin stock</title></head><body>
      <h1>Placa base X870</h1>
    </body></html>`;

    const draft = extractProduct(html, "https://www.tiendax.com/placa");
    expect(draft?.price).toBeNull();
    expect(draft?.category).toBe("motherboard");
  });
});
