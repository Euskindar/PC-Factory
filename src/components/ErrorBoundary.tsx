// ErrorBoundary global de la app: captura errores de render de los
// componentes hijos y ofrece un fallback con recuperación (vaciar el build
// persistido y recargar, o simplemente recargar).
import React from "react";
import { useBuildStore } from "../store/useBuildStore";

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[PC Factory] Error de render", error, info.componentStack);
  }

  private handleClearAndReload = (): void => {
    useBuildStore.getState().clearBuild();
    window.location.reload();
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): React.ReactNode {
    const { error } = this.state;
    if (error) {
      return (
        <div role="alert">
          <h1>Algo ha fallado</h1>
          <p>{error.message}</p>
          <button type="button" onClick={this.handleClearAndReload}>
            Vaciar build y recargar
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
