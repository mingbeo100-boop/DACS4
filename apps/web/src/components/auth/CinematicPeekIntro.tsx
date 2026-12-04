import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

interface CinematicPeekIntroProps {
  onFinished: () => void;
  quickMode?: boolean;
}

export const CinematicPeekIntro: React.FC<CinematicPeekIntroProps> = ({
  onFinished,
  quickMode = false,
}) => {
  const [phase, setPhase] = useState<'focus' | 'dissolve'>('focus');

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const holdMs = reduced ? 160 : quickMode ? 950 : 1650;
    const endMs = reduced ? 420 : quickMode ? 1550 : 2450;

    const dissolveTimer = window.setTimeout(() => setPhase('dissolve'), holdMs);
    const doneTimer = window.setTimeout(onFinished, endMs);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        setPhase('dissolve');
        window.setTimeout(onFinished, 240);
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(dissolveTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onFinished, quickMode]);

  const isDissolving = phase === 'dissolve';

  return (
    <motion.div
      aria-label="Màn mở đầu Peek"
      onClick={() => {
        if (!isDissolving) {
          setPhase('dissolve');
          window.setTimeout(onFinished, 260);
        }
      }}
      initial={{ opacity: 1 }}
      animate={{ opacity: isDissolving ? 0 : 1 }}
      transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#05070d] select-none ${
        isDissolving ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      {/* Quang sang lang kinh dien anh */}
      <motion.div
        initial={{ opacity: 0, scale: 0.75 }}
        animate={
          isDissolving
            ? { opacity: 0, scale: 1.45 }
            : { opacity: 0.85, scale: 1.05 }
        }
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute h-[420px] w-[760px] rounded-full blur-[120px]"
        style={{
          background:
            'radial-gradient(circle at 35% 45%, rgba(99, 102, 241, 0.45), rgba(6, 182, 212, 0.32) 48%, rgba(236, 72, 153, 0.24) 78%, transparent 100%)',
        }}
      />

      {/* Vien toi vignette dien anh */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 35%, rgba(3, 5, 10, 0.88) 100%)',
        }}
      />

      {/* Chu PEEK khong lo giua man hinh */}
      <div className="relative z-10 flex flex-col items-center px-6">
        <motion.h1
          initial={{
            opacity: 0,
            scale: 1.18,
            letterSpacing: '0.42em',
            filter: 'blur(18px)',
          }}
          animate={
            isDissolving
              ? {
                  opacity: 0,
                  scale: 1.28,
                  letterSpacing: '0.46em',
                  filter: 'blur(26px)',
                }
              : {
                  opacity: 1,
                  scale: 1,
                  letterSpacing: '0.14em',
                  filter: 'blur(0px)',
                }
          }
          transition={{
            duration: isDissolving ? 0.72 : 0.88,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="font-display font-extrabold uppercase leading-none text-transparent bg-clip-text pl-[0.14em]"
          style={{
            fontSize: 'clamp(4.8rem, 18vw, 13.5rem)',
            backgroundImage:
              'linear-gradient(125deg, #ffffff 15%, #e0e7ff 46%, #67e8f9 72%, #f472b6 100%)',
            textShadow: '0 0 60px rgba(99, 102, 241, 0.25)',
          }}
        >
          PEEK
        </motion.h1>

        {/* Tia quet sang ngang anamorphic */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={
            isDissolving
              ? { scaleX: 1.35, opacity: 0 }
              : { scaleX: 1, opacity: 0.9 }
          }
          transition={{
            duration: isDissolving ? 0.45 : 0.9,
            delay: isDissolving ? 0 : 0.22,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="mt-4 h-[2px] w-48 sm:w-72 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, transparent, var(--accent-from), var(--accent-via), var(--accent-to), transparent)',
          }}
        />

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={
            isDissolving
              ? { opacity: 0, y: -6 }
              : { opacity: 0.78, y: 0 }
          }
          transition={{
            duration: isDissolving ? 0.35 : 0.7,
            delay: isDissolving ? 0 : 0.38,
            ease: 'easeOut',
          }}
          className="mt-4 font-mono text-[11px] sm:text-xs tracking-[0.38em] text-slate-300 uppercase"
        >
          Spatial Real-Time Messaging
        </motion.p>
      </div>

      {/* Goi y bo qua nhe nhang */}
      {!isDissolving ? (
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.45 }}
          transition={{ delay: 0.65, duration: 0.5 }}
          className="fixed bottom-6 font-mono text-[10px] tracking-[0.22em] text-slate-400 uppercase"
        >
          Nhấn bất kỳ đâu để vào ngay
        </motion.span>
      ) : null}
    </motion.div>
  );
};
