/// <reference types="node" />
// Vitest stub-ea los imports `.css?raw` a vacío (no hay `css: true` en
// vitest.config.ts), así que el CSS se lee con node:fs; la referencia a
// tipos de node es puntual porque tsconfig.app.json no los incluye para
// todo `src`.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import App from "../App";
import { StoreLinks } from "../components/StoreLinks";
import { useBuildStore } from "../store/useBuildStore";
import type { Part } from "../types";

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

describe("StoreLinks", () => {
  it("enlaza fichas directas, búsquedas y marca la oferta más barata con texto", () => {
    const part = makePart({
      offers: {
        pccomponentes: {
          price: 419.99,
          url: "https://www.pccomponentes.com/cpu",
          checkedAt: "2026-12-19",
        },
        amazon: { price: 389 },
      },
    });
    render(<StoreLinks part={part} />);

    const list = screen.getByRole("list", { name: /Tiendas para AMD Ryzen 7 9800X3D/ });
    expect(list).toBeInTheDocument();

    const direct = screen.getByRole("link", {
      name: "Ver AMD Ryzen 7 9800X3D en PcComponentes por 419,99 €",
    });
    expect(direct).toHaveAttribute("href", "https://www.pccomponentes.com/cpu");
    expect(direct).toHaveAttribute("target", "_blank");
    expect(direct).toHaveAttribute("rel", "noopener noreferrer");
    expect(direct).not.toHaveClass("pf-store-link-best");
    expect(direct).not.toHaveTextContent("Más barato");

    const search = screen.getByRole("link", {
      name: "Buscar AMD Ryzen 7 9800X3D en Amazon; precio de referencia 389 € (más barato)",
    });
    expect(search).toHaveAttribute("href", "https://www.amazon.es/s?k=AMD%20Ryzen%207%209800X3D");
    expect(search).toHaveAttribute("target", "_blank");
    expect(search).toHaveAttribute("rel", "noopener noreferrer");
    expect(search).toHaveClass("pf-store-link-best");
    expect(search).toHaveTextContent("Más barato");
    expect(search).toHaveTextContent("ref. 389 €");

    const plainSearch = screen.getByRole("link", {
      name: "Buscar AMD Ryzen 7 9800X3D en Coolmod",
    });
    expect(plainSearch).not.toHaveClass("pf-store-link-best");
    expect(plainSearch).toHaveAttribute(
      "href",
      "https://www.coolmod.com/#01cc/fullscreen/m=and&q=AMD%20Ryzen%207%209800X3D",
    );
  });

  it("sustituye el texto «Buscar» por una lupa decorativa en los enlaces de búsqueda", () => {
    const part = makePart({
      offers: {
        pccomponentes: {
          price: 419.99,
          url: "https://www.pccomponentes.com/cpu",
          checkedAt: "2026-12-19",
        },
        amazon: { price: 389 },
      },
    });
    render(<StoreLinks part={part} />);

    // Búsqueda con precio de referencia: la lupa sustituye al texto visible
    // «Buscar», que sigue vivo solo en el nombre accesible (aria-label/title).
    const search = screen.getByRole("link", {
      name: "Buscar AMD Ryzen 7 9800X3D en Amazon; precio de referencia 389 € (más barato)",
    });
    expect(search).not.toHaveTextContent("Buscar");
    expect(search).toHaveTextContent("ref. 389 €");
    const icon = search.querySelector(".pf-store-link-search-icon");
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveAttribute("focusable", "false");
    // Una sola fuente de verdad con el CSS (1em): los atributos de
    // presentación no deben contradecir el tamaño efectivo del icono.
    expect(icon).toHaveAttribute("width", "1em");
    expect(icon).toHaveAttribute("height", "1em");

    // Búsqueda sin precio: la lupa es el único valor visual del enlace.
    const plainSearch = screen.getByRole("link", {
      name: "Buscar AMD Ryzen 7 9800X3D en Coolmod",
    });
    expect(plainSearch).not.toHaveTextContent("Buscar");
    expect(plainSearch.querySelector(".pf-store-link-search-icon")).not.toBeNull();
    expect(plainSearch.querySelector(".pf-store-link-value")?.textContent).toBe("");

    // Ficha directa: sin lupa; su valor visible (precio o «Ver ficha») no cambia.
    const direct = screen.getByRole("link", {
      name: "Ver AMD Ryzen 7 9800X3D en PcComponentes por 419,99 €",
    });
    expect(direct.querySelector(".pf-store-link-search-icon")).toBeNull();
    expect(direct).toHaveTextContent("419,99 €");
  });

  it("conserva la ficha directa de una pieza custom de tienda desconocida", () => {
    const part = makePart({
      name: "Memoria TiendaX 32GB",
      category: "ram",
      source: {
        url: "https://www.tienda-x.example/p/ram-32",
        store: "TiendaX",
        fetchedAt: "2026-12-19T10:00:00.000Z",
        confidence: "heuristic",
        priceText: "99,95 €",
      },
    });
    render(<StoreLinks part={part} />);

    const source = screen.getByRole("link", {
      name: "Ver Memoria TiendaX 32GB en TiendaX",
    });
    expect(source).toHaveAttribute("href", "https://www.tienda-x.example/p/ram-32");
    expect(source).toHaveAttribute("target", "_blank");
    expect(source).toHaveAttribute("rel", "noopener noreferrer");
    expect(source).toHaveTextContent("Ver ficha");
  });
});

