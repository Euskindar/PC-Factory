---
name: PC Factory
description: Configurador de PCs de tienda con compatibilidad en vivo y presupuesto en PDF
colors:
  signal-amber: "#f2a33c"
  signal-amber-soft: "#ffc271"
  amber-ink: "#17110a"
  graphite-900: "#0f1114"
  graphite-850: "#12141a"
  graphite-800: "#14161a"
  graphite-750: "#191c22"
  graphite-700: "#1f242c"
  hairline: "#2a2e35"
  hairline-soft: "#21252b"
  paper: "#e9e6e1"
  steel: "#9aa0a8"
  steel-dim: "#868c95"
  edge-white: "#ede8e0"
  ok-green: "#5fc08c"
  warn-sand: "#e9c46a"
  err-brick: "#e4635c"
  amber-deep: "#b4701a"
  render-hairline: "#2f353e"
  thumb-stroke: "#4a505a"
  shadow-ink: "#000000"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.35rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.08em"
  headline:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.1em"
  title:
    fontFamily: "Barlow Condensed, Barlow, system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "0.02em"
  body:
    fontFamily: "Barlow, system-ui, sans-serif"
    fontSize: "0.85rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "0.62rem"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "0.14em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "22px"
components:
  primary-button:
    backgroundColor: "{colors.signal-amber}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.lg}"
  picker-box:
    backgroundColor: "{colors.graphite-800}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
  option-selected:
    backgroundColor: "rgba(242, 163, 60, 0.08)"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
  header-stat:
    backgroundColor: "{colors.graphite-800}"
    textColor: "{colors.signal-amber-soft}"
    rounded: "{rounded.md}"
  summary-panel:
    backgroundColor: "{colors.graphite-800}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
  price-field:
    backgroundColor: "{colors.graphite-750}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
---

# Design System: PC Factory

## Overview
**Creative North Star: "El banco del taller"**

PC Factory es una herramienta de mesa para un técnico de tienda que cierra un presupuesto delante del cliente. El mundo visual es el de un banco de trabajo industrial: superficie de grafito neutro, juntas de 1 px como rebordes de panel y una única señal ámbar que solo se enciende en lo que decide o cuesta dinero. No hay neón, ni halos, ni degradados decorativos; la jerarquía sale del contraste tipográfico y de la regla, no de la luz.

El encabezado, el rail de categorías, el selector central y el resumen lateral comparten el mismo vocabulario: paneles planos con borde hairline, etiquetas en mono espaciado en mayúsculas, nombres de pieza en Barlow Condensed y cifras siempre en mono. Las piezas dibujadas (miniaturas SVG, render de la build, colinas del fondo) usan la misma paleta de grafito con acentos ámbar apagados, de modo que la ilustración no compite con el dato.

