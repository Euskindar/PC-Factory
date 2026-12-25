# Plan - Precios multi-tienda y enlaces de búsqueda por componente

> Estado: **plan completo** — fases A–D implementadas en `feature/store-offers`
> (commits `5c8c583`, `2d82c93`, `eff78bd`, `4f01cb1`, además del fix de
> accesibilidad `e7248a9` y el refactor de `StoreLinks` `804b2ab`): tipos y
> utilidades puras en `src/data/storeOffers.ts`, precedencia única en store y
> selector; catálogo con `query` curadas y lote inicial de ofertas verificadas
> más test de integridad; UI con `StoreLinks.tsx`, procedencia de precio
> visible y bloque responsive táctil en la pieza seleccionada; PDF con la
> mejor oferta directa enlazada en la columna TIENDA. La antigua fase E
> (API/sync de ofertas, afiliados, configurador automático) queda fuera del
> plan y se documenta en [§10 Mejoras futuras](#10-mejoras-futuras). Este
> documento queda como registro del diseño y de sus decisiones. Ideas basadas
> en el análisis de `tukarambuilds.com/configurador` (diciembre de 2026).
> Rama: `feature/store-offers` desde `develop`; el gate OCR solo aplica en
> push a `develop`/`main`.
>
> **Nota post-merge (`46c8e2f`):** este documento conserva el nombre histórico
> del componente. Tras integrar `feature/layout-fase1`, el selector es
> `CategoryPicker.tsx` (sustituye a `PartBox.tsx`) y las clases de precio y
> procedencia son `.pf-picker-price-wrap` y `.pf-picker-origin*` (antes
> `.pf-box-cost`/`.pf-box-origin*`). La lógica de ofertas, la precedencia de
> precios y los textos de procedencia son los mismos; el diseño de las fases
> A–D sigue vigente.

## 1. Objetivo

Mejorar cómo PC Factory enseña y gestiona el precio de cada componente:

- Partir de un **precio de referencia** por pieza (inicialmente PcComponentes
  cuando se haya verificado la ficha) y permitir **ofertas por tienda** con
  precio y URL de producto.
- Ofrecer **botones de búsqueda** en las tiendas conocidas cuando no haya
  oferta directa, para que el usuario pueda comprobar el precio él mismo.
- Mantener el **precio editable** y el override manual como hasta ahora, sin
  romper la persistencia ni los totales multi-moneda.
- Dejar preparado el modelo para que una futura API/sync de servidor rellene
  ofertas sin cambiar la UI (campo `source: "auto"` reservado y
  `PartRepository` como punto de anclaje; ver §10).

### Fuera de alcance (explícito)

- Scraping o refresco automático de precios desde el navegador (PcComponentes
  bloquea fetch directo y Jina: 403/challenge; ver `docs/custom-part-url.md`).
- Backend, cron o base de datos para sincronizar ofertas (§10).
- Programa de afiliados y envoltorios de tracking (Awin, Tradedoubler, tag de
  Amazon). Se decidirá aparte; el MVP usa enlaces públicos normales (§10).
- Conversión de monedas (se mantiene la regla actual: nada se convierte).
- Configurador automático por perfil (uso → FPS objetivo → build más barata):
  idea mayor, solo relacionada; se documenta en §10.

## 2. Evidencia del análisis de Tukaram (qué se copia y qué no)

Observado en el HTML servido, los chunks de cliente y una prueba con Edge
headless:

- El catálogo **llega embebido en el render de servidor** (`__next_f`). Tras
  seleccionar uso y objetivo, el navegador no hace ninguna petición a API de
  precios; el cliente solo pinta.
- Cada componente del catálogo lleva `id`, `slot`, `name`, `query`, `price`,
  especificaciones, `offers` por tienda (`{ price, url, updatedAt, auto }`),
  `links` de respaldo y marcas `priceCheckedAt`/`priceUpdatedAt`.
- Tiendas fijas: Amazon, PcComponentes, Coolmod y PCBox. Cada una tiene su
  plantilla de búsqueda (p. ej. PcComponentes `/buscar/?query=`) y su
  envoltorio de afiliado.
- **Precio mostrado = oferta más barata entre las tiendas con precio**; si no
  hay oferta, se usa el `price` base marcado como «estimado». El total de la
  build es la suma de esos importes.
- Los enlaces por tienda se ordenan por precio: la más barata se marca como
  «Más barato», las que tienen URL van a la ficha del producto y las que no
  tienen oferta muestran «buscar» y enlazan a la búsqueda con `query || name`.
- La actualización de ofertas ocurre **en servidor** (los `updatedAt` de las
  ofertas `auto: true` coincidían con el instante del render); las manuales
  conservaban una fecha anterior.
- No se copia: el catálogo gigante con algoritmos de selección automática, el
  sistema de afiliados ni el modelo de actualización en servidor.

## 3. Punto de partida en PC_Factory (verificado antes de la Fase A)

> Línea base histórica: el estado previo al plan. Tras A–D, `Part` tiene
> `offers`/`query`, la precedencia vive en `src/data/storeOffers.ts` y el PDF
> enlaza la mejor oferta directa; ver §5 y §6.

- `src/types.ts`: `Part` tiene `price`, `currency?`, `image`, `accent`,
  `highlights`, especificaciones y, solo en piezas custom, `source`
  (`url`, `store`, `fetchedAt`, `confidence`, `priceText`). No hay `offers` ni
  `query`.
- `src/data/catalog.ts`: catálogo estático con precios escritos a mano (EUR
  por defecto vía `DEFAULT_CURRENCY` en `src/data/money.ts`).
- `src/data/repository.ts`: interfaz `PartRepository` síncrona
  (`getPartsByCategory`, `getPartById`) con implementación local; es el punto
  previsto para una futura API/DB.
- Precio efectivo hoy:
  - `withPrice(part, priceOverrides)` en `src/store/useBuildStore.ts` aplica
    el override al meter la pieza en la build.
  - `PartBox.tsx` (el selector actual en `develop`; en el borrador inicial
    se llamó `CategoryPicker.tsx`) pinta `priceOverrides[part.id] ?? part.price`.
  - `setPartPrice` guarda el override y lo elimina si coincide con
    `part.price`.
  - Hay, por tanto, dos implementaciones equivalentes de la precedencia; la
    nueva lógica debe centralizarse en una función pura (hecho en Fase A).
- Piezas por enlace: `src/data/productUrl/` lee la ficha (fetch directo o
  `r.jina.ai`, según tienda), guarda `source` y muestra tienda + fecha en la
  fila custom; el PDF enlaza la celda TIENDA cuando hay `source.url`.
- `src/data/productUrl/stores.ts`: mapa de tiendas conocidas a host para
  favicon (incluye amazon, pccomponentes, coolmod, mediamarkt, etc.), sin
  plantillas de búsqueda.
- UI Fase 2.5: el resumen queda reducido a render + total + PDF; el selector
  muestra la pieza seleccionada, el precio editable por fila y las opciones.
  Obligaciones: objetivos táctiles ≥44 px en móvil, foco visible, sin scroll
  horizontal y `npm run audit:a11y` con 0 violaciones.

## 4. Restricciones duras

1. **PcComponentes no se puede leer desde el navegador** (403 Cloudflare con
   fetch directo y challenge con Jina). Las ofertas iniciales deben venir
   precargadas en el catálogo o de una futura API de servidor; no se intenta
   scrapear en cliente.
2. **App estática sin backend**: las ofertas del catálogo viajan en el bundle
   y solo cambian con un despliegue; las piezas custom siguen en
   `localStorage`.
3. **No inventar precios**: una oferta debe ser comprobable y llevar fecha
   (`checkedAt`). Lo que no esté verificado se muestra como «estimado».
4. **Multi-moneda**: no se convierte. Una oferta solo compite como «más
   barata» dentro de la moneda de la pieza (`part.currency ?? "EUR"`). Las
   piezas custom con otra moneda no cambian de comportamiento.
5. **Persistencia compatible**: el esquema persistido (ids de build,
   `customParts`, `priceOverrides`, versión 3) no cambia. Las ofertas del
   catálogo no se persisten; si en el futuro se guardan ofertas en piezas
   custom habrá que versionar y sanear.
6. **Accesibilidad y layout**: mismo estándar que el resto (etiquetas
   accesibles, estados no solo por color, ≥44 px en móvil, sin solapes ni
   scroll horizontal).

## 5. Diseño (implementado en A–D)

### 5.1 Modelo de datos

```ts
// src/types.ts
export type StoreId = "pccomponentes" | "amazon" | "coolmod" | "pcbox";

export interface StoreOffer {
  price: number;
  /** Ficha concreta del producto; si falta, el enlace va a la búsqueda. */
  url?: string;
  /** Moneda de la oferta; por defecto la de la pieza. */
  currency?: string;
  /** ISO 8601 de la comprobación que respalda el precio. */
  checkedAt?: string;
  /** Reservado para un futuro sync servidor→catálogo. */
  source?: "manual" | "auto";
}

export interface Part {
  // ...campos actuales
  /** Ofertas verificadas por tienda; opcional. */
  offers?: Partial<Record<StoreId, StoreOffer>>;
  /** Frase curada para buscar en tiendas; si falta, se usa `name`. */
  query?: string;
}
```

Convenciones:

- `part.price` pasa a ser el **precio base/estimado**. Sigue siendo el valor
  con el que se comportan todos los tests actuales mientras no haya ofertas.
- El precio de oferta de una pieza es la oferta más barata entre las que
  están en su moneda. `price` no se reescribe automáticamente en los datos.

### 5.2 Utilidades puras (`src/data/storeOffers.ts`)

Un módulo único, sin React ni estado, con:

- `STORES`: lista fija con `id`, etiqueta visible y generador de URL de
  búsqueda por tienda (Amazon, PcComponentes, Coolmod, PCBox; plantillas
  verificadas en la implementación. PcComponentes usa `/search/?query=`, su
  ruta vigente; el `/buscar/?query=` observado en Tukaram redirige).
- `offerPrice(part)`: mínimo de `offers` en la moneda de la pieza, o
  `undefined`.
- `partReferencePrice(part)`: `offerPrice(part) ?? part.price`.
- `effectivePartPrice(part, override)`: `override ?? partReferencePrice(part)`.
- `priceInfo(part, override)`: `{ value, origin: "override" | "offer" |
  "estimated", store? }` para que la UI pueda informar la procedencia.
- `storeLinks(part)`: devuelve por cada tienda:
  - `store`, `label`, `price` (de la oferta o `null`), `href`, `direct`
    (true si enlaza a `offer.url`; false si es búsqueda), `best` (true en la
    oferta más barata cuando hay al menos dos ofertas con precio, como
    Tukaram).
  - `href` = URL directa si existe; si no, búsqueda con
    `part.query?.trim() || part.name`, codificada con `encodeURIComponent`.
  - Para piezas custom: la tienda de `part.source.url` es enlace directo
    (mapeando su host a `StoreId` si es conocida); el resto son búsquedas.
  - Orden: ofertas con precio de menor a mayor y después las búsquedas.

La precedencia de precio queda en un solo sitio y se usa en:

- `withPrice`/`buildFromIds`/`selectPart` (`useBuildStore.ts`) y en el cálculo
  de totales existente (`partsTotal`/`budgetTotal` no cambian).
- `PartBox.tsx` para las filas y la cabecera de pieza seleccionada.
- `setPartPrice`: si el importe escrito coincide con
  `partReferencePrice(part)`, se elimina el override (antes comparaba con
  `part.price`; ahora, con el precio de referencia).
- `buildBudgetRows` (PDF) para coherencia de importes.

### 5.3 Dónde se enseñan las tiendas

Para no convertir cada fila de opción en una fila de botones (ruido y peor
ergonomía táctil), el bloque de tiendas vive en el **selector de la pieza
seleccionada**:

- `src/components/StoreLinks.tsx` nuevo: lista de enlaces/botones con
  `label` + precio (o «Buscar»), clase de mejor precio cuando aplique, y
  `target="_blank" rel="noopener noreferrer"` (más adelante se podrá añadir
  `sponsored` si se decide afiliación).
- Se inserta en `PartBox.tsx` bajo la zona de la pieza seleccionada
  (`.pf-picker-head`/`.pf-picker-meta`), tanto si es del catálogo como custom.
  Si no hay pieza seleccionada no se muestra.
- Nombre accesible explícito: «Ver {nombre} en {tienda} por {precio}» cuando
  hay URL directa; «Buscar {nombre} en {tienda}» cuando es búsqueda; si hay
  precio pero la URL es de búsqueda, se indica en el texto accesible que el
  precio es de referencia. El estado «Más barato» se comunica con texto, no
  solo con color.
- Procedencia junto al precio seleccionado:
  - «Estimado» si `origin === "estimated"`.
  - «Revisado el {fecha}» con la tienda de la oferta más barata si
    `origin === "offer"`.
  - «Ajustado a mano» si `origin === "override"`.
- Las filas de opciones conservan su `PartPrice` editable; si el precio
  pintado no es el de la oferta, el `title` del campo lo aclara. No se añaden
  botones por fila en el MVP.
- En móvil el bloque envuelve en varias líneas (`flex-wrap`) y cada enlace
  cumple ≥44 px de alto; los tests de CSS/UI nuevos se centralizan en
  `src/__tests__/storeLinks.test.tsx` (no existe `layoutResponsive.test.tsx`
  en el repo, no se inventa un fichero para el plan).
- El resumen lateral no se toca (sigue siendo render + total + PDF).
- **Implementado (Fase C)**:
  - `src/components/StoreLinks.tsx`: `ul.pf-store-links` con un
    `li.pf-store-item > a.pf-store-link` por entrada de `storeLinks(part)`;
    valor visible precio o «Buscar»/«Ver ficha», clase `pf-store-link-best` y
    etiqueta visible «Más barato»; `aria-label`/`title` descriptivos y
    `target="_blank" rel="noopener noreferrer"`.
  - `PartBox.tsx`: cabecera con `.pf-box-cost` (`.pf-box-price` +
    `.pf-box-origin pf-box-origin-{origin}`: «Estimado», «Revisado el
    {fecha} · {tienda}» o «Ajustado a mano») y `StoreLinks` solo cuando hay
    pieza seleccionada; `priceFieldTitle` aclara en el `title` del campo si el
    precio pintado viene de oferta/override/estimación.
  - `PartPrice.tsx`: prop opcional `title` que sustituye al título por
    defecto del input.
  - `src/index.css`: estilos `.pf-box-cost`, `.pf-box-origin*`, `.pf-store-*`
    con tokens existentes; en `max-width: 760px` los enlaces suben a 44 px de
    alto y el bloque envuelve sin scroll horizontal.
  - Tests en `src/__tests__/storeLinks.test.tsx`: componente directo
    (enlace directo, búsqueda, «Más barato»), pieza custom de tienda
    desconocida, procedencia/estimado en filas, override «Ajustado a mano» y
    dos comprobaciones estáticas del CSS (wrap y ≥44 px en móvil).

### 5.4 PDF

La columna TIENDA/URL de `buildBudgetRows` enlaza la mejor oferta directa
cuando el precio efectivo viene de una oferta con ficha; las piezas estimadas
o con override manual siguen sin enlace. Antes de la Fase D solo enlazaba
piezas custom.

- **Implementado (Fase D)**:
  - `bestOfferLink(part)` en `storeOffers.ts`: la oferta más barata en la
    moneda de la pieza solo si trae ficha `http(s)`; devuelve `{ host, url }`
    (dominio legible sin `www.` para la impresión).
  - `pdf.ts`: `purchaseLink(part)` decide por fila — si el precio impreso
    (ya resuelto por `withPrice` al montar la build) coincide con
    `partReferencePrice`, enlaza la oferta directa; si no, la pieza custom
    conserva la ficha de su origen. Un override que desplaza la oferta quita
    el enlace: no se enlaza una oferta cuyo importe no se imprime.
  - La columna TIENDA pasa de 30 a 34 mm para que un dominio largo
    (`pccomponentes.com`) no se parta a mitad de palabra a 7 pt (verificado
    con el test de documento).
  - Tests de filas y de documento en `pdf.test.ts`: oferta directa enlazada,
    oferta sin ficha sin enlace, override sin enlace, pieza estimada con
    guion y custom con su ficha de origen intacta.

### 5.5 Datos iniciales (PcComponentes como fuente de partida)

- `offers` y `query` son opcionales: la funcionalidad y los botones de
  búsqueda funcionan aunque no haya ninguna oferta cargada.
- Se añaden ofertas verificadas de forma incremental, empezando por las
  piezas más usadas de cada categoría. Cada oferta de PcComponentes incluye
  `price`, URL de ficha (si existe) y `checkedAt`; no se rellena una fecha que
  no corresponda a una comprobación real.
- Test de integridad del catálogo: importes finitos y positivos, URL
  `http(s)` (o ausente), moneda válida, `checkedAt` ISO válido, `query` no
  vacío si está presente, claves de tienda conocidas.
- **Lote inicial cargado (Fase B, comprobado en vivo el 2026-12-19)**:
  - `cpu-ryzen7-9800x3d` → PcComponentes 419,99 € (precio en el buscador; URL de ficha oficial verificada).
  - `ram-vengeance-32-5600` → PcComponentes 149,94 € (DDR5-5600 32 GB 2×16 CL36, doble perfil AMD EXPO/Intel XMP, P/N CMK32GX5M2B5600Z36).
  - `ssd-990pro-2tb` → PcComponentes 468,31 € (P/N MZ-V9P2T0BW).
  - `case-4000d` → PcComponentes 105,90 € (4000D Airflow negra, P/N CC-9011200-WW).
  - El resto de piezas sigue sin oferta y se muestra como «estimado»: no se
    dan por buenas variantes dudosas (GPU genéricas, NH-D15 frente a
    chromax.black/G2, variantes de RM1000x) ni ofertas de marketplace sin
    precio oficial de tienda.
  - Se añadieron 10 `query` curadas donde el término de búsqueda difiere del
    `name`; en el resto se usa `name` como respaldo.
- El relevo de las ofertas del catálogo a una futura API/DB (`PartRepository`
  como punto de anclaje) se documenta en §10; la UI no tendría que cambiar.

## 6. Fases (completadas)

| Fase | Alcance | Entregable | Commit |
| --- | --- | --- | --- |
| **A** | Tipos, `storeOffers.ts`, helpers de precio y precedencia única; `setPartPrice`/store ajustados | Suite verde, sin cambios visuales; tests unitarios de precios y enlaces | `5c8c583` |
| **B** | Datos: `offers` y `query` en `catalog.ts` (lote inicial verificado) + test de integridad | Catálogo validado; piezas sin oferta siguen «estimado» | `2d82c93` |
| **C** | UI: `StoreLinks.tsx`, integración en `PartBox.tsx`, estilos con tokens, textos de procedencia, responsive táctil | Bloque visible en seleccionada; tests RTL y de CSS; docs actualizadas | `eff78bd` |
| **D** | PDF: mejor oferta directa en columna TIENDA (decisión adoptada); tests de filas | `buildBudgetRows` cubierto; PDF coherente | `4f01cb1` |

Orden de commits aplicado: uno por fase, con tests y docs en el mismo commit
que el cambio de comportamiento. No se hace push sin permiso; si se integra en
`develop`, pasa el gate OCR y `audit:a11y`.

La fase E que figuraba en esta tabla (API/sync de ofertas, afiliados,
configurador automático) no forma parte del plan: pasa a §10 Mejoras futuras.

## 7. Verificación (camino de evidencia)

| Afirmación | Cómo se demuestra | Limitación |
| --- | --- | --- |
| Precio efectivo = override > oferta más barata (misma moneda) > base, en filas, build y totales | Tests unitarios de `effectivePartPrice`/`priceInfo`; tests de `withPrice`/`setPartPrice`/rehidratación; test de render del precio en fila y total | No demuestra que el precio de mercado real coincida |
| Enlaces: una entrada por tienda; directa si hay `url`; búsqueda codificada con `query \|\| name`; custom usa su `source.url`; `best` solo con ≥2 ofertas con precio | Tests unitarios de `storeLinks` (incluye query con espacios/acentos y oferta sin URL); test RTL de `href`, `target`, `rel`, texto accesible | Depende de que las plantillas de búsqueda de cada tienda sigan vigentes |
| Datos del catálogo íntegros y sin precios inventados | Test de validación del catálogo; revisión de cada `checkedAt`/URL al cargar el lote | Comprobación manual en el momento de sembrar; no hay refresco automático |
| Persistencia y multi-moneda intactas | Suite existente (`persistence*`, `money*`, `customPartCompatibility*`) + casos nuevos con ofertas y pieza en USD | — |
| UI accesible y sin regresión de layout | Tests de CSS en `storeLinks.test.tsx` (≥44 px, wrap, sin `overflow`); RTL de nombres accesibles; medición con Edge headless a 1440 y 390 (sin scroll horizontal, foco visible); `npm run audit:a11y` sobre `dist/` = 0 violaciones | El audit automático no cubre todo (prueba manual de teclado y lector) |
| El PDF enlaza la mejor oferta directa solo cuando el precio impreso es la referencia (Fase D) | Tests de filas y de documento en `pdf.test.ts`: oferta directa enlazada, oferta sin ficha sin enlace, override sin enlace, estimada con guion, custom con su ficha | No comprueba que la URL de la oferta siga vigente al exportar |
| Gates del proyecto | `npm run lint`, `npx tsc -p tsconfig.app.json --noEmit`, `npx vitest run`, `npm run build`, `npm run audit:a11y` | — |

La comprobación de enlaces externos es estructural (URLs generadas y
atributos); no se hace clic real en cada tienda ni se verifica stock/envío.

## 8. Riesgos y mitigaciones

- **Precios desactualizados**: se muestran «estimado» o fecha de revisión; el
  usuario puede corregir el precio y el override manda. El refresco real queda
  para un servidor futuro.
- **Plantillas de búsqueda cambiantes**: centralizadas y testeadas; si una
  cambia solo se toca `STORES`.
- **Ruido visual en el selector**: solo el bloque de la pieza seleccionada, no
  en cada fila ni en el resumen; medición geométrica en escritorio y móvil.
- **Doble fuente de precio**: se elimina duplicando la precedencia en helpers
  y usándolos en store, UI y PDF; tests de coherencia.
- **Mantenimiento del catálogo**: `offers`/`query` opcionales, carga
  incremental y test de integridad.
- **Afiliación/legal**: enlaces públicos con `rel="noopener noreferrer"`; no
  se añaden envoltorios de afiliado ni `sponsored` sin decisión explícita.
- **Bloqueo de PcComponentes**: no se intenta leer desde cliente; se mantiene
  la advertencia documentada en `docs/custom-part-url.md`.

## 9. Decisiones

Numeración original conservada para no romper referencias cruzadas.

**Decididas:**

3. **Etiqueta de procedencia** (Fase C) — visible junto al precio
   («Estimado», «Revisado el {fecha} · {tienda}», «Ajustado a mano») y el
   `title` del campo de fila lo repite para lectores de pantalla.
4. **PDF** (Fase D) — la columna TIENDA enlaza la mejor oferta directa con
   ficha cuando el precio efectivo viene de ella; las piezas estimadas o con
   override manual siguen sin enlace y las custom conservan su ficha de
   origen.

**Abiertas (no bloqueantes):**

1. **Tiendas del MVP** — implementadas PcComponentes, Amazon, Coolmod y
   PCBox. Si se añaden más (MediaMarkt, Neobyte, etc.), revisar sus URLs de
   búsqueda antes de tocar `STORES` (§10).
2. **Afiliación** — enlaces públicos normales por defecto (implementado). Si
   debe haber afiliados, definir plantillas y aviso; sería otro cambio (§10).
5. **Alcance de datos iniciales** — qué piezas/lote se rellenan con
   PcComponentes al principio y quién verifica precios y fechas. El lote
   inicial se cargó en Fase B (comprobado en vivo el 2026-12-19, §5.5); el
   resto del catálogo queda pendiente de carga incremental.

## 10. Mejoras futuras

Ideas registradas fuera del alcance de este plan (la antigua fase E). No
comprometen fecha ni diseño; se recogen aquí para no perderlas.

1. **API/sync de ofertas en servidor**: un backend (cron o servicio) que
   compruebe precios y rellene `offers` con `source: "auto"` y `checkedAt`
   real — el campo ya queda reservado para ello (§5.1). `PartRepository`
   (`src/data/repository.ts`) es el punto de anclaje previsto: devolvería
   las piezas con ofertas actualizadas y la UI no cambiaría, solo la fecha
   mostrada (§5.5). Además resolvería el riesgo de «precios desactualizados»
   (§8) sin depender de un despliegue por cada actualización.
2. **Programa de afiliados** (Awin, Tradedoubler, tag de Amazon): requiere
   decisión legal/emprendedora (§9.2). Si se adopta, se añade el envoltorio
   de tracking y el aviso `sponsored`, conservando
   `rel="noopener noreferrer"`.
3. **Configurador automático por perfil**: uso → FPS objetivo → build más
   barata; el patrón «configurador» observado en Tukaram (§2). Es una idea
   mayor, solo relacionada con precios, y reutilizaría el mismo modelo de
   ofertas.
4. **Más tiendas**: `STORES` y sus plantillas de búsqueda están centralizados
   y testeados; añadir MediaMarkt, Neobyte u otras es un cambio acotado
   (plantilla + ofertas opcionales en el catálogo, §9.1).
