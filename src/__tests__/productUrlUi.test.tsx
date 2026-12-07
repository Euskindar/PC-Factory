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
    expect(useBuildStore.getState().build.gpu).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Añadir a la build" }));

    const gpu = useBuildStore.getState().build.gpu;
    expect(gpu?.isCustom).toBe(true);
    expect(gpu?.price).toBe(1699.95);
    expect(gpu?.currency).toBe("EUR");
    expect(gpu?.source?.store).toBe("coolmod.com");
    // La tarjeta se cierra tras confirmar.
    expect(screen.queryByRole("button", { name: "Añadir a la build" })).toBeNull();
  });

  it("ofrece el formulario manual cuando la tienda bloquea la lectura", async () => {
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
});
