import { useRef, useState } from "react";
import { formatPriceValue } from "../data/money";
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
 * No guarda copia del precio: mientras no se escribe, el campo pinta el
 * valor real (así sigue a la rehidratación o a un cambio hecho en otra
 * fila). Se confirma al perder el foco o con Enter; Escape descarta.
 */
export function PartPrice({ value, label, title, disabled = false, onCommit }: PartPriceProps) {
  /** Texto en edición; `null` cuando el campo no se está tocando. */
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);

  const commit = () => {
    const parsed = draft === null ? null : parsePrice(draft);
    if (parsed !== null && parsed > 0) {
      // Si el importe redondeado coincide con el valor actual, no re-renderiza
      // ni persiste: evita ciclos innecesarios al editar sin cambios.
      const rounded = Math.round(parsed * 100) / 100;
      if (rounded !== Math.round(value * 100) / 100) {
        onCommit(parsed);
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
