import { useRef, useState } from "react";
import type { BuildSelection } from "../types";
import { buildProgress } from "../data/compatibility";
import { formatMoney, totalsByCurrency } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { BuildRender } from "./BuildRender";

interface SummarySidebarProps {
  build: BuildSelection;
}

/**
 * Columna derecha de solo lectura: render compacto de la build arriba, total
 * multi-moneda y descarga de PDF. La compatibilidad y la potencia de la fuente
 * viven en la cabecera (`HeaderStatus`).
 */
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

  // El ref bloquea clics repetidos antes de que React vuelva a pintar; el
  // estado solo expone el progreso en la UI (aria-busy).
  const [exporting, setExporting] = useState(false);
  const exportingRef = useRef(false);

  const handleDownload = async () => {
    if (exportingRef.current) return;
    if (!complete) {
      setToast({
        kind: "error",
        message: `Completa la build primero: faltan ${total - filled} ${
          total - filled === 1 ? "pieza" : "piezas"
        }.`,
      });
      return;
    }
    exportingRef.current = true;
    setExporting(true);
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
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  };

  return (
    <aside className="pf-summary" aria-label="Resumen de la build">
      <BuildRender build={build} />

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
          aria-busy={exporting}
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
    </aside>
  );
}
