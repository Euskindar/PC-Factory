# Plan — Añadir componentes propios desde un enlace de tienda

> Rama: `feature/custom-part-url` (creada desde `develop`)
> Estado: **planificación**. No hay código de la feature todavía.
> Fecha: 2026-12-07

---

## 1. Objetivo

Permitir que el usuario pegue el enlace de un producto de **cualquier tienda** en una caja
situada encima de los `PartBox`, y que la app:

1. Extraiga los datos del componente (nombre, precio, imagen, marca).
2. Lo añada a la sección de su categoría para la build/factura actual.
3. Guarde el componente para reutilizarlo en futuras configuraciones *(fase posterior)*.
4. Incluya en el PDF del presupuesto el **enlace de compra** de cada componente añadido así.

### Fuera de alcance (explícito)

- Sustituir el catálogo: las piezas del catálogo siguen mandando.
- Editar precios del catálogo.
- Scraping masivo o sincronización de precios en segundo plano.
- Backend propio (se deja como adaptador opcional, ver §5.4).

---

## 2. Qué hay hoy en el código (verificado)

| Pieza | Hecho |
|---|---|
| `src/types.ts` | `Part` es la unidad de datos: `id, name, category, brand, price, image, accent, highlights` + campos opcionales de specs. `price` es `number`. `BuildSelection = Partial<Record<PartCategory, Part>>`. |
| `src/data/repository.ts` | Interfaz `PartRepository` (`getPartsByCategory`, `getPartById`) + `setPartRepository`. Es el punto de extensión previsto: *«cuando exista la API… bastará con implementar esta misma interfaz»*. |
| `src/store/useBuildStore.ts` | Zustand + `persist`. **Solo persiste `buildIds`** (`Partial<Record<PartCategory, string>>`) y rehidrata resolviendo ids contra el repositorio. `version: 1` con `migrate`. |
| `src/components/PartThumb.tsx` | `image` **no es una URL**: es la clave del render SVG (`"intel"`, `"amd"`…). No hay soporte de imagen remota. |
| `src/App.tsx` | Layout: `.pf-picker-head` → `.pf-boxes` (`CATEGORY_ORDER.map → PartBox` + `AssemblyBox`). Ahí va la caja nueva. |
| `src/data/pdf.ts` | `jspdf-autotable`, 4 columnas: CATEGORÍA / COMPONENTE / DETALLE / PRECIO. Importe formateado a mano con `"$" + n.toLocaleString("en-US")`. |
| jsPDF 4.2.1 | `textWithLink(text, x, y, opts)` y `link(x, y, w, h, opts)` **existen** (`node_modules/jspdf/types/index.d.ts:1019-1020`). |
| jspdf-autotable 5 | Hooks `willDrawCell` / `didDrawCell` / `didParseCell` disponibles (`dist/index.d.ts:44-46`). |
| `src/data/tpu.ts` | Ya hace `fetch` cross-origin a un endpoint MCP de TechPowerUp. Es el precedente de "datos remotos", pero ese endpoint **sí** manda CORS. |
| Repo | 100 % estático (Vite → `dist`), sin `vercel.json`/`netlify.toml`/Worker. Remote: `github.com/Euskindar/PC-Factory`. |

**Consecuencia directa:** tres cosas del modelo actual chocan con esta feature.

1. `image` es una clave SVG, no una URL → hace falta un campo nuevo y un fallback.
2. La persistencia guarda **solo ids** y los resuelve del catálogo → una pieza custom no
   se puede rehidratar salvo que se persista su objeto completo.
3. `price` no tiene moneda → un producto en € se imprimiría como `$`.

---

## 3. Restricciones duras (esto decide la arquitectura)

### 3.1 CORS

Una SPA no puede hacer `fetch` del HTML de `amazon.es` o `pccomponentes.com`: no mandan
`Access-Control-Allow-Origin` y el navegador bloquea la lectura. Esto **no** es un bug a
resolver con headers: es la misma-origen. Sin proxy no hay scraping desde el navegador.

### 3.2 Anti-bot

Amazon, MediaMarkt y muchos Shopify/Cloudflare devuelven 403/503 a clientes que no son
navegador. Un `fetch` con `User-Agent` de navegador a veces pasa, a menudo no. Las tiendas
SPA (React/Next) devuelven HTML casi vacío sin ejecutar JS.

**Conclusión:** la extracción debe ser **best-effort con degradación**, y el usuario tiene
que poder **corregir el precio a mano**. Cualquier diseño que asuma "pego URL → siempre
funciona" fracasa en producción.

