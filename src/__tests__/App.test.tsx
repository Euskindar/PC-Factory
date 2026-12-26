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

const CATEGORY_BY_LABEL: Record<string, PartCategory> = {
  Procesador: "cpu",
  "Placa base": "motherboard",
  "Tarjeta gráfica": "gpu",
  "Memoria RAM": "ram",
  Almacenamiento: "storage",
  "Fuente de poder": "psu",
  Chasis: "case",
  Refrigeración: "cooler",
};

const rail = () => screen.getByRole("navigation", { name: "Categorías de la build" });

/** Abre la categoría en el selector central pulsando su tarjeta del rail. */
function openCategory(label: string) {
  const button = document.getElementById(`rail-cat-${CATEGORY_BY_LABEL[label]}`);
  if (!button) throw new Error(`No existe la categoría ${label} en el rail`);
  if (button.getAttribute("aria-current") !== "true") fireEvent.click(button);
  return button;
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

test("muestra el rail con las 8 categorías de componentes", () => {
  render(<App />);
  for (const label of Object.keys(CATEGORY_BY_LABEL)) {
    expect(within(rail()).getByText(label)).toBeInTheDocument();
  }
});

test("el rail marca la categoría activa y alterna al pulsarla de nuevo", () => {
  render(<App />);
  const cpu = openCategory("Procesador");
  expect(cpu).toHaveAttribute("aria-current", "true");
  expect(screen.getByLabelText("Procesador")).toBeInTheDocument();

  fireEvent.click(cpu);
  expect(cpu).not.toHaveAttribute("aria-current");
  expect(screen.getByText("Elige un componente")).toBeInTheDocument();
});

test("el rail muestra el precio de la pieza y permite quitarla", () => {
  render(<App />);
  openCategory("Procesador");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  const railNav = rail();
  expect(within(railNav).getByText("AMD Ryzen 7 9800X3D")).toBeInTheDocument();
  expect(
    within(railNav).getByText("479 €", { selector: ".pf-rail-price" }),
  ).toBeInTheDocument();

  // El resumen ya no repite la lista de componentes con precios.
  const summary = screen.getByLabelText("Resumen de la build");
  expect(within(summary).queryByText("AMD Ryzen 7 9800X3D")).not.toBeInTheDocument();

  fireEvent.click(
    within(railNav).getByRole("button", { name: "Quitar AMD Ryzen 7 9800X3D de la build" }),
  );
  expect(useBuildStore.getState().build.cpu).toBeUndefined();
  expect(within(railNav).queryByText("AMD Ryzen 7 9800X3D")).not.toBeInTheDocument();
});

test("la cabecera muestra la barra de compatibilidad y el estado de la fuente", () => {
  render(<App />);
  const header = document.querySelector(".pf-header") as HTMLElement;
  const compat = within(header).getByLabelText("Compatibilidad de la build");
  expect(within(compat).getByText("Socket CPU")).toBeInTheDocument();
  expect(within(compat).getByText("Elige CPU y placa base")).toBeInTheDocument();

  const milestones = compat.querySelectorAll(".pf-compat-milestone");
  expect(milestones).toHaveLength(6);
  for (const milestone of Array.from(milestones)) {
    expect(milestone).toHaveClass("pf-compat-milestone", "pending");
  }

  const bar = within(compat).getByRole("progressbar", { name: "Progreso de compatibilidad" });
  expect(bar).toHaveAttribute("aria-valuemin", "0");
  expect(bar).toHaveAttribute("aria-valuemax", "6");
  expect(bar).toHaveAttribute("aria-valuenow", "0");

  expect(
    within(header).getByRole("progressbar", { name: "Carga estimada de la fuente" }),
  ).toBeInTheDocument();
  // El resumen ya no repite checklist ni barra de compatibilidad.
  const summary = screen.getByLabelText("Resumen de la build");
  expect(within(summary).queryByLabelText("Compatibilidad de la build")).not.toBeInTheDocument();
});

test("abre el desplegable y al seleccionar una CPU muestra su nombre y precio", () => {
  render(<App />);

  openCategory("Procesador");
  const picker = screen.getByLabelText("Procesador");
  fireEvent.click(
    within(picker).getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }),
  );

  expect(document.getElementById("rail-cat-cpu")).toHaveTextContent("AMD Ryzen 7 9800X3D");
  expect(within(screen.getByLabelText("Procesador")).getByText("479 €", { selector: ".pf-picker-price" })).toBeInTheDocument();
  expect(within(screen.getByLabelText("Procesador")).queryByText(/Selecciona procesador/i)).not.toBeInTheDocument();
});

