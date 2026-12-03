import React, { useCallback, useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { queryClient } from '@/config/queryClient';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { IntroShowcase } from '@/components/auth/IntroShowcase';
import { AppShell } from '@/components/layout/AppShell';
import { TooltipProvider } from '@/components/ui/tooltip';

export const App: React.FC = () => {
  const token = useAuthStore((s) => s.token);
  const updateUser = useAuthStore((s) => s.updateUser);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const introOpen = useUiStore((s) => s.introOpen);
  const setIntroOpen = useUiStore((s) => s.setIntroOpen);
  const handleCompleteIntro = useCallback(() => setIntroOpen(false), [setIntroOpen]);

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

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={220}>
        {introOpen ? (
          <IntroShowcase onComplete={handleCompleteIntro} />
        ) : token ? (
          <AppShell />
        ) : (
          <AuthScreen />
        )}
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
