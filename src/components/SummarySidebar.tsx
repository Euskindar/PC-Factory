import { useState } from "react";
import type { BuildSelection } from "../types";
import {
  buildProgress,
  estimateTotalDraw,
  getCompatibilityChecks,
  requiredPsuWatts,
} from "../data/compatibility";
import { formatMoney, totalsByCurrency } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";

interface SummarySidebarProps {
  build: BuildSelection;
}

export function SummarySidebar({ build }: SummarySidebarProps) {
  const { assemblyService, setToast } = useBuildStore(
    useShallow((s) => ({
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
  const required = requiredPsuWatts(build);
  const psuOk = !psu || (psu.wattage ?? 0) >= required;
  const loadPct = psu?.wattage ? Math.round((draw / psu.wattage) * 100) : null;
  const loadTone = loadPct === null ? "idle" : loadPct > 100 ? "err" : psuOk ? "ok" : "warn";

  // Tarjeta de compatibilidad: checks estructurados derivados de las reglas.
  const checks = getCompatibilityChecks(build);
  const failures = checks.filter((c) => c.status === "fail").length;
  const pending = checks.filter((c) => c.status === "pending").length;
  const compatBadge =
    failures > 0
      ? { tone: "fail", text: `${failures} ${failures === 1 ? "aviso" : "avisos"}` }
      : pending > 0
        ? { tone: "pending", text: `${checks.length - pending}/${checks.length} comprobados` }
        : { tone: "ok", text: "Compatible" };

  // El detalle (carga y compatibilidad) arranca plegado en móvil; en
  // escritorio el botón no se muestra y el detalle queda siempre visible.
  const [detailsOpen, setDetailsOpen] = useState(false);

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
      </div>

      <button
        type="button"
        className="pf-summary-toggle"
        aria-expanded={detailsOpen}
        aria-controls="pf-summary-details"
        onClick={() => setDetailsOpen((open) => !open)}
      >
        <span className="pf-summary-toggle-label">Detalle de compatibilidad y carga</span>
        <span className={`pf-compat-badge ${compatBadge.tone}`}>{compatBadge.text}</span>
        <span className="pf-summary-toggle-icon" aria-hidden="true">
          {detailsOpen ? "−" : "+"}
        </span>
      </button>

      <div
        id="pf-summary-details"
        className={`pf-summary-details ${detailsOpen ? "is-open" : "is-collapsed"}`}
      >
        {/* Margen de la fuente: consumo estimado / potencia con tramos de color */}
        <div className="pf-psu">
          <div className="pf-psu-head">
            <span className="pf-psu-label">Carga de la fuente</span>
            <span className={`pf-psu-val ${loadTone}`}>
              {psu?.wattage
                ? `${draw} W / ${psu.wattage} W · ${loadPct ?? 0}%`
                : `~${draw} W`}
            </span>
          </div>
          <div
            className="pf-psu-bar"
            role="progressbar"
            aria-label="Carga estimada de la fuente"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={psu?.wattage ? loadPct ?? 0 : 0}
            aria-valuetext={psu?.wattage ? `${loadPct ?? 0} %` : "Sin fuente seleccionada"}
          >
            <div
              className={`pf-psu-fill ${loadTone}`}
              style={{ width: `${psu?.wattage ? Math.min(100, loadPct ?? 0) : 0}%` }}
            />
          </div>
          <p className="pf-psu-hint">
            {psu
              ? psuOk
                ? `Recomendada ≥ ${required} W para esta build`
                : `Potencia insuficiente: se recomiendan ${required} W`
              : `Consumo estimado ~${draw} W · elige una fuente para ver el margen`}
          </p>
        </div>

        {/* Checks de compatibilidad derivados de las reglas del motor */}
        <section className="pf-compat" aria-label="Compatibilidad de la build">
          <div className="pf-compat-head">
            <h3>Compatibilidad</h3>
            <span className={`pf-compat-badge ${compatBadge.tone}`}>{compatBadge.text}</span>
          </div>
          <ul className="pf-compat-list">
            {checks.map((check) => (
              <li key={check.id} className={`pf-compat-check ${check.status}`}>
                <span className="pf-compat-icon" aria-hidden="true">
                  {check.status === "ok" ? "✓" : check.status === "fail" ? "✕" : "○"}
                </span>
                <span className="pf-compat-body">
                  <span className="pf-compat-label">{check.label}</span>
                  <span className="pf-compat-detail">
                    <span className="pf-sr-only">
                      {check.status === "ok"
                        ? "Correcto: "
                        : check.status === "fail"
                          ? "Aviso: "
                          : "Pendiente: "}
                    </span>
                    {check.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}