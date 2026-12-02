import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

/**
 * Mock de framer-motion para tests: hace que `motion.*`, `m.*`, `LazyMotion`,
 * `AnimatePresence` y `domAnimation` sean componentes simples (sin animaciones).
 * Así, al cerrar un desplegable el panel se desmonta de inmediato y los
 * tests no dependen de que las animaciones de salida completen.
 *
 * Al estar en test-setup.ts (setupFiles), este mock se aplica ANTES de que
 * cualquier módulo de test o componente se importe, cubriendo también
 * imports transitivos (PartBox.tsx → App.tsx → test).
 */
vi.mock("framer-motion", async () => {
  const React = await import("react");
  const plain = (props: any) => {
    const { children, ...rest } = props ?? {};
    return React.createElement("div", rest, children);
  };
  return {
    motion: new Proxy({}, { get: () => plain }),
    m: new Proxy({}, { get: () => plain }),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    LazyMotion: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    domAnimation: {},
  };
});
