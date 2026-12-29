# Plan de pruebas — PC Factory

Documento de referencia de la estrategia de tests y de la matriz de cobertura
del rediseño de layout (Fases 1–2.5 completadas y Fases 3–4 planificadas). El
estado de las fases está en [`docs/layout-phases.md`](./layout-phases.md).

## Estrategia

- **Runner**: Vitest + `@testing-library/react` + `@testing-library/jest-dom`
  sobre jsdom (`src/test-setup.ts`).
- **Niveles**:
  1. Unitarios de datos y reglas: `compatibility.ts`, `money.ts`, `pdf.ts`,
     `productUrl*`, `tpu.ts`, persistencia/validación.
  2. Unitarios de store: `useBuildStore.ts` (selección, saneo, deshacer,
     persistencia, repositorio).
  3. Componentes e integración de UI: `App.test.tsx` y
     `layoutWorkbench.test.tsx` con repositorio mockeado; `productUrlUi.test.tsx`
     para el alta por enlace; `catalogHydration.test.tsx` para hidratación.
  4. Revisión visual manual en navegador (1440, 1080, 768, 390 px) y
     `npm run audit:a11y` (axe-core sobre `dist/` servido por HTTP local; usa
     Chrome o, si no hay, Edge). Es obligatorio en el gate OCR: 0 violaciones.
- **Comandos**:

  ```powershell
  npm run lint
  npx tsc -p tsconfig.app.json --noEmit
  npx vitest run
  npm run build
  npm run audit:a11y
  ```

- **Convenciones**: cada test describe comportamiento observable en español;
  se usan roles y etiquetas accesibles (`getByRole`, `getByLabelText`), se
  evita depender del color y se aíslan las pruebas de UI reseteando el store y
  `localStorage` en `beforeEach`. Los tests de UI que necesiten CPU/GPU/SSD
  mockean `src/data/repository.ts` porque el catálogo local no sirve esas
  categorías (las hidrata TPU).

## Cobertura actual — Fases 1, 2 y 2.5 completadas

Total actual: **22 ficheros de test, 309 tests** (incluye los 14 tests de
`layoutWorkbench.test.tsx` y los 10 de `layoutResponsive.test.tsx`). La suite
completa debe quedar en verde antes de integrar cada fase.

| Fichero | Área | Qué cubre |
| --- | --- | --- |
| `src/__tests__/App.test.tsx` | Integración UI | Cabecera (barra de compatibilidad y carga de la fuente), rail de 8 categorías, apertura/cierre y toggle de categoría, selección de CPU/placa/RAM/GPU, bloqueo por incompatibilidad y resolución quitando la pieza en conflicto, total, rendimiento, PDF incompleto, Vaciar + Deshacer, montaje con checkbox único, atajo `/`, búsqueda, filtros, orden por fecha, piezas custom, `pf-hills` |
| `src/__tests__/layoutWorkbench.test.tsx` | Fases 1 y 2.5 | Dinámica del rediseño y estado de build en la cabecera (ver tabla WC) |
| `src/__tests__/layoutResponsive.test.tsx` | Fases 2 y 2.5 | Rail horizontal, render dentro del resumen, cabecera con estado, rail sticky, objetivos táctiles y no duplicidad (ver tablas F2 y F2.5) |
| `src/__tests__/compatibilityChecks.test.ts` | Reglas | `getCompatibilityChecks`: 6 checks en orden, labels/ids/detalle, build vacía pendiente, build compatible ok, los 6 fallos con su motivo exacto, refrigeración líquida, GPU custom sin longitud, build parcial |
| `src/__tests__/productUrlUi.test.tsx` | Alta por enlace | `PartUrlInput` en el panel, estado del formulario, errores |
| `src/__tests__/persistence.test.tsx`, `persistenceValidation.test.ts`, `catalogHydration.test.tsx`, `customPartCompatibility.test.ts` | Persistencia / datos | Rehidratación, validación, hidratación de catálogo, compatibilidad de piezas custom |
| `src/__tests__/errorBoundary.test.tsx`, `productThumb.test.tsx` | Robustez / UI | Error boundary y miniaturas |
| `src/__tests__/productFetch.test.ts`, `productJina.test.ts`, `productManual.test.ts`, `productSpecs.test.ts`, `productUrl.test.ts`, `productUrlFormState.test.ts`, `productUrlStores.test.ts` | Extracción de producto | Extracción por URL, tiendas, especificaciones |
| `src/__tests__/money.test.ts`, `pdf.test.ts`, `tpu.test.ts`, `helpersEfficiency.test.ts` | Datos / exportación | Moneda, PDF, TPU y utilidades |

