import { useId, useState } from "react";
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

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Acepta "1.699,95", "1,699.95" y "1699.95". Reutiliza el mismo parser que
 * la extracción para que el formulario no tenga reglas propias.
 */
function toPrice(value: string): number | null {
  return parsePrice(value);
}

export function PartUrlInput() {
  const addCustomPart = useBuildStore((s: BuildState) => s.addCustomPart);
  const uid = useId();

  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** El alta manual vive en un desplegable cerrado por defecto. */
  const [manualOpen, setManualOpen] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  const [store, setStore] = useState("");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState<PartCategory>("gpu");
  /** El usuario ya intentó añadir: mostrar los errores pendientes. */
  const [attempted, setAttempted] = useState(false);
  /** Favicon que falló, por URL, para no repetir la petición rota. */
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  // El presupuesto es en euros. Si la tienda publica otra divisa se avisa,
  // pero el importe se guarda en €: la app no convierte moneda.
  const foreignCurrency =
    draft?.currency && draft.currency !== "EUR" ? draft.currency : undefined;

  const priceValue = toPrice(price);
  const storeResolution = resolveStoreInput(store);
  const storeLogo = storeResolution.host ? storeLogoUrl(storeResolution.host) : undefined;
  const showStoreLogo = storeLogo !== undefined && failedLogo !== storeLogo;

  const nameIssue = validateName(name);
  const priceIssue = price.trim() ? validatePrice(priceValue) : "Escribe un precio.";
  const storeIssue = validateStoreInput(store);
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
    setUrl("");
    setName("");
    setPrice("");
    setStore("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const target = normalizeHttpUrl(url);
    if (!target || loading) {
      if (!target) setError("Pega un enlace http(s) válido de la tienda.");
      return;
    }

    setLoading(true);
    setError(null);
    setAdded(null);
    setAttempted(false);
    setDraft(null);
    setManualOpen(false);

    // Comprobar caché de 24 h antes de salir a la red.
    const cachedEntry = useBuildStore.getState().getCachedUrl(target);
    if (cachedEntry) {
      setLoading(false);
      const cachedDraft: ProductDraft = {
        url: target,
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

    const outcome = await fetchProductDraft(target);
    setLoading(false);

    if (outcome.status === "ok") {
      setDraft(outcome.draft);
      seedFrom(outcome.draft);
      // Guardar en caché de 24 h. También las lecturas sin precio: nombre,
      // imagen y categoría siguen siendo válidos y evitan teclearlos otra vez.
      remember(target, outcome.draft);
      return;
    }

    // Error: si hay algo leído, la tarjeta lo reaprovecha; si no, se abre el
    // alta manual con la tienda ya puesta para no empezar de cero.
    setError(outcome.message);
    if (outcome.draft) {
      setDraft(outcome.draft);
      seedFrom(outcome.draft);
      remember(target, outcome.draft);
    } else {
      setManualOpen(true);
      setStore(hostnameOf(target));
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
      // Con ficha, la tienda la pone el enlace; en manual, la caja de tienda.
      store: draft ? draft.store : store,
    });

    if (!result.ok) {
      setAttempted(true);
      return;
    }
    const values = result.values;
    const base: ProductDraft = draft
      ? {
          ...draft,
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

  const preview = draft?.imageUrl;

  // Alternativas de precio del mismo producto: el precio tachado o el PVP
  // pueden interesar, pero un accesorio o una cuota (28 € en una tarjeta de
  // 1.699 €) solo confunde. Se descarta lo que no llega a la mitad.
  const alternatives = draft
    ? draft.price !== null
      ? draft.candidates.filter((c) => c.value >= draft.price! / 2)
      : draft.candidates
    : [];

  // Con la ficha leída, el nombre y la categoría no se tocan. El precio
  // siempre se puede ajustar.
  const form = urlFormState(draft);
  const draftBadge = draft && hasProductTitle(draft) ? "specs sin verificar" : "datos a mano";
  const storeLabel = draft ? draft.store : storeResolution.store;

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
      <form className="pf-url-bar" onSubmit={handleSubmit} noValidate>
        <span className="pf-url-head">
          <span className="pf-url-icon" aria-hidden="true">
            🔗
          </span>
          <label className="pf-url-label" htmlFor={`${uid}-url`}>
            Añadir componente por enlace
          </label>
        </span>
        <input
          id={`${uid}-url`}
          className="pf-url-input"
          type="url"
          inputMode="url"
          placeholder="https://www.tienda.es/producto…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={loading}
          maxLength={MANUAL_LIMITS.urlMax}
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="submit"
          className="pf-url-submit"
          disabled={loading || url.trim().length === 0}
        >
          {loading ? "Leyendo…" : "Añadir"}
        </button>
      </form>

      <p className="pf-url-hint" aria-live="polite">
        {loading
          ? "Leyendo la tienda… puede tardar hasta 30 s si el sitio responde lento."
          : added ??
            "Pegamos el nombre, el precio y la imagen de la página. Siempre podrás corregirlos antes de añadirlo."}
      </p>

      {draft ? (
        <form className="pf-url-card" onSubmit={handleAdd} noValidate>
          <div className="pf-url-card-head">
            <div className="pf-url-thumb">
              <PartThumb
                category={category}
                image={draft.brand?.toLowerCase() ?? ""}
                accent="#8b5cf6"
                size={48}
                imageUrl={preview}
                brand={draft.brand}
                store={draft.store}
              />
            </div>
            <div className="pf-url-card-title">
              <span className="pf-url-store">{storeLabel}</span>
              <span className="pf-url-badge">{draftBadge}</span>
            </div>
            <button
              type="button"
              className="pf-url-close"
              aria-label="Cerrar"
              onClick={handleCancel}
            >
              ×
            </button>
          </div>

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
              <button type="button" className="pf-url-cancel" onClick={handleCancel}>
                Cancelar
              </button>
              <button type="submit" className="pf-url-confirm">
                Añadir a la build
              </button>
            </div>
          </div>
        </form>
      ) : (
        <details
          className="pf-url-manual"
          open={manualOpen}
          onToggle={(e) => setManualOpen(e.currentTarget.open)}
        >
          <summary className="pf-url-manual-head">
            <span className="pf-url-manual-chevron" aria-hidden="true">
              ›
            </span>
            ¿Sin enlace? Añade el componente a mano
          </summary>

          <form className="pf-url-card pf-url-manual-card" onSubmit={handleAdd} noValidate>
            <p className="pf-url-manual-note">
              Solo hacen falta nombre, precio y categoría. La tienda es opcional: escribe su
              nombre o pega el enlace del producto.
            </p>

            {error && (
              <p className="pf-url-error" role="alert">
                {error}
              </p>
            )}

            <div className="pf-url-store-row">
              <label className="pf-url-field">
                <span>Tienda o enlace (opcional)</span>
                <input
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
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
            </div>

            {fields}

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
      )}
    </section>
  );
}