import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import type { PartCategory } from "../types";
import { CATEGORY_LABELS } from "../types";
import { fetchProductDraft } from "../data/productUrl/fetch";
import { parsePrice } from "../data/productUrl/price";
import { draftToPart } from "../data/productUrl/toPart";
import { hasProductTitle } from "../data/productUrl/formState";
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

export function PartUrlInput({ category }: { category: PartCategory }) {
  const addCustomPart = useBuildStore((s: BuildState) => s.addCustomPart);

  /** Caja única: nombre de tienda, dominio o enlace del producto. */
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  /** Resultado de la última lectura: marca el badge «leído del enlace». */
  const [readStatus, setReadStatus] = useState<"idle" | "ok" | "error">("idle");
  /** El alta vive en un desplegable cerrado por defecto. */
  const [manualOpen, setManualOpen] = useState(false);
  // Altura real del formulario: el panel anima height, así al leer un
  // enlace o cambiar los campos el contenido no queda recortado (igual
  // que el panel del CategoryPicker).
  const [cardHeight, setCardHeight] = useState(0);
  const cardObserver = useRef<ResizeObserver | null>(null);
  const measureCard = useCallback((node: HTMLFormElement | null) => {
    cardObserver.current?.disconnect();
    cardObserver.current = null;
    if (!node) return;
    const measure = () => setCardHeight(node.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    cardObserver.current = observer;
  }, []);
  const [added, setAdded] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  /** El usuario ya intentó añadir: mostrar los errores pendientes. */
  const [attempted, setAttempted] = useState(false);
  /** Favicon que falló, por URL, para no repetir la petición rota. */
  const [failedLogo, setFailedLogo] = useState<string | null>(null);

  /** Lectura en curso: se cancela al resetear el formulario o desmontar. */
  const abortRef = useRef<AbortController | null>(null);
  /** Token de la última lectura lanzada: solo su resultado se aplica. */
  const readIdRef = useRef(0);

  const link = normalizeHttpUrl(source);
  // El enlace vigente, legible desde el callback asíncrono sin depender de
  // closures. Al cambiar la caja se aborta cualquier lectura en curso: una
  // respuesta obsoleta no debe pisar lo que el usuario escribió (OCR #15).
  // El cleanup también cubre el desmontaje.
  const linkRef = useRef(link);
  useEffect(() => {
    linkRef.current = link;
    return () => abortRef.current?.abort();
  }, [link]);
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
  }

  function resetForm() {
    abortRef.current?.abort();
    setLoading(false);
    setReadStatus("idle");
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

    const readId = ++readIdRef.current;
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
      setReadStatus("ok");
      setDraft(cachedDraft);
      seedFrom(cachedDraft);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const outcome = await fetchProductDraft(link, controller.signal);
    // Si se lanzó una lectura más reciente, este resultado es obsoleto: no
    // se toca el formulario (la lectura nueva es dueña de `loading`).
    if (readId !== readIdRef.current) return;
    // Cancelada (cambió la caja, se reseteó el formulario o se desmontó):
    // no se prerrellena nada, pero `loading` se libera para que el usuario
    // pueda leer el enlace nuevo.
    if (controller.signal.aborted) {
      setLoading(false);
      return;
    }
    setLoading(false);
    // La caja ya no apunta al enlace que se leyó (el usuario lo editó
    // mientras leía): el resultado es obsoleto y no pisa lo que escribió.
    if (linkRef.current !== link) return;

    if (outcome.status === "ok") {
      setReadStatus("ok");
      setDraft(outcome.draft);
      seedFrom(outcome.draft);
      // Guardar en caché de 24 h. También las lecturas sin precio: nombre,
      // imagen y categoría siguen siendo válidos y evitan teclearlos otra vez.
      remember(link, outcome.draft);
      return;
    }

    // Error: si hay algo leído se reaprovecha; si no, la caja ya guarda el
    // enlace y el usuario rellena los tres campos a mano.
    setReadStatus("error");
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

    setAdded("Añadido a " + CATEGORY_LABELS[category].toLowerCase());
    resetForm();
  }

  function handleCancel() {
    resetForm();
  }

  // La lectura solo prerrellena: cualquier dato se puede corregir después.
  const draftBadge =
    activeDraft && readStatus === "ok" && hasProductTitle(activeDraft)
      ? "leído del enlace"
      : "datos a mano";

  const fields = (
    <div className="pf-url-fields">
      <label className="pf-url-field">
        <span>Nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nombre del componente"
          maxLength={MANUAL_LIMITS.nameMax}
          autoComplete="off"
          aria-invalid={Boolean(showNameIssue)}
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
    </div>
  );

  return (
    <section
      className="pf-url"
      aria-label={`Añadir ${CATEGORY_LABELS[category].toLowerCase()} que no esté en la lista`}
    >
      <LazyMotion features={domAnimation}>
        <div className="pf-url-manual">
          <button
            type="button"
            className="pf-url-manual-head"
            aria-expanded={manualOpen}
            onClick={() => setManualOpen((open) => !open)}
          >
            <m.span
              className="pf-url-manual-chevron"
              animate={{ rotate: manualOpen ? 90 : 0 }}
              transition={{ duration: 0.25 }}
              aria-hidden="true"
            >
              ›
            </m.span>
            {/* Al abrir, el texto se desvanece: la flecha queda como único
                indicador de estado y el formulario se lee sin ruido. */}
            <m.span
              className="pf-url-manual-head-label"
              animate={{ opacity: manualOpen ? 0 : 1 }}
              transition={{ duration: 0.25 }}
            >
              ¿No está en la lista? Añade el componente que quieras
            </m.span>
          </button>

          <AnimatePresence initial={false}>
            {manualOpen && (
              <m.div
                key="manual"
                className="pf-url-manual-anim"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: cardHeight }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <form
                  ref={measureCard}
                  className="pf-url-card pf-url-manual-card"
                  onSubmit={handleAdd}
                  noValidate
                >
                  {activeDraft && (
                    <div className="pf-url-card-head">
                      <div className="pf-url-thumb">
                        <PartThumb
                          category={category}
                          image={activeDraft.brand?.toLowerCase() ?? ""}
                          accent="#f2a33c"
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
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </LazyMotion>

      {added && (
        <p className="pf-url-hint" role="status">
          {added}
        </p>
      )}
    </section>
  );
}
