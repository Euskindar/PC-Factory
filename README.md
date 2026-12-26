# 🖥️ PC Factory

> **El constructor de PCs definitivo: Potencia, Estética y Compatibilidad en un solo lugar.**

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-8.0-646CFF?style=for-the-badge&logo=vite)
![Status](https://img.shields.io/badge/Status-v0.9.5--Beta-8A2BE2?style=for-the-badge)
![PRs](https://img.shields.io/badge/PRs-Welcome-8A2BE2?style=for-the-badge)

PC Factory es una experiencia web de alta gama diseñada para entusiastas del hardware. Inspirada en herramientas como **PCPartPicker** y **BuildCores**, permite configurar builds equilibradas con un motor de compatibilidad en tiempo real y estimaciones de rendimiento basadas en datos reales.

---

## ✨ Características Principales

### 🧩 Configuración Inteligente

- **8 Categorías Críticas**: Selección optimizada de CPU, Placa Base, GPU, RAM, Almacenamiento, Fuente, Chasis y Refrigeración.
- **Compatibilidad en Vivo** ✅: El sistema bloquea automáticamente piezas incompatibles y muestra el motivo exacto (Socket, dimensiones, vatios, etc.).
- **Priorización Visual**: Las piezas compatibles aparecen siempre primero; las incompatibles se desplazan al final del selector y se bloquean con el motivo visible.
- **Piezas por enlace**: pega la URL de un producto (Amazon, Coolmod, PcComponentes…) y se extraen nombre, precio y ficha para confirmarlos antes de añadirlos. Todos los precios son editables a mano, también los del catálogo. Editar un precio no convierte moneda: la pieza conserva la suya y el PDF la pinta tal cual (los totales se agrupan por moneda, no se suman).
- **Precios multi-tienda**: cada pieza parte de un precio de referencia (la oferta más barata verificada de una tienda, o el precio base del catálogo). Cuando no hay oferta directa aparecen botones de búsqueda por tienda, y la procedencia del precio queda visible; el override manual tiene prioridad sobre todo.

### 🖥️ Experiencia Visual y Técnica

- **Render SVG Interactivo**: Visualiza tu torre en tiempo real. Las piezas se iluminan al ser seleccionadas y las zonas vacías se indican con punteado.
- **Estética Grafito Industrial + Ámbar**: Superficie de grafito neutro (#0f1114–#1f242c), una única señal ámbar (#f2a33c) para acción/selección/cifras y cero halos decorativos. Tipografías: _Barlow Condensed_, _Barlow_ y _JetBrains Mono_.
- **Layout de Banco de Taller**: Rejilla de 3 columnas con `clamp()` — **rail de categorías sticky** a la izquierda (pieza, precio, quitar, vaciar y servicio de montaje), **selector de la categoría activa** en el centro y **resumen de solo lectura sticky** a la derecha (render compacto sin leyenda, total y PDF); la cabecera aloja la **barra de seis hitos de compatibilidad** con subtítulo dinámico, la **potencia de la fuente** y la versión, y el panel de rendimiento queda bajo centro y resumen.

### ⚡ Análisis de Rendimiento

- **FPS Estimados**: Predicciones para 8 juegos top en resoluciones 1080p, 1440p y 4K.
- **Scores de Productividad**: Puntuación (0-100) en herramientas como Blender, Premiere, DaVinci Resolve y OBS.

### 📄 Gestión y Exportación

- **Presupuesto Detallado**: Cálculo de total, consumo eléctrico (W) y validación de la fuente de alimentación.
- **Servicio de Montaje**: Opción de añadir montaje profesional por **+30$** directamente en la build.
- **Exportación Profesional**: Generación de PDF vectorial limpio con el desglose completo de la configuración.
- **Compatibilidad Explicada**: Barra de seis hitos en la cabecera (socket, tipo de RAM, formato placa/chasis, largo de GPU, altura del disipador y margen de fuente) que se completan en verde o pasan a rojo con el motivo como subtítulo, más el margen de carga de la fuente en formato compacto.

---

## 🛠️ Stack Tecnológico

- **Frontend**: React 19 + TypeScript + Vite 8
- **Estado**: Zustand (con persistencia en `localStorage`)
- **Animaciones**: Framer Motion
- **Estilos**: CSS Moderno (Variables, Fluid Typography, Grid/Flex)
- **PDF**: jsPDF + jspdf-autotable (Generación vectorial)

---

## 📦 Datos y Fuentes (TechPowerUp)

La aplicación utiliza un enfoque híbrido para los datos:

- **MCP TechPowerUp**: Carga de especificaciones reales para **CPU, GPU y SSD** desde el subconjunto gratuito de la base de datos de TechPowerUp.
- **Catálogo Local**: Datos curados para Placas, RAM, Fuentes, Chasis y Refrigeración.
- **Fallback**: Si el endpoint de TPU falla, la app recurre automáticamente al catálogo estático local.

---

## 📁 Estructura del Proyecto

```text
src/
├── main.tsx                 # Punto de entrada: render inmediato + hidratación TPU
├── App.tsx                  # Composición general: layout, paneles y toasts
├── index.css                # Sistema de diseño: grafito industrial + ámbar y tipografía
├── types.ts                 # Definiciones de tipos globales
├── data/
│   ├── catalog.ts           # Repositorio de componentes locales
│   ├── storeOffers.ts       # Precio de referencia, ofertas por tienda y procedencia
│   ├── tpu.ts               # Integración con API MCP de TechPowerUp
│   ├── repository.ts        # Capa de abstracción de datos (PartRepository)
│   ├── compatibility.ts     # Motor de reglas de compatibilidad
│   ├── performance.ts       # Heurísticas de FPS y scores
│   ├── pricing.ts           # Lógica de presupuestos y servicios
│   ├── money.ts             # Formato de dinero multi-moneda
│   ├── pdf.ts               # Lógica de exportación vectorial
│   ├── pdfTokens.ts         # Tokens visuales del PDF sincronizados con index.css
│   └── productUrl/          # Extracción de piezas desde enlaces de tienda
├── store/
│   ├── debouncedStorage.ts  # Escritura debounced de localStorage tolerante a cuota
│   └── useBuildStore.ts     # Store global con Zustand y persistencia
└── components/
    ├── CategoryRail.tsx     # Rail izquierdo: categorías, precios, quitar y vaciar
    ├── CategoryPicker.tsx   # Selector central de la categoría activa
    ├── PartUrlInput.tsx     # Alta manual por enlace dentro del selector
    ├── PartPrice.tsx        # Precio editable por fila
    ├── StoreLinks.tsx       # Ofertas directas y botones de búsqueda por tienda
    ├── AssemblyBox.tsx      # Servicio de montaje en el rail
    ├── PartThumb.tsx        # Miniaturas SVG de componentes
    ├── BuildRender.tsx      # Visualizador SVG de la torre (render compacto del resumen)
    ├── HeaderStatus.tsx     # Barra de compatibilidad y potencia de la fuente en la cabecera
    ├── AnimatedHills.tsx    # Fondo animado de colinas
    ├── PerformancePanel.tsx # Dashboard de rendimiento
    ├── ErrorBoundary.tsx    # Frontera de error con recuperación segura del store
    ├── SummarySidebar.tsx   # Resumen de solo lectura: render, total y PDF
    └── ToastStack.tsx       # Sistema de notificaciones (toasts)
```

### Documentación del rediseño

- [`DESIGN.md`](DESIGN.md): sistema de diseño (tokens, tipografía, componentes y dinámica de interfaz).
- [`docs/layout-phases.md`](docs/layout-phases.md): fases del rediseño (Fases 1, 2 y 2.5 completadas; Fases 3–4 pendientes).
- [`docs/test-plan.md`](docs/test-plan.md): estrategia de pruebas, matriz de cobertura y tests planificados por fase.
- [`docs/custom-part-url.md`](docs/custom-part-url.md): flujo de piezas añadidas por enlace.
- [`docs/store-offers-plan.md`](docs/store-offers-plan.md): plan de precios multi-tienda y enlaces de búsqueda por componente.

---

## 🚀 Cómo empezar

Sigue estos pasos para ejecutar el proyecto localmente:

1. **Instalar dependencias**

   ```bash
   npm install
   ```

2. **Iniciar modo desarrollo**

   ```bash
   npm run dev
   ```

3. **Construir para producción**

   ```bash
   npm run build
   ```

4. **Ejecutar tests**
   ```bash
   npm run test
   ```

### Otros scripts disponibles

| Comando           | Descripción                              |
| :---------------- | :--------------------------------------- |
| `npm run lint`    | Análisis de código con Oxlint            |
| `npm run preview` | Previsualización del build de producción |

---

## 📝 Notas Técnicas

> [!IMPORTANT]
> **Precios y Rendimiento**: Todos los valores de precios, consumos y FPS son **orientativos** y basados en datos de demostración; no constituyen una garantía de compra.

### Sobre la exportación a PDF

El sistema utiliza `WinAnsiEncoding` para garantizar la compatibilidad vectorial. Para evitar errores de renderizado en el PDF:

- Se utilizan guiones cortos (`-`) en lugar de guiones largos (`—`).
- El texto se trunca automáticamente mediante `splitTextToSize` para mantener la limpieza de las columnas.

### Extensibilidad

Toda la lectura de datos pasa por `PartRepository`. Para conectar la app a una base de datos externa en el futuro, solo es necesario implementar una nueva versión de este repositorio sin afectar la UI ni la lógica de compatibilidad.

---

## 🔭 Roadmap: detección del sistema actual (proyecto aparte)

Identificar los componentes **ya instalados** en la máquina del usuario y prellenar/comparar la build. Queda planteado como **proyecto a parte** que complementaría a PC Factory, no dentro de este repo.

Límite de la plataforma (lo que condiciona cualquier diseño):

| Dato                                             | ¿Visible desde el navegador? | Fuente                                                                  |
| ------------------------------------------------ | ---------------------------- | ----------------------------------------------------------------------- |
| GPU (modelo)                                     | ✅                           | WebGL `UNMASKED_RENDERER_WEBGL` / WebGPU `requestAdapterInfo({unmask})` |
| CPU (núcleos)                                    | ✅                           | `navigator.hardwareConcurrency` (solo nº de hilos)                      |
| RAM                                              | ⚠️                           | `navigator.deviceMemory` (deprecada, muy gruesa)                        |
| Modelo CPU / placa / SSD / PSU / chasis / cooler | ❌                           | Invisible desde el navegador                                            |

Opciones barajadas (resumen para el proyecto futuro):

1. **Detección in-app (sin instalar nada)** — GPU real + núcleos/RAM aproximados; auto-mapeo del slot GPU con el catálogo. Solo rellena de forma fiable 1 de 8 categorías.
2. **Complemento local (agente + puente `127.0.0.1`)** — un pequeño agente (p. ej. `systeminformation` o WMI/CIM en Windows) expone `GET /system` y la web lo consulta; precisión total (8 categorías), pero requiere instalación y QA en varias máquinas.
3. **Import de volcado** — el usuario importa el JSON de una herramienta existente (`npx systeminformation`, HWiNFO, CPU-Z) o pega el texto; sin servidor, paso manual.

**Recomendación**: empezar por 1 + 3 (cero instalación) y dejar 2 como siguiente paso. Puntos comunes: normalizar/`match` los nombres crudos contra el catálogo curado, y tratar la detección como **propuesta** (chip "detectado" que el usuario acepta), nunca como selección forzada.
