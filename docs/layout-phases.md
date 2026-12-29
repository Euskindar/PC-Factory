# Layout de trabajo — fases del rediseño

Documento vivo del rediseño de la interfaz de PC Factory hacia el mundo visual
**grafito industrial + ámbar** y el layout de tres columnas tipo banco de
taller (rail de categorías · selector · resumen con render). Los tokens y
componentes visuales están en [`DESIGN.md`](../DESIGN.md); la estrategia y
matriz de pruebas, en [`docs/test-plan.md`](./test-plan.md).

## Estado

| Fase | Contenido | Estado |
| --- | --- | --- |
| Fase 1 | Reestructuración: rail, selector central y resumen | Completada en `feature/layout-fase1` (pendiente de integrar en `develop`) |
| Fase 2 | Responsive y ergonomía (escritorio, tablet y móvil) | Completada en `feature/layout-fase1` (pendiente de integrar en `develop`) |
| Fase 2.5 | Render al resumen, compatibilidad y fuente en la cabecera, rail sticky | Completada en `feature/layout-fase1` (pendiente de integrar en `develop`) |
| Fase 3 | Nombre del presupuesto y export/import JSON local | Pendiente |
| Fase 4 | Verificación final, documentación, OCR y cierre | Pendiente |

Flujo de ramas: `feature/*` → `develop` → `main`. Los push a `develop` pasan
el gate OCR pre-push; los push a `main` no ejecutan OCR, pero un guard barato
solo permite avanzar `main` en fast-forward (sin borrado ni force-push) a un
commit ya presente en la develop del remoto destino (o en la develop que
viaja en el mismo push). Nunca se usa `--no-verify` ni
`OCR_PUSH_CONFIRM=1` sin confirmación explícita. Si el gateway local no
responde, el gate usa el modelo free activo de OpenCode; solo queda bloqueado
si ninguno de los dos responde (sin endpoint o límite de uso agotado).

---

## Fase 1 — Reestructuración (completada)

> Nota: el reparto vigente tras la Fase 2.5 está en su sección homónima; esta
> sección conserva la estructura original de la Fase 1 como historial.

### Estructura

```text
cabecera (logo · piezas · total · versión)
┌──────────────┬────────────────────────────┬──────────────────┐
│ rail         │ centro                     │ resumen          │
│ Componentes  │ BuildRender (compacto)     │ Resumen          │
│ 8 categorías │ CategoryPicker (activo)    │ progreso         │
│ Servicios    │                            │ total · PDF      │
│              │                            │ carga de fuente  │
│              │                            │ compatibilidad   │
└──────────────┴────────────────────────────┴──────────────────┘
panel de rendimiento (debajo de la rejilla)
pie
```

- **Rail izquierdo (`CategoryRail.tsx`)**: una tarjeta por categoría con
  miniatura de 40 px, rótulo en mono, nombre en Barlow Condensed (o «Sin
  seleccionar»), precio en mono ámbar cuando hay pieza, sello `✓`/`+` y botón
  `×` para quitar la pieza. La cabecera lleva contador `n/8` y **Vaciar**
  (deshabilitado si no hay build ni servicio). La fila de servicios
  (`AssemblyBox.tsx`) con checkbox único de montaje cierra el rail y muestra su
  precio.
- **Centro (`App.tsx`, `BuildRender.tsx`, `CategoryPicker.tsx`)**: el render SVG
  de la torre se muestra arriba con altura contenida
  (`clamp(220px, 30vh, 330px)`) para que el selector quede a la vista. Debajo,
  un único panel para la categoría activa: cabecera con miniatura, nombre,
  precio y quitar; alta manual por URL (`PartUrlInput`); búsqueda por texto con
  atajo `/`; filtros por categoría; piezas custom («Añadidos por enlace»);
  lista de opciones ordenada (compatibles primero, luego por fecha de salida) e
  incompatibles bloqueadas con el motivo en `title` y aviso visible. Sin
  categoría activa se muestra un estado vacío con acceso rápido a las ocho
  categorías.
