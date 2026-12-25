import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { afterEach, beforeEach, test, expect, vi } from "vitest";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useBuildStore } from "../store/useBuildStore";

/** `localStorage` real de jsdom, para restaurarlo tras cada test que lo sustituye. */
const realLocalStorage = globalThis.localStorage;

/**
 * Pruebas del ErrorBoundary global:
 * - Un hijo que lanza un `Error` no propaga fuera: se pinta el fallback y
 *   el resto del árbol queda sustituido.
 * - Un valor lanzado falsy (`throw ""`) también activa el fallback: la
 *   decisión se toma con el flag `hasError`, no con la veracidad del
 *   valor (un `if (error)` no lo habría capturado).
 * - El botón «Borrar build y piezas guardadas y recargar»: si clearUserData
 *   lanza pero `localStorage.removeItem` funciona → reload; si ambos fallan
 *   → sin reload (evita bucle infinito).
 */

beforeEach(() => {
  // React y el propio boundary reportan por `console.error`; se silencia
  // para que no ensucie la salida del test.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  // Restauramos `global.localStorage` (Object.defineProperty no se limpia solo).
  Object.defineProperty(global, "localStorage", {
    value: realLocalStorage,
    writable: true,
    configurable: true,
  });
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

/**
 * Pruebas del botón «Borrar build y piezas guardadas y recargar»:
 * - clearUserData lanza + removeItem funciona → reload.
 * - ambos fallan → sin reload (evita bucle infinito).
 */

test("clearUserData lanza pero localStorage.removeItem funciona → recarga", () => {
  // `window.location.reload` es no configurable en jsdom; lo sustituimos
  // con `vi.stubGlobal` para poder espionarlo.
  const reloadSpy = vi.fn();
  vi.stubGlobal("location", { reload: reloadSpy });

  // `window.confirm` es no configurable en jsdom: se sustituye con `vi.stubGlobal`.
  vi.stubGlobal("confirm", () => true);

  const clearUserDataSpy = vi.fn(() => {
    throw new Error("storage full");
  });
  vi.spyOn(useBuildStore, "getState").mockReturnValue({
    clearUserData: clearUserDataSpy,
  } as never);

  // `localStorage` es un objeto nativo en jsdom: `vi.spyOn` no lo intercepta.
  // Lo sustituimos con un objeto falso para poder espionar `removeItem`.
  const removeItemSpy = vi.fn(() => {});
  Object.defineProperty(global, "localStorage", {
    value: { removeItem: removeItemSpy },
    writable: true,
    configurable: true,
  });

  render(
    <ErrorBoundary>
      <ThrowingChild throwValue={new Error("boom")} />
    </ErrorBoundary>,
  );

  const button = screen.getByRole("button", { name: /Borrar build y piezas guardadas y recargar/ });
  fireEvent.click(button);

  // El usuario confirma con window.confirm (mock implícito = true).
  expect(clearUserDataSpy).toHaveBeenCalled();
  expect(removeItemSpy).toHaveBeenCalledWith("pc-factory-build");
  expect(reloadSpy).toHaveBeenCalled();
});

test("clearUserData y localStorage.removeItem ambos fallan → sin recarga", () => {
  const reloadSpy = vi.fn();
  vi.stubGlobal("location", { reload: reloadSpy });

  // `window.confirm` es no configurable en jsdom: se sustituye con `vi.stubGlobal`.
  vi.stubGlobal("confirm", () => true);

  const clearUserDataSpy = vi.fn(() => {
    throw new Error("storage full");
  });
  vi.spyOn(useBuildStore, "getState").mockReturnValue({
    clearUserData: clearUserDataSpy,
  } as never);

  // `localStorage` es un objeto nativo en jsdom: lo sustituimos con un objeto
  // falso que lanza al llamar a `removeItem`.
  const removeItemThrow = vi.fn(() => {
    throw new Error("storage disabled");
  });
  Object.defineProperty(global, "localStorage", {
    value: { removeItem: removeItemThrow },
    writable: true,
    configurable: true,
  });

  render(
    <ErrorBoundary>
      <ThrowingChild throwValue={new Error("boom")} />
    </ErrorBoundary>,
  );

  const button = screen.getByRole("button", { name: /Borrar build y piezas guardadas y recargar/ });
  fireEvent.click(button);

  expect(clearUserDataSpy).toHaveBeenCalled();
  expect(window.localStorage.removeItem).toHaveBeenCalledWith("pc-factory-build");
  // No hay recarga: bucle evitado.
  expect(reloadSpy).not.toHaveBeenCalled();
});
