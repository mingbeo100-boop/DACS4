import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  Bot,
  Box,
  CheckCheck,
  Gamepad2,
  Layers,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Video,
  Zap,
} from 'lucide-react';
import { THEME_OPTIONS } from '@/config/themes';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { OryzoScrollStage } from '@/three/SceneStages';
import { Button } from '@/components/ui/button';

const AUTO_TOUR_DURATION_MS = 24_000;

interface ChapterSpec {
  code: string;
  align: 'center' | 'left' | 'right';
  tag: string;
  title: string;
  subtitle: string;
  specs: Array<{ label: string; value: string }>;
  icons: React.FC<{ className?: string }>[];
}

const CHAPTERS: ChapterSpec[] = [
  {
    code: '01 // ARCHITECTURE',
    align: 'center',
    tag: 'PULSECHAT CORE · DACS4',
    title: 'Định nghĩa lại trải nghiệm Nhắn tin Thời gian thực',
    subtitle:
      'Cuộn chuột hoặc bật Tự động trình diễn để xoay camera xuyên qua kiến trúc WebGL & hệ thống truyền tin 0ms chuẩn Zalo.',
    specs: [
      { label: 'GIAO DIỆN', value: 'UI MAX · GLASS' },
      { label: 'ĐỒ HỌA', value: 'THREE.JS / GLSL' },
      { label: 'BACKEND', value: 'PRISMA + SOCKET.IO' },
    ],
    icons: [Sparkles, Layers, ShieldCheck],
  },
  {
    code: '02 // ZERO LATENCY',
    align: 'left',
    tag: 'HIỆU NĂNG CHUẨN ZALO',
    title: 'Gửi tức thì 0ms · Cuộn 60fps trên 1.000+ tin nhắn',
    subtitle:
      'Optimistic UI chèn bong bóng ngay khi nhấn Enter, đồng bộ 4 trạng thái Đang gửi → Đã gửi → Đã nhận → Đã xem qua Socket ACK và ảo hóa TanStack Virtual.',
    specs: [
      { label: 'PHÂN TRANG', value: 'CURSOR 30 TIN' },
      { label: 'INDEX DB', value: 'O(LOG N) COMPOSITE' },
      { label: 'XỬ LÝ ẢNH', value: 'SHARP WEBP + HD' },
    ],
    icons: [CheckCheck, Zap, Box],
  },
  {
    code: '03 // WEBGL ENGINE',
    align: 'right',
    tag: 'CREATIVE WEBGL ENGINEERING',
    title: '3 Điểm chạm 3D nhẹ nhàng · Tự nghỉ thông minh',
    subtitle:
      'InstancedMesh 1 draw-call, Shader cực quang nhấp sáng khi có tin mới, khóa DPR [1, 1.5], giải phóng VRAM và tự động chuyển nền CSS mượt nếu tắt 3D.',
    specs: [
      { label: 'CÔNG TẮC', value: 'CAO / NHẸ / TẮT' },
      { label: 'VRAM LEAK', value: '0 MB AUTO-DISPOSE' },
      { label: 'CHỦ ĐỀ', value: '4 ACCENT ĐỒNG BỘ' },
    ],
    icons: [Box, Sparkles, ShieldCheck],
  },
  {
    code: '04 // PRO & PLAY',
    align: 'left',
    tag: 'CÔNG CỤ NHÓM & GIẢI TRÍ',
    title: 'WebRTC Video Call, PulseAI & Mini-Game trực tiếp',
    subtitle:
      'Gọi video chia sẻ màn hình, thu âm Voice Note sóng âm 2x, Bình chọn nhóm realtime, Code Markdown có Copy, Chọc nhẹ rung màn hình và Kéo-Búa-Bao bí mật.',
    specs: [
      { label: 'TRỢ LÝ AI', value: 'TÓM TẮT & GỢI Ý' },
      { label: 'VUI NHỘN', value: 'NUDGE + PHÁO HOA' },
      { label: 'BẢO MẬT', value: 'JWT + RATE LIMIT' },
    ],
    icons: [Video, Bot, Gamepad2],
  },
  {
    code: '05 // READY TO LAUNCH',
    align: 'center',
    tag: 'SẴN SÀNG TRẢI NGHIỆM',
    title: 'Mọi dữ liệu mẫu đã nạp sẵn — Bước vào PulseChat',
    subtitle:
      '5 tài khoản mẫu (Minh, Linh, Khoa, Trang, Nam — MK 123456), nhóm đồ án ĐACS4, Kho cá nhân Vault và 135 tin nhắn lịch sử đang chờ bạn.',
    specs: [
      { label: 'PHÍM TẮT', value: 'CTRL + K COMMAND' },
      { label: 'GIÁM SÁT', value: 'HUD FPS & MS' },
      { label: 'TRẠNG THÁI', value: '100% REAL DB' },
    ],
    icons: [Sparkles, Zap, CheckCheck],
  },
];

