import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import type { BuildSelection, Part, PartCategory, StoreId } from "../types";
import { CATEGORY_LABELS } from "../types";
import { getPartRepository } from "../data/repository";
import { getCompatibilityIssues } from "../data/compatibility";
import { formatMoney } from "../data/money";
import {
  effectivePartPrice,
  partReferencePrice,
  priceInfo,
  priceOverrideFor,
  STORES,
} from "../data/storeOffers";
import type { PriceInfo } from "../data/storeOffers";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";
import { PartPrice } from "./PartPrice";
import { PartThumb } from "./PartThumb";
import { PartUrlInput } from "./PartUrlInput";
import { StoreLinks } from "./StoreLinks";

interface PartBoxProps {
  category: PartCategory;
}

/** 2-3 filtros por categoría para acotar las opciones del desplegable. */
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

function storeLabelFor(store: StoreId | undefined): string | undefined {
  return store ? STORES.find((candidate) => candidate.id === store)?.label : undefined;
}

/** Texto visible de procedencia del precio efectivo de la pieza seleccionada. */
function priceOriginLabel(info: PriceInfo): string {
  if (info.origin === "estimated") return "Estimado";
  if (info.origin === "override") return "Ajustado a mano";
  const date = info.checkedAt?.slice(0, 10);
  const datePart = date ? `Revisado el ${date}` : "Oferta verificada";
  const store = storeLabelFor(info.store);
  return store ? `${datePart} · ${store}` : datePart;
}

/**
 * Título del campo de precio de una fila: aclara la procedencia para que un
 * importe ajustado a mano no se confunda con el de la oferta del catálogo.
 */
function priceFieldTitle(part: Part, override: number | undefined): string {
  const info = priceInfo(part, override);
  const base = `Precio de ${part.name}`;
  if (info.origin === "override") {
    return `${base}: ajustado a mano (${formatMoney(
      info.value,
      part.currency,
    )}); referencia ${formatMoney(partReferencePrice(part), part.currency)}`;
  }
  if (info.origin === "estimated") {
    return `${base}: estimado, sin oferta verificada`;
  }
  const store = storeLabelFor(info.store) ?? "tienda";
  const date = info.checkedAt?.slice(0, 10);
  return `${base}: oferta de ${store}${date ? ` revisada el ${date}` : ""}`;
}