test("bloquea las opciones incompatibles con la build actual", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  openCategory("Placa base");
  const picker = screen.getByLabelText("Placa base");

  // El motivo de bloqueo vive en la fila y el botón de seleccionar es el que
  // queda deshabilitado; el precio editable sigue aparte.
  const lgaOption = within(picker).getByText("ASUS ROG Strix Z790-E").closest("li");
  expect(lgaOption).toHaveAttribute("title", expect.stringContaining("Socket LGA1700"));
  expect(lgaOption?.querySelector("button")).toBeDisabled();

  const compatibleOption = within(picker)
    .getByText("ASUS ROG STRIX B650E-F")
    .closest("button");
  expect(compatibleOption).not.toBeDisabled();
});

test("para cambiar de plataforma hay que quitar antes la pieza en conflicto", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar Intel Core i9-14900K" }));

  openCategory("Placa base");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar ASUS ROG Strix Z790-E" }));
  expect(
    within(screen.getByLabelText("Placa base")).getByText("ASUS ROG Strix Z790-E", {
      selector: ".pf-picker-title",
    }),
  ).toBeInTheDocument();

  openCategory("Procesador");
  const am5 = within(screen.getByLabelText("Procesador"))
    .getByText("AMD Ryzen 9 9950X")
    .closest("button");
  expect(am5).toBeDisabled();

  const railNav = rail();
  fireEvent.click(
    within(railNav).getByRole("button", { name: "Quitar ASUS ROG Strix Z790-E de la build" }),
  );
  expect(within(railNav).queryByText("ASUS ROG Strix Z790-E")).not.toBeInTheDocument();

  const am5Again = within(screen.getByLabelText("Procesador"))
    .getByText("AMD Ryzen 9 9950X")
    .closest("button");
  expect(am5Again).not.toBeNull();
  expect(am5Again).not.toBeDisabled();
  fireEvent.click(am5Again!);
  expect(document.getElementById("rail-cat-cpu")).toHaveTextContent("AMD Ryzen 9 9950X");
});

test("calcula el total de la build", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  openCategory("Memoria RAM");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar Corsair Vengeance 16GB" }));

  const summary = screen.getByLabelText("Resumen de la build");
  expect(within(summary).getByText("558 €")).toBeInTheDocument();
});

test("muestra las estimaciones de rendimiento con CPU y GPU seleccionadas", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  openCategory("Tarjeta gráfica");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar NVIDIA GeForce RTX 4090" }));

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
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  const pdfButton = screen.getByRole("button", { name: /Descargar PDF/ });
  expect(pdfButton).toHaveClass("pf-summary-pdf-off");
  // Sigue enfocable para explicar el motivo, pero se anuncia como no disponible.
  expect(pdfButton).toHaveAttribute("aria-disabled", "true");
  expect(screen.getByText("Faltan 7 piezas para exportar.")).toBeInTheDocument();
  fireEvent.click(pdfButton);

  expect(screen.getByText(/Completa la build primero: faltan 7 piezas/)).toBeInTheDocument();
  // Los avisos viven en una pila fija centrada por flexbox.
  expect(screen.getByText(/Completa la build primero: faltan 7 piezas/).closest(".pf-toast-stack")).not.toBeNull();
});

