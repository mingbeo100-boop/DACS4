import { create } from 'zustand';

export type DockSection = 'messages' | 'contacts' | 'vault';
export type ConversationFilter = 'all' | 'unread' | 'group';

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
  createGroupOpen: boolean;
  infoDrawerOpen: boolean;
  introOpen: boolean;
  mobileShowChat: boolean;
  typingMap: Record<string, TypingUserInfo[]>;

  setActiveSection: (section: DockSection) => void;
  selectConversation: (id: string | null) => void;
  setConversationFilter: (filter: ConversationFilter) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setCreateGroupOpen: (open: boolean) => void;
  setInfoDrawerOpen: (open: boolean) => void;
  setIntroOpen: (open: boolean) => void;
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
  createGroupOpen: false,
  infoDrawerOpen: false,
  introOpen: true,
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
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setCreateGroupOpen: (createGroupOpen) => set({ createGroupOpen }),
  setInfoDrawerOpen: (infoDrawerOpen) => set({ infoDrawerOpen }),
  setIntroOpen: (introOpen) => set({ introOpen }),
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
      createGroupOpen: false,
      infoDrawerOpen: false,
      introOpen: false,
      mobileShowChat: false,
      typingMap: {},
    }),
}));
