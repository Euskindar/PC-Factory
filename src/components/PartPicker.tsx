import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import type { Part, PartCategory } from "../types";
import { PartCard } from "./PartCard";

const CATEGORIES: { id: PartCategory; label: string }[] = [
  { id: "cpu", label: "CPU" },
  { id: "gpu", label: "GPU" },
  { id: "ram", label: "RAM" },
  { id: "storage", label: "ALMACENAMIENTO" },
  { id: "psu", label: "FUENTE" },
  { id: "case", label: "CAJA" },
  { id: "cooler", label: "REFRIGERACIÓN" },
  { id: "motherboard", label: "PLACA BASE" },
];

interface PartPickerProps {
  parts: Part[];
  selected: Part[];
  onAdd: (part: Part) => void;
  onRemove: (id: string) => void;
}

export function PartPicker({
  parts,
  selected,
  onAdd,
  onRemove,
}: PartPickerProps) {
  const [selectedCategory, setSelectedCategory] = useState<PartCategory>("cpu");

  const categoryParts = parts.filter((p) => p.category === selectedCategory);

  return (
    <div>
      <div className="category-tabs">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            className={`tab ${cat.id === selectedCategory ? "active" : ""}`}
            onClick={() => setSelectedCategory(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="cards-grid">
        <AnimatePresence>
          {categoryParts.map((part) => (
            <PartCard
              key={part.id}
              part={part}
              isSelected={selected.some((s) => s.id === part.id)}
              onAdd={onAdd}
              onRemove={onRemove}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
