# Layout de trabajo — fases del rediseño

Documento vivo del rediseño de la interfaz de PC Factory hacia el mundo visual
**grafito industrial + ámbar** y el layout de tres columnas tipo banco de
taller (rail de categorías · render + selector · resumen). Los tokens y
componentes visuales están en [`DESIGN.md`](../DESIGN.md); la estrategia y
matriz de pruebas, en [`docs/test-plan.md`](./test-plan.md).

## Estado

| Fase | Contenido | Estado |
| --- | --- | --- |
| Fase 1 | Reestructuración: rail, selector central y resumen | Completada en `feature/layout-fase1` (pendiente de integrar en `develop`) |
| Fase 2 | Responsive y ergonomía (escritorio, tablet y móvil) | Completada en `feature/layout-fase1` (pendiente de integrar en `develop`) |
| Fase 3 | Nombre del presupuesto y export/import JSON local | Pendiente |
| Fase 4 | Verificación final, documentación, OCR y cierre | Pendiente |

Flujo de ramas: `feature/*` → `develop` → `main`. Los push a `develop` y `main`
pasan el gate OCR pre-push; nunca se usa `--no-verify` ni `OCR_PUSH_CONFIRM=1`
sin confirmación explícita. Mientras el modelo OCR activo no resuelva por
infraestructura (proveedor sin `baseURL`), la integración en `develop` queda
pendiente.

---

## Fase 1 — Reestructuración (completada)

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

## Fase 2 — Responsive y ergonomía (completada)

Objetivo: que el banco de trabajo sea cómodo en escritorio ancho, tablet y
móvil sin duplicar superficies ni esconder el total/PDF.

- **Escritorio (>1080 px)**: el render mantiene su altura adaptativa
  (`height: clamp(220px, 30vh, 330px)`) sobre el selector, en el flujo normal.
  Se probó el render sticky, pero en ventanas de ~900 px tapaba el selector al
  desplazarse; el plan admitía la altura adaptativa como alternativa y se
  eligió esa opción. El resumen sigue siendo sticky dentro de su columna
  (`top: calc(var(--pf-header-h) + 8px)` y `.pf-side { align-self: stretch }`),
  sin generar doble scroll ni invadir el panel de rendimiento.
- **Tablet (≤1080 px)**: rail como chips horizontales con scroll y snap,
  conservando siempre visible la acción Vaciar y el contador; servicio de
  montaje integrado como fila compacta. Cada chip es bloque contenedor de su
  texto `sr-only` absoluto, de modo que el scroll horizontal del rail no
  ensancha el documento (se elimina el scroll lateral de la página).
- **Móvil (≤760 px)**: cabecera compacta de 71 px (logo, piezas, total y sello
  de versión), rail horizontal sticky justo debajo, y resumen/compatibilidad
  colapsables con un botón real (`aria-expanded`/`aria-controls`) que deja
  siempre visibles el total y el botón de PDF. Targets táctiles ≥ 44 px y foco
  visible en todos los controles.
- **Regla de oro**: ninguna acción se duplica; el rail sigue siendo el único
  lugar para seleccionar/quitar/vaciar y el resumen sigue siendo de solo
  lectura.
- **Verificación**: `src/__tests__/layoutResponsive.test.tsx` cubre F2-01..F2-06
  (22 ficheros / 304 tests en total). `npm run audit:a11y` sobre `dist/`
  servido por HTTP local: 0 violaciones. Revisión geométrica en 1440, 1080,
  768 y 390 px con Edge headless: sin desbordamiento horizontal, rail sticky a
  71 px en móvil y resumen plegado por defecto con total/PDF visibles.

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
  obligatoria del gate (0 violaciones para hacer push a `develop`/`main`). El
  OCR sigue condicionado por infraestructura: el modelo activo (`providerID:
  opencode`) no tiene `baseURL` en `~/.config/opencode/opencode.json`, por lo
  que `node scripts/ocr-review.mjs --resolve` no lo resuelve. No es un fallo
  del código.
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