### Tests de Fase 1 y 2.5 (`layoutWorkbench.test.tsx`)

| ID | Test | Comportamiento verificado |
| --- | --- | --- |
| WC-01 | Solo una categoría activa; cerrar y reabrir por acceso rápido | `aria-current` único, cierre al pulsar la activa, estado vacío y `role="group"` de acceso rápido |
| WC-02 | Seleccionar mantiene el selector abierto | Cabecera del selector con pieza/precio, rail con pieza/precio/estado, contador `1/8`, total y `~250 W` en la cabecera; el resumen conserva el total `479 €` y ya no muestra progreso de componentes |
| WC-03 | Cambiar de pieza en la misma categoría reemplaza la selección | El rail y el total reflejan la nueva pieza, no queda rastro de la anterior |
| WC-04 | Quitar desde el rail limpia build, selector y total | Desaparece nombre/precio/`Quitar`, el selector vuelve a «Selecciona procesador», total `0 €` |
| WC-05 | El resumen no duplica piezas, precios, quitar, vaciar ni checkboxes | El resumen conserva solo total y PDF entre los controles existentes |
| WC-06 | Vaciar en el rail, deshabilitado vacío y Deshacer | Botón en el rail, estado `disabled`, toast «Build vaciada» y restauración |
| WC-07 | Servicio de montaje desde el rail | Checkbox único fuera del resumen, total `30 €`, fila `on` |
| WC-08 | Compatibilidad completa en cabecera | 6 hitos `.ok`, contador `6/6`, `progressbar` «Progreso de compatibilidad» con `aria-valuenow=6`, subtítulo «Build compatible · todos los checks superados» y texto `sr-only` «Socket CPU: correcto»; PDF habilitado |
| WC-09 | Aviso de incompatibilidad en cabecera | `.pf-compat.fail`, contador `0/6`, subtítulo «Socket CPU» + motivo del socket, `aria-valuenow=0` y `aria-valuetext` «0 de 6 comprobaciones correctas, 1 aviso», 1 hito `fail` y 5 `pending` |
| WC-10 | Carga de la fuente en cabecera | `475 W / 750 W · 63%`, chip `ok`, `aria-valuenow=63`, tramo `ok`, recomendación ≥ 594 W en `title` y `sr-only` |
| WC-11 | Fuente insuficiente en cabecera | `475 W / 450 W · 106%`, «Potencia insuficiente: se recomiendan 594 W», chip `err`, `aria-valuenow=100`, tramo `err` |
| WC-12 | Total multi-moneda | Suma separada por moneda sin conversión (`479 € + 99 US$`) |
| WC-13 | PDF incompleto | Clase `pf-summary-pdf-off`, `aria-disabled`, aviso de 8 piezas y toast al pulsar |
| WC-14 | Build vacía en cabecera | 6 hitos `pending`, contador `0/6`, subtítulo «Socket CPU» + «Elige CPU y placa base», chip `idle` con `~195 W`, `aria-valuetext` «Sin fuente seleccionada» |

### Tests nuevos de compatibilidad (`compatibilityChecks.test.ts`)

| ID | Test | Comportamiento verificado |
| --- | --- | --- |
| CC-01 | Build vacía | 6 checks en orden con ids/labels exactos, todos `pending` |
| CC-02 | Build compatible | 6 `ok` con detalles esperados (socket, RAM, formato, GPU, disipador, fuente) |
| CC-03..08 | Fallos | Socket, RAM, formato placa/chasis, largo GPU, altura disipador aire, fuente insuficiente: `fail` y motivo igual a `getCompatibilityIssues` |
| CC-09 | Refrigeración líquida | `ok` con «Líquida · sin límite de altura» |
| CC-10 | GPU custom sin `length` | `pending` «Sin medidas de longitud» |
| CC-11 | Solo CPU | Todos los checks dependientes quedan `pending` |

