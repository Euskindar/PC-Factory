import { render, screen, within, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { test, expect, beforeEach, vi } from "vitest";
import App from "../App";
import { useBuildStore } from "../store/useBuildStore";
import type { Part, PartCategory } from "../types";
import type { PartRepository } from "../data/repository";
import * as catalog from "../data/catalog";

const TEST_CPU: Part[] = [
  {
    id: "tpu-cpu-ryzen7-9800x3d",
    name: "AMD Ryzen 7 9800X3D",
    category: "cpu",
    brand: "AMD",
    price: 479,
    image: "amd",
    accent: "#ff5c35",
    highlights: ["8 núcleos · 16 hilos · 3D V-Cache", "AM5 · 120W"],
    socket: "AM5",
    cores: 8,
    threads: 16,
    tdp: 120,
    released: "2024-11-07",
    cpuIndex: 78,
    cpuGameIndex: 100,
  },
  {
    id: "tpu-cpu-i9-14900k",
    name: "Intel Core i9-14900K",
    category: "cpu",
    brand: "Intel",
    price: 589,
    image: "intel",
    accent: "#2e7df6",
    highlights: ["24 núcleos · 32 hilos", "LGA1700 · 125W"],
    socket: "LGA1700",
    cores: 24,
    threads: 32,
    tdp: 125,
    released: "2023-10-16",
    cpuIndex: 92,
    cpuGameIndex: 90,
  },
  {
    id: "tpu-cpu-ryzen9-9950x",
    name: "AMD Ryzen 9 9950X",
    category: "cpu",
    brand: "AMD",
    price: 649,
    image: "amd",
    accent: "#ff5c35",
    highlights: ["16 núcleos · 32 hilos", "AM5 · 170W"],
    socket: "AM5",
    cores: 16,
    threads: 32,
    tdp: 170,
    released: "2024-08-15",
    cpuIndex: 98,
    cpuGameIndex: 82,
  },
];

const TEST_GPU: Part[] = [
  {
    id: "tpu-gpu-rtx4090",
    name: "NVIDIA GeForce RTX 4090",
    category: "gpu",
    brand: "NVIDIA",
    price: 1599,
    image: "nvidia",
    accent: "#76b900",
    highlights: ["24 GB GDDR6X · 357 mm", "450W · DLSS 3"],
    vram: 24,
    length: 357,
    tdp: 450,
    gpuIndex: 100,
    released: "2022-10-12",
  },
];

const TEST_SSD: Part[] = [
  {
    id: "tpu-ssd-990pro-1tb",
    name: "Samsung 990 Pro 1TB",
    category: "storage",
    brand: "Samsung",
    price: 139,
    image: "samsung",
    accent: "#5ea8ff",
    highlights: ["1 TB · NVMe Gen4", "7450 MB/s lectura"],
    storageCapacity: "1 TB",
    storageInterface: "NVMe",
    released: "2022-08-26",
  },
];

function buildTestRepo(): PartRepository {
  const byId = new Map<string, Part>();
  for (const p of [...TEST_CPU, ...TEST_GPU, ...TEST_SSD]) byId.set(p.id, p);

  return {
    getPartsByCategory(category: PartCategory): Part[] {
      if (category === "cpu") return TEST_CPU;
      if (category === "gpu") return TEST_GPU;
      if (category === "storage") return TEST_SSD;
      return catalog.CATALOG.filter((p) => p.category === category);
    },
    getPartById(id: string): Part | undefined {
      return byId.get(id) ?? catalog.CATALOG.find((p) => p.id === id);
    },
  };
}

vi.mock("../data/repository", () => ({
  getPartRepository: () => buildTestRepo(),
  setPartRepository: vi.fn(),
}));

function ensureCategoryOpen(label: string) {
  const section = screen.getByLabelText(label);
  const button = within(section).getByRole("button", {
    name: new RegExp(label, "i"),
  });
  if (button.getAttribute("aria-expanded") !== "true") {
    fireEvent.click(button);
  }
  return button;
}

function openCategory(label: string) {
  return ensureCategoryOpen(label);
}

beforeEach(() => {
  localStorage.clear();
  useBuildStore.setState({
    build: {},
    openCategory: null,
    clearedParts: [],
  });
});

test("muestra la cabecera de PC Factory", () => {
  render(<App />);
  expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  expect(screen.getByText("Factory")).toBeInTheDocument();
});

test("muestra las 8 cajas de componentes", () => {
  render(<App />);
  expect(screen.getByLabelText("Procesador")).toBeInTheDocument();
  expect(screen.getByLabelText("Placa base")).toBeInTheDocument();
  expect(screen.getByLabelText("Tarjeta gráfica")).toBeInTheDocument();
  expect(screen.getByLabelText("Memoria RAM")).toBeInTheDocument();
  expect(screen.getByLabelText("Almacenamiento")).toBeInTheDocument();
  expect(screen.getByLabelText("Fuente de poder")).toBeInTheDocument();
  expect(screen.getByLabelText("Chasis")).toBeInTheDocument();
  expect(screen.getByLabelText("Refrigeración")).toBeInTheDocument();
});

test("abre el desplegable y al seleccionar una CPU muestra su nombre y precio", () => {
  render(<App />);

  const cpuBox = screen.getByLabelText("Procesador");
  openCategory("Procesador");

  const option = screen.getByText("AMD Ryzen 7 9800X3D");
  expect(option).toBeInTheDocument();

  fireEvent.click(option);

  expect(within(cpuBox).getByText("AMD Ryzen 7 9800X3D")).toBeInTheDocument();
  expect(within(cpuBox).getByText("479 €")).toBeInTheDocument();
  expect(within(cpuBox).queryByText("Selecciona procesador")).not.toBeInTheDocument();
});

test("bloquea las opciones incompatibles con la build actual", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  openCategory("Placa base");

  // El motivo de bloqueo vive en la fila y el botón de seleccionar es el que
  // queda deshabilitado; el precio editable sigue aparte.
  const lgaOption = screen.getByText("ASUS ROG Strix Z790-E").closest("li");
  expect(lgaOption).toHaveAttribute("title", expect.stringContaining("Socket LGA1700"));
  expect(lgaOption?.querySelector("button")).toBeDisabled();

  const compatibleOption = screen.getByText("ASUS ROG STRIX B650E-F").closest("button");
  expect(compatibleOption).not.toBeDisabled();
});

