import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PartUrlInput } from "../components/PartUrlInput";
import { useBuildStore } from "../store/useBuildStore";
import coolmodLd from "./fixtures/coolmod-product.jsonld?raw";

const URL_ = "https://www.coolmod.com/msi-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss4/";
const PAGE = `<!doctype html><html><head><script type="application/ld+json">${coolmodLd}</script></head><body></body></html>`;

function stubFetch(handler: () => { ok: boolean; status: number; text: () => Promise<string> }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => handler() as unknown as Response),
  );
}

beforeEach(() => {
  useBuildStore.setState({
    build: {},
    customParts: {},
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
  it("pega una URL, muestra la tarjeta y añade la pieza al confirmar", async () => {
    stubFetch(() => ({
      ok: true,
      status: 200,
      text: async () => PAGE,
    }));

    render(<PartUrlInput />);

    // No se añade nada al pegar: primero se muestra la tarjeta.
    fireEvent.change(screen.getByLabelText("Añadir componente por enlace"), {
      target: { value: URL_ },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    await waitFor(() =>
      expect(screen.getByDisplayValue(/MSI GeForce RTX 5070 Ti/)).toBeInTheDocument(),
    );
    expect(screen.getByText("coolmod.com")).toBeInTheDocument();
    expect(screen.getByText("specs sin verificar")).toBeInTheDocument();
    // El nombre viene de la tienda y no se toca; el precio sí.
    expect(screen.getByLabelText("Nombre")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Precio")).not.toHaveAttribute("readonly");
    expect(useBuildStore.getState().build.gpu).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const gpu = useBuildStore.getState().build.gpu;
    expect(gpu?.isCustom).toBe(true);
    expect(gpu?.price).toBe(1699.95);
    expect(gpu?.currency).toBe("EUR");
    expect(gpu?.source?.store).toBe("coolmod.com");
    // La tarjeta se cierra tras confirmar y vuelve el alta manual cerrada.
    expect(screen.queryByText("specs sin verificar")).toBeNull();
    expect(screen.getByText("Añadido a tarjeta gráfica")).toBeInTheDocument();
  });

  it("deja el precio editable aunque venga del enlace", async () => {
    stubFetch(() => ({
      ok: true,
      status: 200,
      text: async () => PAGE,
    }));

    render(<PartUrlInput />);

    fireEvent.change(screen.getByLabelText("Añadir componente por enlace"), {
      target: { value: URL_ },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    await waitFor(() =>
      expect(screen.getByDisplayValue(/MSI GeForce RTX 5070 Ti/)).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "1.499,95" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    expect(useBuildStore.getState().build.gpu?.price).toBe(1499.95);
  });

  it("ofrece el alta manual cuando la tienda bloquea la lectura", async () => {
    stubFetch(() => ({
      ok: false,
      status: 403,
      text: async () => "<html>403</html>",
    }));

    render(<PartUrlInput />);

    fireEvent.change(screen.getByLabelText("Añadir componente por enlace"), {
      target: { value: "https://www.pccomponentes.com/una-tarjeta" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/bloqueado/i),
    );

    // El alta manual se abre con la tienda ya puesta.
    expect(screen.getByLabelText("Tienda o enlace (opcional)")).toHaveValue(
      "pccomponentes.com",
    );

    // El usuario rellena a mano y añade.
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
  });

  it("mantiene el alta manual cerrada hasta desplegarla", () => {
    const { container } = render(<PartUrlInput />);
    const details = container.querySelector("details");

    expect(details).not.toBeNull();
    expect(details!.open).toBe(false);

    fireEvent.click(screen.getByText(/Sin enlace/));
    expect(details!.open).toBe(true);
  });

  it("exige nombre y precio coherentes antes de añadir", () => {
    render(<PartUrlInput />);
    fireEvent.click(screen.getByText(/Sin enlace/));

    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "ab" } });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    expect(screen.getByText(/Al menos 3 caracteres/)).toBeInTheDocument();
    expect(screen.getByText(/mayor que 0/)).toBeInTheDocument();
    expect(useBuildStore.getState().customParts).toEqual({});
  });

  it("reconoce la tienda escrita a mano y añade su icono", () => {
    render(<PartUrlInput />);
    fireEvent.click(screen.getByText(/Sin enlace/));

    fireEvent.change(screen.getByLabelText("Tienda o enlace (opcional)"), {
      target: { value: "Coolmod" },
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Fuente Corsair RM850x" },
    });
    fireEvent.change(screen.getByLabelText("Precio"), { target: { value: "120" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "psu" } });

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

  it("guarda como enlace de compra el producto pegado en la caja de tienda", () => {
    render(<PartUrlInput />);
    fireEvent.click(screen.getByText(/Sin enlace/));

    fireEvent.change(screen.getByLabelText("Tienda o enlace (opcional)"), {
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

  it("rechaza enlaces que no son http(s) antes de salir a la red", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    render(<PartUrlInput />);

    fireEvent.change(screen.getByLabelText("Añadir componente por enlace"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));

    await waitFor(() =>
      expect(screen.getByText(/enlace http\(s\) válido/)).toBeInTheDocument(),
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});