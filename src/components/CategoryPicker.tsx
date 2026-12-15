import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BuildSelection, Part, PartCategory } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { getPartRepository } from "../data/repository";
import { getCompatibilityIssues } from "../data/compatibility";
import { formatMoney } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { PartPrice } from "./PartPrice";
import { PartThumb } from "./PartThumb";
import { PartUrlInput } from "./PartUrlInput";

/** 2-3 filtros por categoría para acotar las opciones del selector. */
const FILTERS: Partial<
  Record<PartCategory, Array<{ key: string; label: string; get: (p: Part) => string | undefined }>>
> = {
  cpu: [
    { key: "brand", label: "Marca", get: (p) => p.brand },
    { key: "socket", label: "Socket", get: (p) => p.socket },
  ],
  motherboard: [
    { key: "chipset", label: "Chipset", get: (p) => p.chipset },
    { key: "formFactor", label: "Formato", get: (p) => p.formFactor },
    { key: "ramType", label: "RAM", get: (p) => p.ramType },
  ],
  gpu: [
    { key: "brand", label: "Marca", get: (p) => p.brand },
    { key: "vram", label: "VRAM", get: (p) => (p.vram ? `${p.vram} GB` : undefined) },
  ],
  ram: [
    { key: "ramType", label: "Tipo", get: (p) => p.ramType },
    { key: "ramCapacity", label: "Capacidad", get: (p) => p.ramCapacity },
  ],
  storage: [
    { key: "brand", label: "Marca", get: (p) => p.brand },
    { key: "storageInterface", label: "Interfaz", get: (p) => p.storageInterface },
  ],
  psu: [
    { key: "brand", label: "Marca", get: (p) => p.brand },
    {
      key: "wattage",
      label: "Potencia",
      get: (p) => (p.wattage ? `${Math.round(p.wattage / 100) * 100}W` : undefined),
    },
  ],
  case: [
    { key: "brand", label: "Marca", get: (p) => p.brand },
    { key: "formFactor", label: "Formato", get: (p) => p.caseFormFactors?.[0] },
  ],
  cooler: [
    { key: "coolerType", label: "Tipo", get: (p) => (p.coolerType === "aio" ? "AIO" : "Aire") },
    { key: "brand", label: "Marca", get: (p) => p.brand },
  ],
};

/** Extrae los valores únicos (para los selects de filtro) de una lista. */
function uniqueValues(list: readonly Part[], get: (p: Part) => string | undefined): string[] {
  const seen = new Set<string>();
  for (const p of list) {
    const v = get(p);
    if (v) seen.add(v);
  }
  return [...seen].sort();
}

/**
 * Selector central: muestra la categoría activa (una sola) con la pieza
 * elegida, búsqueda, filtros y lista de opciones. Si no hay categoría
 * activa, ofrece acceso rápido a las ocho categorías.
 */
export function CategoryPicker() {
  const openCategory = useBuildStore((s) => s.openCategory);
  if (!openCategory) return <CategoryPickerEmpty />;
  return <CategoryPickerPanel key={openCategory} category={openCategory} />;
}

