import { useState } from "react";
import type { PartCategory } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { fetchProductDraft } from "../data/productUrl/fetch";
import { parsePrice } from "../data/productUrl/price";
import { draftToPart } from "../data/productUrl/toPart";
import { hasProductTitle, urlFormState } from "../data/productUrl/formState";
import {
  MANUAL_LIMITS,
  cleanText,
  normalizeHttpUrl,
  resolveStoreInput,
  storeLogoUrl,
  validateManualEntry,
  validateName,
  validatePrice,
  validateStoreInput,
} from "../data/productUrl";
import type { ProductDraft } from "../data/productUrl/types";
import { formatMoney } from "../data/money";
import { useBuildStore } from "../store/useBuildStore";
import type { BuildState } from "../store/useBuildStore";
import { PartThumb } from "./PartThumb";

/**
 * Acepta "1.699,95", "1,699.95" y "1699.95". Reutiliza el mismo parser que
 * la extracción para que el formulario no tenga reglas propias.
 */
function toPrice(value: string): number | null {
  return parsePrice(value);
}

/** Un enlace con ruta o parámetros es una ficha; un dominio suelto, una tienda. */
function looksLikeProduct(link: string): boolean {
  try {
    const url = new URL(link);
    return url.pathname.replace(/\/+$/, "") !== "" || url.search !== "";
  } catch {
    return false;
  }
}

