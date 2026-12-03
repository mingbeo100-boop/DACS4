import React, { useEffect } from 'react';
import {
  Archive,
  Box,
  MessageSquare,
  Moon,
  Palette,
  Settings,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ConversationSummaryDTO, FriendshipDTO } from '@pulsechat/shared';
import { toast } from 'sonner';
import { THEME_OPTIONS } from '@/config/themes';
import { conversationApi } from '@/lib/api';
import { formatConversationTitle } from '@/lib/utils';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { UserAvatar } from '@/components/ui/avatar';

interface CommandPaletteProps {
  conversations: ConversationSummaryDTO[];
  friends: FriendshipDTO[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  conversations,
  friends,
}) => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    selectConversation,
    setActiveSection,
    setSettingsOpen,
    setCreateGroupOpen,
  } = useUiStore();

  const {
    themeMode,
    toggleThemeMode,
    setAccentTheme,
    cycleGraphics3d,
  } = useSettingsStore();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!useUiStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setCommandPaletteOpen]);

  const handleOpenFriendChat = async (friendId: string) => {
    try {
      const { conversation } = await conversationApi.createDirect(friendId);
      setActiveSection('messages');
      selectConversation(conversation.id);
      setCommandPaletteOpen(false);
    } catch {
      toast.error('Không thể mở cuộc trò chuyện');
    }
  };

  return (
    <Dialog open={commandPaletteOpen} onOpenChange={setCommandPaletteOpen}>
      <DialogContent className="p-0 overflow-hidden max-w-xl">
        <DialogTitle className="sr-only">Tìm kiếm nhanh PulseChat</DialogTitle>
        <Command>
          <CommandInput placeholder="Tìm cuộc trò chuyện, bạn bè, lệnh nhanh..." />
          <CommandList>
            <CommandEmpty>Không tìm thấy kết quả phù hợp.</CommandEmpty>

            {conversations.length > 0 ? (
              <CommandGroup heading="Cuộc trò chuyện">
                {conversations.map((conv) => {
                  const title = formatConversationTitle(conv);
                  return (
                    <CommandItem
                      key={conv.id}
                      value={`${title} ${conv.lastMessagePreview ?? ''}`}
                      onSelect={() => {
                        setActiveSection(conv.type === 'VAULT' ? 'vault' : 'messages');
                        selectConversation(conv.id);
                        setCommandPaletteOpen(false);
                      }}
                    >
                      {conv.type === 'VAULT' ? (
                        <Archive className="h-4 w-4 text-primary" />
                      ) : conv.type === 'GROUP' ? (
                        <Users className="h-4 w-4 text-primary" />
                      ) : (
                        <MessageSquare className="h-4 w-4 text-primary" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{title}</div>
                        {conv.lastMessagePreview ? (
                          <div className="truncate text-xs text-muted-foreground">
                            {conv.lastMessagePreview}
                          </div>
                        ) : null}
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}

            {friends.length > 0 ? (
              <CommandGroup heading="Bạn bè">
                {friends.map((f) => {
                  const peer = f.peer;
                  if (!peer) return null;
                  return (
                    <CommandItem
                      key={f.id}
                      value={`${peer.displayName} ${peer.email}`}
                      onSelect={() => handleOpenFriendChat(peer.id)}
                    >
                      <UserAvatar
                        name={peer.displayName}
                        avatarUrl={peer.avatarUrl}
                        seed={peer.id}
                        isOnline={peer.isOnline}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{peer.displayName}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {peer.email}
                        </div>
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ) : null}

            <CommandGroup heading="Thao tác nhanh">
              <CommandItem
                onSelect={() => {
                  setCreateGroupOpen(true);
                  setCommandPaletteOpen(false);
                }}
              >
                <UserPlus className="h-4 w-4" />
                Tạo nhóm trò chuyện mới
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setActiveSection('contacts');
                  setCommandPaletteOpen(false);
                }}
              >
                <Users className="h-4 w-4" />
                Mở Danh bạ & Kết bạn
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  toggleThemeMode();
                  setCommandPaletteOpen(false);
                }}
              >
                {themeMode === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
                {themeMode === 'dark' ? 'Chuyển sang Light Mode' : 'Chuyển sang Dark Mode'}
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  const next = cycleGraphics3d();
                  toast.success(
                    `Đã chuyển 3D Mode: ${next === 'high' ? 'Cao' : next === 'light' ? 'Nhẹ' : 'Tắt'}`,
                  );
                  setCommandPaletteOpen(false);
                }}
              >
                <Box className="h-4 w-4" />
                Đổi chế độ đồ họa Three.js
              </CommandItem>
              {THEME_OPTIONS.map((t) => (
                <CommandItem
                  key={t.id}
                  onSelect={() => {
                    setAccentTheme(t.id);
                    toast.success(`Đã áp dụng chủ đề ${t.label}`);
                    setCommandPaletteOpen(false);
                  }}
                >
                  <Palette className="h-4 w-4" />
                  Chủ đề: {t.label}
                </CommandItem>
              ))}
              <CommandItem
                onSelect={() => {
                  setSettingsOpen(true);
                  setCommandPaletteOpen(false);
                }}
              >
                <Settings className="h-4 w-4" />
                Mở Cài đặt chi tiết
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
};