function CategoryPickerEmpty() {
  const { build, setOpenCategory } = useBuildStore(
    useShallow((s) => ({
      build: s.build,
      setOpenCategory: s.setOpenCategory,
    })),
  );

  return (
    <div className="pf-picker pf-picker-empty">
      <h2>Elige un componente</h2>
      <p>
        Selecciona una categoría en la columna izquierda o empieza por una de estas. Las
        opciones incompatibles con tu build actual se bloquean automáticamente.
      </p>
      <div className="pf-quick" role="group" aria-label="Acceso rápido a categorías">
        {CATEGORY_ORDER.map((category) => {
          const selected = build[category];
          return (
            <button
              key={category}
              type="button"
              className={`pf-quick-item ${selected ? "is-filled" : ""}`}
              onClick={() => setOpenCategory(category)}
            >
              <span>{CATEGORY_LABELS[category]}</span>
              <span aria-hidden="true">{selected ? "✓" : "+"}</span>
              <span className="pf-sr-only">{selected ? "Seleccionado" : "Pendiente"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CategoryPickerPanel({ category }: { category: PartCategory }) {
  const {
    build,
    selectPart,
    removePart,
    priceOverrides,
    setPartPrice,
    customParts,
    catalogVersion,
  } = useBuildStore(
    useShallow((s) => ({
      build: s.build,
      selectPart: s.selectPart,
      removePart: s.removePart,
      priceOverrides: s.priceOverrides,
      setPartPrice: s.setPartPrice,
      customParts: s.customParts,
      catalogVersion: s.catalogVersion,
    })),
  );

  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  // Referencia al buscador del panel: la tecla `/` lo enfoca.
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Atajo de mostrador: con el selector abierto, `/` lleva al buscador sin
  // apartar las manos del teclado. Se ignora si ya se está escribiendo.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (!searchRef.current) return;
      event.preventDefault();
      searchRef.current.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const selected = build[category];

  // catalogVersion invalida el memo cuando el repositorio se sustituye
  // (hidratación TPU tras el primer render); el void lo "usa" para exhaustive-deps.
  const options = useMemo(() => {
    void catalogVersion;
    return getPartRepository().getPartsByCategory(category);
  }, [category, catalogVersion]);

  // Ordena: compatibles primero, incompatibles al final; dentro de cada
  // grupo, por fecha de salida (más reciente primero).
  const rest = useMemo<BuildSelection>(() => {
    const r: BuildSelection = { ...build };
    delete r[category];
    return r;
  }, [build, category]);
  const sortedOptions = useMemo(
    () =>
      options
        .map((part) => ({ part, issues: getCompatibilityIssues(part, rest) }))
        .sort((a, b) => {
          const incompat = Number(a.issues.length > 0) - Number(b.issues.length > 0);
          if (incompat !== 0) return incompat;
          const da = a.part.released ?? "";
          const db = b.part.released ?? "";
          return db.localeCompare(da);
        }),
    [options, rest],
  );

  // Recuento de las opciones compatibles con la build actual (sin filtros).
  const compatibleCount = useMemo(
    () => sortedOptions.filter((o) => o.issues.length === 0).length,
    [sortedOptions],
  );

  // Aplica búsqueda y filtros.
  const filtersDef = useMemo(() => FILTERS[category] ?? [], [category]);
  const q = query.trim().toLowerCase();

  // Búsqueda libre por texto (nombre + marca): se comparte entre el
  // catálogo y las piezas custom para que el grupo «Añadidos por enlace»
  // también respete la búsqueda.
  const matchesText = useCallback(
    (part: Part) => {
      if (!q) return true;
      const haystack = `${part.name} ${part.brand}`.toLowerCase();
      return haystack.includes(q);
    },
    [q],
  );

  // Filtros de categoría (2-3 por categoría): SOLO se aplican al catálogo.
  // Las piezas custom vienen de `draftToPart` y no rellenan claves como
  // ramType, vram o wattage; si se les aplicaran los filtros, el grupo
  // «Añadidos por enlace» desaparecería en cuanto se activara cualquier filtro.
  const matchesFilters = useCallback(
    (part: Part) => {
      for (const f of filtersDef) {
        const fv = filters[f.key];
        if (!fv) continue;
        const actual = f.get(part);
        if (actual !== fv) return false;
      }
      return true;
    },
    [filters, filtersDef],
  );

  const visibleOptions = useMemo(
    () => sortedOptions.filter(({ part }) => matchesText(part) && matchesFilters(part)),
    [sortedOptions, matchesText, matchesFilters],
  );

  // Piezas custom de esta categoría, con sus incompatibilidades. Solo
  // sometidas a la búsqueda por texto, nunca a los filtros del catálogo.
  const customRows = useMemo(
    () =>
      Object.values(customParts)
        .filter((p) => p.category === category)
        .map((part) => ({ part, issues: getCompatibilityIssues(part, rest) }))
        .filter(({ part }) => matchesText(part)),
    [category, customParts, rest, matchesText],
  );

  // Valores disponibles para cada filtro (basados en TODAS las opciones).
  const filterOptions = useMemo(
    () =>
      filtersDef.map((f) => ({
        ...f,
        values: uniqueValues(options, f.get),
      })),
    [filtersDef, options],
  );

  return (
    <section className="pf-picker" aria-label={CATEGORY_LABELS[category]}>
      <header className="pf-picker-head">
        <div className="pf-picker-current">
          <span className="pf-picker-thumb" aria-hidden="true">
            {selected ? (
              <PartThumb
                category={category}
                image={selected.image}
                accent={selected.accent}
                imageUrl={selected.imageUrl}
                brand={selected.brand}
                store={selected.source?.store}
              />
            ) : (
              <span className="pf-picker-thumb-empty">
                <PartThumb category={category} image="" accent="#4a505a" />
              </span>
            )}
          </span>

          <div className="pf-picker-heading">
            <span className="pf-picker-cat">{CATEGORY_LABELS[category]}</span>
            {selected ? (
              <>
                <h2 className="pf-picker-title">{selected.name}</h2>
                <p className="pf-picker-sub">{selected.highlights.join(" · ")}</p>
              </>
            ) : (
              <h2 className="pf-picker-title is-empty">
                Selecciona {CATEGORY_LABELS[category].toLowerCase()}
              </h2>
            )}
          </div>
        </div>

        <div className="pf-picker-meta">
          {selected ? (
            <>
              <span className="pf-picker-price">
                {formatMoney(selected.price, selected.currency)}
              </span>
              <button
                type="button"
                className="pf-picker-remove"
                aria-label={`Quitar ${selected.name}`}
                title="Quitar"
                onClick={() => removePart(category)}
              >
                ×
              </button>
            </>
          ) : (
            <span className="pf-picker-count">{compatibleCount} compatibles</span>
          )}
        </div>
      </header>

      <div className="pf-picker-body">
        {/* Alta manual de esta categoría, en la cabecera del selector */}
        <PartUrlInput category={category} />

        {/* Barra de búsqueda */}
        <div className="pf-picker-search">
          <span className="pf-picker-search-icon" aria-hidden="true">
            🔍
          </span>
          <input
            type="search"
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar ${CATEGORY_LABELS[category].toLowerCase()}...`}
            aria-label={`Buscar ${CATEGORY_LABELS[category].toLowerCase()}`}
            aria-keyshortcuts="/"
          />
          {query && (
            <button
              type="button"
              className="pf-picker-search-clear"
              aria-label="Limpiar búsqueda"
              onClick={() => setQuery("")}
            >
              ×
            </button>
          )}
        </div>

        {/* Filtros */}
        {filterOptions.length > 0 && (
          <div className="pf-picker-filters">
            {filterOptions.map((f) => (
              <label key={f.key} className="pf-picker-filter">
                <span className="pf-picker-filter-label">{f.label}</span>
                <select
                  value={filters[f.key] ?? ""}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      [f.key]: e.target.value,
                    }))
                  }
                  aria-label={`Filtrar por ${f.label}`}
                >
                  <option value="">Todos</option>
                  {f.values.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}

        {/* Piezas custom añadidas por enlace (reutilizables) */}
        {customRows.length > 0 && (
          <div className="pf-custom-group">
            <span className="pf-custom-group-label">Añadidos por enlace</span>
            <ul className="pf-custom-list">
              {customRows.map(({ part, issues }) => (
                <CustomPartRow
                  key={part.id}
                  part={part}
                  issues={issues}
                  price={priceOverrides[part.id] ?? part.price}
                  selectedId={selected?.id}
                  onPick={selectPart}
                  onPriceChange={(value) => setPartPrice(part, value)}
                />
              ))}
            </ul>
          </div>
        )}

        <ul className="pf-option-list">
          {visibleOptions.map(({ part, issues }, i) => (
            <Fragment key={part.id}>
              {i > 0 && issues.length > 0 && visibleOptions[i - 1].issues.length === 0 && (
                <li className="pf-option-divider" role="separator" aria-hidden="true">
                  Incompatibles con tu build
                </li>
              )}
              <OptionRow
                part={part}
                price={priceOverrides[part.id] ?? part.price}
                selectedId={selected?.id}
                issues={issues}
                onPick={selectPart}
                onPriceChange={(value) => setPartPrice(part, value)}
              />
            </Fragment>
          ))}
          {visibleOptions.length === 0 && (
            <li className="pf-option-empty">
              <span role="alert">Sin resultados para esta búsqueda/filtros.</span>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}

/** Estado de la fila: selección (check), bloqueo (candado) o pista de pick. */
function renderStatus(isSelected: boolean, incompatible: boolean) {
  if (isSelected) return <span className="pf-check">✓</span>;
  if (incompatible) return <span className="pf-lock">🔒</span>;
  return <span className="pf-pick-hint">Seleccionar</span>;
}

interface OptionRowProps {
  part: Part;
  /** Precio efectivo: el corregido a mano si existe. */
  price: number;
  selectedId?: string;
  /** Motivos de incompatibilidad ya calculados por la lista ordenada. */
  issues: string[];
  onPick: (part: Part) => void;
  onPriceChange: (price: number) => void;
}

function OptionRow({ part, price, selectedId, issues, onPick, onPriceChange }: OptionRowProps) {
  const incompatible = issues.length > 0;
  const isSelected = selectedId === part.id;

  return (
    <li
      className={`pf-option ${isSelected ? "pf-option-selected" : ""} ${
        incompatible ? "pf-option-disabled" : ""
      }`}
      title={incompatible ? issues.join(" · ") : undefined}
    >
      <button
        type="button"
        className="pf-option-hit"
        disabled={incompatible}
        aria-label={`Seleccionar ${part.name}`}
        onClick={() => onPick(part)}
      >
        <div className="pf-option-thumb">
          <PartThumb
            category={part.category}
            image={part.image}
            accent={part.accent}
            size={40}
            imageUrl={part.imageUrl}
            brand={part.brand}
            store={part.source?.store}
          />
        </div>

        <div className="pf-option-body">
          <div className="pf-option-top">
            <span className="pf-option-name">{part.name}</span>
          </div>
          <div className="pf-option-specs">
            {part.highlights.map((h) => (
              <span key={h} className="pf-chip">
                {h}
              </span>
            ))}
          </div>
          {incompatible && (
            <div className="pf-option-warning">
              ⚠ {issues[0]}
            </div>
          )}
        </div>
      </button>

      <div className="pf-option-side">
        <PartPrice
          value={price}
          label={`Precio de ${part.name}`}
          disabled={incompatible}
          onCommit={onPriceChange}
        />
        <div className="pf-option-status" aria-hidden="true">
          {renderStatus(isSelected, incompatible)}
        </div>
      </div>
    </li>
  );
}

/** Fila de una pieza custom añadida por enlace (reutilizable en builds nuevas). */
function CustomPartRow({
  part,
  price,
  selectedId,
  issues,
  onPick,
  onPriceChange,
}: {
  part: Part;
  price: number;
  selectedId?: string;
  /** Motivos de incompatibilidad con el resto de la build. */
  issues: string[];
  onPick: (part: Part) => void;
  onPriceChange: (price: number) => void;
}) {
  const isSelected = selectedId === part.id;
  const incompatible = issues.length > 0;

  return (
    <li
      className={`pf-option pf-custom-row ${isSelected ? "pf-option-selected" : ""} ${
        incompatible ? "pf-option-disabled" : ""
      }`}
      title={incompatible ? issues.join(" · ") : undefined}
    >
      <button
        type="button"
        className="pf-option-hit"
        disabled={incompatible}
        aria-label={`Seleccionar ${part.name}`}
        onClick={() => onPick(part)}
      >
        <div className="pf-option-thumb">
          <PartThumb
            category={part.category}
            image={part.image}
            accent={part.accent}
            size={40}
            imageUrl={part.imageUrl}
            brand={part.brand}
            store={part.source?.store}
          />
        </div>
        <div className="pf-option-body">
          <div className="pf-option-top">
            <span className="pf-option-name">{part.name}</span>
          </div>
          {part.source && (
            <span className="pf-custom-source">
              {part.source.store} · {part.source.fetchedAt?.slice(0, 10)}
            </span>
          )}
          {incompatible && (
            <div className="pf-option-warning">
              ⚠ {issues[0]}
            </div>
          )}
        </div>
      </button>

      <div className="pf-option-side">
        <PartPrice
          value={price}
          label={`Precio de ${part.name}`}
          disabled={incompatible}
          onCommit={onPriceChange}
        />
        <div className="pf-option-side-foot">
          <span className="pf-option-status" aria-hidden="true">
            {renderStatus(isSelected, incompatible)}
          </span>
        </div>
      </div>
    </li>
  );
}