interface IntroShowcaseProps {
  onComplete: () => void;
}

export const IntroShowcase: React.FC<IntroShowcaseProps> = ({ onComplete }) => {
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const setAccentTheme = useSettingsStore((s) => s.setAccentTheme);

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const barFillRef = useRef<HTMLDivElement>(null);
  const pctLabelRef = useRef<HTMLSpanElement>(null);
  const autoPlayRef = useRef(true);

  const [autoPlay, setAutoPlay] = useState(true);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  const syncVisualProgress = useCallback((p: number) => {
    const clamped = Math.max(0, Math.min(1, p));
    progressRef.current = clamped;

    if (barFillRef.current) {
      barFillRef.current.style.transform = `scaleX(${clamped})`;
    }
    if (pctLabelRef.current) {
      pctLabelRef.current.textContent = `${Math.round(clamped * 100)}%`;
    }

    const nextIdx = Math.min(
      CHAPTERS.length - 1,
      Math.floor(clamped * CHAPTERS.length * 0.999),
    );
    setActiveIdx((prev) => (prev === nextIdx ? prev : nextIdx));
  }, []);

  const stopAutoPlay = useCallback(() => {
    if (autoPlayRef.current) {
      autoPlayRef.current = false;
      setAutoPlay(false);
    }
  }, []);

  const toggleAutoPlay = useCallback(() => {
    setAutoPlay((prev) => {
      const next = !prev;
      if (next && progressRef.current >= 0.995 && scrollBoxRef.current) {
        scrollBoxRef.current.scrollTop = 0;
        syncVisualProgress(0);
      }
      autoPlayRef.current = next;
      return next;
    });
  }, [syncVisualProgress]);

  // Tu dong cuon muot 24s khong xung dot voi su kien wheel/touch cua nguoi dung
  useEffect(() => {
    if (!autoPlay) return;
    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const box = scrollBoxRef.current;
      if (!box || !autoPlayRef.current) return;

      const dt = Math.min(now - last, 80);
      last = now;

      const maxScroll = Math.max(1, box.scrollHeight - box.clientHeight);
      const nextP = Math.min(1, progressRef.current + dt / AUTO_TOUR_DURATION_MS);

      box.scrollTop = nextP * maxScroll;
      syncVisualProgress(nextP);

      if (nextP < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        autoPlayRef.current = false;
        setAutoPlay(false);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoPlay, syncVisualProgress]);

  const handleScroll = useCallback(() => {
    const box = scrollBoxRef.current;
    if (!box) return;
    const maxScroll = Math.max(1, box.scrollHeight - box.clientHeight);
    syncVisualProgress(box.scrollTop / maxScroll);
  }, [syncVisualProgress]);

  const scrollToChapter = useCallback(
    (idx: number) => {
      const box = scrollBoxRef.current;
      if (!box) return;
      stopAutoPlay();
      const maxScroll = Math.max(1, box.scrollHeight - box.clientHeight);
      const targetP = idx / (CHAPTERS.length - 1);
      box.scrollTo({
        top: targetP * maxScroll,
        behavior: 'smooth',
      });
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
      } else if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        stopAutoPlay();
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        stopAutoPlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onComplete, stopAutoPlay, toggleAutoPlay]);

  const chapter = CHAPTERS[activeIdx];
  const isCentered = chapter.align === 'center';

  return (
    <div
      ref={scrollBoxRef}
      onScroll={handleScroll}
      onWheel={stopAutoPlay}
      onTouchStart={stopAutoPlay}
      onPointerDown={(e) => {
        if (e.target === scrollBoxRef.current) {
          stopAutoPlay();
        }
      }}
      className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden custom-scrollbar bg-background"
    >
      {/* Duong ray cuon ao 500vh kieu Oryzo.ai */}
      <div className="relative h-[500vh] w-full">
        {/* Sticky WebGL & Storyboard Viewport */}
        <div className="sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden p-3 sm:p-8">
          {/* Layer 3D camera cuon truc Z */}
          <div className="absolute inset-0 -z-10">
            <OryzoScrollStage progressRef={progressRef} />
          </div>

          {/* Top Editorial HUD Bar */}
          <header className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 rounded-2xl glass-panel px-3.5 py-2">
              <div className="accent-gradient accent-glow flex h-8 w-8 items-center justify-center rounded-xl text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-sm font-bold tracking-tight">
                  PULSECHAT // 01
                </div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  Cuộn để điều khiển 3D
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl glass-panel px-3 py-2">
              <div className="hidden sm:flex items-center gap-1.5 pr-2.5 border-r border-border/60">
                {THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAccentTheme(t.id)}
                    title={`Đổi màu ${t.label}`}
                    className={cn(
                      'h-4 w-4 rounded-full transition-transform cursor-pointer',
                      accentTheme === t.id
                        ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-background'
                        : 'opacity-70 hover:opacity-100',
                    )}
                    style={{
                      background: `linear-gradient(135deg, ${t.primaryHex}, ${t.secondaryHex})`,
                    }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={toggleAutoPlay}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
              >
                {autoPlay ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-primary" />
                    Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-primary" />
                    Tự cuộn 24s
                  </>
                )}
              </button>

              <span
                ref={pctLabelRef}
                className="rounded-lg bg-secondary/80 px-2 py-1 font-mono text-xs font-bold text-primary min-w-[44px] text-center"
              >
                0%
              </span>

              <Button
                size="sm"
                onClick={onComplete}
                className="h-8 gap-1.5 rounded-xl px-3.5"
              >
                Mở PulseChat
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </header>

          {/* Editorial 3D-to-2D Storyboard Overlay (dat lech khong che khoi 3D) */}
          <main
            className={cn(
              'relative z-10 mx-auto flex w-full max-w-6xl flex-1 pointer-events-none py-3 sm:py-6',
              isCentered ? 'items-end pb-2 sm:pb-6' : 'items-end md:items-center',
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={chapter.code}
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.985 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                className={cn(
                  'w-full flex',
                  isCentered
                    ? 'justify-center'
                    : chapter.align === 'left'
                      ? 'justify-center md:justify-start'
                      : 'justify-center md:justify-end',
                )}
              >
                <div
                  className={cn(
                    'pointer-events-auto rounded-3xl glass-panel-strong p-5 sm:p-7 space-y-4 border border-border/70',
                    isCentered ? 'max-w-2xl text-center' : 'max-w-lg text-left',
                  )}
                >
                  <div
                    className={cn(
                      'flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-primary',
                      isCentered && 'justify-center',
                    )}
                  >
                    <span>{chapter.code}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className="text-muted-foreground">{chapter.tag}</span>
                  </div>

                  <h1 className="font-display text-xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                    {chapter.title}
                  </h1>

                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {chapter.subtitle}
                  </p>

                  {/* Micro Architectural Spec Grid kieu Oryzo */}
                  <div className="grid grid-cols-3 gap-2 border-t border-b border-border/60 py-2.5">
                    {chapter.specs.map((sp, idx) => {
                      const Icon = chapter.icons[idx] ?? Sparkles;
                      return (
                        <div key={sp.label} className="space-y-0.5">
                          <div
                            className={cn(
                              'flex items-center gap-1 font-mono text-[10px] tracking-wider text-muted-foreground',
                              isCentered && 'justify-center',
                            )}
                          >
                            <Icon className="h-3 w-3 text-primary shrink-0" />
                            <span className="truncate">{sp.label}</span>
                          </div>
                          <div className="font-mono text-[11px] sm:text-xs font-bold text-foreground truncate">
                            {sp.value}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className={cn(
                      'flex flex-wrap items-center gap-3 pt-0.5',
                      isCentered ? 'justify-center' : 'justify-between',
                    )}
                  >
                    {activeIdx < CHAPTERS.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => scrollToChapter(activeIdx + 1)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5 animate-bounce text-primary" />
                        Cuộn xuống chặng tiếp theo
                      </button>
                    ) : (
                      <Button
                        size="lg"
                        onClick={onComplete}
                        className="gap-2 rounded-xl px-6"
                      >
                        Vào ngay PulseChat
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    )}

                    {activeIdx < CHAPTERS.length - 1 ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={onComplete}
                        className="rounded-xl"
                      >
                        Vào App ngay →
                      </Button>
                    ) : null}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Bottom Precision Scroll Scrubber */}
          <footer className="relative z-10 mx-auto w-full max-w-4xl space-y-2">
            <div className="h-1 w-full overflow-hidden rounded-full bg-secondary/80">
              <div
                ref={barFillRef}
                className="accent-gradient h-full w-full origin-left"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>

            <div className="flex overflow-x-auto sm:grid sm:grid-cols-5 gap-1.5 sm:gap-2 pb-0.5 custom-scrollbar">
              {CHAPTERS.map((c, idx) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => scrollToChapter(idx)}
                  className={cn(
                    'shrink-0 rounded-lg px-2.5 py-1 text-left font-mono text-[10px] tracking-wider transition-colors cursor-pointer sm:truncate',
                    idx === activeIdx
                      ? 'bg-primary/20 text-primary font-bold'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  {c.code}
                </button>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
