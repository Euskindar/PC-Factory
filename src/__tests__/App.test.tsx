import { render, screen, within, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { test, expect, beforeEach } from "vitest";
import App from "../App";
import { useBuildStore } from "../store/useBuildStore";

/**
 * Abre la caja de una categoría si está cerrada.
 * El clic va al botón de cabecera, no a la section.
 */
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

  // La caja cerrada muestra la imagen, el nombre y el precio seleccionados.
  expect(within(cpuBox).getByText("AMD Ryzen 7 9800X3D")).toBeInTheDocument();
  expect(within(cpuBox).getByText("$479")).toBeInTheDocument();
  expect(within(cpuBox).queryByText("Selecciona procesador")).not.toBeInTheDocument();
});

test("bloquea las opciones incompatibles con la build actual", () => {
  render(<App />);

  // CPU AM5 seleccionada.
  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  // Abre la placa base: las placas LGA1700 deben estar bloqueadas.
  openCategory("Placa base");

  const lgaOption = screen.getByText("ASUS ROG Strix Z790-E").closest("button");
  expect(lgaOption).toBeDisabled();
  expect(lgaOption).toHaveAttribute(
    "title",
    expect.stringContaining("Socket LGA1700"),
  );

  const compatibleOption = screen
    .getByText("ASUS ROG STRIX B650E-F")
    .closest("button");
  expect(compatibleOption).not.toBeDisabled();
});

test("para cambiar de plataforma hay que quitar antes la pieza en conflicto", () => {
  render(<App />);

  // Build coherente LGA1700: CPU + placa.
  openCategory("Procesador");
  fireEvent.click(screen.getByText("Intel Core i9-14900K"));

  openCategory("Placa base");
  fireEvent.click(screen.getByText("ASUS ROG Strix Z790-E"));
  expect(
    within(screen.getByLabelText("Placa base")).getByText("ASUS ROG Strix Z790-E"),
  ).toBeInTheDocument();

  // Con la placa LGA1700 montada, una CPU AM5 queda bloqueada.
  openCategory("Procesador");
  const am5 = screen.getByText("AMD Ryzen 9 9950X").closest("button");
  expect(am5).toBeDisabled();

  // Se quita la placa con su botón "Quitar".
  const mbBox = screen.getByLabelText("Placa base");
  fireEvent.click(within(mbBox).getByRole("button", { name: /Quitar/i }));
  expect(
    within(mbBox).queryByText("ASUS ROG Strix Z790-E"),
  ).not.toBeInTheDocument();

  // Ahora la CPU AM5 se puede seleccionar (la caja sigue abierta).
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
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D")); // $479

  openCategory("Memoria RAM");
  fireEvent.click(screen.getByText("Corsair Vengeance 16GB")); // $79

  const summary = screen.getByLabelText("Resumen de la build");
  expect(within(summary).getByText("$558")).toBeInTheDocument();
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

  // Sin montaje el total no incluye los 30 $.
  const total = () =>
    screen.getByText("$0", { selector: ".pf-total-price" });
  expect(total()).toBeInTheDocument();

  const assemblySection = screen.getByLabelText("Servicios adicionales");
  const assembly = assemblySection.querySelector(
    "input[type='checkbox']",
  );
  expect(assembly).not.toBeNull();
  fireEvent.click(assembly!);

  expect(screen.getByText("$30", { selector: ".pf-total-price" }))
    .toBeInTheDocument();
  expect(useBuildStore.getState().assemblyService).toBe(true);
});

test("descargar PDF con build incompleta avisa en toast", () => {
  render(<App />);

  openCategory("Procesador");
  fireEvent.click(screen.getByText("AMD Ryzen 7 9800X3D"));

  const pdfButton = screen.getByText("⤓ Descargar PDF");
  expect(pdfButton).toHaveClass("pf-summary-pdf-off");
  fireEvent.click(pdfButton);

  expect(
    screen.getByText(/Completa la build primero: faltan 7 piezas/),
  ).toBeInTheDocument();
});
