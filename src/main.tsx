import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { initTpuRepository } from "./data/tpu";
import { useBuildStore } from "./store/useBuildStore";

function bootstrap() {
  // Primer render inmediato con el catálogo local; TPU se hidrata después
  // y refreshFromRepository() re-resuelve la selección sin perder piezas.
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  );

  void initTpuRepository()
    .then((result) => {
      // Re-resuelve ids persistidos contra el repo activo (TPU o fallback local).
      useBuildStore.getState().refreshFromRepository();
      if (result.ok) {
        console.info("[PC Factory] Catálogo TPU cargado", result.counts);
      } else {
        console.warn("[PC Factory] TPU no disponible, usando catálogo local", result.error);
      }
    })
    .catch((err) => {
      console.warn("[PC Factory] Error cargando TPU, usando catálogo local", err);
      useBuildStore.getState().refreshFromRepository();
    });
}

bootstrap();