test("para cambiar de plataforma hay que quitar antes la pieza en conflicto", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("Intel Core i9-14900K"));

  openCategory("Placa base");
  fireEvent.click(screen.getByText("ASUS ROG Strix Z790-E"));
  expect(
    within(screen.getByLabelText("Placa base")).getByText("ASUS ROG Strix Z790-E"),
  ).toBeInTheDocument();

  openCategory("Procesador");
  const am5 = screen.getByText("AMD Ryzen 9 9950X").closest("button");
  expect(am5).toBeDisabled();

  const mbBox = screen.getByLabelText("Placa base");
  fireEvent.click(within(mbBox).getByRole("button", { name: /Quitar/i }));
  expect(within(mbBox).queryByText("ASUS ROG Strix Z790-E")).not.toBeInTheDocument();

  const am5Again = screen.getByText("AMD Ryzen 9 9950X").closest("button");
  expect(am5Again).not.toBeNull();
  expect(am5Again).not.toBeDisabled();
  fireEvent.click(am5Again!);
  expect(
    within(screen.getByLabelText("Procesador")).getByText("AMD Ryzen 9 9950X"),
  ).toBeInTheDocument();
});

test("calcula el total de la build", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  openCategory("Memoria RAM");
  fireEvent.click(screen.getByText("Corsair Vengeance 16GB"));

  const summary = screen.getByLabelText("Resumen de la build");
  expect(within(summary).getByText("558 €")).toBeInTheDocument();
});

test("muestra las estimaciones de rendimiento con CPU y GPU seleccionadas", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  openCategory("Tarjeta gráfica");
  fireEvent.click(screen.getByText("NVIDIA GeForce RTX 4090"));

  expect(screen.getByText("Cyberpunk 2077")).toBeInTheDocument();
  expect(screen.getByText("Blender")).toBeInTheDocument();
  expect(screen.queryByText(/Selecciona al menos una/)).not.toBeInTheDocument();
});

test("el servicio de montaje puede añadirse al presupuesto con checkbox", () => {
  render(<App />);

  const total = () => screen.getByText("0 €", { selector: ".pf-total-price" });
  expect(total()).toBeInTheDocument();

  const assemblySection = screen.getByLabelText("Servicios adicionales");
  const assembly = assemblySection.querySelector("input[type='checkbox']");
  expect(assembly).not.toBeNull();
  fireEvent.click(assembly!);

  expect(screen.getByText("30 €", { selector: ".pf-total-price" })).toBeInTheDocument();
  expect(useBuildStore.getState().assemblyService).toBe(true);
});

