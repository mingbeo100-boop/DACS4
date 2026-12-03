import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Pause, Play, Sparkles, Video } from 'lucide-react';
import type { GraphicsMode } from '@pulsechat/shared';
import { useSettingsStore } from '@/stores/useSettingsStore';
import type { PeekTier } from '@/three/oryzo/OryzoEngine';
import { OryzoScrollStage } from '@/three/SceneStages';
import {
  AnatomyPanel,
  EditorialReviewsPanel,
  SmartFlipPanel,
  SustainabilityPeelPanel,
  ThermalControlPanel,
  TierComparePanel,
} from './IntroSegments';
import { SplitHeadline } from './SplitHeadline';
import './oryzo-intro.css';

const KEYNOTE_DURATION_MS = 36_000;

const BAND_MARKS = [
  { id: 0, label: '01 HERO', p: 0.02 },
  { id: 1, label: '02 FLUID', p: 0.16 },
  { id: 2, label: '03 ANATOMY', p: 0.36 },
  { id: 3, label: '04 THERMAL', p: 0.5 },
  { id: 4, label: '05 FLIP', p: 0.6 },
  { id: 5, label: '06 PEEL', p: 0.69 },
  { id: 6, label: '07 PRESS', p: 0.82 },
  { id: 7, label: '08 TIERS', p: 0.96 },
] as const;

const FOUNDER_KEYNOTE_CAPTIONS = [
  '“Chào mừng bạn đến với PEEK-1. Chúng tôi không làm thêm một khung chat — chúng tôi tái thiết kiến trúc độ trễ 0ms.”',
  '“Rà chuột qua vật thể: từng vệt chất lỏng mô phỏng lực cản thực của ánh sáng khi bạn tương tác.”',
  '“Hãy phóng to vào viền kính 48 góc vát: bên dưới là Typing[3] và chỉ mục phân trang O(log N).”',
  '“Kéo thanh Temperature: cùng một hạ tầng chat đáp ứng từ kỷ luật T=0.1 đến pháo hoa T=10.”',
  '“Tính năng Smart Flip Encryption lật 180° khóa nước đi Kéo-Búa-Bao ngay trước khi máy chủ tiết lộ.”',
  '“Giờ chúng ta bóc lớp vỏ tối sang chế độ On-Device: ẩn tab là 0W GPU, không bao giờ tràn RAM.”',
  '“Và đây là những ghi nhận thực tế từ các kỹ sư đang chạy Peek mỗi ngày ở 60fps.”',
  '“Chọn một trong ba kiến trúc phần cứng — Standard, Pro hoặc Pro Max — rồi bước vào Peek.”',
];

function bandFromProgress(p: number): number {
  if (p < 0.1) return 0;
  if (p < 0.27) return 1;
  if (p < 0.46) return 2;
  if (p < 0.56) return 3;
  if (p < 0.64) return 4;
  if (p < 0.74) return 5;
  if (p < 0.91) return 6;
  return 7;
}

const TIER_TO_GRAPHICS: Record<PeekTier, GraphicsMode> = {
  standard: 'off',
  pro: 'light',
  'pro-max': 'high',
};

interface IntroShowcaseProps {
  onComplete: () => void;
}

