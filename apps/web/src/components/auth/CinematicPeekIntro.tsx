import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface CinematicPeekIntroProps {
  onPhaseDissolve?: () => void;
  onFinished: () => void;
  quickMode?: boolean;
}

const STATUS_STEPS = [
  'INITIALIZING PEEK ENGINE',
  'SYNCHRONIZING SPATIAL STAGE',
  'PREPARING INTRO EXPERIENCE',
];

export const CinematicPeekIntro: React.FC<CinematicPeekIntroProps> = ({
  onPhaseDissolve,
  onFinished,
  quickMode = false,
}) => {
  const [phase, setPhase] = useState<'focus' | 'dissolve'>('focus');
  const [statusIdx, setStatusIdx] = useState(0);
  const finishedRef = useRef(false);
  const dissolveCalledRef = useRef(false);

  const triggerDissolve = () => {
    if (dissolveCalledRef.current) return;
    dissolveCalledRef.current = true;
    setPhase('dissolve');
    onPhaseDissolve?.();
  };

  const triggerFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinished();
  };

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 200 : quickMode ? 1400 : 2950;
    const endMs = reduced ? 500 : quickMode ? 2050 : 3800;

    const step1 = window.setTimeout(() => setStatusIdx(1), Math.round(holdMs * 0.34));
    const step2 = window.setTimeout(() => setStatusIdx(2), Math.round(holdMs * 0.72));
    const dissolveTimer = window.setTimeout(triggerDissolve, holdMs);
    const doneTimer = window.setTimeout(triggerFinish, endMs);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        triggerDissolve();
        window.setTimeout(triggerFinish, 320);
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(step1);
      window.clearTimeout(step2);
      window.clearTimeout(dissolveTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', handleKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickMode]);

  const isDissolving = phase === 'dissolve';

  return (
    <motion.div
      aria-label="Màn mở đầu Peek"
      onClick={() => {
        if (!isDissolving) {
          triggerDissolve();
          window.setTimeout(triggerFinish, 320);
        }
      }}
      initial={{ opacity: 1 }}
      animate={{ opacity: isDissolving ? 0 : 1 }}
      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0A0B10] select-none ${
        isDissolving ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      {/* Luoi launcher kieu Riot Client tinh te */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* Quang sang do/hong-indigo trung tam dam chat Riot Launcher */}
      <motion.div
        initial={{ opacity: 0, scale: 0.75 }}
        animate={
          isDissolving
            ? { opacity: 0, scale: 1.45 }
            : { opacity: 0.9, scale: 1.06 }
        }
        transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute h-[440px] w-[780px] rounded-full blur-[125px]"
        style={{
          background:
            'radial-gradient(circle at 40% 45%, rgba(225, 29, 72, 0.38), rgba(99, 102, 241, 0.34) 48%, rgba(6, 182, 212, 0.24) 80%, transparent 100%)',
        }}
      />

      {/* Vien toi vignette dien anh */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 34%, rgba(5, 6, 10, 0.92) 100%)',
        }}
      />

      {/* Khung goc Launcher kieu Riot */}
      <div className="pointer-events-none absolute left-6 top-6 flex items-center gap-2 font-mono text-[10px] tracking-[0.26em] text-slate-400/80 uppercase">
        <span className="h-2 w-2 rounded-xs bg-rose-500 shadow-[0_0_10px_#f43f5e]" />
        PEEK LAUNCHER // DACS4
      </div>

      {/* Chu PEEK khong lo dung giua man hinh */}
      <div className="relative z-10 flex flex-col items-center px-6">
        <motion.h1
          initial={{
            opacity: 0,
            scale: 1.16,
            letterSpacing: '0.44em',
            filter: 'blur(18px)',
          }}
          animate={
            isDissolving
              ? {
                  opacity: 0,
                  scale: 1.24,
                  letterSpacing: '0.46em',
                  filter: 'blur(26px)',
                }
              : {
                  opacity: 1,
                  scale: 1,
                  letterSpacing: '0.16em',
                  filter: 'blur(0px)',
                }
          }
          transition={{
            duration: isDissolving ? 0.78 : 0.95,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="font-display font-extrabold uppercase leading-none text-transparent bg-clip-text pl-[0.16em]"
          style={{
            fontSize: 'clamp(5.2rem, 19vw, 14rem)',
            backgroundImage:
              'linear-gradient(125deg, #ffffff 18%, #f8fafc 46%, #fda4af 74%, #67e8f9 100%)',
            textShadow: '0 0 70px rgba(244, 63, 94, 0.25)',
          }}
        >
          PEEK
        </motion.h1>

        {/* Thanh tien trinh kieu Riot Games Launcher */}
        <div className="mt-7 w-64 sm:w-80 space-y-2.5">
          <div className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/10">
            <motion.div
              initial={{ width: '0%' }}
              animate={{ width: isDissolving ? '100%' : '96%' }}
              transition={{
                duration: quickMode ? 1.35 : 2.85,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="h-full rounded-full"
              style={{
                background:
                  'linear-gradient(90deg, #f43f5e, #6366f1 55%, #06b6d4)',
                boxShadow: '0 0 14px rgba(244, 63, 94, 0.65)',
              }}
            />
          </div>

          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.22em] text-slate-400 uppercase">
            <span>{STATUS_STEPS[statusIdx]}</span>
            <span className="text-rose-400 font-semibold">
              {isDissolving ? '100%' : statusIdx === 2 ? '96%' : statusIdx === 1 ? '64%' : '28%'}
            </span>
          </div>
        </div>
      </div>

      {/* Goi y bo qua */}
      {!isDissolving ? (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.48 }}
          transition={{ delay: 0.75, duration: 0.5 }}
          className="fixed bottom-6 font-mono text-[10px] tracking-[0.22em] text-slate-400 uppercase"
        >
          Nhấn bất kỳ đâu hoặc Esc để bỏ qua
        </motion.span>
      ) : null}
    </motion.div>
  );
};
