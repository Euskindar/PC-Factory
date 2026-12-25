/// <reference types="node" />
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import App from "../App";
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

    // En columna flex el rail debe estirarse al ancho del layout; si conserva
    // `align-self: start` se encoge y la lista horizontal desborda la página.
    const railCss = declarationsFor(block, ".pf-rail");
    expect(railCss).toMatch(/position:\s*static/);
    expect(railCss).toMatch(/align-self:\s*stretch/);
    expect(railCss).toMatch(/overflow:\s*visible/);

    // Cada chip contiene su texto sr-only absoluto para que el scroll
    // horizontal no ensanche el documento (causa de scroll lateral).
    expect(declarationsFor(CSS, ".pf-rail-item")).toMatch(/position:\s*relative/);

    // El servicio de montaje queda como fila compacta táctil.
    expect(declarationsFor(block, ".pf-rail-service")).toMatch(/display:\s*flex/);
    expect(declarationsFor(block, ".pf-service-row")).toMatch(/min-height:\s*44px/);
  });

  it("F2-02: el render compacto vive en el resumen y el centro queda para el selector", () => {
    render(<App />);
    const main = screen.getByRole("main");
    const summary = screen.getByLabelText("Resumen de la build");
    const renderBox = summary.querySelector(".pf-render");
    const center = main.querySelector(".pf-center");
    const perf = main.querySelector(".pf-perf");
    expect(renderBox).not.toBeNull();
    expect(center).not.toBeNull();
    expect(perf).not.toBeNull();

    // Render dentro del resumen, sin leyenda ni checklist.
    expect(summary.contains(renderBox!)).toBe(true);
    expect(center!.contains(renderBox!)).toBe(false);
    expect(center!.querySelector(".pf-picker")).not.toBeNull();
    expect(renderBox!.querySelector(".pf-render-legend")).toBeNull();
    expect(within(renderBox as HTMLElement).queryByRole("list")).not.toBeInTheDocument();
    expect(
      within(renderBox as HTMLElement).getByRole("img", { name: "Render de la build" }),
    ).toBeInTheDocument();

    // El resumen conserva total y PDF; compatibilidad y fuente viven arriba.
    expect(within(summary).getByText("Total")).toBeInTheDocument();
    expect(within(summary).getByRole("button", { name: /Descargar PDF/ })).toBeInTheDocument();
    expect(within(summary).queryByLabelText("Compatibilidad de la build")).not.toBeInTheDocument();
    expect(within(summary).queryByRole("progressbar")).not.toBeInTheDocument();

    // El render no es sticky; el resumen sí, anclado bajo la cabecera de 125 px.
    expect(declarationsFor(CSS, ".pf-render")).not.toMatch(/position:\s*sticky/);
    expect(declarationsFor(CSS, ".pf-summary")).toMatch(/position:\s*sticky/);
    expect(declarationsFor(CSS, ".pf-summary")).toMatch(
      /top:\s*calc\(var\(--pf-header-h\) \+ 8px\)/,
    );
    expect(declarationsFor(CSS, ".pf-side")).toMatch(/align-self:\s*stretch/);
    expect(declarationsFor(CSS, ".pf-summary .pf-render")).toMatch(/background:\s*transparent/);
    expect(declarationsFor(CSS, ".pf-summary .pf-render")).toMatch(/border:\s*0/);
    expect(declarationsFor(CSS, ".pf-summary .pf-render")).toMatch(/padding:\s*0/);
    expect(declarationsFor(CSS, ".pf-render-svg")).toMatch(
      /height:\s*clamp\(150px,\s*21vh,\s*210px\)/,
    );
    expect(declarationsFor(CSS, ":root")).toMatch(/--pf-header-h:\s*125px/);

    // Rejilla de dos filas: rail a la izquierda (span 2), rendimiento bajo
    // centro y resumen.
    expect(declarationsFor(CSS, ".pf-layout")).toMatch(/grid-template-rows:\s*auto auto/);
    expect(declarationsFor(CSS, ".pf-rail")).toMatch(/grid-row:\s*1 \/ span 2/);
    expect(declarationsFor(CSS, ".pf-perf")).toMatch(/grid-column:\s*2 \/ -1/);
    expect(declarationsFor(CSS, ".pf-perf")).toMatch(/grid-row:\s*2/);
  });

  it("F2-03: ≤760 la cabecera es compacta con piezas, total y versión legibles sin ocultar la versión", () => {
    render(<App />);
    const banner = document.querySelector(".pf-header") as HTMLElement;
    expect(banner).not.toBeNull();
    expect(within(banner).getByText("piezas")).toBeInTheDocument();
    expect(within(banner).getByText("Total")).toBeInTheDocument();
    const version = within(banner).getByText(/v0\.9/);
    expect(version).toBeInTheDocument();
    expect(within(banner).getByLabelText("Compatibilidad de la build")).toBeInTheDocument();

    const block = mediaBlock("max-width: 760px");
    const innerCss = declarationsFor(block, ".pf-header-inner");
    expect(innerCss).toMatch(/flex-wrap:\s*nowrap/);
    expect(innerCss).toMatch(/height:\s*48px/);
    expect(declarationsFor(block, ".pf-header-stats")).toMatch(/margin-left:\s*auto/);
    expect(declarationsFor(block, ".pf-version")).not.toMatch(/display:\s*none/);
    expect(block).not.toMatch(/\.pf-version\s*\{[^}]*display:\s*none/);

    // El rail queda sticky justo bajo la cabecera compacta real (90 px).
    const railCss = declarationsFor(block, ".pf-rail");
    expect(railCss).toMatch(/position:\s*sticky/);
    expect(railCss).toMatch(/top:\s*var\(--pf-mobile-header-h\)/);

    // La altura real de la cabecera compacta se publica como variable.
    expect(declarationsFor(block, ":root")).toMatch(/--pf-mobile-header-h:\s*90px/);
    expect(declarationsFor(block, ":root")).toMatch(
      /--pf-header-h:\s*var\(--pf-mobile-header-h\)/,
    );
  });

  it("F2-04: la cabecera aloja la barra de compatibilidad y la fuente; el resumen no tiene plegable ni checklist", () => {
    render(<App />);
    const header = document.querySelector(".pf-header") as HTMLElement;
    const compat = within(header).getByLabelText("Compatibilidad de la build");
    expect(compat.querySelectorAll(".pf-compat-milestone")).toHaveLength(6);
    expect(
      within(header).getByRole("progressbar", { name: "Progreso de compatibilidad" }),
    ).toBeInTheDocument();
    expect(
      within(header).getByRole("progressbar", { name: "Carga estimada de la fuente" }),
    ).toBeInTheDocument();
    expect(within(compat).getByRole("status")).toHaveTextContent("Socket CPU");

    const summary = screen.getByLabelText("Resumen de la build");
    expect(within(summary).queryByLabelText("Compatibilidad de la build")).not.toBeInTheDocument();
    expect(within(summary).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(summary).queryByRole("button", { name: /Detalle/ })).not.toBeInTheDocument();
    expect(summary.querySelector(".pf-summary-toggle")).toBeNull();
    expect(summary.querySelector(".pf-summary-details")).toBeNull();

    // No quedan reglas de la tarjeta de compatibilidad ni del plegable.
    expect(CSS).not.toMatch(
      /pf-summary-toggle|pf-summary-details|pf-compat-badge|pf-compat-icon|pf-render-legend/,
    );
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
    expect(declarationsFor(mobile, ".pf-url-manual-head")).toMatch(/min-height:\s*44px/);
    expect(declarationsFor(mobile, ".pf-url-read")).toMatch(/min-height:\s*44px/);

    // Foco visible (contorno ámbar) en botones y campos.
    expect(CSS).toMatch(/button:focus-visible/);
    expect(CSS).toMatch(/input:focus-visible/);
    expect(mobile).toMatch(/\.pf-picker-remove:focus-visible/);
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

    // El resumen solo tiene el botón de PDF; nada de Vaciar, quitar ni checks.
    expect(within(summary).queryByRole("button", { name: "Vaciar" })).not.toBeInTheDocument();
    expect(within(summary).queryByRole("button", { name: /Quitar/ })).not.toBeInTheDocument();
    expect(within(summary).queryAllByRole("checkbox")).toHaveLength(0);
    const summaryButtons = within(summary).getAllByRole("button");
    expect(summaryButtons).toHaveLength(1);
    for (const button of summaryButtons) {
      expect(button.getAttribute("aria-label") ?? button.textContent ?? "").toMatch(
        /Descargar PDF/,
      );
    }
  });
});

