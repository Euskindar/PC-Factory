# Backlog OCR — triaje persistente de hallazgos

Fuente: informe consolidado `a1ad18f..e500194` (129 hallazgos: 4 high,
34 medium, 91 low) más los gates por tramo de la serie v0.9.5. Los registros
crudos vivían en temporales efímeros; este fichero es la fuente de verdad
permanente, verificado contra el HEAD de `develop` (`bcd2394`, release
v0.9.5; las referencias de línea de `compatibility.ts` se reajustaron
tras los commits `4cfdd77` y `25c9fc6`).

## Cómo se usa este documento (instrucción standing)

Cuando se pregunte por el punto del proyecto o no haya un paso claro para
avanzar:

1. Revisar la sección «Backlog abierto» de abajo.
2. Para cada entrada: corregirla si sigue vigente, o descartarla (moviéndola
   a «Advisories documentados») si resulta irrelevante o ya no aplica.
3. Pulir la app poco a poco: secciones cortas, una rama `feature/*` por
   clúster, verificación completa (`tsc`, `oxlint`, `vitest`, `build`,
   `audit:a11y` con 0 violaciones) y gate OCR en cada push a
   `develop`/`main`.

No re-corregir hallazgos ya resueltos: la sección «Resueltos» lista lo
verificado contra el HEAD con referencia de commit o de línea.

## Resueltos

### High

| Hallazgo | Resolución |
| --- | --- |
| 990 Pro: oferta 468,31 € duplicaba la base 229 € (p04) | Base corregida a 468,31 € en `9e22082`; política de precios documentada en `partReferencePrice()`. |
| `index.css` borraba `.part-thumb`/`.part-thumb-logo` que `PartThumb` usaba (p07) | `PartThumb` pasa a tamaño explícito vía prop `size` (atributos `width`/`height`); sin clases huérfanas. |
| `AnimatedHills` asignaba `width`/`height` duplicado (p12) | Asignación única en `resize()`; sin líneas muertas. |
| `debouncedStorage` escribía sin try/catch dentro del timer (p14) | `writeNow()` con try/catch; el fallo de cuota se degrada en silencio documentado. |
| `cleanseSelection` no eliminaría «la otra pieza» en un choque con la placa base (HIGH del gate de main) | Falso positivo en el caso general: las ramas de cpu/ram/case también comprueban contra la placa (comentario aclarado en `4cfdd77`); placa↔RAM y placa↔chasis simetrizadas en `25c9fc6`. |

### Medium (verificado contra el HEAD)

