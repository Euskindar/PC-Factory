import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { BuildSelection, Part, PartCategory, StoreId } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { getPartRepository } from "../data/repository";
import { getCompatibilityIssues } from "../data/compatibility";
import { formatMoney } from "../data/money";
import {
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
function priceFieldTitle(part: Part, info: PriceInfo): string {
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
    setOpenCategory,
    priceOverrides,
    setPartPrice,
    customParts,
    catalogVersion,
  } = useBuildStore(
    useShallow((s) => ({
      build: s.build,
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

  // Escape cierra el panel. Se ignora si el foco está en un campo editable:
  // PartPrice cancela su borrador con Escape sin stopPropagation y los
  // navegadores limpian input/textarea con la misma tecla, así que cerrar
  // ahí robaría la edición. Con <select> sí se cierra: el navegador no
  // consume Escape en un select cerrado.
  const handlePickerKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape") return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, [contenteditable]")) {
      return;
    }
    setOpenCategory(null);
    // Al cerrarse el panel se desmonta: el foco vuelve al botón del rail que
    // lo abrió para no perder la posición de teclado.
    document.getElementById(`rail-cat-${category}`)?.focus();
  };

  const selected = build[category];

  // Precio efectivo de la pieza elegida: oferta más barata en su moneda,
  // ajuste manual o precio base, con su procedencia (Fase B de ofertas).
  const selectedOverride = selected ? priceOverrideFor(priceOverrides, selected.id) : undefined;
  const selectedInfo = selected ? priceInfo(selected, selectedOverride) : undefined;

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

  // Piezas custom de la categoría (aún sin filtrar por búsqueda): la cuenta
  // de «compatibles» del encabezado debe sumarlas, porque también son
  // seleccionables.
  const customAll = useMemo(
    () =>
      Object.values(customParts)
        .filter((p) => p.category === category)
        .map((part) => ({ part, issues: getCompatibilityIssues(part, rest) })),
    [category, customParts, rest],
  );

  // Sin filtros: cuenta todas las compatibles con la build, catálogo y
  // piezas por enlace por igual — ambas fuentes son seleccionables.
  const compatibleCount = useMemo(
    () =>
      sortedOptions.filter((o) => o.issues.length === 0).length +
      customAll.filter((c) => c.issues.length === 0).length,
    [sortedOptions, customAll],
  );

  const filtersDef = useMemo(() => FILTERS[category] ?? [], [category]);
  // El filtrado se recalcula con el valor aplazado para no recalcular la
  // lista filtrada en el render urgente.
  const deferredQuery = useDeferredValue(query);
  const q = deferredQuery.trim().toLowerCase();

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

  // Piezas custom: solo sometidas a la búsqueda por texto, nunca a los
  // filtros del catálogo.
  const customRows = useMemo(
    () => customAll.filter(({ part }) => matchesText(part)),
    [customAll, matchesText],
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
    <section
      id="pf-picker-panel"
      className="pf-picker"
      aria-label={CATEGORY_LABELS[category]}
      onKeyDown={handlePickerKeyDown}
    >
      <header className="pf-picker-head">
        <div className="pf-picker-current">
          <span className="pf-picker-thumb" aria-hidden="true">
            {selected ? (
              <PartThumb
                category={category}
                image={selected.image}
                accent={selected.accent}
                size={44}
                imageUrl={selected.imageUrl}
                brand={selected.brand}
                store={selected.source?.store}
              />
            ) : (
              <span className="pf-picker-thumb-empty">
                <PartThumb category={category} image="" accent="#4a505a" size={44} />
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
              <span className="pf-picker-price-wrap">
                <span className="pf-picker-price">
                  {formatMoney(selectedInfo?.value ?? selected.price, selected.currency)}
                </span>
                {selectedInfo && (
                  <span className={`pf-picker-origin pf-picker-origin-${selectedInfo.origin}`}>
                    {priceOriginLabel(selectedInfo)}
                  </span>
                )}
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

      {selected && <StoreLinks part={selected} />}

      <div className="pf-picker-body">
        <PartUrlInput category={category} />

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

        {customRows.length > 0 && (
          <div className="pf-custom-group">
            <span className="pf-custom-group-label">Añadidos por enlace</span>
            <ul className="pf-custom-list">
              {customRows.map(({ part, issues }) => {
                const info = priceInfo(part, priceOverrideFor(priceOverrides, part.id));
                return (
                  <CustomPartRow
                    key={part.id}
                    part={part}
                    issues={issues}
                    price={info.value}
                    priceTitle={priceFieldTitle(part, info)}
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
            const info = priceInfo(part, priceOverrideFor(priceOverrides, part.id));
            return (
              <Fragment key={part.id}>
                {i > 0 && issues.length > 0 && visibleOptions[i - 1].issues.length === 0 && (
                  <li className="pf-option-divider">Incompatibles con tu build</li>
                )}
                <OptionRow
                  part={part}
                  price={info.value}
                  priceTitle={priceFieldTitle(part, info)}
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
  /** Precio efectivo: override manual > oferta más barata en divisa > precio base. */
  price: number;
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
        aria-label={
          incompatible
            ? `Seleccionar ${part.name}, incompatible: ${issues[0]}`
            : `Seleccionar ${part.name}`
        }
        aria-pressed={isSelected}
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

/** Fila de pieza custom del grupo «Añadidos por enlace», par de OptionRow. */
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
  priceTitle?: string;
  selectedId?: string;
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
        aria-label={
          incompatible
            ? `Seleccionar ${part.name}, incompatible: ${issues[0]}`
            : `Seleccionar ${part.name}`
        }
        aria-pressed={isSelected}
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
