// Updated Vite config with PWA and build optimizations
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      manifest: {
        name: "PC Factory",
        short_name: "PC Factory",
        start_url: ".",
        display: "standalone",
        lang: "es",
        background_color: "#0f1114",
        theme_color: "#0f1114",
        icons: [
          {
            // La ruta es relativa a la base del sitio; Vite copia public/*
            // a la raíz de dist, por lo que "public/favicon.svg" daría 404.
            // (icons.svg es el sprite de iconos sociales, no el icono de app.)
            src: "/favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
          },
        ],
      },
    }),
  ],
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 500,
  },
});
