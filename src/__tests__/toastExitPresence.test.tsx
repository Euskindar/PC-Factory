import { render, screen, within, fireEvent, act, cleanup } from "@testing-library/react";
import { test, expect, vi } from "vitest";
import type * as ReactTypes from "react";
import App from "../App";
import { useBuildStore } from "../store/useBuildStore";
import { cancel } from "../store/debouncedStorage";

/**
 * Variante de `AnimatePresence` con salida animada real: como framer-motion,
 * conserva montado al hijo saliente durante su `exit` (300 ms) y llama a
 * `onExitComplete` cuando ya no queda ninguno. El mock global de
 * test-setup.ts lo sustituye por un Fragment, así que el desmontaje es
 * síncrono y no cubre la ventana de exit.
 */
vi.mock("framer-motion", async () => {
  const React = await import("react");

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
  }: ReactTypes.PropsWithChildren<Record<string, unknown>>) =>
    React.createElement("div", rest as ReactTypes.HTMLAttributes<HTMLDivElement>, children);

  function AnimatePresence({
    children,
    onExitComplete,
  }: {
    children?: ReactTypes.ReactNode;
    onExitComplete?: () => void;
  }) {
    const present = React.useMemo(
      () =>
        React.Children.toArray(children).filter(React.isValidElement) as ReactTypes.ReactElement[],
      [children],
    );
    const [diffed, setDiffed] = React.useState(present);
    const [rendered, setRendered] = React.useState(present);
    const onExitCompleteRef = React.useRef(onExitComplete);
    onExitCompleteRef.current = onExitComplete;
    const timersRef = React.useRef(new Map<string, ReturnType<typeof setTimeout>>());

    const presentKeys = present.map((child) => String(child.key));
    const exiting = rendered.filter((child) => !presentKeys.includes(String(child.key)));
    const exitingRef = React.useRef(exiting);
    exitingRef.current = exiting;
    const exitingSig = exiting.map((child) => String(child.key)).join("|");

    // Arranca la salida de los que acaban de quedar fuera y cancela la de
    // los que han vuelto a entrar mientras tanto.
    React.useEffect(() => {
      for (const [key, timer] of timersRef.current) {
        if (!exitingRef.current.some((child) => String(child.key) === key)) {
          clearTimeout(timer);
          timersRef.current.delete(key);
        }
      }
      for (const child of exitingRef.current) {
        const key = String(child.key);
        if (timersRef.current.has(key)) continue;
        // La duración sale del `transition.duration` del propio toast, como
        // en la animación real.
        const transition = (child.props as { transition?: { duration?: number } }).transition;
        const delay = (transition?.duration ?? 0.3) * 1000;
        const timer = setTimeout(() => {
          timersRef.current.delete(key);
          setRendered((current) => current.filter((item) => String(item.key) !== key));
          if (timersRef.current.size === 0) onExitCompleteRef.current?.();
        }, delay);
        timersRef.current.set(key, timer);
      }
    }, [exitingSig]);

    React.useEffect(
      () => () => {
        for (const timer of timersRef.current.values()) clearTimeout(timer);
        timersRef.current.clear();
      },
      [],
    );

    if (present !== diffed) {
      // Como framer-motion: al desaparecer un hijo se re-renderiza en el acto
      // conservando los salientes montados en su posición original (no llega
      // a desmontarse; el foco no se mueve hasta que termina el exit).
      const next = [...present];
      let insertionIndex = 0;
      let exitingCount = 0;
      for (const child of rendered) {
        const presentIndex = presentKeys.indexOf(String(child.key));
        if (presentIndex === -1) {
          next.splice(insertionIndex++, 0, child);
          exitingCount += 1;
        } else {
          insertionIndex = presentIndex + exitingCount + 1;
        }
      }
      setRendered(next);
      setDiffed(present);
      return null;
    }

    return React.createElement(React.Fragment, null, rendered);
  }

  return {
    AnimatePresence,
    LazyMotion: ({ children }: { children?: ReactTypes.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    domAnimation: () => {},
    m: new Proxy({}, { get: () => plain }),
    motion: new Proxy({}, { get: () => plain }),
  };
});

test("la pausa por foco se sostiene durante el exit y se libera al completarse", () => {
  vi.useFakeTimers();
  try {
    // Dos toasts coexistiendo: deshacer (8 s) y aviso informativo (4 s).
    useBuildStore.setState({
      build: {},
      openCategory: null,
      clearedParts: [],
      toast: { kind: "info", message: "Aviso de prueba" },
      lastCleared: { build: {}, assemblyService: false },
    });
    render(<App />);

    const infoText = "Aviso de prueba";
    const undoText = "Build vaciada";
    expect(screen.getByText(infoText)).toBeInTheDocument();
    expect(screen.getByText(undoText)).toBeInTheDocument();

    // Foco en el botón cerrar del toast informativo: todos los timers pausan.
    const infoToast = screen.getByText(infoText).closest(".pf-toast") as HTMLElement;
    const closeInfo = within(infoToast).getByRole("button", {
      name: "Cerrar aviso",
    }) as HTMLElement;
    act(() => {
      closeInfo.focus();
    });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText(infoText)).toBeInTheDocument();
    expect(screen.getByText(undoText)).toBeInTheDocument();

    // Cerrar el toast informativo inicia su salida animada: durante 300 ms
    // el botón sigue montado y con foco (la pausa no se libera todavía).
    fireEvent.click(closeInfo);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByText(infoText)).toBeInTheDocument();
    expect(screen.getByText(undoText)).toBeInTheDocument();

    // Al completarse la salida el nodo enfocado se desmonta sin evento de
    // foco; onExitComplete re-ejecuta los efectos, la comprobación en vivo
    // ve el foco fuera y el toast de deshacer reanuda sus 8 s.
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByText(infoText)).not.toBeInTheDocument();
    expect(screen.getByText(undoText)).toBeInTheDocument();

    // El timer de deshacer arranca de cero al liberarse la pausa: a los
    // 7999 ms sigue vivo y al siguiente milisegundo caduca.
    act(() => {
      vi.advanceTimersByTime(7999);
    });
    expect(useBuildStore.getState().lastCleared).not.toBeNull();
    expect(screen.getByText(undoText)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(useBuildStore.getState().lastCleared).toBeNull();
    // El despido tiene su propia salida animada de 300 ms.
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByText(undoText)).not.toBeInTheDocument();
  } finally {
    // Desmonta antes de resetear el estado (sin suscriptores no hay
    // re-render fuera de act) y descarta la escritura que el reset acaba de
    // encolar en debouncedStorage.
    cleanup();
    useBuildStore.setState({ toast: null, lastCleared: null, clearedParts: [] });
    cancel();
    vi.clearAllTimers();
    vi.useRealTimers();
  }
});
