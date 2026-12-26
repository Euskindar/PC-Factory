import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PartUrlInput } from "../components/PartUrlInput";
import { useBuildStore } from "../store/useBuildStore";
import coolmodLd from "./fixtures/coolmod-product.jsonld?raw";

const URL_ = "https://www.coolmod.com/msi-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss4/";
const PAGE = `<!doctype html><html><head><script type="application/ld+json">${coolmodLd}</script></head><body></body></html>`;

/** Respuesta con el cuerpo en stream, como la entrega un fetch real. */
function responseOf(body: string, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(body));
        controller.close();
      },
    }),
  };
}

function stubFetch(handler: () => { ok: boolean; status: number; body: ReadableStream<Uint8Array> }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => handler() as unknown as Response),
  );
}

function openManual() {
  fireEvent.click(screen.getByText(/¿No está en la lista\?/));
  return screen.getByLabelText("Tienda o enlace (opcional)");
}

beforeEach(() => {
  useBuildStore.setState({
    build: {},
    customParts: {},
    priceOverrides: {},
    urlCache: {},
    assemblyService: false,
    openCategory: null,
    clearedParts: [],
    toast: null,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PartUrlInput", () => {
  it("lee el enlace de la caja, prerrellena y añade la pieza", async () => {
    stubFetch(() => responseOf(PAGE));

    render(<PartUrlInput category="gpu" />);
    const source = openManual();

    // No se añade nada al pegar: primero se lee y se muestra la ficha.
    fireEvent.change(source, { target: { value: URL_ } });
    fireEvent.click(screen.getByRole("button", { name: "Leer enlace" }));

    await waitFor(() =>
      expect(screen.getByDisplayValue(/MSI GeForce RTX 5070 Ti/)).toBeInTheDocument(),
    );
    expect(screen.getByText("coolmod.com")).toBeInTheDocument();
    expect(screen.getByText("leído del enlace")).toBeInTheDocument();
    // La lectura prerrellena, pero todo queda editable para corregirla.
    expect(screen.getByLabelText("Nombre")).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText("Precio")).not.toHaveAttribute("readonly");
    // Sin lista de precios alternativos: solo el más probable, y editable.
    expect(screen.queryByText("Precios encontrados")).toBeNull();
    expect(useBuildStore.getState().build.gpu).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const gpu = useBuildStore.getState().build.gpu;
    expect(gpu?.isCustom).toBe(true);
    expect(gpu?.price).toBe(1699.95);
    expect(gpu?.currency).toBe("EUR");
    expect(gpu?.source?.store).toBe("coolmod.com");
    expect(gpu?.source?.url).toBe(URL_);
    // El formulario se cierra tras confirmar.
    expect(screen.queryByText("leído del enlace")).toBeNull();
    expect(screen.getByText("Añadido a tarjeta gráfica")).toBeInTheDocument();
  });

  it("deja el precio editable aunque venga del enlace", async () => {
    stubFetch(() => responseOf(PAGE));

    render(<PartUrlInput category="gpu" />);
    const source = openManual();

    fireEvent.change(source, { target: { value: URL_ } });
    fireEvent.click(screen.getByRole("button", { name: "Leer enlace" }));

    await waitFor(() =>
      expect(screen.getByDisplayValue(/MSI GeForce RTX 5070 Ti/)).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "1.499,95" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    expect(useBuildStore.getState().build.gpu?.price).toBe(1499.95);
  });

  it("usa la categoría de la caja aunque la lectura detecte otra", async () => {
    stubFetch(() => responseOf(PAGE));

    // La tienda devuelve una gráfica, pero el formulario vive en la caja de
    // placas base: manda la caja, no la categoría inferida.
    render(<PartUrlInput category="motherboard" />);
    const source = openManual();

    fireEvent.change(source, { target: { value: URL_ } });
    fireEvent.click(screen.getByRole("button", { name: "Leer enlace" }));

    await waitFor(() =>
      expect(screen.getByDisplayValue(/MSI GeForce RTX 5070 Ti/)).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "GIGABYTE B650 Eagle" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const board = useBuildStore.getState().build.motherboard;
    expect(board?.name).toBe("GIGABYTE B650 Eagle");
    expect(useBuildStore.getState().build.gpu).toBeUndefined();
  });

  it("ofrece rellenar a mano cuando la tienda bloquea la lectura", async () => {
    stubFetch(() => responseOf("<html>403</html>", 403));

    render(<PartUrlInput category="gpu" />);
    const source = openManual();

    fireEvent.change(source, {
      target: { value: "https://www.pccomponentes.com/una-tarjeta" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Leer enlace" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/bloqueado/i));
    // La caja conserva el enlace pegado: se guarda como tienda y como compra.
    expect(source).toHaveValue("https://www.pccomponentes.com/una-tarjeta");

    fireEvent.change(screen.getByPlaceholderText("Nombre del componente"), {
      target: { value: "RTX 5070 Ti a mano" },
    });
    fireEvent.change(screen.getByPlaceholderText("0,00"), {
      target: { value: "1.299,95" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const gpu = useBuildStore.getState().build.gpu;
    expect(gpu?.name).toBe("RTX 5070 Ti a mano");
    expect(gpu?.price).toBe(1299.95);
    expect(gpu?.currency).toBe("EUR");
    expect(gpu?.source?.store).toBe("pccomponentes.com");
    expect(gpu?.source?.url).toBe("https://www.pccomponentes.com/una-tarjeta");
  });

  it("nace cerrado y solo muestra el desplegable", () => {
    render(<PartUrlInput category="gpu" />);
    const toggle = screen.getByRole("button", { name: /¿No está en la lista\?/ });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Tienda o enlace (opcional)")).toBeNull();
    // La antigua barra superior ya no existe.
    expect(screen.queryByLabelText("Añadir componente por enlace")).toBeNull();
    expect(screen.queryByText(/Pegamos el nombre/)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Tienda o enlace (opcional)")).toBeInTheDocument();
  });

  it("exige nombre y precio coherentes antes de añadir", () => {
    render(<PartUrlInput category="gpu" />);
    openManual();

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "ab" } });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    expect(screen.getByText(/Al menos 3 caracteres/)).toBeInTheDocument();
    expect(screen.getByText(/mayor que 0/)).toBeInTheDocument();
    expect(useBuildStore.getState().customParts).toEqual({});
  });

  it("reconoce la tienda escrita a mano y añade su icono", () => {
    render(<PartUrlInput category="psu" />);
    const source = openManual();

    fireEvent.change(source, { target: { value: "Coolmod" } });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Fuente Corsair RM850x" },
    });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "120" } });

    // Un nombre de tienda no ofrece lectura, solo su icono.
    expect(screen.queryByRole("button", { name: "Leer enlace" })).toBeNull();
    const logo = document.querySelector(".pf-url-store-logo");
    expect(logo?.getAttribute("src")).toContain("domain=coolmod.com");

    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const psu = useBuildStore.getState().build.psu;
    expect(psu?.name).toBe("Fuente Corsair RM850x");
    expect(psu?.price).toBe(120);
    expect(psu?.source?.store).toBe("Coolmod");
    expect(psu?.source?.url).toBe("");
    expect(psu?.highlights).toEqual(["Coolmod", "añadido a mano"]);
  });

  it("guarda como enlace de compra el producto pegado sin leer", () => {
    render(<PartUrlInput category="gpu" />);
    const source = openManual();

    fireEvent.change(source, {
      target: { value: "https://www.coolmod.com/msi-rtx-5070-ti/" },
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "MSI RTX 5070 Ti" },
    });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "1.699,95" } });

    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const gpu = useBuildStore.getState().build.gpu;
    expect(gpu?.source?.store).toBe("coolmod.com");
    expect(gpu?.source?.url).toBe("https://www.coolmod.com/msi-rtx-5070-ti/");
  });

  it("rechaza esquemas no http sin salir a la red", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    render(<PartUrlInput category="gpu" />);
    const source = openManual();

    fireEvent.change(source, { target: { value: "javascript:alert(1)" } });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Componente raro" },
    });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    expect(screen.getByText(/Usa un enlace http\(s\)/)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(useBuildStore.getState().customParts).toEqual({});
  });

  it("una lectura obsoleta no pisa el formulario tras cambiar el enlace", async () => {
    // Fetch diferido: la respuesta solo llega cuando el test la libera.
    let releaseGate: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseGate = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        await gate;
        return responseOf(PAGE) as unknown as Response;
      }),
    );

    render(<PartUrlInput category="gpu" />);
    const source = openManual();

    fireEvent.change(source, { target: { value: URL_ } });
    fireEvent.click(screen.getByRole("button", { name: "Leer enlace" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Leyendo…" })).toBeDisabled(),
    );

    // El usuario edita la caja mientras lee: la petición queda obsoleta.
    fireEvent.change(source, {
      target: { value: "https://www.pccomponentes.com/otra-tarjeta" },
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Escrito a mano" },
    });

    // Llega la respuesta vieja: no debe prerrellenar ni marcar «leído».
    releaseGate();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Leer enlace" })).toBeEnabled(),
    );

    expect(screen.getByLabelText("Nombre")).toHaveValue("Escrito a mano");
    expect(screen.queryByText("leído del enlace")).toBeNull();
    expect(useBuildStore.getState().build.gpu).toBeUndefined();
  });
});
