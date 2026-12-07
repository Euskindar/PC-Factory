import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProductDraft } from "../data/productUrl/fetch";
import coolmodLd from "./fixtures/coolmod-product.jsonld?raw";

await Promise.resolve();

const PAGE = `<!doctype html><html><head><script type="application/ld+json">${coolmodLd}</script></head><body></body></html>`;
const CHALLENGE =
  '<!doctype html><html><head><title>Just a moment...</title></head><body>Verificando</body></html>';

/** Respuesta mínima: solo lo que usa fetchProductDraft. */
function response(html: string, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => html,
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

const URL_ = "https://www.coolmod.com/msi-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss4/";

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
      call.url.startsWith("https://r.jina.ai/")
        ? response(PAGE)
        : response("<html>403</html>", 403),
    );

    const outcome = await fetchProductDraft(URL_);

    expect(outcome.status).toBe("ok");
    if (outcome.status !== "ok") return;
    expect(outcome.transport).toBe("readerProxy");
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toBe("https://r.jina.ai/" + URL_);
    // El HTML es lo que permite leer JSON-LD; el markdown de Jina no sirve.
    expect(calls[1].headers["x-respond-with"]).toBe("html");
  });

  it("no acepta el challenge de Cloudflare como producto", async () => {
    stubFetch(() => response(CHALLENGE));

    const outcome = await fetchProductDraft("https://www.pccomponentes.com/x");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("blocked");
  });

  it("avisa de que se leyó la página pero no había precio", async () => {
    // Las páginas reales siempre superan el umbral anti-cuerpo-vacío (400 bytes).
    const noPrice =
      '<!doctype html><html><head><title>Producto agotado | TiendaX</title></head><body>' +
      "<h1>Algo</h1><p>" +
      "contenido de relleno ".repeat(40) +
      "</p></body></html>";
    stubFetch(() => response(noPrice));

    const outcome = await fetchProductDraft("https://www.tiendax.com/agotado");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("not-a-product");
  });

  it("rechaza una URL que no es http(s) sin salir a la red", async () => {
    const calls = stubFetch(() => response(PAGE));

    const outcome = await fetchProductDraft("no es una url");

    expect(outcome.status).toBe("error");
    if (outcome.status !== "error") return;
    expect(outcome.reason).toBe("bad-url");
    expect(calls).toHaveLength(0);
  });
});
