# Backlog OCR — triaje persistente de hallazgos

Fuente: informe consolidado `a1ad18f..e500194` (129 hallazgos: 4 high,
34 medium, 91 low) más los gates por tramo de la serie v0.9.5. Los registros
crudos vivían en temporales efímeros; este fichero es la fuente de verdad
permanente. Última verificación cruzada: 2026-12-28 (DeepSeek free de
OpenCode) contra `develop` (`4c77e24`); las referencias de línea de
`compatibility.ts` se reajustaron tras `4cfdd77` y `25c9fc6`.

## Cómo se usa este documento (instrucción standing)

En cada OCR exitoso —gate de push a `develop`/`main` completado
(`status === "complete"`) sin hallazgos high/critical que bloqueen el push, o
revisión manual `npm run review` con informe completo—, **antes** de borrar
los artefactos transitorios (`review.json`, `last-review.json`,
`active-config/` y sesiones):

1. **Registrar los low/medium que quedan atrás**: volcar en «Backlog abierto»
   solo los hallazgos low/medium nuevos (los ya listados se anotan como
   «reiterado en `<tramo>`»; no se tocan los «Advisories documentados»),
   agrupados por clúster, con `archivo:línea` verificado contra el HEAD
   actual, el tramo revisado (`from..to`, o «working tree» en revisión
   manual) y la fecha. Los high/critical no se registran: bloquean el push y
   se corrigen en el ciclo actual. Si el OCR fue parcial o cortado por
   timeout, registrar lo recolectado marcado como *parcial*.
2. **Verificar los previos**: contrastar cada entrada del backlog abierto
   con el código del HEAD actual y el árbol de trabajo de la rama en curso
   (no solo los últimos commits); las corregidas pasan a «Resueltos» (con
   commit o `archivo:línea`) y las irrelevantes o ya no aplicables a
   «Advisories documentados». Si un hallazgo de «Resueltos» reaparece en un
   OCR: verificar contra el HEAD; si ya no existe, anotar «reiterado en
   `<tramo>`: falso positivo»; si existe de verdad, reabrir en «Backlog
   abierto» como regresión con la referencia del commit-resolución.
3. **Los nuevos son la cola de futuros parches**: cada clúster se ataca en
   una rama `feature/*` corta, con verificación completa (`npm run lint`,
   `npm run test`, `npm run build`, `npm run audit:a11y` con 0 violaciones)
   y gate OCR en cada push a `develop`/`main`.

Avisar al usuario de forma breve, una vez por OCR, cuando haya cambios:
clúster, nº de entradas nuevas o reiteradas, cambios de estado y qué se le
pide (aprobar corrección, descartar o dejar como advisory). El agente puede
implementar la corrección en `feature/*` sin gate, pero un veredicto solo
pasa a «Resueltos»/«Advisories» con el visto bueno del usuario.

No re-corregir hallazgos que ya figuran en «Resueltos» ni re-discutir
«Advisories documentados».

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
| `catalog.ts`: aliasing de caché / `CATEGORY_ORDER` (cita obsoleta :651-665) | Caché re-anclada y congelada en `catalog.ts:689-711` (commit `4b8e42c`; test `helpersEfficiency.test.ts:70-79`); las líneas `:651-665` son datos estáticos (verificado 2026-12-28). |
| `a11y-audit.mjs`: `AXE_BIN` apuntaba a una ruta interna de `node_modules` | `resolveAxeBin()` lee `bin.axe` del `package.json` de `@axe-core/cli` vía `createRequire` y lo une al directorio del paquete (verificado 2026-12-28). |
| `a11y-audit.mjs`: `createReadStream(file).pipe(res)` sin listener de `error` | `stream.once("error", …)` destruye la respuesta y `res.once("close", …)` destruye el stream si el cliente corta (verificado 2026-12-28). |
| `pre-push`: `OCR_HOME` sin validar metacaracteres | El `case` de metacaracteres del loop de argumentos se aplica también a `OCR_HOME` antes de construir `_ocr_cmd`; aborta con mensaje fijo (verificado 2026-12-28). |
| `pre-push`: validación de `OCR_HOME` solo dentro de la rama con `cygpath` | Validada siempre que no esté vacía en la rama `Linux*` mediante `_ocr_has_cmd_meta()`, también sin `cygpath` (`2d5f236`). |

### Low (representativa; el resto de lows del informe fueron absorbidos por los fixes anteriores)