### 3.3 Moneda

`App.tsx` y `pdf.ts` escriben `$` literal. Soportar € implica tocar los dos y añadir
`currency` a `Part`. Se puede hacer en la misma fase o dejar el MVP asumiendo una moneda.

### 3.4 Especificaciones y compatibilidad

El motor de compatibilidad (`compatibility.ts`) usa `socket`, `wattage`, `formFactor`,
`maxGpuLength`… Un producto scrapeado normalmente **no** trae esos campos. Una pieza custom
será, para el motor, un desconocido. Hay que decidir el comportamiento (ver §5.7).

---

## 4. Investigación: qué hay hecho en open source

> Nivel de verificación: leí el README de los tres proyectos marcados ✅. El resto son
> resultados de búsqueda, sin inspección del repo — licencias y actividad deben confirmarse
> antes de adoptar nada.

| Proyecto | Qué hace | Enfoque | Licencia | Nos sirve para |
|---|---|---|---|---|
| **microlinkhq/metascraper** ✅ | Metadatos unificados de cualquier URL: Open Graph, JSON-LD, microdata, RDFa, Twitter Cards | Reglas componibles, una por campo; acepta `html` + `url` | MIT | El **modelo de reglas por campo con fallback**. Es la referencia conceptual de §5.3. |
| **samirrayani/metascraper-shopping** ✅ | Bundle de reglas para `metascraper` que saca `price, currency, availability, sku, mpn, asin, condition` de tiendas | Reglas sobre HTML de comercio | MIT | Lista concreta de campos de producto y de dónde salen. |
| **clucraft/PriceGhost** ✅ | Tracker de precios self-hosted "from any website" | **4 extractores en paralelo**: JSON-LD, scraper por tienda, CSS genérico, IA. Si discrepan, **modal de votación** para que el usuario elija el precio | Verificar | **El patrón UX correcto**: candidatos de precio + confirmación humana. Es exactamente lo que resuelve el problema "¿este 1.299 es el producto o el descuento?". |
| **dgtlmoon/changedetection.io** | Monitor de cambios de webs y precios, self-hosted | Fetch + filtros CSS/XPath/JSONPath por watch; plugins de precio | Apache-2.0 (verificar) | Cómo modelan "extraer un valor concreto de una página configurable". |
| **unfurl.js** | Preview de enlaces en Node (`og:*`, Twitter Cards, oEmbed) | Servidor, sin navegador | MIT (verificar) | Referencia para la extracción OG mínima. **No** usable en navegador. |
| **jsonld** (npm) / **schema-dts** | Procesador JSON-LD spec-compliant / tipos TS de schema.org | Librería pura | BSD-3 / Apache-2.0 | Tipado y expansión de `@graph` en el extractor. |
| **Jina Reader** (`r.jina.ai`) | Proxy que devuelve la página como markdown o HTML | Servicio (no OSS) | — | **Transporte CORS sin backend**. Free: 100 RPM / 100K TPM; `x-respond-with: html` para HTML. |
| **allorigins / corsproxy.io** | Proxies CORS genéricos | Servicio | — | Alternativa de transporte; best-effort, sin SLA. |
| **AmzPy, google-shopping-scraper, etc.** | Scrapers por tienda/plataforma | Python + requests/Playwright | Varias | Confirman el patrón: **por tienda curada** no escala a "cualquier tienda". |

### Conclusiones

1. **Nadie resuelve "cualquier tienda" con una sola heurística.** Los proyectos serios
   combinan JSON-LD → OG → selectores por tienda → heurística, y **muestran los candidatos**.
2. **JSON-LD `schema.org/Product` es el mejor primer extractor**: es lo que las tiendas
   publican para Google Shopping. Cuando existe, trae nombre, imagen, marca, precio, moneda
   y disponibilidad de una vez.
3. **El transporte es el problema, no el parseo.** No hay librería que evite CORS.
4. **No adoptaría `metascraper` como dependencia**: arrastra `jsdom` + `cheerio` (~10 MB)
   para una SPA que solo necesita 6 campos. Se copia el patrón, no la librería.
5. **Sí copiaría el "price voting" de PriceGhost**: es barato (una lista de candidatos ya
   la produce el pipeline) y elimina la clase de error más probable.

---

## 5. Diseño propuesto

### 5.1 UX

Dentro de `.pf-picker`, **entre `.pf-picker-head` y `.pf-boxes`**:

