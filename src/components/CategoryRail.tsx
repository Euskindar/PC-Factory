import type { BuildSelection } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { buildProgress } from "../data/compatibility";
import { formatMoney } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { PartThumb } from "./PartThumb";
import { AssemblyBox } from "./AssemblyBox";

interface CategoryRailProps {
  build: BuildSelection;
}

/**
 * Rail izquierdo de categorías: una tarjeta por categoría con su miniatura,
 * la pieza elegida, su precio y el estado (✓ / +). La categoría activa se
 * enmarca y abre su selector en la columna central; pulsarla de nuevo la
 * cierra. El precio y el botón de quitar de cada pieza viven aquí, junto al
 * vaciado completo de la build.
 */
export function CategoryRail({ build }: CategoryRailProps) {
  const { openCategory, setOpenCategory, removePart, clearBuild, assemblyService } =
    useBuildStore(
      useShallow((s) => ({
        openCategory: s.openCategory,
        setOpenCategory: s.setOpenCategory,
        removePart: s.removePart,
        clearBuild: s.clearBuild,
        assemblyService: s.assemblyService,
      })),
    );
  const { filled, total } = buildProgress(build);

  return (
    <nav className="pf-rail" aria-label="Categorías de la build">
      <div className="pf-rail-head">
        <div className="pf-rail-head-title">
          <h2>Componentes</h2>
          <span className="pf-rail-count">
            {filled}/{total}
          </span>
        </div>
        <button
          type="button"
          className="pf-rail-clear"
          onClick={clearBuild}
          disabled={filled === 0 && !assemblyService}
        >
          Vaciar
        </button>
      </div>

      <ul className="pf-rail-list">
        {CATEGORY_ORDER.map((category) => {
          const part = build[category];
          const active = openCategory === category;
          return (
            <li
              key={category}
              className={`pf-rail-card ${part ? "is-filled" : ""} ${active ? "is-active" : ""}`}
            >
              <button
                type="button"
                id={`rail-cat-${category}`}
                className="pf-rail-item"
                aria-current={active ? "true" : undefined}
                aria-expanded={active}
                aria-controls="pf-picker-panel"
                onClick={() => setOpenCategory(active ? null : category)}
              >
                <span className="pf-rail-thumb" aria-hidden="true">
                  {part ? (
                    <PartThumb
                      category={category}
                      image={part.image}
                      accent={part.accent}
                      size={40}
                      imageUrl={part.imageUrl}
                      brand={part.brand}
                      store={part.source?.store}
                    />
                  ) : (
                    <span className="pf-rail-thumb-empty">
                      <PartThumb category={category} image="" accent="#4a505a" size={40} />
                    </span>
                  )}
                </span>

                <span className="pf-rail-info">
                  <span className="pf-rail-cat">{CATEGORY_LABELS[category]}</span>
                  <span className={`pf-rail-name ${part ? "" : "is-empty"}`}>
                    {part ? part.name : "Sin seleccionar"}
                  </span>
                  {part && (
                    <span className="pf-rail-price">{formatMoney(part.price, part.currency)}</span>
                  )}
                </span>

                <span className={`pf-rail-mark ${part ? "is-filled" : ""}`} aria-hidden="true">
                  {part ? "✓" : "+"}
                </span>
                <span className="pf-sr-only">{part ? "Seleccionado" : "Pendiente"}</span>
              </button>

              {part && (
                <button
                  type="button"
                  className="pf-rail-remove"
                  aria-label={`Quitar ${part.name} de la build`}
                  title="Quitar"
                  onClick={() => removePart(category)}
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <AssemblyBox />
    </nav>
  );
}
