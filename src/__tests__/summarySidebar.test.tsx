import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, test, expect, vi } from "vitest";
import { SummarySidebar } from "../components/SummarySidebar";
import type { BuildSelection } from "../types";

/**
 * Pruebas del SummarySidebar:
 * - Doble clic en el botón de descarga → una sola exportación (guarda de
 *   concurrencia).
 * - `aria-busy` refleja el estado de exportación.
 */

const { exportBuildPdfSpy } = vi.hoisted(() => ({ exportBuildPdfSpy: vi.fn() }));

// Mock del módulo pdf: espía exportBuildPdf sin descargar nada.
vi.mock("../data/pdf", () => ({ exportBuildPdf: exportBuildPdfSpy }));

/** Resolvedor de la promesa pendiente que simula la exportación en curso. */
let resolveExport: (() => void) | null = null;

beforeEach(() => {
  resolveExport = null;
  exportBuildPdfSpy.mockReset();
  exportBuildPdfSpy.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        resolveExport = resolve;
      }),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function buildMock(): BuildSelection {
  return {
    cpu: {
      id: "cpu-1",
      name: "CPU de prueba",
      category: "cpu",
      brand: "Test",
      price: 200,
      image: "cpu",
      accent: "#333",
      highlights: ["AM5"],
      socket: "AM5",
    },
    motherboard: {
      id: "mb-1",
      name: "MB de prueba",
      category: "motherboard",
      brand: "Test",
      price: 150,
      image: "mb",
      accent: "#444",
      highlights: ["ATX"],
    },
    ram: {
      id: "ram-1",
      name: "RAM de prueba",
      category: "ram",
      brand: "Test",
      price: 80,
      image: "ram",
      accent: "#555",
      highlights: ["DDR5"],
    },
    storage: {
      id: "ssd-1",
      name: "SSD de prueba",
      category: "storage",
      brand: "Test",
      price: 60,
      image: "ssd",
      accent: "#666",
      highlights: ["NVMe"],
    },
    gpu: {
      id: "gpu-1",
      name: "GPU de prueba",
      category: "gpu",
      brand: "Test",
      price: 300,
      image: "gpu",
      accent: "#777",
      highlights: ["PCIe"],
    },
    psu: {
      id: "psu-1",
      name: "Fuente de prueba",
      category: "psu",
      brand: "Test",
      price: 100,
      image: "psu",
      accent: "#888",
      highlights: ["750W"],
    },
    case: {
      id: "case-1",
      name: "Caja de prueba",
      category: "case",
      brand: "Test",
      price: 70,
      image: "case",
      accent: "#999",
      highlights: ["ATX"],
    },
    cooler: {
      id: "cooler-1",
      name: "Cooler de prueba",
      category: "cooler",
      brand: "Test",
      price: 45,
      image: "cooler",
      accent: "#aaa",
      highlights: ["ATX"],
      coolerType: "air",
    },
  };
}

test("doble clic → UNA sola exportación (guarda de concurrencia)", async () => {
  render(<SummarySidebar build={buildMock()} />);

  const pdfBtn = screen.getByRole("button", { name: /Descargar PDF/ });

  fireEvent.click(pdfBtn);
  // Espera a que la exportación arranque y React pinte `aria-busy`.
  await vi.waitFor(() => expect(exportBuildPdfSpy).toHaveBeenCalledTimes(1));
  expect(pdfBtn).toHaveAttribute("aria-busy", "true");

  // Segundo clic rápido mientras la exportación sigue en curso: la guarda
  // hace que no se lance otra descarga.
  fireEvent.click(pdfBtn);
  await act(async () => {});
  expect(exportBuildPdfSpy).toHaveBeenCalledTimes(1);

  // Al resolverse la exportación, `aria-busy` vuelve a false.
  await act(async () => {
    resolveExport?.();
  });
  await vi.waitFor(() => expect(pdfBtn).toHaveAttribute("aria-busy", "false"));
});

test("aria-busy refleja el estado de exportación", async () => {
  render(<SummarySidebar build={buildMock()} />);

  const pdfBtn = screen.getByRole("button", { name: /Descargar PDF/ });

  // Sin exportación activa: aria-busy="false".
  expect(pdfBtn).toHaveAttribute("aria-busy", "false");

  fireEvent.click(pdfBtn);
  await vi.waitFor(() => expect(pdfBtn).toHaveAttribute("aria-busy", "true"));
  // La promesa pendiente ya existe en cuanto el mock ha sido invocado.
  await vi.waitFor(() => expect(exportBuildPdfSpy).toHaveBeenCalledTimes(1));

  await act(async () => {
    resolveExport?.();
  });
  await vi.waitFor(() => expect(pdfBtn).toHaveAttribute("aria-busy", "false"));
});