| Hallazgo | Resolución |
| --- | --- |
| `.pf-rail-item.is-filled` muerto en `index.css` | Retirado; sin referencia en el código actual. |
| `.pf-picker-origin-estimated` sin uso | Retirado de `index.css`. |
| `.pf-rail-clear` fuera de su bloque | Resuelto/reubicado en la reorganización CSS de la serie. |
| Newlines finales faltantes | `vitest.config.ts`, `SummarySidebar.tsx`, `compatibility.ts` y `debouncedStorage.ts` ya los tenían; los 5 restantes (`ToastStack.tsx`, `App.tsx`, `AssemblyBox.tsx`, `CategoryPicker.tsx`, `CategoryRail.tsx`) llevan `\r\n` final desde 2026-12-28. |
| `pre-push`: patrón de metacaracteres duplicado | Extraído a `_ocr_has_cmd_meta()`, compartido por la validación de argumentos y de `OCR_HOME` (`2d5f236`). |
| `a11y-audit.mjs`: `resolveAxeBin()` colapsaba cualquier fallo en `null` | Devuelve `{ bin, error }` y `fail()` distingue el paquete/manifiesto no resoluble del binario declarado ausente, mostrando la causa real (`2d5f236`). |
| `PartPrice`: redondeo duplicado; `onCommit(parsed)` emitía el valor sin redondear frente al redondeo del formateador | Helper único `roundCents()` en `money.ts`; `PartPrice` emite el valor redondeado y `setPartPrice` lo comparte (misma fuente de verdad); test de 3 decimales en `moneyRounding.test.ts`. Registrado en el gate `ee89167..e75b68d`, corrección aprobada por el usuario el 2026-12-28 (`b462f38`). |
| `HeaderStatus`: `psuHint` se anunciaba dos veces (`title` del chip y texto `sr-only` duplicado); ternarios anidados de `loadTone`/`psuHint` | Canal único: se conserva el `title` del chip (único acceso visible para ratón, mismo patrón que `PartPrice`) y se retira el `sr-only` duplicado; ternarios aplanados a los helpers `loadToneFor`/`psuHintFor`; asserts de `layoutWorkbench.test.tsx` actualizados al atributo `title`. Registrado en el gate `ee89167..e75b68d`, corrección aprobada por el usuario el 2026-12-28 (`1812560`). |
| `StoreLinks.tsx:19-20`: atributos fijos `width="14" height="14"` de la lupa redundantes con el CSS `1em` (el CSS gana; nunca se renderizaba a 14 px) | Atributos fijados a `width="1em" height="1em"` (fuente de verdad única con el CSS y degradado razonable sin hoja de estilos), con assert en `storeLinks.test.tsx`; registrado en el gate `ee89167..e75b68d`, corrección aprobada por el usuario el 2026-12-28 (`794193d`). |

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
| Coolmod `searchUrl` con la query en el fragmento | Falso positivo verificado 2026-12-28 (DeepSeek): Coolmod usa Doofinder con `url_hash: true` (store `01cc0dde-…`, layout Fullscreen) y `storeOffers.ts:42-46` coincide con el hash-routing vigente (tests en `storeOffers.test.ts`). La config del sitio tiene `require_cookies_consent: true`: rechazar cookies puede ocultar la capa de búsqueda (comportamiento del sitio). |
| `CategoryPicker`: foco al cerrar con Escape | Intencional (verificado 2026-12-28): el botón del quick picker se desmonta al abrir el panel, así que el foco vuelve al botón del rail homólogo, ancla persistente correcta. Único detalle: el comentario de `CategoryPicker.tsx:213-214` dice «el botón del rail que lo abrió» sin ser siempre cierto. |
| `test-setup.ts`: lista de props «stripped» del mock de framer-motion | Intencional (verificado 2026-12-28): no hay catálogo de props del que derivarla; la lista cubre las usadas (`initial`/`animate`/`exit`/`transition`) y solo afecta a tests. Ampliar si se añade una prop nueva. |
| `debouncedStorage`: un único slot de pendiente | Supuesto documentado (verificado 2026-12-28): una sola clave persistida (`PERSIST_KEY`); el riesgo A→B es inalcanzable hoy. Revisar si aparece una segunda clave. |
| `money.ts`: `CURRENCY_FORMATTERS` sin cota | Intencional (verificado 2026-12-28): divisas acotadas por `isValidCurrency` (ISO de 3 letras); una cota defensiva no aporta. |
| `--border` usado como fondo/scrollbar | Intencional (verificado 2026-12-28): token neutro de línea reutilizado como relleno de pistas/scrollbar; separar un token de superficie no aporta. |

## Backlog abierto

Grupos cortos para futuras ramas `feature/*`. Cada entrada: verificar contra
el HEAD actual antes de tocar; si resulta irrelevante, mover a «Advisories».
Última verificación cruzada: 2026-12-28 (DeepSeek free de OpenCode) contra
`develop` `4c77e24`.

### Clúster E — HeaderStatus (medium)

- `HeaderStatus.tsx` (chip `pf-psu-chip`): la retirada del `sr-only` del
  `psuHint` — que deja solo el `title` como canal — es una regresión de
  accesibilidad: en un `role="group"` no enfocable el `title` no se anuncia
  de forma fiable (el `aria-label` gobierna el nombre accesible y el `title`
  queda como descripción dependiente del lector), mientras que el texto
  `sr-only` es contenido garantizado. Registrado desde el gate
  `b9ad05e..d7a52f0` (2026-12-28, medium; el texto completo quedó truncado
  en `review-state.json` tras la limpieza, contenido recuperado de ahí).
  Contrasta con la resolución `1812560`, que eligió `title` como canal
  único. Pendiente de veredicto del usuario: restaurar el `sr-only` y
  retirar el `title` (corrección recomendada) o documentar como advisory.

Nota: el clúster A se completó el 2026-12-28 con visto bueno del usuario
(`PartPrice` → «Resueltos», low, `b462f38`; `HeaderStatus` → «Resueltos»,
low, `1812560`), al igual que el clúster D (`794193d`); esta entrada nueva
reabre la discusión solo para el canal del hint de la fuente.

---

Este documento es la fuente de verdad del triaje OCR del proyecto. Los
registros crudos por tramo (`gate-findings-tramo*.txt`, `ocr-report.md`) eran
artefactos de sesión y quedan sustituidos por él. La referencia cruzada
vive en `AGENTS.md` (sección «Backlog OCR persistente»).