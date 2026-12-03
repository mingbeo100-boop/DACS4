import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, Loader2 } from 'lucide-react';
import type { AttachmentDTO, MessageDTO, ReactionEmoji } from '@pulsechat/shared';
import { useChatStore } from '@/stores/useChatStore';
import { MessageBubble } from './MessageBubble';

interface VirtualMessageListProps {
  conversationId: string;
  myUserId: string;
  isGroup: boolean;
  messages: MessageDTO[];
  hasMoreOlder: boolean;
  isLoadingInitial: boolean;
  isLoadingOlder: boolean;
  highlightedMessageId: string | null;
  jumpRequest: { messageId: string; nonce: number } | null;
  onReply: (msg: MessageDTO) => void;
  onReact: (messageId: string, emoji: ReactionEmoji) => void;
  onTogglePin: (messageId: string, currentlyPinned: boolean) => void;
  onEditSave: (messageId: string, newContent: string) => Promise<void>;
  onForward: (msg: MessageDTO) => void;
  onRecall: (messageId: string) => void;
  onDeleteForMe: (messageId: string) => void;
  onRetry: (msg: MessageDTO) => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenLightbox: (att: AttachmentDTO) => void;
  onReachBottom?: () => void;
}

const GROUP_GAP_MS = 3 * 60 * 1000;

function estimateMessageHeight(msg: MessageDTO): number {
  let h = 58;
  if (msg.type === 'SYSTEM') return 36;
  if (msg.type === 'POLL') return 220;
  if (msg.type === 'GAME') return 120;
  if (msg.type === 'AUDIO') return 84;
  if (msg.replyTo) h += 50;
  if (msg.attachments.some((a) => a.kind === 'IMAGE')) h += 215;
  if (msg.attachments.some((a) => a.kind === 'FILE')) h += 58;
  if (msg.content.includes('```')) h += 130;
  if (msg.content.length > 90) h += Math.min(180, Math.ceil(msg.content.length / 45) * 20);
  if (msg.reactions.length > 0) h += 26;
  return h;
}

