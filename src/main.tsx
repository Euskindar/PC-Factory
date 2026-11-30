import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import { initTpuRepository } from "./data/tpu";
import { useBuildStore } from "./store/useBuildStore";

async function bootstrap() {
  try {
    const result = await initTpuRepository();
    // Re-resuelve ids persistidos contra el repo activo (TPU o fallback local).
    useBuildStore.getState().refreshFromRepository();
    if (result.ok) {
      console.info("[PC Factory] Catálogo TPU cargado", result.counts);
    } else {
      console.warn("[PC Factory] TPU no disponible, usando catálogo local", result.error);
    }
  } catch (err) {
    console.warn("[PC Factory] Error cargando TPU, usando catálogo local", err);
    useBuildStore.getState().refreshFromRepository();
  }

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

bootstrap();
