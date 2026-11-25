# PC Factory

Constructor de PCs web inspirado en **PCPartPicker** y **BuildCores**:
eliges componentes en cajas desplegables, la app limita las selecciones a
piezas compatibles entre sí, muestra un render básico de la build y estima
el rendimiento en juegos actuales y herramientas de trabajo.

## Stack

- **React 19** + **TypeScript** + **Vite 8**
- **Zustand** — estado global con persistencia en `localStorage`
- **Framer Motion** — animaciones de los desplegables
- **CSS** — tema retro-moderno (negro espejo + violeta glow, tipos
  Chakra Petch / JetBrains Mono / Space Grotesk)

## Funcionalidades

- **Cajas desplegables por categoría** (CPU, placa, GPU, RAM,
  almacenamiento, fuente, chasis, refrigeración). Al elegir una pieza:
  se guarda su miniatura a la izquierda de la caja, se muestran su
  nombre, su característica más relevante y su precio, y la caja se
  cierra automáticamente.
- **Compatibilidad en vivo** — las opciones incompatibles con la build
  actual quedan bloqueadas con el motivo (socket, tipo de RAM, vatios
  de la fuente, dimensiones GPU/disipador, formato de placa).
- **Render de la build** — esquema lateral de la torre SVG: cada pieza
  coloreada al seleccionarse; las zonas vacías se dibujan en
  punteado.
- **Rendimiento esperado** — FPS estimados a 1080p/1440p/4K en 8 juegos
  actuales (con componente limitante por juego) y score 0–100 en 7
  herramientas (Blender, Premiere, DaVinci, compilación, OBS, …).
- **Resumen** — total, consumo estimado en W y validación de la fuente.
- **Persistencia** — la build sobrevive al recargar (localStorage).
  Solo se guardan los **ids** de las piezas; al cargar, los datos se
  resuelven siempre del repositorio activo, así los cambios de catálogo
  (precios/specs) se reflejan sin datos obsoletos.

## Estructura

```
src/
├── main.tsx                 # Entry point
├── App.tsx                  # Layout general + aviso de compatibilidad
├── index.css                # Tema retro-moderno
├── types.ts                 # Tipos de piezas y categorías
├── data/
│   ├── catalog.ts           # Catálogo estático local (specs + precios)
│   ├── repository.ts        # PartRepository: seam de datos (hoy local,
│   │                        #   mañana API con base de datos actualizada)
│   ├── compatibility.ts     # Motor de compatibilidad
│   └── performance.ts       # Modelado de FPS y scores
├── store/
│   └── useBuildStore.ts     # Zustand + persist
└── components/
    ├── PartBox.tsx          # Caja desplegable de una categoría
    ├── PartThumb.tsx        # Miniaturas SVG por pieza
    ├── BuildRender.tsx      # Render SVG de la torre
    ├── PerformancePanel.tsx # Juegos + herramientas
    └── SummarySidebar.tsx   # Resumen, total y consumo
```

## Scripts

| Comando           | Descripción                          |
|-------------------|--------------------------------------|
| `npm run dev`     | Dev server con HMR                   |
| `npm run build`   | Type-check + build de producción     |
| `npm run lint`    | ESLint sobre `src/`                  |
| `npm run test`    | Tests (Vitest + Testing Library)     |
| `npm run preview` | Previsualiza el build de producción  |

## Nota

Precios, consumos y rendimientos son **orientativos** (datos estáticos de
demostración), no una garantía de compra.

Toda la lectura de componentes pasa por `PartRepository`
(`src/data/repository.ts`): hoy la implementa el catálogo embebido; cuando
haya una API con base de datos actualizada, bastará con registrar una
implementación alternativa con `setPartRepository` antes del primer
render — la UI, la persistencia y las reglas de compatibilidad no cambian.
