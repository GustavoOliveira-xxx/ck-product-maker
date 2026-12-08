import { useEffect, useRef } from "react";
import type { UiSettings } from "../../lib/types";

interface Blob {
  x: number;
  y: number;
  r: number;
  dx: number;
  dy: number;
  color: [number, number, number];
  a: number;
}

interface Dot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  gold: boolean;
}

export function Background({ mode, reduced }: { mode: UiSettings["background"]; reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || mode === "minimal" || mode === "grid") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = 0;
    let h = 0;
    const scale = mode === "aurora" ? 0.35 : Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const blobs: Blob[] = [
      { x: 0.78, y: 0.3, r: 0.55, dx: 0.00011, dy: 0.00007, color: [163, 8, 200], a: 0.42 },
      { x: 0.12, y: 0.95, r: 0.6, dx: -0.00008, dy: -0.00005, color: [100, 1, 135], a: 0.45 },
      { x: 0.82, y: 0.42, r: 0.28, dx: -0.00012, dy: 0.0001, color: [252, 207, 2], a: 0.12 },
      { x: 0.35, y: 0.1, r: 0.4, dx: 0.00009, dy: 0.00012, color: [178, 16, 214], a: 0.22 },
    ];
    const dots: Dot[] = Array.from({ length: Math.min(90, Math.round((w * h) / 16000)) }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.18, vy: (Math.random() - 0.5) * 0.18, r: Math.random() * 1.6 + 0.4, gold: Math.random() < 0.18 }));
    const pointer = { x: -9999, y: -9999 };
    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    window.addEventListener("pointermove", onMove);

    let raf = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      ctx.clearRect(0, 0, w, h);
      if (mode === "aurora") {
        for (const b of blobs) {
          if (!reduced) {
            b.x += b.dx * dt;
            b.y += b.dy * dt;
            if (b.x < -0.1 || b.x > 1.1) b.dx *= -1;
            if (b.y < -0.1 || b.y > 1.1) b.dy *= -1;
          }
          const g = ctx.createRadialGradient(b.x * w, b.y * h, 0, b.x * w, b.y * h, b.r * Math.max(w, h));
          g.addColorStop(0, `rgba(${b.color.join(",")},${b.a})`);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        for (const d of dots) {
          if (!reduced) {
            d.x += d.vx * dt * 0.06;
            d.y += d.vy * dt * 0.06;
            if (d.x < 0 || d.x > w) d.vx *= -1;
            if (d.y < 0 || d.y > h) d.vy *= -1;
          }
        }
        for (let i = 0; i < dots.length; i++) {
          const a = dots[i];
          for (let j = i + 1; j < dots.length; j++) {
            const b = dots[j];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (dist < 120) {
              ctx.strokeStyle = `rgba(190,70,230,${(1 - dist / 120) * 0.22})`;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
          const pd = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (pd < 160) {
            ctx.strokeStyle = `rgba(252,207,2,${(1 - pd / 160) * 0.35})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
          ctx.fillStyle = a.gold ? "rgba(252,207,2,0.85)" : "rgba(220,157,244,0.7)";
          ctx.beginPath();
          ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (!reduced && !document.hidden) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const onVis = () => {
      if (!document.hidden && !reduced) {
        cancelAnimationFrame(raf);
        last = performance.now();
        raf = requestAnimationFrame(draw);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [mode, reduced]);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0" style={{ background: "radial-gradient(46% 52% at 76% 22%, rgba(163,8,200,0.22), transparent 70%), radial-gradient(60% 50% at 0% 100%, rgba(100,1,135,0.28), transparent 70%), #050407" }} />
      {(mode === "aurora" || mode === "particles") && <canvas ref={ref} className="absolute inset-0 h-full w-full" />}
      {mode === "grid" && (
        <div className="floor">
          <i />
        </div>
      )}
      <div className="absolute inset-0 opacity-[0.035]" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")" }} />
    </div>
  );
}
