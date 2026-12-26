# Plan — Añadir componentes propios desde un enlace de tienda

> Rama: `feature/custom-part-url` (creada desde `develop`)
> Estado: **F0–F4 implementados y fusionados en `develop`** — release v0.9 (2026-12-10).
> Fecha: 2026-12-07 · Última actualización: 2026-12-10

---

## 1. Objetivo

Permitir que el usuario pegue el enlace de un producto de **cualquier tienda** en un desplegable
**dentro del selector de la categoría activa** (`CategoryPicker`), y que la app:

1. Extraiga los datos del componente (nombre, precio, imagen, marca).
2. Lo añada a la sección de su categoría para la build/factura actual.
3. Guarde el componente para reutilizarlo en futuras configuraciones _(fase posterior)_.
4. Incluya en el PDF del presupuesto el **enlace de compra** de cada componente añadido así.

### Fuera de alcance (explícito)

- Sustituir el catálogo: las piezas del catálogo siguen mandando.
- ~~Editar precios del catálogo~~ → incorporado después al alcance: todos los precios
  son editables, también los del catálogo (`priceOverrides`, §5.5).
- Scraping masivo o sincronización de precios en segundo plano.
- Backend propio (se deja como adaptador opcional, ver §5.4).

---

## 2. Qué hay hoy en el código (verificado)

