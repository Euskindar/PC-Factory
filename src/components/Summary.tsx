import { motion } from "framer-motion";
import type { Part } from "../types";

interface SummaryProps {
  parts: Part[];
  total: number;
}

export function Summary({ parts, total }: SummaryProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className="summary"
    >
      <h2>🛒 Tu equipo</h2>

      {parts.length === 0 ? (
        <p className="summary-empty">Añade piezas para ver el resumen.</p>
      ) : (
        <>
          <ul>
            {parts.map((p) => (
              <li key={p.id} className="summary-item">
                <span>{p.name}</span>
                <span>${p.price.toLocaleString()}</span>
              </li>
            ))}
          </ul>
          <div className="summary-total">
            <span>Total</span>
            <span>${total.toLocaleString()}</span>
          </div>
        </>
      )}
    </motion.div>
  );
}
