import { useEffect, useState } from 'react';

export function useFpsMonitor(enabled: boolean): number {
  const [fps, setFps] = useState(60);

  useEffect(() => {
    if (!enabled) return;

    let rafId = 0;
    let frames = 0;
    let lastSample = performance.now();

    const loop = (now: number) => {
      frames += 1;
      const elapsed = now - lastSample;
      if (elapsed >= 500) {
        setFps(Math.round((frames * 1000) / elapsed));
        frames = 0;
        lastSample = now;
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [enabled]);

  return fps;
}
