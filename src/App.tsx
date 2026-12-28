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
import { ToastStack } from "./components/ToastStack";
import heroLogo from "./assets/hero.png";

export default function App() {
  const { build, assemblyService } = useBuildStore(
    useShallow((s) => ({
      build: s.build,
      assemblyService: s.assemblyService,
    })),
  );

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
          <span className="pf-version">v0.9.5 · hacia 1.0</span>
        </div>
      </header>

      <main className="pf-main">
        <div className="pf-layout">
          <CategoryRail build={build} />

          <section className="pf-center" aria-label="Selector de componentes">
            <CategoryPicker />
          </section>

          <div className="pf-side">
            <SummarySidebar build={build} />
          </div>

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

      {/* Pila de avisos: incompatibilidades, deshacer, info y service worker */}
      <ToastStack />
    </div>
  );
}
