import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Archive,
  Check,
  Crown,
  Download,
  FileText,
  Image as ImageIcon,
  LogOut,
  Pencil,
  Pin,
  PinOff,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  AttachmentDTO,
  ConversationSummaryDTO,
  FriendshipDTO,
} from '@pulsechat/shared';
import {
  ApiRequestError,
  conversationApi,
  messageApi,
} from '@/lib/api';
import { formatBytes } from '@/lib/imageCompress';
import {
  formatConversationTitle,
  formatShortTime,
  resolveAssetUrl,
} from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useUiStore } from '@/stores/useUiStore';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface InfoDrawerProps {
  conversation: ConversationSummaryDTO;
  friends: FriendshipDTO[];
  initialTab?: 'members' | 'images' | 'files' | 'pins';
  onClose: () => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenLightbox: (att: AttachmentDTO) => void;
}

export const InfoDrawer: React.FC<InfoDrawerProps> = ({
  conversation,
  friends,
  initialTab = 'members',
  onClose,
  onJumpToMessage,
  onOpenLightbox,
}) => {
  const meId = useAuthStore((s) => s.user?.id);
  const selectConversation = useUiStore((s) => s.selectConversation);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState(initialTab);
  const [editingName, setEditingName] = useState(false);
  const [groupNameInput, setGroupNameInput] = useState(conversation.name || '');
  const [showAddMember, setShowAddMember] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setGroupNameInput(conversation.name || '');
    setEditingName(false);
    setShowAddMember(false);
  }, [conversation.id, conversation.name]);

  const { data: detailData } = useQuery({
    queryKey: ['conversationDetail', conversation.id],
    queryFn: () => conversationApi.detail(conversation.id),
  });

  const { data: imageData } = useQuery({
    queryKey: ['media', conversation.id, 'IMAGE'],
    queryFn: () => messageApi.media(conversation.id, 'IMAGE'),
  });

  const { data: fileData } = useQuery({
    queryKey: ['media', conversation.id, 'FILE'],
    queryFn: () => messageApi.media(conversation.id, 'FILE'),
  });

  const { data: pinsData } = useQuery({
    queryKey: ['pins', conversation.id],
    queryFn: () => messageApi.pins(conversation.id),
  });

  const participants = detailData?.participants ?? [];
  const isOwner = conversation.myRole === 'OWNER';
  const participantIds = new Set(participants.map((p) => p.userId));
  const candidatesToAdd = friends.filter(
    (f) => f.peer && !participantIds.has(f.peer.id),
  );

  const handleRenameGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = groupNameInput.trim();
    if (trimmed.length < 2) {
      toast.error('Tên nhóm tối thiểu 2 ký tự');
      return;
    }
    try {
      await conversationApi.updateGroup(conversation.id, { name: trimmed });
      setEditingName(false);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({
        queryKey: ['conversationDetail', conversation.id],
      });
      toast.success('Đã cập nhật tên nhóm');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Lỗi đổi tên nhóm');
    }
  };

  const handleAddMember = async (userId: string) => {
    try {
      await conversationApi.addMembers(conversation.id, [userId]);
      queryClient.invalidateQueries({
        queryKey: ['conversationDetail', conversation.id],
      });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast.success('Đã thêm thành viên vào nhóm');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể thêm thành viên',
      );
    }
  };

  const handleRemoveMember = async (userId: string, name: string) => {
    try {
      await conversationApi.removeMember(conversation.id, userId);
      queryClient.invalidateQueries({
        queryKey: ['conversationDetail', conversation.id],
      });
      toast.info(`Đã mời ${name} rời khỏi nhóm`);
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể xóa thành viên',
      );
    }
  };

  const handleTransferOwner = async (userId: string, name: string) => {
    try {
      await conversationApi.transferOwner(conversation.id, userId);
      queryClient.invalidateQueries({
        queryKey: ['conversationDetail', conversation.id],
      });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast.success(`Đã chuyển quyền trưởng nhóm cho ${name}`);
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể chuyển quyền',
      );
    }
  };

  const handleLeaveGroup = async () => {
    try {
      await conversationApi.leaveGroup(conversation.id);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      selectConversation(null);
      onClose();
      toast.info('Bạn đã rời khỏi nhóm');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể rời nhóm',
      );
    }
  };

  const handleUnpin = async (messageId: string) => {
    try {
      await messageApi.setPin(conversation.id, messageId, false);
      queryClient.invalidateQueries({ queryKey: ['pins', conversation.id] });
    } catch {
      toast.error('Không thể bỏ ghim');
    }
  };

  const images = imageData?.items ?? [];
  const files = fileData?.items ?? [];
  const pins = pinsData?.pins ?? [];
  const title = formatConversationTitle(conversation);

  return (
    <motion.aside
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 320, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="h-full shrink-0 overflow-hidden rounded-2xl glass-panel flex flex-col border-l border-border/60"
    >
      <div className="flex items-center justify-between border-b border-border/60 px-4 py-3.5">
        <span className="font-display text-sm font-bold">Thông tin hội thoại</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng thông tin"
          className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Header tom tat */}
      <div className="flex flex-col items-center gap-2 border-b border-border/60 px-4 py-4 text-center">
        {conversation.type === 'VAULT' ? (
          <div className="accent-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-white">
            <Archive className="h-6 w-6" />
          </div>
        ) : conversation.type === 'GROUP' ? (
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary border border-border">
            <Users className="h-6 w-6 text-primary" />
          </div>
        ) : (
          <UserAvatar
            name={title}
            avatarUrl={conversation.peer?.avatarUrl}
            seed={conversation.peer?.id || conversation.id}
            isOnline={conversation.peer?.isOnline}
            size="xl"
          />
        )}

        {editingName && conversation.type === 'GROUP' ? (
          <form onSubmit={handleRenameGroup} className="flex w-full gap-1.5 mt-1">
            <Input
              value={groupNameInput}
              onChange={(e) => setGroupNameInput(e.target.value)}
              className="h-8 text-xs"
              autoFocus
            />
            <Button type="submit" size="sm" className="h-8 px-2.5">
              <Check className="h-3.5 w-3.5" />
            </Button>
          </form>
        ) : (
          <div className="flex items-center gap-1.5">
            <h3 className="font-display text-base font-bold">{title}</h3>
            {conversation.type === 'GROUP' ? (
              <button
                type="button"
                onClick={() => setEditingName(true)}
                aria-label="Đổi tên nhóm"
                className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
              </button>
            ) : null}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          {conversation.type === 'VAULT'
            ? 'Lưu trữ riêng tư chỉ mình bạn xem'
            : conversation.type === 'GROUP'
              ? `${participants.length || conversation.memberCount} thành viên`
              : conversation.peer?.bio || conversation.peer?.email}
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
        className="flex flex-1 flex-col min-h-0 p-3"
      >
        <TabsList className="grid w-full grid-cols-4 h-9">
          <TabsTrigger value="members" className="px-1 text-[11px]">
            Thành viên
          </TabsTrigger>
          <TabsTrigger value="images" className="px-1 text-[11px]">
            Ảnh ({images.length})
          </TabsTrigger>
          <TabsTrigger value="files" className="px-1 text-[11px]">
            File ({files.length})
          </TabsTrigger>
          <TabsTrigger value="pins" className="px-1 text-[11px]">
            Ghim ({pins.length})
          </TabsTrigger>
        </TabsList>

        <ScrollArea className="flex-1 mt-3 pr-1">
          <TabsContent value="members" className="mt-0 space-y-2.5">
            {conversation.type === 'GROUP' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Danh sách ({participants.length})
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowAddMember((v) => !v)}
                    className="h-7 px-2 text-[11px]"
                  >
                    <UserPlus className="h-3 w-3" />
                    Thêm
                  </Button>
                </div>

                {showAddMember ? (
                  <div className="rounded-xl border border-primary/30 bg-primary/10 p-2 space-y-1.5">
                    <div className="text-[11px] font-semibold text-primary">
                      Chọn bạn bè thêm vào nhóm
                    </div>
                    {candidatesToAdd.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground py-1">
                        Tất cả bạn bè của bạn đều đã ở trong nhóm.
                      </p>
                    ) : (
                      candidatesToAdd.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => f.peer && handleAddMember(f.peer.id)}
                          className="flex w-full items-center justify-between rounded-lg bg-background/60 px-2 py-1.5 text-xs hover:bg-background cursor-pointer"
                        >
                          <span className="truncate">{f.peer?.displayName}</span>
                          <UserPlus className="h-3.5 w-3.5 text-primary" />
                        </button>
                      ))
                    )}
                  </div>
                ) : null}

                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/50 bg-background/35 p-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        name={p.user.displayName}
                        avatarUrl={p.user.avatarUrl}
                        seed={p.userId}
                        isOnline={p.user.isOnline}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold flex items-center gap-1">
                          {p.user.displayName}
                          {p.role === 'OWNER' ? (
                            <Crown className="h-3 w-3 text-amber-400 shrink-0" />
                          ) : null}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {p.role === 'OWNER' ? 'Trưởng nhóm' : 'Thành viên'}
                        </div>
                      </div>
                    </div>

                    {isOwner && p.userId !== meId ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Chuyển quyền trưởng nhóm"
                          onClick={() =>
                            handleTransferOwner(p.userId, p.user.displayName)
                          }
                          className="rounded-lg p-1 text-muted-foreground hover:bg-amber-500/20 hover:text-amber-400 cursor-pointer"
                        >
                          <Crown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Mời khỏi nhóm"
                          onClick={() =>
                            handleRemoveMember(p.userId, p.user.displayName)
                          }
                          className="rounded-lg p-1 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLeaveGroup}
                  className="w-full mt-2 text-rose-400 hover:bg-rose-500/15 hover:text-rose-300 border-rose-500/30"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Rời khỏi nhóm
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-xl border border-border/50 bg-background/35 p-2.5"
                  >
                    <UserAvatar
                      name={p.user.displayName}
                      avatarUrl={p.user.avatarUrl}
                      seed={p.userId}
                      isOnline={p.user.isOnline}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">
                        {p.user.displayName}
                      </div>
                      <div className="truncate text-[10px] text-muted-foreground">
                        {p.user.email}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="images" className="mt-0">
            {images.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <ImageIcon className="mx-auto h-7 w-7 opacity-40 mb-2" />
                Chưa có hình ảnh nào được chia sẻ
              </div>
            ) : (
              <div className="columns-2 gap-2 space-y-2">
                {images.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => onOpenLightbox(img)}
                    className="block w-full overflow-hidden rounded-xl border border-border/50 bg-black/20 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <img
                      src={resolveAssetUrl(img.thumbnailUrl || img.url)}
                      alt={img.fileName}
                      loading="lazy"
                      className="w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="files" className="mt-0 space-y-2">
            {files.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <FileText className="mx-auto h-7 w-7 opacity-40 mb-2" />
                Chưa có tệp tài liệu nào
              </div>
            ) : (
              files.map((f) => (
                <a
                  key={f.id}
                  href={resolveAssetUrl(f.url)}
                  download={f.fileName}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/40 p-2.5 hover:border-primary/50 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium">{f.fileName}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {formatBytes(f.sizeBytes)} · {f.senderName}
                      </div>
                    </div>
                  </div>
                  <Download className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </a>
              ))
            )}
          </TabsContent>

          <TabsContent value="pins" className="mt-0 space-y-2">
            {pins.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                <Pin className="mx-auto h-7 w-7 opacity-40 mb-2" />
                Chưa có tin nhắn nào được ghim
              </div>
            ) : (
              pins.map((pin) => (
                <div
                  key={pin.id}
                  className="rounded-xl border border-border/60 bg-background/40 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>
                      {pin.message.sender.displayName} ·{' '}
                      {formatShortTime(pin.message.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleUnpin(pin.messageId)}
                      title="Bỏ ghim"
                      className="rounded p-0.5 hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      <PinOff className="h-3 w-3" />
                    </button>
                  </div>

                  <p className="line-clamp-3 text-xs">
                    {pin.message.content || '[Hình ảnh / Tệp đính kèm]'}
                  </p>

                  <button
                    type="button"
                    onClick={() => onJumpToMessage(pin.messageId)}
                    className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Nhảy tới tin gốc →
                  </button>
                </div>
              ))
            )}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </motion.aside>
  );
};
