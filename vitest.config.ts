import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      name: "pwa-register-stub",
      // En los tests no hay service worker: el módulo virtual del PWA se
      // sustituye por un stub con la misma forma del hook real (nunca hay
      // actualización pendiente y recargar no hace nada).
      resolveId(id) {
        if (id === "virtual:pwa-register/react") return "\0pwa-register-stub";
        return null;
      },
      load(id) {
        if (id === "\0pwa-register-stub") {
          return `export function useRegisterSW() {
  const noop = () => {};
  return {
    needRefresh: [false, noop],
    offlineReady: [false, noop],
    updateServiceWorker: () => Promise.resolve(),
  };
}`;
        }
        return null;
      },
    },
  ],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
  },
});
