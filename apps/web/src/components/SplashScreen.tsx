import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

export const SPLASH_SESSION_KEY = 'peek:splash-seen';

export interface SplashScreenProps {
  onComplete: () => void;
  onPhaseDissolve?: () => void;
  quickMode?: boolean;
}

const EASE_SHARP: [number, number, number, number] = [0.16, 1, 0.3, 1];

const BOOT_SEQUENCE = [
  'MOUNTING CLIENT RUNTIME...',
  'INITIALIZING PEEK ENGINE...',
  'WAKING UP PEEK AI AGENTS (5/5)...',
  'SYNCING SOCKET & SPATIAL WORKSPACE...',
  'LAUNCHING PEEK...',
];

// Inline SVG film grain (<3% opacity) de tranh phang li ma khong can request mang
const FILM_GRAIN_BG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  onPhaseDissolve,
  quickMode = false,
}) => {
  const [stage, setStage] = useState<'logo' | 'expand' | 'sweep' | 'exit'>('logo');
  const [bootIdx, setBootIdx] = useState(0);
  const [engineReady, setEngineReady] = useState(false);
  const [canSkip, setCanSkip] = useState(false);

  const exitedRef = useRef(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onDissolveRef = useRef(onPhaseDissolve);

  onCompleteRef.current = onComplete;
  onDissolveRef.current = onPhaseDissolve;

  const finishSplash = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // Bo qua neu browser chan sessionStorage
    }
    onCompleteRef.current();
  }, []);

  const triggerExit = useCallback(
    (exitDurationMs = 520) => {
      if (exitedRef.current) return;
      exitedRef.current = true;
      setStage('exit');
      onDissolveRef.current?.();
      window.setTimeout(finishSplash, exitDurationMs);
    },
    [finishSplash],
  );

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setStage('sweep');
      setBootIdx(BOOT_SEQUENCE.length - 1);
      setEngineReady(true);
      setCanSkip(true);
      const t1 = window.setTimeout(() => triggerExit(180), 320);
      return () => window.clearTimeout(t1);
    }

    const scale = quickMode ? 0.68 : 1;
    const tExpand = Math.round(600 * scale);
    const tSweep = Math.round(1500 * scale);
    const tBoot2 = Math.round(1850 * scale);
    const tBoot3 = Math.round(2250 * scale);
    const tBoot4 = Math.round(2650 * scale);
    const tReady = Math.round(2800 * scale);
    const tExit = Math.round(3200 * scale);
    const tSkip = quickMode ? 550 : 1000;

    const timers = [
      window.setTimeout(() => setStage('expand'), tExpand),
      window.setTimeout(() => setCanSkip(true), tSkip),
      window.setTimeout(() => {
        setStage((prev) => (prev === 'exit' ? prev : 'sweep'));
        setBootIdx(1);
      }, tSweep),
      window.setTimeout(() => setBootIdx(2), tBoot2),
      window.setTimeout(() => setBootIdx(3), tBoot3),
      window.setTimeout(() => setBootIdx(4), tBoot4),
      window.setTimeout(() => setEngineReady(true), tReady),
      window.setTimeout(() => triggerExit(520), tExit),
    ];

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [quickMode, triggerExit]);

  useEffect(() => {
    if (!canSkip) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        triggerExit(380);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [canSkip, triggerExit]);

  const isExpanded = stage === 'expand' || stage === 'sweep' || stage === 'exit';
  const isSweep = stage === 'sweep' || stage === 'exit';
  const isExiting = stage === 'exit';
  const progressDurationSec = quickMode ? 1.95 : 2.85;

  return (
    <motion.div
      role="presentation"
      aria-label="Màn hình khởi động Peek"
      onClick={() => {
        if (canSkip) triggerExit(380);
      }}
      initial={{ opacity: 1, scale: 1 }}
      animate={
        isExiting
          ? { opacity: 0, scale: 1.06 }
          : { opacity: 1, scale: 1 }
      }
      transition={{ duration: 0.52, ease: EASE_SHARP }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0B0C10] text-[#F8FAFC] select-none ${
        isExiting
          ? 'pointer-events-none'
          : canSkip
            ? 'cursor-pointer'
            : 'cursor-default'
      }`}
    >
      {/* Luoi ky thuat HUD mo */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(248,250,252,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(248,250,252,0.16) 1px, transparent 1px), radial-gradient(rgba(248,250,252,0.4) 1px, transparent 1px)',
          backgroundSize: '64px 64px, 64px 64px, 16px 16px',
        }}
      />

      {/* Anh sang nen radial nhe trung tam phong cach Riot Client */}
      <motion.div
        initial={{ opacity: 0.28, scale: 0.78 }}
        animate={
          isExiting
            ? { opacity: 0, scale: 1.35 }
            : isExpanded
              ? { opacity: 0.92, scale: 1.08 }
              : { opacity: 0.55, scale: 0.9 }
        }
        transition={{ duration: 1.1, ease: EASE_SHARP }}
        className="pointer-events-none absolute h-[420px] w-[700px] rounded-full blur-[125px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(225, 29, 72, 0.22) 0%, rgba(209, 54, 57, 0.11) 46%, transparent 78%)',
        }}
      />

      {/* Lop hat nhieu film grain SVG (~3% opacity) */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03] mix-blend-overlay"
        style={{ backgroundImage: FILM_GRAIN_BG }}
      />

      {/* Vien vignette toi xung quanh */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 42%, rgba(5, 6, 9, 0.86) 100%)',
        }}
      />

      {/* Khung trung tam: luc dau gon quanh logo & chu nho, sau mo rong khung thanh PEEK to */}
      <div className="relative z-10 flex w-full max-w-[820px] flex-col items-center px-5">
        <motion.div
          initial={{
            width: 'clamp(176px, 44vw, 210px)',
            paddingTop: '18px',
            paddingBottom: '18px',
            borderColor: 'rgba(225, 29, 72, 0.42)',
            backgroundColor: 'rgba(17, 19, 27, 0.65)',
          }}
          animate={
            isExpanded
              ? {
                  width: 'min(740px, 92vw)',
                  paddingTop: '28px',
                  paddingBottom: '30px',
                  borderColor: 'rgba(248, 250, 252, 0.14)',
                  backgroundColor: 'rgba(13, 15, 22, 0.55)',
                }
              : {
                  width: 'clamp(176px, 44vw, 210px)',
                  paddingTop: '18px',
                  paddingBottom: '18px',
                  borderColor: 'rgba(225, 29, 72, 0.42)',
                  backgroundColor: 'rgba(17, 19, 27, 0.65)',
                }
          }
          transition={{ duration: quickMode ? 0.58 : 0.86, ease: EASE_SHARP }}
          className="relative flex flex-col items-center justify-center overflow-hidden border backdrop-blur-md"
        >
          {/* 4 goc khung tactical HUD co gian theo khung */}
          <span className="pointer-events-none absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#E11D48]" />
          <span className="pointer-events-none absolute right-0 top-0 h-3 w-3 border-r-2 border-t-2 border-[#E11D48]" />
          <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-[#E11D48]" />
          <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#E11D48]" />

          {/* Giai doan 1 (0.0s - 0.6s): Logo SVG hinh hoc ve net stroke-dashoffset roi fill dut khoat */}
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 64 64"
              className="h-11 w-11 sm:h-12 sm:w-12"
              fill="none"
              aria-hidden="true"
            >
              {/* Khung kim cuong / con mat Peek */}
              <motion.path
                d="M32 6 L58 24 L48 56 L16 56 L6 24 Z"
                stroke="#E11D48"
                strokeWidth="2.5"
                strokeLinejoin="miter"
                strokeDasharray={170}
                initial={{ strokeDashoffset: 170, opacity: 0.45 }}
                animate={{ strokeDashoffset: 0, opacity: 1 }}
                transition={{ duration: quickMode ? 0.34 : 0.48, ease: EASE_SHARP }}
              />
              <motion.path
                d="M32 13 L50 26 L43 50 L21 50 L14 26 Z"
                fill="#E11D48"
                initial={{ opacity: 0, scale: 0.72 }}
                animate={{ opacity: 0.16, scale: 1 }}
                transition={{
                  delay: quickMode ? 0.22 : 0.32,
                  duration: 0.25,
                  ease: EASE_SHARP,
                }}
              />
              <motion.path
                d="M20 32 L32 21 L44 32 L32 43 Z"
                stroke="#F8FAFC"
                strokeWidth="2.6"
                strokeDasharray={70}
                initial={{ strokeDashoffset: 70, fillOpacity: 0 }}
                animate={{ strokeDashoffset: 0, fillOpacity: 1 }}
                fill="#F8FAFC"
                transition={{
                  strokeDashoffset: {
                    delay: quickMode ? 0.1 : 0.14,
                    duration: quickMode ? 0.3 : 0.4,
                    ease: EASE_SHARP,
                  },
                  fillOpacity: {
                    delay: quickMode ? 0.3 : 0.42,
                    duration: 0.2,
                    ease: EASE_SHARP,
                  },
                }}
              />
              <motion.circle
                cx="32"
                cy="32"
                r="3.6"
                fill="#E11D48"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{
                  delay: quickMode ? 0.34 : 0.48,
                  duration: 0.2,
                  ease: EASE_SHARP,
                }}
              />
            </svg>

            {/* Nhan chu nho luc moi mo truoc khi khung bung rong thanh PEEK to */}
            {!isExpanded ? (
              <motion.span
                initial={{ opacity: 0, letterSpacing: '0.28em' }}
                animate={{ opacity: 1, letterSpacing: '0.22em' }}
                transition={{ delay: 0.18, duration: 0.3, ease: EASE_SHARP }}
                className="font-riot text-xl font-bold uppercase text-[#F8FAFC]"
              >
                PEEK
              </motion.span>
            ) : null}
          </div>

          {/* Giai doan 2 (0.6s - 1.5s): Mo rong khung -> tach 2 tang PEEK STUDIO ENGINE & chu PEEK khong lo */}
          <motion.div
            initial={false}
            animate={
              isExpanded
                ? { height: 'auto', opacity: 1, marginTop: 14 }
                : { height: 0, opacity: 0, marginTop: 0 }
            }
            transition={{ duration: quickMode ? 0.56 : 0.82, ease: EASE_SHARP }}
            className="flex w-full flex-col items-center overflow-hidden"
          >
            {/* Tang tren: chu nho geometric */}
            <div className="overflow-hidden">
              <motion.p
                initial={{ y: '115%', opacity: 0 }}
                animate={isExpanded ? { y: '0%', opacity: 0.72 } : { y: '115%', opacity: 0 }}
                transition={{
                  delay: quickMode ? 0.05 : 0.08,
                  duration: quickMode ? 0.4 : 0.58,
                  ease: EASE_SHARP,
                }}
                className="font-grotesk text-[11px] sm:text-xs font-semibold tracking-[0.42em] text-[#F8FAFC]/80 uppercase pl-[0.42em]"
              >
                PEEK STUDIO ENGINE
              </motion.p>
            </div>

            {/* Tang duoi: chu PEEK to khong lo truot tu clip-path & thu gon letter-spacing 0.35em -> 0.15em */}
            <div className="relative mt-1 overflow-hidden px-4">
              <motion.h1
                initial={{
                  y: '110%',
                  clipPath: 'inset(100% 0% 0% 0%)',
                  letterSpacing: '0.35em',
                  opacity: 0.2,
                }}
                animate={
                  isExpanded
                    ? {
                        y: '0%',
                        clipPath: 'inset(0% 0% 0% 0%)',
                        letterSpacing: '0.15em',
                        opacity: 1,
                      }
                    : {
                        y: '110%',
                        clipPath: 'inset(100% 0% 0% 0%)',
                        letterSpacing: '0.35em',
                        opacity: 0.2,
                      }
                }
                transition={{
                  delay: quickMode ? 0.06 : 0.1,
                  duration: quickMode ? 0.58 : 0.85,
                  ease: EASE_SHARP,
                }}
                className="relative font-riot font-extrabold uppercase leading-[0.88] text-[#F8FAFC] whitespace-nowrap pl-[0.15em]"
                style={{ fontSize: 'clamp(4.8rem, 16vw, 11.25rem)' }}
              >
                PEEK

                {/* Giai doan 3: Vet sang cheo shimmer clip dung theo tung net chu PEEK, luot 1 lan duy nhat */}
                {isSweep ? (
                  <motion.span
                    aria-hidden="true"
                    initial={{ backgroundPosition: '150% 0%' }}
                    animate={{ backgroundPosition: '-60% 0%' }}
                    transition={{ duration: quickMode ? 0.65 : 0.95, ease: EASE_SHARP }}
                    className="pointer-events-none absolute inset-0 select-none bg-clip-text text-transparent pl-[0.15em]"
                    style={{
                      backgroundImage:
                        'linear-gradient(110deg, transparent 34%, rgba(255,255,255,0.95) 48%, rgba(225,29,72,0.88) 54%, transparent 66%)',
                      backgroundSize: '260% 100%',
                    }}
                  >
                    PEEK
                  </motion.span>
                ) : null}
              </motion.h1>
            </div>

            {/* Nhan phu PEEK CLIENT */}
            <motion.div
              initial={{ opacity: 0, scaleX: 0.6 }}
              animate={isExpanded ? { opacity: 1, scaleX: 1 } : { opacity: 0, scaleX: 0.6 }}
              transition={{ delay: quickMode ? 0.24 : 0.36, duration: 0.45, ease: EASE_SHARP }}
              className="mt-2.5 flex items-center gap-3"
            >
              <span className="h-[1px] w-7 bg-[#E11D48]" />
              <span className="font-mono text-[10px] sm:text-[11px] font-semibold tracking-[0.34em] text-[#E11D48] uppercase pl-[0.34em]">
                PEEK CLIENT
              </span>
              <span className="h-[1px] w-7 bg-[#E11D48]" />
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Dong log he thong tuan tu kieu client dang nap that */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: isExpanded ? 1 : 0 }}
          transition={{ duration: 0.35 }}
          className="mt-6 flex h-6 items-center justify-center font-mono text-[11px] sm:text-xs tracking-[0.22em] text-[#F8FAFC]/70 uppercase"
        >
          <span className="mr-2 text-[#E11D48]">&gt;</span>
          <span>{BOOT_SEQUENCE[bootIdx]}</span>
        </motion.div>

        {/* Goi y bo qua sau 1 giay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: canSkip && !isExiting ? 0.46 : 0 }}
          transition={{ duration: 0.35 }}
          className="mt-2.5 font-mono text-[10px] tracking-[0.22em] text-[#F8FAFC]/60 uppercase"
        >
          NHẤN SPACE HOẶC CLICK ĐỂ BỎ QUA
        </motion.div>
      </div>

      {/* Goc duoi trai: Phien ban he thong */}
      <div className="pointer-events-none fixed bottom-4 left-5 sm:left-8 font-mono text-[10px] sm:text-[11px] tracking-[0.18em] text-[#F8FAFC] opacity-40 uppercase">
        BUILD 1.0.0 // CLIENT RUNTIME
      </div>

      {/* Goc duoi phai: Trang thai ket noi engine */}
      <div className="pointer-events-none fixed bottom-4 right-5 sm:right-8 flex items-center gap-2 font-mono text-[10px] sm:text-[11px] tracking-[0.18em] uppercase">
        <span className="relative flex h-2.5 w-2.5 items-center justify-center">
          <span
            className={`absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${
              engineReady ? 'bg-emerald-400' : 'bg-[#E11D48]'
            }`}
          />
          <span
            className={`relative inline-flex h-2 w-2 rounded-full transition-colors duration-300 ${
              engineReady
                ? 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]'
                : 'bg-[#E11D48] shadow-[0_0_10px_rgba(225,29,72,0.9)]'
            }`}
          />
        </span>
        <span className={engineReady ? 'text-emerald-300/90' : 'text-[#F8FAFC]/65'}>
          {engineReady ? 'LOCAL ENGINE READY' : 'BOOTING ENGINE'}
        </span>
      </div>

      {/* Canh duoi cung: Thanh progress bar 2px chay khong deu (khung nhe o 75% roi vot 100%) + phat sang o dau */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-[2px] bg-white/10">
        <motion.div
          initial={{ width: '0%' }}
          animate={{ width: ['0%', '48%', '74%', '76%', '100%'] }}
          transition={{
            duration: progressDurationSec,
            times: [0, 0.24, 0.56, 0.74, 1],
            ease: EASE_SHARP,
          }}
          className="relative h-full bg-gradient-to-r from-[#D13639] via-[#E11D48] to-[#F8FAFC]"
        >
          <span
            aria-hidden="true"
            className="absolute right-0 top-1/2 h-2 w-4 -translate-y-1/2 rounded-full bg-[#F8FAFC]"
            style={{
              boxShadow:
                '0 0 12px 2px #E11D48, 0 0 22px 4px rgba(209, 54, 57, 0.75)',
            }}
          />
        </motion.div>
      </div>
    </motion.div>
  );
};

export default SplashScreen;
