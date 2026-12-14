import { useEffect, useRef } from "react";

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

    let width = 0;
    let height = 0;
    let rafId = 0;
    let t = 0;
    let lastTime = 0;
    // Sin rAF programado todavía: `start()` lo pone a true al arrancar,
    // así el flag refleja siempre si hay un bucle activo.
    let running = false;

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
      draw();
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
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

    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      stop();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="pf-hills" aria-hidden="true" />;
}
