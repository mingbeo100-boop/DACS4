import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { THEME_OPTIONS } from '@/config/themes';
import { useSettingsStore } from '@/stores/useSettingsStore';

export const SPLASH_SESSION_KEY = 'peek:splash-seen';

export interface SplashScreenProps {
  onComplete: () => void;
  onPhaseDissolve?: () => void;
}

type SplashStep =
  | 'popInit'
  | 'popPeak'
  | 'popSettle'
  | 'slide'
  | 'line2'
  | 'fadeCluster'
  | 'exitBackdrop';

const EASE_RIOT: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  onPhaseDissolve,
}) => {
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const theme =
    THEME_OPTIONS.find((item) => item.id === accentTheme) ?? THEME_OPTIONS[0];

  const rowRef = useRef<HTMLDivElement>(null);
  const textColRef = useRef<HTMLDivElement>(null);

  const [centerShiftX, setCenterShiftX] = useState(86);
  const [step, setStep] = useState<SplashStep>('popInit');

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

  // Can chinh vi tri ban dau cua Icon ngay tai tam man hinh truoc khi paint
  useLayoutEffect(() => {
    const rowEl = rowRef.current;
    const textEl = textColRef.current;
    if (!rowEl || !textEl) return;

    const computed = window.getComputedStyle(rowEl);
    const gapPx = Number.parseFloat(computed.columnGap || computed.gap || '16') || 16;
    const textW = textEl.getBoundingClientRect().width;
    if (textW > 0) {
      setCenterShiftX((textW + gapPx) / 2);
    }
  }, []);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setStep('line2');
      const tWarm = window.setTimeout(() => onDissolveRef.current?.(), 120);
      const tFade = window.setTimeout(() => setStep('exitBackdrop'), 240);
      const tDone = window.setTimeout(finishSplash, 380);
      return () => {
        window.clearTimeout(tWarm);
        window.clearTimeout(tFade);
        window.clearTimeout(tDone);
      };
    }

    // 0.00s -> 0.35s: Pop-in tai tam (scale 0.15 -> 1.06 -> 1.00)
    const rafId = window.requestAnimationFrame(() => {
      setStep('popPeak');
    });
    const tSettle = window.setTimeout(() => setStep('popSettle'), 230);
    // 0.35s -> 0.55s: Nghi 200ms; 0.55s -> 0.85s: Slide trai + hien dong 1 PEEK
    const tSlide = window.setTimeout(() => setStep('slide'), 550);
    // 0.85s -> 1.15s: Hien dong 2 CLIENT ngay duoi dong 1
    const tLine2 = window.setTimeout(() => setStep('line2'), 850);
    // 1.50s: Render ngam lop giao dien ben duoi de khi tat splash khong bi chop den
    const tWarm = window.setTimeout(() => onDissolveRef.current?.(), 1500);
    // 1.15s -> 2.05s: Giu hinh ~0.9s, sau do 2.05s -> 2.25s: cum logo bien mat dut khoat
    const tFadeCluster = window.setTimeout(() => setStep('fadeCluster'), 2050);
    // 2.18s -> 2.32s: Mo lop nen trong ~140ms va vao giao dien chinh (~2.3s)
    const tExitBackdrop = window.setTimeout(() => setStep('exitBackdrop'), 2180);
    const tDone = window.setTimeout(finishSplash, 2320);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(tSettle);
      window.clearTimeout(tSlide);
      window.clearTimeout(tLine2);
      window.clearTimeout(tWarm);
      window.clearTimeout(tFadeCluster);
      window.clearTimeout(tExitBackdrop);
      window.clearTimeout(tDone);
    };
  }, [finishSplash]);

  const isPopPhase = step === 'popInit' || step === 'popPeak' || step === 'popSettle';
  const isSlid = !isPopPhase;
  const showLine2 = step === 'line2' || step === 'fadeCluster' || step === 'exitBackdrop';
  const isClusterFading = step === 'fadeCluster' || step === 'exitBackdrop';
  const isBackdropExiting = step === 'exitBackdrop';

  const iconScale =
    step === 'popInit' ? 0.15 : step === 'popPeak' ? 1.06 : 1;
  const iconOpacity = step === 'popInit' ? 0 : 1;
  const scaleDuration =
    step === 'popPeak' ? 0.23 : step === 'popSettle' ? 0.12 : 0;

  return (
    <motion.div
      role="presentation"
      aria-label="Màn hình khởi động Peek"
      initial={{ opacity: 1 }}
      animate={{ opacity: isBackdropExiting ? 0 : 1 }}
      transition={{ duration: 0.14, ease: EASE_RIOT }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#020617] select-none pointer-events-none"
    >
      {/* Lop nen da sac Xanh duong - Tim - Hong dong bo voi PEEK // SHOWCASE */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 18% 22%, ${theme.primaryHex}42 0%, transparent 54%), radial-gradient(circle at 52% 48%, ${theme.secondaryHex}36 0%, transparent 56%), radial-gradient(circle at 84% 78%, ${theme.tertiaryHex}3e 0%, transparent 56%), linear-gradient(135deg, #06142e 0%, #141032 48%, #210b2c 100%)`,
        }}
      />

      {/* Cum trung tam duy nhat: [Icon trang thuan] + [PEEK / CLIENT] */}
      <motion.div
        initial={{ opacity: 1 }}
        animate={{ opacity: isClusterFading ? 0 : 1 }}
        transition={{ duration: 0.2, ease: EASE_RIOT }}
        style={{ filter: 'drop-shadow(0 8px 24px rgba(0, 0, 0, 0.28))' }}
        className="relative z-10 px-6"
      >
        <div ref={rowRef} className="flex items-center gap-3.5 sm:gap-5">
          {/* Cot trai: Icon SVG logo Peek mau trang thuan */}
          <motion.div
            animate={{
              x: isSlid ? 0 : centerShiftX,
              scale: iconScale,
              opacity: iconOpacity,
            }}
            transition={{
              x: { duration: isPopPhase ? 0 : 0.3, ease: EASE_RIOT },
              scale: { duration: scaleDuration, ease: EASE_RIOT },
              opacity: { duration: step === 'popPeak' ? 0.2 : 0, ease: EASE_RIOT },
            }}
            className="relative z-20 shrink-0"
          >
            <svg
              viewBox="0 0 64 64"
              className="h-[68px] w-[68px] sm:h-[84px] sm:w-[84px]"
              fill="none"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M14 6H48L58 16V44L44 58H16L6 48V16L14 6ZM32 17C22.4 17 15.2 24.4 13.4 32C15.2 39.6 22.4 47 32 47C41.6 47 48.8 39.6 50.6 32C48.8 24.4 41.6 17 32 17ZM32 23.5L40.5 32L32 40.5L23.5 32L32 23.5Z"
                fill="#FFFFFF"
              />
            </svg>
          </motion.div>

          {/* Cot phai: Ten thuong hieu 2 dong xep khit, can trai */}
          <div
            ref={textColRef}
            className="flex flex-col items-start justify-center gap-[3px] text-left"
          >
            {/* Dong 1: PEEK chui ra tu sau lung Logo */}
            <div className="overflow-hidden">
              <motion.span
                initial={{ x: -24, opacity: 0 }}
                animate={isSlid ? { x: 0, opacity: 1 } : { x: -24, opacity: 0 }}
                transition={{ duration: 0.3, ease: EASE_RIOT }}
                className="block font-riot text-[38px] sm:text-[48px] font-black uppercase leading-[0.86] tracking-[0.04em] text-[#FFFFFF]"
              >
                PEEK
              </motion.span>
            </div>

            {/* Dong 2: CLIENT truot tu tren xuong duoi PEEK */}
            <div className="overflow-hidden">
              <motion.span
                initial={{ y: -12, opacity: 0 }}
                animate={showLine2 ? { y: 0, opacity: 1 } : { y: -12, opacity: 0 }}
                transition={{ duration: 0.25, ease: EASE_RIOT }}
                className="block font-riot text-[38px] sm:text-[48px] font-black uppercase leading-[0.86] tracking-[0.04em] text-[#FFFFFF]"
              >
                CLIENT
              </motion.span>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default SplashScreen;