describe("Fase 2.5 — render en el resumen, compatibilidad en cabecera y rail sticky", () => {
  it("F2.5-01: el centro es solo el selector y el resumen solo render, total y PDF", () => {
    render(<App />);
    const center = document.querySelector(".pf-center") as HTMLElement;
    expect(center).not.toBeNull();
    expect(center.children).toHaveLength(1);
    expect(center.firstElementChild).toHaveClass("pf-picker");
    expect(center.querySelector(".pf-render")).toBeNull();

    // Abrir una categoría sigue dejando un único selector en el centro.
    fireEvent.click(document.getElementById("rail-cat-cpu")!);
    expect(center.children).toHaveLength(1);
    expect(center.firstElementChild).toHaveClass("pf-picker");
    expect(within(center).getByLabelText("Procesador")).toBeInTheDocument();
    expect(center.querySelector(".pf-render")).toBeNull();

    const summary = screen.getByLabelText("Resumen de la build");
    const renderBox = summary.querySelector(".pf-render");
    expect(renderBox).not.toBeNull();
    expect(renderBox!.querySelector(".pf-render-svg")).not.toBeNull();
    expect(within(summary).getByText("Tu build")).toBeInTheDocument();
    expect(within(summary).getByText("Total")).toBeInTheDocument();
    expect(within(summary).getByRole("button", { name: /Descargar PDF/ })).toBeInTheDocument();
    expect(summary.querySelectorAll(":scope > *")).toHaveLength(2);
  });

  it("F2.5-02: la cabecera muestra hitos, subtítulo y fuente junto a la versión", () => {
    render(<App />);
    const header = document.querySelector(".pf-header") as HTMLElement;
    const compat = within(header).getByLabelText("Compatibilidad de la build");
    const bar = within(compat).getByRole("progressbar", {
      name: "Progreso de compatibilidad",
    });
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "6");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(compat.querySelectorAll(".pf-compat-milestone")).toHaveLength(6);
    expect(within(compat).getByRole("status")).toHaveTextContent("Elige CPU y placa base");
    expect(within(header).getByRole("group", { name: "Potencia de la fuente" })).toBeInTheDocument();
    expect(within(header).getByText(/v0\.9/)).toBeInTheDocument();

    const summary = screen.getByLabelText("Resumen de la build");
    expect(within(summary).queryByLabelText("Compatibilidad de la build")).not.toBeInTheDocument();
    expect(within(summary).queryByRole("group", { name: "Potencia de la fuente" })).not.toBeInTheDocument();
  });

  it("F2.5-03: en escritorio el rail es sticky bajo la cabecera con scroll propio", () => {
    render(<App />);
    const rail = screen.getByRole("navigation", { name: "Categorías de la build" });
    expect(rail.querySelectorAll(".pf-rail-list > li")).toHaveLength(8);

    const railCss = declarationsFor(CSS, ".pf-rail");
    expect(railCss).toMatch(/position:\s*sticky/);
    expect(railCss).toMatch(/top:\s*calc\(var\(--pf-header-h\) \+ 8px\)/);
    expect(railCss).toMatch(/align-self:\s*start/);
    expect(railCss).toMatch(/max-height:\s*calc\(100vh - var\(--pf-header-h\) - 16px\)/);
    expect(railCss).toMatch(/overflow-y:\s*auto/);
    expect(railCss).toMatch(/grid-row:\s*1 \/ span 2/);
    expect(declarationsFor(CSS, ".pf-rail-list")).toMatch(/flex-direction:\s*column/);

    // ≤1080 vuelve al flujo normal y se estira al ancho del layout.
    const tablet = mediaBlock("max-width: 1080px");
    expect(declarationsFor(tablet, ".pf-layout")).toMatch(/flex-direction:\s*column/);
    expect(declarationsFor(tablet, ".pf-side")).toMatch(/min-height:\s*0/);
    expect(declarationsFor(tablet, ".pf-summary")).toMatch(/position:\s*static/);
  });

  it("F2.5-04: los avisos se apilan centrados en la ventana sin depender de transform", () => {
    const stackCss = declarationsFor(CSS, ".pf-toast-stack");
    expect(stackCss).toMatch(/position:\s*fixed/);
    expect(stackCss).toMatch(/left:\s*0/);
    expect(stackCss).toMatch(/right:\s*0/);
    expect(stackCss).toMatch(/bottom:\s*22px/);
    expect(stackCss).toMatch(/flex-direction:\s*column-reverse/);
    expect(stackCss).toMatch(/align-items:\s*center/);
    expect(stackCss).toMatch(/gap:\s*10px/);
    expect(stackCss).toMatch(/pointer-events:\s*none/);

    const toastCss = declarationsFor(CSS, ".pf-toast");
    expect(toastCss).toMatch(/position:\s*relative/);
    expect(toastCss).toMatch(/width:\s*fit-content/);
    expect(toastCss).toMatch(/max-width:\s*min\(560px,\s*100%\)/);
    expect(toastCss).toMatch(/pointer-events:\s*auto/);
    // Framer Motion escribe transform inline al animar la entrada; centrar
    // con translateX(-50%) dejaba el aviso desplazado a la mitad.
    expect(toastCss).not.toMatch(/transform:\s*translateX/);
    // El apilado lo resuelve el gap de la pila, no reglas hermanas.
    expect(CSS).not.toMatch(/\.pf-toast\s*\+\s*\.pf-toast/);
  });
});
