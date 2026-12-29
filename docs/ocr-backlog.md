# Backlog OCR — triaje persistente de hallazgos

Fuente: informe consolidado `a1ad18f..e500194` (129 hallazgos: 4 high,
34 medium, 91 low) más los gates por tramo de la serie v0.9.5. Los registros
crudos vivían en temporales efímeros; este fichero es la fuente de verdad
permanente. Última verificación cruzada: 2026-12-29 (DeepSeek free de
OpenCode) contra `develop` (`2db53f5`, tramo `4344a77..2db53f5`); las
referencias de línea de `compatibility.ts` se reajustaron tras `4cfdd77`
y `25c9fc6`.

## Cómo se usa este documento (instrucción standing)

En cada OCR exitoso —gate de push a `develop` completado
(`status === "complete"`) sin hallazgos high/critical que bloqueen el push
(`main` no ejecuta OCR: guard de promoción desde `develop`)—, o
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
   y gate OCR en cada push a `develop` (`main` se promociona desde `develop`
   ya revisado y no ejecuta gate propio).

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
| `a11y-audit` solo resumía si axe salía con 0 | Resumen siempre emitido + exit combinado (`a11y-audit.mjs:192-211,234-235`). |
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
| `pre-push` reecoaba el argumento problemático al abortar | Mensaje fijo sin eco del valor y patrón de `_ocr_has_cmd_meta()` ampliado a caracteres de control (`tr -d '[:cntrl:]'`, portable en dash) (`pre-push:180-204`). Reabierto el 2026-12-29: el triage previo daba por bueno `pre-push:164`, que en `32bff67` era el propio abort con eco; aprobado el 2026-12-29 (`a85e9e0`); detección portable en `c8955f1`. |
| `a11y-audit` mataba solo el proceso hijo en timeout | `taskkill /T /F` del árbol completo + listener de error del killer (`a11y-audit.mjs:177-188`). |
| `storeOffers` con `hostOfUrl` y parseos de URL duplicados | Eliminados en el refactor `8ce51b4` (lecturas y parseos únicos). |
| `tpu.ts` no validaba los campos numéricos de la caché | Validación añadida en `bcd2394`; lista de campos y predicados unificados en `1a64d3e`. |
| `catalog.ts`: aliasing de caché / `CATEGORY_ORDER` (cita obsoleta :651-665) | Caché re-anclada y congelada en `catalog.ts:689-711` (commit `4b8e42c`; test `helpersEfficiency.test.ts:70-79`); las líneas `:651-665` son datos estáticos (verificado 2026-12-28). |
| `a11y-audit.mjs`: `AXE_BIN` apuntaba a una ruta interna de `node_modules` | `resolveAxeBin()` lee `bin.axe` del `package.json` de `@axe-core/cli` vía `createRequire` y lo une al directorio del paquete (verificado 2026-12-28). |
| `a11y-audit.mjs`: `createReadStream(file).pipe(res)` sin listener de `error` | `stream.once("error", …)` destruye la respuesta y `res.once("close", …)` destruye el stream si el cliente corta (verificado 2026-12-28). |
| `pre-push`: `OCR_HOME` sin validar metacaracteres | El helper `_ocr_has_cmd_meta()` se aplica también a `OCR_HOME` antes de construir `_ocr_cmd` (y en la rama sin `cygpath`); aborta con mensaje fijo, sin eco del valor. |
| `pre-push`: validación de `OCR_HOME` solo dentro de la rama con `cygpath` | Validada siempre que no esté vacía en la rama `Linux*` mediante `_ocr_has_cmd_meta()`, también sin `cygpath` (`2d5f236`). |
| `HeaderStatus`: dejar solo el `title` como canal del `psuHint` era una regresión a11y (el `title` no se anuncia de forma fiable en un `role="group"` no enfocable) | Canal único restaurado al `sr-only` (contenido garantizado) y `title` retirado del chip; asserts de `layoutWorkbench.test.tsx` revierten al texto y niegan el atributo `title`. Registrado desde el gate `b9ad05e..d7a52f0` (2026-12-28, medium), corrección aprobada por el usuario el 2026-12-28 (`5a7ff87`). |
| `PartPrice`/`useBuildStore` emitían o persistían 0 al redondear importes positivos pequeños (`0,004`) | `rounded > 0` exigido en `PartPrice.tsx:38-39` y descarte de `rounded <= 0` en `setPartPrice` (`useBuildStore.ts:592-598`); tests de componente y de store en `moneyRounding.test.ts:54-73` y `persistence.test.tsx:291-305`. Revisión cruzada DeepSeek del tramo `4344a77..2db53f5` (2026-12-29); corrección aprobada por el usuario el 2026-12-29 (`dad4961`). |
| `roundCents` fallaba en fronteras de medio céntimo en binario (`1.005→1`, `1.015→1.01`, `0.145→0.14`) | Multiplicación escalada con `1 + Number.EPSILON` antes de `Math.round` (`money.ts:79-82`) y redondeo simétrico en signo (`c8955f1`); casos frontera añadidos en `moneyRounding.test.ts:22-28`. Revisión cruzada DeepSeek del tramo `4344a77..2db53f5`; aprobado por el usuario el 2026-12-29 (`dad4961`). |
| `AGENTS.md` afirmaba «Hallazgos = push bloqueado, siempre» pese a que el hook solo bloquea `high`/`critical` | Regla reformulada: `high`/`critical` bloquean el push; `low`/`medium` no bloquean y se registran en este backlog (`AGENTS.md`, regla 6; fichero local gitignored). Revisión cruzada DeepSeek del tramo `4344a77..2db53f5`; aprobado el 2026-12-29. |
| `a11y-audit.mjs` hacía fail-open si axe salía 0 sin escribir `audit.json` | Si `result.code === 0` y falta el informe, `fail()` aborta sin dar el gate por superado (`a11y-audit.mjs:230-234`). Revisión cruzada DeepSeek del tramo `4344a77..2db53f5`; aprobado por el usuario el 2026-12-29 (`3832d42`). |
| `pre-push`: el guard de `main` validaba contra `refs/remotes/origin/develop` fijo, rompiendo `git push origin develop main` (la ref de tracking aún apuntaba al develop anterior) | Con `develop` en el mismo push se usa su SHA destino `$to_sha` (`c8955f1`; gate `2db53f5..7c8c927`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: el guard hardcodeaba `origin` aunque `$1` fuese otro remoto o una URL | El remoto se deriva de `$1` y se rechazan destinos con `:` o `/` (`c8955f1`; gate `2db53f5..7c8c927`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: el guard de `main` usaba `refs/remotes/<remoto>/develop`, un ref de seguimiento local no autoritativo (obsoleto bloquea promociones legítimas; tras un force-push en el remoto permitía promover commits ya descartados) | SHA resuelto de forma autoritativa en el momento del push con `git ls-remote "$_main_remote" refs/heads/develop` (fallo del remoto o ref ausente → bloqueo con mensaje claro, sin eco de valores); con `develop` en el mismo push se usa su SHA destino (`d6b8062`; gate `2db53f5..6cce5c4`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: el borrado de `develop` se permitía con un aviso y exit 0 | Bloqueado con `_guard_block` (en `OCR_HOOK_DRY_RUN=1` informa y sale 0; si no, aborta citando el escape `--no-verify`) (`d6b8062`; gate `2db53f5..6cce5c4`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: el SHA de develop devuelto por `git ls-remote` podía no existir en la base de objetos local (push ajeno tras el último fetch): `merge-base` salía 128 y bloqueaba una promoción legítima con mensaje poco accionable | Presencia del objeto verificada con `git rev-parse --verify --quiet "<sha>^{commit}"` antes del `merge-base`; bloqueo con la acción concreta `git fetch <remoto> develop` (`7439bda`; gate `6cce5c4..3916f44`; `pre-push:386-388`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: `git ls-remote` era la única llamada de red del hook sin `timeout` (un remoto mudo colgaba el push) y `2>/dev/null` descartaba el diagnóstico de git | Consulta acotada con limitador y stderr capturado en el mismo stream, incluido en el mensaje de bloqueo con el código real; el parseo exige `$2 == "refs/heads/develop"` (`7439bda`, con el limitador endurecido en `37bd07c`; gate `6cce5c4..3916f44`; `pre-push:358-379`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: la ruta de `main` usaba `timeout` pelado sin comprobación de disponibilidad, incoherente con `run_ocr_review`: sin GNU `timeout` (macOS sin coreutils) o con `timeout.exe` de Windows, toda promoción a `main` se bloqueaba con «codigo 127» engañoso | Limitador resuelto por plataforma siguiendo a `run_ocr_review` (MINGW/MSYS/CYGWIN → `/usr/bin/timeout` si existe) y, si no hay limitador, degradación sin él en vez de bloqueo falso (`37bd07c`; gate `8107ff7..b77f929`; `pre-push:358-371`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: en macOS/BSD el coreutils llega como `gtimeout`, así que la ruta de `main` degradaba a `ls-remote` sin limitador y sin aviso (justo el escenario «remoto mudo cuelga el push») | Helper compartido `_resolve_timeout_cmd` (sondea `timeout` y `gtimeout`) usado por `runner_ok`, `run_ocr_review` y el guard de main; la degradación avisa por stderr (`07741e7`; gate `b77f929..d841986`; `pre-push:124-137`). Aprobado por el usuario el 2026-12-29. |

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
| `HeaderStatus`: `psuHint` se anunciaba dos veces (`title` del chip y texto `sr-only` duplicado); ternarios anidados de `loadTone`/`psuHint` | Canal único `sr-only` (el `title` quedó retirado tras el hallazgo medium del gate `b9ad05e..d7a52f0`, ver tabla Medium); ternarios aplanados a los helpers `loadToneFor`/`psuHintFor`; asserts de `layoutWorkbench.test.tsx` alineados con el canal definitivo. Registrado en el gate `ee89167..e75b68d`; primera corrección `1812560`, estado final `5a7ff87`, ambos con visto bueno del usuario el 2026-12-28. |
| `StoreLinks.tsx:19-20`: atributos fijos `width="14" height="14"` de la lupa redundantes con el CSS `1em` (el CSS gana; nunca se renderizaba a 14 px) | Atributos fijados a `width="1em" height="1em"` (fuente de verdad única con el CSS y degradado razonable sin hoja de estilos), con assert en `storeLinks.test.tsx`; registrado en el gate `ee89167..e75b68d`, corrección aprobada por el usuario el 2026-12-28 (`794193d`). |
| `extract.ts` conservaba un `Math.round` inline para el IVA pese a `roundCents` como fuente única | Ajuste de IVA con `roundCents(base.value * SPAIN_VAT_RATE)` (`extract.ts:396`; `money.ts:66-82`). Revisión cruzada DeepSeek 2026-12-29; aprobado (`dad4961`). |
| El test de `moneyRounding.test.ts` decía cubrir `onCommit` de `PartPrice` sin renderizarlo | Renombrado a lo realmente probado (`moneyRounding.test.ts:48-52`) y añadidos tests de componente con focus/change/blur (`:54-73`). Revisión cruzada DeepSeek 2026-12-29; aprobado (`dad4961`). |
| Newlines finales faltantes en `moneyRounding.test.ts`, `layoutWorkbench.test.tsx`, `compatibilityChecks.test.ts` y docs (`ocr-backlog.md`, `AGENTS.md`, `layout-phases.md`, `test-plan.md`) | Añadidos (tests en `dad4961`; docs en `a85e9e0`). Revisión cruzada DeepSeek 2026-12-29; aprobado. |
| Comentarios contradictorios en `pre-push` sobre `OCR_HOME` en WSL (dos explicaciones opuestas) | Unificado: con `cygpath` se pasa explícitamente; sin él viaja como variable heredada (`pre-push:166-168,199-204`). Revisión cruzada DeepSeek 2026-12-29; aprobado (`a85e9e0`). |
| `pre-push` rotulaba como «push a main» aunque el gate cubría `develop` y `main` | Textos y mensajes pasaron a «develop/main» (`a85e9e0`). Tras restringir el gate a `develop` (2026-12-29), los comentarios y mensajes usan «develop» y los push a `main` pasan un guard barato: fast-forward a un commit presente en la develop del remoto destino (o en la develop que viaja en el mismo push), sin borrado ni force-push (`pre-push:2-3,275-345,480-486,707-714`). |
| `pre-push` conservaba un fallback muerto a `OCR_LLM_URL="http://localhost:8081"` | Eliminado el fallback y sus comentarios; sin URL de provider `runner_ok` omite el probe (`pre-push:419-424`), coherente con `AGENTS.md`. Revisión cruzada DeepSeek 2026-12-29; aprobado (`a85e9e0`). |
| Citas de línea obsoletas en «Resueltos» (`a11y-audit.mjs:181-186`, `:133-142`, `pre-push:164`) | Actualizadas a `a11y-audit.mjs:192-211,234-235`, `:177-188` y el mensaje del eco a `pre-push:180-204`. Revisión cruzada DeepSeek 2026-12-29; aprobado (`a85e9e0`). |
| La fila de «Resueltos» de `OCR_HOME` describía el fix como «el `case` del loop de argumentos» | Redactada con el helper real `_ocr_has_cmd_meta()`, aplicado a argumentos y a `OCR_HOME` antes de ambas ramas (`pre-push:180-204`). Revisión cruzada DeepSeek 2026-12-29; aprobado (`a85e9e0`). |
| `StoreLinks.tsx` prometía que la lupa seguía hover/focus vía `currentColor`, pero el CSS fija `--accent-soft` | Comentario corregido para reflejar que hereda el color del contenedor del valor (`StoreLinks.tsx:9-14`; `index.css:744-749`). Revisión cruzada DeepSeek 2026-12-29; aprobado (`e3881c3`). |
| Backlog: verificación cruzada desfasada (`4c77e24`) y bloque del clúster E cerrado dentro de «Backlog abierto» | Actualizada a `2db53f5` y bloque E eliminado de «Backlog abierto» (solo en tabla Medium) en el commit de triaje `1dd9b40` (2026-12-29). |
| `pre-push`: `git merge-base --is-ancestor` silenciaba stderr y cualquier error real de git se reportaba como force-push | Exit codes distinguidos (`c8955f1`); estado final en `d6b8062`: la función devuelve el código real (p. ej. 128) guardando stderr en `_main_anc_err` (`pre-push:290-301`). Aprobado el 2026-12-29. |
| `pre-push`: el guard de `main` corría antes de `OCR_HOOK_DRY_RUN` y sus mensajes no citaban `--no-verify` | En dry-run informa del bloqueo y sale 0; los abortos documentan el escape (`c8955f1`; `_guard_block` en `d6b8062`, `pre-push:303-312`). Aprobado el 2026-12-29. |
| `a11y-audit.mjs`: `existsSync(REPORT)` se evaluaba repetidamente en el bloque fail-open | Resuelto una vez en `hasReport` (`c8955f1`; `a11y-audit.mjs:230-234`). Aprobado el 2026-12-29. |
| `money.ts`: `roundCents` era asimétrico con importes negativos (`-1.015 → -1.01`) | Redondeo simétrico en signo (`c8955f1`; `money.ts:79-84`) y test en `moneyRounding.test.ts:30-35`. Aprobado el 2026-12-29. |
| `money.ts`: `roundCents` podía devolver `-0` con importes negativos pequeños (`roundCents(-0.004)`) | El resultado nulo se normaliza a `+0` (`d6b8062`; `money.ts:80-84`) con assert `Object.is(roundCents(-0.004), 0)` (`moneyRounding.test.ts:35`). Aprobado el 2026-12-29. |
| `pre-push`: `main` y borrado de `develop` en el mismo push acababa en un abort opaco de `merge-base` (128) sin pasar por el bloqueo | Caso explícito con mensaje claro vía `_guard_block` antes de usar `$to_sha` como develop (`d6b8062`; `pre-push:333-336`). Aprobado el 2026-12-29. |
| `pre-push`: `_main_check_ancestor` llamaba a `abort` directo ante un error de git, ignorando `OCR_HOOK_DRY_RUN` y sin el pie «escape: --no-verify» | Distingue 0=ancestro / 1=no ancestro / otro código=error real (p. ej. 128) con stderr en `_main_anc_err` (`pre-push:290-301`); `_main_expect_ancestor` aplica `_guard_block` al no-ancestro y aborta con código y diagnóstico para el error real (`pre-push:314-324`) (`d6b8062`). Aprobado el 2026-12-29. |
| `pre-push`: el comentario de `_main_expect_ancestor` decía «Un error real de git (codigo 2)» cuando desde `d6b8062` la función devuelve el código real (p. ej. 128) | Comentario actualizado: «se reporta con su codigo y diagnostico», sin código falso (`7439bda`; gate `6cce5c4..3916f44`; `pre-push:314-315`). Aprobado el 2026-12-29. |
| `pre-push`: el mensaje de bloqueo atribuía a `git ls-remote` un rc que podía venir del wrapper (124 = `timeout` mató la llamada, 127 = `timeout` ausente) | Se distingue 124 («excedio su limite de tiempo», remoto mudo o red muy lenta) del resto de errores de git, que conservan su código real (`37bd07c`; gate `8107ff7..b77f929`; `pre-push:372-377`). Aprobado el 2026-12-29. |
| `pre-push`: la política del limitador estaba definida en dos sitios y el comentario afirmaba seguir la de `run_ocr_review` sin ser cierto (`runner_ok` abortaba en duro; la ruta de main toleraba en silencio) | Política única en `_resolve_timeout_cmd`; la degradación avisa por stderr y el comentario real (`07741e7`; gate `b77f929..d841986`; `pre-push:116-123`, `147`, `152`, `157`, `188-191`, `374-383`). Aprobado por el usuario el 2026-12-29. |
| `pre-push`: el mensaje de timeout (124) descartaba `_main_develop_out`, que suele contener diagnóstico parcial (errores ssh/https previos al kill) | El mensaje incluye `diagnostico: ${_main_develop_out:-sin diagnostico}` (`07741e7`; gate `b77f929..d841986`; `pre-push:392-393`). Aprobado por el usuario el 2026-12-29. |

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
Última verificación cruzada: 2026-12-29 (DeepSeek free de OpenCode, revisión
de la sesión del 2026-12-28) contra `develop` `2db53f5`; tramo revisado
`4344a77..2db53f5`. Los clústeres A, D y E se cerraron el 2026-12-28 y F, G,
H, I, J, K, L, M y N el 2026-12-29 con visto bueno del usuario (`dad4961`,
`3832d42`, `a85e9e0`, `e3881c3`, `c8955f1`, `d6b8062`, `7439bda`, `37bd07c`,
`07741e7`; constan en «Resueltos»).

### Clúster O — gate `d841986..cfa9f26` (2 low; triage propuesto: advisory, pendiente de visto bueno)

Gate del 2026-12-29 (48 s, sesión `a5e4bb47`) que admitió el push del triaje
de N: 2 hallazgos low, ambos en `.githooks/pre-push` y ambos sobre el código
del clúster N (`07741e7`). Verificados contra el HEAD `cfa9f26`.

- **low** `pre-push`: a `run_ocr_review` le falta un guard defensivo contra
  `_ocr_timeout` vacío; el informe sugiere `[ -n "$_ocr_timeout" ] || abort`
  tras resolverlo (líneas 188-191). Verificado 2026-12-29: el estado es
  **inalcanzable** — el único call-site (línea 769) solo se alcanza con
  `OCR_SKIP != 1`, y con `OCR_SKIP=1` el hook sale en la línea 539 antes de
  llegar; todo camino que llega a la 769 pasó antes por `runner_ok`
  (línea 530), que aborta en duro si el limitador sale vacío
  (líneas 147/152/157). El guard solo blindaría un refactoring futuro y el
  invariante ya está documentado en el sitio (comentario 185-187).
  Precedente del backlog: cotas defensivas inalcanzables → advisory.
  **Propuesto: advisory** (pendiente de visto bueno).
- **low** `pre-push`: el mensaje de `runner_ok` en la rama MSYS (línea 147)
  cita `/usr/bin/timeout` mientras Darwin/Linux citan `timeout`/`gtimeout`.
  El propio informe confirma la consistencia («No action needed»): la rama
  MSYS solo prueba `/usr/bin/timeout`, así que el mensaje es exacto.
  **Propuesto: advisory** (pendiente de visto bueno).

---

Este documento es la fuente de verdad del triaje OCR del proyecto. Los
registros crudos por tramo (`gate-findings-tramo*.txt`, `ocr-report.md`) eran
artefactos de sesión y quedan sustituidos por él. La referencia cruzada
vive en `AGENTS.md` (sección «Backlog OCR persistente»).
