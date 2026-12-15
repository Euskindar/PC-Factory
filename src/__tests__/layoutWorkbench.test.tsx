import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { SummarySidebar } from "../components/SummarySidebar";
import { useBuildStore } from "../store/useBuildStore";
import { formatMoney } from "../data/money";
import type { BuildSelection, Part, PartCategory } from "../types";
import type { PartRepository } from "../data/repository";
import * as catalog from "../data/catalog";

/* ── Piezas de prueba (las categorías TPU no viven en el catálogo local) ── */

const CPU: Part = {
  id: "tpu-cpu-ryzen7-9800x3d",
  name: "AMD Ryzen 7 9800X3D",
  category: "cpu",
  brand: "AMD",
  price: 479,
  image: "amd",
  accent: "#ff5c35",
  highlights: ["8 núcleos · 16 hilos", "AM5 · 120W"],
  socket: "AM5",
  tdp: 120,
  released: "2024-11-07",
};

const CPU_FAST: Part = {
  id: "tpu-cpu-ryzen9-9950x",
  name: "AMD Ryzen 9 9950X",
  category: "cpu",
  brand: "AMD",
  price: 649,
  image: "amd",
  accent: "#ff5c35",
  highlights: ["16 núcleos · 32 hilos", "AM5 · 170W"],
  socket: "AM5",
  tdp: 170,
  released: "2024-08-15",
};

const GPU: Part = {
  id: "tpu-gpu-rtx4090",
  name: "NVIDIA GeForce RTX 4090",
  category: "gpu",
  brand: "NVIDIA",
  price: 1599,
  image: "nvidia",
  accent: "#76b900",
  highlights: ["24 GB GDDR6X · 357 mm"],
  vram: 24,
  length: 320,
  tdp: 300,
  released: "2022-10-12",
};

vi.mock("../data/repository", () => ({
  getPartRepository: () =>
    ({
      getPartsByCategory(category: PartCategory): Part[] {
        if (category === "cpu") return [CPU, CPU_FAST];
        if (category === "gpu") return [GPU];
        if (category === "storage") return [];
        return catalog.CATALOG.filter((p) => p.category === category);
      },
      getPartById(id: string): Part | undefined {
        return [CPU, CPU_FAST, GPU].find((p) => p.id === id) ?? catalog.getPartById(id);
      },
    }) satisfies PartRepository,
}));

/* ── Piezas mínimas para probar el resumen sin depender del catálogo ── */

function part(base: Partial<Part> & Pick<Part, "id" | "name" | "category">): Part {
  return {
    brand: "Test",
    price: 100,
    image: "",
    accent: "#888888",
    highlights: [],
    ...base,
  };
}

const SUMMARY_PIECES = {
  cpu: part({ id: "s-cpu", name: "CPU AM5", category: "cpu", socket: "AM5", tdp: 120 }),
  motherboard: part({
    id: "s-mb",
    name: "Placa AM5",
    category: "motherboard",
    socket: "AM5",
    ramType: "DDR5",
    formFactor: "ATX",
  }),
  gpu: part({ id: "s-gpu", name: "GPU", category: "gpu", length: 320, tdp: 300 }),
  ram: part({ id: "s-ram", name: "RAM DDR5", category: "ram", ramType: "DDR5" }),
  storage: part({ id: "s-ssd", name: "SSD", category: "storage" }),
  psu: part({ id: "s-psu", name: "Fuente 750W", category: "psu", wattage: 750 }),
  case: part({
    id: "s-case",
    name: "Caja ATX",
    category: "case",
    caseFormFactors: ["ATX", "mATX"],
    maxGpuLength: 350,
    maxCoolerHeight: 160,
  }),
  cooler: part({
    id: "s-cooler",
    name: "Disipador 150",
    category: "cooler",
    coolerType: "air",
    height: 150,
    supportedSockets: ["AM5"],
    tdpRating: 200,
  }),
} satisfies Record<PartCategory, Part>;

function compatibleBuild(overrides: Partial<BuildSelection> = {}): BuildSelection {
  return { ...SUMMARY_PIECES, ...overrides };
}

const rail = () => screen.getByRole("navigation", { name: "Categorías de la build" });
const picker = (label: string) => screen.getByLabelText(label);
const summary = () => screen.getByLabelText("Resumen de la build");