| Pieza                          | Hecho                                                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/types.ts`                 | `Part` es la unidad de datos: `id, name, category, brand, price, image, accent, highlights` + campos opcionales de specs. `price` es `number`. `BuildSelection = Partial<Record<PartCategory, Part>>`. |
| `src/data/repository.ts`       | Interfaz `PartRepository` (`getPartsByCategory`, `getPartById`) + `setPartRepository`. Es el punto de extensión previsto: _«cuando exista la API… bastará con implementar esta misma interfaz»_.       |
| `src/store/useBuildStore.ts`   | Zustand + `persist`. Persiste `buildIds`, `customParts`, `priceOverrides` y `assemblyService`; rehidrata resolviendo ids contra `customParts` y el repositorio. `version: 3` con `migrate: migratePersistedState`. |
| `src/components/PartThumb.tsx` | `image` **no es una URL**: es la clave del render SVG (`"intel"`, `"amd"`…). Si hay `imageUrl`, se pinta `<img>` con `onError` → cae al SVG.                                                                                          |
| `src/App.tsx`                  | Layout de 3 columnas: rail (`CategoryRail` + `AssemblyBox`), centro (`BuildRender` + `CategoryPicker`) y resumen (`SummarySidebar`). El alta por enlace vive en el selector central.                                  |
| `src/data/pdf.ts`              | `jspdf-autotable`, 5 columnas: CATEGORÍA / COMPONENTE / TIENDA / DETALLE / PRECIO. Importes con `formatMoney` en la moneda de cada pieza y totales agrupados por moneda.                                                             |
| jsPDF 4.2.1                    | `textWithLink(text, x, y, opts)` y `link(x, y, w, h, opts)` **existen** (`node_modules/jspdf/types/index.d.ts:1019-1020`).                                                                             |
| jspdf-autotable 5              | Hooks `willDrawCell` / `didDrawCell` / `didParseCell` disponibles (`dist/index.d.ts:44-46`).                                                                                                           |
| `src/data/tpu.ts`              | Ya hace `fetch` cross-origin a un endpoint MCP de TechPowerUp. Es el precedente de "datos remotos", pero ese endpoint **sí** manda CORS.                                                               |
| Repo                           | 100 % estático (Vite → `dist`), sin `vercel.json`/`netlify.toml`/Worker. Remote: `github.com/Euskindar/PC-Factory`.                                                                                    |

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
será, para el motor, un desconocido. Hay que decidir el comportamiento (ver §5.8).

---

## 4. Investigación: qué hay hecho en open source

> Nivel de verificación: leí el README de los tres proyectos marcados ✅. El resto son
> resultados de búsqueda, sin inspección del repo — licencias y actividad deben confirmarse
> antes de adoptar nada.

| Proyecto                                 | Qué hace                                                                                                           | Enfoque                                                                                                                                               | Licencia               | Nos sirve para                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **microlinkhq/metascraper** ✅           | Metadatos unificados de cualquier URL: Open Graph, JSON-LD, microdata, RDFa, Twitter Cards                         | Reglas componibles, una por campo; acepta `html` + `url`                                                                                              | MIT                    | El **modelo de reglas por campo con fallback**. Es la referencia conceptual de §5.3.                                                                            |
| **samirrayani/metascraper-shopping** ✅  | Bundle de reglas para `metascraper` que saca `price, currency, availability, sku, mpn, asin, condition` de tiendas | Reglas sobre HTML de comercio                                                                                                                         | MIT                    | Lista concreta de campos de producto y de dónde salen.                                                                                                          |
| **clucraft/PriceGhost** ✅               | Tracker de precios self-hosted "from any website"                                                                  | **4 extractores en paralelo**: JSON-LD, scraper por tienda, CSS genérico, IA. Si discrepan, **modal de votación** para que el usuario elija el precio | Verificar              | **El patrón UX correcto**: candidatos de precio + confirmación humana. Es exactamente lo que resuelve el problema "¿este 1.299 es el producto o el descuento?". |
| **dgtlmoon/changedetection.io**          | Monitor de cambios de webs y precios, self-hosted                                                                  | Fetch + filtros CSS/XPath/JSONPath por watch; plugins de precio                                                                                       | Apache-2.0 (verificar) | Cómo modelan "extraer un valor concreto de una página configurable".                                                                                            |
| **unfurl.js**                            | Preview de enlaces en Node (`og:*`, Twitter Cards, oEmbed)                                                         | Servidor, sin navegador                                                                                                                               | MIT (verificar)        | Referencia para la extracción OG mínima. **No** usable en navegador.                                                                                            |
| **jsonld** (npm) / **schema-dts**        | Procesador JSON-LD spec-compliant / tipos TS de schema.org                                                         | Librería pura                                                                                                                                         | BSD-3 / Apache-2.0     | Tipado y expansión de `@graph` en el extractor.                                                                                                                 |
| **Jina Reader** (`r.jina.ai`)            | Proxy que devuelve la página como markdown o HTML                                                                  | Servicio (no OSS)                                                                                                                                     | —                      | **Transporte CORS sin backend**. Free: 100 RPM / 100K TPM; `x-respond-with: html` para HTML.                                                                    |
| **allorigins / corsproxy.io**            | Proxies CORS genéricos                                                                                             | Servicio                                                                                                                                              | —                      | Alternativa de transporte; best-effort, sin SLA.                                                                                                                |
| **AmzPy, google-shopping-scraper, etc.** | Scrapers por tienda/plataforma                                                                                     | Python + requests/Playwright                                                                                                                          | Varias                 | Confirman el patrón: **por tienda curada** no escala a "cualquier tienda".                                                                                      |

### 4.1 F0 — Resultados medidos (2026-12-07)

Probado contra 5 URLs reales, con `fetch` desde Node (sin CORS) y con `r.jina.ai`.

| Tienda                | Directo                                                                   | Jina Reader                                                              | Veredicto                                                |
| --------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------- |
| **MediaMarkt ES**     | **200**, 788 KB, 1 bloques JSON-LD `Product`, precios `1599.99 / 1799.99` | 200 pero devuelve una página de error alemana (13 KB)                    | Funciona **solo** con fetch directo → exige proxy propio |
| **Coolmod**           | `fetch failed` (TLS/HTTP2 desde Node)                                     | **200**, 1,59 MB, 1 `Product`, **1699.95 EUR**                           | Funciona con Jina, pero **23,6 s** de latencia           |
| **Amazon ES**         | 200 pero **3,8 KB** (muro anti-bot, sin datos)                            | **200**, 1,5 MB, **sin JSON-LD**, `priceAmount: 338.76`, título correcto | Funciona con Jina + extractor específico de Amazon       |
| **PCComponentes**     | **403** Cloudflare («Just a moment...»)                                   | 200 pero **es el mismo challenge** (6 KB, sin datos)                     | **Ninguno de los dos** sirve hoy                         |
| **Shopify (control)** | **429**                                                                   | **200**, 3,1 MB, precios `110.0`                                         | Funciona con Jina (o con `/products/<handle>.json`)      |

**Tres hechos que cambian el diseño:**

1. **Ninguna tienda manda `Access-Control-Allow-Origin`.** Confirmado en las 5: el navegador
   no puede leerlas directamente. Sin proxy, no hay feature.
2. **Jina sí soporta CORS**: con cabecera `Origin` responde `access-control-allow-origin: <origen>`
   y el preflight `OPTIONS` devuelve `GET,POST,OPTIONS,HEAD,PUT,DELETE,PATCH,TRACE`.
   **Pero el límite real es 20 req/min** (`x-ratelimit-limit: 20;w=60`), no los 100 RPM
   de la documentación.
3. **Ningún transporte gana en todas las tiendas.** MediaMarkt funciona en directo y falla en
   Jina; Coolmod y Amazon funcionan en Jina y fallan en directo; PCComponentes falla en ambos.

**Conclusión operativa:** el transporte tiene que ser una **cascada** `direct → jina → manual`,
no un único adaptador. Y aun así hay tiendas que no se podrán leer desde una SPA estática.

### 4.2 F1 — Transporte definitivo (2026-12-08, medido en el navegador)

F0 se hizo desde Node; al probar la misma cascada desde la SPA cambiaron dos cosas:

| Intento                                  | Resultado real                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| `fetch` directo a Coolmod / MediaMarkt   | `TypeError: Failed to fetch` (CORS: ninguna manda `Access-Control-Allow-Origin`)   |
| `r.jina.ai` sin cabeceras                | 200, **markdown** (`Title:`, `Markdown Content:`); inútil para JSON-LD             |
| `r.jina.ai` + `x-respond-with: html`     | **cuelga**: el preflight de esa cabecera no se completa desde el navegador         |
| `r.jina.ai` + `Accept: application/json` | **200 JSON**: `data.title`, `data.metadata["og:image"]`, `data.content` (markdown) |

Decisión: **el proxy se usa en modo JSON**, con `Accept: application/json` (cabecera segura
para CORS, sin preflight). El extractor de Jina (`extractJinaProduct`) trabaja sobre el
markdown, porque el JSON no trae ni JSON-LD ni microdata.

Heurística de precio sobre markdown, en este orden:

1. **Botón de compra** (`Añadir a la cesta`, `Comprar`…): vale el importe inmediatamente anterior.
2. **Bloque de ficha**: primer grupo de importes seguidos de `IVA incl.` / `envío gratis`
   (las tarjetas de recomendados repiten el patrón más abajo); dentro del grupo, el último
   importe es el final y el primero el tachado.
3. **Resto**: importes con moneda, descartando los `≤ 0 €` y las líneas con cuotas,
   financiación, `TAE`/`TIN`, envíos, sorteos, `Dto.` o carruseles (`offers from`,
   `otros vendedores`). La letra pequeña va en su propia línea.

Dos detalles que costaron un precio equivocado en Amazon:

- **Dos importes pegados** (`€95.86 95.86`) se cortan en el primer hueco que sigue a
  decimales, en vez de fusionarse en `95.869586`.
- A igual confianza gana **el importe que aparece antes** en la página. Antes se ordenaba
  por precio y un accesorio de 21 € de un carrusel de recomendados ganaba a la ficha real
  de 95,86 €.

Medido con enlaces reales (2026-12-08):

| Enlace                       | Transporte  | Resultado                                                                                                                                                                                             |
| ---------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coolmod (RTX 5070 Ti)        | readerProxy | **1.699,95 €** (tachado 1.999,95), título, `og:image`, categoría `gpu`                                                                                                                                |
| MediaMarkt (HP OMEN 16)      | readerProxy | **1.965 €** (tachado 2.599), título, imagen                                                                                                                                                           |
| PCComponentes                | —           | challenge «Just a moment…» → se detecta y se cae al formulario manual vacío                                                                                                                           |
| AliExpress (Ryzen 7 7800X3D) | readerProxy | **No fiable**: al lector le sirve la versión de EE. UU. (lista de recomendados) o una página de mantenimiento. La ficha real, abierta desde España, sí trae `offers.price = 242.66 EUR` en su JSON-LD |

AliExpress merece un párrafo aparte: el precio depende del país de la IP. Con el navegador
en España el JSON-LD trae `242,66 €`, pero `r.jina.ai` sale desde otro país y recibe una
página de recomendados (los importes que aparecen son de otros productos) o un muro de
mantenimiento. No se puede arreglar desde el cliente: las cabeceras de Jina que cambiarían
geografía o motor (`X-Proxy`, `X-Locale`, `x-respond-with`) no son seguras para CORS y su
`OPTIONS` no devuelve `Access-Control-Allow-*`, así que el preflight falla. Por eso el
extractor comprueba que el texto mencione el título (`mentionsTitle`) y, si no, avisa de que
la tienda enseñó otra página en lugar de aceptar un precio ajeno.

### 4.3 Ficha de enlace: variantes, bloqueo del formulario y miniatura

Tres ajustes posteriores, medidos con enlaces reales:

**Amazon necesita la ficha móvil.** La URL de escritorio (`/dp/ASIN`) devuelve al lector una
página de error («Lo sentimos.»), mientras que `/gp/aw/d/ASIN` se lee con el mismo lector y
trae el precio (`€263,64` en el Ryzen 7 7800X3D). `readerCandidates` prueba primero la móvil
y deja la original como respaldo; la pieza y el PDF guardan siempre la URL que pegó el usuario.

**Amazon.es sirve el precio sin IVA al lector.** El lector sale desde EE. UU., así que la
página (que muestra «Deliver to United States») trae el importe sin el 21 % español:
95,86 € × 1,21 = 115,99 €, que es lo que ve un comprador en España. Como la app asume
siempre envío a España, `spanishVatPrice` añade el IVA y se queda con ese precio; si la página
ya dice «Deliver to Spain» o «IVA incluido», no toca nada.

**La lectura solo prerrellena; nunca bloquea.** Nombre, categoría y precio se rellenan con lo
leído, pero los tres siguen editables: si la tienda detecta mal la categoría (una placa B650
leída como CPU por las menciones a procesadores compatibles) o el título viene sucio, el
usuario lo corrige antes de añadir. `hasProductTitle` solo decide la etiqueta de la tarjeta
(«leído del enlace» / «datos a mano»), no bloquea campos.

**Miniatura en cascada.** Cada componente usa, por este orden:

1. La foto del producto (`imageUrl`) si la tienda la publica. Se descartan píxeles de
   seguimiento (`…uedata`, `/batch/1/OP/`), gráficos de plantilla (`/images/G/`, `/sash/`,
   SVG) y, en Amazon, se prefiere la imagen más grande (`_AC_SX679_` frente a los 40 px de
   los carruseles). Al cargar también se descarta lo que mida menos de 3 px o tenga una
   proporción extrema (más de 4:1), típico de banners y píxeles.
2. El logo de la tienda del enlace (favicon del dominio) si la foto no carga.
3. El icono SVG de la categoría con la marca detectada en el título debajo
   (`detectBrand`: «ASUS» en una gráfica ASUS, «Intel» en un procesador Intel).

El fallo de cada recurso se recuerda por URL, no con un booleano: al cambiar de pieza en la
misma caja, la foto nueva se intenta otra vez.

### 4.3.1 Socket inferido en CPU y placa base

Una CPU traída por enlace llegaba sin socket y el motor de compatibilidad la comparaba con las
placas base usando `undefined`: todas las placas salían incompatibles y no se podían elegir.
Como el modelo y el chipset sí aparecen en el título, `data/productUrl/specs.ts` deduce el
socket de forma conservadora:

- **CPU por modelo.** Intel Core Ultra 200S → LGA1851; Core i3/i5/i7/i9 de 12.ª–14.ª
  generación → LGA1700, 10.ª–11.ª → LGA1200, 6.ª–9.ª → LGA1151. AMD Ryzen de serie 7/8/9 →
  AM5 y 2–5 → AM4. Threadripper 7000 → sTR5; 3000/5000 → sTRX4.
- **Placa base por chipset.** B650/B650E/X670/X870/B850/A620 → AM5; B550/X570/A520 → AM4;
  Z790/B760/Z690/B660/H610 → LGA1700; Z890/B860/H810 → LGA1851; Z590/B560/H510 → LGA1200.
- **Socket escrito en el título.** Cualquier `AM4`, `AM5`, `LGA 1700`… explícito manda
  sobre la deducción por modelo.
- **Sin pista, sin socket.** Si el título no permite deducirlo, la pieza no lleva socket y la
  compatibilidad no se pronuncia: CPU y placa solo se comparan cuando **ambas** tienen socket.
  Antes una CPU sin socket bloqueaba todas las placas; ahora no bloquea nada.
- El socket se muestra en la caja como `AM5 · inferido` y es la única spec que se rellena; el
  resto sigue vacío antes que inventado.

### 4.4 Alta manual y precio siempre editable

Reglas definitivas del formulario:

- **Una sola entrada, dentro de cada caja.** El alta vive en la cabecera del desplegable de su
  categoría, no en una barra sobre la lista de cajas. La entrada es única: acepta un nombre de
  tienda, un dominio o el enlace del producto. Si el enlace tiene ruta o parámetros aparece
  «Leer enlace» (o Enter): la app lo lee y prerrellena nombre y precio. Si falla, el mismo
  formulario queda para completar a mano.
- **La categoría la decide la caja.** No hay selector de categoría: una pieza añadida en el
  desplegable de placas base es una placa base aunque la lectura del enlace infiera otra cosa.
  El formulario de cada caja está aislado (nombre, precio y tienda propios).
- **Solo dos datos.** El alta manual pide nombre y precio (la categoría es la caja). La tienda es
  opcional: acepta un nombre conocido («Coolmod», con su icono), un dominio (`coolmod.com`) o la
  URL del producto, que además se guarda como enlace de compra en el PDF.
- **Sin título real no hay ficha.** Si el lector devuelve solo el dominio de la tienda (o
  nada), `hasProductTitle` lo detecta y el formulario se abre completo. Antes se bloqueaba el
  nombre con el dominio como si fuera el producto.
- **Los datos se pueden corregir.** Nombre y precio se prerrellenan con lo leído
  pero siguen editables: un título de tienda que no identifica el producto se reescribe en el
  mismo formulario. La categoría no se toca aquí.
- **Validación y saneado** (`data/productUrl/manualEntry.ts`, testeado en
  `productManual.test.ts`): nombre de 3 a 140 caracteres con al menos una letra o dígito;
  precio > 0 y ≤ 100.000 €; tienda ≤ 120 caracteres y, si es enlace, `http(s)` con host real;
  la caja acepta dominios sin esquema pero rechaza `javascript:`, `data:` y textos sueltos.
  Se quitan caracteres de control e invisibles, y los campos llevan `maxLength`,
  `autoComplete="off"` y `aria-invalid`.
- Las piezas manuales guardan `source.url` vacío (o el enlace pegado en la tienda),
  `confidence: "manual"`; su id se deriva de categoría, marca y nombre para no duplicarlas.
  Si el nombre permite deducir el socket, la etiqueta pasa a «AM5 · inferido».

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

> **Nota de implementación (2026-12-15):** el diseño final sitúa el alta **dentro del
selector central de la categoría activa** (`CategoryPicker`, «¿No está en la lista? Añade el
componente que quieras»), sin selector de categoría: la categoría activa ya la determina.
El boceto siguiente conserva el diseño original de planificación.

Dentro de `.pf-picker`, **entre la cabecera (`.pf-picker-head`) y el cuerpo (`.pf-picker-body`)**:
el alta se renderiza al inicio del cuerpo, antes de la búsqueda y las opciones.

```
┌─ Tus componentes ─────────────────────────────────────────┐
│ Abre una caja para elegir…                                │
├───────────────────────────────────────────────────────────┤
│  ▸ ¿No está en la lista? Añade el componente que quieras  │  ← nuevo
│    ┌───────────────────────────────────────────────────┐  │
│    │ Tienda o enlace [ Coolmod, https://… ] [Leer]     │  │
│    │ Nombre [                    ]                     │  │
│    │ Precio [        ]  Categoría [ Procesador ▾ ]     │  │
│    │                    [Cancelar] [Añadir a la build] │  │
│    └───────────────────────────────────────────────────┘  │
├───────────────────────────────────────────────────────────┤
│  ▸ Procesador                                             │
│  ▸ Placa base                                             │
└───────────────────────────────────────────────────────────┘
```

Flujo:

1. Desplegar el alta y escribir en la caja de tienda: un nombre («Coolmod»), un dominio o
   una URL de producto. Solo si hay ruta/parámetros aparece «Leer enlace»; Enter también lee.
2. Estado de carga en el propio botón (`Leyendo…`) y `role="alert"` para el error.
3. **Confirmación** (no se añade nada sin confirmar):
   - Con lectura, la miniatura y la tienda; nombre, precio y categoría prerrellenados y
     editables para corregir cualquier detección equivocada.
   - Precio: el más probable de la lectura, sin listas de candidatos; siempre editable.
   - Categoría: la determina la caja (el `<select>` del boceto original se descartó).
   - Botones: **Añadir a la build** / **Cancelar**.
4. Al confirmar: `addCustomPart(part)` → se selecciona en su categoría → `cleanseSelection`
   aplica las reglas existentes → la caja muestra la pieza seleccionada.
5. Si la extracción falla (CORS, 403, HTML vacío): mensaje explícito y el mismo formulario
   sirve para completar los tres campos. El flujo nunca se bloquea.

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

### 5.4 Transporte (decidido tras F0)

Interfaz propia, para no atarse a un proveedor:

```ts
export interface ProductFetcher {
  fetchHtml(url: string, signal?: AbortSignal): Promise<string>;
}
```

| Adaptador                       | Cuándo                  | Pros                                                     | Contras                                                                                                                        |
| ------------------------------- | ----------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| **`directFetch`**               | Tiendas con CORS / APIs | Sin terceros                                             | Falla en la mayoría de tiendas                                                                                                 |
| **`readerProxy`** (`r.jina.ai`) | **MVP por defecto**     | 0 backend, funciona en GitHub Pages, **CORS verificado** | **20 req/min medidos**, el proveedor ve las URLs, y en las pruebas **no pasó Cloudflare** (PCComponentes) ni sirvió MediaMarkt |
| **`ownProxy`**                  | Fase 5                  | Control total, cabeceras, caché, reintentos              | Requiere serverless/Worker + cambio de hosting                                                                                 |
| **`manual`**                    | Siempre disponible      | Nunca falla                                              | Requiere teclear datos                                                                                                         |

Recomendación tras F0: **cascada `direct → readerProxy → manual`**, con `manual` siempre
disponible. El adaptador se elige por resultado, no por configuración: se intenta directo
(por si la tienda algún día manda CORS o es una API), si falla se intenta Jina, y si falla se
ofrece el formulario manual.

Y hay que ser explícito en el plan: **con transporte público, MediaMarkt y PCComponentes no
se pueden leer**. Para cubrirlas de verdad hace falta `ownProxy` (fase 5), que además
resolvería el problema de latencia de Jina y el límite de 20 req/min. Si el objetivo es
"cualquier tienda" en serio, el proxy propio no es opcional: es el MVP.

Si se implementa `ownProxy` (fase 5), protecciones obligatorias: solo `http/https`, bloquear
IPs privadas/loopback/link-local (SSRF), timeout ~8 s, límite de tamaño (~2 MB), rechazar
`content-type` no HTML, y no reenviar cabeceras del cliente.

### 5.5 Persistencia y caché

`useBuildStore` pasa a `version: 3`:

```ts
interface BuildState {
  // …
  customParts: Record<string, Part>; // id → Part (piezas añadidas a mano)
  urlCache: Record<string, UrlCacheEntry>; // URL → datos leídos (24 h)
  priceOverrides: Record<string, number>; // id del catálogo → precio corregido
  addCustomPart: (part: Part) => void;
  setPartPrice: (part: Part, price: number) => void;
}
```

- `partialize` guarda `buildIds`, `customParts`, `priceOverrides` y `assemblyService`.
  `urlCache` **no** se guarda: la caché de extracción vive solo en memoria y se pierde al
  recargar (`merge` la reinicia a `{}`). **No** se guardan imágenes base64 (solo URLs).
- `migrate`: v0 → v1 pasa objetos completos a ids; v1 → v2 añade `customParts`; v2 → v3 añade
  `priceOverrides: {}`.
- `buildFromIds(ids, customParts, cleared, priceOverrides)`: primero `customParts[id]`, luego
  repositorio, y el precio corregido se aplica al final con `withPrice`.
- **Precio editable en cualquier fila.** `PartPrice` muestra el importe ya rellenado; confirma
  con Enter o al salir del campo, Escape descarta y un texto no numérico vuelve al precio
  anterior. `setPartPrice` actualiza la build seleccionada y, si la pieza es custom, también
  `customParts`; si es del catálogo, guarda la corrección en `priceOverrides[part.id]` y la
  borra cuando coincide otra vez con el precio original. Corregir una opción no seleccionada
  se aplica al elegirla.
- **Reutilización**: una pieza de `customParts` se muestra en el `CategoryPicker` de su categoría bajo
  «Añadidos por enlace», con su precio editable. El listado ya no lleva papelera por fila
  (retirada el 2026-12-10): el «Quitar» de la cabecera de la caja des-selecciona la pieza
  de la build, pero la conserva en el catálogo personal para reutilizarla.
- Caché de extracción: `urlCache[url] = { title, price, currency, …, fetchedAt }` es la lectura
  de ficha de esa URL (solo en memoria, TTL 24 h); `priceOverrides` guarda aparte el precio
  corregido a mano de las piezas del catálogo (persistido). Si el usuario vuelve a pegar la
  misma URL en < 24 h, se ofrece lo cacheado antes de refrescar. La fecha de lectura se ve en
  la caja (fila de la pieza, junto a la tienda), no en el PDF.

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

### 5.7 Multi-moneda (decisión: sí desde el MVP)

F0 lo confirma: Coolmod devuelve **1699.95 EUR**. Pintar eso como `$1,700` sería un error de
factura, no un detalle estético.

**Regla propuesta: no se convierte nada.** Cada `Part` lleva su `currency` (ISO 4217,
`"USD"` por defecto para el catálogo). Si la build mezcla monedas, los totales se muestran
**agrupados por moneda** (`$1.234 + 1.699,95 €`) en vez de inventar un tipo de cambio.

Archivos y puntos exactos a tocar (7 sitios de formateo, verificados):

| Archivo                             | Línea         | Qué hace hoy                                           |
| ----------------------------------- | ------------- | ------------------------------------------------------ |
| `src/App.tsx`                       | 83            | Total de cabecera con `"$" + toLocaleString("en-US")`  |
| `src/components/AssemblyBox.tsx`    | 63            | Precio del servicio de montaje                         |
| `src/components/CategoryPicker.tsx` | términos `price` / opciones | Precio de la pieza seleccionada y de cada opción       |
| `src/components/SummarySidebar.tsx` | 106, 145, 155 | Filas, servicio y total                                |
| `src/data/pdf.ts`                   | 49            | `const money = (n) => "$" + n.toLocaleString("en-US")` |

Diseño:

```ts
// src/data/money.ts
export function formatMoney(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(amount);
}
export function totalsByCurrency(build: BuildSelection): Array<{ currency: string; total: number }>;
```

- `partsTotal` se conserva para el caso de una sola moneda y para los tests actuales.
- `budgetTotal` pasa a `budgetTotals` (array por moneda) y la UI decide si pinta una línea o
  varias. El PDF imprime una línea de subtotal por moneda.
- El símbolo deja de estar hardcodeado: `formatMoney(1234.5, "USD")` → `1.234,50 US$` con
  `es-ES`, que es lo correcto para un usuario español.

### 5.8 Compatibilidad con piezas custom

Decisión propuesta: **permisivas + transparentes**.

- `getCompatibilityIssues` ya ignora campos `undefined` → una pieza custom no bloquea nada.
- La tarjeta y el `CategoryPicker` muestran la etiqueta **«specs sin verificar»**.
- El resumen añade un aviso discreto: «N componentes sin especificaciones verificadas».
- **Descartado**: formulario de specs manuales (socket, vatios, longitud). El alta manual
  pide solo nombre, precio y categoría; las piezas quedan como «specs sin verificar».

Esto evita el peor resultado posible: que la app **bloquee** un componente que el usuario
sabe que es correcto porque no pudo leer su socket.

**Ojo con el lado contrario:** `estimateTotalDraw` hace `build.cpu?.tdp ?? 65` y
`build.gpu?.tdp ?? 75`. Una CPU/GPU custom sin `tdp` **rebaja** el consumo estimado y, por
tanto, la fuente recomendada. Mitigación: si una pieza custom sin `tdp` está en la build,
el resumen muestra «consumo estimado con valores por defecto» en vez de un número firme.

---

## 6. Fases

| Fase                              | Contenido                                                                                                                            | Archivos                                                                                                                                                          | Criterio de aceptación                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **F0 · Spike** ✅ (hecho)         | Transporte probado contra 5 tiendas reales                                                                                           | —                                                                                                                                                                 | **Hecho**: ver §4.1. Cascada `direct → jina → manual`; MediaMarkt/PCComponentes no se cubren sin proxy propio              |
| **F1 · Extractor** ✅ (hecho)     | `extractProduct`, parseo de precios, inferencia de categoría, tipos, extractor de Amazon                                             | `src/data/productUrl/{types,price,category,extract,index}.ts`, `src/types.ts`, `src/__tests__/productUrl.test.ts`, `src/__tests__/fixtures/*`                     | **34 tests** en verde con fixtures reales de Coolmod, MediaMarkt y Amazon; 0 red                                           |
| **F2 · UI + store** ✅ (hecho)    | `PartUrlInput` (barra + tarjeta editable + formulario manual), `addCustomPart`/`deleteCustomPart`, persistencia v3, **multi-moneda** | `components/PartUrlInput.tsx`, `data/money.ts`, `store/useBuildStore.ts`, `App.tsx`, `components/{CategoryPicker,AssemblyBox,SummarySidebar,PartThumb}.tsx`, `index.css` | Hecho: cascada de transporte probada (5 tests), pieza custom persistida y rehidratada (test), totales agrupados por moneda |
| **F3 · PDF** ✅ (hecho)           | Columna TIENDA + `doc.link`, `buildBudgetRows` puro, subtotales por moneda                                                           | `data/pdf.ts`, `__tests__/pdf.test.ts`                                                                                                                            | Hecho: el PDF pinta el dominio, la celda es clicable y hay test de filas con y sin enlace                                  |
| **F4 · Reutilización** ✅ (hecho) | Grupo «Añadidos por enlace» en `CategoryPicker` (sin papelera por fila), caché 24 h                                                      | `CategoryPicker.tsx`, store                                                                                                                                              | Una pieza custom aparece en builds nuevas y es reutilizable                                                                |
| **F5 · Opcional**                 | `ownProxy`, moneda multidivisa                                                                                                       | —                                                                                                                                                                 | —                                                                                                                          |

#### Notas de implementación de F1

Dos decisiones que no estaban en el plan y salieron de los tests:

1. **La heurística es último recurso, no complemento.** Si un extractor fiable ya encontró
   precio, buscar `"price": N` en cualquier JSON del HTML solo metía en la lista el precio
   **tachado** (Coolmod 1999.95 frente a 1699.95). Ahora solo se ejecuta si no hubo ningún
   otro candidato.
2. **Deduplicar por importe, no por importe+moneda.** El mismo precio aparece con y sin
   moneda según el extractor; se conserva el que la trae con la confianza más alta.

También se descartan explícitamente los `priceSpecification` con `StrikethroughPrice` o
`ListPrice`: no son el precio de compra, y la UI podría confundirlos con una oferta.

#### Notas de implementación de F2 y F3

1. **La moneda vacía no imprime nada.** `totalsByCurrency` devuelve siempre al menos la
   moneda del catálogo, aunque la build esté vacía: sin eso, la cabecera y el resumen
   mostraban una cadena vacía en vez de `$0`.
2. **Una fila por moneda, nunca una conversión.** Cabecera, resumen y PDF pintan
   `$1.234 + 1699,95 €`; el PDF imprime un subtotal y un TOTAL por moneda.
3. **El PDF reserva 60 mm al pie de la tabla.** Con 5 columnas las filas crecen; sin esa
   reserva el bloque de totales se iba solo a una página nueva sin cabecera de tabla.
4. **La pieza custom se resuelve antes que el catálogo** en `buildFromIds`: el id
   `custom-<hash de la URL>` no existe en el repositorio, así que se busca primero en
   `customParts` persistidas. Dos veces la misma URL = la misma pieza, no un duplicado.
5. **Rellenar a mano reutiliza el mismo camino**: se construye un `ProductDraft` vacío y se
   pasa por `draftToPart`, así que una pieza manual y una extraída tienen la misma forma.

Estimación gruesa del MVP (F1-F3): **3-5 jornadas**. Si se exige cubrir MediaMarkt y
PCComponentes, hay que añadir F5.1 (proxy propio) al MVP: +1-3 jornadas según hosting.

---

## 7. Riesgos

| Riesgo                                            | Impacto                  | Mitigación                                                                  |
| ------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------- |
| CORS impide leer la tienda                        | Feature inútil           | Transporte por proxy + fallback manual **siempre**                          |
| Anti-bot / 403                                    | Extracción vacía         | F0 lo mide; mensaje claro; manual                                           |
| Tienda SPA sin SSR                                | HTML sin datos           | Aceptar; el proxy con render (Jina) ayuda                                   |
| Precio equivocado (descuento, envío, mensualidad) | Factura incorrecta       | Candidatos + confirmación obligatoria                                       |
| Moneda distinta                                   | Importes mal etiquetados | `currency` + `formatMoney`; o MVP moneda única declarada                    |
| Enlace roto o precio cambiado                     | Presupuesto obsoleto     | `fetchedAt` visible en UI y PDF                                             |
| SSRF (solo si hay proxy propio)                   | Riesgo de seguridad      | Lista blanca de esquemas, bloqueo de IPs privadas, timeout, tamaño          |
| `localStorage` lleno                              | Pérdida de estado        | Guardar solo URLs, no imágenes; límite de ~100 custom                       |
| Scraping y ToS                                    | Legal                    | Solo uso personal, no redistribuir datos, respetar `robots.txt`; documentar |

---

## 8. Tests previstos

- `productUrl/extract.test.ts`: JSON-LD simple, `@graph`, `AggregateOffer`, OG-only,
  microdata-only, HTML sin datos → `null` controlado.
- `productUrl/price.test.ts`: `1.299,00 €`, `$1,299.00`, `1 299,95 €`, `1299`.
- `productUrl/category.test.ts`: RTX 5070 → gpu, Ryzen 7 → cpu, DDR5 → ram…
- `__tests__/persistence.test.tsx`: payload v1 (solo `buildIds`) → v3 conserva la build.
- `components/PartUrlInput.test.tsx`: fetch mockeado, flujo feliz, error CORS, manual.
- `pdf.test.ts`: `buildBudgetRows` incluye la URL y el dominio correcto.

---

## 9. Decisiones abiertas

1. ~~**Transporte**~~ → **decidido con datos**: cascada `direct → jina → manual`.
   Queda abierto si el proxy propio entra en el MVP (necesario para MediaMarkt/PCComponentes).
2. ~~**Moneda**~~ → **decidido**: € y $ desde el MVP, sin conversión, totales agrupados por moneda (§5.7).
3. **Precio**: ¿se permite añadir sin precio (0) o es obligatorio confirmarlo?
4. ~~**Specs**~~ → **decidido**: basta con «sin verificar». El alta manual no pide specs.