test("descargar PDF con build incompleta avisa en toast", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  const pdfButton = screen.getByRole("button", { name: /Descargar PDF/ });
  expect(pdfButton).toHaveClass("pf-summary-pdf-off");
  // Sigue enfocable para explicar el motivo, pero se anuncia como no disponible.
  expect(pdfButton).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByText("Faltan 7 piezas para exportar.")).toBeInTheDocument();
  fireEvent.click(pdfButton);

  expect(screen.getByText(/Completa la build primero: faltan 7 piezas/)).toBeInTheDocument();
});

test("vaciar la build ofrece deshacer y restaura las piezas", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  // Un único control de vaciado: el del resumen.
  expect(screen.queryByText("Limpiar todo")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Vaciar" }));

  expect(useBuildStore.getState().build.cpu).toBeUndefined();
  expect(screen.getByText("Build vaciada")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));

  expect(useBuildStore.getState().build.cpu?.name).toBe("AMD Ryzen 7 9800X3D");
  expect(screen.queryByText("Build vaciada")).not.toBeInTheDocument();
});

test("el montaje se activa desde una sola superficie", () => {
  // El store es único para todo el fichero: otros tests ya lo dejaron activo.
  useBuildStore.setState({ assemblyService: false });
  render(<App />);

  // El resumen refleja el servicio, pero el único control está en su caja.
  const summary = screen.getByLabelText("Resumen de la build");
  expect(within(summary).queryAllByRole("checkbox")).toHaveLength(0);

  const assembly = screen.getByLabelText("Servicios adicionales");
  const checkbox = assembly.querySelector("input[type='checkbox']");
  expect(checkbox).not.toBeNull();

  fireEvent.click(checkbox!);
  expect(within(summary).getByText("30 €", { selector: ".pf-sum-price" })).toBeInTheDocument();
});

test("la tecla / enfoca el buscador del panel abierto", () => {
  render(<App />);

  openCategory("Placa base");
  const input = screen.getByRole("searchbox", { name: /Buscar/i });
  expect(input).not.toHaveFocus();

  fireEvent.keyDown(document, { key: "/" });

  expect(input).toHaveFocus();
});

test("búsqueda filtra opciones por texto", () => {
  render(<App />);
  openCategory("Placa base");

  const input = screen.getByRole("searchbox", { name: /Buscar/i });
  fireEvent.change(input, { target: { value: "ASUS" } });

  expect(screen.getByText("ASUS ROG STRIX B650E-F")).toBeInTheDocument();
  expect(screen.getByText("ASUS ROG Strix Z790-E")).toBeInTheDocument();
  expect(screen.queryByText("MSI B650 Tomahawk WiFi")).not.toBeInTheDocument();
  expect(screen.queryByText("Gigabyte B650M Aorus Elite")).not.toBeInTheDocument();
});

test("búsqueda con término sin resultados muestra 'Sin resultados'", () => {
  render(<App />);
  openCategory("Placa base");

  const input = screen.getByRole("searchbox", { name: /Buscar/i });
  fireEvent.change(input, { target: { value: "zzz" } });

  expect(screen.getByText("Sin resultados para esta búsqueda/filtros.")).toBeInTheDocument();
});

test("filtro por formato mATX en placa base", () => {
  render(<App />);
  openCategory("Placa base");

  const formatSelect = screen.getByRole("combobox", { name: /Formato/i });
  fireEvent.change(formatSelect, { target: { value: "mATX" } });

  expect(screen.getByText("Gigabyte B650M Aorus Elite")).toBeInTheDocument();
  expect(screen.getByText("ASRock B760M Steel Legend")).toBeInTheDocument();
  expect(screen.queryByText("ASUS ROG STRIX B650E-F")).not.toBeInTheDocument();
  expect(screen.queryByText("ASUS ROG Strix Z790-E")).not.toBeInTheDocument();
});

