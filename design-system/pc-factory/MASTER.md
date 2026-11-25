# Design System Master File — PC Factory

> **LOGIC:** When building a specific page, first check `design-system/pc-factory/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.
>
> **SOURCE OF TRUTH:** Los tokens vivos viven en `src/index.css` (`:root`) y las fuentes en
> `index.html` (Google Fonts). Este archivo los documenta; si hay discrepancia, gana el código
> y este documento debe corregirse en el mismo cambio.

---

**Project:** PC Factory — constructor de PCs (configurador)
**Category:** E-commerce / Configurador
**Stack:** Vite 8 · React 19 · TypeScript · Tailwind v4 (`@tailwindcss/vite`) · framer-motion · zustand
**Reviewed:** 2026-11-25 (revisado manualmente contra `src/index.css` e `index.html`)

---

## Identity

**Tema:** retro-moderno — *negro espejo · violeta glow · bordes brillantes · tipos mono/display*.
Dark-only (`color-scheme: dark` en `html`). No existe modo claro.

**Vibración:** hardware, terminal, taller. Tipografía display angular (Chakra Petch),
cuerpo técnico legible (Space Grotesk), datos y precios en mono (JetBrains Mono).
El acento violeta se usa de forma escasa y luminosa (glow), nunca como relleno grande.

---

## Global Rules

### Color Palette

Tokens definidos en `src/index.css` → `:root`. Usar siempre `var(--token)`, jamás hex literal
fuera de la definición de tokens.

| Rol | Token | Valor | Uso |
|-----|-------|-------|-----|
| Fondo base | `--bg` | `#000000` | Body, fondos duros |
| Fondo suave | `--bg-soft` | `#0a0a0f` | Alternancia sutil de secciones |
| Panel 1 | `--panel` | `#12121a` | Tarjetas, cajas, cabeceras |
| Panel 2 | `--panel-2` | `#171722` | Nivel de elevación intermedio |
| Panel 3 | `--panel-3` | `#1d1d2b` | Hover / estados activos de panel |
| Borde | `--border` | `#272738` | Bordes estándar |
| Borde suave | `--border-soft` | `#1e1e2a` | Separadores discretos |
| Texto | `--text` | `#ececf4` | Texto principal |
| Texto atenuado | `--text-dim` | `#9d9db3` | Texto secundario |
| Texto tenue | `--text-faint` | `#5f5f78` | Hints, etiquetas bajas |
| Acento | `--accent` | `#8b5cf6` | Violeta principal: CTA, selección, resaltado |
| Acento suave | `--accent-soft` | `#a78bfa` | Hover de acento, focus |
| Acento glow | `--accent-glow` | `rgba(139, 92, 246, 0.35)` | Halos, `box-shadow`/`drop-shadow` del acento |
| Borde brillante | `--edge` | `#e8e8f2` | Edges luminosos (marcas del tema) |
| Éxito | `--ok` | `#4ade80` | Compatible, precios positivos |
| Advertencia | `--warn` | `#fb923c` | Incompatibilidad, avisos |
| Error | `--err` | `#f87171` | Pieza bloqueada, destrucción |

**Reglas de color:**
- Un solo acento (violeta). Los colores semánticos (`--ok`/`--warn`/`--err`) solo comunican
  estado; no decoran.
- Los fondos del body llevan un wash radial violeta muy tenue (16% y 5% de `--accent-glow`,
  `background-attachment: fixed`). No duplicar ese efecto en secciones.
- Contraste: texto normal sobre fondo ≥ 4.5:1. `--text-faint` solo para texto no crítico.

### Typography

Cargadas en `index.html` (Google Fonts, `display=swap`):

| Rol | Fuente | Weights | Token |
|-----|--------|---------|-------|
| Display (H1–H3, títulos de sección) | **Chakra Petch** | 500, 600, 700 | `var(--font-display)` |
| Cuerpo (UI general) | **Space Grotesk** | 400, 500, 600, 700 | `var(--font-body)` |
| Mono (precios, specs, stats, botones técnicos) | **JetBrains Mono** | 400, 600 | `var(--font-mono)` |

**Reglas de tipo:**
- Nunca introducir una cuarta familia.
- Headings: `letter-spacing: 0.02em`, `margin: 0` (ya definido globalmente).
- Precios y valores numéricos siempre en `var(--font-mono)`.
- No usar la carga de fuentes como recurso visual (no `font-display: optional`).

### Radii & Space

| Token | Valor | Uso |
|-------|-------|-----|
| `--r-lg` | `20px` | Paneles grandes |
| `--r-md` | `14px` | Cajas, tarjetas |
| `--r-sm` | `9px` | Chips, inputs pequeños |

No hay escala `--space-*` formal; el ritmo observado en el CSS es **4 / 8 / 14 / 16 / 24 / 32 px**.
Si se formaliza una escala de espacio, registrarla aquí y migrar valores ad hoc.
Contenedor principal: `max-width: 1280px`, centrado, gutters 24px.

### Elevation & Glow

