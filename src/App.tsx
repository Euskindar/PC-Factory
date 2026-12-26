import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import { useRegisterSW } from "virtual:pwa-register/react";
import { CATEGORY_ORDER } from "./types";
import { formatMoney, totalsByCurrency } from "./data/money";
import { useBuildStore } from "./store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { CategoryRail } from "./components/CategoryRail";
import { CategoryPicker } from "./components/CategoryPicker";
import { HeaderStatus } from "./components/HeaderStatus";
import { AnimatedHills } from "./components/AnimatedHills";
import { PerformancePanel } from "./components/PerformancePanel";
import { SummarySidebar } from "./components/SummarySidebar";
import heroLogo from "./assets/hero.png";

export default function App() {
  const {
    build,
    assemblyService,
    clearedParts,
    lastCleared,
    toast,
    dismissCleared,
    undoClearBuild,
    dismissUndo,
    setToast,
  } = useBuildStore(
    useShallow((s) => ({
      build: s.build,
      assemblyService: s.assemblyService,
      clearedParts: s.clearedParts,
      lastCleared: s.lastCleared,
      toast: s.toast,
      dismissCleared: s.dismissCleared,
      undoClearBuild: s.undoClearBuild,
      dismissUndo: s.dismissUndo,
      setToast: s.setToast,
    })),
  );

  // Pausa compartida: puntero o foco dentro de la pila de toasts suspenden
  // el autocierre; al salir se reanuda. Trade-off: al reanudar el intervalo
  // se reinicia completo (no se arrastra el tiempo restante) para no rastrear
  // deltas; la lectura ya tuvo su oportunidad. `onFocus`/`onBlur` de React
  // burbujean (focusin/focusout), así que bastan con el contenedor.
  const [paused, setPaused] = useState(false);

  // Auto-descarta el aviso de incompatibilidades pasados unos segundos.
  // El cleanup corre siempre: con `paused` en true el timer se limpia y no
  // se repone; con `paused` en false el intervalo arranca de nuevo.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (clearedParts.length > 0 && !paused) {
      timer.current = setTimeout(() => dismissCleared(), 6000);
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [clearedParts, dismissCleared, paused]);

  // La opción de deshacer un «Vaciar» caduca sola: no es un dato que el
  // técnico quiera arrastrar de una consulta a la siguiente.
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (lastCleared && !paused) {
      undoTimer.current = setTimeout(() => dismissUndo(), 8000);
    }
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = null;
    };
  }, [lastCleared, dismissUndo, paused]);

  // El toast informativo (p. ej. build incompleta al exportar) se
  // autocierra; el de compatibilidad tiene su propio temporizador.
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (toast && !paused) {
      toastTimer.current = setTimeout(() => setToast(null), 4000);
    }
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = null;
    };
  }, [toast, setToast, paused]);

  // Actualización del service worker: el plugin va en "prompt" y sin UI
  // propia, así que el aviso vive en la pila de toasts y la recarga la
  // decide el usuario; nunca se aplica una actualización sin confirmación.
  const {
    needRefresh: [swUpdate, setSwUpdate],
    updateServiceWorker,
  } = useRegisterSW();

  const filled = CATEGORY_ORDER.filter((c) => build[c]).length;
  // Agrupado por moneda: una build con piezas en € y en $ no se suma.
  const totals = totalsByCurrency(build, assemblyService);

  return (
    <div className="pf-app">
      <AnimatedHills />
      <header className="pf-header">
        <div className="pf-header-inner">
          <div className="pf-logo">
            <img className="pf-logo-mark" src={heroLogo} alt="" aria-hidden="true" />
            <div>
              <h1>
                PC<span>Factory</span>
              </h1>
              <p className="pf-tagline">Construye tu PC pieza a pieza — todo compatible</p>
            </div>
          </div>

          <div className="pf-header-stats">
            <div className="pf-stat">
              <span className="pf-stat-num">{filled}</span>
              <span className="pf-stat-label">piezas</span>
            </div>
            <div className="pf-stat pf-stat-total">
              <span className="pf-stat-label">Total</span>
              <span className="pf-stat-num pf-stat-price">
                {totals.map((t) => formatMoney(t.total, t.currency)).join(" + ")}
              </span>
            </div>
          </div>
        </div>

        <div className="pf-header-actions">
          <HeaderStatus build={build} />
          <span className="pf-version">v0.9 · hacia 1.0</span>
        </div>
      </header>

      <main className="pf-main">
        <div className="pf-layout">
          {/* Rail izquierdo: categorías y servicios */}
          <CategoryRail build={build} />

          {/* Centro: solo selector de la categoría activa */}
          <section className="pf-center" aria-label="Selector de componentes">
            <CategoryPicker />
          </section>

          {/* Columna derecha: render compacto, total y PDF */}
          <div className="pf-side">
            <SummarySidebar build={build} />
          </div>

          {/* Rendimiento: bajo selector y resumen, a la derecha del rail sticky */}
          <PerformancePanel build={build} />
        </div>
      </main>

      <footer className="pf-footer">
        <p>PC Factory · Proyecto de demostración — los precios y rendimientos son orientativos.</p>
        <p className="pf-footer-attr">
          Datos de CPU, GPU y SSD proporcionados por{" "}
          <a href="https://www.techpowerup.com/" target="_blank" rel="noreferrer noopener">
            TechPowerUp
          </a>{" "}
          (subconjunto gratuito con fines académicos/demostración).
        </p>
      </footer>

      {/* Aviso de piezas eliminadas por incompatibilidad */}
      <LazyMotion features={domAnimation}>
        <div
          className="pf-toast-stack"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <AnimatePresence>
            {clearedParts.length > 0 && (
              <m.div
                key="cleared-toast"
                className="pf-toast"
                role="status"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.3 }}
              >
                <span className="pf-toast-icon" aria-hidden="true">
                  ⚠
                </span>
                <div className="pf-toast-body">
                  <strong>Compatibilidad aplicada</strong>
                  <span>
                    {clearedParts.length > 1
                      ? "Se eliminaron piezas incompatibles"
                      : "Se eliminó una pieza incompatible"}
                    : {clearedParts.map((p) => p.name).join(", ")}
                  </span>
                </div>
                <button
                  type="button"
                  className="pf-toast-close"
                  aria-label="Cerrar aviso"
                  onClick={dismissCleared}
                >
                  ×
                </button>
              </m.div>
            )}

            {/* Vaciar ofrece deshacer: un clic no debe costar la build entera */}
            {lastCleared && (
              <m.div
                key="undo-toast"
                className="pf-toast pf-toast-info"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.3 }}
              >
                <span className="pf-toast-icon" aria-hidden="true">
                  ↺
                </span>
                <div className="pf-toast-body" role="status">
                  <strong>Build vaciada</strong>
                  <span>Puedes recuperar las piezas que había.</span>
                </div>
                <button type="button" className="pf-toast-action" onClick={undoClearBuild}>
                  Deshacer
                </button>
                <button
                  type="button"
                  className="pf-toast-close"
                  aria-label="Cerrar aviso"
                  onClick={dismissUndo}
                >
                  ×
                </button>
              </m.div>
            )}

            {/* Toast genérico (info) */}
            {toast && (
              <m.div
                key="toast-info"
                className={`pf-toast pf-toast-info ${toast.kind}`}
                role="status"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.3 }}
              >
                <span className="pf-toast-icon" aria-hidden="true">
                  {toast.kind === "error" ? "⚠" : "ℹ"}
                </span>
                <div className="pf-toast-body">
                  <strong>{toast.kind === "error" ? "No se puede exportar" : "Aviso"}</strong>
                  <span>{toast.message}</span>
                </div>
                <button
                  type="button"
                  className="pf-toast-close"
                  aria-label="Cerrar aviso"
                  onClick={() => setToast(null)}
                >
                  ×
                </button>
              </m.div>
            )}

            {/* Nueva versión del service worker: la recarga es manual */}
            {swUpdate && (
              <m.div
                key="sw-update-toast"
                className="pf-toast pf-toast-info"
                role="status"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.3 }}
              >
                <span className="pf-toast-icon" aria-hidden="true">
                  ⬇
                </span>
                <div className="pf-toast-body">
                  <strong>Nueva versión disponible</strong>
                  <span>Recarga para aplicar los últimos cambios.</span>
                </div>
                <button
                  type="button"
                  className="pf-toast-action"
                  onClick={() => void updateServiceWorker()}
                >
                  Recargar
                </button>
                <button
                  type="button"
                  className="pf-toast-close"
                  aria-label="Cerrar aviso"
                  onClick={() => setSwUpdate(false)}
                >
                  ×
                </button>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </LazyMotion>
    </div>
  );
}
