import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { queryClient } from '@/config/queryClient';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { SplashScreen, SPLASH_SESSION_KEY } from '@/components/SplashScreen';
import { AppShell } from '@/components/layout/AppShell';
import { TooltipProvider } from '@/components/ui/tooltip';

function readSplashSeenInSession(): boolean {
  try {
    return window.sessionStorage.getItem(SPLASH_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function isSplashWindowRoute(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('window') === 'splash';
  } catch {
    return false;
  }
}

const loadIntroShowcase = () =>
  import('@/components/auth/IntroShowcase').then((m) => ({
    default: m.IntroShowcase,
  }));

const IntroShowcase = lazy(loadIntroShowcase);

export const App: React.FC = () => {
  const isSplashOnly = isSplashWindowRoute();
  const isDesktopMain = !isSplashOnly && Boolean(window.peekDesktop?.isDesktop);

  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const introOpen = useUiStore((s) => s.introOpen);
  const setIntroOpen = useUiStore((s) => s.setIntroOpen);
  const splashReplayTick = useUiStore((s) => s.splashReplayTick);

  // Desktop mainWindow an san duoi splashWindow -> KHONG chay <SplashScreen /> ben trong mainWindow
  const [openingSplash, setOpeningSplash] = useState<boolean>(() => {
    if (isSplashOnly || isDesktopMain) return false;
    const oncePerSession = useSettingsStore.getState().splashOncePerSession;
    return !(oncePerSession && readSplashSeenInSession());
  });
  const [splashKey, setSplashKey] = useState(0);
  const [revealStage, setRevealStage] = useState(() => !openingSplash);

  const handleCompleteIntro = useCallback(() => setIntroOpen(false), [setIntroOpen]);
  const handlePhaseDissolve = useCallback(() => setRevealStage(true), []);
  const handleFinishOpening = useCallback(() => {
    setRevealStage(true);
    setOpeningSplash(false);
  }, []);
  const handleDesktopSplashComplete = useCallback(() => {
    window.peekDesktop?.notifySplashComplete?.();
  }, []);

  // Cho phep xem lai SplashScreen tren ban Web (ban Desktop dung IPC replaySplash)
  useEffect(() => {
    if (splashReplayTick === 0 || isSplashOnly || isDesktopMain) return;
    setRevealStage(false);
    setSplashKey((k) => k + 1);
    setOpeningSplash(true);
  }, [isDesktopMain, isSplashOnly, splashReplayTick]);

  // Preload san chunk IntroShowcase
  useEffect(() => {
    if (!isSplashOnly && !token && introOpen) {
      void loadIntroShowcase();
    }
  }, [introOpen, isSplashOnly, token]);

  // Dong bo class dark/light & data-accent tren <html> (bo qua khi o cua so splash trong suot)
  useEffect(() => {
    if (isSplashOnly) return;
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', accentTheme);
  }, [accentTheme, isSplashOnly, themeMode]);

  // Xac minh lai token khi reload trang (bo qua khi o cua so splash)
  useEffect(() => {
    if (isSplashOnly || !token) return;
    authApi
      .me()
      .then((res) => updateUser(res.user))
      .catch(() => {
        // 401 da duoc apiRequest xu ly tu dong
      });
  }, [isSplashOnly, token, updateUser]);

  if (isSplashOnly) {
    return <SplashScreen transparent onComplete={handleDesktopSplashComplete} />;
  }

  const shouldRenderMainStage = !openingSplash || revealStage;

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={220}>
        {shouldRenderMainStage ? (
          introOpen && !token ? (
            <Suspense fallback={<div className="h-screen w-screen bg-[#070B19]" />}>
              <IntroShowcase onComplete={handleCompleteIntro} />
            </Suspense>
          ) : introOpen && token ? (
            <Suspense fallback={<div className="h-screen w-screen bg-[#070B19]" />}>
              <IntroShowcase onComplete={handleCompleteIntro} />
            </Suspense>
          ) : token ? (
            <AppShell />
          ) : (
            <AuthScreen />
          )
        ) : (
          <div className="h-screen w-screen bg-[#070B19]" />
        )}

        {openingSplash ? (
          <SplashScreen
            key={splashKey}
            onPhaseDissolve={handlePhaseDissolve}
            onComplete={handleFinishOpening}
          />
        ) : null}

        <Toaster
          position="top-right"
          richColors
          theme={themeMode}
          toastOptions={{
            className: 'font-sans rounded-xl',
          }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