function openFromRail(label: string) {
  const button = within(rail()).getByRole("button", { name: new RegExp(label, "i") });
  if (button.getAttribute("aria-current") !== "true") fireEvent.click(button);
  return button;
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

describe("Fase 1 — rail, selector central y resumen", () => {
  it("solo mantiene una categoría activa y permite cerrarla y reabrir desde el acceso rápido", () => {
    render(<App />);

    openFromRail("Procesador");
    expect(screen.getByLabelText("Procesador")).toBeInTheDocument();

    openFromRail("Placa base");
    expect(document.getElementById("rail-cat-cpu")).not.toHaveAttribute("aria-current");
    expect(document.getElementById("rail-cat-motherboard")).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByLabelText("Placa base")).toBeInTheDocument();
    expect(screen.queryByLabelText("Procesador")).not.toBeInTheDocument();

    // Pulsar la categoría activa cierra el selector y muestra el estado vacío.
    fireEvent.click(document.getElementById("rail-cat-motherboard")!);
    expect(screen.getByText("Elige un componente")).toBeInTheDocument();

    const quick = screen.getByRole("group", { name: "Acceso rápido a categorías" });
    fireEvent.click(within(quick).getByRole("button", { name: /Memoria RAM/ }));
    expect(screen.getByLabelText("Memoria RAM")).toBeInTheDocument();
  });

  it("seleccionar una pieza deja el selector abierto y actualiza cabecera, rail y progreso", () => {
    render(<App />);
    openFromRail("Procesador");
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

    // El panel sigue abierto con la cabecera de la pieza elegida.
    expect(screen.getByLabelText("Procesador")).toBeInTheDocument();
    expect(
      within(picker("Procesador")).getByText("AMD Ryzen 7 9800X3D", {
        selector: ".pf-picker-title",
      }),
    ).toBeInTheDocument();
    expect(
      within(picker("Procesador")).getByText("479 €", { selector: ".pf-picker-price" }),
    ).toBeInTheDocument();

    // El rail refleja pieza, precio y estado.
    const railNav = rail();
    expect(within(railNav).getByText("1/8")).toBeInTheDocument();
    expect(within(railNav).getByText("AMD Ryzen 7 9800X3D")).toBeInTheDocument();
    expect(within(railNav).getByText("479 €", { selector: ".pf-rail-price" })).toBeInTheDocument();
    expect(
      within(railNav).getByRole("button", { name: "Quitar AMD Ryzen 7 9800X3D de la build" }),
    ).toBeInTheDocument();

    // Progreso y total del resumen.
    const sum = summary();
    expect(within(sum).getByText("1/8 componentes")).toBeInTheDocument();
    expect(within(sum).getByText("479 €", { selector: ".pf-total-price" })).toBeInTheDocument();
    expect(
      within(sum).getByRole("progressbar", { name: "1 de 8 componentes seleccionados" }),
    ).toHaveAttribute("aria-valuenow", "1");
  });

  it("cambiar de pieza en la misma categoría reemplaza la selección", () => {
    render(<App />);
    openFromRail("Procesador");
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 9 9950X" }));

    const railNav = rail();
    expect(within(railNav).getByText("AMD Ryzen 9 9950X")).toBeInTheDocument();
    expect(within(railNav).queryByText("AMD Ryzen 7 9800X3D")).not.toBeInTheDocument();
    expect(within(railNav).getByText("649 €", { selector: ".pf-rail-price" })).toBeInTheDocument();
    expect(within(railNav).getByText("1/8")).toBeInTheDocument();
    expect(within(summary()).getByText("649 €", { selector: ".pf-total-price" })).toBeInTheDocument();
  });

  it("quitar una pieza desde el rail limpia build, selector y total", () => {
    render(<App />);
    openFromRail("Procesador");
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

    fireEvent.click(
      within(rail()).getByRole("button", { name: "Quitar AMD Ryzen 7 9800X3D de la build" }),
    );

    expect(useBuildStore.getState().build.cpu).toBeUndefined();
    expect(within(rail()).queryByText("AMD Ryzen 7 9800X3D")).not.toBeInTheDocument();
    expect(
      within(rail()).queryByRole("button", { name: /Quitar/ }),
    ).not.toBeInTheDocument();
    expect(within(picker("Procesador")).getByText("Selecciona procesador")).toBeInTheDocument();
    expect(
      within(summary()).getByText("0 €", { selector: ".pf-total-price" }),
    ).toBeInTheDocument();
  });

  it("el resumen no duplica la lista de componentes, precios, quitar, vaciar ni checkboxes", () => {
    render(<App />);
    openFromRail("Procesador");
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

    const sum = summary();
    expect(within(sum).queryByText("AMD Ryzen 7 9800X3D")).not.toBeInTheDocument();
    expect(within(sum).queryAllByRole("checkbox")).toHaveLength(0);
    expect(within(sum).queryByRole("button", { name: /Quitar/ })).not.toBeInTheDocument();
    expect(within(sum).queryByRole("button", { name: "Vaciar" })).not.toBeInTheDocument();
    // El total y el PDF sí permanecen en el resumen.
    expect(within(sum).getByText("479 €", { selector: ".pf-total-price" })).toBeInTheDocument();
    expect(within(sum).getByRole("button", { name: /Descargar PDF/ })).toBeInTheDocument();
  });

  it("Vaciar vive en el rail, empieza deshabilitado y permite deshacer", () => {
    render(<App />);
    const clear = within(rail()).getByRole("button", { name: "Vaciar" });
    expect(clear).toBeDisabled();

    openFromRail("Procesador");
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));
    expect(clear).not.toBeDisabled();

    fireEvent.click(clear);
    expect(useBuildStore.getState().build.cpu).toBeUndefined();
    expect(screen.getByText("Build vaciada")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(useBuildStore.getState().build.cpu?.name).toBe("AMD Ryzen 7 9800X3D");
    expect(within(rail()).getByText("AMD Ryzen 7 9800X3D")).toBeInTheDocument();
  });

  it("el servicio de montaje se controla solo desde el rail y suma al total", () => {
    render(<App />);
    const service = screen.getByLabelText("Servicios adicionales");
    const checkbox = service.querySelector("input[type='checkbox']");
    expect(checkbox).not.toBeNull();
    expect(within(summary()).queryAllByRole("checkbox")).toHaveLength(0);

    fireEvent.click(checkbox!);
    expect(useBuildStore.getState().assemblyService).toBe(true);
    expect(
      within(summary()).getByText("30 €", { selector: ".pf-total-price" }),
    ).toBeInTheDocument();
    expect(service.querySelector(".pf-service-row")).toHaveClass("on");
  });
});

