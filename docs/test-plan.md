# Plan de pruebas — PC Factory

Documento de referencia de la estrategia de tests y de la matriz de cobertura
del rediseño de layout (Fases 1–4). El estado de las fases está en
[`docs/layout-phases.md`](./layout-phases.md).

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

## Cobertura actual — Fases 1 y 2 completadas

Total actual: **22 ficheros de test, 304 tests** (incluye los 13 tests de
`layoutWorkbench.test.tsx` y los 6 de `layoutResponsive.test.tsx`). La suite
completa debe quedar en verde antes de integrar cada fase.

| Fichero | Área | Qué cubre |
| --- | --- | --- |
| `src/__tests__/App.test.tsx` | Integración UI | Cabecera, rail de 8 categorías, apertura/cierre y toggle de categoría, selección de CPU/placa/RAM/GPU, bloqueo por incompatibilidad y resolución quitando la pieza en conflicto, total, rendimiento, PDF incompleto, Vaciar + Deshacer, montaje con checkbox único, atajo `/`, búsqueda, filtros, orden por fecha, piezas custom, `pf-hills` |
| `src/__tests__/layoutWorkbench.test.tsx` | Fase 1 | Detalle de la dinámica del rediseño (ver tabla siguiente) |
| `src/__tests__/layoutResponsive.test.tsx` | Fase 2 | Rail horizontal, render adaptativo sin solapes, cabecera compacta, resumen plegable accesible, objetivos táctiles y no duplicidad (ver tabla F2) |
| `src/__tests__/compatibilityChecks.test.ts` | Reglas | `getCompatibilityChecks`: 6 checks en orden, labels/ids/detalle, build vacía pendiente, build compatible ok, los 6 fallos con su motivo exacto, refrigeración líquida, GPU custom sin longitud, build parcial |
| `src/__tests__/productUrlUi.test.tsx` | Alta por enlace | `PartUrlInput` en el panel, estado del formulario, errores |
| `src/__tests__/persistence.test.tsx`, `persistenceValidation.test.ts`, `catalogHydration.test.tsx`, `customPartCompatibility.test.ts` | Persistencia / datos | Rehidratación, validación, hidratación de catálogo, compatibilidad de piezas custom |
| `src/__tests__/errorBoundary.test.tsx`, `productThumb.test.tsx` | Robustez / UI | Error boundary y miniaturas |
| `src/__tests__/productFetch.test.ts`, `productJina.test.ts`, `productManual.test.ts`, `productSpecs.test.ts`, `productUrl.test.ts`, `productUrlFormState.test.ts`, `productUrlStores.test.ts` | Extracción de producto | Extracción por URL, tiendas, especificaciones |
| `src/__tests__/money.test.ts`, `pdf.test.ts`, `tpu.test.ts`, `helpersEfficiency.test.ts` | Datos / exportación | Moneda, PDF, TPU y utilidades |

### Tests nuevos de Fase 1 (`layoutWorkbench.test.tsx`)

| ID | Test | Comportamiento verificado |
| --- | --- | --- |
| WC-01 | Solo una categoría activa; cerrar y reabrir por acceso rápido | `aria-current` único, cierre al pulsar la activa, estado vacío y `role="group"` de acceso rápido |
| WC-02 | Seleccionar mantiene el selector abierto | Cabecera del selector con pieza/precio, rail con pieza/precio/estado, contador `1/8`, total y `progressbar` actualizados |
| WC-03 | Cambiar de pieza en la misma categoría reemplaza la selección | El rail y el total reflejan la nueva pieza, no queda rastro de la anterior |
| WC-04 | Quitar desde el rail limpia build, selector y total | Desaparece nombre/precio/`Quitar`, el selector vuelve a «Selecciona procesador», total `0 €` |
| WC-05 | El resumen no duplica piezas, precios, quitar, vaciar ni checkboxes | El resumen conserva solo total y PDF entre los controles existentes |
| WC-06 | Vaciar en el rail, deshabilitado vacío y Deshacer | Botón en el rail, estado `disabled`, toast «Build vaciada» y restauración |
| WC-07 | Servicio de montaje desde el rail | Checkbox único fuera del resumen, total `30 €`, fila `on` |
| WC-08 | Compatibilidad completa | 6 checks con `✓`, badge «Compatible», PDF habilitado y sin aviso |
| WC-09 | Aviso de incompatibilidad | Badge «1 aviso», `✕` y texto «Aviso:» con el motivo |
| WC-10 | Carga de la fuente | `475 W / 750 W · 63%`, `aria-valuenow=63`, tramo `ok`, recomendación ≥ 594 W |
| WC-11 | Total multi-moneda | Suma separada por moneda sin conversión (`479 € + 99 US$`) |
| WC-12 | PDF incompleto | Clase `pf-summary-pdf-off`, `aria-disabled`, aviso de 8 piezas y toast al pulsar |
| WC-13 | Checks pendientes con build vacía | Badge `0/6 comprobados`, seis `○`, etiquetas presentes |

