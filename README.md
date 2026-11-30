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
  de la fuente, dimensiones GPU/disipador, formato de placa). Dentro de
  cada desplegable las **compatibles van arriba** y las incompatibles al
  final, separadas por «Incompatibles con tu build».
- **Render de la build** — esquema lateral de la torre SVG (columna
  izquierda del layout): cada pieza coloreada al seleccionarse; las
  zonas vacías se dibujan en punteado.
- **Rendimiento esperado** — FPS estimados a 1080p/1440p/4K en 8 juegos
  actuales (con componente limitante por juego) y score 0–100 en 7
  herramientas (Blender, Premiere, DaVinci, compilación, OBS, …).
- **Resumen** — total, consumo estimado en W y validación de la fuente.
  Incluye un checkbox de **servicio de montaje** (30 $) que se suma al
  presupuesto, y el botón **⤓ Descargar PDF** de la build.
- **Montaje como servicio** — al final de las cajas, una caja con
  checkbox en el mismo formato: «Montaje de componentes» (30 $). Añade
  o quita el servicio del presupuesto y del PDF. (`AssemblyBox.tsx`)
- **Limpiar todo** — botón a la derecha de la cabecera «Tus componentes»
  (a la vista y a mano); vacía la build y el servicio.
- **Tipografía fluida** — la raíz usa `clamp()` para que el texto crezca
  en resoluciones grandes (WCAG 1.4.4) sin romper la proporción del tema.
- **Layout de 3 columnas** — `Render · Cajas de componentes · Resumen`.
  El contenedor es fluido (`--container: min(92vw, 2200px)`) para que en
  pantallas grandes el contenido se sienta lleno sin pegar a los bordes;
  el render y el resumen escalan con `clamp()` y la columna central se
  lleva el resto. En <1080px se apila en una columna.
- **PDF de la build** — solo exportable con las 8 categorías completas
  (si no, aviso en toast). Genera un PDF vectorial limpio: cabecera,
  tabla categoría / componente / detalle / precio, subtotal, línea de
  montaje (si aplica) y total destacado. (`src/data/pdf.ts`)
- **Persistencia** — la build sobrevive al recargar (localStorage).
  Solo se guardan los **ids** de las piezas + el flag de montaje; al
  cargar, los datos se resuelven siempre del repositorio activo, así los
  cambios de catálogo (precios/specs) se reflejan sin datos obsoletos.

- **Datos TPU** — CPU, GPU y SSD se cargan del subconjunto gratuito de TechPowerUp (MCP). El resto de categorías (placa, RAM, fuente, chasis, refrigeración) siguen con el catálogo local. Si el endpoint falla, se mantiene el catálogo estático como fallback.
## TechPowerUp

La app consume el **subconjunto gratuito** de la base de datos de TechPowerUp vía MCP
(`/cpu-specs/api/mcp`, `/gpu-specs/api/mcp`, `/ssd-specs/api/mcp`). Es un dataset
curado para fines académicos y demostración; no incluye precios ni índices de rendimiento
(los estima localmente la app con heurísticas). Para el dataset completo o licencia
comercial, contactar en <https://www.techpowerup.com/database-licensing/>.

## Estructura

```
src/
├── main.tsx                 # Entry point
├── App.tsx                  # Layout general + toasts (compatibilidad/info)
├── index.css                # Tema retro-moderno + tipografía fluida
├── types.ts                 # Tipos de piezas, categorías y servicios
├── data/
│   ├── catalog.ts           # Catálogo estático local (specs + precios)
│   ├── tpu.ts               # Integración TPU MCP (CPU/GPU/SSD)
│   ├── repository.ts        # PartRepository: seam de datos (hoy local,
│   │                        #   mañana API con base de datos actualizada)
│   ├── compatibility.ts     # Motor de compatibilidad
│   ├── performance.ts       # Modelado de FPS y scores
│   ├── pricing.ts           # Totales del presupuesto (piezas + servicios)
│   └── pdf.ts               # Generación del PDF de la build (jsPDF)
├── store/
│   └── useBuildStore.ts     # Zustand + persist (build, montaje, toast)
└── components/
    ├── PartBox.tsx          # Caja desplegable de una categoría
    ├── AssemblyBox.tsx      # Caja-servicio: montaje por 30 $ (checkbox)
    ├── PartThumb.tsx        # Miniaturas SVG por pieza
    ├── BuildRender.tsx      # Render SVG de la torre
    ├── PerformancePanel.tsx # Juegos + herramientas
    └── SummarySidebar.tsx   # Resumen, total, servicio y botón PDF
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

## PDF

`src/data/pdf.ts` genera el PDF de forma **vectorial** con jsPDF
(`doc.save()`), sin capturas de pantalla. Dos detalles de la librería:

- Usa `WinAnsiEncoding`: las tildes (`á é í ó ú ñ`) salen bien, pero el
  guion largo `—` (U+2014) se mapea a `0x97` (viñeta), por lo que en el
  texto del PDF se usa guion corto `-`.
- El texto se trunca con `splitTextToSize` por columnas; la fila de
  detalle admite hasta 3 líneas.

## Roadmap (idea apartada: detección del sistema actual)

Identificar los componentes **ya instalados** en la máquina del usuario
y prellenar/comparar la build. Queda planteado como **proyecto a parte**
que complementaría a PC Factory, no dentro de este repo.

Límite de la plataforma (lo que condiciona cualquier diseño):

| Dato | ¿Visible desde el navegador? | Fuente |
|---|---|---|
| GPU (modelo) | ✅ | WebGL `UNMASKED_RENDERER_WEBGL` / WebGPU `requestAdapterInfo({unmask})` |
| CPU (núcleos) | ✅ | `navigator.hardwareConcurrency` (solo nº de hilos) |
| RAM | ⚠️ | `navigator.deviceMemory` (deprecada, muy gruesa) |
| Modelo CPU / placa / SSD / PSU / chasis / cooler | ❌ | Invisible desde el navegador |

Opciones barajadas (resumen para el proyecto futuro):

1. **Detección in-app (sin instalar nada)** — GPU real + núcleos/RAM
   aproximados; auto-mapeo del slot GPU con el catálogo. Solo rellena de
   forma fiable 1 de 8 categorías.
2. **Complemento local (agente + puente `127.0.0.1`)** — un pequeño
   agente (p. ej. `systeminformation` o WMI/CIM en Windows) expone
   `GET /system` y la web lo consulta; precisión total (8 categorías),
   pero requiere instalación y QA en varias máquinas.
3. **Import de volcado** — el usuario importa el JSON de una herramienta
   existente (`npx systeminformation`, HWiNFO, CPU-Z) o pega el texto;
   sin servidor, paso manual.

Recomendación del estudio: empezar por 1 + 3 (cero instalación) y dejar 2
como siguiente paso. Puntos comunes: normalizar/`match` los nombres crudos
contra el catálogo curado, y tratar la detección como **propuesta** (chip
"detectado" que el usuario acepta), nunca como selección forzada.
