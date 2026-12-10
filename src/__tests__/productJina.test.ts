import { describe, expect, it } from "vitest";
import { extractJinaProduct } from "../data/productUrl";

const URL_ = "https://www.coolmod.com/msi-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss4/";

/** Envuelve el contenido en el sobre JSON que devuelve el lector. */
function readerJson(content: string, extra: Record<string, unknown> = {}) {
  return {
    code: 200,
    status: 20000,
    data: {
      title: "Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X OC 16GB GDDR7",
      description:
        "Compra la Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X OC 16GB GDDR7 DLSS4",
      url: URL_,
      finalUrl: URL_,
      metadata: { "og:image": "https://cdn.example/img/PROD-1.jpg" },
      content,
      ...extra,
    },
  };
}

describe("extractJinaProduct", () => {
  it("lee el producto del markdown con el formato de miles decimal de Coolmod", () => {
    const draft = extractJinaProduct(
      readerJson("Dto. 15%\n\n1.999,95€\n\n1.699 95€\n\nAñadir a la cesta"),
      URL_,
    );

    expect(draft).not.toBeNull();
    expect(draft?.title).toBe("Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X OC 16GB GDDR7");
    expect(draft?.store).toBe("coolmod.com");
    expect(draft?.price).toBe(1699.95);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.imageUrl).toBe("https://cdn.example/img/PROD-1.jpg");
    expect(draft?.category).toBe("gpu");
    expect(draft?.candidates[0].value).toBe(1699.95);
  });

  it("no corrompe los miles con espacio ni los enteros pegados", () => {
    // "1 299" (miles con espacio) y "12 34" (entero pelon, no notacion de
    // miles) no deben convertirse en decimales corruptos (1.299 / 12.34).
    const draft = extractJinaProduct(readerJson("Precio: 1 299€\n\nCompra ahora"), URL_);
    expect(draft?.price).toBe(1299);
    const draft2 = extractJinaProduct(readerJson("Precio: 12 34€\n\nCompra ahora"), URL_);
    expect(draft2?.price).toBe(1234);
  });

  it("acepta el formato anglosajón y detecta la moneda", () => {
    const draft = extractJinaProduct(
      readerJson("Was $1,899.00\n\nNow $1,549.99\n\nAdd to cart", {
        title: "GeForce RTX 5080 Gaming OC",
      }),
      "https://www.newegg.com/p/N82E16814100001",
    );

    expect(draft?.price).toBe(1549.99);
    expect(draft?.currency).toBe("USD");
  });

  it("elige el importe más cercano al CTA aunque los patrones vengan agrupados", () => {
    const draft = extractJinaProduct(
      readerJson("Otro modelo €899,00 en oferta\n\nPrecio: 1.299,00€\n\nComprar ahora"),
      URL_,
    );

    expect(draft?.price).toBe(1299);
    expect(draft?.currency).toBe("EUR");
  });

  it("el clúster buy-box devuelve el último importe por posición, no por patrón", () => {
    const draft = extractJinaProduct(
      readerJson("€899,00 con IVA incl.\n\n1.299,00€ con envío gratis"),
      URL_,
    );

    expect(draft?.price).toBe(1299);
  });

  it("usa el precio y la moneda de los metadatos cuando el markdown no los trae", () => {
    const draft = extractJinaProduct(
      readerJson("Producto disponible. Consulta las opciones.", {
        metadata: {
          "og:image": "https://cdn.example/x.jpg",
          "product:price:amount": "249,90",
          "product:price:currency": "EUR",
        },
      }),
      URL_,
    );

    expect(draft?.price).toBe(249.9);
    expect(draft?.currency).toBe("EUR");
  });

  it("deja la moneda sin definir si la página no la publica", () => {
    const draft = extractJinaProduct(
      readerJson("Producto disponible. Consulta las opciones.", {
        metadata: { "og:image": "https://cdn.example/x.jpg", "product:price:amount": "249,90" },
      }),
      URL_,
    );

    expect(draft?.price).toBe(249.9);
    // La UI asume EUR; el extractor no inventa la divisa.
    expect(draft?.currency).toBeUndefined();
  });

  it("descarta cuotas, envíos y financiación", () => {
    const draft = extractJinaProduct(
      readerJson(
        [
          "Financiación desde 53,20€/mes",
          "Gastos de envío 4,99€",
          "PVP recomendado 1.299,00€",
          "Añadir a la cesta",
        ].join("\n\n"),
      ),
      URL_,
    );

    expect(draft?.price).toBe(1299);
    expect(draft?.candidates.map((c) => c.value)).not.toContain(53.2);
    expect(draft?.candidates.map((c) => c.value)).not.toContain(4.99);
  });

  it("prefiere el importe pegado al botón de compra", () => {
    const draft = extractJinaProduct(
      readerJson("Otro producto 899,00€\n\n1.299,00€\n\nComprar ahora"),
      URL_,
    );

    expect(draft?.price).toBe(1299);
    expect(draft?.candidates[0].confidence).toBe("high");
  });

  it("elige el precio final del buy box con el formato de MediaMarkt", () => {
    const draft = extractJinaProduct(
      readerJson(
        [
          "-24%",
          "2599,–€2599,00€",
          "1965,",
          "–",
          "€",
          "1965,00€",
          "IVA incl. Con envío gratis",
        ].join("\n\n"),
      ),
      "https://www.mediamarkt.es/es/product/_portatil-hp-1595606.html",
    );

    expect(draft?.price).toBe(1965);
    expect(draft?.candidates.map((c) => c.value)).toEqual([1965, 2599]);
  });

  it("no toma por precio los ejemplos de financiación ni los ceros", () => {
    const draft = extractJinaProduct(
      readerJson(
        [
          "EJEMPLO PARA UNA COMPRA FINANCIADA EN 24 MESES DE 654€. 24 CUOTAS DE 27,25€.",
          "COSTE TOTAL DEL CRÉDITO E INTERESES: 0€.",
          "sorteo con compras inferiores o iguales a 300 €.",
          "1.099,00€",
          "IVA incluido",
        ].join("\n\n"),
      ),
      URL_,
    );

    const values = draft?.candidates.map((c) => c.value) ?? [];
    expect(draft?.price).toBe(1099);
    expect(values).not.toContain(654);
    expect(values).not.toContain(0);
    expect(values).not.toContain(300);
  });

  it("devuelve un borrador sin precio si la página no publica importe", () => {
    const draft = extractJinaProduct(readerJson("Producto agotado. Vuelve pronto."), URL_);

    expect(draft).not.toBeNull();
    expect(draft?.title).toContain("RTX 5070 Ti");
    expect(draft?.price).toBeNull();
    expect(draft?.candidates).toHaveLength(0);
  });

  it("corta importes pegados y descarta carruseles de recomendados", () => {
    const draft = extractJinaProduct(
      readerJson(["95.86€", "95.86€", "23 offers from €2120€21 20", "En stock"].join("\n\n")),
      URL_,
    );

    expect(draft?.price).toBe(95.86);
    const values = draft?.candidates.map((c) => c.value) ?? [];
    expect(values).toContain(95.86);
    expect(values).not.toContain(21.2);
    expect(values.some((value) => value > 1_000_000)).toBe(false);
  });

  it("añade el IVA cuando Amazon sirve el precio con envío a EE. UU.", () => {
    const draft = extractJinaProduct(
      readerJson(
        ["Deliver to United States", "€95.86€95.86", "New (3) from €115.99 + €3.99 delivery"].join(
          "\n\n",
        ),
        { title: "GIGABYTE B650 Eagle Placa Base" },
      ),
      "https://www.amazon.es/GIGABYTE-B650-Eagle-Placa-Base/dp/B0DBM78F2D/",
    );

    // 95,86 € sin IVA × 1,21 = 115,99 €, el precio que ve un comprador español.
    expect(draft?.price).toBe(115.99);
    expect(draft?.currency).toBe("EUR");
    expect(draft?.candidates.map((c) => c.value)).toContain(95.86);
    // Fuente única de verdad: el precio devuelto es siempre candidates[0].
    expect(draft?.candidates[0].value).toBe(draft?.price);
  });

  it("no toca el precio si Amazon ya envía a España", () => {
    const draft = extractJinaProduct(
      readerJson(["Deliver to Spain", "€95.86€95.86"].join("\n\n"), {
        title: "GIGABYTE B650 Eagle Placa Base",
      }),
      "https://www.amazon.es/GIGABYTE-B650-Eagle-Placa-Base/dp/B0DBM78F2D/",
    );

    expect(draft?.price).toBe(95.86);
  });

  it("no infla el precio con banners de otros destinos", () => {
    const draft = extractJinaProduct(
      readerJson(["Deliver to Italy", "Deliver to France", "€95.86€95.86"].join("\n\n"), {
        title: "GIGABYTE B650 Eagle Placa Base",
      }),
      "https://www.amazon.es/GIGABYTE-B650-Eagle-Placa-Base/dp/B0DBM78F2D/",
    );

    expect(draft?.price).toBe(95.86);
    expect(draft?.candidates.map((c) => c.value)).not.toContain(115.99);
  });

  it("descarta píxeles de seguimiento y elige la foto grande del producto", () => {
    const draft = extractJinaProduct(
      readerJson(
        [
          "![Image 4](https://m.media-amazon.com/images/I/412Hg1L0jPL.jpg)",
          "![Image 16](https://m.media-amazon.com/images/I/8175XyKHRtL._AC_SX679_.jpg)",
        ].join("\n\n"),
        {
          title: "GIGABYTE B650 Eagle Placa Base",
          metadata: {
            "og:image":
              "https://fls-eu.amazon.es/1/batch/1/OP/A1RKKUPIHCS9HS:520-5162544-8060563:NBDXXPX$uedata=s:%2Frd%2Fuedata",
          },
        },
      ),
      "https://www.amazon.es/GIGABYTE-B650-Eagle-Placa-Base/dp/B0DBM78F2D/",
    );

    expect(draft?.imageUrl).toBe("https://m.media-amazon.com/images/I/8175XyKHRtL._AC_SX679_.jpg");
  });

  it("no confunde un challenge anti-bot con un producto", () => {
    const draft = extractJinaProduct(
      readerJson("Verificando que no eres un robot.", { title: "Just a moment..." }),
      "https://www.pccomponentes.com/x",
    );

    expect(draft).toBeNull();
  });

  it("descarta una página de mantenimiento aunque tenga imagen", () => {
    const draft = extractJinaProduct(
      readerJson("Temporarily unavailable.", { title: "AliExpress.com - Maintaining" }),
      "https://es.aliexpress.com/item/1005007941608036.html",
    );

    expect(draft).toBeNull();
  });

  it("ignora respuestas que no son un producto", () => {
    expect(extractJinaProduct({ code: 403, data: {} }, URL_)).toBeNull();
    expect(extractJinaProduct("texto", URL_)).toBeNull();
    expect(extractJinaProduct(null, "no es una url")).toBeNull();
  });
});