export function PartBox({ category }: PartBoxProps) {
  const {
    build,
    openCategory,
    selectPart,
    removePart,
    setOpenCategory,
    priceOverrides,
    setPartPrice,
    customParts,
    catalogVersion,
  } = useBuildStore(
    useShallow((s) => ({
      build: s.build,
      openCategory: s.openCategory,
      selectPart: s.selectPart,
      removePart: s.removePart,
      setOpenCategory: s.setOpenCategory,
      priceOverrides: s.priceOverrides,
      setPartPrice: s.setPartPrice,
      customParts: s.customParts,
      catalogVersion: s.catalogVersion,
    })),
  );

  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  // Referencia al botón de la caja: Escape devuelve el foco aquí.
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  // Referencia al buscador del panel: la tecla `/` lo enfoca.
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Altura real del contenido: el panel anima height, así al filtrar no
  // quedan opciones recortadas ni hueco vacío bajo la lista.
  const [panelHeight, setPanelHeight] = useState(0);
  const panelObserver = useRef<ResizeObserver | null>(null);
  const measurePanel = useCallback((node: HTMLDivElement | null) => {
    panelObserver.current?.disconnect();
    panelObserver.current = null;
    if (!node) return;
    const measure = () => setPanelHeight(node.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    panelObserver.current = observer;
  }, []);

  const selected = build[category];
  const open = openCategory === category;
  const selectedOverride = selected ? priceOverrideFor(priceOverrides, selected.id) : undefined;
  const selectedInfo = selected ? priceInfo(selected, selectedOverride) : undefined;

  // Atajo de mostrador: con un panel abierto, `/` lleva al buscador sin
  // apartar las manos del teclado. Solo hay un panel, así que el listener
  // activo es único; se ignora si ya se está escribiendo en un campo.
  useEffect(() => {
    if (!open) return;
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
  }, [open]);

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

  const resetQuery = () => {
    setQuery("");
    setFilters({});
  };

  return (
    <section
      className={`pf-box ${open ? "pf-box-open" : ""} ${selected ? "pf-box-filled" : ""}`}
      aria-label={CATEGORY_LABELS[category]}
      onKeyDown={(event) => {
        // Escape cierra el panel y devuelve el foco al botón de la caja.
        // Si un widget anidado ya consumió la tecla (p. ej. PartPrice),
        // no cerrar el desplegable.
        if (event.key === "Escape" && open && !event.defaultPrevented) {
          // Con el foco en un campo de texto, los navegadores limpian el
          // input con Escape de forma NO cancelable (defaultPrevented sigue
          // en false): ignorar el evento para no cerrar el desplegable a la
          // vez que se limpia la búsqueda. Con el foco en el toggle o en una
          // fila, Escape sí cierra y devuelve el foco al botón.
          const target = event.target;
          if (
            target instanceof Element &&
            target.closest("input, textarea, select, [contenteditable='true']")
          ) {
            return;
          }
          setOpenCategory(null);
          toggleRef.current?.focus();
        }
      }}
    >
      {/* Cabecera / caja */}
      <div className="pf-box-header">
        <button
          type="button"
          className="pf-box-toggle"
          ref={toggleRef}
          aria-expanded={open}
          aria-controls={`panel-${category}`}
          onClick={() => {
            // Solo limpia al abrir: al cerrar, cambiar los filtros mientras
            // el panel sale hace que la lista parpadee antes de plegarse.
            if (!open) resetQuery();
            setOpenCategory(category);
          }}
        >
          <div className="pf-box-thumb">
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
              <div className="pf-box-thumb-empty" aria-hidden="true">
                <PartThumb category={category} image="" accent="#4a505a" />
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
                <span className="pf-box-main pf-box-pick">
                  Selecciona {CATEGORY_LABELS[category].toLowerCase()}
                </span>
                <span className="pf-box-sub">{compatibleCount} opciones compatibles</span>
              </span>
            )}
          </div>

          <div className="pf-box-meta">
            {selected && selectedInfo ? (
              <span className="pf-box-cost">
                <span className="pf-box-price">
                  {formatMoney(selectedInfo.value, selected.currency)}
                </span>
                <span className={`pf-box-origin pf-box-origin-${selectedInfo.origin}`}>
                  {priceOriginLabel(selectedInfo)}
                </span>
              </span>
            ) : (
              <span className="pf-box-price pf-box-price-empty">—</span>
            )}
            <m.span
              className="pf-box-chevron"
              animate={{ rotate: open ? 180 : 0 }}
              transition={{ duration: 0.25 }}
              aria-hidden="true"
            >
              ▾
            </m.span>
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

      {/* Enlaces de compra y búsqueda de la pieza seleccionada */}
      {selected && <StoreLinks part={selected} />}

      {/* Desplegable */}
      <LazyMotion features={domAnimation}>
        <AnimatePresence initial={false}>
          {open && (
            <m.div
              id={`panel-${category}`}
              key="panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: panelHeight }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="pf-box-panel"
            >
              <div ref={measurePanel}>
                {/* Alta manual de esta categoría, en la cabecera del desplegable */}
                <PartUrlInput category={category} />

                {/* Barra de búsqueda */}
                <div className="pf-box-search">
                  <span className="pf-box-search-icon" aria-hidden="true">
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
                      className="pf-box-search-clear"
                      aria-label="Limpiar búsqueda"
                      onClick={() => setQuery("")}
                    >
                      ×
                    </button>
                  )}
                </div>

                {/* Filtros */}
                {filterOptions.length > 0 && (
                  <div className="pf-box-filters">
                    {filterOptions.map((f) => (
                      <label key={f.key} className="pf-box-filter">
                        <span className="pf-box-filter-label">{f.label}</span>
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
                      {customRows.map(({ part, issues }) => {
                        const override = priceOverrideFor(priceOverrides, part.id);
                        return (
                          <CustomPartRow
                            key={part.id}
                            part={part}
                            issues={issues}
                            price={effectivePartPrice(part, override)}
                            priceTitle={priceFieldTitle(part, override)}
                            selectedId={selected?.id}
                            onPick={selectPart}
                            onPriceChange={(value) => setPartPrice(part, value)}
                          />
                        );
                      })}
                    </ul>
                  </div>
                )}

                <ul className="pf-option-list">
                  {visibleOptions.map(({ part, issues }, i) => {
                    const override = priceOverrideFor(priceOverrides, part.id);
                    return (
                      <Fragment key={part.id}>
                        {i > 0 &&
                          issues.length > 0 &&
                          visibleOptions[i - 1].issues.length === 0 && (
                            <li
                              className="pf-option-divider"
                              role="separator"
                              aria-hidden="true"
                            >
                              Incompatibles con tu build
                            </li>
                          )}
                        <OptionRow
                          part={part}
                          price={effectivePartPrice(part, override)}
                          priceTitle={priceFieldTitle(part, override)}
                          selectedId={selected?.id}
                          issues={issues}
                          onPick={selectPart}
                          onPriceChange={(value) => setPartPrice(part, value)}
                        />
                      </Fragment>
                    );
                  })}
                  {visibleOptions.length === 0 && (
                    <li className="pf-option-empty">
                      <span role="alert">Sin resultados para esta búsqueda/filtros.</span>
                    </li>
                  )}
                </ul>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </LazyMotion>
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
  /** Aclara la procedencia del importe en el campo editable. */
  priceTitle?: string;
  selectedId?: string;
  /** Motivos de incompatibilidad ya calculados por la lista ordenada. */
  issues: string[];
  onPick: (part: Part) => void;
  onPriceChange: (price: number) => void;
}

function OptionRow({
  part,
  price,
  priceTitle,
  selectedId,
  issues,
  onPick,
  onPriceChange,
}: OptionRowProps) {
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
          title={priceTitle}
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
  priceTitle,
  selectedId,
  issues,
  onPick,
  onPriceChange,
}: {
  part: Part;
  price: number;
  /** Aclara la procedencia del importe en el campo editable. */
  priceTitle?: string;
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
          title={priceTitle}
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
