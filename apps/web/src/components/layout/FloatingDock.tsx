import React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Box,
  LogOut,
  MessageSquare,
  Moon,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { disconnectPulseSocket } from '@/lib/socket';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useChatStore } from '@/stores/useChatStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore, type DockSection } from '@/stores/useUiStore';
import { UserAvatar } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface FloatingDockProps {
  pendingFriendCount: number;
  vaultConversationId?: string;
}

export const FloatingDock: React.FC<FloatingDockProps> = ({
  pendingFriendCount,
  vaultConversationId,
}) => {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const queryClient = useQueryClient();
  const {
    activeSection,
    setActiveSection,
    selectConversation,
    setSettingsOpen,
    resetUi,
  } = useUiStore();
  const { themeMode, toggleThemeMode, graphics3d, cycleGraphics3d } =
    useSettingsStore();

  const handleSelectNav = (section: DockSection) => {
    setActiveSection(section);
    if (section === 'vault' && vaultConversationId) {
      selectConversation(vaultConversationId);
    } else if (section === 'contacts') {
      useUiStore.getState().setMobileShowChat(false);
    }
  };

  const handleCycle3d = () => {
    const next = cycleGraphics3d();
    const label = next === 'high' ? 'Cao' : next === 'light' ? 'Nhẹ' : 'Tắt';
    toast.success(`Chế độ đồ họa 3D: ${label}`);
  };

  const handleLogout = () => {
    disconnectPulseSocket();
    useChatStore.getState().resetAllRooms();
    queryClient.clear();
    resetUi();
    logout();
    toast.info('Đã đăng xuất khỏi PulseChat');
  };

  const navItems: Array<{
    id: DockSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'messages', label: 'Tin nhắn', icon: MessageSquare },
    {
      id: 'contacts',
      label: 'Danh bạ',
      icon: Users,
      badge: pendingFriendCount > 0 ? pendingFriendCount : undefined,
    },
    { id: 'vault', label: 'Kho cá nhân', icon: Archive },
  ];

  const graphicsBadgeText =
    graphics3d === 'high' ? '3D+' : graphics3d === 'light' ? '3D' : '2D';

  return (
    <>
      {/* Desktop Modular Floating Dock */}
      <aside
        aria-label="Thanh điều hướng chính"
        className="relative overflow-hidden hidden md:flex w-[72px] shrink-0 flex-col items-center justify-between rounded-2xl glass-panel py-3.5 px-2"
      >
        <div className="accent-gradient absolute left-0 top-0 h-[2px] w-full opacity-90" />
        <div className="flex flex-col items-center gap-4">
          {user ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="rounded-full p-0.5 ring-2 ring-primary/40 hover:ring-primary transition-all cursor-pointer"
                >
                  <UserAvatar
                    name={user.displayName}
                    avatarUrl={user.avatarUrl}
                    seed={user.id}
                    isOnline
                    size="md"
                  />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <p className="font-semibold">{user.displayName}</p>
                <p className="text-[11px] text-muted-foreground">
                  Nhấn để chỉnh hồ sơ
                </p>
              </TooltipContent>
            </Tooltip>
          ) : null}

          <div className="h-px w-8 bg-border/60" />

          <nav className="flex flex-col items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={cn(
                        'relative flex h-11 w-11 items-center justify-center rounded-xl transition-all cursor-pointer',
                        isActive
                          ? 'accent-gradient accent-glow text-white'
                          : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
                      )}
                    >
                      <Icon className="h-5 w-5" />
                      {item.badge ? (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleCycle3d}
                className="flex h-10 w-10 flex-col items-center justify-center rounded-xl text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
              >
                <Box className="h-4 w-4" />
                <span className="font-mono text-[9px] font-bold leading-none mt-0.5">
                  {graphicsBadgeText}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              Đổi nhanh 3D Mode (Cao / Nhẹ / Tắt)
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggleThemeMode}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
              >
                {themeMode === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {themeMode === 'dark' ? 'Chuyển Light Mode' : 'Chuyển Dark Mode'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Cài đặt & Giao diện</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleLogout}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-destructive/15 hover:text-destructive transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Đăng xuất</TooltipContent>
          </Tooltip>
        </div>
      </aside>
    </>
  );
};
