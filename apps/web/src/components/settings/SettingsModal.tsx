import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Box,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Moon,
  Palette,
  PlayCircle,
  Sparkles,
  Sun,
  User as UserIcon,
  Volume2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  AiProvider,
  AiStatusDTO,
  AiTestResultDTO,
  GraphicsMode,
} from '@pulsechat/shared';
import { THEME_OPTIONS } from '@/config/themes';
import { ApiRequestError, aiApi, authApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore, type SettingsTab } from '@/stores/useUiStore';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { PeekMark } from '@/components/ui/PeekLogo';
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

const AI_PROVIDER_CHOICES: Array<{
  id: AiProvider;
  title: string;
  desc: string;
}> = [
  { id: 'auto', title: 'Tự động', desc: 'Nhận diện Gemini / OpenAI Key' },
  { id: 'gemini', title: 'Google Gemini', desc: 'gemini-3.5-flash-lite / 3.5-flash' },
  { id: 'openai', title: 'OpenAI', desc: 'gpt-4o-mini / gpt-4o' },
];

const MODEL_PRESETS: Record<'gemini' | 'openai', string[]> = {
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
};

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    setSettingsTab,
    setIntroOpen,
    requestSplashReplay,
  } = useUiStore();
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
    splashOncePerSession,
    setSplashOncePerSession,
    aiProvider,
    setAiProvider,
    aiApiKey,
    setAiApiKey,
    aiModel,
    setAiModel,
  } = useSettingsStore();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatusDTO | null>(null);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<
    (AiTestResultDTO & { errorText?: string }) | null
  >(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (settingsOpen && user) {
      setDisplayName(user.displayName);
      setBio(user.bio || '');
    }
  }, [settingsOpen, user]);

  useEffect(() => {
    if (!settingsOpen) return;
    setAiTestResult(null);
    aiApi
      .status()
      .then((res) => setAiStatus(res.status))
      .catch(() => setAiStatus(null));
  }, [settingsOpen]);

  const effectiveTestProvider: 'gemini' | 'openai' =
    aiProvider === 'openai' ||
    (aiProvider === 'auto' && aiApiKey.trim().startsWith('sk-'))
      ? 'openai'
      : 'gemini';

  const handleTestAi = async () => {
    const cleanKey = aiApiKey.trim();
    if (!cleanKey) {
      toast.error('Hãy nhập API Key Gemini hoặc OpenAI để kiểm tra kết nối');
      return;
    }
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await aiApi.test({
        provider: effectiveTestProvider,
        apiKey: cleanKey,
        model: aiModel.trim() || undefined,
      });
      setAiTestResult(res.result);
      toast.success(`Kết nối ${res.result.provider.toUpperCase()} thành công (${res.result.latencyMs}ms)`);
    } catch (err) {
      const msg =
        err instanceof ApiRequestError
          ? err.message
          : 'Không thể kết nối tới nhà cung cấp AI';
      setAiTestResult({
        ok: false,
        provider: effectiveTestProvider,
        model: aiModel.trim() || 'default',
        latencyMs: 0,
        message: msg,
        errorText: msg,
      });
      toast.error(msg);
    } finally {
      setTestingAi(false);
    }
  };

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
          <DialogTitle>Cài đặt Peek</DialogTitle>
          <DialogDescription>
            Tùy chỉnh hồ sơ cá nhân, giao diện UI Max, đồ họa Three.js và Performance HUD.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={settingsTab}
          onValueChange={(v) => setSettingsTab(v as SettingsTab)}
          className="w-full"
        >
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="appearance" className="gap-1.5 text-xs">
              <Palette className="h-3.5 w-3.5" />
              Giao diện & 3D
            </TabsTrigger>
            <TabsTrigger value="ai" className="gap-1.5 text-xs">
              <Bot className="h-3.5 w-3.5" />
              Peek AI & LLM
            </TabsTrigger>
            <TabsTrigger value="profile" className="gap-1.5 text-xs">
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

            {/* Tuy chon chi hien Splash 1 lan moi phien */}
            <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-background/40 p-3.5">
              <div className="flex items-center gap-3">
                <PeekMark className="h-5 w-5 text-primary" />
                <div>
                  <div className="text-sm font-semibold">Splash chỉ hiện 1 lần / phiên</div>
                  <div className="text-xs text-muted-foreground">
                    Lưu trạng thái sessionStorage để F5 nhiều lần không chạy lại
                  </div>
                </div>
              </div>
              <Switch
                checked={splashOncePerSession}
                onCheckedChange={setSplashOncePerSession}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSettingsOpen(false);
                  if (window.peekDesktop?.replaySplash) {
                    window.peekDesktop.replaySplash();
                  } else {
                    requestSplashReplay();
                  }
                }}
                className="w-full justify-center gap-2"
              >
                <PeekMark className="h-4 w-4 text-primary" />
                Xem lại Splash Screen
              </Button>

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
                Xem lại Intro 3D (48s)
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="ai" className="space-y-4 pt-2 max-h-[68vh] overflow-y-auto pr-1 custom-scrollbar">
            {/* Trang thai Server .env */}
            <div className="rounded-2xl border border-primary/25 bg-primary/10 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  Động cơ LLM đang hoạt động
                </span>
                <span className="rounded-full bg-background/70 px-2 py-0.5 font-mono text-[10px]">
                  {aiApiKey.trim()
                    ? `Client Key (${effectiveTestProvider})`
                    : aiStatus?.defaultProvider && aiStatus.defaultProvider !== 'local'
                      ? `Server .env (${aiStatus.defaultProvider})`
                      : 'Dự phòng nội bộ'}
                </span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Bạn có thể điền <code className="font-mono text-foreground">GEMINI_API_KEY</code> hoặc{' '}
                <code className="font-mono text-foreground">OPENAI_API_KEY</code> vào{' '}
                <code className="font-mono text-foreground">apps/server/.env</code> hoặc dán key trực tiếp bên dưới.
              </p>
              {aiStatus ? (
                <div className="flex flex-wrap gap-2 pt-1 font-mono text-[10px]">
                  <span
                    className={cn(
                      'rounded-md px-2 py-0.5 border',
                      aiStatus.hasServerGeminiKey
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : 'border-border/70 bg-background/50 text-muted-foreground',
                    )}
                  >
                    .env Gemini: {aiStatus.hasServerGeminiKey ? 'Đã cấu hình' : 'Chưa có'}
                  </span>
                  <span
                    className={cn(
                      'rounded-md px-2 py-0.5 border',
                      aiStatus.hasServerOpenaiKey
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : 'border-border/70 bg-background/50 text-muted-foreground',
                    )}
                  >
                    .env OpenAI: {aiStatus.hasServerOpenaiKey ? 'Đã cấu hình' : 'Chưa có'}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Chon Nha cung cap */}
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Nhà cung cấp AI
              </div>
              <div className="grid grid-cols-3 gap-2">
                {AI_PROVIDER_CHOICES.map((p) => {
                  const active = aiProvider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAiProvider(p.id);
                        setAiTestResult(null);
                      }}
                      className={cn(
                        'rounded-xl border p-2.5 text-left transition-all cursor-pointer',
                        active
                          ? 'border-primary bg-primary/15'
                          : 'border-border/70 bg-background/40 hover:bg-accent/60',
                      )}
                    >
                      <div className="text-xs font-bold">{p.title}</div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground leading-snug">
                        {p.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nhap API Key */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <KeyRound className="h-3.5 w-3.5" />
                  API Key cá nhân (lưu an toàn trên trình duyệt)
                </label>
                {aiApiKey ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAiApiKey('');
                      setAiTestResult(null);
                      toast.info('Đã xóa API Key khỏi trình duyệt');
                    }}
                    className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                  >
                    Xóa key
                  </button>
                ) : null}
              </div>
              <div className="relative flex items-center">
                <Input
                  type={showKey ? 'text' : 'password'}
                  value={aiApiKey}
                  onChange={(e) => {
                    setAiApiKey(e.target.value);
                    setAiTestResult(null);
                  }}
                  placeholder="AIza... (Google Gemini) hoặc sk-... (OpenAI)"
                  className="pr-10 font-mono text-xs"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                  className="absolute right-2.5 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Chon Model */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">
                Model AI (để trống để dùng mặc định)
              </label>
              <Input
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder={
                  effectiveTestProvider === 'openai'
                    ? aiStatus?.defaultOpenaiModel || 'gpt-4o-mini'
                    : aiStatus?.defaultGeminiModel || 'gemini-3.5-flash-lite'
                }
                className="font-mono text-xs"
              />
              <div className="flex flex-wrap gap-1.5">
                {MODEL_PRESETS[effectiveTestProvider].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAiModel(m)}
                    className={cn(
                      'rounded-lg border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer',
                      aiModel === m
                        ? 'border-primary bg-primary/15 text-primary font-semibold'
                        : 'border-border/70 bg-background/40 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Nut Test Ket noi */}
            <div className="space-y-2 pt-1">
              <Button
                type="button"
                onClick={handleTestAi}
                disabled={testingAi || !aiApiKey.trim()}
                className="w-full gap-2"
              >
                {testingAi ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang ping tới {effectiveTestProvider.toUpperCase()}...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Kiểm tra kết nối AI ngay
                  </>
                )}
              </Button>

              {aiTestResult ? (
                <div
                  className={cn(
                    'flex items-start gap-2 rounded-xl border p-3 text-xs',
                    aiTestResult.ok
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300',
                  )}
                >
                  {aiTestResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                      {aiTestResult.ok
                        ? `Hoạt động tốt (${aiTestResult.latencyMs} ms)`
                        : 'Kết nối thất bại'}
                    </div>
                    <div className="opacity-90 break-words">{aiTestResult.message}</div>
                  </div>
                </div>
              ) : null}
            </div>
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
