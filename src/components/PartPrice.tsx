import { useRef, useState } from "react";
import { formatPriceValue, roundCents } from "../data/money";
import { parsePrice } from "../data/productUrl/price";

interface PartPriceProps {
  value: number;
  /** Nombre accesible: «Precio de AMD Ryzen 7 9800X3D». */
  label: string;
  /** Ayuda sobre la procedencia del importe; sustituye al título por defecto. */
  title?: string;
  disabled?: boolean;
  /** Se llama solo con un importe válido (> 0), al salir del campo o con Enter. */
  onCommit: (price: number) => void;
}

/**
 * Precio editable de una fila. Muestra el importe ya rellenado y sin
 * símbolo dentro del campo; el «€» va al lado para no ensuciar el valor.
 *
 * Sin foco (`draft === null`) muestra el valor real; al enfocar copia el
 * valor para editar. Se confirma al perder el foco o con Enter; Escape
 * descarta el borrador.
 */
export function PartPrice({ value, label, title, disabled = false, onCommit }: PartPriceProps) {
  /** null = sin foco/edición. */
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);

  const commit = () => {
    const parsed = draft === null ? null : parsePrice(draft);
    if (parsed !== null && parsed > 0) {
      // Se emite el valor ya redondeado a céntimos (fuente de verdad única
      // con el store): lo que se escribe con más decimales no entra en el
      // estado. Si coincide con el valor actual, evita llamar a onCommit
      // (y con ello la persistencia y el render del padre). Un importe
      // positivo que redondea a 0 céntimos (p. ej. «0,004») no es válido y
      // no se emite: el contrato de onCommit exige > 0.
      const rounded = roundCents(parsed);
      if (rounded > 0 && rounded !== roundCents(value)) {
        onCommit(rounded);
      }
    }
  };

  return (
    <label className={`pf-price-field ${disabled ? "pf-price-field-disabled" : ""}`}>
      <input
        type="text"
        inputMode="decimal"
        value={draft ?? formatPriceValue(value)}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => setDraft(formatPriceValue(value))}
        onBlur={() => {
          if (!cancelled.current) commit();
          cancelled.current = false;
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        disabled={disabled}
        aria-label={label}
        autoComplete="off"
        spellCheck={false}
        maxLength={12}
        title={title ?? `Precio de ${label.replace(/^Precio de /, "")}`}
      />
      <span className="pf-price-currency" aria-hidden="true">
        €
      </span>
    </label>
  );
}