```
┌─ Tus componentes ─────────────────────────────────────────┐
│ Abre una caja para elegir…                                │
├───────────────────────────────────────────────────────────┤
│  [ https://tienda.com/producto/xyz          ]  [ Añadir ]  │  ← nuevo
├───────────────────────────────────────────────────────────┤
│  ▸ Procesador                                             │
│  ▸ Placa base                                             │
└───────────────────────────────────────────────────────────┘
```

Flujo:

1. Pegar URL + Enter/Añadir. Validación de esquema (`http(s)`, no `javascript:`).
2. Estado de carga en el propio formulario (`aria-live="polite"`).
3. **Tarjeta de confirmación** (no se añade nada sin confirmar):
   - Miniatura (imagen remota o SVG por categoría), título editable.
   - Precio: si hay varios candidatos, `<select>` con origen y confianza
     («JSON-LD · alta», «meta og:price · media»…). Si no hay ninguno, campo vacío.
   - Categoría: `<select>` de las 8, con la inferida preseleccionada.
   - Marca (editable) y moneda.
   - Botones: **Añadir a la build** / **Cancelar**.
4. Al confirmar: `addCustomPart(part)` → se selecciona en su categoría → `cleanseSelection`
   aplica las reglas existentes → la caja de esa categoría se abre y muestra la pieza.
5. Si la extracción falla (CORS, 403, HTML vacío): mensaje explícito + botón
   **"Introducir manualmente"** que abre la misma tarjeta vacía. El flujo nunca se bloquea.

Accesibilidad: `<form>` con `<label>`, `type="url"`, `aria-describedby` para el error,
foco al primer campo inválido, y el bloque de estado con `role="status"`.

### 5.2 Modelo de datos

En `src/types.ts`:

```ts
export interface PartSource {
  url: string;
  /** hostname normalizado, para mostrar "pccomponentes.com" */
  store: string;
  /** ISO 8601 del momento de la extracción. */
  fetchedAt: string;
  /** Texto original del precio tal cual aparecía ("1.299,00 €"). */
  priceText?: string;
  /** De dónde salió el dato, para mostrarlo y para depurar. */
  confidence: "json-ld" | "open-graph" | "microdata" | "heuristic" | "manual";
}

export interface Part {
  // …campos actuales…
  /** Moneda ISO 4217. Catálogo = "USD"; las custom la traen de la tienda. */
  currency?: string;
  /** Pieza añadida por enlace, no pertenece al catálogo. */
  isCustom?: boolean;
  /** Miniatura remota; si falta se usa el SVG por categoría. */
  imageUrl?: string;
  source?: PartSource;
}
```

- `id`: `custom:<sha1(url)>` (estable entre sesiones; mismo enlace → misma pieza).
- `image`: se rellena con una clave existente (`"generic"`) para no romper `PartThumb`;
  si `imageUrl` existe, `PartThumb` pinta `<img>` con `onError` → cae al SVG.

### 5.3 Pipeline de extracción (`src/data/productUrl/`)

Todo **puro y testeable**: `extractProduct(html: string, url: string): ProductDraft`.

```
html ──▶ DOMParser (inerte, sin ejecutar scripts)
          ├─ 1. JSON-LD: <script type="application/ld+json">
          │     recorrer @graph; @type ∈ {Product, ProductGroup,
          │     IndividualProduct, Offer, AggregateOffer}
          │     → name, brand, image, offers.price | lowPrice, priceCurrency,
          │       availability, sku/mpn/gtin, category
          ├─ 2. Open Graph: og:title, og:image, product:price:amount,
          │     product:price:currency, og:type=product
          ├─ 3. Microdata: itemprop="name|price|priceCurrency|image"
          └─ 4. Heurística: __NEXT_DATA__ / __NUXT__ / __INITIAL_STATE__
                + regex de precio junto a moneda
          ▼
        ProductDraft { title, price, currency, imageUrl, brand,
                       category?, candidates: PriceCandidate[] }
```

Extra:

- **Candidatos de precio**: cada extractor que encuentre un número lo añade con
  `{ value, currency, source, confidence }`. Se deduplican; la UI los ofrece.
- **Parseo de precios localizados**: `"1.299,00 €"` → 1299; `"$1,299.00"` → 1299;
  `"1 299 €"` → 1299. Se decide por la posición del último separador y el símbolo.
- **Inferencia de categoría** por palabras clave (RTX/RX/Arc → GPU, Ryzen/Core/Threadripper
  → CPU, DDR4/DDR5 → RAM, NVMe/SATA → storage, Z790/B650/X670 → placa, 80+ Gold/PSU →
  fuente, AIO/Noctua/cooler → refrigeración, mid/full tower → chasis) + `category` de
  JSON-LD si existe.
