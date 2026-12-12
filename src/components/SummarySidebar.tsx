import type { BuildSelection, PartCategory } from "../types";
import { ASSEMBLY_SERVICE, CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { buildProgress, estimateTotalDraw, requiredPsuWatts } from "../data/compatibility";
import { formatMoney, totalsByCurrency } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { PartThumb } from "./PartThumb";

interface SummarySidebarProps {
  build: BuildSelection;
}

export function SummarySidebar({ build }: SummarySidebarProps) {
  const { removePart, clearBuild, assemblyService, setToast } = useBuildStore(
    useShallow((s) => ({
      removePart: s.removePart,
      clearBuild: s.clearBuild,
      assemblyService: s.assemblyService,
      setToast: s.setToast,
    })),
  );
  const { filled, total } = buildProgress(build);
  const complete = filled === total;

  // Una línea por moneda: una build con piezas en € y $ no inventa cambio.
  const totals = totalsByCurrency(build, assemblyService);

  const draw = estimateTotalDraw(build);
  const psu = build.psu;
  const psuOk = !psu || (psu.wattage ?? 0) >= requiredPsuWatts(build);

  const handleDownload = async () => {
    if (!complete) {
      setToast({
        kind: "error",
        message: `Completa la build primero: faltan ${total - filled} ${
          total - filled === 1 ? "pieza" : "piezas"
        }.`,
      });
      return;
    }
    try {
      // jspdf se descarga bajo demanda: solo al exportar, no en el chunk inicial.
      const { exportBuildPdf } = await import("../data/pdf");
      await exportBuildPdf(build, assemblyService);
    } catch (err) {
      setToast({
        kind: "error",
        message:
          err instanceof Error
            ? `Error al generar el PDF: ${err.message}`
            : "Error inesperado al generar el PDF.",
      });
    }
  };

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
          disabled={filled === 0 && !assemblyService}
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
                  <PartThumb
                    category={cat}
                    image={part.image}
                    accent={part.accent}
                    size={30}
                    imageUrl={part.imageUrl}
                    brand={part.brand}
                    store={part.source?.store}
                  />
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
                  {part ? formatMoney(part.price, part.currency) : "—"}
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

        <li className={`pf-sum-row pf-sum-service ${assemblyService ? "on" : "off"}`}>
          <div className="pf-sum-thumb">
            <span className="pf-sum-service-icon" aria-hidden="true">
              🔧
            </span>
          </div>
          <div className="pf-sum-body">
            <span className="pf-sum-cat">Servicios</span>
            <span className="pf-sum-name">{ASSEMBLY_SERVICE.name}</span>
          </div>
          <div className="pf-sum-right">
            <span className="pf-sum-price">
              {assemblyService ? formatMoney(ASSEMBLY_SERVICE.price) : "—"}
            </span>
          </div>
        </li>
      </ul>

      <div className="pf-summary-foot">
        <div className="pf-sum-total">
          <span>Total</span>
          <span className="pf-total-price">
            {totals.map((t) => formatMoney(t.total, t.currency)).join(" + ")}
          </span>
        </div>

        {/* Sigue enfocable (explica el motivo al pulsar), pero AT lo anuncia
            como no disponible mientras falten piezas. */}
        <button
          type="button"
          className={`pf-summary-pdf ${complete ? "" : "pf-summary-pdf-off"}`}
          onClick={handleDownload}
          aria-disabled={!complete}
          aria-describedby={complete ? undefined : "pf-pdf-hint"}
          title={complete ? "Descargar PDF" : "Completa la build para descargar"}
        >
          ⤓ Descargar PDF
        </button>
        {!complete && (
          <p className="pf-summary-pdf-hint" id="pf-pdf-hint">
            Faltan {total - filled} {total - filled === 1 ? "pieza" : "piezas"} para exportar.
          </p>
        )}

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
