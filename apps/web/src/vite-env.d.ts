/// <reference types="vite/client" />

export interface PeekDesktopBridge {
  isDesktop: boolean;
  platform: string;
  notifySplashComplete?: () => void;
  replaySplash?: () => void;
}

declare global {
  interface Window {
    peekDesktop?: PeekDesktopBridge;
  }
}
