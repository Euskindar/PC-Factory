import type { BuildSelection } from "../types";
import { ASSEMBLY_SERVICE, CATEGORY_ORDER } from "../types";

/**
 * La app trabaja en euros. Las piezas del catálogo no llevan `currency`
 * para no repetir el mismo valor en 200 objetos; se asume esta.
 */
export const DEFAULT_CURRENCY = "EUR";

// En español Intl no agrupa los números de 4 cifras por defecto
// (1699,95); en una tienda se escribe 1.699,95. "always" lo fuerza.
const NUMBER_ES = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
  useGrouping: "always",
});

// Memoización: crear un Intl.NumberFormat es caro y las divisas se repiten
// entre llamadas, así que se cachea uno por moneda. Las que Intl rechaza se
// anotan para no reintentar el throw en cada vez.
const CURRENCY_FORMATTERS = new Map<string, Intl.NumberFormat>();
const UNSUPPORTED_CURRENCIES = new Set<string>();

function getCurrencyFormatter(currency: string): Intl.NumberFormat | null {
  const cached = CURRENCY_FORMATTERS.get(currency);
  if (cached) return cached;
  if (UNSUPPORTED_CURRENCIES.has(currency)) return null;
  try {
    const formatter = new Intl.NumberFormat("es-ES", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
      useGrouping: "always",
    });
    CURRENCY_FORMATTERS.set(currency, formatter);
    return formatter;
  } catch {
    // Código ISO desconocido: mejor mostrar el número con su código que fallar.
    UNSUPPORTED_CURRENCIES.add(currency);
    return null;
  }
}

/**
 * Formatea un importe en su moneda.
 *
 * - EUR (el caso normal): `1.699,95 €` con espacio normal, no NBSP, para
 *   que jsPDF y los tests no tengan sorpresas.
 * - Cualquier otra divisa detectada en una tienda extranjera se pinta con
 *   su código (`338,76 US$`) porque **no se convierte nada**: inventar un
 *   tipo de cambio sería peor que mostrar la moneda real.
 */
export function formatMoney(amount: number, currency: string = DEFAULT_CURRENCY): string {
  if (currency === DEFAULT_CURRENCY) return NUMBER_ES.format(amount) + " €";
  const formatter = getCurrencyFormatter(currency);
  if (!formatter) return NUMBER_ES.format(amount) + " " + currency;
  return formatter.format(amount);
}

/** Importe sin símbolo de moneda, listo para editar en un campo ("1.699,95"). */
export function formatPriceValue(amount: number): string {
  return NUMBER_ES.format(amount);
}

/**
 * Redondea a céntimos (2 decimales). Fuente de verdad única de los importes:
 * el campo editable de precio, el store y el ajuste de IVA de la extracción
 * de fichas la comparten, así el valor que se emite, se persiste y se
 * muestra es el mismo (el formateador escondería decimales de más, pero
 * nunca deben entrar en el estado).
 *
 * El producto por 100 en binario puede quedar una ULP por debajo de la
 * frontera de medio céntimo (p. ej. 1.005 * 100 = 100.49999999999999): el
 * empujón relativo de 1 EPSILON antes de Math.round recupera el medio
 * céntimo exacto. El redondeo es simétrico en signo: la magnitud se redondea
 * alejándose de cero. Un resultado nulo se normaliza a +0 (evita devolver `-0`
 * con importes negativos pequeños).
 */
export function roundCents(amount: number): number {
  const scaled = amount * 100 * (1 + Number.EPSILON);
  const rounded = Math.sign(scaled) * Math.round(Math.abs(scaled));
  return (rounded === 0 ? 0 : rounded) / 100;
}

export interface CurrencyTotal {
  currency: string;
  total: number;
}

/**
 * Totales agrupados por moneda. Con todo en € devuelve una sola línea;
 * existe para que una pieza de una tienda extranjera no se sume a ciegas.
 */
export function totalsByCurrency(build: BuildSelection, assemblyService: boolean): CurrencyTotal[] {
  const byCurrency = new Map<string, number>();

  const add = (amount: number, currency?: string) => {
    const key = currency ?? DEFAULT_CURRENCY;
    byCurrency.set(key, (byCurrency.get(key) ?? 0) + amount);
  };

  for (const category of CATEGORY_ORDER) {
    const part = build[category];
    if (part) add(part.price, part.currency);
  }
  if (assemblyService) add(ASSEMBLY_SERVICE.price, DEFAULT_CURRENCY);

  // La build vacía muestra "0 €", no una línea vacía.
  if (byCurrency.size === 0) byCurrency.set(DEFAULT_CURRENCY, 0);

  // Primero la moneda de la app (la dominante), luego el resto por importe.
  return [...byCurrency.entries()]
    .map(([currency, total]) => ({ currency, total }))
    .sort((a, b) => {
      if (a.currency === DEFAULT_CURRENCY) return -1;
      if (b.currency === DEFAULT_CURRENCY) return 1;
      return b.total - a.total;
    });
}

export function hasMixedCurrencies(build: BuildSelection): boolean {
  const currencies = new Set<string>();
  for (const category of CATEGORY_ORDER) {
    const part = build[category];
    if (part) currencies.add(part.currency ?? DEFAULT_CURRENCY);
  }
  return currencies.size > 1;
}