- **Resumen derecho (`SummarySidebar.tsx`)**: panel sticky de solo lectura.
  No contiene lista de componentes, precios por pieza, botones de quitar,
  Vaciar ni checkboxes. Muestra contador, barra de progreso, total agrupado
  por moneda, botón de PDF con aviso de piezas faltantes, barra de carga de la
  fuente (consumo estimado / potencia con tramos `--ok`/`--warn`/`--err`) y la
  tarjeta de compatibilidad.

### Dinámica de interacción

1. **Una sola categoría activa.** `openCategory` es la categoría mostrada en
   el selector central (o `null`). `setOpenCategory(category)` fija el valor
   directamente; el rail decide cuándo alternar: pulsar la categoría activa la
   cierra y pulsar otra la sustituye.
2. **Elegir una pieza no cierra el selector.** `selectWithCompatibility` ya no
   devuelve `openCategory: null`; `addCustomPart` hereda el mismo
   comportamiento. El panel permanece en la categoría para comparar o cambiar
   de opción. El estado de la categoría activa no se persiste en
   `localStorage` (la rehidratación conserva la de la sesión actual).
3. **Todo lo referente a piezas vive a la izquierda.** Selección (rail o
   selector), cambio de pieza, precio visible, precio editable (en la opción),
   quitar pieza (`×` del rail y de la cabecera del selector) y vaciar la build
   (cabecera del rail con aviso y «Deshacer»). El resumen no duplica esos
   controles.
4. **Servicio de montaje con un único control.** Checkbox en el rail; el
   resumen solo refleja su importe en el total.
5. **Compatibilidad derivada de un motor único.** `getCompatibilityChecks(build)`
   en `src/data/compatibility.ts` devuelve siempre seis checks en orden —
   `socket`, `ram`, `formFactor`, `gpuLength`, `coolerHeight`, `psu` — con
   `status: "ok" | "fail" | "pending"` y `detail` en español, reutilizando
   `getCompatibilityIssues` y `requiredPsuWatts`. Las opciones incompatibles
   se siguen bloqueando en el selector y la selección se sanea con
   `cleanseSelection`.
6. **Accesibilidad.** Los estados no dependen del color: icono + texto (`✓`,
   `○`, `+`, `✕` con texto oculto para lectores), `aria-current` en la
   categoría activa, `aria-disabled` + `aria-describedby` en el PDF
   incompleto, `role="progressbar"` en progreso y carga de la fuente,
   `role="group"` en el acceso rápido y `aria-label` específico en cada botón
   de quitar.

### Responsive base ya incluido

- `max-width: 1080px`: las tres columnas se apilan; la cabecera del rail
  (contador + Vaciar) sigue visible y la lista de categorías pasa a scroll
  horizontal; el servicio y el resumen quedan debajo.
- `max-width: 760px`: cabecera y estadísticas compactas; tarjetas del rail con
  ancho mínimo reducido. El refinamiento completo de esta fase queda para la
  Fase 2.

### Archivos clave

- `src/components/CategoryRail.tsx`, `AssemblyBox.tsx`
- `src/components/CategoryPicker.tsx` (sustituye al antiguo `PartBox.tsx`)
- `src/components/SummarySidebar.tsx`
- `src/data/compatibility.ts` (`CompatibilityCheck`, `getCompatibilityChecks`)
- `src/store/useBuildStore.ts` (`openCategory`, `setOpenCategory`,
  `selectWithCompatibility`)
- `src/index.css` (clases `.pf-rail-*`, `.pf-picker-*`, `.pf-summary-*`,
  `.pf-compat-*`, `.pf-psu-*`)

---

## Fase 2 — Responsive y ergonomía (completada, ajustada por la Fase 2.5)

Objetivo: que el banco de trabajo sea cómodo en escritorio ancho, tablet y
móvil sin duplicar superficies ni esconder el total/PDF.