- Elevación por pasos de panel (`--panel` → `--panel-2` → `--panel-3`), no por sombras grises.
- Glow del acento: `box-shadow: 0 0 12–16px var(--accent-glow)` o
  `drop-shadow(0 0 12px var(--accent-glow))` solo en elementos hero/logo/CTA.
- Cabeceras fijas: `backdrop-filter: blur(14px)` sobre `rgba(4,4,8,0.78)`.

---

## Component Conventions

**Nomenclatura:** prefijo `pf-` para todos los estilos del dominio (BEM-lite:
`pf-box`, `pf-box-header`, `pf-box-toggle`). Clases utilitarias de Tailwind solo para
ajustes puntuales; el estilo base vive en `src/index.css` con estas clases.

### Botones

| Variante | Clase | Comportamiento |
|----------|-------|----------------|
| Ghost (secundario/acción) | `pf-btn-ghost` | Bordes `--border`, texto `--text-dim`, mono; hover → `--err` (semántica: acción destructiva o de limpieza) |
| Acento (primario) | definir sobre `--accent` | Texto oscuro sobre violeta; hover `--accent-soft` |

- `cursor: pointer` global en `<button>`.
- Transiciones: `0.2s` (border-color, color, box-shadow) — mantener rango 150–300 ms.

### Cajas de selector (`pf-box`)

- Tarjeta desplegable por categoría: fondo `--panel`, radio `--r-md`, borde `--border-soft`.
- Estado lleno: `pf-box-filled`; abierto: `pf-box-open` (borde hacia `--accent`, glow sutil).
- Panel desplegable interno: `--panel-2`; opción seleccionada: `pf-option-selected` con acento;
  opción bloqueada (incompatible): `pf-option-disabled` atenuada, sin pointer.

### Chips, stats y toast

- Chips: `pf-chip`, radio `--r-sm`, fondo `--panel-2`, borde `--border-soft`.
- Stats del header: valor en `--font-mono`, etiqueta pequeña en `--text-dim`.
- Toast (`pf-toast`): slide-up framer-motion (0.3 s), icono de estado + texto + cierre
  accesible (`aria-label`). Iconos estructurales: SVG; el `⚠` actual del toast es deuda
  conocida → migrar a SVG cuando se toque el componente.

### Focus & A11y

- Focus visible global: `outline: 2px solid var(--accent-soft); outline-offset: 2px;
  border-radius: 6px` en `button:focus-visible` y `[role="button"]:focus-visible`.
  **No eliminar outlines sin sustituir.**
- Decorativos: `aria-hidden="true"` (logo, iconos junto a texto).
- Estados anunciados: `role="status"` en toast; labels en formularios y errores inline.
- `prefers-reduced-motion`: respetar en todo movimiento no esencial.

### Motion

- Librería: framer-motion. Duraciones: 0.2–0.3 s. Easing suave (ease-out / spring ligero).
- Patrones existentes: slide-up del toast (opacity + y:24), Appear/Disappear con `AnimatePresence`.
- No añadir animaciones decorativas que muevan layout (shifts). El glow puede animar
  `opacity`/`box-shadow`, nunca `transform` sobre contenedores de contenido.

---

## Anti-Patterns (Do NOT Use)

- ❌ Modo claro o paleta clara — el tema es dark-only por diseño.
- ❌ Introducir acentos de color ajenos (especialmente verdes/azules slate genéricos) — el
  acento es violeta `#8b5cf6` y uno solo.
- ❌ Cuarta familia tipográfica o hex literals fuera de tokens.
- ❌ Emojis como iconos estructurales (deja pendiente: toast ⚠ → SVG).
- ❌ Foco invisible o `outline: none` sin reemplazo.
- ❌ Hovers que cambian layout (scale/margin) en vez de color/sombra/opacity.
- ❌ Transiciones instantáneas (sin `transition` de 150–300 ms) o > 400 ms en micro-interacciones.
- ❌ Bloquear opciones incompatibles sin estado visual claro (`pf-option-disabled` + cursor no-pointer).
- ❌ Relleno grande de violeta — el acento es glow/borde/texto, no superficie.

---

## Pre-Delivery Checklist

Antes de entregar UI, verificar:

- [ ] Solo tokens `var(--*)` de `:root` — sin hex nuevos (si hace falta un color, crear token).
- [ ] Tipografías: Chakra Petch / Space Grotesk / JetBrains Mono; números en mono.
- [ ] Un solo acento violeta; semánticos `--ok/--warn/--err` solo para estado.
- [ ] `cursor-pointer` en todo lo clicable; `aria-hidden` en decorativos.
- [ ] Focus visible con `--accent-soft` en navegación por teclado.
- [ ] Contraste ≥ 4.5:1 en texto normal sobre los fondos reales.
- [ ] Transiciones 150–300 ms; `prefers-reduced-motion` respetado.
- [ ] Responsive: 375px (columna única, sin scroll horizontal), 768px, 1024px, 1440px.
- [ ] Nada oculto tras el header sticky (insets correctos).
- [ ] Opciones incompatibles: estado `pf-option-disabled` visible y no clicable.
- [ ] Toasts/avisos: `role="status"`, cierre accesible, auto-dismiss respetado.
