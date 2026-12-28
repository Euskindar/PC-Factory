import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useBuildStore } from "../store/useBuildStore";
import { useShallow } from "zustand/react/shallow";

/** ¿El foco vigente (`document.activeElement`) sigue dentro de la pila? */
function focusInsideStack(stack: HTMLDivElement | null): boolean {
  return stack !== null && stack.contains(document.activeElement);
}

/**
 * Pila de avisos de la build: compatibilidad aplicada, deshacer de un
 * «Vaciar», avisos informativos y nueva versión del service worker.
 *
 * Es infraestructura de avisos, no contenido de la build, así que vive en
 * un componente propio: App solo selecciona lo que pinta y esta pila
 * concentra su lógica de autocierre y pausa por foco. La clase
 * `.pf-toast-stack` y el comportamiento (pausa con puntero/foco, timers por
 * toast) son el contrato que consumen los tests.
 */
export function ToastStack() {
  const {
    clearedParts,
    lastCleared,
    toast,
    dismissCleared,
    undoClearBuild,
    dismissUndo,
    setToast,
  } = useBuildStore(
    useShallow((s) => ({
      clearedParts: s.clearedParts,
      lastCleared: s.lastCleared,
      toast: s.toast,
      dismissCleared: s.dismissCleared,
      undoClearBuild: s.undoClearBuild,
      dismissUndo: s.dismissUndo,
      setToast: s.setToast,
    })),
  );

  // Actualización del service worker: el plugin va en "prompt" y sin UI
  // propia, así que el aviso vive en esta pila y la recarga la decide el
  // usuario; nunca se aplica una actualización sin confirmación.
  const {
    needRefresh: [swUpdate, setSwUpdate],
    updateServiceWorker,
  } = useRegisterSW();

  // El puntero y el foco pausan el autocierre por separado: con un único
  // booleano las dos fuentes se pisan (salir con el ratón reanudaba aunque
  // el foco siguiera dentro, y viceversa). Trade-off: al reanudar el
  // intervalo se reinicia completo (no se arrastra el tiempo restante) para
  // no rastrear deltas; la lectura ya tuvo su oportunidad.
  const [hovered, setHovered] = useState(false);
  // Los eventos de foco solo reejecutan los efectos (un tick): la pausa se
  // decide comprobando en vivo si el foco sigue dentro de la pila, en vez
  // de guardar un flag. Hacerlo así es a propósito: al cerrarse un toast
  // con el teclado (Enter/Espacio) el navegador no dispara blur sobre el
  // elemento eliminado y un flag quedaría colgado en true, bloqueando el
  // autocierre para siempre. El tick también sube al completarse la salida
  // animada de `AnimatePresence`: durante el `exit` (~300 ms) el botón con
  // foco sigue montado y dentro de la pila, y al desmontarse no hay evento
  // de foco que avise; el tick es la única señal de que ya se puede reanudar.
  const [focusTick, setFocusTick] = useState(0);
  const stackRef = useRef<HTMLDivElement | null>(null);
  // Firma de la pila: cualquier aparición/desaparición de un toast
  // reejecuta los tres efectos, que re-comprueban la pausa en vivo.
  // Trade-off asumido: también reinicia el temporizador de los toasts que
  // ya estaban contando, así que su vida se alarga cuando otro toast
  // aparece o desaparece mientras tanto.
  const stackSig = `${clearedParts.length}|${lastCleared ? 1 : 0}|${toast ? 1 : 0}|${swUpdate ? 1 : 0}`;

  // Auto-descarta el aviso de incompatibilidades pasados unos segundos.
  // El cleanup corre siempre: en pausa el timer se limpia y no se repone;
  // al levantarse la pausa el intervalo arranca de nuevo completo. Las
  // deps incluyen `hovered`, `focusTick` y `stackSig` para re-comprobar la
  // pausa en vivo cuando cambia el foco o la pila.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (clearedParts.length > 0 && !hovered && !focusInsideStack(stackRef.current)) {
      timer.current = setTimeout(() => dismissCleared(), 6000);
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [clearedParts, dismissCleared, hovered, focusTick, stackSig]);

  // La opción de deshacer un «Vaciar» caduca sola: no es un dato que el
  // técnico quiera arrastrar de una consulta a la siguiente.
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (lastCleared && !hovered && !focusInsideStack(stackRef.current)) {
      undoTimer.current = setTimeout(() => dismissUndo(), 8000);
    }
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      undoTimer.current = null;
    };
  }, [lastCleared, dismissUndo, hovered, focusTick, stackSig]);

  // El toast informativo (p. ej. build incompleta al exportar) se
  // autocierra; el de compatibilidad tiene su propio temporizador.
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (toast && !hovered && !focusInsideStack(stackRef.current)) {
      toastTimer.current = setTimeout(() => setToast(null), 4000);
    }
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = null;
    };
  }, [toast, setToast, hovered, focusTick, stackSig]);

  return (
    <LazyMotion features={domAnimation}>
      <div
        ref={stackRef}
        className="pf-toast-stack"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        // React mapea `onFocus`/`onBlur` a focusin/focusout, que burbujean
        // hasta el contenedor; solo avisan (tick) para que los efectos
        // re-comprueben la pausa en vivo.
        onFocus={() => setFocusTick((n) => n + 1)}
        onBlur={() => setFocusTick((n) => n + 1)}
      >
        <AnimatePresence
          // La salida animada mantiene montado al hijo saliente ~300 ms;
          // al terminar se re-comprueba la pausa por foco en vivo.
          onExitComplete={() => setFocusTick((n) => n + 1)}
        >
          {clearedParts.length > 0 && (
            <m.div
              key="cleared-toast"
              className="pf-toast"
              role="status"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.3 }}
            >
              <span className="pf-toast-icon" aria-hidden="true">
                ⚠
              </span>
              <div className="pf-toast-body">
                <strong>Compatibilidad aplicada</strong>
                <span>
                  {clearedParts.length > 1
                    ? "Se eliminaron piezas incompatibles"
                    : "Se eliminó una pieza incompatible"}
                  : {clearedParts.map((p) => p.name).join(", ")}
                </span>
              </div>
              <button
                type="button"
                className="pf-toast-close"
                aria-label="Cerrar aviso"
                onClick={dismissCleared}
              >
                ×
              </button>
            </m.div>
          )}

          {/* Vaciar ofrece deshacer: un clic no debe costar la build entera.
              `role="status"` va en el contenedor exterior, igual que en el
              resto de toasts, para que la región viva cubra la notificación
              completa y no solo el cuerpo. */}
          {lastCleared && (
            <m.div
              key="undo-toast"
              className="pf-toast pf-toast-info"
              role="status"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.3 }}
            >
              <span className="pf-toast-icon" aria-hidden="true">
                ↺
              </span>
              <div className="pf-toast-body">
                <strong>Build vaciada</strong>
                <span>Puedes recuperar las piezas que había.</span>
              </div>
              <button type="button" className="pf-toast-action" onClick={undoClearBuild}>
                Deshacer
              </button>
              <button
                type="button"
                className="pf-toast-close"
                aria-label="Cerrar aviso"
                onClick={dismissUndo}
              >
                ×
              </button>
            </m.div>
          )}

          {/* Toast genérico (info) */}
          {toast && (
            <m.div
              key="toast-info"
              className={`pf-toast pf-toast-info ${toast.kind}`}
              role="status"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.3 }}
            >
              <span className="pf-toast-icon" aria-hidden="true">
                {toast.kind === "error" ? "⚠" : "ℹ"}
              </span>
              <div className="pf-toast-body">
                <strong>{toast.kind === "error" ? "No se puede exportar" : "Aviso"}</strong>
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                className="pf-toast-close"
                aria-label="Cerrar aviso"
                onClick={() => setToast(null)}
              >
                ×
              </button>
            </m.div>
          )}

          {/* Nueva versión del service worker: la recarga es manual */}
          {swUpdate && (
            <m.div
              key="sw-update-toast"
              className="pf-toast pf-toast-info"
              role="status"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.3 }}
            >
              <span className="pf-toast-icon" aria-hidden="true">
                ⬇
              </span>
              <div className="pf-toast-body">
                <strong>Nueva versión disponible</strong>
                <span>Recarga para aplicar los últimos cambios.</span>
              </div>
              <button
                type="button"
                className="pf-toast-action"
                // Si falla la descarga/activación de la nueva versión (red,
                // caché), se registra en vez de tragarse el rejection en
                // silencio; el aviso se queda montado para reintentar.
                onClick={() =>
                  void updateServiceWorker().catch((error) =>
                    console.error("[PC Factory] Falló la actualización del service worker", error),
                  )
                }
              >
                Recargar
              </button>
              <button
                type="button"
                className="pf-toast-close"
                aria-label="Cerrar aviso"
                onClick={() => setSwUpdate(false)}
              >
                ×
              </button>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </LazyMotion>
  );
}