### Tests de Fase 2 y 2.5 (`layoutResponsive.test.tsx`)

| ID | Test | Comportamiento verificado |
| --- | --- | --- |
| F2-01 | Rail horizontal ≤1080 | Cabecera (contador `0/8` + Vaciar) antes de la lista, 8 chips, `flex-direction: row`, `overflow-x: auto`, snap y fila de servicio táctil; cada chip contiene su `sr-only` (`position: relative`); el rail es `static` con `align-self: stretch` y `overflow: visible` para no ensanchar la página |
| F2-02 | Render en el resumen | `.pf-render` dentro del resumen (sin leyenda ni lista), centro solo con `.pf-picker`, resumen con Total y PDF y sin compatibilidad ni `progressbar`; render no sticky, SVG `height: clamp(150px, 21vh, 210px)`, resumen sticky a `calc(var(--pf-header-h) + 8px)`, `--pf-header-h: 125px` y rejilla de dos filas con rendimiento en columna 2..3 fila 2 |
| F2-03 | Cabecera compacta ≤760 | Logo, piezas, total, compatibilidad y versión presentes; `flex-wrap: nowrap`, altura 48 px, estadísticas a la derecha; rail sticky a `var(--pf-mobile-header-h)` (90 px) |
| F2-04 | Estado en cabecera y resumen sin plegable | Cabecera con 6 hitos, `progressbar` de compatibilidad y de fuente y subtítulo `role="status"`; resumen sin compatibilidad, `progressbar`, toggle ni details; sin reglas CSS obsoletas de plegable/compatibilidad/leyenda |
| F2-05 | Ergonomía táctil | Objetivos ≥ 44 px en rail, búsqueda, filtros, opciones, precio, PDF y URL; foco visible ámbar en botones y campos |
| F2-06 | Sin duplicidad | Un único rail; el resumen no tiene Vaciar, quitar ni checkboxes; su único botón es Descargar PDF |
| F2.5-01 | Centro solo selector y resumen mínimo | Centro con un único hijo `.pf-picker` (también al abrir categoría), sin render; resumen con exactamente dos bloques (render + pie) y sin compatibilidad |
| F2.5-02 | Estado de build en la cabecera | `progressbar` de compatibilidad `0..6`, 6 hitos, subtítulo `role="status"` con el primer pendiente, chip de fuente y versión; el resumen no repite compatibilidad ni fuente |
| F2.5-03 | Rail sticky en escritorio | Rail con 8 chips, `position: sticky`, `top: calc(var(--pf-header-h) + 8px)`, `align-self: start`, `max-height: calc(100vh - var(--pf-header-h) - 16px)`, `overflow-y: auto` y `grid-row: 1 / span 2`; en ≤1080 layout en columna flex, resumen estático y `.pf-side` sin altura mínima |
| F2.5-04 | Avisos centrados y apilados | Pila `.pf-toast-stack` fija al pie (`left: 0`, `right: 0`, `bottom: 22px`, `column-reverse`, `align-items: center`, `gap: 10px`, `pointer-events: none`); `.pf-toast` en flujo normal (`position: relative`, `pointer-events: auto`, `width: fit-content`, `max-width: min(560px, 100%)`) sin `transform: translateX`; sin reglas hermanas `.pf-toast + .pf-toast`. En navegador: centro a 0 px del centro del viewport y 10 px de separación en 1440 y 390 px |

## Pruebas planificadas — Fases restantes

Las siguientes pruebas se crearán al implementar cada fase; no están todavía
en la suite para no introducir tests de funcionalidad inexistente. Cuando se
implementen, se añadirán a los ficheros indicados y se actualizará esta tabla.

### Fase 3 — Nombre del presupuesto y JSON local

