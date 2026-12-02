import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

/**
 * Mock de framer-motion para tests: hace que `motion.*` y `AnimatePresence`
 * sean componentes simples (sin animaciones ni retención de elementos).
 * Así, al cerrar un desplegable el panel se desmonta de inmediato y los
 * tests no dependen de que las animaciones de salida completen.
 */
vi.mock("framer-motion", async (importOriginal) => {
  const React = await import("react");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const plain = (props: any) => {
    const { children, ...rest } = props ?? {};
    return React.createElement("div", rest, children);
  };
  const actual = await importOriginal();
  return {
    ...(actual as Record<string, unknown>),
    motion: new Proxy(
      {},
      { get: () => plain },
    ),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    LazyMotion: ({ children, features: _features }: { children?: React.ReactNode; features?: any }) =>
      React.createElement(React.Fragment, null, children),
    domAnimation: {},
    m: plain,
  };
});


/**
 * Mock de framer-motion para tests: hace que `motion.*` y `AnimatePresence`
 * sean componentes simples (sin animaciones ni retención de elementos).
 * Así, al cerrar un desplegable el panel se desmonta de inmediato y los
 * tests no dependen de que las animaciones de salida completen.
 */
vi.mock("framer-motion", async () => {
  const React = await import("react");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const plain = (props: any) => {
    const { children, ...rest } = props ?? {};
    return React.createElement("div", rest, children);
  };
  return {
    motion: new Proxy(
      {},
      { get: () => plain },
    ),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    LazyMotion: ({ children, features: _features }: { children?: React.ReactNode; features?: any }) =>
      React.createElement(React.Fragment, null, children),
    domAnimation: {},
    m: plain,
  };
});


/**
 * Mock de framer-motion para tests: hace que `motion.*` y `AnimatePresence`
 * sean componentes simples (sin animaciones ni retención de elementos).
 * Así, al cerrar un desplegable el panel se desmonta de inmediato y los
 * tests no dependen de que las animaciones de salida completen.
 */
vi.mock("framer-motion", async () => {
  const React = await import("react");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const plain = (props: any) => {
    const { children, ...rest } = props ?? {};
    return React.createElement("div", rest, children);
  };
  return {
    motion: new Proxy(
      {},
      { get: () => plain },
    ),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
  };
});