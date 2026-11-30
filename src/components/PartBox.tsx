import { Fragment } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { BuildSelection, Part, PartCategory } from "../types";
import { CATEGORY_LABELS } from "../types";
import { getPartRepository } from "../data/repository";
import { getCompatibilityIssues } from "../data/compatibility";
import { useBuildStore } from "../store/useBuildStore";
import { PartThumb } from "./PartThumb";

interface PartBoxProps {
  category: PartCategory;
}

export function PartBox({ category }: PartBoxProps) {
  const { build, openCategory, selectPart, removePart, setOpenCategory } =
    useBuildStore();

  const selected = build[category];
  const open = openCategory === category;
  const options = getPartRepository().getPartsByCategory(category);

  // Ordena las opciones: compatibles primero, incompatibles al final.
  // `getCompatibilityIssues` recibe la build SIN la pieza en cuestión.
  const rest: BuildSelection = { ...build };
  delete rest[category];
  const sortedOptions = options
    .map((part) => ({ part, issues: getCompatibilityIssues(part, rest) }))
    .sort(
      (a, b) =>
        Number(a.issues.length > 0) - Number(b.issues.length > 0),
    );

  return (
    <section
      className={`pf-box ${open ? "pf-box-open" : ""} ${selected ? "pf-box-filled" : ""}`}
      aria-label={CATEGORY_LABELS[category]}
    >
      {/* Cabecera / caja */}
      <div className="pf-box-header">
        <button
          type="button"
          className="pf-box-toggle"
          aria-expanded={open}
          aria-controls={`panel-${category}`}
          onClick={() => setOpenCategory(category)}
        >
          <div className="pf-box-thumb">
            {selected ? (
              <PartThumb
                category={category}
                image={selected.image}
                accent={selected.accent}
              />
            ) : (
              <div className="pf-box-thumb-empty" aria-hidden="true">
                <PartThumb
                  category={category}
                  image=""
                  accent="#3f3f52"
                />
              </div>
            )}
          </div>

          <div className="pf-box-info">
            <span className="pf-box-cat">{CATEGORY_LABELS[category]}</span>
            {selected ? (
              <span className="pf-box-name">
                <span className="pf-box-main">{selected.name}</span>
                <span className="pf-box-sub">{selected.highlights.join(" · ")}</span>
              </span>
            ) : (
              <span className="pf-box-name">
                <span className="pf-box-main pf-box-pick">Selecciona {CATEGORY_LABELS[category].toLowerCase()}</span>
                <span className="pf-box-sub">{options.length} opciones compatibles</span>
              </span>
            )}
          </div>

          <div className="pf-box-meta">
            {selected ? (
              <span className="pf-box-price">
                ${selected.price.toLocaleString("en-US")}
              </span>
            ) : (
              <span className="pf-box-price pf-box-price-empty">—</span>
            )}
            <motion.span
              className="pf-box-chevron"
              animate={{ rotate: open ? 180 : 0 }}
              transition={{ duration: 0.25 }}
              aria-hidden="true"
            >
              ▾
            </motion.span>
          </div>
        </button>

        {selected && (
          <button
            type="button"
            className="pf-box-remove"
            aria-label={`Quitar ${selected.name}`}
            title="Quitar"
            onClick={() => removePart(category)}
          >
            ×
          </button>
        )}
      </div>

      {/* Desplegable */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={`panel-${category}`}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="pf-box-panel"
          >
            <ul className="pf-option-list">
              {sortedOptions.map(({ part, issues }, i) => (
                <Fragment key={part.id}>
                  {i > 0 &&
                    issues.length > 0 &&
                    sortedOptions[i - 1].issues.length === 0 && (
                      <li
                        className="pf-option-divider"
                        role="separator"
                        aria-hidden="true"
                      >
                        Incompatibles con tu build
                      </li>
                    )}
                  <li>
                    <OptionRow
                      part={part}
                      selectedId={selected?.id}
                      issues={issues}
                      onPick={selectPart}
                    />
                  </li>
                </Fragment>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

interface OptionRowProps {
  part: Part;
  selectedId?: string;
  /** Motivos de incompatibilidad ya calculados por la lista ordenada. */
  issues: string[];
  onPick: (part: Part) => void;
}

function OptionRow({ part, selectedId, issues, onPick }: OptionRowProps) {
  const incompatible = issues.length > 0;
  const isSelected = selectedId === part.id;

  return (
    <li>
      <button
        type="button"
        className={`pf-option ${isSelected ? "pf-option-selected" : ""} ${
          incompatible ? "pf-option-disabled" : ""
        }`}
        disabled={incompatible}
        aria-disabled={incompatible}
        onClick={() => onPick(part)}
        title={incompatible ? issues[0] : undefined}
      >
        <div className="pf-option-thumb">
          <PartThumb
            category={part.category}
            image={part.image}
            accent={part.accent}
            size={40}
          />
        </div>

        <div className="pf-option-body">
          <div className="pf-option-top">
            <span className="pf-option-name">{part.name}</span>
            <span className="pf-option-price">
              ${part.price.toLocaleString("en-US")}
            </span>
          </div>
          <div className="pf-option-specs">
            {part.highlights.map((h) => (
              <span key={h} className="pf-chip">
                {h}
              </span>
            ))}
          </div>
          {incompatible && (
            <div className="pf-option-warning" role="alert">
              ⚠ {issues[0]}
            </div>
          )}
        </div>

        <div className="pf-option-status" aria-hidden="true">
          {isSelected ? (
            <span className="pf-check">✓</span>
          ) : incompatible ? (
            <span className="pf-lock">🔒</span>
          ) : (
            <span className="pf-pick-hint">Seleccionar</span>
          )}
        </div>
      </button>
    </li>
  );
}