| Hallazgo | Resolución |
| --- | --- |
| `fetch.ts` `withTimeout` perdía la señal ya abortada y fugaba el listener | Propaga el estado al crearse y retira el listener en `done()` (`fetch.ts:76-88`). |
| `AnimatedHills` pausa por IntersectionObserver muerta | Observador eliminado; quedan `visibilitychange` + `prefers-reduced-motion`. |
| `tpu.ts` no aceptaba `TimeoutError` de `AbortSignal.timeout` | Acepta ambos nombres (`tpu.ts:84-88`). |
| `ErrorBoundary` no limpiaba custom/overrides antes de recargar | `clearUserData()` + `removeItem(PERSIST_KEY)` antes del `reload()` (`ErrorBoundary.tsx:44-66`). |
| Escape del panel robaba ediciones hijas; `<select>` no cerraba | `PartBox` se partió; `CategoryPicker` ignora campos editables y sí cierra con select (`CategoryPicker.tsx:201-216`). |
| `CustomPartRow` dejaba el precio editable con fila incompatible | `disabled={incompatible}` en `PartPrice` (`CategoryPicker.tsx:682`). |
| `useBuildStore` aceptaba ids `__proto__` | `RESERVED_IDS` los rechaza antes de asignar (`useBuildStore.ts:285`). |
| Cast inseguro en `tpu.ts:500` | Union `TpuCategory` nombrada y `MCP_ENDPOINTS` tipado `Partial<Record<TpuCategory, string>>`; cast documentado como seguro (`tpu.ts:22-35`). |
| `isValidCustomPart` no validaba `released`/`caseFormFactors` | Valida fecha ISO/URL y array de form factors conocidos (`useBuildStore.ts:332-352`). |
| `lastCleared` no se invalidaba al seguir trabajando | Invariante en todos los mutadores (`useBuildStore.ts:489-491` y ss.). |
| `brandAccent` con ramas muertas por categoría | Parámetro retirado de la firma y documentado (`tpu.ts:150-162`). |
| 4000D: oferta (105,90 €) por encima de la base | Base alineada a 105,90 €; política documentada en `partReferencePrice()`. |
| `storeOffers` reimplementaba «oferta más barata» con `reduce` | Helpers únicos `pricedOffersInPieceCurrency`/`cheapestOf` (`storeOffers.ts:149-183`; la insignia `best` se deriva en :319-320). |
| `.pf-store-link` desbordaba con `nowrap` | Se repliega sin overflow (`d9a7dd3`). |
| `undoClearBuild` re-inlinaba `offer ?? part.price` | El snapshot se re-deriva con `buildFromIds` (`useBuildStore.ts:519-539`). |
| `a11y-audit` solo resumía si axe salía con 0 | Resumen siempre emitido + exit combinado (`a11y-audit.mjs:181-186`). |
| `compatibility.ts` marcaba `coolerType` ausente como «ok» | Pasa a `pending` («sin datos de tipo») (`compatibility.ts:356-365`). |
| `CategoryRail` con id sin referenciar y sin estado aria | `aria-expanded` + `aria-controls` (`9900324`; `CategoryRail.tsx:67-68`). |
| `.pf-compat.fail` pintaba de rojo hitos completados | Reglas acotadas a `pending`/`fail` (`fa10024`; `index.css:303-311`). |
| rAF de resize sin rastrear en `AnimatedHills` | `resizeRafId` rastreado y cancelado en el cleanup (`AnimatedHills.tsx:35/:141-145/:156-157`). |
| `ErrorBoundary` con la persist key hardcodeada | Importa `PERSIST_KEY` del store (`ErrorBoundary.tsx:5/:60`). |
| `App` con `paused` compartido (sticky, pisados, re-render global) | Estado de pausa aislado; toasts extraídos a `ToastStack` con su propia pila (`f3b2dc5`; `App.tsx`). |
| Toasts con `role`/`aria-live` deficientes y catch silencioso del service worker | `ToastStack` extraído con roles correctos y catch documentado (`f3b2dc5`). |
| El render del resumen se letterboxeaba | El contenedor se rellena sin letterboxeo (`3aa74fe`). |
| Foco de búsqueda/filtros fuera del anillo compartido | Coincide con el anillo `focus-visible` compartido (`8970c1d`). |
| `.pf-rail-name.is-empty` declarado dos veces | Una sola declaración (`0a9b764`). |
| `SummarySidebar` con ternarios anidados y `psuOk` duplicado | Ya no existen en el componente (reestructurado durante la serie; sin `psuOk`/`aria-valuenow`). |
| `ErrorBoundary` mostraba el `raw` en producción y el catch era silencioso | En prod muestra `FALLBACK_MESSAGE` (`ErrorBoundary.tsx:82-84`); el fallo se registra con `console.error` documentado (:37/:80). |
| `pre-push` reecoaba el argumento problemático al abortar | Mensaje fijo sin eco del argumento (`pre-push:164`). |
| `a11y-audit` mataba solo el proceso hijo en timeout | `taskkill /T /F` del árbol completo + listener de error del killer (`a11y-audit.mjs:133-142`). |
| `storeOffers` con `hostOfUrl` y parseos de URL duplicados | Eliminados en el refactor `8ce51b4` (lecturas y parseos únicos). |
| `tpu.ts` no validaba los campos numéricos de la caché | Validación añadida en `bcd2394`; lista de campos y predicados unificados en `1a64d3e`. |

### Low (representativa; el resto de lows del informe fueron absorbidos por los fixes anteriores)

| Hallazgo | Resolución |
| --- | --- |
| `.pf-rail-item.is-filled` muerto en `index.css` | Retirado; sin referencia en el código actual. |
| `.pf-picker-origin-estimated` sin uso | Retirado de `index.css`. |
| `.pf-rail-clear` fuera de su bloque | Resuelto/reubicado en la reorganización CSS de la serie. |
| Newlines finales faltantes (parcial) | `vitest.config.ts`, `SummarySidebar.tsx`, `compatibility.ts` y `debouncedStorage.ts` ya los tienen; quedan 5 en el backlog. |

## Advisories documentados (sin cambio, decisión consciente)

