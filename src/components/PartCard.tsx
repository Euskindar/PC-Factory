import { motion } from "framer-motion";
import type { Part } from "../types";

interface PartCardProps {
  part: Part;
  isSelected: boolean;
  onAdd: (part: Part) => void;
  onRemove: (id: string) => void;
}

export function PartCard({
  part,
  isSelected,
  onAdd,
  onRemove,
}: PartCardProps) {
  return (
    <motion.div
      className={`part-card ${isSelected ? "selected" : ""}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      whileHover={{ scale: 1.02 }}
    >
      <div className="part-header">
        <span className="part-name">{part.name}</span>
        <span className="part-brand">{part.brand}</span>
      </div>
      <div className="part-price">${part.price.toLocaleString("en-US")}</div>
      <button
        className={`part-action ${isSelected ? "action-remove" : "action-add"}`}
        onClick={() => (isSelected ? onRemove(part.id) : onAdd(part))}
      >
        {isSelected ? "Quitar" : "Agregar"}
      </button>
    </motion.div>
  );
}
