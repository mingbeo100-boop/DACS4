import React, { useRef, useState } from 'react';
import {
  Activity,
  Box,
  Camera,
  Loader2,
  Moon,
  Palette,
  PlayCircle,
  Sun,
  User as UserIcon,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { GraphicsMode } from '@pulsechat/shared';
import { THEME_OPTIONS } from '@/config/themes';
import { ApiRequestError, authApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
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
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const GRAPHICS_CHOICES: Array<{
  id: GraphicsMode;
  title: string;
  desc: string;
}> = [
  { id: 'high', title: 'Cao', desc: 'Shader + MeshPhysical + DPR 1.5' },
  { id: 'light', title: 'Nhẹ', desc: 'Tối ưu pin, DPR 1.0, giảm lưới' },
  { id: 'off', title: 'Tắt', desc: 'Nền CSS Gradient mượt nhẹ tối đa' },
];

export const SettingsModal: React.FC = () => {
  const { settingsOpen, setSettingsOpen, setIntroOpen } = useUiStore();
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const {
    themeMode,
    setThemeMode,
    accentTheme,
    setAccentTheme,
    graphics3d,
    setGraphics3d,
    webglSupported,
    showPerformanceHud,
    setShowPerformanceHud,
    soundEnabled,
    setSoundEnabled,
  } = useSettingsStore();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (settingsOpen && user) {
      setDisplayName(user.displayName);
      setBio(user.bio || '');
    }
  }, [settingsOpen, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authApi.updateProfile({ displayName, bio });
      updateUser(res.user);
      toast.success('Đã cập nhật hồ sơ cá nhân');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể lưu hồ sơ',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const res = await authApi.uploadAvatar(file);
      updateUser(res.user);
      toast.success('Đã cập nhật ảnh đại diện mới');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Tải ảnh đại diện thất bại',
      );
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  return (
    <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cài đặt PulseChat</DialogTitle>
          <DialogDescription>
            Tùy chỉnh hồ sơ cá nhân, giao diện UI Max, đồ họa Three.js và Performance HUD.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="appearance" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="appearance" className="gap-1.5">
              <Palette className="h-3.5 w-3.5" />
              Giao diện & 3D
            </TabsTrigger>
            <TabsTrigger value="profile" className="gap-1.5">
              <UserIcon className="h-3.5 w-3.5" />
              Hồ sơ cá nhân
            </TabsTrigger>
          </TabsList>

          <TabsContent value="appearance" className="space-y-5 pt-2">
            {/* Dark / Light Mode */}
            <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/40 p-3.5">
              <div className="flex items-center gap-3">
                {themeMode === 'dark' ? (
                  <Moon className="h-5 w-5 text-primary" />
                ) : (
                  <Sun className="h-5 w-5 text-amber-500" />
                )}
                <div>
                  <div className="text-sm font-semibold">Chế độ nền tối (Dark Mode)</div>
                  <div className="text-xs text-muted-foreground">
                    Dark-first #07090F hoặc Light Mode tương phản cao
                  </div>
                </div>
              </div>
              <Switch
                checked={themeMode === 'dark'}
                onCheckedChange={(checked) =>
                  setThemeMode(checked ? 'dark' : 'light')
                }
              />
            </div>

            {/* 4 Accent Themes */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Màu chủ đề (đồng bộ shader WebGL)
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {THEME_OPTIONS.map((t) => {
                  const active = accentTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAccentTheme(t.id)}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer',
                        active
                          ? 'border-primary bg-primary/15 shadow-sm'
                          : 'border-border/70 bg-background/40 hover:bg-accent/60',
                      )}
                    >
                      <span
                        className="h-6 w-6 shrink-0 rounded-full ring-2 ring-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${t.primaryHex}, ${t.secondaryHex}, ${t.tertiaryHex})`,
                        }}
                      />
                      <span className="text-xs font-semibold">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D Mode: Cao / Nhe / Tat */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Box className="h-3.5 w-3.5" />
                  Hiệu ứng 3D (Three.js)
                </span>
                {!webglSupported ? (
                  <span className="text-[11px] text-amber-400">
                    Trình duyệt không hỗ trợ WebGL
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {GRAPHICS_CHOICES.map((opt) => {
                  const active = graphics3d === opt.id;
                  const disabled = !webglSupported && opt.id !== 'off';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setGraphics3d(opt.id)}
                      className={cn(
                        'rounded-xl border p-2.5 text-left transition-all cursor-pointer disabled:opacity-40',
                        active
                          ? 'border-primary bg-primary/15'
                          : 'border-border/70 bg-background/40 hover:bg-accent/60',
                      )}
                    >
                      <div className="text-xs font-bold">{opt.title}</div>
                      <div className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Performance HUD */}
            <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/40 p-3.5">
              <div className="flex items-center gap-3">
                <Activity className="h-5 w-5 text-emerald-400" />
                <div>
                  <div className="text-sm font-semibold">Performance HUD</div>
                  <div className="text-xs text-muted-foreground">
                    Hiển thị độ trễ Socket (ms) & tốc độ khung hình FPS
                  </div>
                </div>
              </div>
              <Switch
                checked={showPerformanceHud}
                onCheckedChange={setShowPerformanceHud}
              />
            </div>

            {/* Am thanh hieu ung */}
            <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/40 p-3.5">
              <div className="flex items-center gap-3">
                <Volume2 className="h-5 w-5 text-primary" />
                <div>
                  <div className="text-sm font-semibold">Âm thanh hiệu ứng</div>
                  <div className="text-xs text-muted-foreground">
                    Nhạc chuông, gửi/nhận tin, chọc nhẹ & tung xúc xắc
                  </div>
                </div>
              </div>
              <Switch
                checked={soundEnabled}
                onCheckedChange={setSoundEnabled}
              />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSettingsOpen(false);
                setIntroOpen(true);
              }}
              className="w-full justify-center gap-2"
            >
              <PlayCircle className="h-4 w-4 text-primary" />
              Xem lại màn hình Giới thiệu ứng dụng (24s)
            </Button>
          </TabsContent>

          <TabsContent value="profile" className="space-y-4 pt-2">
            {user ? (
              <>
                <div className="flex items-center gap-4 rounded-2xl border border-border/60 bg-background/40 p-4">
                  <div className="relative">
                    <UserAvatar
                      name={user.displayName}
                      avatarUrl={user.avatarUrl}
                      seed={user.id}
                      isOnline
                      size="xl"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={uploadingAvatar}
                      className="accent-gradient absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full text-white shadow-md cursor-pointer"
                    >
                      {uploadingAvatar ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarSelected}
                      className="hidden"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-bold">
                      {user.displayName}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Tên hiển thị
                    </label>
                    <Input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Trạng thái cá nhân
                    </label>
                    <Input
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Chia sẻ trạng thái hiện tại..."
                    />
                  </div>
                  <div className="flex justify-end pt-2">
                    <Button type="submit" disabled={saving}>
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        'Lưu thay đổi'
                      )}
                    </Button>
                  </div>
                </form>
              </>
            ) : null}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
