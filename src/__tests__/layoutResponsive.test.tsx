/// <reference types="node" />
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import App from "../App";
import { SummarySidebar } from "../components/SummarySidebar";
import { useBuildStore } from "../store/useBuildStore";

/* ── Utilidades para inspeccionar las reglas responsive de src/index.css ── */

const CSS = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Contenido interior de un bloque `@media (query)` (el primero que aparece). */
function mediaBlock(query: string): string {
  const start = CSS.indexOf(`@media (${query})`);
  expect(start).toBeGreaterThanOrEqual(0);
  const open = CSS.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < CSS.length; i++) {
    if (CSS[i] === "{") depth++;
    else if (CSS[i] === "}") {
      depth--;
      if (depth === 0) return CSS.slice(open + 1, i);
    }
  }
  throw new Error(`Bloque @media sin cerrar: ${query}`);
}

/** Declaraciones de todas las reglas con ese selector exacto dentro del texto. */
function declarationsFor(scope: string, selector: string): string {
  const re = new RegExp(`(?:^|\\n)\\s*${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`, "g");
  const found: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(scope)) !== null) found.push(match[1]);
  return found.join("\n");
}

beforeEach(() => {
  localStorage.clear();
  useBuildStore.setState({
    build: {},
    assemblyService: false,
    openCategory: null,
    clearedParts: [],
    lastCleared: null,
    toast: null,
    customParts: {},
  });
});