| ID | Test planificado | Objetivo / fichero |
| --- | --- | --- |
| F3-01 | Editar el nombre del presupuesto, persistirlo y rehidratarlo | `budgetTransfer.test.tsx` + `persistenceValidation.test.ts` |
| F3-02 | El PDF incluye el nombre del presupuesto (y encabezado por defecto si falta) | `pdf.test.ts` |
| F3-03 | Exportar JSON descarga un archivo con esquema versionado (nombre, piezas, custom, servicio, overrides) sin red | `budgetTransfer.test.tsx` (mock de `URL.createObjectURL`/ancla) |
| F3-04 | Importar un JSON exportado restaura la build completa (round-trip) | `budgetTransfer.test.tsx` |
| F3-05 | Importar JSON inválido o versión desconocida muestra toast de error y no altera la build | `budgetTransfer.test.tsx` |
| F3-06 | Importar con build actual pide confirmación y ofrece «Deshacer» | `budgetTransfer.test.tsx` |
| F3-07 | El import re-resuelve contra el repositorio activo, limpia incompatibles y conserva monedas | `budgetTransfer.test.tsx` |
| F3-08 | La exportación no usa CSV, enlaces externos ni backend | Revisión de código / test de no-fetch |

### Fase 4 — Verificación y cierre

| ID | Verificación | Evidencia |
| --- | --- | --- |
| F4-01 | Suite completa (`npx vitest run`), `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm run build` | Salida con exit code 0 y recuento de tests |
| F4-02 | Revisión visual 1440 / 1080 / 768 / 390 px | Capturas o comprobación en navegador integrado |
| F4-03 | `npm run audit:a11y` (Chrome o Edge; sirve `dist/` por HTTP local) | Informe `audit.json` con 0 violaciones (bloquea el push igual que OCR) |
| F4-04 | Documentación sincronizada (`DESIGN.md`, `README.md`, `PRODUCT.md`, docs de fases y plan de pruebas) | Diff revisado |
| F4-05 | Gate OCR y push a `develop` con confirmación explícita; árbol limpio | Salida del hook y `git status` |

## Checklist manual de verificación visual

- **1440 px**: cabecera con fila de estado (barra de 6 hitos de compatibilidad
  con subtítulo, chip de potencia de la fuente y versión); rail izquierdo sticky
  con las 8 categorías + servicios y scroll propio si hace falta; centro solo
  con el selector de la categoría activa; resumen sticky a la derecha con render
  compacto sin leyenda, total multi-moneda y PDF; panel de rendimiento debajo
  del centro y el resumen, a la derecha del rail.
- **1080 y 768 px**: las tres columnas se apilan; el rail es una fila de chips
  con scroll horizontal y snap, con contador y Vaciar visibles encima, estirado
  al ancho del layout para no provocar scroll lateral en la página; el servicio
  de montaje queda como fila compacta; el resumen queda estático bajo el
  selector.
- **390 px**: cabecera de 90 px con logo, piezas, total, fila de estado
  (compatibilidad/fuente) y versión; rail sticky justo bajo la cabecera; resumen
  con render compacto, total y PDF siempre visibles, sin plegable; objetivos
  táctiles ≥ 44 px y foco visible.
- **Estados de pieza**: seleccionada muestra nombre, precio, `✓` y `×` en el
  rail; vacía muestra «Sin seleccionar» y `+`; incompatibles bloqueadas al
  final con motivo visible en `title`.
- **Estados de compatibilidad y fuente**: build vacía muestra 6 hitos
  pendientes, contador `0/6`, subtítulo «Socket CPU» + «Elige CPU y placa
  base» y fuente `~195 W`; al completar checks los hitos pasan a verde y con
  todo correcto el subtítulo dice «Build compatible · todos los checks
  superados»; ante un error la barra se tiñe de rojo y el subtítulo muestra el
  motivo; el chip de fuente indica consumo/potencia/porcentaje y su color
  acompaña la carga o insuficiencia.
- **Resumen**: build vacía muestra render, total `0 €`, PDF atenuado con aviso
  «Faltan 8 piezas para exportar.»; build completa muestra render, total
  correcto y PDF habilitado; sin checklist, barra de compatibilidad, fuente ni
  botón de detalle.
- **Interacciones**: `/` enfoca la búsqueda; pulsar la categoría activa la
  cierra; quitar desde el rail deja el selector en estado vacío de pieza;
  Vaciar pide deshacer.
- **Consola**: sin errores de aplicación (el 404 de `favicon.ico` es
  preexistente y ajeno al layout).