describe("Fase 1 — tarjeta de compatibilidad, potencia y total del resumen", () => {
  it("muestra los 6 checks en verde y el badge Compatible con una build completa", () => {
    const build = compatibleBuild();
    render(<SummarySidebar build={build} />);

    const compat = screen.getByLabelText("Compatibilidad de la build");
    expect(within(compat).getAllByRole("listitem")).toHaveLength(6);
    expect(within(compat).getByText("Compatible")).toBeInTheDocument();
    expect(within(compat).getAllByText("✓", { selector: ".pf-compat-icon" })).toHaveLength(6);
    expect(within(compat).queryByText(/Aviso:/)).not.toBeInTheDocument();

    const pdf = screen.getByRole("button", { name: /Descargar PDF/ });
    expect(pdf).not.toHaveClass("pf-summary-pdf-off");
    expect(pdf).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText(/Faltan \d+ piezas? para exportar/)).not.toBeInTheDocument();
  });

  it("resume avisos cuando la build tiene una incompatibilidad", () => {
    const build = compatibleBuild({
      cpu: part({ id: "x-cpu", name: "CPU AM5", category: "cpu", socket: "AM5" }),
      motherboard: part({
        id: "x-mb",
        name: "Placa LGA",
        category: "motherboard",
        socket: "LGA1700",
        ramType: "DDR5",
        formFactor: "ATX",
      }),
    });
    render(<SummarySidebar build={build} />);

    const compat = screen.getByLabelText("Compatibilidad de la build");
    expect(within(compat).getByText("1 aviso")).toBeInTheDocument();
    expect(within(compat).getByText(/Aviso:/)).toBeInTheDocument();
    expect(within(compat).getAllByText("✕", { selector: ".pf-compat-icon" })).toHaveLength(1);
  });

  it("calcula la barra de carga de la fuente con su porcentaje y recomendación", () => {
    const build = compatibleBuild();
    render(<SummarySidebar build={build} />);

    expect(screen.getByText("475 W / 750 W · 63%")).toBeInTheDocument();
    expect(screen.getByText("Recomendada ≥ 594 W para esta build")).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "Carga estimada de la fuente" });
    expect(bar).toHaveAttribute("aria-valuenow", "63");
    expect(bar.querySelector(".pf-psu-fill")).toHaveClass("ok");
  });

  it("suma por moneda sin convertir y conserva el total multi-moneda", () => {
    const build: BuildSelection = {
      cpu: part({ id: "eur-cpu", name: "CPU €", category: "cpu", price: 479 }),
      gpu: part({
        id: "usd-gpu",
        name: "GPU $",
        category: "gpu",
        price: 99,
        currency: "USD",
      }),
    };
    render(<SummarySidebar build={build} />);

    // Las dos monedas van en líneas separadas por " + " sin convertir.
    const total = screen.getByText(/479 €/, { selector: ".pf-total-price" });
    expect(total).toHaveTextContent(/479 €/);
    expect(total).toHaveTextContent(/\+\s*99\s*US\$/);
    expect(formatMoney(99, "USD")).toMatch(/99\s*US\$/);
  });

  it("deshabilita el PDF con aviso y toast mientras falten piezas", () => {
    render(<SummarySidebar build={{}} />);
    const pdf = screen.getByRole("button", { name: /Descargar PDF/ });
    expect(pdf).toHaveClass("pf-summary-pdf-off");
    expect(pdf).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Faltan 8 piezas para exportar.")).toBeInTheDocument();

    fireEvent.click(pdf);
    expect(useBuildStore.getState().toast?.message).toBe(
      "Completa la build primero: faltan 8 piezas.",
    );
  });

  it("muestra el badge de checks pendientes cuando la build está vacía", () => {
    render(<SummarySidebar build={{}} />);
    const compat = screen.getByLabelText("Compatibilidad de la build");
    expect(within(compat).getByText("0/6 comprobados")).toBeInTheDocument();
    expect(within(compat).getByText("Socket CPU")).toBeInTheDocument();
    expect(
      within(compat).getAllByText("○", { selector: ".pf-compat-icon" }),
    ).toHaveLength(6);
  });
});