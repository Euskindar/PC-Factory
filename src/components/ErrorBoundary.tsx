// ErrorBoundary global de la app: captura errores de render de los
// componentes hijos y ofrece un fallback con recuperación (borrar los datos
// guardados y recargar, o simplemente recargar).
import React from "react";
import { useBuildStore } from "../store/useBuildStore";

interface Props {
  children: React.ReactNode;
}

interface State {
  // Lo que React propaga no siempre es un `Error` (strings, objetos o
  // promesas rechazadas): se guarda como `unknown` y se normaliza al
  // renderizar.
  error: unknown;
}

export class ErrorBoundary extends React.Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[PC Factory] Error de render", error, info.componentStack);
  }

  private handleClearAndReload = (): void => {
    useBuildStore.getState().clearUserData();
    window.location.reload();
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): React.ReactNode {
    const { error } = this.state;
    if (error) {
      // Si lo capturado no es un `Error` con mensaje (React puede
      // propagar cualquier valor), se muestra un mensaje genérico.
      const message =
        error instanceof Error && error.message ? error.message : "Error desconocido";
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
