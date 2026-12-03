import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { FriendshipDTO } from '@pulsechat/shared';
import { ApiRequestError, conversationApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/useUiStore';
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

interface CreateGroupModalProps {
  friends: FriendshipDTO[];
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  friends,
}) => {
  const { createGroupOpen, setCreateGroupOpen, selectConversation, setActiveSection } =
    useUiStore();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Tên nhóm phải có ít nhất 2 ký tự');
      return;
    }
    if (selectedIds.length < 2) {
      toast.error('Vui lòng chọn thêm ít nhất 2 bạn bè để tạo nhóm');
      return;
    }

    setSubmitting(true);
    try {
      const { conversation } = await conversationApi.createGroup({
        name: name.trim(),
        memberIds: selectedIds,
      });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast.success(`Đã tạo nhóm "${conversation.name}"`);
      setActiveSection('messages');
      selectConversation(conversation.id);
      setName('');
      setSelectedIds([]);
      setCreateGroupOpen(false);
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể tạo nhóm',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Tạo nhóm trò chuyện mới
          </DialogTitle>
          <DialogDescription>
            Đặt tên nhóm và chọn ít nhất 2 thành viên từ danh sách bạn bè.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Tên nhóm
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Nhóm Backend PulseChat"
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">
                Chọn thành viên ({selectedIds.length} đã chọn)
              </span>
            </div>

            <ScrollArea className="h-52 rounded-xl border border-border/70 bg-background/40 p-2">
              {friends.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Bạn chưa có bạn bè nào. Hãy kết bạn trong mục Danh bạ trước.
                </p>
              ) : (
                <div className="space-y-1">
                  {friends.map((f) => {
                    const peer = f.peer;
                    if (!peer) return null;
                    const checked = selectedIds.includes(peer.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => toggleMember(peer.id)}
                        className={cn(
                          'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                          checked
                            ? 'bg-primary/15 border border-primary/40'
                            : 'hover:bg-accent/60 border border-transparent',
                        )}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={peer.displayName}
                            avatarUrl={peer.avatarUrl}
                            seed={peer.id}
                            isOnline={peer.isOnline}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">
                              {peer.displayName}
                            </div>
                            <div className="truncate text-[11px] text-muted-foreground">
                              {peer.email}
                            </div>
                          </div>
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
              )}
            </ScrollArea>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreateGroupOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting || selectedIds.length < 2}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Tạo nhóm ngay'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