| Hallazgo | Motivo |
| --- | --- |
| Stacking de toasts en 2 niveles | Diseño intencional de la pila. |
| `--pf-header-h: 125px` fijo | Valor acordado para el layout del header. |
| `.pf-toast-info` con styling muerto | Se conserva como hook de estilo futuro. |
| Hex duplicados fuera de tokens | Casos puntuales sin ganancia real en tokenizar. |
| `storeIdForHost` | Abstracción deliberada del mapeo tienda→host. |
| `compatibility.ts:234-235` | Comportamiento correcto tras el pase de la serie. |
| `pdf.ts:73` | Revisado; sin acción necesaria. |
| `useBuildStore.ts:504-510` | Revisado tras los fixes de whitelists. |
| `addCustomPart` guarda la parte cruda y el build la con precio resuelto | Intencional: la definición cruda permite re-editar la parte personalizada. |
| Guard de resultado obsoleto en `PartUrlInput` | Intencional y documentado (`PartUrlInput.tsx:191-193`): cubre la edición durante la lectura. |
| Coolmod `searchUrl` con la query en el fragmento | Pendiente de verificar si Coolmod usa de verdad hash-routing (ver backlog). |

## Backlog abierto

Grupos cortos para futuras ramas `feature/*`. Cada entrada: verificar contra
el HEAD antes de tocar; si resulta irrelevante, mover a «Advisories».

### Clúster A — componentes (low)

- `HeaderStatus`: `psuHint` se anuncia dos veces (`title` en :89 y `sr-only` en
  :111); elegir un solo canal. Los ternarios anidados de `loadTone`/`psuHint`
  (:36-38) se pueden aplanar por legibilidad.
- `CategoryPicker`: al cerrar con Escape, el foco vuelve a `rail-cat-${category}`
  (:215) aunque el panel se hubiera abierto desde el quick picker; rastrear el
  origen del panel y devolver el foco al elemento que lo abrió.
- `PartPrice`: redondeo duplicado entre el formateador y la representación
  numérica; unificar en un solo punto.
- `test-setup.ts`: la lista de props «stripped» del setup de tests conviene
  derivarla del catálogo en vez de mantenerla a mano.

### Clúster B — datos y store (low)

- `debouncedStorage`: un único slot de valor pendiente para claves distintas;
  una escritura rápida de `A` seguida de `B` puede descartar el pendiente de `A`
  según el orden de volcado. Considerar un pendiente por clave.
- `money.ts`: `CURRENCY_FORMATTERS` cachea por moneda sin cota; el universo de
  monedas es finito, pero conviene documentarlo o añadir una cota defensiva.
- `catalog.ts`: el hallazgo de aliasing de caché / `CATEGORY_ORDER` citaba
  :651-665, que hoy contiene datos estáticos; re-anclar el hallazgo al código
  de caché actual antes de cualquier fix.
- `storeOffers.ts:45`: el `searchUrl` de Coolmod pone la query en el fragmento
  (`#01cc/fullscreen/m=and&q=`). Verificar contra el sitio real si Coolmod usa
  hash-routing; si lo usa, descartar el hallazgo; si no, mover la query al
  parámetro de búsqueda correcto.

### Clúster C — scripts y hooks (low)

- `a11y-audit.mjs:24`: `AXE_BIN` apunta a una ruta interna de `node_modules`
  (`@axe-core/cli/dist/src/bin/cli.js`); frágil ante actualizaciones de la dependencia.
  Preferir el binario expuesto por el paquete o `require.resolve`.
- `a11y-audit.mjs:75`: `createReadStream(file).pipe(res)` sin listener de
  `error`; un fichero que desaparezca a mitad de respuesta lanza un
  `ERR_STREAM_DESTROYED` sin capturar. Añadir `.on("error", …)`.
- `pre-push:168`: `OCR_HOME` se comprueba no vacío y con `cygpath` disponible,
  pero su contenido no se valida; un valor con metacaracteres que alcance a
  cmd.exe podría reabrir la superficie que el loop de :161-167 cierra para los
  argumentos. Validar `OCR_HOME` con el mismo patrón.

### Clúster D — cosmético (low)

- Newlines finales faltantes en: `src/components/ToastStack.tsx`,
  `src/App.tsx`, `src/components/AssemblyBox.tsx`,
  `src/components/CategoryPicker.tsx`, `src/components/CategoryRail.tsx`.

### Clúster E — `index.css` (advisory/low)

- `--border` se usa también como color de fondo (:288, :530 scrollbar);
  confirmar que la semántica del token es la deseada o separar
  `--border` (bordes) de un token de superficie.

---

Este documento es la fuente de verdad del triaje OCR del proyecto. Los
registros crudos por tramo (`gate-findings-tramo*.txt`, `ocr-report.md`) eran
artefactos de sesión y quedan sustituidos por él. La referencia cruzada
vive en `AGENTS.md` (sección «Backlog OCR persistente»).