- **Escritorio (>1080 px)**: se sistematizó la altura adaptativa del render
  (`clamp(...)`) y el resumen sticky dentro de su columna
  (`top: calc(var(--pf-header-h) + 8px)` y `.pf-side { align-self: stretch }`),
  sin doble scroll ni invasión del panel de rendimiento. La Fase 2.5 traslada
  el render al resumen y convierte el rail en sticky.
- **Tablet (≤1080 px)**: rail como chips horizontales con scroll y snap,
  conservando siempre visible la acción Vaciar y el contador; servicio de
  montaje integrado como fila compacta. Cada chip es bloque contenedor de su
  texto `sr-only` absoluto y el rail se estira al ancho del layout
  (`align-self: stretch`) para no ensanchar la página.
- **Móvil (≤760 px)**: cabecera compacta, rail horizontal sticky justo debajo
  y objetivos táctiles ≥ 44 px con foco visible. En la Fase 2 el resumen era
  plegable; la Fase 2.5 elimina ese plegable, mueve compatibilidad y fuente a
  la cabecera y fija la altura real de la cabecera en 90 px.
- **Regla de oro**: ninguna acción se duplica; el rail sigue siendo el único
  lugar para seleccionar/quitar/vaciar y el resumen sigue siendo de solo
  lectura.
- **Verificación de Fase 2**: `src/__tests__/layoutResponsive.test.tsx` cubre
  F2-01..F2-06 (actualizados en la Fase 2.5). Revisión geométrica con Edge
  headless en 1440, 1080, 768 y 390 px sin desbordamiento horizontal.

---

## Fase 2.5 — Render al resumen, compatibilidad y fuente en la cabecera, rail sticky (completada)

Objetivo: liberar la columna central para el selector de componentes, llevar el
estado de la build a la cabecera y fijar el rail izquierdo mientras se recorre
la página, sin añadir ruido ni duplicar controles.

```text
cabecera (sticky, --pf-header-h: 125 px)
  fila 1: logo · piezas · total
  fila 2: barra de compatibilidad (6 hitos + subtítulo) · fuente (W / % + mini barra) · versión
┌──────────────┬────────────────────────────┬──────────────────────┐
│ rail sticky  │ centro                     │ resumen sticky       │
│ Componentes  │ solo CategoryPicker        │ render compacto      │
│ 8 categorías │ (selector de la categoría  │ (sin leyenda)        │
│ Servicios    │  activa)                   │ total · PDF          │
│ (span 2)     ├────────────────────────────┴──────────────────────┤
│              │ panel de rendimiento (bajo centro y resumen)      │
└──────────────┴───────────────────────────────────────────────────┘
```

