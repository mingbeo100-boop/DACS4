import { create } from 'zustand';

export type DockSection = 'messages' | 'contacts' | 'vault';
export type ConversationFilter = 'all' | 'unread' | 'group';
export type SettingsTab = 'appearance' | 'ai' | 'profile';

export interface TypingUserInfo {
  userId: string;
  displayName: string;
}

interface UiState {
  activeSection: DockSection;
  activeConversationId: string | null;
  conversationFilter: ConversationFilter;
  commandPaletteOpen: boolean;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  createGroupOpen: boolean;
  infoDrawerOpen: boolean;
  introOpen: boolean;
  splashReplayTick: number;
  mobileShowChat: boolean;
  typingMap: Record<string, TypingUserInfo[]>;

  setActiveSection: (section: DockSection) => void;
  selectConversation: (id: string | null) => void;
  setConversationFilter: (filter: ConversationFilter) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  openSettings: (tab?: SettingsTab) => void;
  setCreateGroupOpen: (open: boolean) => void;
  setInfoDrawerOpen: (open: boolean) => void;
  setIntroOpen: (open: boolean) => void;
  requestSplashReplay: () => void;
  setMobileShowChat: (show: boolean) => void;
  setTypingUser: (
    conversationId: string,
    user: TypingUserInfo,
    isTyping: boolean,
  ) => void;
  resetUi: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeSection: 'messages',
  activeConversationId: null,
  conversationFilter: 'all',
  commandPaletteOpen: false,
  settingsOpen: false,
  settingsTab: 'appearance',
  createGroupOpen: false,
  infoDrawerOpen: false,
  introOpen: true,
  splashReplayTick: 0,
  mobileShowChat: false,
  typingMap: {},

  setActiveSection: (activeSection) => set({ activeSection }),
  selectConversation: (activeConversationId) =>
    set({
      activeConversationId,
      mobileShowChat: activeConversationId !== null,
    }),
  setConversationFilter: (conversationFilter) => set({ conversationFilter }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setSettingsOpen: (settingsOpen) =>
    set((s) => ({
      settingsOpen,
      settingsTab: settingsOpen ? s.settingsTab : 'appearance',
    })),
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  openSettings: (tab = 'appearance') =>
    set({ settingsOpen: true, settingsTab: tab }),
  setCreateGroupOpen: (createGroupOpen) => set({ createGroupOpen }),
  setInfoDrawerOpen: (infoDrawerOpen) => set({ infoDrawerOpen }),
  setIntroOpen: (introOpen) => set({ introOpen }),
  requestSplashReplay: () => {
    try {
      window.sessionStorage.removeItem('peek:splash-seen');
    } catch {
      // Bo qua neu browser chan sessionStorage
    }
    set((s) => ({ splashReplayTick: s.splashReplayTick + 1 }));
  },
  setMobileShowChat: (mobileShowChat) => set({ mobileShowChat }),

  setTypingUser: (conversationId, user, isTyping) =>
    set((state) => {
      const current = state.typingMap[conversationId] ?? [];
      const filtered = current.filter((u) => u.userId !== user.userId);
      const nextList = isTyping ? [...filtered, user] : filtered;
      return {
        typingMap: {
          ...state.typingMap,
          [conversationId]: nextList,
        },
      };
    }),

  resetUi: () =>
    set({
      activeSection: 'messages',
      activeConversationId: null,
      conversationFilter: 'all',
      commandPaletteOpen: false,
      settingsOpen: false,
      settingsTab: 'appearance',
      createGroupOpen: false,
      infoDrawerOpen: false,
      introOpen: false,
      mobileShowChat: false,
      typingMap: {},
    }),
}));
