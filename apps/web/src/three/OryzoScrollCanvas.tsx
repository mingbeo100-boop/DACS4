import React, { useEffect, useRef } from 'react';
import type { GraphicsMode } from '@pulsechat/shared';
import { useDocumentHidden, useReducedMotion } from '@/hooks/useDocumentHidden';
import { OryzoWebGL2Engine, type PeekTier } from './oryzo/OryzoEngine';

interface OryzoScrollCanvasProps {
  quality: Exclude<GraphicsMode, 'off'>;
  scrollTargetRef: React.MutableRefObject<number>;
  temperature: number;
  tier: PeekTier;
  flipped: boolean;
  onProgressFrame?: (smoothProgress: number, velocity: number) => void;
  onFallback: () => void;
}

const OryzoScrollCanvas: React.FC<OryzoScrollCanvasProps> = ({
  quality,
  scrollTargetRef,
  temperature,
  tier,
  flipped,
  onProgressFrame,
  onFallback,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<OryzoWebGL2Engine | null>(null);
  const onProgressFrameRef = useRef(onProgressFrame);
  const onFallbackRef = useRef(onFallback);

  const hidden = useDocumentHidden();
  const reduced = useReducedMotion();

  useEffect(() => {
    onProgressFrameRef.current = onProgressFrame;
  }, [onProgressFrame]);

  useEffect(() => {
    onFallbackRef.current = onFallback;
  }, [onFallback]);

  // Khoi tao Pure Vanilla WebGL2 Engine 1 lan duy nhat
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: OryzoWebGL2Engine;
    try {
      engine = new OryzoWebGL2Engine(canvas, quality, {
        onProgressFrame: (smoothP, vel) => {
          onProgressFrameRef.current?.(smoothP, vel);
        },
        onFallback: () => onFallbackRef.current(),
      });
    } catch {
      onFallbackRef.current();
      return;
    }

    engineRef.current = engine;

    // Dong bo target cuon lien tuc moi khung hinh
    let syncRaf = 0;
    const syncScrollTarget = () => {
      engine.setScrollTarget(scrollTargetRef.current);
      syncRaf = requestAnimationFrame(syncScrollTarget);
    };
    syncRaf = requestAnimationFrame(syncScrollTarget);

    let lastClientX = 0;
    let lastClientY = 0;
    let dragging = false;

    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const uvX = e.clientX / w;
      const uvY = 1 - e.clientY / h;
      const normX = uvX * 2 - 1;
      const normY = (e.clientY / h) * -2 + 1;
      engine.setPointer(normX, normY, uvX, uvY);

      if (dragging) {
        engine.setDragging(true, e.clientX - lastClientX, e.clientY - lastClientY);
        lastClientX = e.clientX;
        lastClientY = e.clientY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('button, input, a, label')) return;
      dragging = true;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      engine.setDragging(true, 0, 0);
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      engine.setDragging(false);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    return () => {
      cancelAnimationFrame(syncRaf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setQuality(quality);
  }, [quality]);

  useEffect(() => {
    engineRef.current?.setTemperature(temperature);
  }, [temperature]);

  useEffect(() => {
    engineRef.current?.setTier(tier);
  }, [tier]);

  useEffect(() => {
    engineRef.current?.setFlipped(flipped);
  }, [flipped]);

  useEffect(() => {
    engineRef.current?.setPaused(hidden || reduced);
  }, [hidden, reduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="block h-full w-full pointer-events-none"
    />
  );
};

export default OryzoScrollCanvas;