describe("integración en el selector", () => {
  beforeEach(() => {
    localStorage.clear();
    useBuildStore.setState({
      build: {},
      customParts: {},
      priceOverrides: {},
      openCategory: null,
      clearedParts: [],
      assemblyService: false,
      lastCleared: null,
    });
  });

  // El rail decide la categoría activa; el selector central muestra solo
  // esa categoría con su lista de opciones siempre visible.
  function openFromRail(label: string) {
    const nav = screen.getByRole("navigation", { name: "Categorías de la build" });
    const button = within(nav).getByRole("button", { name: new RegExp(label, "i") });
    if (button.getAttribute("aria-current") !== "true") fireEvent.click(button);
  }

  it("muestra los enlaces y la procedencia de la pieza seleccionada", () => {
    render(<App />);
    expect(document.querySelector(".pf-store-links")).toBeNull();

    openFromRail("Memoria RAM");
    const picker = screen.getByLabelText("Memoria RAM");
    fireEvent.click(
      within(picker).getByRole("button", { name: "Seleccionar Corsair Vengeance 32GB" }),
    );

    const origin = within(picker).getByText("Revisado el 2026-12-19 · PcComponentes");
    expect(origin).toHaveClass("pf-picker-origin-offer");

    const pccomponentes = within(picker).getByRole("link", {
      name: "Ver Corsair Vengeance 32GB en PcComponentes por 149,94 €",
    });
    expect(pccomponentes).toHaveAttribute(
      "href",
      "https://www.pccomponentes.com/corsair-vengeance-ddr5-5600mhz-32gb-2x16gb-cl36-memoria-dual-amd-expo-e-intel-xmp",
    );

    const field = within(picker).getByLabelText("Precio de Corsair Vengeance 32GB");
    expect(field).toHaveAttribute(
      "title",
      expect.stringContaining("oferta de PcComponentes revisada el 2026-12-19"),
    );

    // Una pieza sin oferta verificada se presenta como estimada.
    const estimated = within(picker).getByLabelText("Precio de G.Skill Trident Z5 RGB 32GB");
    expect(estimated).toHaveAttribute("title", expect.stringContaining("estimado"));
  });

  it("anuncia la procedencia de un precio ajustado a mano", () => {
    render(<App />);
    openFromRail("Memoria RAM");
    const picker = screen.getByLabelText("Memoria RAM");
    fireEvent.click(
      within(picker).getByRole("button", { name: "Seleccionar Corsair Vengeance 32GB" }),
    );

    const field = within(picker).getByLabelText("Precio de Corsair Vengeance 32GB");
    fireEvent.change(field, { target: { value: "140" } });
    fireEvent.blur(field);

    expect(within(picker).getByText("Ajustado a mano")).toHaveClass("pf-picker-origin-override");
    expect(field).toHaveAttribute("title", expect.stringContaining("ajustado a mano"));
  });
});

describe("CSS de enlaces de tienda", () => {
  const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

  it("envuelve los enlaces en varias líneas sin desbordar", () => {
    const block = css.match(/\.pf-store-links\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(block).toMatch(/display:\s*flex/);
    expect(block).toMatch(/flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.pf-store-link\s*\{[^}]*max-width:\s*100%/);
  });

  it("da 44 px de alto táctil en móvil", () => {
    const mobile = css.slice(css.indexOf("@media (max-width: 760px)"));
    expect(mobile).toMatch(/\.pf-store-link\s*\{[^}]*min-height:\s*44px/);
  });

  it("dimensiona la lupa de búsqueda en em para seguir el texto del enlace", () => {
    const block = css.match(/\.pf-store-link-search-icon\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(block).toMatch(/width:\s*1em/);
    expect(block).toMatch(/height:\s*1em/);
  });
});
