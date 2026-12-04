import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  ArrowLeft,
  Bot,
  KeyRound,
  PanelRight,
  Phone,
  Pin,
  Search,
  Sparkles,
  UploadCloud,
  Users,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AI_BOT_EMAIL,
  type AttachmentDTO,
  type ConversationSummaryDTO,
  type FriendshipDTO,
  type FunTextEffect,
  type MessageDTO,
  type ReactionEmoji,
  type UploadedAttachmentInput,
  type UserPublic,
} from '@pulsechat/shared';
import {
  ApiRequestError,
  messageApi,
  uploadApi,
} from '@/lib/api';
import { compressImageIfNeeded } from '@/lib/imageCompress';
import { getPulseSocket } from '@/lib/socket';
import { soundFx } from '@/lib/soundFx';
import { formatConversationTitle, formatShortTime } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useChatStore } from '@/stores/useChatStore';
import { detectFunKeywordBurst, useFunStore } from '@/stores/useFunStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';
import { InfoDrawer } from '@/components/info/InfoDrawer';
import { UserAvatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { AiAssistantModal } from './AiAssistantModal';
import { Composer } from './Composer';
import { CreatePollModal } from './CreatePollModal';
import { ForwardModal } from './ForwardModal';
import { MediaLightbox } from './MediaLightbox';
import { VirtualMessageList } from './VirtualMessageList';

interface ChatWindowProps {
  conversation: ConversationSummaryDTO;
  friends: FriendshipDTO[];
  onStartCall: (params: {
    conversationId: string;
    peer: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
    mode: 'audio' | 'video';
  }) => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({
  conversation,
  friends,
  onStartCall,
}) => {
  const user = useAuthStore((s) => s.user!);
  const hdUpload = useSettingsStore((s) => s.hdUpload);
  const shakeTick = useFunStore((s) => s.shakeTick);
  const {
    infoDrawerOpen,
    setInfoDrawerOpen,
    setMobileShowChat,
    openSettings,
    typingMap,
  } = useUiStore();
  const queryClient = useQueryClient();

  const room = useChatStore((s) => s.rooms[conversation.id]);
  const replyTarget = useChatStore(
    (s) => s.replyTargetByConv[conversation.id] ?? null,
  );
  const highlightedMessageId = useChatStore((s) => s.highlightedMessageId);

  const [drawerTab, setDrawerTab] = useState<'members' | 'images' | 'files' | 'pins'>('members');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [draggingOver, setDraggingOver] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [lightboxAtt, setLightboxAtt] = useState<AttachmentDTO | null>(null);
  const [forwardTarget, setForwardTarget] = useState<MessageDTO | null>(null);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [jumpRequest, setJumpRequest] = useState<{
    messageId: string;
    nonce: number;
  } | null>(null);

  const highlightTimerRef = useRef<number | null>(null);
  const failedRetryFilesRef = useRef<Map<string, File[]>>(new Map());
  const dragDepthRef = useRef(0);

  const messages = room?.items ?? [];

  useEffect(() => {
    useChatStore.getState().ensureRoomLoaded(conversation.id);
    const sock = getPulseSocket();
    sock?.emit('conversation:join', { conversationId: conversation.id });
    setSearchOpen(false);
    setSearchText('');
  }, [conversation.id]);

  const lastMessageId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!lastMessageId || !room?.initialized) return;
    const lastReal = [...messages]
      .reverse()
      .find((m) => m.status !== 'SENDING' && m.status !== 'FAILED');
    if (!lastReal) return;

    const hasIncomingUnread =
      conversation.unreadCount > 0 ||
      (lastReal.senderId !== user.id && lastReal.status !== 'SEEN');

    if (hasIncomingUnread && !document.hidden) {
      const sock = getPulseSocket();
      if (sock?.connected) {
        sock.emit('message:seen', {
          conversationId: conversation.id,
          lastReadMessageId: lastReal.id,
        });
      }
    }
  }, [
    conversation.id,
    conversation.unreadCount,
    lastMessageId,
    messages,
    room?.initialized,
    user.id,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchText.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  const { data: searchResults } = useQuery({
    queryKey: ['messageSearch', conversation.id, debouncedSearch],
    queryFn: () => messageApi.search(conversation.id, debouncedSearch),
    enabled: searchOpen && debouncedSearch.length > 0,
  });

  const { data: pinsData } = useQuery({
    queryKey: ['pins', conversation.id],
    queryFn: () => messageApi.pins(conversation.id),
  });

  const jumpToMessage = useCallback(
    async (targetMessageId: string) => {
      const currentItems = useChatStore.getState().rooms[conversation.id]?.items ?? [];
      if (!currentItems.some((m) => m.id === targetMessageId)) {
        try {
          await useChatStore
            .getState()
            .jumpAroundMessage(conversation.id, targetMessageId);
        } catch {
          toast.error('Không thể tải tin nhắn gốc');
          return;
        }
      }

      setJumpRequest({ messageId: targetMessageId, nonce: Date.now() });
      useChatStore.getState().setHighlightedMessageId(targetMessageId);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = window.setTimeout(() => {
        useChatStore.getState().setHighlightedMessageId(null);
      }, 1800);
    },
    [conversation.id],
  );

  const emitMessageViaSocket = useCallback(
    async (params: {
      tempId: string;
      text: string;
      files: File[];
      replyToId: string | null;
      effect: FunTextEffect;
      audioMeta?: { durationSec: number; waveform: number[] };
      existingTempUrls?: string[];
    }) => {
      const { tempId, text, files, replyToId, effect, audioMeta } = params;
      const store = useChatStore.getState();

      try {
        let attachments: UploadedAttachmentInput[] = [];
        if (files.length > 0) {
          const processed = await Promise.all(
            files.map((f) => compressImageIfNeeded(f, hdUpload)),
          );
          const uploaded = await uploadApi.media(processed, hdUpload, audioMeta);
          attachments = uploaded.attachments;
        }

        const hasAudio = attachments.some((a) => a.kind === 'AUDIO');
        const hasImages = attachments.some((a) => a.kind === 'IMAGE');
        const msgType =
          attachments.length === 0
            ? 'TEXT'
            : hasAudio
              ? 'AUDIO'
              : hasImages
                ? 'IMAGE'
                : 'FILE';

        const socket = getPulseSocket();
        if (!socket || !socket.connected) {
          failedRetryFilesRef.current.set(tempId, files);
          store.markOptimisticFailed(conversation.id, tempId);
          toast.error('Mất kết nối máy chủ. Nhấn "Thử gửi lại" khi có mạng.');
          return null;
        }

        return await new Promise<MessageDTO | null>((resolve) => {
          const timeoutId = window.setTimeout(() => {
            failedRetryFilesRef.current.set(tempId, files);
            store.markOptimisticFailed(conversation.id, tempId);
            resolve(null);
          }, 12000);

          socket.emit(
            'message:send',
            {
              tempId,
              conversationId: conversation.id,
              type: msgType,
              content: text,
              replyToId,
              attachments,
              effect,
            },
            (ack) => {
              window.clearTimeout(timeoutId);
              if (ack.ok && ack.data?.message) {
                failedRetryFilesRef.current.delete(tempId);
                store.resolveOptimisticMessage(
                  conversation.id,
                  tempId,
                  ack.data.message,
                );
                resolve(ack.data.message);
              } else {
                failedRetryFilesRef.current.set(tempId, files);
                store.markOptimisticFailed(conversation.id, tempId);
                toast.error(ack.error?.message || 'Gửi tin nhắn thất bại');
                resolve(null);
              }
            },
          );
        });
      } catch (err) {
        failedRetryFilesRef.current.set(tempId, files);
        store.markOptimisticFailed(conversation.id, tempId);
        toast.error(
          err instanceof ApiRequestError ? err.message : 'Tải tệp hoặc gửi thất bại',
        );
        return null;
      } finally {
        params.existingTempUrls?.forEach((u) => URL.revokeObjectURL(u));
      }
    },
    [conversation.id, hdUpload],
  );

  const handleSend = useCallback(
    async ({
      text,
      files,
      replyToId,
      effect,
      audioMeta,
    }: {
      text: string;
      files: File[];
      replyToId: string | null;
      effect: FunTextEffect;
      audioMeta?: { durationSec: number; waveform: number[] };
    }) => {
      soundFx.playSend();

      if (effect === 'confetti') {
        useFunStore.getState().triggerBurst('confetti');
        soundFx.playConfetti();
      } else {
        const kwBurst = detectFunKeywordBurst(text);
        if (kwBurst) {
          useFunStore.getState().triggerBurst(kwBurst.kind, kwBurst.emoji);
          soundFx.playConfetti();
        }
      }

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const tempObjectUrls: string[] = [];

      const replyPreview = replyTarget
        ? {
            id: replyTarget.id,
            senderId: replyTarget.senderId,
            senderName: replyTarget.sender.displayName,
            type: replyTarget.type,
            content: replyTarget.content,
            isRecalled: replyTarget.isRecalled,
            thumbnailUrl: replyTarget.attachments[0]?.thumbnailUrl ?? null,
          }
        : null;

      const optimisticAttachments: AttachmentDTO[] = files.map((f, idx) => {
        const isImg = f.type.startsWith('image/');
        const isAud = f.type.startsWith('audio/');
        const blobUrl = isImg || isAud ? URL.createObjectURL(f) : '';
        if (blobUrl) tempObjectUrls.push(blobUrl);
        return {
          id: `${tempId}-att-${idx}`,
          kind: isAud ? 'AUDIO' : isImg ? 'IMAGE' : 'FILE',
          fileName: f.name,
          mimeType: f.type || 'application/octet-stream',
          sizeBytes: f.size,
          url: blobUrl,
          thumbnailUrl: isImg ? blobUrl : null,
          width: null,
          height: null,
          isHd: hdUpload,
          durationSec: audioMeta?.durationSec ?? null,
          waveform: audioMeta?.waveform ?? null,
        };
      });

      const hasAudio = optimisticAttachments.some((a) => a.kind === 'AUDIO');
      const hasImages = optimisticAttachments.some((a) => a.kind === 'IMAGE');
      const optimisticMessage: MessageDTO = {
        id: tempId,
        conversationId: conversation.id,
        senderId: user.id,
        sender: {
          id: user.id,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
        },
        clientTempId: tempId,
        type:
          optimisticAttachments.length === 0
            ? 'TEXT'
            : hasAudio
              ? 'AUDIO'
              : hasImages
                ? 'IMAGE'
                : 'FILE',
        content: text,
        metadata: effect !== 'none' ? { effect } : null,
        replyToId,
        replyTo: replyPreview,
        status: 'SENDING',
        deliveredAt: null,
        seenAt: null,
        isEdited: false,
        editedAt: null,
        isRecalled: false,
        recalledAt: null,
        createdAt: new Date().toISOString(),
        attachments: optimisticAttachments,
        reactions: [],
        poll: null,
        isPinned: false,
      };

      useChatStore.getState().addOptimisticMessage(conversation.id, optimisticMessage);

      const sentMsg = await emitMessageViaSocket({
        tempId,
        text,
        files,
        replyToId,
        effect,
        audioMeta,
        existingTempUrls: tempObjectUrls,
      });

      // Kich hoat Peek AI Copilot trong phong rieng hoac khi go @ai <cau hoi>
      if (sentMsg && files.length === 0 && text.trim()) {
        const isCopilotRoom = conversation.peer?.email === AI_BOT_EMAIL;
        const mentionMatch = text.trim().match(/^(?:@ai|@peekai|@pulseai|\/ai)\s+([\s\S]+)/i);
        const aiPrompt = mentionMatch ? mentionMatch[1].trim() : isCopilotRoom ? text.trim() : '';

        if (aiPrompt) {
          void messageApi
            .aiChat(conversation.id, {
              prompt: aiPrompt,
              replyToId: sentMsg.id,
            })
            .catch((err) => {
              const msg =
                err instanceof ApiRequestError
                  ? err.message
                  : 'Peek AI không thể phản hồi lúc này';
              toast.error(msg, {
                action: {
                  label: 'Cài đặt AI',
                  onClick: () => openSettings('ai'),
                },
              });
            });
        }
      }
    },
    [conversation.id, conversation.peer?.email, emitMessageViaSocket, hdUpload, openSettings, replyTarget, user],
  );

  const handleRetry = useCallback(
    async (msg: MessageDTO) => {
      const tempId = msg.clientTempId || msg.id;
      const savedFiles = failedRetryFilesRef.current.get(tempId) ?? [];
      useChatStore.getState().addOptimisticMessage(conversation.id, {
        ...msg,
        status: 'SENDING',
      });
      await emitMessageViaSocket({
        tempId,
        text: msg.content,
        files: savedFiles,
        replyToId: msg.replyToId,
        effect: (msg.metadata?.effect as FunTextEffect | undefined) ?? 'none',
      });
    },
    [conversation.id, emitMessageViaSocket],
  );

  const handleReact = useCallback(
    (messageId: string, emoji: ReactionEmoji) => {
      const sock = getPulseSocket();
      sock?.emit('message:react', {
        conversationId: conversation.id,
        messageId,
        emoji,
      });
    },
    [conversation.id],
  );

  const handleEditSave = useCallback(
    async (messageId: string, newContent: string) => {
      try {
        const res = await messageApi.edit(messageId, newContent);
        useChatStore
          .getState()
          .applyEditedMessage(
            conversation.id,
            messageId,
            res.message.content,
            res.message.editedAt || new Date().toISOString(),
          );
        toast.success('Đã chỉnh sửa tin nhắn');
      } catch (err) {
        toast.error(
          err instanceof ApiRequestError ? err.message : 'Không thể sửa tin nhắn',
        );
      }
    },
    [conversation.id],
  );

  const handleTogglePin = useCallback(
    async (messageId: string, currentlyPinned: boolean) => {
      try {
        await messageApi.setPin(conversation.id, messageId, !currentlyPinned);
        queryClient.invalidateQueries({ queryKey: ['pins', conversation.id] });
        toast.success(!currentlyPinned ? 'Đã ghim tin nhắn' : 'Đã bỏ ghim');
      } catch (err) {
        toast.error(
          err instanceof ApiRequestError ? err.message : 'Không thể ghim tin nhắn',
        );
      }
    },
    [conversation.id, queryClient],
  );

  const handleRecall = useCallback(async (messageId: string) => {
    try {
      await messageApi.recall(messageId);
      toast.info('Đã thu hồi tin nhắn');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể thu hồi',
      );
    }
  }, []);

  const handleDeleteForMe = useCallback(
    async (messageId: string) => {
      try {
        await messageApi.deleteForMe(messageId);
        useChatStore.getState().removeLocalMessage(conversation.id, messageId);
        toast.info('Đã xóa tin nhắn ở phía bạn');
      } catch (err) {
        toast.error(
          err instanceof ApiRequestError ? err.message : 'Không thể xóa tin nhắn',
        );
      }
    },
    [conversation.id],
  );

  const handleTypingSignal = useCallback(
    (isTyping: boolean) => {
      const sock = getPulseSocket();
      if (!sock?.connected) return;
      sock.emit(isTyping ? 'typing:start' : 'typing:stop', {
        conversationId: conversation.id,
      });
    },
    [conversation.id],
  );

  const handleNudge = () => {
    const sock = getPulseSocket();
    if (!sock?.connected) return;
    sock.emit('fun:nudge', { conversationId: conversation.id }, (ack) => {
      if (ack.ok) {
        useFunStore.getState().triggerShake();
        useSettingsStore.getState().triggerAmbientPulse();
        soundFx.playNudge();
        toast.success('Đã gửi cú chọc rung màn hình 👋');
      } else {
        toast.warning(ack.error?.message || 'Chờ giây lát rồi chọc tiếp nhé!');
      }
    });
  };

  const isAiCopilotRoom = conversation.peer?.email === AI_BOT_EMAIL;
  const title = formatConversationTitle(conversation);
  const typingUsers = typingMap[conversation.id] ?? [];
  const pins = pinsData?.pins ?? [];
  const latestPin = pins[0];

  const subtitle = useMemo(() => {
    if (typingUsers.length > 0) {
      if (
        typingUsers[0].displayName === 'Peek AI Copilot' ||
        typingUsers[0].displayName === 'PulseAI Copilot'
      ) {
        return 'Peek AI đang suy nghĩ câu trả lời...';
      }
      return conversation.type === 'GROUP'
        ? `${typingUsers[0].displayName} đang soạn tin...`
        : 'Đang soạn tin...';
    }
    if (isAiCopilotRoom) return 'Trợ lý Peek AI Copilot · Gửi tin bất kỳ để hỏi đáp';
    if (conversation.type === 'VAULT') return 'Không gian lưu trữ riêng tư của bạn';
    if (conversation.type === 'GROUP') return `${conversation.memberCount} thành viên`;
    if (conversation.peer?.isOnline) return 'Đang hoạt động';
    return conversation.peer?.lastSeenAt
      ? `Hoạt động ${formatShortTime(conversation.peer.lastSeenAt)}`
      : 'Ngoại tuyến';
  }, [conversation, isAiCopilotRoom, typingUsers]);

  return (
    <div className="flex h-full flex-1 gap-3 min-w-0">
      <motion.div
        key={`chat-shake-${shakeTick}`}
        initial={shakeTick > 0 ? { x: 0 } : false}
        animate={
          shakeTick > 0
            ? { x: [0, -10, 10, -8, 8, -4, 4, 0] }
            : { x: 0 }
        }
        transition={{ duration: 0.42 }}
        onDragEnter={(e) => {
          e.preventDefault();
          dragDepthRef.current += 1;
          setDraggingOver(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={(e) => {
          e.preventDefault();
          dragDepthRef.current -= 1;
          if (dragDepthRef.current <= 0) {
            dragDepthRef.current = 0;
            setDraggingOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragDepthRef.current = 0;
          setDraggingOver(false);
          const files = Array.from(e.dataTransfer.files);
          if (files.length > 0) setDroppedFiles(files);
        }}
        className="relative flex h-full flex-1 flex-col rounded-2xl glass-panel overflow-hidden min-w-0"
      >
        <div className="accent-gradient h-[2px] w-full shrink-0 opacity-90" />
        {draggingOver ? (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-background/80 backdrop-blur-md border-2 border-dashed border-primary rounded-2xl m-2 pointer-events-none">
            <UploadCloud className="h-12 w-12 text-primary mb-2 animate-bounce" />
            <p className="font-display text-base font-bold">
              Thả ảnh hoặc tệp vào đây để gửi ngay
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Hỗ trợ gửi tối đa 8 tệp cùng lúc
            </p>
          </div>
        ) : null}

        {/* Chat Header */}
        <header className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileShowChat(false)}
              aria-label="Quay lại danh sách"
              className="md:hidden rounded-xl p-1.5 hover:bg-accent cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            {isAiCopilotRoom ? (
              <div className="accent-gradient accent-glow relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white">
                <Bot className="h-5 w-5" />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-background">
                  <Sparkles className="h-2 w-2 text-white" />
                </span>
              </div>
            ) : conversation.type === 'VAULT' ? (
              <div className="accent-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white">
                <Archive className="h-4 w-4" />
              </div>
            ) : conversation.type === 'GROUP' ? (
              <div className="prism-tint flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/40">
                <Users className="h-4 w-4 text-primary" />
              </div>
            ) : (
              <UserAvatar
                name={title}
                avatarUrl={conversation.peer?.avatarUrl}
                seed={conversation.peer?.id || conversation.id}
                isOnline={conversation.peer?.isOnline}
                size="md"
              />
            )}

            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-bold">{title}</h2>
              <p
                className={`truncate text-xs ${
                  typingUsers.length > 0
                    ? 'text-primary font-medium animate-pulse'
                    : 'text-muted-foreground'
                }`}
              >
                {subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {isAiCopilotRoom ? (
              <button
                type="button"
                onClick={() => openSettings('ai')}
                aria-label="Cài đặt Gemini / OpenAI Key"
                title="Cài đặt API Key Gemini / OpenAI"
                className="inline-flex items-center gap-1 rounded-xl border border-primary/35 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Key LLM</span>
              </button>
            ) : conversation.type === 'DIRECT' && conversation.peer ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall({
                      conversationId: conversation.id,
                      peer: conversation.peer!,
                      mode: 'audio',
                    })
                  }
                  aria-label="Gọi thoại"
                  title="Gọi thoại WebRTC"
                  className="rounded-xl p-2 text-muted-foreground hover:bg-emerald-500/15 hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall({
                      conversationId: conversation.id,
                      peer: conversation.peer!,
                      mode: 'video',
                    })
                  }
                  aria-label="Gọi Video"
                  title="Gọi Video WebRTC"
                  className="rounded-xl p-2 text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors cursor-pointer"
                >
                  <Video className="h-4 w-4" />
                </button>
              </>
            ) : null}

            {conversation.type !== 'VAULT' && !isAiCopilotRoom ? (
              <button
                type="button"
                onClick={handleNudge}
                aria-label="Chọc nhẹ rung màn hình"
                title="Chọc nhẹ rung màn hình (Nudge)"
                className="rounded-xl p-2 text-muted-foreground hover:bg-amber-500/20 hover:text-amber-400 transition-colors cursor-pointer"
              >
                <Zap className="h-4 w-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              aria-label="Peek AI tóm tắt hội thoại"
              title="Peek AI Tóm tắt đoạn chat"
              className="rounded-xl p-2 text-muted-foreground hover:bg-primary/20 hover:text-primary transition-colors cursor-pointer"
            >
              <Bot className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Tìm kiếm trong hội thoại"
              className={`rounded-xl p-2 transition-colors cursor-pointer ${
                searchOpen
                  ? 'bg-primary/20 text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setInfoDrawerOpen(!infoDrawerOpen)}
              aria-label="Thông tin hội thoại"
              className={`rounded-xl p-2 transition-colors cursor-pointer ${
                infoDrawerOpen
                  ? 'bg-primary/20 text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
            >
              <PanelRight className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Thanh tim kiem trong hoi thoai */}
        {searchOpen ? (
          <div className="border-b border-border/60 bg-background/40 px-4 py-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm từ khóa hoặc tên tệp trong hội thoại..."
                className="h-8 text-xs"
                autoFocus
              />
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchText('');
                }}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {debouncedSearch ? (
              <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar">
                {(searchResults?.messages ?? []).length === 0 ? (
                  <p className="text-xs text-muted-foreground py-1">
                    Không tìm thấy tin nhắn nào khớp "{debouncedSearch}"
                  </p>
                ) : (
                  (searchResults?.messages ?? []).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => jumpToMessage(m.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg bg-secondary/50 px-2.5 py-1.5 text-left text-xs hover:bg-primary/15 cursor-pointer"
                    >
                      <span className="truncate flex-1">
                        <strong className="mr-1.5">{m.sender.displayName}:</strong>
                        {m.content}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatShortTime(m.createdAt)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Banner Tin da ghim */}
        {latestPin ? (
          <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-primary/10 px-4 py-2 text-xs">
            <button
              type="button"
              onClick={() => jumpToMessage(latestPin.messageId)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-85 cursor-pointer"
            >
              <Pin className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="font-semibold text-primary shrink-0">Tin ghim:</span>
              <span className="truncate text-foreground">
                {latestPin.message.content || '[Phương tiện đính kèm]'}
              </span>
            </button>

            {pins.length > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setDrawerTab('pins');
                  setInfoDrawerOpen(true);
                }}
                className="shrink-0 rounded-full bg-background/60 px-2 py-0.5 text-[10px] font-semibold hover:bg-background cursor-pointer"
              >
                +{pins.length - 1} ghim
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Khung tin nhan 60fps */}
        <VirtualMessageList
          conversationId={conversation.id}
          myUserId={user.id}
          isGroup={conversation.type === 'GROUP'}
          messages={messages}
          hasMoreOlder={room?.hasMoreOlder ?? false}
          isLoadingInitial={room?.isLoadingInitial ?? true}
          isLoadingOlder={room?.isLoadingOlder ?? false}
          highlightedMessageId={highlightedMessageId}
          jumpRequest={jumpRequest}
          onReply={(m) => useChatStore.getState().setReplyTarget(conversation.id, m)}
          onReact={handleReact}
          onTogglePin={handleTogglePin}
          onEditSave={handleEditSave}
          onForward={setForwardTarget}
          onRecall={handleRecall}
          onDeleteForMe={handleDeleteForMe}
          onRetry={handleRetry}
          onJumpToMessage={jumpToMessage}
          onOpenLightbox={setLightboxAtt}
        />

        {/* Thanh soan thao */}
        <Composer
          conversationId={conversation.id}
          isGroup={conversation.type === 'GROUP'}
          isAiCopilot={isAiCopilotRoom}
          replyTarget={replyTarget}
          droppedFiles={droppedFiles}
          onClearDroppedFiles={() => setDroppedFiles([])}
          onCancelReply={() =>
            useChatStore.getState().setReplyTarget(conversation.id, null)
          }
          onOpenPollModal={() => setPollModalOpen(true)}
          onTypingSignal={handleTypingSignal}
          onSend={handleSend}
        />
      </motion.div>

      {/* Right Slide Info Drawer */}
      <AnimatePresence>
        {infoDrawerOpen ? (
          <InfoDrawer
            conversation={conversation}
            friends={friends}
            initialTab={drawerTab}
            onClose={() => setInfoDrawerOpen(false)}
            onJumpToMessage={jumpToMessage}
            onOpenLightbox={setLightboxAtt}
          />
        ) : null}
      </AnimatePresence>

      {/* Modals */}
      <MediaLightbox
        attachment={lightboxAtt}
        onClose={() => setLightboxAtt(null)}
      />
      <ForwardModal
        message={forwardTarget}
        onClose={() => setForwardTarget(null)}
      />
      <CreatePollModal
        conversationId={conversation.id}
        open={pollModalOpen}
        onOpenChange={setPollModalOpen}
      />
      <AiAssistantModal
        conversationId={conversation.id}
        open={aiModalOpen}
        onOpenChange={setAiModalOpen}
        onJumpToMessage={jumpToMessage}
      />
    </div>
  );
};
