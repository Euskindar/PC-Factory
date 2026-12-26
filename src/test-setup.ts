import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

/**
 * Mock de framer-motion para tests: `motion.*`, `m.*`, `LazyMotion`,
 * `AnimatePresence` y `domAnimation` son componentes simples (sin animaciones).
 * Al estar en setupFiles, se aplica antes de importar componentes, cubriendo
 * imports transitivos (CategoryPicker.tsx -> App.tsx -> test).
 */
vi.mock("framer-motion", async () => {
  const React = await import("react");
  // Las props propias de framer-motion no deben llegar al DOM: React avisaría
  // de props desconocidas o serializaría objetos/funciones como atributos.
  const plain = ({
    children,
    initial: _initial,
    animate: _animate,
    exit: _exit,
    transition: _transition,
    variants: _variants,
    whileHover: _whileHover,
    whileTap: _whileTap,
    layoutId: _layoutId,
    ...rest
  }: React.PropsWithChildren<Record<string, unknown>>) =>
    React.createElement("div", rest as React.HTMLAttributes<HTMLDivElement>, children);
  return {
    motion: new Proxy({}, { get: () => plain }),
    m: new Proxy({}, { get: () => plain }),
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    LazyMotion: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    domAnimation: () => {},
  };
});
