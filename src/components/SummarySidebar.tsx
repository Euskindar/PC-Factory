import type { BuildSelection, PartCategory } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { buildProgress, estimateTotalDraw, requiredPsuWatts } from "../data/compatibility";
import { useBuildStore } from "../store/useBuildStore";
import { PartThumb } from "./PartThumb";

interface SummarySidebarProps {
  build: BuildSelection;
}

export function SummarySidebar({ build }: SummarySidebarProps) {
  const { removePart, clearBuild } = useBuildStore();
  const { filled, total } = buildProgress(build);

  const totalPrice = CATEGORY_ORDER.reduce(
    (sum, cat) => sum + (build[cat]?.price ?? 0),
    0,
  );

  const draw = estimateTotalDraw(build);
  const psu = build.psu;
  const psuOk = !psu || (psu.wattage ?? 0) >= requiredPsuWatts(build);

  return (
    <aside className="pf-summary" aria-label="Resumen de la build">
      <div className="pf-summary-head">
        <div>
          <h2>Resumen</h2>
          <p className="pf-summary-sub">
            {filled}/{total} componentes
          </p>
        </div>
        <button
          type="button"
          className="pf-summary-clear"
          onClick={clearBuild}
          disabled={filled === 0}
        >
          Vaciar
        </button>
      </div>

      {/* Barra de progreso */}
      <div
        className="pf-progress"
        role="progressbar"
        aria-valuenow={filled}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-label={`${filled} de ${total} componentes seleccionados`}
      >
        <div className="pf-progress-fill" style={{ width: `${(filled / total) * 100}%` }} />
      </div>

      <ul className="pf-summary-list">
        {CATEGORY_ORDER.map((cat: PartCategory) => {
          const part = build[cat];
          return (
            <li key={cat} className={`pf-sum-row ${part ? "on" : "off"}`}>
              <div className="pf-sum-thumb">
                {part ? (
                  <PartThumb category={cat} image={part.image} accent={part.accent} size={30} />
                ) : (
                  <span className="pf-sum-dot" aria-hidden="true" />
                )}
              </div>
              <div className="pf-sum-body">
                <span className="pf-sum-cat">{CATEGORY_LABELS[cat]}</span>
                <span className="pf-sum-name">{part ? part.name : "Sin seleccionar"}</span>
              </div>
              <div className="pf-sum-right">
                <span className="pf-sum-price">
                  {part ? `$${part.price.toLocaleString("en-US")}` : "—"}
                </span>
                {part && (
                  <button
                    type="button"
                    className="pf-sum-remove"
                    aria-label={`Quitar ${part.name}`}
                    onClick={() => removePart(cat)}
                  >
                    ×
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <div className="pf-summary-foot">
        <div className="pf-sum-total">
          <span>Total</span>
          <span className="pf-total-price">${totalPrice.toLocaleString("en-US")}</span>
        </div>

        <div className="pf-sum-metrics">
          <div className="pf-metric">
            <span className="pf-metric-label">Consumo est.</span>
            <span className="pf-metric-val">~{draw} W</span>
          </div>
          <div className={`pf-metric ${psuOk ? "ok" : "warn"}`}>
            <span className="pf-metric-label">Fuente</span>
            <span className="pf-metric-val">
              {psu ? (psuOk ? `${psu.wattage}W ✓` : "Insuficiente") : "—"}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
