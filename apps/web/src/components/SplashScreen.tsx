import React, { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';

export const SPLASH_SESSION_KEY = 'peek:splash-seen';

export interface SplashScreenProps {
  onComplete: () => void;
  onPhaseDissolve?: () => void;
  transparent?: boolean;
}

const LETTERS = ['P', 'E', 'E', 'K'] as const;

const PARTICLE_COLORS = [
  '#00F0FF', // Electric Cyan
  '#FFFFFF', // Crisp White
  '#A855F7', // Neon Violet
  '#FF2E93', // Hot Magenta
  '#3B82F6', // Royal Blue
];

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  driftX: number;
  driftY: number;
  radius: number;
  depth: number;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  color: string;
}

function quadBezierPoint(
  p0x: number,
  p0y: number,
  cx: number,
  cy: number,
  p1x: number,
  p1y: number,
  t: number,
): [number, number] {
  const inv = 1 - t;
  return [
    inv * inv * p0x + 2 * inv * t * cx + t * t * p1x,
    inv * inv * p0y + 2 * inv * t * cy + t * t * p1y,
  ];
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotationRad: number,
  alpha: number,
  color: string,
) {
  if (alpha <= 0.01 || outerR <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotationRad);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;

  // Anh sang loi tron nho tai tam sao
  const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, outerR * 0.55);
  coreGrad.addColorStop(0, '#FFFFFF');
  coreGrad.addColorStop(0.35, color);
  coreGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, outerR * 0.55, 0, Math.PI * 2);
  ctx.fill();

  // 4 canh sao nhon kieu anime lens glint
  ctx.beginPath();
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2;
    const nextAngle = angle + Math.PI / 4;
    const tipX = Math.cos(angle) * outerR;
    const tipY = Math.sin(angle) * outerR;
    const waistX = Math.cos(nextAngle) * innerR;
    const waistY = Math.sin(nextAngle) * innerR;
    if (i === 0) {
      ctx.moveTo(tipX, tipY);
    } else {
      ctx.lineTo(tipX, tipY);
    }
    ctx.quadraticCurveTo(0, 0, waistX, waistY);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.restore();
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  onPhaseDissolve,
  transparent = false,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageCurtainRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const blobCyanRef = useRef<HTMLDivElement>(null);
  const blobVioletRef = useRef<HTMLDivElement>(null);
  const blobMagentaRef = useRef<HTMLDivElement>(null);

  const titleGroupRef = useRef<HTMLDivElement>(null);
  const lettersWrapRef = useRef<HTMLDivElement>(null);
  const letterRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const sweepRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const dividerRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);

  const onCompleteRef = useRef(onComplete);
  const onDissolveRef = useRef(onPhaseDissolve);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const completedRef = useRef(false);
  const exitingRef = useRef(false);

  // Luu vi tri 4 canh chu P va K de Canvas ve lens glint chuan theo DOM
  const glintAnchorsRef = useRef<{
    pX: number;
    pY: number;
    kX: number;
    kY: number;
  }>({ pX: 0, pY: 0, kX: 0, kY: 0 });
  const pointerOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  onCompleteRef.current = onComplete;
  onDissolveRef.current = onPhaseDissolve;

  const finishSplash = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Bo qua neu trinh duyet chan sessionStorage
    }
    onCompleteRef.current();
  }, []);

  const applyCurtainMask = useCallback((splitPercent: number) => {
    const el = stageCurtainRef.current;
    if (!el) return;
    if (splitPercent <= 0.01) {
      el.style.maskImage = 'none';
      el.style.webkitMaskImage = 'none';
      return;
    }
    const topEdge = Math.max(0, 50 - splitPercent);
    const botEdge = Math.min(100, 50 + splitPercent);
    const gradient = `linear-gradient(to bottom, #000 0%, #000 ${topEdge.toFixed(2)}%, transparent ${topEdge.toFixed(2)}%, transparent ${botEdge.toFixed(2)}%, #000 ${botEdge.toFixed(2)}%, #000 100%)`;
    el.style.maskImage = gradient;
    el.style.webkitMaskImage = gradient;
  }, []);

  const triggerFastExit = useCallback(() => {
    if (exitingRef.current || completedRef.current) return;
    exitingRef.current = true;

    timelineRef.current?.kill();
    onDissolveRef.current?.();

    const maskProxy = { split: 0 };
    const exitTl = gsap.timeline({
      onComplete: finishSplash,
    });

    if (titleGroupRef.current) {
      exitTl.to(
        titleGroupRef.current,
        {
          scale: 1.15,
          opacity: 0,
          filter: 'blur(10px)',
          duration: 0.36,
          ease: 'power4.inOut',
        },
        0,
      );
    }

    if (transparent) {
      if (canvasRef.current) {
        exitTl.to(
          canvasRef.current,
          {
            opacity: 0,
            duration: 0.34,
            ease: 'power2.inOut',
          },
          0,
        );
      }
      // Gui tin hieu splash-complete som ~200ms trong luc fade-out de noi lien nhip mo mainWindow
      exitTl.call(finishSplash, undefined, 0.14);
      timelineRef.current = exitTl;
      return;
    }

    exitTl.to(
      maskProxy,
      {
        split: 52,
        duration: 0.44,
        ease: 'power4.inOut',
        onUpdate: () => applyCurtainMask(maskProxy.split),
      },
      0.04,
    );

    timelineRef.current = exitTl;
  }, [applyCurtainMask, finishSplash, transparent]);

  // Theo doi chuot nhe de hat bokeh co chieu sau parallax
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      pointerOffsetRef.current.x = nx * 28;
      pointerOffsetRef.current.y = ny * 20;
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, []);

  // An phim Space hoac click de bo qua nhanh (khong hien chu huong dan)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        triggerFastExit();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [triggerFastExit]);

  // Loop HTML5 Canvas 2D 60fps: 2 vet sang uon cong hoi tu -> no shockwave -> hat bokeh -> sao 4 canh
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    // Khoi tao truoc hat bokeh & sparkle co chieu sau parallax
    const speedFactor = transparent ? 0.56 : 1;
    const particles: SparkParticle[] = Array.from({ length: 56 }, (_, idx) => {
      const angle = (idx / 56) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = (180 + Math.random() * 520) * speedFactor;
      const depth = 0.35 + Math.random() * 0.95;
      return {
        x: width * 0.5,
        y: height * 0.5,
        vx: Math.cos(angle) * speed * depth,
        vy: Math.sin(angle) * speed * depth * 0.72,
        driftX: (Math.random() - 0.5) * 20 * depth,
        driftY: (-8 - Math.random() * 18) * depth,
        radius: depth > 0.95 ? 1.4 + Math.random() * 1.9 : 2.4 + Math.random() * 4.2,
        depth,
        alpha: 0.4 + Math.random() * 0.6,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 2.2 + Math.random() * 3.8,
        color: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
      };
    });

    let burstTriggered = false;
    let lastTime = performance.now();
    const startTime = lastTime;
    let rafId = 0;

    const updateGlintAnchors = () => {
      const pEl = letterRefs.current[0];
      const kEl = letterRefs.current[3];
      if (pEl) {
        const r = pEl.getBoundingClientRect();
        glintAnchorsRef.current.pX = r.left + r.width * 0.16;
        glintAnchorsRef.current.pY = r.top + r.height * 0.16;
      } else {
        glintAnchorsRef.current.pX = width * 0.36;
        glintAnchorsRef.current.pY = height * 0.42;
      }
      if (kEl) {
        const r = kEl.getBoundingClientRect();
        glintAnchorsRef.current.kX = r.right - r.width * 0.06;
        glintAnchorsRef.current.kY = r.top + r.height * 0.14;
      } else {
        glintAnchorsRef.current.kX = width * 0.64;
        glintAnchorsRef.current.kY = height * 0.42;
      }
    };

    const drawCurvedStreak = (
      progress: number,
      fromLeft: boolean,
      color: string,
    ) => {
      const cx = width * 0.5;
      const cy = height * 0.5;
      const insetX = transparent ? 56 : 0;
      const startX = fromLeft ? insetX : width - insetX;
      const startY = fromLeft ? height * 0.72 : height * 0.28;
      const ctrlX = fromLeft ? width * 0.26 : width * 0.74;
      const ctrlY = fromLeft ? height * (transparent ? 0.22 : 0.14) : height * (transparent ? 0.78 : 0.86);

      // Duoi chay tu headT - 0.38 -> headT de tao cam giac tia sang lao toc do cao
      const headT = Math.min(1, progress);
      const tailT = Math.max(0, headT - 0.36);
      const steps = 18;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      for (let i = 0; i < steps; i += 1) {
        const seg0 = tailT + ((headT - tailT) * i) / steps;
        const seg1 = tailT + ((headT - tailT) * (i + 1)) / steps;
        const [x0, y0] = quadBezierPoint(startX, startY, ctrlX, ctrlY, cx, cy, seg0);
        const [x1, y1] = quadBezierPoint(startX, startY, ctrlX, ctrlY, cx, cy, seg1);
        const frac = (i + 1) / steps;

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = frac > 0.82 ? '#FFFFFF' : color;
        ctx.lineWidth = 1.2 + frac * 4.5;
        ctx.globalAlpha = frac * 0.92;
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;

      // 1. Tia sang hoi tu cham rai, mem muot tu frame dau tien (0.00s - 1.10s)
      if (elapsed < 1.15) {
        const moveP = Math.min(1, 0.05 + elapsed / 0.92);
        const eased = 1 - Math.pow(1 - moveP, 2.5);
        const streakFade = elapsed > 0.92 ? Math.max(0, 1 - (elapsed - 0.92) / 0.23) : 1;
        if (streakFade > 0.01) {
          ctx.save();
          ctx.globalAlpha = streakFade;
          drawCurvedStreak(eased, true, '#00F0FF');
          drawCurvedStreak(eased, false, '#FF2E93');
          ctx.restore();
        }
      }

      // 2. Cu loe va cham + vong song xung kich lan toa em (0.90s - 2.10s)
      if (elapsed >= 0.90) {
        if (!burstTriggered) {
          burstTriggered = true;
          particles.forEach((p) => {
            p.x = cx + (Math.random() - 0.5) * 18;
            p.y = cy + (Math.random() - 0.5) * 18;
          });
        }

        const impactAge = elapsed - 0.90;
        if (impactAge < 1.15) {
          const ringP = Math.min(1, impactAge / 1.15);
          const ringEase = 1 - Math.pow(1 - ringP, 3.4);
          const maxR = Math.min(width, height) * (transparent ? 0.4 : 0.68);

          // Loe sang trung tam
          const flashAlpha = Math.max(0, 1 - impactAge / 0.72);
          if (flashAlpha > 0.01) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const flashR = transparent
              ? 48 + ringEase * 125
              : 60 + ringEase * 210;
            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
            grad.addColorStop(0, `rgba(255, 255, 255, ${(flashAlpha * 0.92).toFixed(3)})`);
            grad.addColorStop(0.28, `rgba(0, 240, 255, ${(flashAlpha * 0.58).toFixed(3)})`);
            grad.addColorStop(0.62, `rgba(168, 85, 247, ${(flashAlpha * 0.34).toFixed(3)})`);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Vong song xung kich chinh (Cyan) & vong phu (Magenta)
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.beginPath();
          ctx.arc(cx, cy, 10 + ringEase * maxR, 0, Math.PI * 2);
          ctx.strokeStyle = '#00F0FF';
          ctx.lineWidth = Math.max(0.6, 2.4 * (1 - ringP));
          ctx.globalAlpha = (1 - ringP) * 0.78;
          ctx.shadowColor = '#00F0FF';
          ctx.shadowBlur = 14;
          ctx.stroke();

          if (ringP > 0.08) {
            const subP = Math.min(1, (ringP - 0.08) / 0.92);
            const subEase = 1 - Math.pow(1 - subP, 3);
            ctx.beginPath();
            ctx.arc(cx, cy, 8 + subEase * maxR * 0.82, 0, Math.PI * 2);
            ctx.strokeStyle = '#FF2E93';
            ctx.lineWidth = Math.max(0.5, 1.6 * (1 - subP));
            ctx.globalAlpha = (1 - subP) * 0.6;
            ctx.shadowColor = '#FF2E93';
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3. Hat anh sang Bokeh & Sparkle particles bung toa va bay lo lung parallax
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const pxShift = pointerOffsetRef.current.x;
        const pyShift = pointerOffsetRef.current.y;

        particles.forEach((p) => {
          // Giam toc cham mem thanh dong hat bay lo lung em ai
          const damping = Math.exp(-2.3 * dt);
          p.vx *= damping;
          p.vy *= damping;
          p.x += (p.vx + p.driftX) * dt;
          p.y += (p.vy + p.driftY) * dt;

          // Bao boc lai trong man hinh neu hat troi ra ngoai mep
          if (p.x < -30) p.x = width + 25;
          if (p.x > width + 30) p.x = -25;
          if (p.y < -30) p.y = height + 25;

          const drawX = p.x + pxShift * p.depth;
          const drawY = p.y + pyShift * p.depth;
          const twinkle =
            0.55 + 0.45 * Math.sin(elapsed * p.twinkleSpeed + p.twinklePhase);
          const fadeIn = Math.min(1, impactAge / 0.25);

          // Mo mem o ria cua so trong suot de khong bi cat cut hat khi ra mep 900x500
          const edgeDist = transparent
            ? Math.min(drawX, width - drawX, drawY, height - drawY)
            : 999;
          const edgeFade = transparent ? Math.max(0, Math.min(1, edgeDist / 48)) : 1;

          ctx.globalAlpha = p.alpha * twinkle * fadeIn * edgeFade * 0.82;
          if (p.radius > 3.2) {
            const bGrad = ctx.createRadialGradient(
              drawX,
              drawY,
              0,
              drawX,
              drawY,
              p.radius * 2.2,
            );
            bGrad.addColorStop(0, p.color);
            bGrad.addColorStop(1, 'transparent');
            ctx.fillStyle = bGrad;
            ctx.beginPath();
            ctx.arc(drawX, drawY, p.radius * 2.2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.arc(drawX, drawY, p.radius, 0, Math.PI * 2);
            ctx.fill();
          }
        });
        ctx.restore();
      }

      // 4. Ngoi sao 4 canh (Anime Lens Glint) bam theo vi tri chu P va K
      updateGlintAnchors();

      // Glint nhe o goc chu P ngay nhip dap chu (~1.25s - 2.25s)
      if (elapsed >= 1.25 && elapsed <= 2.25) {
        const gP = (elapsed - 1.25) / 1.0;
        const bell = Math.sin(gP * Math.PI);
        drawFourPointStar(
          ctx,
          glintAnchorsRef.current.pX,
          glintAnchorsRef.current.pY,
          24 * bell,
          3.2 * bell,
          0.18 + gP * 0.32,
          bell * 0.92,
          '#00F0FF',
        );
      }

      // Glint cao trao sac net o goc tren ben phai chu K tai moc 3.55s - 4.95s
      if (elapsed >= 3.55 && elapsed <= 4.95) {
        const gK = (elapsed - 3.55) / 1.4;
        const bell = Math.sin(gK * Math.PI);
        drawFourPointStar(
          ctx,
          glintAnchorsRef.current.kX,
          glintAnchorsRef.current.kY,
          38 * bell,
          4.4 * bell,
          -0.12 + gK * 0.45,
          bell,
          '#FF2E93',
        );
      }
    };

    const loop = (now: number) => {
      drawFrame(now);
      rafId = window.requestAnimationFrame(loop);
    };

    drawFrame(performance.now());
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [transparent]);

  // Kich ban GSAP Timeline chinh (~4.55s) voi cleanup gsap.context + tl.kill()
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      onDissolveRef.current?.();
      const timer = window.setTimeout(finishSplash, 380);
      return () => window.clearTimeout(timer);
    }

    const ctx = gsap.context(() => {
      const letters = letterRefs.current.filter(Boolean) as HTMLSpanElement[];
      const sweeps = sweepRefs.current.filter(Boolean) as HTMLSpanElement[];
      const blobs = [
        blobCyanRef.current,
        blobVioletRef.current,
        blobMagentaRef.current,
      ].filter(Boolean) as HTMLDivElement[];

      // Trang thai khoi tao ngay frame dau tien
      gsap.set(blobs, { scale: 0.25, opacity: 0.14 });
      gsap.set(letters, {
        y: 60,
        scale: 0.4,
        rotateX: -65,
        opacity: 0,
        filter: 'blur(18px)',
        transformOrigin: '50% 60%',
      });
      gsap.set(sweeps, {
        backgroundPosition: '100% 0%',
        opacity: 0,
      });
      if (lettersWrapRef.current) {
        gsap.set(lettersWrapRef.current, { gap: '0.12em' });
      }
      if (dividerRef.current) {
        gsap.set(dividerRef.current, { scaleX: 0, opacity: 0 });
      }
      if (subtitleRef.current) {
        gsap.set(subtitleRef.current, { y: 12, opacity: 0 });
      }

      // Chuyen dong troi mem mai lien tuc cho cac khoi Aurora
      if (blobCyanRef.current) {
        gsap.to(blobCyanRef.current, {
          x: 46,
          y: -34,
          duration: 3.4,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }
      if (blobVioletRef.current) {
        gsap.to(blobVioletRef.current, {
          x: -42,
          y: 28,
          duration: 3.9,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }
      if (blobMagentaRef.current) {
        gsap.to(blobMagentaRef.current, {
          x: 32,
          y: 38,
          duration: 3.1,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }

      const maskProxy = { split: 0 };
      const tl = gsap.timeline();
      timelineRef.current = tl;

      // 1. 0.00s - 1.10s: Quang sang Aurora no bung mem mai
      tl.to(
        blobs,
        {
          scale: 1,
          opacity: 0.92,
          duration: 1.25,
          stagger: 0.1,
          ease: 'expo.out',
        },
        0.78,
      );

      const settledShadow = transparent
        ? '0 2px 8px rgba(4,6,15,0.24), 0 0 18px rgba(103,232,249,0.26), 0 0 30px rgba(244,114,182,0.16)'
        : '0 0 26px rgba(255,255,255,0.24)';

      // 2. 0.85s - 2.35s: Chu P - E - E - K troi len cham rai va mem muot
      letters.forEach((letterEl, i) => {
        const startAt = 0.85 + i * 0.14;
        tl.to(
          letterEl,
          {
            y: 0,
            scale: 1,
            rotateX: 0,
            opacity: 1,
            filter: 'blur(0px)',
            duration: 0.92,
            ease: 'power3.out',
          },
          startAt,
        );

        // Chromatic Aberration mem trong 240ms roi khoa sac ve trang tinh
        tl.to(
          letterEl,
          {
            textShadow:
              '-6px 0 0 rgba(0,240,255,0.88), 6px 0 0 rgba(255,46,147,0.88)',
            duration: 0.09,
            ease: 'power2.out',
          },
          startAt + 0.48,
        ).to(
          letterEl,
          {
            textShadow: settledShadow,
            duration: 0.16,
            ease: 'power2.inOut',
          },
          startAt + 0.57,
        );
      });

      // Vet sang cheo Specular Sweep lan 1: nen trang sang #FFFFFF + tia Cyan/Pink khong bao gio toi
      tl.to(
        sweeps,
        {
          opacity: 1,
          duration: 0.12,
          stagger: 0.08,
        },
        1.55,
      )
        .to(
          sweeps,
          {
            backgroundPosition: '0% 0%',
            duration: 1.05,
            stagger: 0.08,
            ease: 'power2.inOut',
          },
          1.55,
        )
        .to(
          sweeps,
          {
            opacity: 0,
            duration: 0.24,
          },
          2.45,
        );

      // 3. 2.25s - 5.45s: Giu chu PEEK lau & tho khoang cach chu muot 0.12em -> 0.28em trong 3.0s
      if (lettersWrapRef.current) {
        tl.to(
          lettersWrapRef.current,
          {
            gap: '0.28em',
            duration: 3.0,
            ease: 'sine.inOut',
          },
          2.25,
        );
      }

      // Moc 2.35s: Duong line gradient Cyan -> Magenta mo tu giua & phu de manh
      if (dividerRef.current) {
        tl.to(
          dividerRef.current,
          {
            scaleX: 1,
            opacity: 1,
            duration: 0.95,
            ease: 'expo.out',
          },
          2.35,
        );
      }
      if (subtitleRef.current) {
        tl.to(
          subtitleRef.current,
          {
            y: 0,
            opacity: 1,
            duration: 0.9,
            ease: 'power3.out',
          },
          2.48,
        );
      }

      // Moc 3.55s: Specular Light Sweep lan 2 cham muot dong bo sao 4 canh chu K
      tl.set(sweeps, { backgroundPosition: '100% 0%' }, 3.5)
        .to(
          sweeps,
          {
            opacity: 1,
            duration: 0.12,
            stagger: 0.08,
          },
          3.55,
        )
        .to(
          sweeps,
          {
            backgroundPosition: '0% 0%',
            duration: 1.15,
            stagger: 0.08,
            ease: 'power2.inOut',
          },
          3.55,
        )
        .to(
          sweeps,
          {
            opacity: 0,
            duration: 0.24,
          },
          4.5,
        );

      // Mount san IntroShowcase/App phia duoi
      tl.call(() => {
        onDissolveRef.current?.();
      }, undefined, 5.35);

      // 4. 5.45s - 6.40s: Chuyen canh tan mem muot
      if (titleGroupRef.current) {
        tl.to(
          titleGroupRef.current,
          {
            scale: 1.09,
            opacity: 0,
            filter: 'blur(10px)',
            duration: transparent ? 0.88 : 0.85,
            ease: 'power2.inOut',
          },
          5.45,
        );
      }

      if (transparent) {
        if (canvasRef.current) {
          tl.to(
            canvasRef.current,
            {
              opacity: 0,
              duration: 0.78,
              ease: 'power2.inOut',
            },
            5.5,
          );
        }
        // Phat tin hieu splash-complete som ~250ms khi chu PEEK dang fade-out de noi lien nhip mo App
        tl.call(() => {
          finishSplash();
        }, undefined, 5.88);
      } else {
        tl.to(
          maskProxy,
          {
            split: 52,
            duration: 0.92,
            ease: 'power3.inOut',
            onUpdate: () => applyCurtainMask(maskProxy.split),
          },
          5.48,
        );

        tl.call(() => {
          finishSplash();
        }, undefined, 6.42);
      }
    }, rootRef);

    return () => {
      timelineRef.current?.kill();
      timelineRef.current = null;
      ctx.revert();
    };
  }, [applyCurtainMask, finishSplash, transparent]);

  return (
    <div
      ref={rootRef}
      role="presentation"
      aria-label="Màn hình khởi động Peek"
      onClick={triggerFastExit}
      className="fixed inset-0 z-50 cursor-pointer overflow-hidden select-none"
    >
      {/* Mode trong suot Desktop khong ve nen toi che Desktop; mode Web giu nen #04060F */}
      <div
        ref={stageCurtainRef}
        className={`relative flex h-full w-full items-center justify-center overflow-hidden ${
          transparent ? 'bg-transparent' : 'bg-[#04060F]'
        }`}
      >
        {/* Cac khoi cau sang Aurora chi dung o che do Web nen dac */}
        {!transparent ? (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              ref={blobCyanRef}
              className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-[72%] -translate-y-[58%] rounded-full blur-[110px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(0,240,255,0.42) 0%, rgba(59,130,246,0.28) 52%, transparent 76%)',
              }}
            />
            <div
              ref={blobVioletRef}
              className="absolute left-1/2 top-1/2 h-[460px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[125px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(168,85,247,0.38) 0%, rgba(59,130,246,0.24) 55%, transparent 78%)',
              }}
            />
            <div
              ref={blobMagentaRef}
              className="absolute left-1/2 top-1/2 h-[400px] w-[400px] -translate-x-[22%] -translate-y-[38%] rounded-full blur-[110px]"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,46,147,0.38) 0%, rgba(168,85,247,0.22) 55%, transparent 76%)',
              }}
            />
          </div>
        ) : null}

        {/* Canvas 2D 60fps: Tia sang uon cong + Shockwave + Bokeh + Lens Glint */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Khoi chu trung tam P - E - E - K + Line + Phu de manh (mac dinh opacity-0 tranh FOUC) */}
        <div
          ref={titleGroupRef}
          className="relative z-10 flex flex-col items-center px-6"
          style={{
            perspective: '900px',
          }}
        >
          <div
            ref={lettersWrapRef}
            className="flex items-center justify-center"
            style={{
              fontSize: transparent
                ? 'clamp(4.2rem, 11vw, 7.6rem)'
                : 'clamp(4.5rem, 11vw, 9rem)',
              gap: '0.12em',
              transformStyle: 'preserve-3d',
            }}
          >
            {LETTERS.map((char, idx) => (
              <span
                key={`${char}-${idx}`}
                ref={(el) => {
                  letterRefs.current[idx] = el;
                }}
                style={{ opacity: 0, willChange: 'transform, opacity, filter' }}
                className="relative inline-block font-syne font-extrabold uppercase leading-none text-[#FFFFFF] opacity-0"
              >
                {char}
                <span
                  aria-hidden="true"
                  ref={(el) => {
                    sweepRefs.current[idx] = el;
                  }}
                  className="pointer-events-none absolute inset-0 select-none bg-clip-text text-transparent opacity-0"
                  style={{
                    opacity: 0,
                    textShadow: 'none',
                    backgroundImage:
                      'linear-gradient(110deg, #FFFFFF 0%, #FFFFFF 38%, #67E8F9 48%, #FFFFFF 52%, #F472B6 58%, #FFFFFF 68%, #FFFFFF 100%)',
                    backgroundSize: '250% 100%',
                    backgroundPosition: '100% 0%',
                    WebkitBackgroundClip: 'text',
                  }}
                >
                  {char}
                </span>
              </span>
            ))}
          </div>

          <div
            ref={dividerRef}
            className="mt-5 h-[1px] w-[min(340px,72vw)] origin-center opacity-0"
            style={{
              opacity: 0,
              background:
                'linear-gradient(90deg, transparent 0%, #00F0FF 28%, #A855F7 52%, #FF2E93 76%, transparent 100%)',
              boxShadow: '0 0 12px rgba(0, 240, 255, 0.45)',
            }}
          />

          <p
            ref={subtitleRef}
            className="mt-3.5 font-sans text-[10px] sm:text-xs font-semibold uppercase tracking-[0.35em] pl-[0.35em] text-center text-[#FFFFFF] opacity-0"
            style={{
              opacity: 0,
              textShadow: '0 2px 12px rgba(0, 0, 0, 0.85)',
            }}
          >
            REALTIME WEBGL EXPERIENCE
          </p>
        </div>
      </div>
    </div>
  );
};

export default SplashScreen;