export const VirtualMessageList: React.FC<VirtualMessageListProps> = ({
  conversationId,
  myUserId,
  isGroup,
  messages,
  hasMoreOlder,
  isLoadingInitial,
  isLoadingOlder,
  highlightedMessageId,
  jumpRequest,
  onReply,
  onReact,
  onTogglePin,
  onEditSave,
  onForward,
  onRecall,
  onDeleteForMe,
  onRetry,
  onJumpToMessage,
  onOpenLightbox,
  onReachBottom,
}) => {
  const parentRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const unreadBelow = useChatStore((s) => s.unreadBelowByConv[conversationId] ?? 0);
  const clearUnreadBelow = useChatStore((s) => s.clearUnreadBelow);
  const loadOlderMessages = useChatStore((s) => s.loadOlderMessages);

  const isNearBottomRef = useRef(true);
  const initialScrolledConvRef = useRef<string | null>(null);
  const prevFirstIdRef = useRef<string | null>(null);
  const prevLastIdRef = useRef<string | null>(null);
  const prependSnapshotRef = useRef<{
    scrollHeight: number;
    scrollTop: number;
  } | null>(null);

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => estimateMessageHeight(messages[index]),
    measureElement: (el) => el.getBoundingClientRect().height,
    getItemKey: (index) => messages[index].id,
    overscan: 8,
  });

  const scrollToBottom = useCallback(
    (smooth = false) => {
      if (messages.length === 0) return;
      virtualizer.scrollToIndex(messages.length - 1, {
        align: 'end',
        behavior: smooth ? 'smooth' : 'auto',
      });
      requestAnimationFrame(() => {
        const el = parentRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });
      clearUnreadBelow(conversationId);
      setShowScrollBottom(false);
      isNearBottomRef.current = true;
    },
    [messages.length, virtualizer, clearUnreadBelow, conversationId],
  );

  useEffect(() => {
    initialScrolledConvRef.current = null;
    prevFirstIdRef.current = null;
    prevLastIdRef.current = null;
    prependSnapshotRef.current = null;
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  }, [conversationId]);

  useLayoutEffect(() => {
    const el = parentRef.current;
    if (!el || messages.length === 0) return;

    const firstId = messages[0]?.id ?? null;
    const lastMsg = messages[messages.length - 1];
    const lastId = lastMsg?.id ?? null;

    if (initialScrolledConvRef.current !== conversationId) {
      initialScrolledConvRef.current = conversationId;
      prevFirstIdRef.current = firstId;
      prevLastIdRef.current = lastId;
      scrollToBottom(false);
      return;
    }

    if (
      prependSnapshotRef.current &&
      firstId &&
      prevFirstIdRef.current &&
      firstId !== prevFirstIdRef.current
    ) {
      const snap = prependSnapshotRef.current;
      const delta = el.scrollHeight - snap.scrollHeight;
      el.scrollTop = snap.scrollTop + delta;
      prependSnapshotRef.current = null;
    } else if (lastId && lastId !== prevLastIdRef.current) {
      if (lastMsg.senderId === myUserId || isNearBottomRef.current) {
        scrollToBottom(true);
      }
    }

    prevFirstIdRef.current = firstId;
    prevLastIdRef.current = lastId;
  }, [conversationId, messages, myUserId, scrollToBottom]);

  useEffect(() => {
    if (!jumpRequest) return;
    const idx = messages.findIndex((m) => m.id === jumpRequest.messageId);
    if (idx !== -1) {
      virtualizer.scrollToIndex(idx, { align: 'center', behavior: 'smooth' });
    }
  }, [jumpRequest, messages, virtualizer]);

  const handleScroll = useCallback(() => {
    const el = parentRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 140;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(distanceFromBottom > 320);

    if (nearBottom && unreadBelow > 0) {
      clearUnreadBelow(conversationId);
      onReachBottom?.();
    }

    if (
      el.scrollTop < 120 &&
      hasMoreOlder &&
      !isLoadingOlder &&
      messages.length > 0
    ) {
      prependSnapshotRef.current = {
        scrollHeight: el.scrollHeight,
        scrollTop: el.scrollTop,
      };
      loadOlderMessages(conversationId);
    }
  }, [
    unreadBelow,
    clearUnreadBelow,
    conversationId,
    onReachBottom,
    hasMoreOlder,
    isLoadingOlder,
    messages.length,
    loadOlderMessages,
  ]);

  if (isLoadingInitial && messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col justify-end gap-3 p-5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}
          >
            <div className="h-11 w-56 rounded-2xl bg-secondary/60 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div className="relative flex-1 min-h-0">
      <div
        ref={parentRef}
        onScroll={handleScroll}
        className="h-full w-full overflow-y-auto custom-scrollbar py-3"
      >
        {isLoadingOlder ? (
          <div className="flex items-center justify-center gap-2 py-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Đang tải thêm 30 tin nhắn cũ...
          </div>
        ) : !hasMoreOlder && messages.length >= 30 ? (
          <div className="py-2 text-center text-[11px] text-muted-foreground">
            Đã hiển thị toàn bộ lịch sử trò chuyện
          </div>
        ) : null}

        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualItems.map((virtualRow) => {
            const msg = messages[virtualRow.index];
            const prev = messages[virtualRow.index - 1];
            const next = messages[virtualRow.index + 1];

            const sameAsPrev =
              Boolean(prev) &&
              prev.type !== 'SYSTEM' &&
              msg.type !== 'SYSTEM' &&
              prev.senderId === msg.senderId &&
              new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() <=
                GROUP_GAP_MS;

            const sameAsNext =
              Boolean(next) &&
              next.type !== 'SYSTEM' &&
              msg.type !== 'SYSTEM' &&
              next.senderId === msg.senderId &&
              new Date(next.createdAt).getTime() - new Date(msg.createdAt).getTime() <=
                GROUP_GAP_MS;

            return (
              <div
                key={msg.id}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                <MessageBubble
                  message={msg}
                  isMe={msg.senderId === myUserId}
                  isGroup={isGroup}
                  isFirstInGroup={!sameAsPrev}
                  isLastInGroup={!sameAsNext}
                  isHighlighted={msg.id === highlightedMessageId}
                  onReply={onReply}
                  onReact={onReact}
                  onTogglePin={onTogglePin}
                  onEditSave={onEditSave}
                  onForward={onForward}
                  onRecall={onRecall}
                  onDeleteForMe={onDeleteForMe}
                  onRetry={onRetry}
                  onJumpToMessage={onJumpToMessage}
                  onOpenLightbox={onOpenLightbox}
                />
              </div>
            );
          })}
        </div>
      </div>

      {showScrollBottom ? (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="glass-panel-strong absolute bottom-4 right-5 z-20 flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold shadow-xl hover:border-primary/60 transition-all cursor-pointer"
        >
          <ArrowDown className="h-3.5 w-3.5 text-primary" />
          {unreadBelow > 0 ? (
            <span className="text-primary">{unreadBelow} tin mới</span>
          ) : (
            <span>Xuống cuối</span>
          )}
        </button>
      ) : null}
    </div>
  );
};