describe("Fase 2 — responsive y ergonomía", () => {
  it("F2-01: ≤1080 el rail pasa a chips horizontales con snap y conserva contador y Vaciar", () => {
    render(<App />);
    const rail = screen.getByRole("navigation", { name: "Categorías de la build" });
    const head = rail.querySelector(".pf-rail-head");
    const list = rail.querySelector(".pf-rail-list");
    expect(head).not.toBeNull();
    expect(list).not.toBeNull();

    // La cabecera del rail (contador + Vaciar) precede a la lista de chips.
    expect(within(head as HTMLElement).getByText("0/8")).toBeInTheDocument();
    expect(within(head as HTMLElement).getByRole("button", { name: "Vaciar" })).toBeInTheDocument();
    expect(head!.compareDocumentPosition(list!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list!.querySelectorAll(":scope > li")).toHaveLength(8);

    const block = mediaBlock("max-width: 1080px");
    const listCss = declarationsFor(block, ".pf-rail-list");
    expect(listCss).toMatch(/flex-direction:\s*row/);
    expect(listCss).toMatch(/overflow-x:\s*auto/);
    expect(listCss).toMatch(/scroll-snap-type:\s*x\s+(proximity|mandatory)/);
    expect(declarationsFor(block, ".pf-rail-card")).toMatch(/scroll-snap-align:\s*start/);

    // Cada chip contiene su texto sr-only absoluto para que el scroll
    // horizontal no ensanche el documento (causa de scroll lateral).
    expect(declarationsFor(CSS, ".pf-rail-item")).toMatch(/position:\s*relative/);

    // El servicio de montaje queda como fila compacta táctil.
    expect(declarationsFor(block, ".pf-rail-service")).toMatch(/display:\s*flex/);
    expect(declarationsFor(block, ".pf-service-row")).toMatch(/min-height:\s*44px/);
  });

  it("F2-02: en escritorio el render es compacto y adaptativo, sin tapar selector ni panel de rendimiento", () => {
    render(<App />);
    const main = screen.getByRole("main");
    const renderBox = main.querySelector(".pf-render");
    const perf = main.querySelector(".pf-perf");
    expect(renderBox).not.toBeNull();
    expect(perf).not.toBeNull();

    const center = renderBox!.closest(".pf-center");
    expect(center).not.toBeNull();
    expect(center!.contains(perf!)).toBe(false);
    expect(renderBox!.compareDocumentPosition(perf!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // El render precede al selector dentro del centro. No es sticky: en
    // ventanas de ~900 px el sticky tapaba el selector al desplazarse.
    const picker = center!.querySelector(".pf-picker");
    expect(picker).not.toBeNull();
    expect(renderBox!.compareDocumentPosition(picker!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(declarationsFor(CSS, ".pf-render")).not.toMatch(/position:\s*sticky/);

    // Altura adaptativa al viewport (alternativa admitida por el plan).
    expect(declarationsFor(CSS, ".pf-render-svg")).toMatch(/height:\s*clamp\(/);

    // El resumen sticky se ancla bajo la cabecera real y su columna se estira
    // para tener recorrido sin invadir el panel de rendimiento.
    expect(declarationsFor(CSS, ".pf-summary")).toMatch(/top:\s*calc\(var\(--pf-header-h\)/);
    expect(declarationsFor(CSS, ".pf-side")).toMatch(/align-self:\s*stretch/);
    expect(declarationsFor(CSS, ":root")).toMatch(/--pf-header-h:\s*108px/);
  });

  it("F2-03: ≤760 la cabecera es compacta con piezas, total y versión legibles sin ocultar la versión", () => {
    render(<App />);
    const banner = document.querySelector(".pf-header");
    expect(banner).not.toBeNull();
    expect(within(banner as HTMLElement).getByText("piezas")).toBeInTheDocument();
    expect(within(banner as HTMLElement).getByText("Total")).toBeInTheDocument();
    const version = within(banner as HTMLElement).getByText(/v0\.9/);
    expect(version).toBeInTheDocument();

    const block = mediaBlock("max-width: 760px");
    const innerCss = declarationsFor(block, ".pf-header-inner");
    expect(innerCss).toMatch(/flex-wrap:\s*nowrap/);
    expect(innerCss).toMatch(/height:\s*48px/);
    expect(declarationsFor(block, ".pf-header-stats")).toMatch(/margin-left:\s*auto/);
    expect(declarationsFor(block, ".pf-version")).not.toMatch(/display:\s*none/);
    expect(block).not.toMatch(/\.pf-version\s*\{[^}]*display:\s*none/);

    // El rail queda sticky justo bajo la cabecera compacta.
    const railCss = declarationsFor(block, ".pf-rail");
    expect(railCss).toMatch(/position:\s*sticky/);
    expect(railCss).toMatch(/top:\s*var\(--pf-mobile-header-h\)/);

    // La altura real de la cabecera compacta se publica como variable.
    expect(declarationsFor(block, ":root")).toMatch(/--pf-mobile-header-h:\s*71px/);
    expect(declarationsFor(block, ":root")).toMatch(
      /--pf-header-h:\s*var\(--pf-mobile-header-h\)/,
    );
  });

  it("F2-04: el resumen es plegable con control accesible y mantiene total y PDF fuera del bloque plegado", () => {
    render(<SummarySidebar build={{}} />);
    const toggle = screen.getByRole("button", { name: /Detalle de compatibilidad y carga/ });
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "pf-summary-details");

    const details = document.getElementById("pf-summary-details");
    expect(details).not.toBeNull();
    expect(details).toHaveClass("pf-summary-details", "is-collapsed");

    // Total y PDF quedan fuera del bloque plegable: siempre visibles.
    const total = screen.getByText(/0 €/, { selector: ".pf-total-price" });
    const pdf = screen.getByRole("button", { name: /Descargar PDF/ });
    expect(details!.contains(total)).toBe(false);
    expect(details!.contains(pdf)).toBe(false);

    // El detalle contiene carga de la fuente y compatibilidad.
    expect(details).toContainElement(screen.getByRole("progressbar", { name: "Carga estimada de la fuente" }));
    expect(details).toContainElement(screen.getByLabelText("Compatibilidad de la build"));

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(details).toHaveClass("is-open");
    expect(details).not.toHaveClass("is-collapsed");
    expect(toggle).toHaveTextContent("−");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(details).toHaveClass("is-collapsed");
    expect(toggle).toHaveTextContent("+");

    // El botón solo existe en móvil; en escritorio el detalle siempre se ve.
    expect(declarationsFor(CSS, ".pf-summary-toggle")).toMatch(/display:\s*none/);
    const mobile = mediaBlock("max-width: 760px");
    expect(declarationsFor(mobile, ".pf-summary-toggle")).toMatch(/display:\s*flex/);
    expect(declarationsFor(mobile, ".pf-summary-details.is-collapsed")).toMatch(/display:\s*none/);
  });

  it("F2-05: ≤760 los objetivos táctiles miden ≥44 px y el foco es visible", () => {
    const mobile = mediaBlock("max-width: 760px");
    expect(declarationsFor(mobile, ".pf-rail-item")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-rail-remove")).toMatch(/width:\s*44px/);
    expect(declarationsFor(mobile, ".pf-rail-remove")).toMatch(/height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-rail-clear")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-picker-search input")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-picker-search-clear")).toMatch(/width:\s*44px/);
    expect(declarationsFor(mobile, ".pf-picker-filter select")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-picker-remove")).toMatch(/width:\s*44px/);
    expect(declarationsFor(mobile, ".pf-option-hit")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-price-field")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-summary-pdf")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(CSS, ".pf-summary-toggle")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-url-manual-head")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-url-read")).toMatch(/min-height:\s*44px/);

    // Foco visible (contorno ámbar) en botones y campos.
    expect(CSS).toMatch(/button:focus-visible/);
    expect(CSS).toMatch(/input:focus-visible/);
    expect(mobile).toMatch(/\.pf-summary-toggle:focus-visible/);
    expect(mobile).toMatch(/outline:\s*2px solid var\(--accent-soft\)/);
  });

  it("F2-06: ninguna acción se duplica entre rail y resumen", () => {
    render(<App />);
    const rail = screen.getByRole("navigation", { name: "Categorías de la build" });
    const summary = screen.getByLabelText("Resumen de la build");

    expect(
      screen.getAllByRole("navigation", { name: "Categorías de la build" }),
    ).toHaveLength(1);

    // El rail concentra Vaciar, categorías y el checkbox de montaje.
    expect(within(rail).getByRole("button", { name: "Vaciar" })).toBeInTheDocument();
    expect(within(rail).getAllByRole("checkbox")).toHaveLength(1);

    // El resumen solo tiene el PDF y el pulsador de detalle (oculto en escritorio).
    expect(within(summary).queryByRole("button", { name: "Vaciar" })).not.toBeInTheDocument();
    expect(within(summary).queryByRole("button", { name: /Quitar/ })).not.toBeInTheDocument();
    expect(within(summary).queryAllByRole("checkbox")).toHaveLength(0);
    const summaryButtons = within(summary).getAllByRole("button");
    const labels = summaryButtons.map((b) => b.getAttribute("aria-label") ?? b.textContent ?? "");
    for (const label of labels) {
      expect(label).toMatch(/Descargar PDF|Detalle de compatibilidad y carga/);
    }
  });
});
