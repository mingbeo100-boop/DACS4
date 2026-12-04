import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { queryClient } from '@/config/queryClient';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { CinematicPeekIntro } from '@/components/auth/CinematicPeekIntro';
import { AppShell } from '@/components/layout/AppShell';
import { TooltipProvider } from '@/components/ui/tooltip';

const loadIntroShowcase = () =>
  import('@/components/auth/IntroShowcase').then((m) => ({
    default: m.IntroShowcase,
  }));

const IntroShowcase = lazy(loadIntroShowcase);

export const App: React.FC = () => {
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const introOpen = useUiStore((s) => s.introOpen);
  const setIntroOpen = useUiStore((s) => s.setIntroOpen);

  // Luon mo bang chu PEEK to giua man hinh, dong thoi preload IntroShowcase ngam
  const [openingSplash, setOpeningSplash] = useState(true);
  const [revealStage, setRevealStage] = useState(false);

  const handleCompleteIntro = useCallback(() => setIntroOpen(false), [setIntroOpen]);
  const handlePhaseDissolve = useCallback(() => setRevealStage(true), []);
  const handleFinishOpening = useCallback(() => {
    setRevealStage(true);
    setOpeningSplash(false);
  }, []);

  // Preload san chunk IntroShowcase ngay luc splash PEEK dang hien
  useEffect(() => {
    if (!token && introOpen) {
      void loadIntroShowcase();
    }
  }, [introOpen, token]);

  // Dong bo class dark/light & data-accent tren <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-accent', accentTheme);
  }, [themeMode, accentTheme]);

  // Xac minh lai token khi reload trang
  useEffect(() => {
    if (!token) return;
    authApi
      .me()
      .then((res) => updateUser(res.user))
      .catch(() => {
        // 401 da duoc apiRequest xu ly tu dong
      });
  }, [token, updateUser]);

  const shouldRenderMainStage = !openingSplash || revealStage;

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={220}>
        {shouldRenderMainStage ? (
          introOpen && !token ? (
            <Suspense fallback={<div className="h-screen w-screen bg-[#0A0B10]" />}>
              <IntroShowcase onComplete={handleCompleteIntro} />
            </Suspense>
          ) : introOpen && token ? (
            <Suspense fallback={<div className="h-screen w-screen bg-[#0A0B10]" />}>
              <IntroShowcase onComplete={handleCompleteIntro} />
            </Suspense>
          ) : token ? (
            <AppShell />
          ) : (
            <AuthScreen />
          )
        ) : (
          <div className="h-screen w-screen bg-[#0A0B10]" />
        )}

        {openingSplash ? (
          <CinematicPeekIntro
            quickMode={Boolean(token)}
            onPhaseDissolve={handlePhaseDissolve}
            onFinished={handleFinishOpening}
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
