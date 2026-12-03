import React, { useEffect, useRef } from 'react';
import { useFunStore } from '@/stores/useFunStore';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  alpha: number;
  color: string;
  emoji?: string;
}

const CONFETTI_COLORS = [
  '#6366F1',
  '#10B981',
  '#F97316',
  '#06B6D4',
  '#EC4899',
  '#FACC15',
];

export const FunOverlayCanvas: React.FC = () => {
  const latestBurst = useFunStore((s) => s.latestBurst);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!latestBurst) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);

    const count = latestBurst.kind === 'confetti' ? 68 : 28;
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        x: w * (0.15 + Math.random() * 0.7),
        y: latestBurst.kind === 'confetti' ? -20 - Math.random() * 60 : h * 0.85,
        vx: (Math.random() - 0.5) * 6,
        vy:
          latestBurst.kind === 'confetti'
            ? 2.2 + Math.random() * 4.5
            : -(4 + Math.random() * 6),
        size: latestBurst.kind === 'confetti' ? 7 + Math.random() * 6 : 24 + Math.random() * 14,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.16,
        alpha: 1,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        emoji: latestBurst.emoji,
      });
    }

    if (rafRef.current) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tick = () => {
      const list = particlesRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.emoji ? 0.08 : 0.11;
        p.rotation += p.vr;
        p.alpha -= 0.008;

        if (p.alpha <= 0 || p.y > canvas.height + 60) {
          list.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.emoji) {
          ctx.font = `${p.size}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.emoji, 0, 0);
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        }
        ctx.restore();
      }

      if (list.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [latestBurst]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="fixed inset-0 z-50 pointer-events-none"
    />
  );
};
