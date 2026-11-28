'use client';
import { useEffect, useRef } from 'react';

export default function Snow() {
  const ref = useRef(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = ref.current; const ctx = c.getContext('2d'); let raf; let flakes = [];
    const resize = () => {
      c.width = window.innerWidth; c.height = window.innerHeight;
      flakes = Array.from({ length: Math.min(130, Math.floor(c.width / 9)) }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 3, s: 0.4 + Math.random() * 1.1, d: Math.random() * Math.PI * 2 }));
    };
    const tick = () => {
      ctx.clearRect(0, 0, c.width, c.height); ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        f.d += 0.01; f.y += f.s; f.x += Math.sin(f.d) * 0.6;
        if (f.y > c.height) { f.y = -5; f.x = Math.random() * c.width; }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    resize(); tick(); window.addEventListener('resize', resize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="snow-canvas" aria-hidden="true" />;
}
