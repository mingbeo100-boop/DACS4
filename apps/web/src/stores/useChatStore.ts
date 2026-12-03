import { create } from 'zustand';
import type {
  MessageDTO,
  MessageStatus,
  PollDTO,
  ReactionSummaryDTO,
} from '@pulsechat/shared';
import { messageApi } from '@/lib/api';

export interface RoomMessagesState {
  items: MessageDTO[];
  hasMoreOlder: boolean;
  hasMoreNewer: boolean;
  isLoadingInitial: boolean;
  isLoadingOlder: boolean;
  initialized: boolean;
}

const DEFAULT_ROOM: RoomMessagesState = {
  items: [],
  hasMoreOlder: false,
  hasMoreNewer: false,
  isLoadingInitial: false,
  isLoadingOlder: false,
  initialized: false,
};

const STATUS_RANK: Record<MessageStatus, number> = {
  FAILED: 0,
  SENDING: 1,
  SENT: 2,
  DELIVERED: 3,
  SEEN: 4,
};

interface ChatStoreState {
  rooms: Record<string, RoomMessagesState>;
  replyTargetByConv: Record<string, MessageDTO | null>;
  highlightedMessageId: string | null;
  unreadBelowByConv: Record<string, number>;

  ensureRoomLoaded: (conversationId: string) => Promise<MessageDTO[]>;
  loadOlderMessages: (conversationId: string) => Promise<number>;
  jumpAroundMessage: (
    conversationId: string,
    targetMessageId: string,
  ) => Promise<MessageDTO[]>;
  syncMissedMessages: (conversationId: string) => Promise<void>;

  addOptimisticMessage: (conversationId: string, msg: MessageDTO) => void;
  resolveOptimisticMessage: (
    conversationId: string,
    tempId: string,
    serverMsg: MessageDTO,
  ) => void;
  markOptimisticFailed: (conversationId: string, tempId: string) => void;
  receiveSocketMessage: (
    conversationId: string,
    serverMsg: MessageDTO,
    isViewingAtBottom: boolean,
  ) => void;

  applyEditedMessage: (
    conversationId: string,
    messageId: string,
    content: string,
    editedAt: string,
  ) => void;
  applyStatusUpdate: (
    conversationId: string,
    upToMessageId: string,
    status: Extract<MessageStatus, 'DELIVERED' | 'SEEN'>,
    timestamp: string,
    myUserId: string,
  ) => void;
  applyReactionUpdate: (
    conversationId: string,
    messageId: string,
    reactions: ReactionSummaryDTO[],
    myUserId: string,
  ) => void;
  applyPollUpdate: (
    conversationId: string,
    messageId: string,
    poll: PollDTO,
    myUserId: string,
  ) => void;
  applyGameUpdate: (conversationId: string, message: MessageDTO) => void;
  applyRecalledMessage: (
    conversationId: string,
    messageId: string,
    recalledAt: string,
  ) => void;
  applyPinnedMessage: (
    conversationId: string,
    messageId: string,
    pinned: boolean,
  ) => void;
  removeLocalMessage: (conversationId: string, messageId: string) => void;

  setReplyTarget: (conversationId: string, msg: MessageDTO | null) => void;
  setHighlightedMessageId: (id: string | null) => void;
  clearUnreadBelow: (conversationId: string) => void;
  resetAllRooms: () => void;
}

function upsertOrderedMessage(list: MessageDTO[], incoming: MessageDTO): MessageDTO[] {
  const idx = list.findIndex(
    (m) =>
      m.id === incoming.id ||
      (incoming.clientTempId && m.clientTempId === incoming.clientTempId),
  );
  if (idx !== -1) {
    const next = list.slice();
    next[idx] = incoming;
    return next;
  }
  return [...list, incoming];
}

