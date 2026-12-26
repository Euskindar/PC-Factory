import { test, expect, vi } from "vitest";

/**
 * Regresiones de la capa debouncedStorage:
 * - Los listeners de unload (pagehide/visibilitychange) se registran una
 *   sola vez, pero tras un reset de módulos deben invocar el flush de la
 *   instancia vigente, no el de la primera copia.
 * - removeItem cancela la escritura pendiente de la misma clave.
 * - Un setItem que lanza (cuota agotada / storage deshabilitado) se
 *   descarta sin propagar el error ni desde el timer ni desde flush.
 */

test("pagehide tras resetModules vuelca la escritura pendiente de la instancia vigente", async () => {
  vi.useFakeTimers();
  try {
    localStorage.clear();
    vi.resetModules();
    // Primera copia: registra los listeners de unload (una sola vez).
    await import("../store/debouncedStorage");

    vi.resetModules();
    const addListenerSpy = vi.spyOn(document, "addEventListener");
    const current = await import("../store/debouncedStorage");
    // El guard en globalThis evita registrar listeners duplicados: el
    // documento sobrevive a vi.resetModules y el registro es único.
    expect(addListenerSpy).not.toHaveBeenCalled();
    addListenerSpy.mockRestore();
    current.debouncedStorage.setItem("pc-factory-test", "v1");

    // Sin esperar el timer: el listener registrado por la primera copia
    // debe resolver el flush vigente por la indirección global.
    document.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem("pc-factory-test")).toBe("v1");
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
  }
});

test("removeItem cancela la escritura pendiente de la misma clave", async () => {
  vi.useFakeTimers();
  try {
    localStorage.clear();
    vi.resetModules();
    const { debouncedStorage } = await import("../store/debouncedStorage");

    debouncedStorage.setItem("pc-factory-test", "pendiente");
    debouncedStorage.removeItem("pc-factory-test");

    vi.advanceTimersByTime(1000);
    expect(localStorage.getItem("pc-factory-test")).toBeNull();
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
  }
});

test("un setItem que lanza por cuota se descarta sin propagar en timer ni en flush", async () => {
  vi.useFakeTimers();
  const realLocalStorage = globalThis.localStorage;
  try {
    localStorage.clear();
    vi.resetModules();
    const { debouncedStorage, flush } = await import("../store/debouncedStorage");

    const setItemSpy = vi.fn(() => {
      throw new DOMException("cuota agotada", "QuotaExceededError");
    });
    Object.defineProperty(global, "localStorage", {
      value: { setItem: setItemSpy, getItem: () => null, removeItem: () => {} },
      writable: true,
      configurable: true,
    });

    debouncedStorage.setItem("pc-factory-build", "v1");
    expect(() => vi.advanceTimersByTime(300)).not.toThrow();
    debouncedStorage.setItem("pc-factory-build", "v2");
    expect(() => flush()).not.toThrow();
    expect(setItemSpy).toHaveBeenCalledTimes(2);
  } finally {
    Object.defineProperty(global, "localStorage", {
      value: realLocalStorage,
      writable: true,
      configurable: true,
    });
    vi.clearAllTimers();
    vi.useRealTimers();
  }
});
