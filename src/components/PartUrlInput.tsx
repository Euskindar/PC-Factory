import { useId, useState } from "react";
import type { PartCategory } from "../types";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "../types";
import { fetchProductDraft } from "../data/productUrl/fetch";
import { parsePrice } from "../data/productUrl/price";
import { draftToPart } from "../data/productUrl/toPart";
import { urlFormState } from "../data/productUrl/formState";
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
  const parsed = parsePrice(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

export function PartUrlInput() {
  const addCustomPart = useBuildStore((s: BuildState) => s.addCustomPart);
  const uid = useId();

  const [url, setUrl] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** `true` cuando el formulario manual está abierto. */
  const [manual, setManual] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  // El presupuesto es en euros. Si la tienda publica otra divisa se avisa,
  // pero el importe se guarda en €: la app no convierte moneda.
  const foreignCurrency =
    draft?.currency && draft.currency !== "EUR" ? draft.currency : undefined;
  const [category, setCategory] = useState<PartCategory>("gpu");

  const showForm = manual || draft !== null;
  const priceValue = toPrice(price);
  const valid = name.trim().length > 0 && priceValue !== null;

  function seedFrom(d: ProductDraft) {
    setName(d.title);
    setPrice(d.price !== null ? String(d.price) : "");
    setCategory(d.category ?? "gpu");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const target = url.trim();
    if (!target || loading) return;

    setLoading(true);
    setError(null);
    setAdded(null);
    setDraft(null);
    setManual(false);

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

    // Error: el formulario sigue disponible. Si la página se leyó pero sin
    // precio, se reaprovechan nombre e imagen para no reescribirlos.
    setManual(true);
    setError(outcome.message);
    if (outcome.draft) {
      setDraft(outcome.draft);
      seedFrom(outcome.draft);
      remember(target, outcome.draft);
    } else {
      setName("");
      setPrice("");
      setCategory("gpu");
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
    if (!valid || priceValue === null) return;

    const base: ProductDraft = draft ?? {
      url: url.trim(),
      store: hostnameOf(url.trim()),
      title: "",
      price: null,
      candidates: [],
    };

    addCustomPart(
      draftToPart(base, {
        name: name.trim(),
        price: priceValue,
        category,
      }),
    );

    setAdded("Añadido a " + CATEGORY_LABELS[category].toLowerCase());
    setDraft(null);
    setManual(false);
    setError(null);
    setUrl("");
    setName("");
    setPrice("");
  }

  function handleCancel() {
    setDraft(null);
    setManual(false);
    setError(null);
    setUrl("");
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

  // Con la ficha leída, el nombre y la categoría no se tocan. El precio solo
  // se confirma a mano cuando no se pudo obtener del enlace.
  const form = urlFormState(draft);

  return (
    <section className="pf-url" aria-label="Añadir un componente por enlace">
      <form className="pf-url-bar" onSubmit={handleSubmit}>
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

      {showForm && (
        <form className="pf-url-card" onSubmit={handleAdd}>
          <div className="pf-url-card-head">
            <div className="pf-url-thumb">
              <PartThumb
                category={category}
                image={draft?.brand?.toLowerCase() ?? ""}
                accent="#8b5cf6"
                size={48}
                imageUrl={preview}
                brand={draft?.brand}
                store={draft?.store ?? hostnameOf(url)}
              />
            </div>
            <div className="pf-url-card-title">
              <span className="pf-url-store">
                {draft ? draft.store : hostnameOf(url)}
              </span>
              <span className="pf-url-badge">specs sin verificar</span>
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
              {form.priceEditable
                ? " Solo falta confirmar el precio."
                : " El precio también viene del enlace."}
            </p>
          )}

          {foreignCurrency && (
            <p className="pf-url-note">
              La tienda publica el precio en {foreignCurrency}. Se guardará el importe que
              confirmes, en euros: revisa que la cifra sea la correcta.
            </p>
          )}

          <div className="pf-url-fields">
            <label className="pf-url-field pf-url-field-wide">
              <span>Nombre</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre del componente"
                aria-invalid={name.trim().length === 0}
                readOnly={!form.nameEditable}
              />
            </label>

            <label className="pf-url-field">
              <span>Precio</span>
              <input
                type="text"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0,00"
                aria-invalid={priceValue === null}
                readOnly={!form.priceEditable}
              />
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

          {form.priceEditable && alternatives.length > 1 && (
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
              Se añadirá por{" "}
              <strong>{formatMoney(priceValue ?? 0)}</strong>
            </span>
            <div className="pf-url-actions">
              {!valid && (name.length > 0 || price.length > 0) && (
                <span className="pf-url-warn">Nombre y precio &gt; 0</span>
              )}
              <button type="button" className="pf-url-cancel" onClick={handleCancel}>
                Cancelar
              </button>
              <button type="submit" className="pf-url-confirm" disabled={!valid}>
                Añadir a la build
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