test("el puntero dentro de la pila pausa el autocierre y al salir se reanuda", () => {
  vi.useFakeTimers();
  try {
    useBuildStore.setState({ toast: null, lastCleared: null, clearedParts: [] });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Descargar PDF/ }));
    const toastText = /Completa la build primero/;
    expect(screen.getByText(toastText)).toBeInTheDocument();

    const stack = document.querySelector(".pf-toast-stack")!;
    // React sintetiza `onMouseEnter`/`onMouseLeave` desde mouseover/mouseout
    // (son eventos directos, no delegados), así que se disparan esos.
    fireEvent.mouseOver(stack);
    // Pausado: el timer queda limpiado y no se repone.
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText(toastText)).toBeInTheDocument();

    // Al salir el puntero el intervalo arranca de nuevo completo (trade-off
    // documentado en App.tsx): 4 s nuevas hasta el autocierre.
    fireEvent.mouseOut(stack, { relatedTarget: document.body });
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByText(toastText)).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test("la pausa por foco se libera si el toast con foco se cierra con el teclado", () => {
  vi.useFakeTimers();
  try {
    useBuildStore.setState({ toast: null, lastCleared: null, clearedParts: [] });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Descargar PDF/ }));
    const toastText = /Completa la build primero/;
    const stack = document.querySelector(".pf-toast-stack") as HTMLElement;
    const cerrar = within(stack).getByRole("button", { name: "Cerrar aviso" }) as HTMLElement;

    // Foco dentro de la pila (teclado): el autocierre se suspende.
    act(() => {
      cerrar.focus();
    });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText(toastText)).toBeInTheDocument();

    // Cerrar desmonta el botón enfocado y el navegador no dispara blur
    // sobre un elemento eliminado: la pausa se libera porque el efecto se
    // re-ejecuta al cambiar la pila y re-comprueba el foco en vivo. Sin
    // eso quedaría colgada y bloquearía el autocierre de los toasts
    // futuros (regresión M1).
    fireEvent.click(cerrar);
    expect(screen.queryByText(toastText)).not.toBeInTheDocument();

    // Un toast nuevo vuelve a autocerrarse con normalidad.
    fireEvent.click(screen.getByRole("button", { name: /Descargar PDF/ }));
    expect(screen.getByText(toastText)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByText(toastText)).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test("el foco que se mueve dentro de la pila no reanuda el autocierre", () => {
  vi.useFakeTimers();
  try {
    useBuildStore.setState({ toast: null, lastCleared: null, clearedParts: [] });
    render(<App />);
    openCategory("Procesador");
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));
    fireEvent.click(within(rail()).getByRole("button", { name: "Vaciar" }));

    const stack = document.querySelector(".pf-toast-stack") as HTMLElement;
    const deshacer = within(stack).getByRole("button", { name: "Deshacer" }) as HTMLElement;
    const cerrar = within(stack).getByRole("button", { name: "Cerrar aviso" }) as HTMLElement;

    // Foco en un botón del toast: pausa.
    act(() => {
      deshacer.focus();
    });
    // El foco pasa a otro botón del mismo toast: sigue dentro de la pila,
    // la pausa se mantiene (8 s transcurridos y el toast sigue vivo).
    act(() => {
      cerrar.focus();
    });
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.getByText("Build vaciada")).toBeInTheDocument();

    // El foco sale de la pila: se reanuda y el ciclo de 8 s arranca de
    // nuevo completo.
    act(() => {
      cerrar.blur();
    });
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.queryByText("Build vaciada")).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test("vaciar la build ofrece deshacer y restaura las piezas", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  // Un único control de vaciado: el del rail izquierdo.
  expect(screen.queryByText("Limpiar todo")).not.toBeInTheDocument();
  expect(within(rail()).getByRole("button", { name: "Vaciar" })).toBeInTheDocument();
  expect(
    within(screen.getByLabelText("Resumen de la build")).queryByRole("button", { name: "Vaciar" }),
  ).not.toBeInTheDocument();
  fireEvent.click(within(rail()).getByRole("button", { name: "Vaciar" }));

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
  expect(screen.getByText("30 €", { selector: ".pf-total-price" })).toBeInTheDocument();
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
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar AMD Ryzen 7 9800X3D" }));

  openCategory("Tarjeta gráfica");
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar NVIDIA GeForce RTX 4090" }));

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
