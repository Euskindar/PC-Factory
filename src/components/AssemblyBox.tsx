import { ASSEMBLY_SERVICE } from "../types";
import { formatMoney } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";

/**
 * Caja de servicio opcional: montaje de componentes por 30 €.
 * Misma estética que las cajas de pieza, pero con checkbox.
 */
export function AssemblyBox() {
  const { assemblyService, setAssemblyService } = useBuildStore(
    useShallow((s) => ({
      assemblyService: s.assemblyService,
      setAssemblyService: s.setAssemblyService,
    })),
  );

  return (
    <section
      className={`pf-box pf-box-service ${assemblyService ? "pf-box-filled" : ""}`}
      aria-label="Servicios adicionales"
    >
      <label className={`pf-service-row ${assemblyService ? "on" : ""}`}>
        <input
          type="checkbox"
          className="pf-service-checkbox"
          checked={assemblyService}
          onChange={(e) => setAssemblyService(e.target.checked)}
        />

        <span className="pf-box-thumb pf-service-thumb" aria-hidden="true">
          <svg
            viewBox="0 0 48 48"
            className="part-thumb"
            role="img"
            aria-label="Servicio de montaje"
          >
            <rect x="0" y="0" width="48" height="48" rx="10" fill="#171722" />
            {/* Llave inglesa estilizada */}
            <g
              stroke={assemblyService ? "#a78bfa" : "#5f5f78"}
              strokeWidth="2.6"
              fill="none"
              strokeLinecap="round"
            >
              <circle cx="17" cy="17" r="7" />
              <circle
                cx="17"
                cy="17"
                r="2.6"
                fill={assemblyService ? "#a78bfa" : "#5f5f78"}
                stroke="none"
              />
              <path d="M22 22 L34 34" />
              <path d="M30 28 l5 -5 5 5 -5 5 z" />
            </g>
          </svg>
        </span>

        <span className="pf-box-info">
          <span className="pf-box-cat">Servicios</span>
          <span className="pf-box-name">
            <span className="pf-box-main">{ASSEMBLY_SERVICE.name}</span>
            <span className="pf-box-sub">{ASSEMBLY_SERVICE.description}</span>
          </span>
        </span>

        <span className="pf-box-meta">
          <span className="pf-box-price">{formatMoney(ASSEMBLY_SERVICE.price)}</span>
          <span className={`pf-service-state ${assemblyService ? "on" : ""}`} aria-hidden="true">
            {assemblyService ? "Incluido ✓" : "Opcional"}
          </span>
        </span>
      </label>
    </section>
  );
}
