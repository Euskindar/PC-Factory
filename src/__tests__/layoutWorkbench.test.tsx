import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { HeaderStatus } from "../components/HeaderStatus";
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

// Fixture sintética: lleva el id real de la RTX 4090, pero se aparta del
// catálogo vivo (320 mm / 300 W frente a sus 357 mm / 450 W) para que
// estos casos de layout no cambien si el catálogo evoluciona.
const GPU: Part = {
  id: "tpu-gpu-rtx4090",
  name: "NVIDIA GeForce RTX 4090",
  category: "gpu",
  brand: "NVIDIA",
  price: 1599,
  image: "nvidia",
  accent: "#76b900",
  highlights: ["24 GB GDDR6X · 320 mm"],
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

    // Cabecera, rail y resumen reflejan la selección; el resumen ya no repite
    // el progreso de componentes, que vive en el rail y la cabecera.
    const header = document.querySelector(".pf-header") as HTMLElement;
    expect(within(header).getByText("479 €", { selector: ".pf-stat-price" })).toBeInTheDocument();
    expect(within(header).getByText("~250 W")).toBeInTheDocument();

    const sum = summary();
    expect(within(sum).getByText("479 €", { selector: ".pf-total-price" })).toBeInTheDocument();
    expect(within(sum).queryByText(/componentes$/)).not.toBeInTheDocument();
    expect(within(sum).queryByRole("progressbar", { name: /componentes/ })).not.toBeInTheDocument();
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

describe("Fase 2.5 — compatibilidad y potencia en la cabecera, total en el resumen", () => {
  it("muestra los 6 hitos en verde y el subtítulo de build compatible", () => {
    const build = compatibleBuild();
    render(
      <>
        <HeaderStatus build={build} />
        <SummarySidebar build={build} />
      </>,
    );

    const compat = screen.getByLabelText("Compatibilidad de la build");
    expect(compat).toHaveClass("pf-compat", "ok");
    expect(within(compat).getAllByRole("progressbar")).toHaveLength(1);
    const bar = within(compat).getByRole("progressbar", {
      name: "Progreso de compatibilidad",
    });
    expect(bar).toHaveAttribute("aria-valuenow", "6");
    expect(bar).toHaveAttribute("aria-valuemax", "6");
    expect(bar).toHaveAttribute("aria-valuetext", "6 de 6 comprobaciones correctas");

    const milestones = compat.querySelectorAll(".pf-compat-milestone");
    expect(milestones).toHaveLength(6);
    for (const milestone of Array.from(milestones)) {
      expect(milestone).toHaveClass("ok");
    }
    expect(compat.querySelectorAll(".pf-compat-milestone.fail")).toHaveLength(0);
    expect(within(compat).getByText("6/6")).toBeInTheDocument();
    expect(within(compat).getByText("Socket CPU: correcto")).toBeInTheDocument();
    expect(
      within(compat).getByText("Build compatible · todos los checks superados"),
    ).toBeInTheDocument();

    const pdf = screen.getByRole("button", { name: /Descargar PDF/ });
    expect(pdf).not.toHaveClass("pf-summary-pdf-off");
    expect(pdf).not.toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText(/Faltan \d+ piezas? para exportar/)).not.toBeInTheDocument();
  });

  it("pasa la barra a rojo y resume el primer aviso cuando hay incompatibilidad", () => {
    const build: BuildSelection = {
      cpu: part({ id: "x-cpu", name: "CPU AM5", category: "cpu", socket: "AM5" }),
      motherboard: part({
        id: "x-mb",
        name: "Placa LGA",
        category: "motherboard",
        socket: "LGA1700",
        ramType: "DDR5",
        formFactor: "ATX",
      }),
    };
    render(<HeaderStatus build={build} />);

    const compat = screen.getByLabelText("Compatibilidad de la build");
    expect(compat).toHaveClass("pf-compat", "fail");
    expect(within(compat).getByText("0/6")).toBeInTheDocument();
    expect(within(compat).getByText("Socket CPU")).toBeInTheDocument();
    expect(
      within(compat).getByText("Socket AM5 no coincide con el LGA1700 de la placa base"),
    ).toBeInTheDocument();

    const bar = within(compat).getByRole("progressbar", {
      name: "Progreso de compatibilidad",
    });
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveAttribute(
      "aria-valuetext",
      "0 de 6 comprobaciones correctas, 1 aviso",
    );
    expect(compat.querySelectorAll(".pf-compat-milestone.fail")).toHaveLength(1);
    expect(compat.querySelectorAll(".pf-compat-milestone.pending")).toHaveLength(5);
    expect(compat.querySelector(".pf-compat-msg")).toHaveClass("fail");
  });

  it("calcula la carga de la fuente con su porcentaje y recomendación", () => {
    const build = compatibleBuild();
    render(<HeaderStatus build={build} />);

    expect(screen.getByText("475 W / 750 W · 63%")).toBeInTheDocument();
    // Canal único del hint: el texto `sr-only` (garantizado para lectores de
    // pantalla); el `title` se retiró por poco fiable en grupos no enfocables.
    expect(
      screen.getByText("Recomendada ≥ 594 W para esta build"),
    ).toBeInTheDocument();
    const chip = screen.getByRole("group", { name: "Potencia de la fuente" });
    expect(chip).not.toHaveAttribute("title");
    expect(chip).toHaveClass("pf-psu-chip", "ok");

    const bar = screen.getByRole("progressbar", { name: "Carga estimada de la fuente" });
    expect(bar).toHaveAttribute("aria-valuenow", "63");
    expect(bar).toHaveAttribute("aria-valuetext", "63 %");
    expect(bar.querySelector(".pf-psu-fill")).toHaveClass("ok");
  });

  it("marca la fuente insuficiente en rojo cuando el consumo supera su potencia", () => {
    const build = compatibleBuild({
      psu: part({ id: "s-psu-low", name: "Fuente 450W", category: "psu", wattage: 450 }),
    });
    render(<HeaderStatus build={build} />);

    expect(screen.getByText("475 W / 450 W · 106%")).toBeInTheDocument();
    expect(
      screen.getByText("Potencia insuficiente: se recomiendan 594 W"),
    ).toBeInTheDocument();
    const chip = screen.getByRole("group", { name: "Potencia de la fuente" });
    expect(chip).toHaveClass("pf-psu-chip", "err");
    const bar = screen.getByRole("progressbar", { name: "Carga estimada de la fuente" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar.querySelector(".pf-psu-fill")).toHaveClass("err");
  });

  it("suma por moneda sin convertir y conserva el total multi-moneda en el resumen", () => {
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

  it("muestra los checks pendientes y el consumo orientativo con la build vacía", () => {
    render(<HeaderStatus build={{}} />);
    const compat = screen.getByLabelText("Compatibilidad de la build");
    expect(compat).toHaveClass("pf-compat", "pending");
    expect(within(compat).getByText("0/6")).toBeInTheDocument();
    expect(within(compat).getByText("Socket CPU")).toBeInTheDocument();
    expect(within(compat).getByText("Elige CPU y placa base")).toBeInTheDocument();
    expect(compat.querySelectorAll(".pf-compat-milestone.pending")).toHaveLength(6);

    expect(screen.getByText("~195 W")).toBeInTheDocument();
    expect(
      screen.getByText("Consumo estimado ~195 W · elige una fuente para ver el margen"),
    ).toBeInTheDocument();
    const bar = screen.getByRole("progressbar", { name: "Carga estimada de la fuente" });
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveAttribute("aria-valuetext", "Sin fuente seleccionada");
    expect(screen.getByRole("group", { name: "Potencia de la fuente" })).toHaveClass(
      "pf-psu-chip",
      "idle",
    );
  });
});