test("orden por fecha: las placas más recientes aparecen primero", () => {
  render(<App />);
  openCategory("Placa base");

  const options = screen.getAllByRole("button", { name: /ASUS|MSI|Gigabyte|ASRock/i });
  const z790Idx = options.findIndex((b) => b.textContent?.includes("Z790"));
  const b650Idx = options.findIndex((b) => b.textContent?.includes("B650E"));
  expect(z790Idx).toBeLessThan(b650Idx);
});

test("getPartsByCategory('cpu') del catálogo local devuelve []", () => {
  expect(catalog.getPartsByCategory("cpu")).toEqual([]);
  expect(catalog.getPartsByCategory("gpu")).toEqual([]);
  expect(catalog.getPartsByCategory("storage")).toEqual([]);
  const mbs = catalog.getPartsByCategory("motherboard");
  expect(mbs.length).toBeGreaterThan(0);
});

test("panel de rendimiento: con CPU+GPU de prueba muestra 'FPS' para Gaming", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  openCategory("Tarjeta gráfica");
  fireEvent.click(screen.getByText("NVIDIA GeForce RTX 4090"));

  const perf = screen.getByLabelText("Rendimiento esperado");
  expect(perf).toBeInTheDocument();

  expect(screen.getByText("Fortnite")).toBeInTheDocument();
  const fnRow = screen.getByText("Fortnite").closest(".pf-games-row");
  expect(fnRow).toHaveTextContent("FPS");

  const gameRows = document.querySelectorAll(".pf-games-row");
  const hasBottleneck = Array.from(gameRows).some((row) =>
    row.textContent?.includes("limitado por"),
  );
  expect(hasBottleneck).toBe(false);
});

test("AnimatedHills renderiza un canvas con clase pf-hills", () => {
  render(<App />);
  const canvas = document.querySelector("canvas.pf-hills");
  expect(canvas).not.toBeNull();
  expect(canvas).toHaveClass("pf-hills");
});

/** Pieza custom mínima de placa base, como las que crea `draftToPart`. */
function customMotherboard(): Part {
  return {
    id: "custom:mb-test",
    name: "Placa de tienda",
    category: "motherboard",
    brand: "TestStore",
    price: 199,
    image: "",
    accent: "#8b5cf6",
    highlights: ["TestStore"],
    isCustom: true,
  };
}

test("los filtros del catálogo no ocultan las piezas custom añadidas por enlace", () => {
  useBuildStore.setState({ customParts: {} });
  render(<App />);
  openCategory("Placa base");

  // Pieza custom traída por enlace: no rellena claves de catálogo como
  // `formFactor`, así que un filtro activo la escondería si se le
  // aplicaran los filtros del catálogo (OCR #14).
  act(() => {
    useBuildStore.getState().addCustomPart(customMotherboard());
  });
  // addCustomPart selecciona la pieza y cierra el panel: se reabre.
  openCategory("Placa base");

  const customGroup = () => document.querySelector(".pf-custom-group");
  expect(customGroup()).not.toBeNull();
  expect(customGroup()?.textContent).toContain("Placa de tienda");
  expect(screen.getByText("Añadidos por enlace")).toBeInTheDocument();

  // Filtro de categoría activo (Formato ATX): el catálogo se filtra, pero
  // el grupo «Añadidos por enlace» sobrevive.
  const formatSelect = screen.getByRole("combobox", { name: /Formato/i });
  fireEvent.change(formatSelect, { target: { value: "ATX" } });

  expect(customGroup()).not.toBeNull();
  expect(customGroup()?.textContent).toContain("Placa de tienda");
  expect(screen.getByText("ASUS ROG STRIX B650E-F")).toBeInTheDocument();
  expect(screen.queryByText("Gigabyte B650M Aorus Elite")).not.toBeInTheDocument();
});

test("la búsqueda por texto también filtra las piezas custom", () => {
  useBuildStore.setState({ customParts: {} });
  render(<App />);
  openCategory("Placa base");

  act(() => {
    useBuildStore.getState().addCustomPart(customMotherboard());
  });
  openCategory("Placa base");

  const search = screen.getByRole("searchbox", { name: /Buscar/i });
  fireEvent.change(search, { target: { value: "zzz" } });
  expect(document.querySelector(".pf-custom-group")).toBeNull();

  fireEvent.change(search, { target: { value: "tienda" } });
  const customGroup = document.querySelector(".pf-custom-group");
  expect(customGroup).not.toBeNull();
  expect(customGroup?.textContent).toContain("Placa de tienda");
});