export const useChatStore = create<ChatStoreState>((set, get) => ({
  rooms: {},
  replyTargetByConv: {},
  highlightedMessageId: null,
  unreadBelowByConv: {},

  ensureRoomLoaded: async (conversationId) => {
    const existing = get().rooms[conversationId];
    if (existing?.initialized || existing?.isLoadingInitial) {
      return existing.items;
    }

    set((state) => ({
      rooms: {
        ...state.rooms,
        [conversationId]: {
          ...(state.rooms[conversationId] ?? DEFAULT_ROOM),
          isLoadingInitial: true,
        },
      },
    }));

    try {
      const res = await messageApi.list(conversationId, { limit: 30 });
      set((state) => ({
        rooms: {
          ...state.rooms,
          [conversationId]: {
            items: res.messages,
            hasMoreOlder: res.hasMoreOlder,
            hasMoreNewer: res.hasMoreNewer,
            isLoadingInitial: false,
            isLoadingOlder: false,
            initialized: true,
          },
        },
      }));
      return res.messages;
    } catch {
      set((state) => ({
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...(state.rooms[conversationId] ?? DEFAULT_ROOM),
            isLoadingInitial: false,
          },
        },
      }));
      return [];
    }
  },

  loadOlderMessages: async (conversationId) => {
    const room = get().rooms[conversationId];
    if (!room || room.isLoadingOlder || !room.hasMoreOlder || room.items.length === 0) {
      return 0;
    }

    const oldestReal = room.items.find(
      (m) => m.status !== 'SENDING' && m.status !== 'FAILED',
    );
    if (!oldestReal) return 0;

    set((state) => ({
      rooms: {
        ...state.rooms,
        [conversationId]: {
          ...(state.rooms[conversationId] ?? DEFAULT_ROOM),
          isLoadingOlder: true,
        },
      },
    }));

    try {
      const res = await messageApi.list(conversationId, {
        cursor: oldestReal.id,
        direction: 'before',
        limit: 30,
      });

      set((state) => {
        const current = state.rooms[conversationId] ?? DEFAULT_ROOM;
        const existingIds = new Set(current.items.map((m) => m.id));
        const olderFresh = res.messages.filter((m) => !existingIds.has(m.id));
        return {
          rooms: {
            ...state.rooms,
            [conversationId]: {
              ...current,
              items: [...olderFresh, ...current.items],
              hasMoreOlder: res.hasMoreOlder,
              isLoadingOlder: false,
            },
          },
        };
      });

      return res.messages.length;
    } catch {
      set((state) => ({
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...(state.rooms[conversationId] ?? DEFAULT_ROOM),
            isLoadingOlder: false,
          },
        },
      }));
      return 0;
    }
  },

  jumpAroundMessage: async (conversationId, targetMessageId) => {
    const res = await messageApi.list(conversationId, {
      aroundMessageId: targetMessageId,
      limit: 30,
    });
    set((state) => ({
      rooms: {
        ...state.rooms,
        [conversationId]: {
          items: res.messages,
          hasMoreOlder: res.hasMoreOlder,
          hasMoreNewer: res.hasMoreNewer,
          isLoadingInitial: false,
          isLoadingOlder: false,
          initialized: true,
        },
      },
    }));
    return res.messages;
  },

  syncMissedMessages: async (conversationId) => {
    const room = get().rooms[conversationId];
    if (!room?.initialized) return;

    const lastReal = [...room.items]
      .reverse()
      .find((m) => m.status !== 'SENDING' && m.status !== 'FAILED');

    if (!lastReal) {
      const fresh = await messageApi.list(conversationId, { limit: 30 });
      set((state) => ({
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...(state.rooms[conversationId] ?? DEFAULT_ROOM),
            items: fresh.messages,
            hasMoreOlder: fresh.hasMoreOlder,
            hasMoreNewer: fresh.hasMoreNewer,
          },
        },
      }));
      return;
    }

    const delta = await messageApi.list(conversationId, {
      cursor: lastReal.id,
      direction: 'after',
      limit: 50,
    });

    if (delta.messages.length === 0) return;

    set((state) => {
      const current = state.rooms[conversationId] ?? DEFAULT_ROOM;
      let merged = current.items;
      for (const msg of delta.messages) {
        merged = upsertOrderedMessage(merged, msg);
      }
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: merged,
          },
        },
      };
    });
  },

  addOptimisticMessage: (conversationId, msg) =>
    set((state) => {
      const current = state.rooms[conversationId] ?? {
        ...DEFAULT_ROOM,
        initialized: true,
      };
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: [...current.items, msg],
          },
        },
      };
    }),

  resolveOptimisticMessage: (conversationId, tempId, serverMsg) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      const replaced = upsertOrderedMessage(
        current.items.filter((m) => m.id !== tempId || m.id === serverMsg.id),
        serverMsg,
      );
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: replaced,
          },
        },
      };
    }),

  markOptimisticFailed: (conversationId, tempId) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) =>
              m.id === tempId || m.clientTempId === tempId
                ? { ...m, status: 'FAILED' as const }
                : m,
            ),
          },
        },
      };
    }),

  receiveSocketMessage: (conversationId, serverMsg, isViewingAtBottom) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current?.initialized) return state;
      const nextItems = upsertOrderedMessage(current.items, serverMsg);
      const currentBelow = state.unreadBelowByConv[conversationId] ?? 0;

      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: nextItems,
          },
        },
        unreadBelowByConv: isViewingAtBottom
          ? state.unreadBelowByConv
          : {
              ...state.unreadBelowByConv,
              [conversationId]: currentBelow + 1,
            },
      };
    }),

  applyEditedMessage: (conversationId, messageId, content, editedAt) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) =>
              m.id === messageId
                ? { ...m, content, isEdited: true, editedAt }
                : m,
            ),
          },
        },
      };
    }),

  applyStatusUpdate: (conversationId, upToMessageId, status, timestamp, myUserId) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;

      const targetIdx = current.items.findIndex((m) => m.id === upToMessageId);
      const nextItems = current.items.map((m, idx) => {
        if (m.senderId !== myUserId) return m;
        if (targetIdx !== -1 && idx > targetIdx) return m;
        if (STATUS_RANK[m.status] >= STATUS_RANK[status]) return m;
        return {
          ...m,
          status,
          ...(status === 'DELIVERED' ? { deliveredAt: timestamp } : {}),
          ...(status === 'SEEN'
            ? { deliveredAt: m.deliveredAt ?? timestamp, seenAt: timestamp }
            : {}),
        };
      });

      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: nextItems,
          },
        },
      };
    }),

  applyReactionUpdate: (conversationId, messageId, reactions, myUserId) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      const normalized = reactions.map((r) => ({
        ...r,
        reactedByMe: r.userIds.includes(myUserId),
      }));
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) =>
              m.id === messageId ? { ...m, reactions: normalized } : m,
            ),
          },
        },
      };
    }),

  applyPollUpdate: (conversationId, messageId, poll, myUserId) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      const normalizedPoll: PollDTO = {
        ...poll,
        options: poll.options.map((o) => ({
          ...o,
          votedByMe: o.voterIds.includes(myUserId),
        })),
      };
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) =>
              m.id === messageId ? { ...m, poll: normalizedPoll } : m,
            ),
          },
        },
      };
    }),

  applyGameUpdate: (conversationId, message) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) => (m.id === message.id ? message : m)),
          },
        },
      };
    }),

  applyRecalledMessage: (conversationId, messageId, recalledAt) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) => {
              if (m.id === messageId) {
                return {
                  ...m,
                  isRecalled: true,
                  recalledAt,
                  content: '',
                  attachments: [],
                  reactions: [],
                  poll: null,
                  isPinned: false,
                };
              }
              if (m.replyToId === messageId && m.replyTo) {
                return {
                  ...m,
                  replyTo: {
                    ...m.replyTo,
                    isRecalled: true,
                    content: 'Tin nhắn đã được thu hồi',
                    thumbnailUrl: null,
                  },
                };
              }
              return m;
            }),
          },
        },
      };
    }),

  applyPinnedMessage: (conversationId, messageId, pinned) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.map((m) =>
              m.id === messageId ? { ...m, isPinned: pinned } : m,
            ),
          },
        },
      };
    }),

  removeLocalMessage: (conversationId, messageId) =>
    set((state) => {
      const current = state.rooms[conversationId];
      if (!current) return state;
      return {
        rooms: {
          ...state.rooms,
          [conversationId]: {
            ...current,
            items: current.items.filter((m) => m.id !== messageId),
          },
        },
      };
    }),

  setReplyTarget: (conversationId, msg) =>
    set((state) => ({
      replyTargetByConv: {
        ...state.replyTargetByConv,
        [conversationId]: msg,
      },
    })),

  setHighlightedMessageId: (highlightedMessageId) =>
    set({ highlightedMessageId }),

  clearUnreadBelow: (conversationId) =>
    set((state) => {
      if (!state.unreadBelowByConv[conversationId]) return state;
      return {
        unreadBelowByConv: {
          ...state.unreadBelowByConv,
          [conversationId]: 0,
        },
      };
    }),

  resetAllRooms: () =>
    set({
      rooms: {},
      replyTargetByConv: {},
      highlightedMessageId: null,
      unreadBelowByConv: {},
    }),
}));
