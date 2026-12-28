import { ASSEMBLY_SERVICE } from "../types";
import { formatMoney } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";

/**
 * Fila de servicio opcional en el rail: montaje de componentes por 30 €.
 * Único control del servicio (checkbox); el resumen solo refleja su estado.
 */
export function AssemblyBox() {
  const { assemblyService, setAssemblyService } = useBuildStore(
    useShallow((s) => ({
      assemblyService: s.assemblyService,
      setAssemblyService: s.setAssemblyService,
    })),
  );

  return (
    <section className="pf-rail-service" aria-label="Servicios adicionales">
      <label
        className={`pf-service-row ${assemblyService ? "on" : ""}`}
        title={ASSEMBLY_SERVICE.description}
      >
        <input
          type="checkbox"
          className="pf-service-checkbox"
          checked={assemblyService}
          onChange={(e) => setAssemblyService(e.target.checked)}
        />

        <span className="pf-service-info">
          <span className="pf-rail-cat">Servicios</span>
          <span className="pf-rail-name">{ASSEMBLY_SERVICE.name}</span>
          <span className="pf-service-price">{formatMoney(ASSEMBLY_SERVICE.price)}</span>
        </span>

        <span className={`pf-rail-mark ${assemblyService ? "is-filled" : ""}`} aria-hidden="true">
          {assemblyService ? "✓" : "+"}
        </span>
      </label>
    </section>
  );
}
