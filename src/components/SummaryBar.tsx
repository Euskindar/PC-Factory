import type { Part, PartCategory} from "../types";

const CATEGORY_LABELS: Record<PartCategory, string> = {
  cpu: "Procesador",
  gpu: "Tarjeta gráfica",
  ram: "Memoria",
  storage: "Almacenamiento",
  psu: "Fuente de poder",
  case: "Chasis",
  cooler: "Refrigeración",
  motherboard: "Placa base",
};

interface SummaryBarProps {
  selected: Map<PartCategory, Part>;
  total: number;
}

export default function SummaryBar({ selected, total }: SummaryBarProps) {
  return (
    <div className="summary-bar">
      <h2>Resumen</h2>
      {Object.entries(CATEGORY_LABELS).map(([cat, label]) => {
        const part = selected.get(cat as PartCategory);
        return (
          <div key={cat} className="summary-row">
            <span>{label}</span>
            <span>{part ? part.name : "—"}</span>
          </div>
        );
      })}
      <div className="summary-total">
        <span>Total</span>
        <span>${total.toFixed(2)}</span>
      </div>
    </div>
  );
}
