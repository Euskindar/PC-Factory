import type { BuildSelection } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { buildProgress } from "../data/compatibility";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { PartThumb } from "./PartThumb";
import { AssemblyBox } from "./AssemblyBox";

interface CategoryRailProps {
  build: BuildSelection;
}

/**
 * Rail izquierdo de categorías: una tarjeta por categoría con su miniatura,
 * la pieza elegida y el estado (✓ / +). La categoría activa se enmarca y
 * abre su selector en la columna central; pulsarla de nuevo la cierra.
 */
export function CategoryRail({ build }: CategoryRailProps) {
  const { openCategory, setOpenCategory } = useBuildStore(
    useShallow((s) => ({
      openCategory: s.openCategory,
      setOpenCategory: s.setOpenCategory,
    })),
  );
  const { filled, total } = buildProgress(build);

  return (
    <nav className="pf-rail" aria-label="Categorías de la build">
      <div className="pf-rail-head">
        <h2>Componentes</h2>
        <span className="pf-rail-count">
          {filled}/{total}
        </span>
      </div>

      <ul className="pf-rail-list">
        {CATEGORY_ORDER.map((category) => {
          const part = build[category];
          const active = openCategory === category;
          return (
            <li key={category}>
              <button
                type="button"
                id={`rail-cat-${category}`}
                className={`pf-rail-item ${part ? "is-filled" : ""} ${active ? "is-active" : ""}`}
                aria-current={active ? "true" : undefined}
                onClick={() => setOpenCategory(active ? null : category)}
              >
                <span className="pf-rail-thumb" aria-hidden="true">
                  {part ? (
                    <PartThumb
                      category={category}
                      image={part.image}
                      accent={part.accent}
                      imageUrl={part.imageUrl}
                      brand={part.brand}
                      store={part.source?.store}
                    />
                  ) : (
                    <span className="pf-rail-thumb-empty">
                      <PartThumb category={category} image="" accent="#4a505a" />
                    </span>
                  )}
                </span>

                <span className="pf-rail-info">
                  <span className="pf-rail-cat">{CATEGORY_LABELS[category]}</span>
                  <span className={`pf-rail-name ${part ? "" : "is-empty"}`}>
                    {part ? part.name : "Sin seleccionar"}
                  </span>
                </span>

                <span className={`pf-rail-mark ${part ? "is-filled" : ""}`} aria-hidden="true">
                  {part ? "✓" : "+"}
                </span>
                <span className="pf-sr-only">{part ? "Seleccionado" : "Pendiente"}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <AssemblyBox />
    </nav>
  );
}