import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type {
  ConversationSummaryDTO,
  FriendshipDTO,
  MessageDTO,
  MessageStatus,
  PollDTO,
  ReactionSummaryDTO,
} from '@pulsechat/shared';
import { connectPulseSocket, disconnectPulseSocket } from '@/lib/socket';
import { soundFx } from '@/lib/soundFx';
import { useAuthStore } from '@/stores/useAuthStore';
import { useChatStore } from '@/stores/useChatStore';
import { detectFunKeywordBurst, useFunStore } from '@/stores/useFunStore';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';

export function useGlobalSocketSync() {
  const token = useAuthStore((s) => s.token);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const showHud = useSettingsStore((s) => s.showPerformanceHud);
  const queryClient = useQueryClient();

  useEffect(() => {
    const onOnline = () => useNetworkStore.getState().setBrowserOnline(true);
    const onOffline = () => useNetworkStore.getState().setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!token || !currentUserId) {
      disconnectPulseSocket();
      return;
    }

    const socket = connectPulseSocket(token);
    let wasConnectedOnce = socket.connected;

    const onConnect = () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (wasConnectedOnce) {
        const activeId = useUiStore.getState().activeConversationId;
        if (activeId) {
          useChatStore.getState().syncMissedMessages(activeId);
        }
      }
      wasConnectedOnce = true;
    };

    const onConversationUpdated = ({
      conversation,
    }: {
      conversation: ConversationSummaryDTO;
    }) => {
      queryClient.setQueryData<{ conversations: ConversationSummaryDTO[] }>(
        ['conversations'],
        (old) => {
          if (!old) return { conversations: [conversation] };
          const filtered = old.conversations.filter((c) => c.id !== conversation.id);
          return {
            conversations: [conversation, ...filtered].sort(
              (a, b) =>
                new Date(b.lastMessageAt).getTime() -
                new Date(a.lastMessageAt).getTime(),
            ),
          };
        },
      );
    };

    const onMessageNew = ({
      conversationId,
      message,
    }: {
      conversationId: string;
      message: MessageDTO;
    }) => {
      const { activeConversationId, activeSection } = useUiStore.getState();
      const isViewingThisRoom =
        activeConversationId === conversationId &&
        (activeSection === 'messages' || activeSection === 'vault') &&
        !document.hidden;

      useChatStore
        .getState()
        .receiveSocketMessage(conversationId, message, isViewingThisRoom);

      if (message.senderId !== currentUserId) {
        useSettingsStore.getState().triggerAmbientPulse();
        soundFx.playReceive();

        const keywordBurst = detectFunKeywordBurst(message.content);
        if (keywordBurst) {
          useFunStore.getState().triggerBurst(keywordBurst.kind, keywordBurst.emoji);
          soundFx.playConfetti();
        }

        if (isViewingThisRoom) {
          socket.emit('message:seen', {
            conversationId,
            lastReadMessageId: message.id,
          });
        } else {
          socket.emit('message:delivered', {
            conversationId,
            messageIds: [message.id],
          });
        }
      }

      if (message.attachments.length > 0) {
        queryClient.invalidateQueries({ queryKey: ['media', conversationId] });
      }
      if (message.type === 'SYSTEM') {
        queryClient.invalidateQueries({
          queryKey: ['conversationDetail', conversationId],
        });
      }
    };

    const onMessageEdited = (payload: {
      conversationId: string;
      messageId: string;
      content: string;
      editedAt: string;
    }) => {
      useChatStore
        .getState()
        .applyEditedMessage(
          payload.conversationId,
          payload.messageId,
          payload.content,
          payload.editedAt,
        );
    };

    const onPollUpdated = (payload: {
      conversationId: string;
      messageId: string;
      poll: PollDTO;
    }) => {
      useChatStore
        .getState()
        .applyPollUpdate(
          payload.conversationId,
          payload.messageId,
          payload.poll,
          currentUserId,
        );
    };

    const onGameUpdated = (payload: {
      conversationId: string;
      message: MessageDTO;
    }) => {
      useChatStore.getState().applyGameUpdate(payload.conversationId, payload.message);
      soundFx.playConfetti();
      useFunStore.getState().triggerBurst('confetti');
    };

    const onFunNudge = (payload: {
      conversationId: string;
      senderId: string;
      senderName: string;
    }) => {
      if (payload.senderId === currentUserId) return;
      useFunStore.getState().triggerShake();
      useSettingsStore.getState().triggerAmbientPulse();
      soundFx.playNudge();
      toast.info(`${payload.senderName} vừa chọc nhẹ bạn 👋`, {
        duration: 2600,
      });
    };

    const onFunEmojiBurst = (payload: {
      conversationId: string;
      senderId: string;
      emoji: string;
    }) => {
      useFunStore.getState().triggerBurst('emoji', payload.emoji);
      useSettingsStore.getState().triggerAmbientPulse();
      if (payload.senderId !== currentUserId) {
        soundFx.playConfetti();
      }
    };

    const onMessageStatus = (payload: {
      conversationId: string;
      upToMessageId: string;
      status: Extract<MessageStatus, 'DELIVERED' | 'SEEN'>;
      userId: string;
      timestamp: string;
    }) => {
      if (payload.userId === currentUserId) return;
      useChatStore
        .getState()
        .applyStatusUpdate(
          payload.conversationId,
          payload.upToMessageId,
          payload.status,
          payload.timestamp,
          currentUserId,
        );
    };

    const onMessageReaction = (payload: {
      conversationId: string;
      messageId: string;
      reactions: ReactionSummaryDTO[];
    }) => {
      useChatStore
        .getState()
        .applyReactionUpdate(
          payload.conversationId,
          payload.messageId,
          payload.reactions,
          currentUserId,
        );
    };

    const onMessageRecalled = (payload: {
      conversationId: string;
      messageId: string;
      recalledAt: string;
    }) => {
      useChatStore
        .getState()
        .applyRecalledMessage(
          payload.conversationId,
          payload.messageId,
          payload.recalledAt,
        );
      queryClient.invalidateQueries({
        queryKey: ['pins', payload.conversationId],
      });
    };

    const onMessagePinned = (payload: {
      conversationId: string;
      messageId: string;
      pinned: boolean;
    }) => {
      useChatStore
        .getState()
        .applyPinnedMessage(
          payload.conversationId,
          payload.messageId,
          payload.pinned,
        );
      queryClient.invalidateQueries({
        queryKey: ['pins', payload.conversationId],
      });
    };

    const onTyping = (payload: {
      conversationId: string;
      userId: string;
      displayName: string;
      isTyping: boolean;
    }) => {
      if (payload.userId === currentUserId) return;
      useUiStore.getState().setTypingUser(
        payload.conversationId,
        { userId: payload.userId, displayName: payload.displayName },
        payload.isTyping,
      );
    };

    const onPresence = (payload: {
      userId: string;
      isOnline: boolean;
      lastSeenAt: string | null;
    }) => {
      queryClient.setQueryData<{ conversations: ConversationSummaryDTO[] }>(
        ['conversations'],
        (old) => {
          if (!old) return old;
          return {
            conversations: old.conversations.map((conv) => ({
              ...conv,
              peer:
                conv.peer && conv.peer.id === payload.userId
                  ? {
                      ...conv.peer,
                      isOnline: payload.isOnline,
                      lastSeenAt: payload.lastSeenAt,
                    }
                  : conv.peer,
              participantsPreview: conv.participantsPreview.map((p) =>
                p.id === payload.userId ? { ...p, isOnline: payload.isOnline } : p,
              ),
            })),
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: ['friends'] });
    };

    const onFriendRequest = ({ friendship }: { friendship: FriendshipDTO }) => {
      queryClient.invalidateQueries({ queryKey: ['friendRequests'] });
      queryClient.invalidateQueries({ queryKey: ['userSearch'] });
      soundFx.playReceive();
      toast.info(
        `${friendship.requester?.displayName || 'Một người dùng'} đã gửi lời mời kết bạn!`,
      );
    };

    const onFriendAccepted = ({ friendship }: { friendship: FriendshipDTO }) => {
      queryClient.invalidateQueries({ queryKey: ['friendRequests'] });
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['userSearch'] });
      const name =
        friendship.peer?.displayName ||
        friendship.recipient?.displayName ||
        'Người bạn mới';
      soundFx.playConfetti();
      toast.success(`Bạn và ${name} đã trở thành bạn bè!`);
    };

    const onFriendRemoved = () => {
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['userSearch'] });
    };

    socket.on('connect', onConnect);
    socket.on('conversation:updated', onConversationUpdated);
    socket.on('message:new', onMessageNew);
    socket.on('message:edited', onMessageEdited);
    socket.on('message:status', onMessageStatus);
    socket.on('message:reaction', onMessageReaction);
    socket.on('message:recalled', onMessageRecalled);
    socket.on('message:pinned', onMessagePinned);
    socket.on('poll:updated', onPollUpdated);
    socket.on('game:updated', onGameUpdated);
    socket.on('fun:nudge', onFunNudge);
    socket.on('fun:emoji_burst', onFunEmojiBurst);
    socket.on('typing:update', onTyping);
    socket.on('presence:update', onPresence);
    socket.on('friend:request', onFriendRequest);
    socket.on('friend:accepted', onFriendAccepted);
    socket.on('friend:removed', onFriendRemoved);

    return () => {
      socket.off('connect', onConnect);
      socket.off('conversation:updated', onConversationUpdated);
      socket.off('message:new', onMessageNew);
      socket.off('message:edited', onMessageEdited);
      socket.off('message:status', onMessageStatus);
      socket.off('message:reaction', onMessageReaction);
      socket.off('message:recalled', onMessageRecalled);
      socket.off('message:pinned', onMessagePinned);
      socket.off('poll:updated', onPollUpdated);
      socket.off('game:updated', onGameUpdated);
      socket.off('fun:nudge', onFunNudge);
      socket.off('fun:emoji_burst', onFunEmojiBurst);
      socket.off('typing:update', onTyping);
      socket.off('presence:update', onPresence);
      socket.off('friend:request', onFriendRequest);
      socket.off('friend:accepted', onFriendAccepted);
      socket.off('friend:removed', onFriendRemoved);
    };
  }, [token, currentUserId, queryClient]);

  useEffect(() => {
    if (!token || !showHud) return;
    const socket = connectPulseSocket(token);

    const measure = () => {
      if (!socket.connected) return;
      const start = performance.now();
      socket.emit('ping:measure', start, (echoTs) => {
        const rtt = Math.max(1, Math.round(performance.now() - echoTs));
        useNetworkStore.getState().setSocketRttMs(rtt);
      });
    };

    measure();
    const timer = window.setInterval(measure, 3000);
    return () => window.clearInterval(timer);
  }, [token, showHud]);
}