- **Saneado**: el título se inserta como texto (React escapa), nunca `dangerouslySetInnerHTML`;
  `imageUrl` solo se usa en `<img src>` y debe ser `http(s)`.

### 5.4 Transporte (la decisión que hay que tomar)

Interfaz propia, para no atarse a un proveedor:

```ts
export interface ProductFetcher {
  fetchHtml(url: string, signal?: AbortSignal): Promise<string>;
}
```

| Adaptador | Cuándo | Pros | Contras |
|---|---|---|---|
| **`directFetch`** | Tiendas con CORS / APIs | Sin terceros | Falla en la mayoría de tiendas |
| **`readerProxy`** (`r.jina.ai`) | **MVP por defecto** | 0 backend, funciona en GitHub Pages, suele pasar Cloudflare porque renderiza | 100 RPM, el proveedor ve las URLs, uptime ajeno, `403` si Jina también es bloqueado |
| **`ownProxy`** | Fase 5 | Control total, cabeceras, caché, reintentos | Requiere serverless/Worker + cambio de hosting |
| **`manual`** | Siempre disponible | Nunca falla | Requiere teclear datos |

Recomendación: **`readerProxy` para el MVP + `manual` como red de seguridad**, y dejar
`ownProxy` como interfaz ya definida. Si más adelante se añade Vercel/Cloudflare, solo cambia
el adaptador registrado (mismo patrón que `setPartRepository`).

Si se implementa `ownProxy` (fase 5), protecciones obligatorias: solo `http/https`, bloquear
IPs privadas/loopback/link-local (SSRF), timeout ~8 s, límite de tamaño (~2 MB), rechazar
`content-type` no HTML, y no reenviar cabeceras del cliente.

### 5.5 Persistencia y caché

`useBuildStore` pasa a `version: 2`:

```ts
interface BuildState {
  // …
  customParts: Record<string, Part>;        // id → Part
  customPrices: Record<string, PartSource & { price: number }>;  // caché por URL
  addCustomPart: (part: Part) => void;
  refreshCustomPrice: (id: string) => Promise<void>;   // fase posterior
}
```

- `partialize` guarda `buildIds`, `assemblyService`, `customParts` y `customPrices`.
  **No** se guardan imágenes base64 (solo URLs) para no reventar `localStorage`.
- `migrate`: v1 → v2 añade `customParts: {}`, `customPrices: {}`. v0 → v1 ya existe.
- `buildFromIds(ids, customParts, cleared)`: primero `customParts[id]`, luego repositorio.
- **Reutilización** (la "feature futura" del enunciado) sale casi gratis: como la pieza ya
  está en `customParts`, una build nueva puede reutilizarla. Se muestra en el `PartBox` de
  su categoría bajo un grupo «Añadidos por enlace», con un botón de papelera.
- Caché de extracción: `customPrices[url] = { price, fetchedAt, … }`. Si el usuario vuelve a
  pegar la misma URL en < 24 h, se ofrece el precio cacheado antes de refrescar.
  El PDF muestra «precio del DD/MM/AAAA» para que un presupuesto viejo no parezca actual.

### 5.6 PDF con enlaces

- Nueva columna **TIENDA** (5ª, ~22 mm) con el dominio (`pccomponentes.com`).
- En `didDrawCell`, para esa columna y si hay `source.url`:
  `doc.link(cell.x, cell.y, cell.width, cell.height, { url })` → **toda la celda clicable**
  (más robusto que `textWithLink`, que exigiría recalcular la altura de fila).
- Piezas del catálogo: `—`.
- Si el documento se imprime, el enlace sigue siendo visible como texto (dominio).
- Refactor pequeño: extraer `buildBudgetRows(build)` (puro) para poder testear las filas
  y sus URLs sin renderizar el PDF.
- `partsTotal`/`budgetTotal` no cambian: las custom ya entran como `build[cat].price`.

### 5.7 Compatibilidad con piezas custom

Decisión propuesta: **permisivas + transparentes**.

- `getCompatibilityIssues` ya ignora campos `undefined` → una pieza custom no bloquea nada.
- La tarjeta y el `PartBox` muestran la etiqueta **«specs sin verificar»**.
- El resumen añade un aviso discreto: «N componentes sin especificaciones verificadas».
- Fase opcional: formulario de specs manuales (socket, vatios, longitud) para que el motor
  las tenga en cuenta.

Esto evita el peor resultado posible: que la app **bloquee** un componente que el usuario
sabe que es correcto porque no pudo leer su socket.

