import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Bot,
  Check,
  CheckCheck,
  Loader2,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { AI_BOT_EMAIL, type ConversationSummaryDTO } from '@pulsechat/shared';
import { openPulseAiCopilotRoom } from '@/lib/pulseAiClient';
import {
  cn,
  formatConversationTitle,
  formatShortTime,
} from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useUiStore } from '@/stores/useUiStore';
import { UserAvatar } from '@/components/ui/avatar';
import { PeekLogoBadge, PeekMark } from '@/components/ui/PeekLogo';
import { ScrollArea } from '@/components/ui/scroll-area';
import { FilterTabs } from './FilterTabs';

interface ConversationSidebarProps {
  conversations: ConversationSummaryDTO[];
  isLoading: boolean;
}

export const ConversationSidebar: React.FC<ConversationSidebarProps> = ({
  conversations,
  isLoading,
}) => {
  const queryClient = useQueryClient();
  const [openingAi, setOpeningAi] = useState(false);
  const meId = useAuthStore((s) => s.user?.id);
  const {
    activeConversationId,
    selectConversation,
    setActiveSection,
    conversationFilter,
    setConversationFilter,
    setCommandPaletteOpen,
    setCreateGroupOpen,
    typingMap,
  } = useUiStore();

  const unreadConversationsCount = useMemo(
    () => conversations.filter((c) => c.unreadCount > 0).length,
    [conversations],
  );

  const visibleConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (conversationFilter === 'unread') return c.unreadCount > 0;
      if (conversationFilter === 'group') return c.type === 'GROUP';
      return true;
    });
  }, [conversations, conversationFilter]);

  const handleOpenConversation = (conv: ConversationSummaryDTO) => {
    setActiveSection(conv.type === 'VAULT' ? 'vault' : 'messages');
    selectConversation(conv.id);
  };

  return (
    <section
      aria-label="Danh sách cuộc trò chuyện"
      className="relative flex h-full w-full md:w-[320px] lg:w-[340px] shrink-0 flex-col rounded-2xl glass-panel overflow-hidden"
    >
      <div className="accent-gradient h-[2px] w-full shrink-0 opacity-90" />
      {/* Header Sidebar */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-3">
        <div className="flex items-center gap-2">
          <PeekLogoBadge size={26} className="rounded-lg shadow-sm" />
          <span className="font-display text-lg font-bold tracking-tight">
            Đoạn chat
          </span>
          <span className="accent-gradient rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
            {conversations.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={openingAi}
            onClick={async () => {
              setOpeningAi(true);
              await openPulseAiCopilotRoom(queryClient);
              setOpeningAi(false);
            }}
            title="Trò chuyện trực tiếp 1-1 với Peek AI Copilot"
            className="inline-flex items-center gap-1 rounded-xl bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/25 transition-colors border border-primary/35 cursor-pointer disabled:opacity-60"
          >
            {openingAi ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bot className="h-3.5 w-3.5" />
            )}
            Peek AI
          </button>

          <button
            type="button"
            onClick={() => setCreateGroupOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-secondary/70 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-primary/15 hover:text-primary transition-colors border border-border/60 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Tạo nhóm
          </button>
        </div>
      </div>

      {/* Thanh tim kiem kich hoat Command Palette Ctrl + K */}
      <div className="px-4 pb-3 space-y-2.5">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex w-full items-center justify-between rounded-xl border border-border/70 bg-background/45 px-3 py-2 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Tìm cuộc trò chuyện, bạn bè...
          </span>
          <kbd className="rounded-md border border-border/70 bg-secondary/80 px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl+K
          </kbd>
        </button>

        <FilterTabs
          value={conversationFilter}
          onChange={setConversationFilter}
          unreadTotal={unreadConversationsCount}
        />
      </div>

      {/* Danh sach hoi thoai */}
      <ScrollArea className="flex-1 px-2.5 pb-2.5">
        {isLoading ? (
          <div className="space-y-2 p-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 rounded-xl p-2.5 bg-secondary/30 animate-pulse"
              >
                <div className="h-10 w-10 rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-muted" />
                  <div className="h-3 w-4/5 rounded bg-muted/70" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-4">
            <PeekMark className="h-9 w-9 text-muted-foreground/60 mb-2" />
            <p className="text-sm font-medium">Chưa có cuộc trò chuyện nào</p>
            <p className="text-xs text-muted-foreground mt-1">
              Thử đổi bộ lọc hoặc bấm Ctrl+K để bắt đầu kết nối.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {visibleConversations.map((conv) => {
              const isSelected = conv.id === activeConversationId;
              const isAiCopilot = conv.peer?.email === AI_BOT_EMAIL;
              const title = formatConversationTitle(conv);
              const typingList = typingMap[conv.id] ?? [];
              const isTyping = typingList.length > 0;
              const sentByMe = conv.lastSenderId === meId;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleOpenConversation(conv)}
                  className={cn(
                    'group flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-all cursor-pointer',
                    isSelected
                      ? 'prism-tint border border-primary/45 shadow-sm'
                      : 'border border-transparent hover:bg-accent/55',
                  )}
                >
                  {isAiCopilot ? (
                    <div className="accent-gradient accent-glow relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm">
                      <Bot className="h-5 w-5" />
                      <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-background">
                        <Sparkles className="h-2 w-2 text-white" />
                      </span>
                    </div>
                  ) : conv.type === 'VAULT' ? (
                    <div className="accent-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm">
                      <Archive className="h-4 w-4" />
                    </div>
                  ) : conv.type === 'GROUP' ? (
                    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary border border-border/80">
                      <Users className="h-4 w-4 text-primary" />
                      <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-background px-1 text-[9px] font-bold border border-border">
                        {conv.memberCount}
                      </span>
                    </div>
                  ) : (
                    <UserAvatar
                      name={title}
                      avatarUrl={conv.peer?.avatarUrl}
                      seed={conv.peer?.id || conv.id}
                      isOnline={conv.peer?.isOnline}
                      size="md"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-display text-sm font-semibold">
                        {title}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {formatShortTime(conv.lastMessageAt)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      {isTyping ? (
                        <span className="truncate text-xs font-medium text-primary animate-pulse">
                          {conv.type === 'GROUP'
                            ? `${typingList[0].displayName} đang soạn tin...`
                            : 'Đang soạn tin...'}
                        </span>
                      ) : (
                        <span className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
                          {sentByMe && conv.lastMessageType !== 'SYSTEM' ? (
                            conv.unreadCount === 0 ? (
                              <CheckCheck className="h-3 w-3 shrink-0 text-primary/80" />
                            ) : (
                              <Check className="h-3 w-3 shrink-0 text-muted-foreground" />
                            )
                          ) : null}
                          <span className="truncate">
                            {conv.lastMessagePreview || 'Bắt đầu nhắn tin ngay'}
                          </span>
                        </span>
                      )}

                      {conv.unreadCount > 0 ? (
                        <span className="accent-gradient flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white">
                          {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </section>
  );
};