export const IntroShowcase: React.FC<IntroShowcaseProps> = ({ onComplete }) => {
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const setGraphics3d = useSettingsStore((s) => s.setGraphics3d);

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const scrollTargetRef = useRef(0);
  const barFillRef = useRef<HTMLDivElement>(null);
  const pctLabelRef = useRef<HTMLSpanElement>(null);
  const keynoteActiveRef = useRef(false);

  const [keynotePlaying, setKeynotePlaying] = useState(false);
  const [founderCaptionOpen, setFounderCaptionOpen] = useState(false);
  const [activeBand, setActiveBand] = useState(0);
  const [isLightPaper, setIsLightPaper] = useState(false);

  // Interactive Controls States (thuc su tac dong shader/3D)
  const [temperature, setTemperature] = useState(1.0);
  const [flipped, setFlipped] = useState(false);
  const [tier, setTier] = useState<PeekTier>('pro-max');
  const [gpuPausedDemo, setGpuPausedDemo] = useState(false);

  const applyFrameProgress = useCallback((smoothP: number) => {
    const clamped = Math.max(0, Math.min(1, smoothP));
    if (barFillRef.current) {
      barFillRef.current.style.transform = `scaleX(${clamped})`;
    }
    if (pctLabelRef.current) {
      pctLabelRef.current.textContent = `${Math.round(clamped * 100)}%`;
    }

    const nextBand = bandFromProgress(clamped);
    setActiveBand((prev) => (prev === nextBand ? prev : nextBand));

    const light = clamped >= 0.66;
    setIsLightPaper((prev) => (prev === light ? prev : light));
  }, []);

  const handleEngineFrame = useCallback(
    (smoothP: number) => {
      applyFrameProgress(smoothP);
    },
    [applyFrameProgress],
  );

  // Neu tat 3D, tu chay fallback lerp loop trong IntroShowcase
  useEffect(() => {
    if (graphics3d !== 'off') return;
    let raf = 0;
    let current = scrollTargetRef.current;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) * 0.001, 0.08);
      last = now;
      current += (scrollTargetRef.current - current) * (1 - Math.exp(-dt * 6.5));
      applyFrameProgress(current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [graphics3d, applyFrameProgress]);

  const stopKeynote = useCallback(() => {
    if (keynoteActiveRef.current) {
      keynoteActiveRef.current = false;
      setKeynotePlaying(false);
    }
  }, []);

  // Vong lap Keynote 36s thuan requestAnimationFrame (khong GSAP/Lenis)
  useEffect(() => {
    if (!keynotePlaying) return;
    keynoteActiveRef.current = true;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const box = scrollBoxRef.current;
      if (!box || !keynoteActiveRef.current) return;
      const dt = Math.min(now - last, 80);
      last = now;

      const maxScroll = Math.max(1, box.scrollHeight - box.clientHeight);
      const nextP = Math.min(1, scrollTargetRef.current + dt / KEYNOTE_DURATION_MS);
      scrollTargetRef.current = nextP;
      box.scrollTop = nextP * maxScroll;

      if (nextP < 1) {
        raf = requestAnimationFrame(step);
      } else {
        keynoteActiveRef.current = false;
        setKeynotePlaying(false);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [keynotePlaying]);

  const startKeynote = useCallback(() => {
    setFounderCaptionOpen(true);
    setKeynotePlaying((prev) => {
      const next = !prev;
      if (next && scrollTargetRef.current >= 0.99 && scrollBoxRef.current) {
        scrollBoxRef.current.scrollTop = 0;
        scrollTargetRef.current = 0;
      }
      keynoteActiveRef.current = next;
      return next;
    });
  }, []);

  const handleScroll = useCallback(() => {
    const box = scrollBoxRef.current;
    if (!box) return;
    const maxScroll = Math.max(1, box.scrollHeight - box.clientHeight);
    scrollTargetRef.current = box.scrollTop / maxScroll;
  }, []);

  const jumpToProgress = useCallback(
    (p: number) => {
      const box = scrollBoxRef.current;
      if (!box) return;
      stopKeynote();
      const maxScroll = Math.max(1, box.scrollHeight - box.clientHeight);
      box.scrollTo({
        top: Math.max(0, Math.min(1, p)) * maxScroll,
        behavior: 'smooth',
      });
    },
    [stopKeynote],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      } else if (e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        startKeynote();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onComplete, startKeynote]);

  const handleLaunchWithTier = () => {
    setGraphics3d(TIER_TO_GRAPHICS[tier]);
    onComplete();
  };

  const inkText = isLightPaper ? 'text-[#100904]' : 'text-[#FFEDD7]';
  const hudCard = isLightPaper
    ? 'border-[#100904]/25 bg-[#FFEDD7]/88 text-[#100904]'
    : 'border-[#6C5F51]/55 bg-[#100904]/84 text-[#FFEDD7]';

  return (
    <div
      ref={scrollBoxRef}
      onScroll={handleScroll}
      onWheel={stopKeynote}
      onTouchStart={stopKeynote}
      onPointerDown={(e) => {
        if (e.target === scrollBoxRef.current) stopKeynote();
      }}
      className={`oryzo-intro-root fixed inset-0 z-50 overflow-y-auto overflow-x-hidden custom-scrollbar transition-colors duration-300 ${
        isLightPaper ? 'bg-[#FFEDD7] text-[#100904]' : 'bg-[#100904] text-[#FFEDD7]'
      }`}
    >
      {/* Duong ray cuon 900vh tu 0% den 100% */}
      <div className="relative h-[900vh] w-full">
        <div className="sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden py-4 sm:py-6">
          {/* WebGL2 Canvas Layer */}
          <div className="absolute inset-0 z-0">
            {gpuPausedDemo ? (
              <div
                className="flex h-full w-full items-center justify-center"
                style={{ background: isLightPaper ? '#FFEDD7' : '#100904' }}
              >
                <div className="oryzo-mono rounded-2xl border border-[#DC5000] px-4 py-2 text-xs text-[#DC5000]">
                  GPU PAUSED · 0W IDLE STATE VERIFIED
                </div>
              </div>
            ) : (
              <OryzoScrollStage
                scrollTargetRef={scrollTargetRef}
                temperature={temperature}
                tier={tier}
                flipped={flipped}
                onProgressFrame={handleEngineFrame}
              />
            )}
          </div>

          {/* Top 16-Col Architectural HUD */}
          <header className="oryzo-grid-16 relative z-20 items-center pointer-events-none">
            <div className="col-span-4 lg:col-span-6 flex items-center gap-3 pointer-events-auto">
              <div
                className={`inline-flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 backdrop-blur-md transition-colors ${hudCard}`}
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#DC5000]" />
                <span className="oryzo-display text-xs sm:text-sm font-extrabold tracking-tight">
                  PEEK-1
                </span>
                <span className="hidden md:inline oryzo-mono text-[11px] opacity-70">
                  // {BAND_MARKS[activeBand].label}
                </span>
              </div>
            </div>

            <div className="col-span-4 lg:col-span-10 flex items-center justify-end gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={startKeynote}
                className={`oryzo-mono inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors cursor-pointer ${hudCard}`}
              >
                {keynotePlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-[#DC5000]" />
                    <span className="hidden sm:inline">Dừng Keynote</span>
                  </>
                ) : (
                  <>
                    <Video className="h-3.5 w-3.5 text-[#DC5000]" />
                    <span className="hidden sm:inline">Keynote 36s</span>
                  </>
                )}
              </button>

              <span
                ref={pctLabelRef}
                className={`oryzo-mono rounded-full border px-2.5 py-1.5 text-[11px] font-bold min-w-[48px] text-center backdrop-blur-md ${hudCard}`}
              >
                0%
              </span>

              <button
                type="button"
                onClick={onComplete}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DC5000] px-4 py-1.5 text-xs font-bold text-[#FFEDD7] hover:opacity-90 transition-opacity cursor-pointer shadow-md"
              >
                Mở Peek
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          {/* Founder Keynote Live Subtitle Bar (khi xem video keynote) */}
          {founderCaptionOpen ? (
            <div className="oryzo-grid-16 relative z-20 pointer-events-none">
              <div className="col-span-8 lg:col-span-10 lg:col-start-4 pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-[#DC5000]/50 bg-[#100904]/90 px-4 py-2 text-[#FFEDD7] backdrop-blur-md">
                <p className="oryzo-serif text-xs sm:text-sm italic">
                  {FOUNDER_KEYNOTE_CAPTIONS[activeBand]}
                </p>
                <button
                  type="button"
                  onClick={() => setFounderCaptionOpen(false)}
                  className="oryzo-mono shrink-0 text-[10px] text-[#DC5000] hover:underline cursor-pointer"
                >
                  [ẨN]
                </button>
              </div>
            </div>
          ) : null}

          {/* Main 16-Col Stage: Dung 8 Phan doan theo % cuon */}
          <main className="oryzo-grid-16 relative z-10 flex-1 items-center pointer-events-none max-h-[76vh] overflow-y-auto lg:overflow-visible custom-scrollbar">
            {/* BAND 0: 0% - 9% | Hero & Khai man */}
            {activeBand === 0 ? (
              <div className="col-span-8 lg:col-span-9 space-y-5 pointer-events-auto">
                <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.24em] text-[#DC5000]">
                  01 // 0% – 9% · OPEN-GEOMETRY MESSAGING INSTRUMENT
                </div>
                <h1 className="oryzo-display oryzo-type-h1 font-extrabold text-[#FFEDD7]">
                  <SplitHeadline text="PEEK-1" revealed={activeBand === 0} staggerMs={28} />
                </h1>
                <p className="oryzo-type-body1 font-medium text-[#FFEDD7]/90 max-w-2xl">
                  Hai điểm cuối. Zero Độ trễ.
                  <br />
                  Bộ giải nén ý định con người trực tiếp trên trình duyệt.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={startKeynote}
                    className="inline-flex items-center gap-2 rounded-full bg-[#DC5000] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#FFEDD7] hover:opacity-90 cursor-pointer shadow-lg"
                  >
                    <Play className="h-4 w-4" />
                    Xem Keynote Ra mắt Sản phẩm
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToProgress(0.16)}
                    className="oryzo-mono inline-flex items-center gap-1.5 rounded-full border border-[#6C5F51] bg-[#100904]/75 px-4 py-2.5 text-xs text-[#FFEDD7] hover:border-[#FFEDD7] cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5 animate-bounce text-[#DC5000]" />
                    Cuộn xuống khám phá
                  </button>
                </div>
              </div>
            ) : null}

            {/* BAND 1: 10% - 26% | Tuyen ngon & Fluid Trail */}
            {activeBand === 1 ? (
              <div className="col-span-8 lg:col-span-8 space-y-5 pointer-events-auto">
                <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.24em] text-[#DC5000]">
                  02 // 10% – 26% · OPTIMISTIC INFERENCE &amp; FLUID TRAIL
                </div>
                <h2 className="oryzo-display oryzo-type-h2 font-extrabold text-[#FFEDD7]">
                  <SplitHeadline
                    text="Không chỉ là một bong bóng chat."
                    revealed={activeBand === 1}
                  />
                </h2>
                <p className="oryzo-type-body2 text-[#FFEDD7]/85 max-w-xl">
                  Một bộ đệm lạc quan đưa ký tự tới võng mạc trong 0.00ms trước khi gói tin chạm cáp quang.
                </p>
                <div className="inline-flex items-center gap-2 rounded-xl border border-[#DC5000]/60 bg-[#382416]/75 px-4 py-2.5 oryzo-mono text-xs text-[#FFEDD7]">
                  <Sparkles className="h-4 w-4 text-[#DC5000]" />
                  <span>Tương tác ngay: Rà &amp; kéo chuột trực tiếp trên nền để xoay PEEK-1 và vẽ vệt mực Curl Fluid.</span>
                </div>
              </div>
            ) : null}

            {/* BAND 2: 27% - 45% | Giai phau ky thuat & Focus Reveal */}
            {activeBand === 2 ? <AnatomyPanel revealed={activeBand === 2} /> : null}

            {/* BAND 3: 46% - 55% | Thermal Diffusion Shader */}
            {activeBand === 3 ? (
              <ThermalControlPanel
                revealed={activeBand === 3}
                temperature={temperature}
                onChangeTemp={setTemperature}
              />
            ) : null}

            {/* BAND 4: 56% - 63% | Smart Flip Encryption */}
            {activeBand === 4 ? (
              <SmartFlipPanel
                revealed={activeBand === 4}
                flipped={flipped}
                onToggleFlip={() => setFlipped((f) => !f)}
              />
            ) : null}

            {/* BAND 5: 64% - 73% | Peel Transition & On-Device */}
            {activeBand === 5 ? (
              <SustainabilityPeelPanel
                revealed={activeBand === 5}
                isLight={isLightPaper}
                gpuPausedDemo={gpuPausedDemo}
                onToggleGpuDemo={() => setGpuPausedDemo((g) => !g)}
              />
            ) : null}

            {/* BAND 6: 74% - 90% | Field Telemetry & Magazine Reviews */}
            {activeBand === 6 ? (
              <EditorialReviewsPanel revealed={activeBand === 6} />
            ) : null}

            {/* BAND 7: 91% - 100% | Standard / Pro / Pro Max */}
            {activeBand === 7 ? (
              <TierComparePanel
                revealed={activeBand === 7}
                tier={tier}
                onSelectTier={setTier}
                onLaunch={handleLaunchWithTier}
              />
            ) : null}
          </main>

          {/* Bottom 16-Col Progress Telemetry */}
          <footer className="oryzo-grid-16 relative z-20 items-center pointer-events-none">
            <div
              className={`col-span-8 lg:col-span-16 pointer-events-auto rounded-2xl border p-2.5 backdrop-blur-md transition-colors ${hudCard}`}
            >
              <div
                className={`h-[3px] w-full overflow-hidden rounded-full mb-2 ${
                  isLightPaper ? 'bg-[#100904]/15' : 'bg-[#FFEDD7]/15'
                }`}
              >
                <div
                  ref={barFillRef}
                  className="h-full w-full origin-left bg-[#DC5000]"
                  style={{ transform: 'scaleX(0)' }}
                />
              </div>

              <div className="flex overflow-x-auto sm:grid sm:grid-cols-8 gap-1 custom-scrollbar">
                {BAND_MARKS.map((mark) => {
                  const active = activeBand === mark.id;
                  return (
                    <button
                      key={mark.id}
                      type="button"
                      onClick={() => jumpToProgress(mark.p)}
                      className={`oryzo-mono shrink-0 rounded-lg px-2 py-1 text-left text-[10px] tracking-wider transition-colors cursor-pointer sm:truncate ${
                        active
                          ? 'bg-[#DC5000] text-[#FFEDD7] font-bold'
                          : `${inkText} opacity-70 hover:opacity-100`
                      }`}
                    >
                      {mark.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