**Ojo con el lado contrario:** `estimateTotalDraw` hace `build.cpu?.tdp ?? 65` y
`build.gpu?.tdp ?? 75`. Una CPU/GPU custom sin `tdp` **rebaja** el consumo estimado y, por
tanto, la fuente recomendada. Mitigación: si una pieza custom sin `tdp` está en la build,
el resumen muestra «consumo estimado con valores por defecto» en vez de un número firme.

---

## 6. Fases

| Fase | Contenido | Archivos | Criterio de aceptación |
|---|---|---|---|
| **F0 · Spike** (½ d) | Probar el transporte contra 5 tiendas reales (Amazon ES, PCComponentes, Coolmod, MediaMarkt, una Shopify) y anotar: status, si hay JSON-LD, si Jina pasa el anti-bot | — (script temporal, no se commitea) | Tabla de resultados en este doc; decisión de transporte tomada con datos |
| **F1 · Extractor** (1-2 d) | `extractProduct`, parseo de precios, inferencia de categoría, tipos | `src/data/productUrl/*`, `src/types.ts` | Tests unitarios con HTML **fixtures** de 5 tiendas; 0 red en tests |
| **F2 · UI + store** (1-2 d) | Formulario, tarjeta de confirmación, `addCustomPart`, persistencia v2 | `components/PartUrlInput.tsx`, `store/useBuildStore.ts`, `App.tsx`, `index.css` | Pegar un fixture → pieza en su caja; recargar → sigue ahí; migración desde v1 sin perder la build |
| **F3 · PDF** (½ d) | Columna TIENDA + `doc.link`, `buildBudgetRows` | `data/pdf.ts` | El PDF contiene el dominio y el enlace es clicable; test de filas |
| **F4 · Reutilización** (½ d) | Grupo «Añadidos por enlace» en `PartBox`, borrar custom, caché 24 h | `PartBox.tsx`, store | Una pieza custom aparece en builds nuevas y se puede borrar |
| **F5 · Opcional** | `ownProxy`, moneda multidivisa, specs manuales | — | — |

Estimación gruesa del MVP (F1-F3): **3-5 jornadas**. F0 puede tumbar o reordenar el resto,
por eso va primero.

---

## 7. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| CORS impide leer la tienda | Feature inútil | Transporte por proxy + fallback manual **siempre** |
| Anti-bot / 403 | Extracción vacía | F0 lo mide; mensaje claro; manual |
| Tienda SPA sin SSR | HTML sin datos | Aceptar; el proxy con render (Jina) ayuda |
| Precio equivocado (descuento, envío, mensualidad) | Factura incorrecta | Candidatos + confirmación obligatoria |
| Moneda distinta | Importes mal etiquetados | `currency` + `formatMoney`; o MVP moneda única declarada |
| Enlace roto o precio cambiado | Presupuesto obsoleto | `fetchedAt` visible en UI y PDF |
| SSRF (solo si hay proxy propio) | Riesgo de seguridad | Lista blanca de esquemas, bloqueo de IPs privadas, timeout, tamaño |
| `localStorage` lleno | Pérdida de estado | Guardar solo URLs, no imágenes; límite de ~100 custom |
| Scraping y ToS | Legal | Solo uso personal, no redistribuir datos, respetar `robots.txt`; documentar |

---

## 8. Tests previstos

- `productUrl/extract.test.ts`: JSON-LD simple, `@graph`, `AggregateOffer`, OG-only,
  microdata-only, HTML sin datos → `null` controlado.
- `productUrl/price.test.ts`: `1.299,00 €`, `$1,299.00`, `1 299,95 €`, `1299`.
- `productUrl/category.test.ts`: RTX 5070 → gpu, Ryzen 7 → cpu, DDR5 → ram…
- `store/migration.test.ts`: payload v1 (solo `buildIds`) → v2 conserva la build.
- `components/PartUrlInput.test.tsx`: fetch mockeado, flujo feliz, error CORS, manual.
- `pdf.test.ts`: `buildBudgetRows` incluye la URL y el dominio correcto.

---

## 9. Decisiones abiertas

1. **Transporte**: ¿`r.jina.ai` como MVP, o se asume un proxy propio/serverless desde ya?
2. **Moneda**: ¿MVP en USD como el catálogo, o soporte € desde el principio?
3. **Precio**: ¿se permite añadir sin precio (0) o es obligatorio confirmarlo?
4. **Specs**: ¿basta con «sin verificar», o se quiere el formulario manual en el MVP?
