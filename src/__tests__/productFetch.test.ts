import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProductDraft } from "../data/productUrl/fetch";
import coolmodLd from "./fixtures/coolmod-product.jsonld?raw";

await Promise.resolve();

const URL_ = "https://www.coolmod.com/msi-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss4/";

const PAGE = `<!doctype html><html><head><script type="application/ld+json">${coolmodLd}</script></head><body></body></html>`;
const CHALLENGE =
  "<!doctype html><html><head><title>Just a moment...</title></head><body>Verificando</body></html>";

/** Respuesta del lector público, recortada a lo que usa el extractor. */
const READER_JSON = {
  code: 200,
  status: 20000,
  data: {
    title: "Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X | COOLMOD",
    description: "Compra la Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X OC 16GB GDDR7",
    url: URL_,
    finalUrl: URL_,
    metadata: {
      "og:image": "https://www.coolmod.com/images/product/large/PROD-037764_1.jpg",
    },
    content: [
      "Tarjeta Gráfica MSI GeForce RTX 5070 Ti VENTUS 3X OC 16GB GDDR7 DLSS4",
      "",
      "Dto. 15%",
      "",
      "1.999,95€",
      "",
      "1.699 95€",
      "",
      "Añadir a la cesta",
    ].join("\n"),
  },
};

/** Cuerpo como ReadableStream, tal y como lo entrega un fetch real. */
function streamOf(body: string) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(body));
      controller.close();
    },
  });
}

/** Respuesta mínima: solo lo que usa fetchProductDraft (cuerpo en stream). */
function response(body: string, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    body: streamOf(body),
  } as unknown as Response;
}

type Call = { url: string; headers: Record<string, string> };

