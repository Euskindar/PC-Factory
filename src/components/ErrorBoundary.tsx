// ErrorBoundary global de la app: captura errores de render de los
// componentes hijos y ofrece un fallback con recuperación (borrar los datos
// guardados y recargar, o simplemente recargar).
import React from "react";
import { useBuildStore } from "../store/useBuildStore";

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
    // React no siempre propaga un `Error` (strings, objetos o promesas
    // rechazadas): el mensaje se accede de forma segura.
    const message = error instanceof Error ? error.message : String(error);
    console.error("[PC Factory] Error de render:", message, error, info.componentStack);
  }

  private handleClearAndReload = (): void => {
    // Borrar build + piezas custom + precios es irrecuperable con un clic:
    // se pide confirmación y, si el usuario cancela, no se borra ni se
    // recarga nada.
    if (!window.confirm("Se borrarán la build y las piezas guardadas. ¿Continuar?")) return;
    try {
      // `clearUserData` escribe en localStorage vía el `persist` de
      // zustand: en modo privado, con la cuota agotada o con el storage
      // deshabilitado puede lanzar una excepción.
      useBuildStore.getState().clearUserData();
    } catch {
      // clearUserData falló (storage deshabilitado, cuota, etc.):
      // intentamos borrar la clave de persistencia a mano.
      try {
        localStorage.removeItem("pc-factory-build");
      } catch {
        // localStorage también bloqueado: no recargamos para evitar un
        // bucle infinito (payload corrupto → recarga → mismo error).
        return;
      }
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
