import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CATEGORY_ORDER } from "./types";
import { useBuildStore } from "./store/useBuildStore";
import { PartBox } from "./components/PartBox";
import { BuildRender } from "./components/BuildRender";
import { PerformancePanel } from "./components/PerformancePanel";
import { SummarySidebar } from "./components/SummarySidebar";
import heroLogo from "./assets/hero.png";

export default function App() {
  const { build, clearedParts, dismissCleared, clearBuild } = useBuildStore();

  // Auto-descarta el aviso de incompatibilidades pasados unos segundos.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (clearedParts.length > 0) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => dismissCleared(), 6000);
      return () => {
        if (timer.current) clearTimeout(timer.current);
      };
    }
  }, [clearedParts, dismissCleared]);

  const filled = CATEGORY_ORDER.filter((c) => build[c]).length;

  return (
    <div className="pf-app">
      <header className="pf-header">
        <div className="pf-header-inner">
          <div className="pf-logo">
            <img
              className="pf-logo-mark"
              src={heroLogo}
              alt=""
              aria-hidden="true"
            />
            <div>
              <h1>
                PC<span>Factory</span>
              </h1>
              <p className="pf-tagline">
                Construye tu PC pieza a pieza — todo compatible
              </p>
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
                ${CATEGORY_ORDER.reduce((s, c) => s + (build[c]?.price ?? 0), 0).toLocaleString("en-US")}
              </span>
            </div>
          </div>
        </div>

        <div className="pf-header-actions">
          {filled > 0 && (
            <button type="button" className="pf-btn-ghost" onClick={clearBuild}>
              Limpiar todo
            </button>
          )}
          <span className="pf-version">v0.2 · hacia 1.0</span>
        </div>
      </header>

      <main className="pf-main">
        <div className="pf-layout">
          {/* Columna de cajas desplegables */}
          <section className="pf-picker" aria-label="Selector de componentes">
            <div className="pf-picker-head">
              <h2>Tus componentes</h2>
              <p>
                Abre una caja para elegir. Las opciones incompatibles con tu
                build actual se bloquean automáticamente.
              </p>
            </div>

            <div className="pf-boxes">
              {CATEGORY_ORDER.map((cat) => (
                <PartBox key={cat} category={cat} />
              ))}
            </div>
          </section>

          {/* Columna derecha */}
          <div className="pf-side">
            <BuildRender build={build} />
            <SummarySidebar build={build} />
          </div>
        </div>

        <PerformancePanel build={build} />
      </main>

      <footer className="pf-footer">
        <p>
          PC Factory · Proyecto de demostración — los precios y rendimientos
          son orientativos.
        </p>
      </footer>

      {/* Aviso de piezas eliminadas por incompatibilidad */}
      <AnimatePresence>
        {clearedParts.length > 0 && (
          <motion.div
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