function stubFetch(handler: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = {
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
    };
    calls.push(call);
    return handler(call);
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

const isReader = (call: Call) => call.url.startsWith("https://r.jina.ai/");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchProductDraft", () => {
  it("usa el fetch directo si la tienda responde con datos", async () => {
    const calls = stubFetch(() => response(PAGE));

    const outcome = await fetchProductDraft(URL_);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.transport).toBe("direct");
    expect(outcome.draft.price).toBe(1699.95);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(URL_);
  });

  it("cae al lector público cuando la tienda bloquea el fetch directo", async () => {
    const calls = stubFetch((call) =>
      isReader(call) ? response(JSON.stringify(READER_JSON)) : response("403", 403),
    );

    const outcome = await fetchProductDraft(URL_);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.transport).toBe("readerProxy");
    expect(outcome.draft.price).toBe(1699.95);
    expect(outcome.draft.store).toBe("coolmod.com");
    expect(outcome.draft.imageUrl).toContain("PROD-037764_1.jpg");
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe("https://r.jina.ai/" + URL_);
    // JSON, no HTML: la cabecera segura para CORS evita el preflight.
    expect(calls[1].headers.Accept).toBe("application/json");
    expect(calls[1].headers["x-respond-with"]).toBeUndefined();
  });

  it("usa la ficha móvil de Amazon, que el lector sí puede abrir", async () => {
    const amazonJson = {
      data: {
        title: "AMD Ryzen 7 7800X3D Processor with 3D V-Cache Technology",
        metadata: { "og:image": "https://m.media-amazon.com/images/I/cpu.jpg" },
        content: [
          "AMD Ryzen 7 7800X3D Processor with 3D V-Cache Technology",
          "",
          "€263.64€263.64",
          "",
          "€3.99 delivery",
          "",
          "Añadir a la cesta",
        ].join("\n"),
      },
    };
    const desktop = "https://www.amazon.es/AMD-Ryzen-7800X3D-procesador-escritorio/dp/B0BTZB7F88";
    const calls = stubFetch((call) =>
      isReader(call) ? response(JSON.stringify(amazonJson)) : response("403", 403),
    );

    const outcome = await fetchProductDraft(desktop);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.transport).toBe("readerProxy");
    expect(outcome.draft.price).toBe(263.64);
    // La pieza guarda la URL del usuario, no la móvil que se pidió al lector.
    expect(outcome.draft.url).toBe(desktop);
    expect(calls[1].url).toBe("https://r.jina.ai/https://www.amazon.es/gp/aw/d/B0BTZB7F88");
  });

  it("prueba el lector si el directo responde pero sin precio", async () => {
    const noPrice =
      "<!doctype html><html><head><title>Producto | TiendaX</title></head><body>" +
      "<h1>Algo</h1><p>" +
      "contenido de relleno ".repeat(40) +
      "</p></body></html>";
    const calls = stubFetch((call) =>
      isReader(call) ? response(JSON.stringify(READER_JSON)) : response(noPrice),
    );

    const outcome = await fetchProductDraft(URL_);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.transport).toBe("readerProxy");
    expect(calls).toHaveLength(2);
  });

  it("no acepta el challenge de Cloudflare como producto", async () => {
    stubFetch((call) =>
      isReader(call) ? response(JSON.stringify({ code: 403, data: {} }), 403) : response(CHALLENGE),
    );

    const outcome = await fetchProductDraft("https://www.pccomponentes.com/x");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("blocked");
    expect(outcome.draft).toBeUndefined();
  });

  it("avisa de que se leyó la página pero no había precio", async () => {
    const noPriceJson = {
      data: {
        title: "Monitor agotado | TiendaX",
        metadata: { "og:image": "https://cdn.example/monitor.jpg" },
        content: "Monitor agotado. Producto sin stock. Vuelve pronto.",
      },
    };
    stubFetch((call) =>
      isReader(call)
        ? response(JSON.stringify(noPriceJson))
        : response("<html><body>403</body></html>", 403),
    );

    const outcome = await fetchProductDraft("https://www.tiendax.com/agotado");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("not-a-product");
    // El borrador parcial permite prerrellenar el formulario manual.
    expect(outcome.draft?.title).toBe("Monitor agotado");
    expect(outcome.draft?.price).toBeNull();
  });

  it("detecta que la tienda sirvió otra página al lector (región)", async () => {
    // AliExpress devuelve al lector una lista de recomendados si no sale del país.
    const regionJson = {
      data: {
        title: "AMD Ryzen 7 7800X3D 8 Core 16 Thread - AliExpress",
        metadata: { "og:image": "https://cdn.example/cpu.jpg" },
        content: "Comfort Handmade Silicone Simulation Teeth $2.85 saved Similar items",
      },
    };
    stubFetch((call) =>
      isReader(call) ? response(JSON.stringify(regionJson)) : response("403", 403),
    );

    const outcome = await fetchProductDraft("https://es.aliexpress.com/item/1005007941608036.html");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("region");
    // Aun así se conserva el título del og:title para prerrellenar.
    expect(outcome.draft?.title).toContain("7800X3D");
  });

  it("distingue un fallo de red de un bloqueo de la tienda", async () => {
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });

    const outcome = await fetchProductDraft(URL_);

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("network");
  });

  it("rechaza una URL que no es http(s) sin salir a la red", async () => {
    const calls = stubFetch(() => response(PAGE));

    const outcome = await fetchProductDraft("no es una url");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("bad-url");
    expect(calls).toHaveLength(0);
  });

  it("corta un payload enorme al límite y cancela el resto de la descarga", async () => {
    // Cuerpo infinito (1 MB por trozo): sin tope, la lectura bufferizaría
    // el payload entero; con tope, muere al superar MAX_BODY y cancela la
    // conexión en vez de agotar el stream.
    const encoder = new TextEncoder();
    let pulls = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(encoder.encode("x".repeat(1_000_000)));
      },
      cancel() {
        cancelled = true;
      },
    });
    stubFetch((call) =>
      isReader(call)
        ? response("403", 403)
        : ({ ok: true, status: 200, body: endless } as unknown as Response),
    );

    const outcome = await fetchProductDraft(URL_);

    expect(outcome.status).toBe("error");
    expect(cancelled).toBe(true);
    // 6 trozos de 1 MB alcanzan MAX_BODY (6.000.000 caracteres); el stream
    // infinito nunca se agota, así que la cota es la prueba del corte.
    expect(pulls).toBeLessThan(10);
  });

  it("aborta a mitad de vuelo: resuelve con error y no lanza excepción", async () => {
    const controller = new AbortController();
    // Como el fetch real: la promesa muere con AbortError al abortar la señal.
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        throw new DOMException("The operation was aborted.", "AbortError");
      }
      await new Promise<never>((_resolve, reject) => {
        signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
      return response(PAGE);
    });
    vi.stubGlobal("fetch", fetchMock);

    const promise = fetchProductDraft(URL_, controller.signal);
    controller.abort();
    const outcome = await promise;

    expect(outcome.status).toBe("error");
    // Cancelado a mitad de vuelo: no se siguen pidiendo candidatos.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("no lanza ninguna petición si la señal ya está abortada", async () => {
    const controller = new AbortController();
    controller.abort();
    const calls = stubFetch(() => response(PAGE));

    const outcome = await fetchProductDraft(URL_, controller.signal);

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.message).toBe("Lectura cancelada.");
    expect(calls).toHaveLength(0);
  });
});
