/**
 * Envoltura asíncrona para localStorage: `setItem` no escribe de forma
 * síncrona, sino que acumula el último valor y lo volca tras ~200 ms.
 * Así los cambios continuos (arrastres, ediciones de precio seguidas) no
 * golpean el almacenamiento con una escritura por cada `set` del store.
 *
 * `getItem` sigue siendo síncrono (lectura directa de localStorage): el
 * `persist` de zustand hidrata el store al importarlo y no puede esperar.
 *
 * El flush se dispara automáticamente en `pagehide` y `visibilitychange`
 * (cuando el documento pasa a hidden) para evitar pérdida de datos al
 * cerrar la pestaña. También se exporta `flush` para que los tests puedan
 * forzar la escritura sin depender de timers.
 */

let pendingValue: string | null = null;
let pendingKey: string | null = null;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
const DEBOUNCE_MS = 200;

// Identificador de instancia: `vi.resetModules` (tests) crea una copia
// nueva del módulo, pero los timers de la copia anterior siguen vivos. El
// contador en globalThis permite que un timer viejo se reconozca
// obsoleto y descarte su escritura en vez de volcar un payload viejo
// sobre el localStorage de la instancia vigente.
const INSTANCE_KEY = "__pcFactoryDebouncedStorageInstance";
// Indirección del flush vigente: cada carga del módulo asigna aquí su
// `flush` para que los listeners (registrados una sola vez) invoquen
// siempre el de la instancia más reciente.
const FLUSH_KEY = "__pcFactoryDebouncedStorageFlush";
const globals = globalThis as Record<string, unknown>;
// Contador monótono: cada copia nueva del módulo (tests con
// `vi.resetModules`) obtiene un id propio; al registrarse, las copias
// anteriores quedan obsoletas y sus timers descartan la escritura.
const instance = ((globals[INSTANCE_KEY] as number | undefined) ?? -1) + 1;
globals[INSTANCE_KEY] = instance;

const isStale = (): boolean => globals[INSTANCE_KEY] !== instance;

/**
 * Volcado inmediato tolerante a cuota/storage deshabilitado: con el
 * storage debounced el `setItem` real ocurre dentro del timer (o del
 * flush), no en la llamada del store, así que un fallo aquí sería una
 * excepción asíncrona sin llamador que la capture. Desde el timer no hay
 * recuperación posible: se descarta.
 */
function writeNow(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Cuota agotada o storage deshabilitado: sin acción posible.
  }
}

/**
 * Guarda el último valor pendiente y programa la escritura a localStorage.
 * Las llamadas sucesivas reemplazan el temporizador (debounce).
 */
function setItem(key: string, value: string): void {
  pendingValue = value;
  pendingKey = key;
  if (pendingTimer) clearTimeout(pendingTimer);
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    if (isStale() || pendingValue === null || pendingKey === null) return;
    writeNow(pendingKey, pendingValue);
    pendingValue = null;
    pendingKey = null;
  }, DEBOUNCE_MS);
}

/** Lectura síncrona: no pasa por el buffer. */
function getItem(key: string): string | null {
  return localStorage.getItem(key);
}

/**
 * Vuelca el valor pendiente a localStorage de forma inmediata.
 * Útil en tests para evitar la espera del timer.
 */
export function flush(): void {
  const value = pendingValue;
  const key = pendingKey;
  cancel();
  if (value !== null && key !== null && !isStale()) {
    writeNow(key, value);
  }
}

// Esta copia pasa a ser la flush vigente para los listeners de unload.
globals[FLUSH_KEY] = flush;

/** Descarta la escritura pendiente sin volcarla (p. ej. entre tests). */
export function cancel(): void {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingValue = null;
  pendingKey = null;
}

/**
 * Registra los listeners de pagehide y visibilitychange una sola vez.
 * Se llama en la inicialización del módulo para que el flush ocurra
 * antes de que la pestaña se cierre. El guard en globalThis evita
 * duplicar listeners cuando los tests resetean módulos: el documento
 * sobrevive entre resets y cada copia volvería a registrarse. Los
 * listeners NO capturan el `flush` léxico de esta copia: lo invocan a
 * través de la indirección global, que cada carga de módulo actualiza
 * al suyo; si capturaran la primera copia, tras un reset ese flush sería
 * no-op (`isStale`) y el de la instancia vigente no correría al cerrar.
 */
function registerFlushOnUnload(): void {
  if (globals.__pcFactoryFlushRegistered) return;
  globals.__pcFactoryFlushRegistered = true;
  const invokeCurrentFlush = (): void => {
    const current = globals[FLUSH_KEY];
    if (typeof current === "function") (current as () => void)();
  };
  // `pagehide` es el evento estándar para "el usuario está abandonando la
  // página". `visibilitychange` cubre los casos donde `pagehide` no se
  // dispara (p. ej. algunas versiones de Chrome/Edge con navegación por
  // historial).
  document.addEventListener("pagehide", invokeCurrentFlush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") invokeCurrentFlush();
  });
}

registerFlushOnUnload();

/** Storage compatible con la interfaz de `zustand/middleware/persist`. */
export const debouncedStorage = {
  getItem,
  setItem,
  removeItem(key: string): void {
    // Se cancela la escritura pendiente de esta clave: si no, un `setItem`
    // encolado antes del borrado (p. ej. al vaciar la build) resucitaría
    // los datos justo después de eliminarlos.
    if (pendingKey === key) cancel();
    localStorage.removeItem(key);
  },
};
