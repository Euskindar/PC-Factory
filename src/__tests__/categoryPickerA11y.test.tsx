import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CategoryPicker } from "../components/CategoryPicker";
import { useBuildStore } from "../store/useBuildStore";
import type { Part, PartCategory } from "../types";
import { localCatalogRepository, setPartRepository } from "../data/repository";

const PART_A: Part = {
  id: "cpu-a",
  category: "cpu",
  name: "CPU Alpha 100",
  brand: "Alpha",
  price: 200,
  currency: "EUR",
  highlights: ["8 núcleos", "4.5 GHz"],
  socket: "AM5",
  released: "2025-06-01",
  image: "",
  accent: "#4a505a",
};

const PART_B: Part = {
  id: "cpu-b",
  category: "cpu",
  name: "CPU Beta 200",
  brand: "Beta",
  price: 300,
  currency: "EUR",
  highlights: ["12 núcleos", "5.0 GHz"],
  socket: "AM5",
  released: "2025-03-01",
  image: "",
  accent: "#4a505a",
};

// Simula una pieza incompatible: socket AM4 (no coincide con la build AM5).
const PART_C: Part = {
  id: "cpu-c",
  category: "cpu",
  name: "CPU Gamma 300",
  brand: "Gamma",
  price: 150,
  currency: "EUR",
  highlights: ["4 núcleos", "3.8 GHz"],
  socket: "AM4",
  released: "2024-12-01",
  image: "",
  accent: "#4a505a",
};

beforeEach(() => {
  // Sustituye el repositorio real por uno que devuelva las piezas de prueba.
  const mockRepo = {
    getPartsByCategory: (category: PartCategory) =>
      category === "cpu" ? [PART_A, PART_B, PART_C] : [],
    getPartById: (id: string) => [PART_A, PART_B, PART_C].find((p) => p.id === id),
  };
  setPartRepository(mockRepo);

  useBuildStore.setState({
    build: {
      cpu: PART_A,
      motherboard: {
        ...PART_B,
        id: "mb-x",
        category: "motherboard",
        price: 180,
        currency: "EUR",
        highlights: ["DDR5", "ATX"],
        chipset: "B650",
        formFactor: "ATX",
        ramType: "DDR5",
        released: "2025-01-01",
      } as Part,
    },
    customParts: {},
    priceOverrides: {},
    urlCache: {},
    assemblyService: false,
    openCategory: "cpu",
    clearedParts: [],
    toast: null,
  });
});

afterEach(() => {
  setPartRepository(localCatalogRepository);
});

describe("CategoryPicker — accesibilidad", () => {
  it("la opción seleccionada tiene aria-pressed='true'", () => {
    render(<CategoryPicker />);

    const btn = screen.getByRole("button", { name: "Seleccionar CPU Alpha 100" });
    expect(btn).toHaveAttribute("aria-pressed", "true");
  });

  it("la opción no seleccionada tiene aria-pressed='false'", () => {
    render(<CategoryPicker />);

    const btn = screen.getByRole("button", { name: "Seleccionar CPU Beta 200" });
    expect(btn).toHaveAttribute("aria-pressed", "false");
  });

  it("la opción incompatible incluye el motivo en aria-label", () => {
    render(<CategoryPicker />);

    // PART_C tiene socket AM4, incompatible con la build AM5.
    const btn = screen.getByRole("button", { name: /Seleccionar CPU Gamma 300, incompatible/ });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAccessibleName(/Seleccionar CPU Gamma 300, incompatible/);
  });

  it("el separador de incompatibles se expone como texto (sin role='separator' que lo oculte)", () => {
    render(<CategoryPicker />);

    const divider = screen.getByText("Incompatibles con tu build");
    expect(divider).not.toHaveAttribute("aria-hidden");
    expect(divider).not.toHaveAttribute("role");
  });

  it("al seleccionar otra opción se actualiza aria-pressed", () => {
    render(<CategoryPicker />);

    // Alpha está seleccionada.
    expect(screen.getByRole("button", { name: "Seleccionar CPU Alpha 100" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Selecciona Beta.
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar CPU Beta 200" }));

    expect(screen.getByRole("button", { name: "Seleccionar CPU Beta 200" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Seleccionar CPU Alpha 100" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
