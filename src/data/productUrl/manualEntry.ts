import type { PartCategory } from "../../types";
import { CATEGORY_ORDER } from "../../types";
import { knownStoreHost } from "./stores";

/**
 * Reglas del alta manual de un componente (sin enlace), aisladas aquí para
 * poder testearlas sin montar la UI.
 *
 * El alta manual solo pide tres datos: nombre, precio y categoría. La tienda
 * es opcional y acepta un nombre conocido («Coolmod»), un dominio o el enlace
 * del producto; en ese caso también se guarda como enlace de compra.
 */

export const MANUAL_LIMITS = {
  /** Un nombre de componente real no baja de aquí («i5»). */
  nameMin: 3,
  nameMax: 140,
  storeMax: 120,
  /** Tope de cordura: por encima no es una pieza de PC. */
  priceMax: 100_000,
  urlMax: 2048,
} as const;

const CONTROL_AND_INVISIBLE =
  // eslint-disable-next-line no-control-regex -- quitar controles es el objetivo
  /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

/**
 * Limpia lo que llega de un formulario: quita caracteres de control y
 * marcas invisibles (pueden ocultar texto), colapsa espacios y recorta.
 */
export function cleanText(value: string, max: number): string {
  return value
    .replace(CONTROL_AND_INVISIBLE, " ")
    .replace(/\s{2,}/g, " ")
    .slice(0, max)
    .trim();
}

export interface StoreResolution {
  /** Etiqueta para la ficha: nombre tal cual, host o «Manual». */
  store: string;
  /** Enlace de compra cuando se pegó una URL completa. */
  url?: string;
  /** Host del que sacar el favicon (dominio o tienda conocida). */
  host?: string;
}

/**
 * Interpreta la caja «tienda o enlace»:
 * - URL `http(s)` → host como tienda y la URL como enlace de compra.
 * - Dominio suelto (`coolmod.com`) → host, sin inventar enlace.
 * - Nombre (`Coolmod`) → se conserva como etiqueta y se busca su icono.
 */
export function resolveStoreInput(raw: string): StoreResolution {
  const value = cleanText(raw, MANUAL_LIMITS.storeMax);
  if (!value) return { store: "Manual" };

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const host = url.hostname.replace(/^www\./, "").toLowerCase();
      return { store: host, url: url.toString(), host };
    } catch {
      return { store: value, host: knownStoreHost(value) };
    }
  }

  if (HOST.test(value)) {
    const host = value.replace(/^www\./, "").toLowerCase();
    return { store: host, host };
  }

  return { store: value, host: knownStoreHost(value) };
}

/** Mensaje de error de la caja de tienda, o `undefined` si es válida. */
export function validateStoreInput(raw: string): string | undefined {
  if (!raw.trim()) return undefined; // opcional
  if (raw.trim().length > MANUAL_LIMITS.storeMax) {
    return `Como máximo ${MANUAL_LIMITS.storeMax} caracteres.`;
  }
  if (SCHEME.test(raw.trim()) && !/^https?:\/\//i.test(raw.trim())) {
    return "Usa un enlace http(s) o el nombre de la tienda.";
  }
  if (/^https?:\/\//i.test(raw.trim())) {
    try {
      const url = new URL(raw.trim());
      if (!url.hostname.includes(".")) return "El enlace de la tienda no es válido.";
    } catch {
      return "El enlace de la tienda no es válido.";
    }
  }
  return undefined;
}

/** Mensaje de error del nombre, o `undefined` si es válido. */
export function validateName(raw: string): string | undefined {
  const name = cleanText(raw, MANUAL_LIMITS.nameMax + 1);
  if (!name) return "Escribe el nombre del componente.";
  if (raw.trim().length > MANUAL_LIMITS.nameMax) {
    return `Como máximo ${MANUAL_LIMITS.nameMax} caracteres.`;
  }
  if (name.length < MANUAL_LIMITS.nameMin) {
    return `Al menos ${MANUAL_LIMITS.nameMin} caracteres.`;
  }
  if (!/[\p{L}\p{N}]/u.test(name)) return "El nombre no parece un componente.";
  return undefined;
}

/** Mensaje de error del precio, o `undefined` si es válido. */
export function validatePrice(value: number | null): string | undefined {
  if (value === null) return "Escribe un precio.";
  if (!Number.isFinite(value) || value <= 0) return "El precio debe ser mayor que 0.";
  if (value > MANUAL_LIMITS.priceMax) {
    return `Como máximo ${MANUAL_LIMITS.priceMax.toLocaleString("es-ES")} €.`;
  }
  return undefined;
}

export interface ManualEntryInput {
  name: string;
  price: number | null;
  category: PartCategory;
  /** Nombre de tienda, dominio o enlace del producto. */
  store?: string;
}

export interface ManualEntryValues {
  name: string;
  price: number;
  category: PartCategory;
  store: string;
  /** Enlace de compra (vacío si no se pegó una URL). */
  url: string;
}

export interface ManualEntryErrors {
  name?: string;
  price?: string;
  store?: string;
}

export interface ManualEntryResult {
  ok: boolean;
  values: ManualEntryValues;
  errors: ManualEntryErrors;
}

/**
 * Valida el alta manual completa. Nombre, precio y categoría son
 * obligatorios; la tienda es opcional pero, si se escribe, debe ser un
 * nombre corto coherente o un enlace http(s).
 */
export function validateManualEntry(input: ManualEntryInput): ManualEntryResult {
  const name = cleanText(input.name, MANUAL_LIMITS.nameMax);
  const category = CATEGORY_ORDER.includes(input.category) ? input.category : "gpu";
  const resolution = resolveStoreInput(input.store ?? "");
  const price = input.price ?? 0;

  const errors: ManualEntryErrors = {
    name: validateName(input.name),
    price: validatePrice(input.price),
    store: validateStoreInput(input.store ?? ""),
  };

  return {
    ok: !errors.name && !errors.price && !errors.store,
    values: {
      name,
      price,
      category,
      store: resolution.store,
      url: resolution.url ?? "",
    },
    errors,
  };
}

/**
 * Normaliza el enlace que se pega en la barra superior. Acepta dominios sin
 * esquema (`www.tienda.es/producto`) y exige http(s) con host real.
 */
export function normalizeHttpUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > MANUAL_LIMITS.urlMax) return null;

  const candidate = SCHEME.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}