### Tests nuevos de compatibilidad (`compatibilityChecks.test.ts`)

| ID | Test | Comportamiento verificado |
| --- | --- | --- |
| CC-01 | Build vacía | 6 checks en orden con ids/labels exactos, todos `pending` |
| CC-02 | Build compatible | 6 `ok` con detalles esperados (socket, RAM, formato, GPU, disipador, fuente) |
| CC-03..08 | Fallos | Socket, RAM, formato placa/chasis, largo GPU, altura disipador aire, fuente insuficiente: `fail` y motivo igual a `getCompatibilityIssues` |
| CC-09 | Refrigeración líquida | `ok` con «Líquida · sin límite de altura» |
| CC-10 | GPU custom sin `length` | `pending` «Sin medidas de longitud» |
| CC-11 | Solo CPU | Todos los checks dependientes quedan `pending` |

### Tests nuevos de Fase 2 (`layoutResponsive.test.tsx`)

| ID | Test | Comportamiento verificado |
| --- | --- | --- |
| F2-01 | Rail horizontal ≤1080 | Cabecera (contador `0/8` + Vaciar) antes de la lista, 8 chips, `flex-direction: row`, `overflow-x: auto`, snap y fila de servicio táctil; cada chip contiene su `sr-only` (`position: relative`) para no ensanchar la página |
| F2-02 | Escritorio sin solapes | Render dentro de `.pf-center` antes del selector, panel de rendimiento fuera del centro y después; render no sticky con altura `clamp(...)`; resumen sticky anclado a `--pf-header-h` y `.pf-side` estirado |
| F2-03 | Cabecera compacta ≤760 | Logo, piezas, total y versión presentes; `flex-wrap: nowrap`, altura 48 px, estadísticas a la derecha; rail sticky a `var(--pf-mobile-header-h)` (71 px) |
| F2-04 | Resumen plegable accesible | Botón real con `aria-expanded`/`aria-controls`, detalle colapsado por defecto, total y PDF fuera del bloque plegado, apertura/cierre con `+`/`−`; visible solo en móvil |
| F2-05 | Ergonomía táctil | Objetivos ≥ 44 px en rail, búsqueda, filtros, opciones, precio, PDF, URL y botón de detalle; foco visible ámbar en botones y campos |
| F2-06 | Sin duplicidad | Un único rail; el resumen no tiene Vaciar, quitar ni checkboxes; sus únicos botones son PDF y el pulsador de detalle |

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

- **1440 px**: rail (8 categorías + servicios) a la izquierda, render compacto
  de altura adaptativa sobre el selector en el centro, resumen sticky a la
  derecha; el render no es sticky y no tapa el selector; el resumen no muestra
  piezas ni precios por pieza.
- **1080 y 768 px**: las tres columnas se apilan; el rail es una fila de chips
  con scroll horizontal y snap, con contador y Vaciar visibles encima; el
  servicio de montaje queda como fila compacta; no aparece scroll horizontal
  en la página.
- **390 px**: cabecera de 71 px con logo, piezas, total y versión; rail sticky
  bajo la cabecera; resumen con total y PDF siempre visibles y botón «Detalle
  de compatibilidad y carga» (`aria-expanded`) que pliega la carga de la fuente
  y la compatibilidad; objetivos táctiles ≥ 44 px.
- **Estados de pieza**: seleccionada muestra nombre, precio, `✓` y `×` en el
  rail; vacía muestra «Sin seleccionar» y `+`; incompatibles bloqueadas al
  final con motivo visible en `title`.
- **Resumen**: build vacía `0/8`, total `0 €`, PDF atenuado con aviso «Faltan
  8 piezas para exportar.», compatibilidad `0/6 comprobados`; build completa
  total correcto, PDF habilitado, badge «Compatible» y 6 checks `✓`.
- **Interacciones**: `/` enfoca la búsqueda; pulsar la categoría activa la
  cierra; quitar desde el rail deja el selector en estado vacío de pieza;
  Vaciar pide deshacer.
- **Consola**: sin errores de aplicación (el 404 de `favicon.ico` es
  preexistente y ajeno al layout).