- **Render compacto dentro del resumen (`BuildRender.tsx`, `SummarySidebar.tsx`)**: el SVG sube al resumen, sin cabecera ni leyenda de componentes; dentro del panel va sin fondo, borde ni padding propios y con altura adaptativa `clamp(150px, 21vh, 210px)`. El resumen queda reducido a render + total multi-moneda + botón de Descargar PDF (con aviso de piezas faltantes). Se eliminan del resumen el contador de componentes, la barra de progreso, la tarjeta de compatibilidad, la potencia de la fuente y el plegable móvil.
- **Centro solo para el selector (`App.tsx`)**: `.pf-center` contiene únicamente `CategoryPicker`; con el render fuera, la categoría activa se ve completa sin tener que hacer scroll en escritorio. El panel de rendimiento pasa a la segunda fila de `.pf-layout` (bajo centro y resumen, a la derecha del rail).
- **Barra de compatibilidad en la cabecera (`HeaderStatus.tsx`)**: fila `.pf-header-actions` con `role="group"` «Compatibilidad de la build» y contador `ok/6`, `role="progressbar"` «Progreso de compatibilidad» con seis `.pf-compat-milestone` y subtítulo `p.pf-compat-msg` (`role="status"`) que muestra `label` + `detail` del primer `fail` o, si no hay, del primer `pending`; con todo correcto muestra «Build compatible · todos los checks superados». Los hitos son verdes (`--ok`) al completarse y la barra pasa a tono rojo (`--err`) con el primer error como subtítulo; los pendientes quedan neutros.
- **Potencia de la fuente en la cabecera**: chip `.pf-psu-chip` (`role="group"` «Potencia de la fuente») con lectura `consumo W / potencia W · %` (o `~consumo W` sin fuente), mini barra `role="progressbar"` «Carga estimada de la fuente» con tramos `ok`/`warn`/`err`/`idle` y recomendación accesible en `title` y texto `sr-only`. En ≤760 px se oculta el rótulo «Fuente» y se conserva el valor con su barra; la versión sigue visible.
- **Rail izquierdo sticky en escritorio (`index.css`)**: `.pf-rail` ocupa las dos filas de la rejilla (`grid-row: 1 / span 2`), `position: sticky`, `top: calc(var(--pf-header-h) + 8px)`, `max-height: calc(100vh - var(--pf-header-h) - 16px)` y `overflow-y: auto`. En ≤1080 el layout pasa a columna flex y el rail vuelve a `position: static` con `align-self: stretch` para que la lista horizontal con snap no desborde la página; en ≤760 recupera `position: sticky` bajo la cabecera (`top: var(--pf-mobile-header-h)`).
- **Alturas reales**: `--pf-header-h: 125px` en escritorio y `--pf-mobile-header-h: 90px` en móvil (48 px de fila logo+stats + fila de estado + borde), medidas con Edge headless para que el sticky del rail y del resumen encaje bajo la cabecera.
- **Accesibilidad**: los hitos llevan texto `sr-only` (`etiqueta: correcto/aviso/pendiente`), la barra publica `aria-valuemin/max/now/text`, el subtítulo es `role="status"`, y la fuente expone `aria-label`, `role="progressbar"` con `aria-valuetext` y la recomendación en `title` + `sr-only`. Los estados no dependen solo del color.
- **Avisos centrados y apilados (`App.tsx`, `index.css`)**: los toasts pasan a una pila `.pf-toast-stack` fija al pie y centrada por flexbox (`flex-direction: column-reverse`, `align-items: center`, `gap: 10px`, `pointer-events: none`) en lugar de centrarse con `transform: translateX(-50%)`, que Framer Motion anulaba al escribir su `translateY` inline. Cada `.pf-toast` queda en flujo normal (`position: relative`, `width: fit-content`, `max-width: min(560px, 100%)`), así que los avisos apilados no se solapan ni se separan con reglas hermanas y siguen centrados en móvil.
- **Verificación**: `src/__tests__/layoutWorkbench.test.tsx` (14 tests) y `src/__tests__/layoutResponsive.test.tsx` (10 tests, con F2.5-01..04) actualizados; suite completa 22 ficheros / 309 tests en verde. `npm run audit:a11y` sobre `dist/` por HTTP local: 0 violaciones. Medición geométrica con Edge headless: cabecera 125 px / 90 px, sin scroll horizontal (`scrollWidth == clientWidth`) en 1440, 1080, 768 y 390, rail sticky a 133 px (top `--pf-header-h + 8px`) en escritorio y a 90 px en móvil, resumen con render compacto + total + PDF. Toasts medidos en 1440 y 390 px: centro a 0 px del centro del viewport y 10 px de separación al apilar dos avisos.

---

## Fase 3 — Nombre del presupuesto y export/import JSON local (pendiente)

Objetivo: poder nombrar el presupuesto y llevarlo entre navegadores/equipos
sin backend.

- **Nombre del presupuesto**: campo de texto en la cabecera del resumen (o
  cabecera superior, a decidir en implementación), persistido en
  `localStorage`, visible en el PDF y en el JSON exportado. Sin nombre, el PDF
  usa un encabezado por defecto.
