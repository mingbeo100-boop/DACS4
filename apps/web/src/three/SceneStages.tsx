import React, { Suspense, lazy, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { ACCENT_THEMES } from '@pulsechat/shared';
import { useSettingsStore } from '@/stores/useSettingsStore';
import type { PeekTier } from './oryzo/OryzoEngine';
import { WebGLErrorBoundary } from './WebGLErrorBoundary';

const LazyAmbientAurora = lazy(() => import('./AmbientAuroraCanvas'));
const LazyPulseCore = lazy(() => import('./PulseCoreCanvas'));
const LazyEmptySculpture = lazy(() => import('./EmptySculptureCanvas'));
const LazyOryzoScroll = lazy(() => import('./OryzoScrollCanvas'));

function CssAuroraFallback({ accent }: { accent: keyof typeof ACCENT_THEMES }) {
  const theme = ACCENT_THEMES[accent] ?? ACCENT_THEMES.indigo;
  return (
    <div
      aria-hidden
      className="h-full w-full transition-colors duration-500"
      style={{
        background: `radial-gradient(circle at 18% 22%, ${theme.primaryHex}36 0%, transparent 52%), radial-gradient(circle at 52% 50%, ${theme.secondaryHex}2e 0%, transparent 55%), radial-gradient(circle at 84% 76%, ${theme.tertiaryHex}34 0%, transparent 56%)`,
      }}
    />
  );
}

export const AmbientBackdrop: React.FC = () => {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const ambientPulseTick = useSettingsStore((s) => s.ambientPulseTick);
  const webglSupported = useSettingsStore((s) => s.webglSupported);
  const [contextLost, setContextLost] = useState(false);

  const fallback = <CssAuroraFallback accent={accentTheme} />;

  if (graphics3d === 'off' || !webglSupported || contextLost) {
    return <div className="fixed inset-0 -z-10">{fallback}</div>;
  }

  return (
    <div className="fixed inset-0 -z-10">
      <WebGLErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <LazyAmbientAurora
            accentTheme={accentTheme}
            isDark={themeMode === 'dark'}
            pulseTick={ambientPulseTick}
            quality={graphics3d}
            onFallback={() => setContextLost(true)}
          />
        </Suspense>
      </WebGLErrorBoundary>
    </div>
  );
};

export const AuthHeroBackdrop: React.FC = () => {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const webglSupported = useSettingsStore((s) => s.webglSupported);
  const [contextLost, setContextLost] = useState(false);

  const fallback = <CssAuroraFallback accent={accentTheme} />;

  if (graphics3d === 'off' || !webglSupported || contextLost) {
    return <div className="fixed inset-0 -z-10">{fallback}</div>;
  }

  return (
    <div className="fixed inset-0 -z-10">
      <WebGLErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <LazyPulseCore
            accentTheme={accentTheme}
            isDark={themeMode === 'dark'}
            quality={graphics3d}
            onFallback={() => setContextLost(true)}
          />
        </Suspense>
      </WebGLErrorBoundary>
    </div>
  );
};

export const EmptySculptureStage: React.FC = () => {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const webglSupported = useSettingsStore((s) => s.webglSupported);
  const [contextLost, setContextLost] = useState(false);

  const fallback = (
    <div className="flex h-full w-full items-center justify-center">
      <div className="accent-gradient flex h-28 w-28 items-center justify-center rounded-3xl opacity-85 shadow-2xl">
        <Sparkles className="h-12 w-12 text-white" />
      </div>
    </div>
  );

  if (graphics3d === 'off' || !webglSupported || contextLost) {
    return fallback;
  }

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <LazyEmptySculpture
          accentTheme={accentTheme}
          isDark={themeMode === 'dark'}
          quality={graphics3d}
          onFallback={() => setContextLost(true)}
        />
      </Suspense>
    </WebGLErrorBoundary>
  );
};

export const OryzoScrollStage: React.FC<{
  scrollTargetRef: React.MutableRefObject<number>;
  temperature: number;
  tier: PeekTier;
  flipped: boolean;
  onProgressFrame?: (smoothProgress: number, velocity: number) => void;
}> = ({ scrollTargetRef, temperature, tier, flipped, onProgressFrame }) => {
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const webglSupported = useSettingsStore((s) => s.webglSupported);
  const [contextLost, setContextLost] = useState(false);

  const fallback = (
    <div
      aria-hidden
      className="h-full w-full"
      style={{
        background:
          'radial-gradient(circle at 25% 30%, rgba(220, 80, 0, 0.24) 0%, #100904 65%)',
      }}
    />
  );

  if (graphics3d === 'off' || !webglSupported || contextLost) {
    return <div className="h-full w-full">{fallback}</div>;
  }

  return (
    <WebGLErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <LazyOryzoScroll
          quality={graphics3d}
          scrollTargetRef={scrollTargetRef}
          temperature={temperature}
          tier={tier}
          flipped={flipped}
          onProgressFrame={onProgressFrame}
          onFallback={() => setContextLost(true)}
        />
      </Suspense>
    </WebGLErrorBoundary>
  );
};
