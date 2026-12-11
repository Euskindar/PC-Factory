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
      { amp: 0.09, freq: 2.0, speed: 0.6, base: 0.8, color: "20,16,42", alpha: 0.6 },
      { amp: 0.07, freq: 3.2, speed: 1.0, base: 0.84, color: "76,48,155", alpha: 0.3 },
      { amp: 0.05, freq: 5.0, speed: 1.6, base: 0.88, color: "139,92,246", alpha: 0.2 },
      { amp: 0.04, freq: 8.0, speed: 2.4, base: 0.92, color: "167,139,250", alpha: 0.12 },
    ];

    let width = 0;
    let height = 0;
    let rafId = 0;
    let t = 0;
    let lastTime = 0;
    let running = true;
    let visible = true;

    const onReducedChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      running = !reduced;
      cancelAnimationFrame(rafId);
      if (reduced) draw();
      else rafId = requestAnimationFrame(loop);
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
      if (!running || !visible) {
        rafId = 0;
        return;
      }
      if (!lastTime) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      t += dt * 0.48;
      draw();
      rafId = requestAnimationFrame(loop);
    };

    // Pausa el rAF cuando el canvas sale de la vista: no se gasta CPU
    // dibujando lo que nadie ve. Se reanuda con lastTime a cero para que el
    // primer frame no salte una montaña entera.
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      visible = entry.isIntersecting;
      if (visible) {
        if (running && !reduced) {
          lastTime = 0;
          if (!rafId) rafId = requestAnimationFrame(loop);
        }
      } else {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });
    observer.observe(canvas);

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(rafId);
      } else {
        running = true;
        rafId = requestAnimationFrame(loop);
      }
    };

    resize();
    if (reduced) {
      draw();
    } else {
      rafId = requestAnimationFrame(loop);
    }
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="pf-hills" aria-hidden="true" />;
}
