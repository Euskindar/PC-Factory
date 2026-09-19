# PC Factory

Proyecto frontend con React, TypeScript y Vite.

## Stack

- **React** — UI
- **TypeScript** — tipado estricto
- **Vite** — bundler y dev server con HMR
- **ESLint** — linting

## Estructura

```
.
├── index.html
├── package.json
├── package-lock.json
├── vite.config.ts
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── eslint.config.js
├── .gitignore
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css
    └── components/
```

## Instalación

```bash
npm install
```

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Dev server con HMR |
| `npm run build` | Build de producción en `dist/` |
| `npm run preview` | Previsualiza el build |
| `npm run lint` | ESLint sobre el proyecto |

## React Compiler

No está habilitado por su impacto en rendimiento de dev y build. Para activarlo, ver la documentación oficial.

## ESLint

Para producción, se recomienda habilitar reglas type-aware reemplazando `tseslint.configs.recommended` por `tseslint.configs.recommendedTypeChecked`. Opcionalmente, añadir `eslint-plugin-react-x` y `eslint-plugin-react-dom` para reglas específicas de React.

## Build

El build genera `dist/`. No se versiona (excluida por `.gitignore`).
