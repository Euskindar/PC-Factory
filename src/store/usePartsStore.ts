import { useState, useCallback } from "react";
import type { Part } from "../types";

interface PartsState {
  parts: Part[];
  total: number;
  addPart: (part: Part) => void;
  removePart: (id: string) => void;
}

export function usePartsStore(): PartsState {
  const [parts, setParts] = useState<Part[]>([]);

  const total = parts.reduce((sum, p) => sum + p.price, 0);

  const addPart = useCallback((part: Part) => {
    setParts((prev) => [...prev, part]);
  }, []);

  const removePart = useCallback((id: string) => {
    setParts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  return { parts, total, addPart, removePart };
}
