import React, { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Forward, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import type { ConversationSummaryDTO, MessageDTO } from '@pulsechat/shared';
import { normalizeSearchText } from '@pulsechat/shared';
import { ApiRequestError, messageApi } from '@/lib/api';
import { cn, formatConversationTitle } from '@/lib/utils';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

interface ForwardModalProps {
  message: MessageDTO | null;
  onClose: () => void;
}

export const ForwardModal: React.FC<ForwardModalProps> = ({
  message,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const cached = queryClient.getQueryData<{
    conversations: ConversationSummaryDTO[];
  }>(['conversations']);
  const conversations = cached?.conversations ?? [];

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return conversations.filter((c) => {
      if (c.id === message?.conversationId) return false;
      if (!q) return true;
      return normalizeSearchText(formatConversationTitle(c)).includes(q);
    });
  }, [conversations, search, message?.conversationId]);

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleConfirm = async () => {
    if (!message || selectedIds.length === 0) return;
    setSubmitting(true);
    try {
      const res = await messageApi.forward(message.id, selectedIds);
      toast.success(`Đã chuyển tiếp tới ${res.count} cuộc trò chuyện`);
      setSelectedIds([]);
      setSearch('');
      onClose();
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Chuyển tiếp thất bại',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(message)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Forward className="h-5 w-5 text-primary" />
            Chuyển tiếp tin nhắn
          </DialogTitle>
          <DialogDescription>
            Chọn một hoặc nhiều cuộc trò chuyện để gửi tiếp nội dung này.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm cuộc trò chuyện..."
            className="pl-10"
          />
        </div>

        <ScrollArea className="h-56 rounded-xl border border-border/60 bg-background/40 p-2">
          <div className="space-y-1">
            {filtered.map((conv) => {
              const title = formatConversationTitle(conv);
              const checked = selectedIds.includes(conv.id);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => toggle(conv.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                    checked
                      ? 'bg-primary/15 border border-primary/40'
                      : 'hover:bg-accent/60 border border-transparent',
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      name={title}
                      avatarUrl={conv.peer?.avatarUrl}
                      seed={conv.id}
                      size="sm"
                    />
                    <span className="truncate text-sm font-medium">{title}</span>
                  </div>
                  <div
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-md border',
                      checked
                        ? 'accent-gradient border-transparent text-white'
                        : 'border-border/80',
                    )}
                  >
                    {checked ? <Check className="h-3.5 w-3.5" /> : null}
                  </div>
                </button>
              );
            })}
          </div>
        </ScrollArea>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={submitting || selectedIds.length === 0}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              `Chuyển tiếp (${selectedIds.length})`
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
