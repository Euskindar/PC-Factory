import { useState, useMemo } from "react";
import type { Part } from "./types";
import { PartPicker } from "./components/PartPicker";
import SummaryBar from "./components/SummaryBar";

const PARTS: Part[] = [
  { id: "cpu-i9", name: "Intel Core i9-14900K", category: "cpu", price: 589, brand: "Intel" },
  { id: "cpu-ryzen7", name: "AMD Ryzen 7 7800X3D", category: "cpu", price: 449, brand: "AMD" },
  { id: "gpu-rtx4090", name: "NVIDIA RTX 4090", category: "gpu", price: 1599, brand: "NVIDIA" },
  { id: "gpu-rx7900", name: "AMD Radeon RX 7900 XT", category: "gpu", price: 999, brand: "AMD" },
  { id: "ram-32gb", name: "G.Skill Trident Z 32GB DDR5", category: "ram", price: 149, brand: "G.Skill" },
  { id: "ram-16gb", name: "Corsair Vengeance 16GB DDR5", category: "ram", price: 89, brand: "Corsair" },
  { id: "ssd-2tb", name: "Samsung 990 Pro 2TB", category: "storage", price: 179, brand: "Samsung" },
  { id: "ssd-1tb", name: "WD Black SN850 1TB", category: "storage", price: 119, brand: "WD" },
  { id: "psu-1000w", name: "Corsair RM1000x", category: "psu", price: 189, brand: "Corsair" },
  { id: "psu-750w", name: "Seasonic Focus GX-750", category: "psu", price: 129, brand: "Seasonic" },
  { id: "case-fractal", name: "Fractal Design Meshify 2", category: "case", price: 119, brand: "Fractal" },
  { id: "case-corsair", name: "Corsair 4000D Air", category: "case", price: 99, brand: "Corsair" },
  { id: "cooler-noctua", name: "Noctua NH-D15", category: "cooler", price: 99, brand: "Noctua" },
  { id: "cooler-water", name: "Corsair iCUE H150i", category: "cooler", price: 199, brand: "Corsair" },
  { id: "mb-x570", name: "ASUS ROG Crosshair X570", category: "motherboard", price: 349, brand: "ASUS" },
  { id: "mb-b650", name: "MSI B650 Tomahawk", category: "motherboard", price: 229, brand: "MSI" },
];

export default function App() {
  const [selected, setSelected] = useState<Part[]>([]);

  const totalPrice = useMemo(
    () => selected.reduce((sum, p) => sum + p.price, 0),
    [selected],
  );

  const handleAdd = (part: Part) =>
    setSelected((prev) => [...prev, part]);

  const handleRemove = (id: string) =>
    setSelected((prev) => prev.filter((p) => p.id !== id));

  return (
    <div className="app">
      <header className="header">
        <h1>PC Factory</h1>
      </header>

      <main className="main">
        <PartPicker
          parts={PARTS}
          selected={selected}
          onAdd={handleAdd}
          onRemove={handleRemove}
        />

        <SummaryBar
          selected={new Map(selected.map((p) => [p.category, p]))}
          total={totalPrice}
        />
      </main>
    </div>
  );
}
