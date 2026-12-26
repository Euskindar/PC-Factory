import { useEffect, useRef } from "react";

// Tope del bucle de fondo (~30 fps): las colinas derivan despacio, así que
// 30 dibujados por segundo son indistinguibles de 60 y reducen a la mitad
// el trabajo de canvas en pantallas de alta tasa. El margen de 2 ms evita
// que una pantalla de 30 Hz (frames a ~33,3 ms) salte uno sí o sí.
const MIN_FRAME_MS = 1000 / 30 - 2;

export function AnimatedHills() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reducedQuery.matches;
    const layers = [
      { amp: 0.09, freq: 2.0, speed: 0.6, base: 0.8, color: "16,19,24", alpha: 0.55 },
      { amp: 0.07, freq: 3.2, speed: 1.0, base: 0.84, color: "34,38,45", alpha: 0.32 },
      { amp: 0.05, freq: 5.0, speed: 1.6, base: 0.88, color: "242,163,60", alpha: 0.035 },
      { amp: 0.04, freq: 8.0, speed: 2.4, base: 0.92, color: "233,230,225", alpha: 0.02 },
    ];

    // Tope de píxeles totales del backing store: 2,5 MP (≈10 MB a 4 bytes/píxel).
    // Si w*h*dpr² lo supera, se reduce el dpr efectivo proporcionalmente.
    const MAX_BACKING_PIXELS = 2_500_000;

    let width = 0;
    let height = 0;
    let lastDpr = 0;
    let rafId = 0;
    let resizeRafId = 0;
    let t = 0;
    let lastTime = 0;
    let lastDraw = 0;
    // Sin rAF programado todavía: `start()` lo pone a true al arrancar,
    // así el flag refleja siempre si hay un bucle activo.
    let running = false;
    // Flag del rAF de resize pendiente: agrupa ráfagas de eventos (p. ej. al
    // arrastrar el borde o al mostrarse/ocultarse la barra en móvil) en un
    // solo redimensionado+repintado por frame.
    let resizePending = false;

    const draw = () => {
      if (width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);
      for (const L of layers) {
        ctx.beginPath();
        const step = Math.max(4, Math.round(width / 200));
        for (let x = 0; x <= width; x += step) {
          const phase = (x / width) * L.freq + t * L.speed;
          const y = height * (L.base - Math.sin(phase) * L.amp);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        ctx.fillStyle = "rgba(" + L.color + "," + L.alpha + ")";
        ctx.fill();
      }
    };

    const loop = (now: number) => {
      if (!running) return;
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      t += dt * 0.48;
      // La fase avanza en cada frame (la velocidad de la animación no
      // depende de la tasa de refresco); el dibujado solo ocurre cuando
      // han pasado MIN_FRAME_MS desde el último.
      if (now - lastDraw >= MIN_FRAME_MS) {
        lastDraw = now;
        draw();
      }
      rafId = requestAnimationFrame(loop);
    };

    // Única pareja de arranque/parada: garantiza como mucho un rAF activo y
    // una reanudación simétrica. lastTime a 0 evita saltar frames al volver.
    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
    };

    const start = () => {
      if (rafId || reduced || document.hidden) return;
      running = true;
      lastTime = 0;
      rafId = requestAnimationFrame(loop);
    };

    const resize = () => {
      // Sin cambio de dimensiones ni de dpr (p. ej. al mover la ventana a
      // otro monitor) no hay nada que redimensionar.
      const dprActual = window.devicePixelRatio || 1;
      if (width === window.innerWidth && height === window.innerHeight && lastDpr === dprActual) {
        return;
      }
      width = window.innerWidth;
      height = window.innerHeight;
      lastDpr = dprActual;
      let dpr = Math.min(dprActual, 1.5);
      const totalPixels = width * height * dpr * dpr;
      if (totalPixels > MAX_BACKING_PIXELS) {
        dpr = Math.sqrt(MAX_BACKING_PIXELS / (width * height));
      }
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const onReducedChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        stop();
        draw();
      } else {
        start();
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    // Agrupa ráfagas de resize en un único rAF con las dimensiones actuales.
    const onResize = () => {
      if (resizePending) return;
      resizePending = true;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        resizePending = false;
        resize();
      });
    };

    resize();
    start();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      stop();
      cancelAnimationFrame(resizeRafId);
      resizePending = false;
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="pf-hills" aria-hidden="true" />;
}
