// ErrorBoundary global de la app: captura errores de render de los
// componentes hijos y ofrece un fallback con recuperación (borrar los datos
// guardados y recargar, o simplemente recargar).
import React from "react";
import { PERSIST_KEY, useBuildStore } from "../store/useBuildStore";
import { debouncedStorage } from "../store/debouncedStorage";

interface Props {
  children: React.ReactNode;
}

interface State {
  // Flag explícito: decide si se pinta el fallback. NO se decide con la
  // veracidad del valor lanzado, porque React puede propagar valores
  // falsy (`throw ""`, `throw 0`, `throw undefined`) y un `if (error)`
  // no los activaría: React seguiría propagando el error.
  hasError: boolean;
  // Lo que React propaga no siempre es un `Error` (strings, objetos o
  // promesas rechazadas): se guarda como `unknown` y se normaliza al
  // renderizar.
  error: unknown;
}

/** Texto fijo del fallback en producción: el mensaje crudo no se pinta. */
const FALLBACK_MESSAGE = "Algo ha fallado al dibujar la interfaz. Prueba a recargar.";

export class ErrorBoundary extends React.Component<Props, State> {
  override state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, error };
  }

  override componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    // El valor real queda solo aquí (consola), no en el DOM en producción.
    const message = error instanceof Error ? error.message : String(error);
    console.error("[PC Factory] Error de render:", message, error, info.componentStack);
  }

  private handleClearAndReload = (): void => {
    // Borrar build + piezas custom + precios es irrecuperable con un clic:
    // se pide confirmación y, si el usuario cancela, no se borra ni se
    // recarga nada.
    if (!window.confirm("Se borrarán la build y las piezas guardadas. ¿Continuar?")) return;
    try {
      // `clearUserData` limpia el estado y encola la escritura persistida
      // (debouncedStorage): no toca localStorage de forma síncrona.
      useBuildStore.getState().clearUserData();
    } catch {
      // Fallo inesperado del store (no del storage): no impide intentar el
      // borrado directo de la clave, que es lo que decide la recarga.
    }
    // El borrado no depende del flush de pagehide al recargar: un fallo de
    // cuota ahí se descarta en silencio y el payload viejo sobreviviría a
    // la recarga (volvería al error en bucle). `removeItem` de
    // debouncedStorage cancela además la escritura pendiente que
    // `clearUserData` acaba de encolar, que si no se volcaría después de
    // borrar la clave.
    try {
      debouncedStorage.removeItem(PERSIST_KEY);
    } catch {
      // No se pudo borrar: los datos que provocaron el error siguen ahí,
      // así que recargar repetiría el fallo en bucle.
      return;
    }
    window.location.reload();
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): React.ReactNode {
    const { hasError, error } = this.state;
    if (hasError) {
      // Si lo capturado no es un `Error` con mensaje (React puede
      // propagar cualquier valor), se usa un mensaje genérico. En
      // producción el mensaje crudo no se pinta (puede llevar rutas o
      // internals de librerías): el valor real queda solo en el
      // `console.error` de `componentDidCatch`; en desarrollo se muestra
      // para poder depurar.
      const raw =
        error instanceof Error && error.message ? error.message : "Error desconocido";
      const message = import.meta.env.DEV ? raw : FALLBACK_MESSAGE;
      return (
        <div role="alert">
          <h1>Algo ha fallado</h1>
          <p>{message}</p>
          <button type="button" onClick={this.handleClearAndReload}>
            Borrar build y piezas guardadas y recargar
          </button>
          <button type="button" onClick={this.handleReload}>
            Recargar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
