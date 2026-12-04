import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AccentThemeId, AiProvider, GraphicsMode } from '@pulsechat/shared';
import { hasWebGLSupport } from '@/lib/webglSupport';

export type ThemeMode = 'dark' | 'light';

interface SettingsState {
  themeMode: ThemeMode;
  accentTheme: AccentThemeId;
  graphics3d: GraphicsMode;
  showPerformanceHud: boolean;
  hdUpload: boolean;
  soundEnabled: boolean;
  splashOncePerSession: boolean;
  aiProvider: AiProvider;
  aiApiKey: string;
  aiModel: string;
  ambientPulseTick: number;
  webglSupported: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setAccentTheme: (accent: AccentThemeId) => void;
  setGraphics3d: (mode: GraphicsMode) => void;
  cycleGraphics3d: () => GraphicsMode;
  setShowPerformanceHud: (show: boolean) => void;
  setHdUpload: (hd: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setSplashOncePerSession: (once: boolean) => void;
  setAiProvider: (provider: AiProvider) => void;
  setAiApiKey: (key: string) => void;
  setAiModel: (model: string) => void;
  triggerAmbientPulse: () => void;
}

const initialWebGL = hasWebGLSupport();

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      themeMode: 'dark',
      accentTheme: 'indigo',
      graphics3d: initialWebGL ? 'high' : 'off',
      showPerformanceHud: false,
      hdUpload: false,
      soundEnabled: true,
      splashOncePerSession: false,
      aiProvider: 'auto',
      aiApiKey: '',
      aiModel: '',
      ambientPulseTick: 0,
      webglSupported: initialWebGL,

      setThemeMode: (themeMode) => set({ themeMode }),
      toggleThemeMode: () =>
        set((s) => ({ themeMode: s.themeMode === 'dark' ? 'light' : 'dark' })),
      setAccentTheme: (accentTheme) => set({ accentTheme }),
      setGraphics3d: (mode) =>
        set({
          graphics3d: !hasWebGLSupport() && mode !== 'off' ? 'off' : mode,
        }),
      cycleGraphics3d: () => {
        if (!hasWebGLSupport()) {
          set({ graphics3d: 'off', webglSupported: false });
          return 'off';
        }
        const order: GraphicsMode[] = ['high', 'light', 'off'];
        const current = get().graphics3d;
        const next = order[(order.indexOf(current) + 1) % order.length];
        set({ graphics3d: next });
        return next;
      },
      setShowPerformanceHud: (showPerformanceHud) => set({ showPerformanceHud }),
      setHdUpload: (hdUpload) => set({ hdUpload }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setSplashOncePerSession: (splashOncePerSession) => set({ splashOncePerSession }),
      setAiProvider: (aiProvider) => set({ aiProvider }),
      setAiApiKey: (aiApiKey) => set({ aiApiKey }),
      setAiModel: (aiModel) => set({ aiModel }),
      triggerAmbientPulse: () =>
        set((s) => ({ ambientPulseTick: s.ambientPulseTick + 1 })),
    }),
    {
      name: 'pulsechat:settings',
      partialize: (state) => ({
        themeMode: state.themeMode,
        accentTheme: state.accentTheme,
        graphics3d: state.graphics3d,
        showPerformanceHud: state.showPerformanceHud,
        hdUpload: state.hdUpload,
        soundEnabled: state.soundEnabled,
        splashOncePerSession: state.splashOncePerSession,
        aiProvider: state.aiProvider,
        aiApiKey: state.aiApiKey,
        aiModel: state.aiModel,
      }),
    },
  ),
);
