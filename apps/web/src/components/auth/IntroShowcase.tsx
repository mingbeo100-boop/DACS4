import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  Bot,
  Box,
  CheckCheck,
  Compass,
  Gamepad2,
  Layers,
  Mic,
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
import { IntroVisualStage, type IntroVisualKind } from './IntroVisualStage';

const AUTO_TOUR_DURATION_MS = 36_000;

interface DirectionalVector {
  x: number;
  y: number;
  rotate?: number;
  scale?: number;
}

interface ChapterSpec {
  code: string;
  directionLabel: string;
  textSide: 'left' | 'right';
  visualKind: IntroVisualKind;
  accentGradient: string;
  badgeClass: string;
  tag: string;
  title: string;
  subtitle: string;
  specs: Array<{ label: string; value: string }>;
  icons: React.FC<{ className?: string }>[];
  textEnter: DirectionalVector;
  textExit: DirectionalVector;
  visualEnter: DirectionalVector;
  visualExit: DirectionalVector;
}

const CHAPTERS: ChapterSpec[] = [
  {
    code: '01 / 06',
    directionLabel: '↗ Tiến sâu trực diện',
    textSide: 'left',
    visualKind: 'hero',
    accentGradient: 'linear-gradient(135deg, #6366f1, #06b6d4, #ec4899)',
    badgeClass: 'bg-indigo-500/20 text-cyan-200 border-cyan-400/40',
    tag: 'PULSECHAT · THẾ HỆ MỚI',
    title: 'Nhắn tin Thời gian thực rực rỡ sắc màu & Đồ họa 3D',
    subtitle:
      'Cuộn chuột từ từ hoặc để Tự trình diễn 36s để ngắm từng góc máy quay chuyển hướng qua 6 không gian màu sắc và giao diện chat trực quan.',
    specs: [
      { label: 'TỐC ĐỘ', value: '0MS OPTIMISTIC' },
      { label: 'ĐỒ HỌA', value: 'THREE.JS ĐA SẮC' },
      { label: 'CHẤT LƯỢNG', value: '60FPS MƯỢT MÀ' },
    ],
    icons: [Sparkles, Layers, ShieldCheck],
    textEnter: { x: 0, y: 56, scale: 0.96 },
    textExit: { x: 0, y: -44, scale: 0.96 },
    visualEnter: { x: 0, y: 72, scale: 0.88 },
    visualExit: { x: 0, y: -56, scale: 0.92 },
  },
  {
    code: '02 / 06',
    directionLabel: '← Quét Phải → Trái',
    textSide: 'right',
    visualKind: 'realtime',
    accentGradient: 'linear-gradient(135deg, #2563eb, #14b8a6, #38bdf8)',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    tag: 'TRUYỀN TIN CHUẨN ZALO',
    title: 'Gửi tức thì 0ms · 4 Trạng thái & Ảnh HD sắc nét',
    subtitle:
      'Bong bóng chat xuất hiện ngay khi bấm Enter, đồng bộ Đang gửi → Đã gửi → Đã nhận → Đã xem qua Socket ACK và nén ảnh WebP bằng Sharp.',
    specs: [
      { label: 'PHÂN TRANG', value: 'CURSOR 30 TIN' },
      { label: 'TÌM KIẾM', value: 'KHÔNG DẤU TIẾNG VIỆT' },
      { label: 'CHỐNG MẤT', value: 'TỰ SYNC KHI NỐI MẠNG' },
    ],
    icons: [CheckCheck, Zap, Box],
    textEnter: { x: 96, y: 0 },
    textExit: { x: -84, y: 0 },
    visualEnter: { x: -96, y: 12, rotate: -2 },
    visualExit: { x: 84, y: -12, rotate: 2 },
  },
  {
    code: '03 / 06',
    directionLabel: '↓ Bổ nhào Trên → Xuống',
    textSide: 'left',
    visualKind: 'voice-poll',
    accentGradient: 'linear-gradient(135deg, #10b981, #f59e0b, #0ea5e9)',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    tag: 'TƯƠNG TÁC NHÓM ĐA PHƯƠNG TIỆN',
    title: 'Voice Note Sóng âm 2x & Bình chọn nhóm trực tiếp',
    subtitle:
      'Thu âm lời nhắn ngay trên trình duyệt với thanh sóng âm live và tua tốc độ 1x–2x, kết hợp khảo sát bình chọn nhóm nhảy phần trăm tức thì.',
    specs: [
      { label: 'GHI ÂM', value: 'SÓNG ÂM LIVE 2X' },
      { label: 'KHẢO SÁT', value: 'VOTE REALTIME' },
      { label: 'CODE BLOCK', value: 'COPY 1 CHẠM' },
    ],
    icons: [Mic, Layers, Zap],
    textEnter: { x: 0, y: -76 },
    textExit: { x: 0, y: 68 },
    visualEnter: { x: 0, y: 76, scale: 0.92 },
    visualExit: { x: 0, y: -68, scale: 0.92 },
  },
  {
    code: '04 / 06',
    directionLabel: '→ Đảo chiều Trái → Phải',
    textSide: 'right',
    visualKind: 'video-ai',
    accentGradient: 'linear-gradient(135deg, #f97316, #f43f5e, #8b5cf6)',
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    tag: 'KẾT NỐI & TRÍ TUỆ NHÂN TẠO',
    title: 'Video Call WebRTC Chia sẻ màn hình & Trợ lý PulseAI',
    subtitle:
      'Gọi thoại & Video 1-1 qua Socket Signaling, chia sẻ slide thuyết trình trực tiếp, cùng PulseAI tóm tắt cuộc trò chuyện và gợi ý 3 câu trả lời nhanh.',
    specs: [
      { label: 'CUỘC GỌI', value: 'WEBRTC HD + SHARE' },
      { label: 'PULSEAI', value: 'TÓM TẮT HỘI THOẠI' },
      { label: 'BẢO MẬT', value: 'JWT + RATE LIMIT' },
    ],
    icons: [Video, Bot, ShieldCheck],
    textEnter: { x: -96, y: 0 },
    textExit: { x: 84, y: 0 },
    visualEnter: { x: 96, y: -12, rotate: 2 },
    visualExit: { x: -84, y: 12, rotate: -2 },
  },
  {
    code: '05 / 06',
    directionLabel: '⤴ Xoắn ốc Dưới → Lên',
    textSide: 'left',
    visualKind: 'fun-games',
    accentGradient: 'linear-gradient(135deg, #d946ef, #eab308, #06b6d4)',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
    tag: 'TRẢI NGHIỆM VUI NHỘN 60FPS',
    title: 'Chọc nhẹ rung màn hình, Bão Emoji & Kéo-Búa-Bao bí mật',
    subtitle:
      'Gửi từ khóa lễ hội để bắn pháo hoa 60fps, thả bão Emoji toàn khung hình, tung xúc xắc và đấu Kéo-Búa-Bao khóa nước đi chống gian lận.',
    specs: [
      { label: 'MINI-GAME', value: 'RPS + XÚC XẮC' },
      { label: 'HIỆU ỨNG', value: 'CHỌC RUNG + PHÁO HOA' },
      { label: 'CHỮ ĐẸP', value: 'NHẢY · CẦU VỒNG' },
    ],
    icons: [Gamepad2, Sparkles, Zap],
    textEnter: { x: -64, y: 56, rotate: -1.5 },
    textExit: { x: 56, y: -44, rotate: 1.5 },
    visualEnter: { x: 64, y: -56, rotate: 1.5 },
    visualExit: { x: -56, y: 44, rotate: -1.5 },
  },
  {
    code: '06 / 06',
    directionLabel: '✦ Thu toàn cảnh Panorama',
    textSide: 'left',
    visualKind: 'collage',
    accentGradient: 'linear-gradient(135deg, #6366f1, #10b981, #f59e0b, #ec4899)',
    badgeClass: 'bg-violet-500/25 text-white border-white/30',
    tag: 'PULSECHAT DACS4 · SẴN SÀNG',
    title: '5 Tài khoản Demo, 135+ Tin nhắn & Kho Vault đang chờ bạn',
    subtitle:
      'Chọn sẵn Minh, Linh, Khoa, Trang hoặc Nam (mật khẩu 123456), tùy biến 4 bảng màu rực rỡ và phím tắt Ctrl+K — bước vào trải nghiệm ngay!',
    specs: [
      { label: 'TÀI KHOẢN', value: '5 DEMO CÓ SẴN' },
      { label: 'LỊCH SỬ', value: '135+ TIN THỰC TẾ' },
      { label: 'PHÍM TẮT', value: 'CTRL + K NHANH' },
    ],
    icons: [Sparkles, CheckCheck, Box],
    textEnter: { x: 0, y: 42, scale: 0.94 },
    textExit: { x: 0, y: -32, scale: 0.96 },
    visualEnter: { x: 0, y: 48, scale: 0.9 },
    visualExit: { x: 0, y: -32, scale: 0.95 },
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

  // Tu dong trinh dien cuon muot 36s, dung ngay neu nguoi dung cuon chuot hoac cham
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

  const chapter = CHAPTERS[activeIdx];
  const isTextRight = chapter.textSide === 'right';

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
      className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden custom-scrollbar bg-slate-950 text-white"
    >
      {/* Duong ray cuon dai 750vh (~36s tu trinh dien) de thuong thuc tung goc may 3D */}
      <div className="relative h-[750vh] w-full">
        {/* Khung nhin Sticky WebGL + Storyboard */}
        <div className="sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden p-3 sm:p-6 lg:p-8">
          {/* Layer 3D da sac & chuyen huong da chieu */}
          <div className="absolute inset-0 -z-10">
            <OryzoScrollStage progressRef={progressRef} />
          </div>

          {/* Top Editorial HUD */}
          <header className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/20 bg-slate-950/80 px-3.5 py-2 backdrop-blur-xl shadow-lg">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-md"
                style={{ background: chapter.accentGradient }}
              >
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-sm font-bold tracking-tight text-white">
                  PULSECHAT // SHOWCASE
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-cyan-300">
                  <Compass className="h-3 w-3" />
                  <span>{chapter.directionLabel}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-white/20 bg-slate-950/80 px-3 py-2 backdrop-blur-xl shadow-lg">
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
                    Tự cuộn 36s
                  </>
                )}
              </button>

              <span
                ref={pctLabelRef}
                className="rounded-lg bg-white/10 px-2 py-1 font-mono text-xs font-bold text-cyan-200 min-w-[44px] text-center"
              >
                0%
              </span>

              <Button
                size="sm"
                onClick={onComplete}
                className="h-8 gap-1.5 rounded-xl px-3.5 bg-white text-slate-950 hover:bg-cyan-100 font-bold"
              >
                Mở PulseChat
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </header>

          {/* Main 2-Column Asymmetric Editorial Grid (Chu ro rang + Hinh chat sac mau) */}
          <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 items-center pointer-events-none py-2 sm:py-3">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={chapter.code}
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                className={cn(
                  'grid w-full grid-cols-1 lg:grid-cols-12 items-center gap-3 sm:gap-5 lg:gap-6',
                )}
              >
                {/* Khoi Van ban ro net */}
                <motion.div
                  initial={{
                    opacity: 0,
                    x: chapter.textEnter.x,
                    y: chapter.textEnter.y,
                    rotate: chapter.textEnter.rotate ?? 0,
                    scale: chapter.textEnter.scale ?? 1,
                  }}
                  animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    x: chapter.textExit.x,
                    y: chapter.textExit.y,
                    rotate: chapter.textExit.rotate ?? 0,
                    scale: chapter.textExit.scale ?? 1,
                  }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  className={cn(
                    'pointer-events-auto relative overflow-hidden rounded-3xl border border-white/20 bg-slate-950/90 p-5 sm:p-7 shadow-2xl backdrop-blur-2xl lg:col-span-6 space-y-4',
                    isTextRight ? 'lg:order-2' : 'lg:order-1',
                  )}
                >
                  <div
                    className="absolute left-0 top-0 h-1.5 w-full"
                    style={{ background: chapter.accentGradient }}
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider',
                        chapter.badgeClass,
                      )}
                    >
                      {chapter.code}
                    </span>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-300">
                      {chapter.tag}
                    </span>
                  </div>

                  <h1 className="font-display text-xl sm:text-3xl lg:text-[32px] font-extrabold tracking-tight leading-[1.2] text-white">
                    {chapter.title}
                  </h1>

                  <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed">
                    {chapter.subtitle}
                  </p>

                  {/* Bang thong so ky thuat ro net */}
                  <div className="grid grid-cols-3 gap-2.5 border-t border-b border-white/15 py-3">
                    {chapter.specs.map((sp, idx) => {
                      const Icon = chapter.icons[idx] ?? Sparkles;
                      return (
                        <div key={sp.label} className="space-y-1">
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

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                    {activeIdx < CHAPTERS.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => scrollToChapter(activeIdx + 1)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5 animate-bounce text-cyan-300" />
                        Cuộn tiếp ({chapter.directionLabel.split(' ')[0]} Chặng{' '}
                        {activeIdx + 2})
                      </button>
                    ) : (
                      <Button
                        size="lg"
                        onClick={onComplete}
                        className="gap-2 rounded-xl px-6 font-bold text-white shadow-lg"
                        style={{ background: chapter.accentGradient }}
                      >
                        Vào ngay PulseChat
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    )}

                    {activeIdx < CHAPTERS.length - 1 ? (
                      <Button
                        size="sm"
                        onClick={onComplete}
                        className="rounded-xl font-bold text-white border border-white/25"
                        style={{ background: chapter.accentGradient }}
                      >
                        Vào App ngay →
                      </Button>
                    ) : null}
                  </div>
                </motion.div>

                {/* Khoi Hinh anh Chat Da Sac */}
                <motion.div
                  initial={{
                    opacity: 0,
                    x: chapter.visualEnter.x,
                    y: chapter.visualEnter.y,
                    rotate: chapter.visualEnter.rotate ?? 0,
                    scale: chapter.visualEnter.scale ?? 1,
                  }}
                  animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    x: chapter.visualExit.x,
                    y: chapter.visualExit.y,
                    rotate: chapter.visualExit.rotate ?? 0,
                    scale: chapter.visualExit.scale ?? 1,
                  }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  className={cn(
                    'pointer-events-auto lg:col-span-6',
                    isTextRight ? 'lg:order-1' : 'lg:order-2',
                  )}
                >
                  <IntroVisualStage
                    kind={chapter.visualKind}
                    accentGradient={chapter.accentGradient}
                  />
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Bottom Precision Scroll Scrubber */}
          <footer className="relative z-10 mx-auto w-full max-w-5xl space-y-2 rounded-2xl border border-white/15 bg-slate-950/80 p-2.5 backdrop-blur-xl">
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

            <div className="flex overflow-x-auto sm:grid sm:grid-cols-6 gap-1.5 pb-0.5 custom-scrollbar">
              {CHAPTERS.map((c, idx) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => scrollToChapter(idx)}
                  className={cn(
                    'shrink-0 rounded-xl px-2.5 py-1.5 text-left font-mono text-[10px] tracking-wider transition-all cursor-pointer sm:truncate',
                    idx === activeIdx
                      ? 'bg-white/20 text-white font-bold shadow-sm border border-white/25'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white',
                  )}
                >
                  <div className="truncate">{c.code} · {c.tag.split(' ')[0]}</div>
                </button>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
};
