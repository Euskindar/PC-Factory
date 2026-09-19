import { useState } from "react";

const components = {
  cpu: [
    { id: "ryzen-9", name: "AMD Ryzen 9 7950X", price: 899 },
    { id: "ryzen-7", name: "AMD Ryzen 7 7700X", price: 499 },
    { id: "i9-14900", name: "Intel Core i9-14900K", price: 599 },
    { id: "i7-14700", name: "Intel Core i7-14700K", price: 449 },
  ],
  gpu: [
    { id: "rtx-4090", name: "NVIDIA RTX 4090", price: 1599 },
    { id: "rtx-4080", name: "NVIDIA RTX 4080", price: 999 },
    { id: "rx-7900", name: "AMD RX 7900 XTX", price: 999 },
    { id: "rx-7800", name: "AMD RX 7800 XT", price: 649 },
  ],
  ram: [
    { id: "ram-32", name: "32 GB DDR5 6000MHz", price: 179 },
    { id: "ram-16", name: "16 GB DDR5 5600MHz", price: 99 },
    { id: "ram-8", name: "8 GB DDR5 4800MHz", price: 49 },
  ],
  almacenamiento: [
    { id: "ssd-2tb", name: "2 TB NVMe Gen4", price: 149 },
    { id: "ssd-1tb", name: "1 TB NVMe Gen4", price: 89 },
    { id: "ssd-512", name: "512 GB NVMe Gen3", price: 49 },
  ],
  fuente: [
    { id: "psu-1000", name: "1000W 80+ Platinum", price: 199 },
    { id: "psu-850", name: "850W 80+ Gold", price: 129 },
    { id: "psu-750", name: "750W 80+ Gold", price: 99 },
  ],
  caja: [
    { id: "case-aox", name: "Fractal Design Meshify 2", price: 129 },
    { id: "case-corsair", name: "Corsair 4000D Air", price: 99 },
    { id: "case-nzxt", name: "NZXT H7 Flow", price: 109 },
  ],
};

const categories = Object.keys(components);

function App() {
  const [selected, setSelected] = useState({});

  const toggle = (category, item) => {
    setSelected((prev) => {
      if (prev[category]?.id === item.id) {
        const { [category]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [category]: item };
    });
  };

  const clear = () => setSelected({});

  const total = Object.values(selected).reduce((sum, i) => sum + i.price, 0);

  return (
    <div className="min-h-screen p-6">
      <header className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold tracking-tight">PC Factory</h1>
        <button
          onClick={clear}
          className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-sm"
        >
          Limpiar
        </button>
      </header>

      <div className="flex gap-6">
        {/* Columna izquierda: categorías */}
        <div className="flex-1 space-y-4">
          {categories.map((cat) => (
            <section key={cat} className="bg-zinc-900 rounded-lg p-4">
              <h2 className="text-sm uppercase tracking-wide text-zinc-400 mb-3">
                {cat}
              </h2>
              <ul className="space-y-2">
                {components[cat].map((item) => (
                  <li key={item.id}>
                    <button
                      onClick={() => toggle(cat, item)}
                      tabIndex={-1}
                      className={`w-full text-left px-3 py-2 rounded text-sm flex justify-between outline-none
                        ${
                          selected[cat]?.id === item.id
                            ? "bg-emerald-900/40 ring-1 ring-emerald-500"
                            : "bg-zinc-800 hover:bg-zinc-700"
                        }`}
                    >
                      <span>{item.name}</span>
                      <span>${item.price}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Columna derecha: resumen del componente seleccionado */}
        <aside className="w-80 shrink-0">
          <div className="bg-zinc-900 rounded-lg p-4 sticky top-6">
            <h2 className="text-sm uppercase tracking-wide ext-sm font-semibold">
              Resumen
            </h2>
            <hr className="border-zinc-700 my-3" />
            <ul className="space-y-3">
              {categories.map((cat) => (
                <li
                  key={cat}
                  className="flex uppercase justify-between text-sm"
                >
                  <span className="text-zinc-400">{cat}</span>
                  <span>
                    {selected[cat]
                      ? `${selected[cat].name} — $${selected[cat].price}`
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
            <hr className="border-zinc-700 my-3" />
            <div className="flex justify-between text-sm font-semibold">
              <span>Total</span>
              <span>${total.toLocaleString()}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default App;