**Key Characteristics:**
- Grafito neutro (#0f1114 a #1f242c) sin tinte violeta ni glow de fondo.
- Ámbar (#f2a33c) reservado a acción primaria, selección y cifras destacadas.
- Barlow Condensed para titulares y nombres de pieza, Barlow para cuerpo, JetBrains Mono para todo número y etiqueta.
- Radios cortos 4/6/8 px (píldora solo en chips de metadatos) y bordes de 1 px.
- Plano por defecto: solo tres sombras funcionales y halos de foco.

## Colors
Paleta de taller: grafito frío-neutro, papel cálido para texto y un único ámbar de señal.

### Primary
- **Signal Amber** (#f2a33c): rellenar el botón primario (PDF, confirmar URL), borde izquierdo de opción seleccionada, barra de progreso, punto de leyenda y anillo de foco.
- **Signal Amber Soft** (#ffc271): cifras destacadas (estadísticas de cabecera, precio de caja llena, marca del logo) y extremo del degradado de progreso.
- **Amber Ink** (#17110a): texto sobre ámbar (botón PDF, confirmar URL, check de servicio) y tinta del PDF imprimible.

### Neutral
- **Graphite 900** (#0f1114): fondo de aplicación y del PDF en pantalla; base de los gradientes de superficie.
- **Graphite 850** (#12141a): segundo plano de página y fondo de paneles abiertos.
- **Graphite 800** (#14161a) y **Graphite 750** (#191c22): paneles (cajas, resumen, estadísticas, filas) y campos/estados hover.
- **Graphite 700** (#1f242c): tercer nivel para superficies elevadas dentro de paneles.
- **Hairline** (#2a2e35) y **Hairline Soft** (#21252b): bordes de 1 px de paneles y de filas internas.
- **Paper** (#e9e6e1): texto principal.
- **Steel** (#9aa0a8): texto secundario y descripciones.
- **Steel Dim** (#868c95): etiquetas, metadatos y texto de baja jerarquía (contraste AA ≥4.5:1 sobre grafito 750 y 700).
- **Edge White** (#ede8e0): cifras de total, títulos de máximo énfasis y líneas de render.

### Functional
- **Ok Green** (#5fc08c): compatibilidad y estados correctos.
- **Warn Sand** (#e9c46a): avisos y consumo alto.
- **Err Brick** (#e4635c): incompatibilidades, errores de campo y acción de borrar.

### Illustration
- **Amber Deep** (#b4701a): extremo apagado del degradado de progreso y de las líneas de render iluminadas.
- **Render Hairline** (#2f353e): contornos y cotas del SVG de la build y de las miniaturas.
- **Thumb Stroke** (#4a505a): trazo de las miniaturas vacías y de la rejilla de slots.
- **Shadow Ink** (#000000): base de las tres sombras del sistema y del velo de la cabecera.

### Named Rules
**The One Amber Rule.** El ámbar marca decisión, selección o medida; si una superficie no es accionable, no está seleccionada ni es una cifra, se queda en grafito.

**The No-Glow Rule.** La profundidad se construye con escalones tonales y reglas de 1 px; ninguna sombra decorativa, halo ni text-shadow de color.

## Typography
**Display / Body / Label-Mono Fonts:** Barlow Condensed (titulares, nombres de pieza, números de categoría), Barlow (cuerpo, descripciones, filtros) y JetBrains Mono (etiquetas, precios, totales, chips, versión). Carácter de manual técnico: condensada en mayúsculas para lo estructural, humanista para leer, monoespaciada para todo dato.

### Hierarchy
- **Display** (700, 1.35rem, line-height 1.1, tracking 0.08em, mayúsculas): título del logo en cabecera.
- **Headline** (600, 1.05–1.15rem, line-height 1, tracking 0.1em, mayúsculas): títulos de columna («elige tus componentes»), cabecera de rendimiento y de resumen.
- **Title** (600, 0.85rem, tracking 0.02em): nombre de opción, nombre de pieza en el rail y título de la pieza en la cabecera del selector.
- **Body** (400, 0.8–0.85rem, line-height 1.4, máx. 52ch en ayudas): descripciones, subtextos y estados vacíos.
- **Label-Mono** (400–600, 0.58–0.75rem, tracking 0.12–0.18em, mayúsculas): categorías de pieza, etiquetas de estadística, precios, metadatos y chips.
- **Figure** (600, 1.25–1.5rem, mono): importe total del presupuesto y contadores de cabecera.

## Layout
- Contenedor fluido `min(92vw, 2200px)` con padding lateral `clamp(16px, 2.5vw, 48px)`; tope 2200 px deja aire en monitores amplios sin despegarse en 1920.
- Cabecera sticky de 125 px en escritorio (`--pf-header-h: 125px`): fila superior con logo, piezas y total; fila `.pf-header-actions` con `HeaderStatus` (barra de compatibilidad de seis hitos + subtítulo de estado y chip de potencia de la fuente) y sello de versión a la derecha.
- Escritorio (>1080 px): rejilla de tres columnas y dos filas `clamp(220px, 17vw, 280px) minmax(0, 1fr) clamp(320px, 22vw, 420px)` — rail de categorías sticky a la izquierda (`grid-row: 1 / span 2`, `top: calc(var(--pf-header-h) + 8px)`, `max-height: calc(100vh - var(--pf-header-h) - 16px)` y `overflow-y: auto`), centro solo con el selector de la categoría activa, y resumen sticky a la derecha (`top: calc(var(--pf-header-h) + 8px)`, `.pf-side` estirado para tener recorrido) con render compacto sin leyenda (`.pf-summary .pf-render` sin fondo, borde ni padding; SVG `height: clamp(150px, 21vh, 210px)`), total multi-moneda y botón PDF. El panel de rendimiento ocupa la segunda fila de la rejilla (`grid-column: 2 / -1`), bajo centro y resumen y a la derecha del rail.
- Barra de compatibilidad en la cabecera: seis hitos (socket, tipo de RAM, formato placa/chasis, largo de GPU, altura del disipador y margen de fuente) en tono neutro si están pendientes, verde `--ok` al completarse y rojo `--err` ante error; el subtítulo (`role="status"`) muestra la etiqueta y el detalle del primer aviso o del primer pendiente y «Build compatible · todos los checks superados» cuando todo está correcto. El chip de fuente muestra `consumo W / potencia W · %` (o `~consumo W` sin fuente), una mini barra de carga con tramos `ok`/`warn`/`err`/`idle` y la recomendación accesible.
- Rail de categorías: una tarjeta por categoría (miniatura 40 px, rótulo mono, nombre en Barlow Condensed o «Sin seleccionar», precio en mono ámbar y botón `×` para quitar la pieza, sello `✓`/`+`) más la fila de servicios (montaje) con checkbox; la cabecera del rail lleva contador y «Vaciar». Toda la selección, precios, eliminación y vaciado viven en esta columna. La categoría activa se marca con `aria-current`, borde ámbar y anillo de 1 px; pulsarla de nuevo cierra el selector. Solo hay una categoría activa a la vez.
- Selector central: un único panel para la categoría activa (cabecera con pieza/precio/quitar, alta por URL, búsqueda, filtros y opciones); sin categoría activa muestra estado vacío y acceso rápido a las ocho categorías. Elegir una pieza no cierra el panel y, al no compartir columna con el render, el selector queda visible sin scroll en escritorio.
- Resumen lateral de solo lectura: render compacto sin leyenda de componentes, total multi-moneda y PDF con aviso de piezas faltantes. No contiene contador de componentes, checklist, barra de progreso, tarjeta de compatibilidad, fuente ni plegable.
- Tablet y móvil (`max-width: 1080px` y `max-width: 760px`): en ≤1080 las columnas se apilan en columna flex; la cabecera del rail (contador + Vaciar) sigue visible, la lista pasa a chips con scroll horizontal y snap y el rail se estira al ancho del layout (`align-self: stretch`, `position: static`) para que solo scrollee la lista y no la página; el resumen queda estático. En ≤760 la cabecera se compacta a 90 px (`--pf-mobile-header-h: 90px`: 48 px de fila logo+stats + fila de estado + borde) con versión visible, el rail es sticky justo debajo (`top: var(--pf-mobile-header-h)`), el chip de fuente oculta su rótulo y conserva valor y barra, los objetivos táctiles miden ≥ 44 px y el foco es visible. Cada chip del rail contiene su texto `sr-only` para que el scroll horizontal no ensanche la página.
- Ritmo de espaciado en múltiplos de 2: 4/6/8/10/12/14/16 px dentro de componentes, 18–22 px de padding de panel y 32 px entre secciones.

### Dinámica de interfaz

- **Una sola categoría activa.** `openCategory` fija la categoría mostrada en el selector central; el rail alterna (pulsar la activa la cierra) y `aria-current` marca la tarjeta activa. El resumen no cambia la categoría ni duplica controles.
- **Elegir no cierra.** Seleccionar una pieza desde el selector mantiene el panel abierto para comparar o cambiar; quitar la pieza (`×` del rail o de la cabecera del selector) deja la categoría vacía sin cerrar el panel.
- **Responsabilidad única por zona.** Cabecera: estado de la build (piezas, total, barra de compatibilidad con subtítulo, potencia de la fuente y versión). Izquierda: seleccionar, ver precio, editar precio en la opción, quitar pieza, vaciar la build (con «Deshacer») y activar el servicio de montaje (checkbox único). Centro: selector de la categoría activa (URL, búsqueda con `/`, filtros, piezas custom y opciones incompatibles bloqueadas). Derecha: solo lectura — render compacto, total multi-moneda y PDF. Debajo de centro y resumen: panel de rendimiento.
- **Estados sin depender del color.** El rail mantiene el sello `✓`/`+` y el botón `×` con etiquetas accesibles; la compatibilidad usa seis hitos con texto `sr-only` (`etiqueta: correcto/aviso/pendiente`), `role="progressbar"` con `aria-valuemin/max/now/text` y subtítulo `role="status"`; la fuente expone `role="group"`, `role="progressbar"` con `aria-valuetext` y recomendación en `title` + `sr-only`; el PDF incompleto usa `aria-disabled` + `aria-describedby`.
- **Una sola fuente de compatibilidad.** El motor `src/data/compatibility.ts` alimenta el bloqueo de opciones, el saneo de la selección y la barra de compatibilidad de la cabecera; no hay reglas duplicadas en la UI.

### Fases del rediseño

1. **Fase 1 — Reestructuración (completada, rama `feature/layout-fase1`)**: layout rail/centro/resumen, selector único, precios/quitar/vaciar en el rail, resumen de solo lectura y tests asociados.
2. **Fase 2 — Responsive y ergonomía (completada, rama `feature/layout-fase1`)**: render de altura adaptativa, rail como chips horizontales con snap en ≤1080 px, cabecera compacta, rail horizontal sticky en móvil, objetivos táctiles ≥ 44 px y foco visible, sin duplicar controles (ajustada por la Fase 2.5).
3. **Fase 2.5 — Reorganización (completada, rama `feature/layout-fase1`)**: render compacto dentro del resumen (sin leyenda), centro solo para el selector, barra de compatibilidad de seis hitos con subtítulo dinámico y potencia de la fuente en la cabecera, resumen reducido a render + total + PDF, rail izquierdo sticky en escritorio y cabecera móvil de 90 px sin plegable.
4. **Fase 3 — Nombre del presupuesto y JSON local (pendiente)**: nombre editable y persistido, visible en PDF y exportación; export/import JSON versionado 100 % local (sin CSV, sin enlaces externos, sin backend), con validación, confirmación y «Deshacer» al reemplazar.
5. **Fase 4 — Verificación y cierre (pendiente)**: lint, tsc, tests, build, revisión visual 1440/1080/768/390, `audit:a11y` (Chrome o Edge), documentación sincronizada y push a `develop` con gate OCR y confirmación explícita.

El detalle de alcance y criterios está en [`docs/layout-phases.md`](docs/layout-phases.md) y las pruebas actuales y planificadas en [`docs/test-plan.md`](docs/test-plan.md).

## Elevation & Depth
Sistema plano con capas tonales (900 → 850 → 800 → 750 → 700) y bordes de 1 px. Solo se permiten tres sombras, todas negras y funcionales, más el anillo de foco ámbar.

**Shadow Vocabulary**
- `0 0 0 1px rgba(242, 163, 60, 0.25), 0 8px 24px rgba(0, 0, 0, 0.5)`: selector activo (foco estructural).
- `0 6px 18px rgba(0, 0, 0, 0.45)`: panel flotante de filtros/resumen cuando se despega.
- `0 4px 12px rgba(0, 0, 0, 0.45)`: controles flotantes menores (menú de búsqueda, avisos).
- `inset 0 1px 0 rgba(233, 230, 225, 0.04)`: brillo de arista superior en opción seleccionada.
- `0 0 0 2px rgba(242, 163, 60, 0.22)`: halo de `:focus-visible` y de `:focus-within` en campos de precio.

**The Flat-by-Default Rule.** Si dos superficies se distinguen con un borde o un escalón de grafito, no se añade sombra.

## Shapes
- Radios cortos y consistentes: `--r-lg: 8px` (tarjetas del rail, paneles, selector, resumen, botón primario), `--r-md: 6px` (opciones, campos, botón fantasma, checkbox, quitar), `--r-sm: 4px` (campos de precio, botones de URL).
- Píldora `999px` solo para chips de metadatos, etiqueta de versión y badges de estado; `50%` para puntos y orbes.
- Bordes siempre de 1 px en `--border` o `--border-soft`; la selección añade un riel izquierdo de 2 px en ámbar.
- La única forma «recortada» es el marco del render y las miniaturas (`overflow: hidden` con radio de 8 px); sin esquinas asimétricas ni clip-path decorativos.
- Línea de acento superior en el selector central y paneles destacados mediante `::before` de 2 px con degradado que se apaga en los extremos.

## Components
- **Primary button** (PDF, confirmar URL): sólido ámbar, texto Amber Ink, mono 600, radio 8 px (PDF, ancho completo, 10×14 px) o 4 px (confirmar URL, 7×18 px). Hover oscurece el borde y eleva el brillo; disabled baja opacidad y quita cursor.
- **Ghost button** («Vaciar» en la cabecera del rail, versión): transparente, borde 1 px, texto Steel, mono 0.68rem, radio 8 px, 6×12 px; hover cambia borde a Err Brick y el texto se tiñe; disabled baja opacidad.
- **Header stat**: panel grafito 800, borde 1 px, radio 6 px, 6×16 px, alineado a la derecha; cifra en mono 600 1.25rem ámbar suave y etiqueta mono 0.6rem Steel Dim en mayúsculas.
- **Category rail item**: tarjeta grafito 800 con borde 1 px y radio 8 px; miniatura de 40 px, categoría mono en mayúsculas, nombre en Barlow Condensed, precio en mono ámbar cuando hay pieza, sello de estado `✓`/`+` de 22 px y botón `×` de quitar a la derecha; activa con borde ámbar al 55 % y anillo ámbar al 22 %.
- **Category picker**: panel grafito 800 con borde 1 px y radio 8 px; cabecera con miniatura de 44 px, categoría mono, nombre en Barlow Condensed (o «Selecciona …»), precio en mono ámbar y botón quitar; cuerpo grafito 850 con URL, búsqueda, filtros y opciones. Precio editable en caja grafito 750 con borde suave que se vuelve ámbar en `:focus-within`.
- **Service row / checkbox**: fila del rail con checkbox de 22 px, borde 1.5 px, radio 6 px; marcado rellena de ámbar con check en Amber Ink; hover pinta borde ámbar.
- **Option row**: lista de opciones en tarjetas grafito 800, borde suave, radio 6 px; hover borde ámbar al 45 % y desplazamiento de 2 px; seleccionada con fondo ámbar al 8 %, borde ámbar al 70 % y riel izquierdo de 2 px. Incompatibles atenuadas al final y bloqueadas.
- **Header status**: fila bajo el logo con la barra de compatibilidad (seis hitos `.pf-compat-milestone` de 6 px de alto en riel grafito 700, tono neutro/verde `--ok`/rojo `--err`, contador `ok/6` en mono y subtítulo `role="status"` que resume el primer aviso o pendiente) y el chip de fuente (panel grafito 800 con borde suave, radio 6 px, lectura en mono 600, mini barra de 4 px con tramos `--ok`/`--warn`/`--err`/neutro). El sello de versión queda a la derecha con borde suave y píldora `999px`.
- **Summary panel**: panel sticky de solo lectura sobre la build; sin filas de piezas ni precios ni checklist. Incluye el render compacto (SVG `clamp(150px, 21vh, 210px)` sobre el panel, sin leyenda), el total multi-moneda en mono 600 1.5rem Edge White y el botón PDF con aviso de piezas faltantes. No tiene progreso, compatibilidad, fuente ni plegable móvil.
- **Toast stack**: pila `.pf-toast-stack` fija al pie y centrada en la ventana por flexbox (`left: 0; right: 0; bottom: 22px; align-items: center; flex-direction: column-reverse; gap: 10px; pointer-events: none`). Cada aviso `.pf-toast` es flujo normal (`position: relative`, `pointer-events: auto`, `width: fit-content`, `max-width: min(560px, 100%)`, padding `16px` lateral en la pila) y anima su entrada con `translateY` de Framer Motion; nunca se centra con `transform` porque el `transform` inline de la animación lo anula. Varios avisos se apilan con 10 px de separación, también en móvil.
- **URL card**: tarjeta de vista previa con campos grafito 750, borde suave, foco ámbar; acciones Cancelar (fantasma) y Confirmar (sólido ámbar); error en Err Brick.
- **Performance panel**: panel grafito 800 con línea superior de 2 px; barras de progreso con degradado de ámbar oscuro (#b4701a) a ámbar suave; leyenda con puntos ámbar.

## Do's and Don'ts
### Do:
- **Do** usar `var(--accent)` (#f2a33c) solo para acción primaria, selección, foco y medida.
- **Do** escribir todo número (precios, totales, vatios, porcentajes) en `var(--font-mono)` con `tabular-nums` cuando se alineen en columna.
- **Do** construir superficies con los escalones de grafito (#0f1114 → #1f242c) y bordes de 1 px `var(--border)` / `var(--border-soft)`.
- **Do** mantener radios en `var(--r-sm)` 4 px, `var(--r-md)` 6 px y `var(--r-lg)` 8 px; píldora solo en chips y badges.
- **Do** usar Amber Ink (#17110a) sobre cualquier relleno ámbar para mantener contraste AA.
- **Do** mantener `text-shadow: none` y evitar sombras de color; el foco se indica con `box-shadow: 0 0 0 2px var(--accent-glow)`.
- **Do** mantener una sola superficie de acción por tarea: seleccionar, quitar pieza, vaciar y activar montaje viven en el rail; el resumen derecho es de solo lectura (render, total y PDF) y el estado de compatibilidad y fuente vive en la cabecera.
- **Do** mantener una única categoría activa en el selector central y dejar el panel abierto tras elegir pieza; los estados se comunican con icono + texto, nunca solo con color.

### Don't:
- **Don't** usar violeta, morado ni neón (#8b5cf6, #a78bfa y familia) en CSS, SVG, PDF ni miniaturas; el mundo es grafito + ámbar.
- **Don't** añadir glows decorativos, halos de texto ni degradados radiales de color sobre el fondo.
- **Don't** pintar texto blanco puro (#fff) sobre ámbar; usar #17110a.
- **Don't** volver a radios ≥ 10 px ni a tarjetas con sombra por defecto.
- **Don't** cargar fuentes fuera de Barlow, Barlow Condensed y JetBrains Mono.
- **Don't** usar el ámbar como color de texto corrido largo; se reserva a cifras y rótulos cortos.