- **Exportar JSON local**: genera un archivo `.json` descargable desde el
  navegador (Blob + `<a download>`), con versión de esquema explícita. Incluye
  nombre, selección de piezas por id, piezas custom, `assemblyService`,
  `priceOverrides` y nombre/versión de la app. No hay CSV, ni enlaces
  externos, ni llamadas de red, ni backend.
- **Importar JSON local**: lector de archivo local (o pegado) con validación
  estricta del esquema; re-resuelve piezas contra el repositorio activo,
  aplica `cleanseSelection` y muestra un resumen/confirmación antes de
  reemplazar la build actual. Errores de formato o versión desconocida se
  comunican con toast y no alteran la build. Si el import reemplaza piezas, se
  ofrece «Deshacer» como en Vaciar.
- **Restricciones**: 100 % cliente, sin cuentas, sin backend; la moneda de
  cada pieza se conserva sin conversión.

Criterios de aceptación y pruebas planificadas: `docs/test-plan.md` (bloque
F3).

---

## Fase 4 — Verificación, documentación y cierre (pendiente)

- Ejecutar `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`,
  `npm test` y `npm run build` sobre el estado final integrado.
- Revisión visual en 1440, 1080, 768 y 390 px; `npm run audit:a11y`
  (obligatorio en el gate OCR: 0 violaciones; usa Chrome o, si no hay, Edge).
- Sincronizar `DESIGN.md`, `README.md`, `PRODUCT.md`, `docs/layout-phases.md`
  y `docs/test-plan.md` con lo implementado.
- Integrar la rama en `develop` y push con confirmación explícita del usuario
  y el gate OCR activo (sin `--no-verify` ni `OCR_PUSH_CONFIRM=1` sin
  permiso). Si el OCR bloquea, corregir hallazgos y repetir la confirmación.
- Limpiar residuos temporales y comprobar `git status` limpio.

---

## Decisiones abiertas / notas

- **Gate OCR**: el test de accesibilidad `npm run audit:a11y` es parte
  obligatoria del gate (0 violaciones para hacer push a `develop`; `main` no
  ejecuta gate: un guard barato exige fast-forward a un commit presente en
  la develop del remoto destino (o en la develop del mismo push), sin borrado
  ni force-push). La develop del remoto se consulta de forma autoritativa con
  `git ls-remote` en cada push (con `develop` en el mismo push se usa su SHA
  destino) y el borrado de `develop` queda bloqueado por el hook. El
  provider integrado `opencode` (`providerID: opencode`) no tiene `baseURL` en
  `~/.config/opencode/opencode.json`; `node scripts/ocr-review.mjs --resolve`
  lo resuelve con su endpoint oficial (`https://opencode.ai/inference/openai/v1`)
  y su clave pública (o `OPENCODE_API_KEY`). El resolver prueba primero el
  default de `opencode.json` y, si su endpoint no responde, cae al modelo free
  activo de OpenCode. Timeouts por defecto calibrados con los OCR exitosos
  locales (1-5 ficheros 10s-3m; 12-24 ficheros 5-10m): `OCR_REVIEW_TIMEOUT=15`
  min, `OCR_LLM_TIMEOUT=300` s por petición y `OCR_TIMEOUT` shell =
  presupuesto × rondas del effort + petición + 60 s (1260 s con `low`).
- **`npm run audit:a11y`**: operativo con Edge (Chromium) mediante
  `scripts/a11y-audit.mjs` (sirve `dist/` en `127.0.0.1` y lanza axe-core);
  antes estaba bloqueado por falta de Chrome y por auditar `dist/index.html`
  como ruta relativa, lo que daba fallos de resolución o falsos hallazgos.
- **Hidratación TPU**: al primer render, antes de cargar TPU, CPU/GPU/SSD
  muestran «0 opciones compatibles»; un estado de carga explícito puede
  abordarse en una mejora posterior sin cambiar el layout.
- **`DESIGN.md`** es la fuente de tokens y componentes; este documento describe
  el flujo y las fases, y `docs/test-plan.md` la cobertura y las pruebas
  planificadas.
