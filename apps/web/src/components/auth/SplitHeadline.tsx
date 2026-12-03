import React, { useEffect, useState } from 'react';

interface SplitHeadlineProps {
  text: string;
  revealed: boolean;
  className?: string;
  staggerMs?: number;
}

/**
 * Tach tieu de thanh tung ky tu <span> de dieu khien xuat hien dong bo
 * theo tien do cuon, khong dung GSAP hay CSS animation tranh chap WebGL.
 */
export const SplitHeadline: React.FC<SplitHeadlineProps> = ({
  text,
  revealed,
  className = '',
  staggerMs = 14,
}) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(false);
    const raf = requestAnimationFrame(() => {
      setMounted(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [text]);

  const show = revealed && mounted;
  const words = text.split(' ');
  let charCursor = 0;

  return (
    <span className={className} aria-label={text}>
      {words.map((word, wIdx) => (
        <React.Fragment key={`${word}-${wIdx}`}>
          <span className="inline-block whitespace-nowrap">
            {Array.from(word).map((ch, cIdx) => {
              const delay = charCursor * staggerMs;
              charCursor += 1;
              return (
                <span key={`${wIdx}-${cIdx}`} className="oryzo-char-mask">
                  <span
                    aria-hidden
                    className="oryzo-char"
                    style={{
                      transitionDelay: `${Math.min(delay, 380)}ms`,
                      transform: show
                        ? 'translate3d(0, 0, 0)'
                        : 'translate3d(0, 115%, 0)',
                      opacity: show ? 1 : 0,
                    }}
                  >
                    {ch}
                  </span>
                </span>
              );
            })}
          </span>
          {wIdx < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </span>
  );
};
