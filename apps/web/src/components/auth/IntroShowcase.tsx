import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import Lenis from 'lenis';
import {
  ArrowDown,
  ArrowRight,
  Compass,
  Layers,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { THEME_OPTIONS } from '@/config/themes';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { OryzoScrollStage } from '@/three/SceneStages';
import {
  INTRO_CHAPTERS,
  runBarbaStyleTransition,
} from './IntroTransitionPresets';
import { IntroVisualStage, MagneticButton } from './IntroVisualStage';

const AUTO_TOUR_DURATION_MS = 48_000;

const MARQUEE_TEXT =
  'PEEK DACS4 // 8 BARBA-STYLE TRANSITIONS · LENIS SMOOTH SCROLL · THREE.JS SPEECH BUBBLES · 0MS SOCKET ACK · WEBRTC VIDEO · PULSEAI · ';

interface IntroShowcaseProps {
  onComplete: () => void;
}

export const IntroShowcase: React.FC<IntroShowcaseProps> = ({ onComplete }) => {
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const setAccentTheme = useSettingsStore((s) => s.setAccentTheme);

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const scrollContentRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const progressRef = useRef(0);
  const barFillRef = useRef<HTMLDivElement>(null);
  const pctLabelRef = useRef<HTMLSpanElement>(null);
  const autoPlayRef = useRef(true);
  const prevIdxRef = useRef(0);

  // Refs cho cac lop chuyen canh Barba + GSAP + Parallax lien tuc
  const stageRef = useRef<HTMLDivElement>(null);
  const textWrapRef = useRef<HTMLDivElement>(null);
  const visualWrapRef = useRef<HTMLDivElement>(null);
  const textParallaxRef = useRef<HTMLDivElement>(null);
  const visualParallaxRef = useRef<HTMLDivElement>(null);
  const railTrackRef = useRef<HTMLDivElement>(null);

  const curtainTopRef = useRef<HTMLDivElement>(null);
  const curtainBottomRef = useRef<HTMLDivElement>(null);
  const wipeSheetRef = useRef<HTMLDivElement>(null);
  const blindsRef = useRef<HTMLDivElement>(null);
  const marqueeInnerRef = useRef<HTMLDivElement>(null);
  const marqueeTweenRef = useRef<gsap.core.Tween | null>(null);

  const [autoPlay, setAutoPlay] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  const stopAutoPlay = useCallback(() => {
    if (autoPlayRef.current) {
      autoPlayRef.current = false;
      setAutoPlay(false);
    }
  }, []);

  const syncVisualProgress = useCallback((p: number) => {
    const clamped = Math.max(0, Math.min(1, p));
    progressRef.current = clamped;

    if (barFillRef.current) {
      barFillRef.current.style.transform = `scaleX(${clamped})`;
    }
    if (pctLabelRef.current) {
      pctLabelRef.current.textContent = `${Math.round(clamped * 100)}%`;
    }

    const total = INTRO_CHAPTERS.length;
    const nextIdx = Math.min(total - 1, Math.floor(clamped * total * 0.999));
    setActiveIdx((prev) => (prev === nextIdx ? prev : nextIdx));

    // Parallax vi mo lien tuc theo tung pixel cuon trong chang hien tai
    const slice = 1 / total;
    const localProgress = Math.max(0, Math.min(1, (clamped - nextIdx * slice) / slice));
    const centered = localProgress - 0.5;

    if (textParallaxRef.current) {
      textParallaxRef.current.style.transform = `translate3d(0, ${(-centered * 28).toFixed(2)}px, 0)`;
    }
    if (visualParallaxRef.current) {
      visualParallaxRef.current.style.transform = `translate3d(0, ${(centered * 36).toFixed(2)}px, 0) rotateY(${(centered * 7).toFixed(2)}deg)`;
    }

    // Tai chang 05 (spotlight-rail): cuon doc keo thanh the truot ngang muot ma
    if (railTrackRef.current && nextIdx === 4) {
      const maxShift = Math.max(
        0,
        railTrackRef.current.scrollWidth - (railTrackRef.current.parentElement?.clientWidth ?? 420),
      );
      const shiftX = localProgress * maxShift;
      railTrackRef.current.style.transform = `translate3d(${(-shiftX).toFixed(1)}px, 0, 0)`;
    }
  }, []);

  // Khoi tao GSAP Marquee doi chieu theo van toc cuon kieu ilimitado.studio
  useEffect(() => {
    const el = marqueeInnerRef.current;
    if (!el) return;
    const tween = gsap.to(el, {
      xPercent: -50,
      duration: 24,
      ease: 'none',
      repeat: -1,
    });
    marqueeTweenRef.current = tween;
    return () => {
      tween.kill();
      marqueeTweenRef.current = null;
    };
  }, []);

  // Khoi tao Lenis Smooth Scroll + vong lap RAF dong bo tu cuon 48s
  useEffect(() => {
    const wrapper = scrollBoxRef.current;
    const content = scrollContentRef.current;
    if (!wrapper || !content) return;

    const lenis = new Lenis({
      wrapper,
      content,
      lerp: 0.085,
      smoothWheel: true,
      syncTouch: true,
      wheelMultiplier: 1.05,
    });
    lenisRef.current = lenis;

    lenis.on('virtual-scroll', stopAutoPlay);
    lenis.on('scroll', (inst) => {
      syncVisualProgress(inst.progress);

      if (marqueeTweenRef.current) {
        const dir = inst.direction === -1 ? -1 : 1;
        const speedBoost = 1 + Math.min(3.4, Math.abs(inst.velocity) * 0.08);
        gsap.to(marqueeTweenRef.current, {
          timeScale: dir * speedBoost,
          duration: 0.35,
          overwrite: 'auto',
        });
      }
    });

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(now - lastTime, 80);
      lastTime = now;

      if (autoPlayRef.current) {
        const maxScroll = Math.max(1, lenis.limit || wrapper.scrollHeight - wrapper.clientHeight);
        const nextP = Math.min(1, progressRef.current + dt / AUTO_TOUR_DURATION_MS);
        lenis.scrollTo(nextP * maxScroll, { immediate: true, force: true });
        syncVisualProgress(nextP);

        if (nextP >= 1) {
          autoPlayRef.current = false;
          setAutoPlay(false);
        }
      }

      lenis.raf(now);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [stopAutoPlay, syncVisualProgress]);

  // Chay Barba + GSAP hieu ung chuyen trang khac biet moi khi doi chang
  useLayoutEffect(() => {
    const chapter = INTRO_CHAPTERS[activeIdx];
    const isForward = activeIdx >= prevIdxRef.current;
    prevIdxRef.current = activeIdx;

    runBarbaStyleTransition(
      {
        stageEl: stageRef.current,
        textEl: textWrapRef.current,
        visualEl: visualWrapRef.current,
        curtainTopEl: curtainTopRef.current,
        curtainBottomEl: curtainBottomRef.current,
        wipeSheetEl: wipeSheetRef.current,
        blindsContainerEl: blindsRef.current,
      },
      chapter.mode,
      isForward,
    );
  }, [activeIdx]);

  const toggleAutoPlay = useCallback(() => {
    setAutoPlay((prev) => {
      const next = !prev;
      if (next && progressRef.current >= 0.995) {
        lenisRef.current?.scrollTo(0, { immediate: true, force: true });
        syncVisualProgress(0);
      }
      autoPlayRef.current = next;
      return next;
    });
  }, [syncVisualProgress]);

  const scrollToChapter = useCallback(
    (idx: number) => {
      const box = scrollBoxRef.current;
      const lenis = lenisRef.current;
      if (!box) return;
      stopAutoPlay();
      const maxScroll = Math.max(1, lenis?.limit ?? box.scrollHeight - box.clientHeight);
      const targetY = (idx / (INTRO_CHAPTERS.length - 1)) * maxScroll;
      if (lenis) {
        lenis.scrollTo(targetY, { duration: 1.05 });
      } else {
        box.scrollTo({ top: targetY, behavior: 'smooth' });
      }
    },
    [stopAutoPlay],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
        return;
      }
      if (e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        toggleAutoPlay();
      } else if (
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageUp'
      ) {
        stopAutoPlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onComplete, stopAutoPlay, toggleAutoPlay]);

  const chapter = INTRO_CHAPTERS[activeIdx];
  const isTextRight = chapter.textSide === 'right';

  return (
    <div
      ref={scrollBoxRef}
      onPointerDown={(e) => {
        if (e.target === scrollBoxRef.current) stopAutoPlay();
      }}
      data-barba="wrapper"
      className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden custom-scrollbar bg-slate-950 text-white"
    >
      {/* Duong ray cuon dai 1000vh (~48s tu trinh dien) voi Lenis + Barba/GSAP */}
      <div ref={scrollContentRef} className="relative h-[1000vh] w-full">
        {/* Sticky WebGL & Stage Viewport */}
        <div
          data-barba="container"
          data-barba-namespace={chapter.mode}
          className="sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden p-3 sm:p-5 lg:p-7"
        >
          {/* Layer 3D da sac & chuyen huong da chieu */}
          <div className="absolute inset-0 -z-10">
            <OryzoScrollStage progressRef={progressRef} />
          </div>

          {/* CÁC LỚP PHỦ CHUYỂN TRANG KIỂU BARBA + ILIMITADO STUDIO */}
          <div
            ref={curtainTopRef}
            className="pointer-events-none fixed inset-x-0 top-0 z-30 h-1/2 opacity-0"
            style={{ background: chapter.accentGradient }}
          />
          <div
            ref={curtainBottomRef}
            className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-1/2 opacity-0"
            style={{ background: chapter.accentGradient }}
          />
          <div
            ref={wipeSheetRef}
            className="pointer-events-none fixed inset-y-0 left-0 z-30 w-[120%] opacity-0"
            style={{ background: chapter.accentGradient }}
          />
          <div
            ref={blindsRef}
            className="pointer-events-none fixed inset-0 z-30 grid grid-cols-5"
          >
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-full w-full opacity-0"
                style={{ background: chapter.accentGradient }}
              />
            ))}
          </div>

          {/* Top Editorial HUD */}
          <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-slate-950/85 px-3.5 py-2 backdrop-blur-xl shadow-lg">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-md"
                style={{ background: chapter.accentGradient }}
              >
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-sm font-bold tracking-tight text-white">
                  PEEK // SHOWCASE
                </div>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-cyan-300">
                  <Compass className="h-3 w-3 shrink-0" />
                  <span>{chapter.directionLabel}</span>
                  <span className="hidden md:inline text-white/40">·</span>
                  <span className="hidden md:inline text-pink-300">
                    {chapter.modeLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-white/20 bg-slate-950/85 px-3 py-2 backdrop-blur-xl shadow-lg">
              <div className="hidden sm:flex items-center gap-1.5 pr-2.5 border-r border-white/15">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAccentTheme(t.id)}
                    title={`Đổi chủ đề ${t.label}`}
                    className={cn(
                      'h-4 w-4 rounded-full transition-transform cursor-pointer',
                      accentTheme === t.id
                        ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-950'
                        : 'opacity-75 hover:opacity-100',
                    )}
                    style={{
                      background: `linear-gradient(135deg, ${t.primaryHex}, ${t.secondaryHex}, ${t.tertiaryHex})`,
                    }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={toggleAutoPlay}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-100 hover:bg-white/10 transition-colors cursor-pointer"
              >
                {autoPlay ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-cyan-300" />
                    Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-emerald-300" />
                    Tự cuộn 48s
                  </>
                )}
              </button>

              <span
                ref={pctLabelRef}
                className="rounded-lg bg-white/10 px-2 py-1 font-mono text-xs font-bold text-cyan-200 min-w-[44px] text-center"
              >
                0%
              </span>

              <MagneticButton
                onClick={onComplete}
                className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-slate-950 hover:bg-cyan-100 transition-colors cursor-pointer shadow-md"
              >
                Mở Peek
                <ArrowRight className="h-3.5 w-3.5" />
              </MagneticButton>
            </div>
          </header>

          {/* Main Stage duoc GSAP/Barba dieu khien hinh thai chuyen trang lien tuc */}
          <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 items-center pointer-events-none py-1 sm:py-2">
            <div
              ref={stageRef}
              className="grid w-full grid-cols-1 lg:grid-cols-12 items-center gap-3 sm:gap-5 lg:gap-6 will-change-transform"
            >
              {/* Khoi Chu ro net + Parallax vi mo */}
              <div
                ref={textWrapRef}
                className={cn(
                  'pointer-events-auto lg:col-span-6 will-change-transform',
                  isTextRight ? 'lg:order-2' : 'lg:order-1',
                )}
              >
                <div
                  ref={textParallaxRef}
                  className="relative overflow-hidden rounded-3xl border border-white/20 bg-slate-950/90 p-5 sm:p-7 shadow-2xl backdrop-blur-2xl space-y-3.5 sm:space-y-4 will-change-transform"
                >
                  <div
                    className="absolute left-0 top-0 h-1.5 w-full"
                    style={{ background: chapter.accentGradient }}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider',
                          chapter.badgeClass,
                        )}
                      >
                        {chapter.code}
                      </span>
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-300">
                        {chapter.tag}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 font-mono text-[9px] font-bold text-cyan-200">
                      <Layers className="h-2.5 w-2.5" />
                      {chapter.modeLabel.split(' · ')[0]}
                    </span>
                  </div>

                  <h1 className="font-display text-xl sm:text-3xl lg:text-[31px] font-extrabold tracking-tight leading-[1.18] text-white">
                    {chapter.title}
                  </h1>

                  <p className="text-xs sm:text-[15px] text-slate-200 leading-relaxed">
                    {chapter.subtitle}
                  </p>

                  <div className="grid grid-cols-3 gap-2 border-t border-b border-white/15 py-2.5 sm:py-3">
                    {chapter.specs.map((sp, idx) => {
                      const Icon = chapter.icons[idx] ?? Sparkles;
                      return (
                        <div key={sp.label} className="space-y-0.5">
                          <div className="flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-cyan-300">
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{sp.label}</span>
                          </div>
                          <div className="font-mono text-[11px] sm:text-xs font-bold text-white truncate">
                            {sp.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
                    {activeIdx < INTRO_CHAPTERS.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => scrollToChapter(activeIdx + 1)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5 animate-bounce text-cyan-300" />
                        Chuyển tiếp ({INTRO_CHAPTERS[activeIdx + 1].modeLabel.split(' · ')[0]})
                      </button>
                    ) : (
                      <MagneticButton
                        onClick={onComplete}
                        strength={0.35}
                        className="inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-bold text-white shadow-xl cursor-pointer"
                        style={{ background: chapter.accentGradient }}
                      >
                        Vào ngay Peek
                        <ArrowRight className="h-4 w-4" />
                      </MagneticButton>
                    )}

                    {activeIdx < INTRO_CHAPTERS.length - 1 ? (
                      <MagneticButton
                        onClick={onComplete}
                        className="inline-flex h-9 items-center rounded-xl border border-white/25 px-4 text-xs font-bold text-white cursor-pointer shadow-md"
                        style={{ background: chapter.accentGradient }}
                      >
                        Vào App ngay →
                      </MagneticButton>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Khoi Visual Chat Da Sac + Parallax nguoc chieu */}
              <div
                ref={visualWrapRef}
                className={cn(
                  'pointer-events-auto lg:col-span-6 will-change-transform',
                  isTextRight ? 'lg:order-1' : 'lg:order-2',
                )}
              >
                <div ref={visualParallaxRef} className="will-change-transform">
                  <IntroVisualStage
                    kind={chapter.visualKind}
                    accentGradient={chapter.accentGradient}
                    railTrackRef={railTrackRef}
                  />
                </div>
              </div>
            </div>
          </main>

          {/* Bottom Velocity-Reactive Marquee + 8-Chapter Scrubber */}
          <footer className="relative z-20 mx-auto w-full max-w-6xl space-y-2 rounded-2xl border border-white/15 bg-slate-950/85 p-2.5 backdrop-blur-xl">
            {/* Dai Marquee phan hoi van toc & doi chieu khi cuon nguoc */}
            <div className="overflow-hidden border-b border-white/10 pb-1.5">
              <div
                ref={marqueeInnerRef}
                className="flex w-max whitespace-nowrap font-mono text-[10px] font-semibold tracking-[0.2em] text-cyan-200/85 will-change-transform"
              >
                <span className="pr-8">{MARQUEE_TEXT}</span>
                <span className="pr-8">{MARQUEE_TEXT}</span>
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                ref={barFillRef}
                className="h-full w-full origin-left transition-[background] duration-300"
                style={{
                  transform: 'scaleX(0)',
                  background: chapter.accentGradient,
                }}
              />
            </div>

            <div className="flex overflow-x-auto sm:grid sm:grid-cols-8 gap-1 pb-0.5 custom-scrollbar">
              {INTRO_CHAPTERS.map((c, idx) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => scrollToChapter(idx)}
                  className={cn(
                    'shrink-0 rounded-xl px-2 py-1.5 text-left font-mono text-[9.5px] tracking-wider transition-all cursor-pointer sm:truncate',
                    idx === activeIdx
                      ? 'bg-white/20 text-white font-bold shadow-sm border border-white/25'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white',
                  )}
                >
                  <div className="truncate">
                    {c.code.split(' ')[0]} · {c.modeLabel.split(' · ')[0]}
                  </div>
                </button>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
