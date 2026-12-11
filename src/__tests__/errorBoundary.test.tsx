import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { afterEach, beforeEach, test, expect, vi } from "vitest";
import { ErrorBoundary } from "../components/ErrorBoundary";

/**
 * Pruebas del ErrorBoundary global:
 * - Un hijo que lanza un `Error` no propaga fuera: se pinta el fallback y
 *   el resto del árbol queda sustituido.
 * - Un valor lanzado falsy (`throw ""`) también activa el fallback: la
 *   decisión se toma con el flag `hasError`, no con la veracidad del
 *   valor (un `if (error)` no lo habría capturado).
 *
 * No se prueban los botones ni el reload: `handleClearAndReload` depende
 * de `window.confirm` y `window.location.reload`, y `clearUserData`
 * persiste en localStorage.
 */

beforeEach(() => {
  // React y el propio boundary reportan por `console.error`; se silencia
  // para que no ensucie la salida del test.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Hijo que lanza durante el render; el valor lanzado se pasa como prop. */
function ThrowingChild({ throwValue }: { throwValue: unknown }): never {
  throw throwValue;
}

/** Hermano del que lanza: aparecería en el DOM si el error no se captura. */
function NormalChild() {
  return <p>contenido normal</p>;
}

test("un hijo que lanza un Error muestra el fallback sin propagar", () => {
  // Si el error propagara, `render` relanzaría y el test fallaría aquí.
  render(
    <ErrorBoundary>
      <ThrowingChild throwValue={new Error("boom")} />
      <NormalChild />
    </ErrorBoundary>,
  );

  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Algo ha fallado" })).toBeInTheDocument();
  // El fallback sustituye al árbol: el hijo sano ya no está en el DOM.
  expect(screen.queryByText("contenido normal")).not.toBeInTheDocument();
});

test("un hijo que lanza un valor falsy también muestra el fallback", () => {
  // `throw ""`: el valor es falsy, así que `if (error)` no activaría el
  // fallback; el flag `hasError` sí.
  render(
    <ErrorBoundary>
      <ThrowingChild throwValue="" />
    </ErrorBoundary>,
  );

  expect(screen.getByRole("alert")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Algo ha fallado" })).toBeInTheDocument();
});