export function PartUrlInput() {
  const addCustomPart = useBuildStore((s: BuildState) => s.addCustomPart);

  /** Caja única: nombre de tienda, dominio o enlace del producto. */
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** El alta vive en un desplegable cerrado por defecto. */
  const [manualOpen, setManualOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState<PartCategory>("gpu");
  /** El usuario ya intentó añadir: mostrar los errores pendientes. */
  const [attempted, setAttempted] = useState(false);
  /** Favicon que falló, por URL, para no repetir la petición rota. */
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  const link = normalizeHttpUrl(source);
  // Lo leído solo cuenta mientras la caja siga apuntando a ese enlace.
  const activeDraft = draft && link === draft.url ? draft : null;

  // El presupuesto es en euros. Si la tienda publica otra divisa se avisa,
  // pero el importe se guarda en €: la app no convierte moneda.
  const foreignCurrency =
    activeDraft?.currency && activeDraft.currency !== "EUR" ? activeDraft.currency : undefined;

  const priceValue = toPrice(price);
  const storeResolution = resolveStoreInput(source);
  const storeLogo = storeResolution.host ? storeLogoUrl(storeResolution.host) : undefined;
  const showStoreLogo = storeLogo !== undefined && failedLogo !== storeLogo;
  const canRead = link !== null && looksLikeProduct(link);

  const nameIssue = validateName(name);
  const priceIssue = price.trim() ? validatePrice(priceValue) : "Escribe un precio.";
  const storeIssue = validateStoreInput(source);
  const canSubmit = !nameIssue && !priceIssue && !storeIssue;

  const showNameIssue = attempted && nameIssue;
  const showPriceIssue = attempted && priceIssue;
  const showStoreIssue = attempted && storeIssue;

  function seedFrom(d: ProductDraft) {
    // El título de relleno (el dominio de la tienda) no es un nombre: se deja
    // vacío para que el usuario lo escriba.
    setName(hasProductTitle(d) ? cleanText(d.title, MANUAL_LIMITS.nameMax) : "");
    setPrice(d.price !== null ? String(d.price) : "");
    setCategory(d.category ?? "gpu");
  }

  function resetForm() {
    setDraft(null);
    setManualOpen(false);
    setError(null);
    setAttempted(false);
    setSource("");
    setName("");
    setPrice("");
  }

  /** Lee el enlace de la caja y prerrellena nombre, precio y categoría. */
  async function handleRead() {
    if (!link || loading) return;
    if (!canRead) return;

    setLoading(true);
    setError(null);
    setAdded(null);
    setAttempted(false);

    // Comprobar caché de 24 h antes de salir a la red.
    const cachedEntry = useBuildStore.getState().getCachedUrl(link);
    if (cachedEntry) {
      setLoading(false);
      const cachedDraft: ProductDraft = {
        url: link,
        store: cachedEntry.store,
        title: cachedEntry.title,
        price: cachedEntry.price,
        currency: cachedEntry.currency,
        imageUrl: cachedEntry.imageUrl,
        category: cachedEntry.category,
        // Una lectura sin precio también se recuerda: al reintentar, el
        // usuario solo tiene que escribir el importe.
        candidates:
          cachedEntry.price !== null
            ? [
                {
                  value: cachedEntry.price,
                  source: "cache",
                  confidence: "high",
                  raw: cachedEntry.raw,
                },
              ]
            : [],
      };
      setDraft(cachedDraft);
      seedFrom(cachedDraft);
      return;
    }

    const outcome = await fetchProductDraft(link);
    setLoading(false);

    if (outcome.status === "ok") {
      setDraft(outcome.draft);
      seedFrom(outcome.draft);
      // Guardar en caché de 24 h. También las lecturas sin precio: nombre,
      // imagen y categoría siguen siendo válidos y evitan teclearlos otra vez.
      remember(link, outcome.draft);
      return;
    }

    // Error: si hay algo leído se reaprovecha; si no, la caja ya guarda el
    // enlace y el usuario rellena los tres campos a mano.
    setError(outcome.message);
    if (outcome.draft) {
      setDraft(outcome.draft);
      seedFrom(outcome.draft);
      remember(link, outcome.draft);
    }
  }

  /**
   * Recuerda lo leído durante 24 h. Se guarda aunque falte el precio: al
   * reintentar el mismo enlace, la ficha aparece prerrellenada y solo queda
   * confirmar el importe a mano.
   */
  function remember(cacheKey: string, d: ProductDraft) {
    if (!d.title) return;
    useBuildStore.getState().cacheUrl(cacheKey, {
      title: d.title,
      price: d.price,
      currency: d.currency ?? "EUR",
      imageUrl: d.imageUrl,
      store: d.store,
      category: d.category ?? "gpu",
      raw: d.priceText ?? "",
    });
  }

  function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    const result = validateManualEntry({
      name,
      price: priceValue,
      category,
      store: source,
    });

    if (!result.ok) {
      setAttempted(true);
      return;
    }
    const values = result.values;
    const base: ProductDraft = activeDraft
      ? {
          ...activeDraft,
          title: values.name,
          price: values.price,
          category: values.category,
        }
      : {
          url: values.url,
          store: values.store,
          title: values.name,
          price: values.price,
          candidates: [],
        };

    addCustomPart(
      draftToPart(base, {
        name: values.name,
        price: values.price,
        category: values.category,
      }),
    );

    setAdded("Añadido a " + CATEGORY_LABELS[values.category].toLowerCase());
    resetForm();
  }

  function handleCancel() {
    resetForm();
  }

  // Alternativas de precio del mismo producto: el precio tachado o el PVP
  // pueden interesar, pero un accesorio o una cuota (28 € en una tarjeta de
  // 1.699 €) solo confunde. Se descarta lo que no llega a la mitad.
  const alternatives = activeDraft
    ? activeDraft.price !== null
      ? activeDraft.candidates.filter((c) => c.value >= activeDraft.price! / 2)
      : activeDraft.candidates
    : [];

  // Con la ficha leída, el nombre y la categoría no se tocan. El precio
  // siempre se puede ajustar.
  const form = urlFormState(activeDraft);
  const draftBadge =
    activeDraft && hasProductTitle(activeDraft) ? "leído del enlace" : "datos a mano";

  const fields = (
    <div className="pf-url-fields">
      <label className="pf-url-field pf-url-field-wide">
        <span>Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre del componente"
          maxLength={MANUAL_LIMITS.nameMax}
          autoComplete="off"
          aria-invalid={Boolean(showNameIssue)}
          readOnly={!form.nameEditable}
        />
        {showNameIssue && <em className="pf-url-field-error">{nameIssue}</em>}
      </label>

      <label className="pf-url-field">
        <span>Precio</span>
        <input
          type="text"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0,00"
          maxLength={12}
          autoComplete="off"
          aria-invalid={Boolean(showPriceIssue)}
        />
        {showPriceIssue && <em className="pf-url-field-error">{priceIssue}</em>}
      </label>

      <label className="pf-url-field">
        <span>Categoría</span>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as PartCategory)}
          disabled={!form.categoryEditable}
        >
          {CATEGORY_ORDER.map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <section className="pf-url" aria-label="Añadir un componente">
      <details
        className="pf-url-manual"
        open={manualOpen}
        onToggle={(e) => setManualOpen(e.currentTarget.open)}
      >
        <summary className="pf-url-manual-head">
          <span className="pf-url-manual-chevron" aria-hidden="true">
            ›
          </span>
          ¿No está en la lista? Añade el componente que quieras
        </summary>

        <form className="pf-url-card pf-url-manual-card" onSubmit={handleAdd} noValidate>
          <p className="pf-url-manual-note">
            Nombre, precio y categoría. Si pegas el enlace de la tienda, lo leemos y rellenamos los
            datos por ti.
          </p>

          {activeDraft && (
            <div className="pf-url-card-head">
              <div className="pf-url-thumb">
                <PartThumb
                  category={category}
                  image={activeDraft.brand?.toLowerCase() ?? ""}
                  accent="#8b5cf6"
                  size={44}
                  imageUrl={activeDraft.imageUrl}
                  brand={activeDraft.brand}
                  store={activeDraft.store}
                />
              </div>
              <div className="pf-url-card-title">
                <span className="pf-url-store">{activeDraft.store}</span>
                <span className="pf-url-badge">{draftBadge}</span>
              </div>
            </div>
          )}

          {error && (
            <p className="pf-url-error" role="alert">
              {error}
            </p>
          )}

          {!form.nameEditable && (
            <p className="pf-url-lock" role="status">
              Datos leídos de la tienda: nombre y categoría fijados.
              {form.priceFromLink
                ? " El precio viene del enlace, pero puedes ajustarlo."
                : " Solo falta confirmar el precio."}
            </p>
          )}

          {foreignCurrency && (
            <p className="pf-url-note">
              La tienda publica el precio en {foreignCurrency}. Se guardará el importe que
              confirmes, en euros: revisa que la cifra sea la correcta.
            </p>
          )}

          <div className="pf-url-store-row">
            <label className="pf-url-field">
              <span>Tienda o enlace (opcional)</span>
              <input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canRead) {
                    e.preventDefault();
                    void handleRead();
                  }
                }}
                placeholder="Coolmod, https://…"
                maxLength={MANUAL_LIMITS.storeMax}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(showStoreIssue)}
              />
              {showStoreIssue && <em className="pf-url-field-error">{storeIssue}</em>}
            </label>
            {showStoreLogo && (
              <img
                className="pf-url-store-logo"
                src={storeLogo}
                alt=""
                aria-hidden="true"
                width={34}
                height={34}
                loading="lazy"
                onError={() => setFailedLogo(storeLogo)}
              />
            )}
            {canRead && (
              <button
                type="button"
                className="pf-url-read"
                onClick={() => void handleRead()}
                disabled={loading}
              >
                {loading ? "Leyendo…" : "Leer enlace"}
              </button>
            )}
          </div>

          {fields}
          {alternatives.length > 1 && (
            <div className="pf-url-candidates">
              <span className="pf-url-candidates-label">Precios encontrados</span>
              <div className="pf-url-chips">
                {alternatives.slice(0, 4).map((candidate) => {
                  const selected = priceValue === candidate.value;
                  return (
                    <button
                      key={`${candidate.value}-${candidate.source}`}
                      type="button"
                      className={`pf-url-chip ${selected ? "on" : ""}`}
                      title={`${candidate.source} · confianza ${candidate.confidence}`}
                      onClick={() => {
                        setPrice(String(candidate.value));
                      }}
                    >
                      {formatMoney(candidate.value)}
                      <span className="pf-url-chip-source">{candidate.source}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pf-url-card-foot">
            <span className="pf-url-preview">
              Se añadirá por <strong>{formatMoney(priceValue ?? 0)}</strong>
            </span>
            <div className="pf-url-actions">
              {!canSubmit && (name.length > 0 || price.length > 0) && (
                <span className="pf-url-warn">Revisa los datos marcados</span>
              )}
              <button type="button" className="pf-url-cancel" onClick={handleCancel}>
                Cancelar
              </button>
              <button type="submit" className="pf-url-confirm">
                Añadir a la build
              </button>
            </div>
          </div>
        </form>
      </details>

      {added && (
        <p className="pf-url-hint" role="status">
          {added}
        </p>
      )}
    </section>
  );
}
