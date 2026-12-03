import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Box,
  Loader2,
  Mail,
  Moon,
  Phone,
  PlayCircle,
  Sparkles,
  Sun,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { DEMO_QUICK_ACCOUNTS, THEME_OPTIONS } from '@/config/themes';
import { ApiRequestError, authApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useUiStore } from '@/stores/useUiStore';
import { AuthHeroBackdrop } from '@/three/SceneStages';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export const AuthScreen: React.FC = () => {
  const setAuth = useAuthStore((s) => s.setAuth);
  const setIntroOpen = useUiStore((s) => s.setIntroOpen);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const toggleThemeMode = useSettingsStore((s) => s.toggleThemeMode);
  const accentTheme = useSettingsStore((s) => s.accentTheme);
  const setAccentTheme = useSettingsStore((s) => s.setAccentTheme);
  const graphics3d = useSettingsStore((s) => s.graphics3d);
  const cycleGraphics3d = useSettingsStore((s) => s.cycleGraphics3d);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('minh@demo.com');
  const [password, setPassword] = useState('123456');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const handleQuickFill = (demoEmail: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('123456');
    toast.info(`Đã điền tài khoản ${demoEmail} (mật khẩu: 123456)`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await authApi.login({ email, password });
        setAuth(res.token, res.user);
        toast.success(`Chào mừng trở lại, ${res.user.displayName}!`);
      } else {
        const res = await authApi.register({
          email,
          password,
          displayName,
          phone: phone || undefined,
        });
        setAuth(res.token, res.user);
        toast.success('Đăng ký thành công! Kho cá nhân của bạn đã sẵn sàng.');
      }
    } catch (err) {
      const msg =
        err instanceof ApiRequestError
          ? err.message
          : 'Không thể xác thực tài khoản';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const graphicsLabel =
    graphics3d === 'high' ? '3D: Cao' : graphics3d === 'light' ? '3D: Nhẹ' : '3D: Tắt';

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden p-4">
      <AuthHeroBackdrop />

      {/* Thanh tuy chinh nhanh goc phai tren */}
      <div className="fixed right-4 top-4 z-20 flex flex-wrap items-center gap-2 rounded-2xl glass-panel px-3 py-2">
        <div className="flex items-center gap-1.5 pr-2 border-r border-border/60">
          {THEME_OPTIONS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAccentTheme(t.id)}
              aria-label={`Chọn chủ đề ${t.label}`}
              title={t.label}
              className={cn(
                'h-4 w-4 rounded-full transition-transform cursor-pointer',
                accentTheme === t.id
                  ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-background'
                  : 'opacity-75 hover:opacity-100 hover:scale-110',
              )}
              style={{
                background: `linear-gradient(135deg, ${t.primaryHex}, ${t.secondaryHex}, ${t.tertiaryHex})`,
              }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setIntroOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
        >
          <PlayCircle className="h-3.5 w-3.5 text-primary" />
          Intro 3D
        </button>

        <button
          type="button"
          onClick={cycleGraphics3d}
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
        >
          <Box className="h-3.5 w-3.5" />
          {graphicsLabel}
        </button>

        <button
          type="button"
          onClick={toggleThemeMode}
          aria-label="Chuyển sáng tối"
          className="rounded-xl p-1.5 text-muted-foreground hover:bg-accent/70 hover:text-foreground transition-colors cursor-pointer"
        >
          {themeMode === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl glass-panel-strong p-7"
      >
        <div className="accent-gradient absolute left-0 top-0 h-1.5 w-full" />
        <div className="mb-6 flex items-center gap-3.5 pt-1">
          <div className="accent-gradient accent-glow flex h-12 w-12 items-center justify-center rounded-2xl text-white">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              PulseChat
            </h1>
            <p className="text-xs text-muted-foreground">
              Không gian kết nối thời gian thực · Đồ án DACS4
            </p>
          </div>
        </div>

        <Tabs
          value={mode}
          onValueChange={(v) => setMode(v as 'login' | 'register')}
          className="w-full"
        >
          <TabsList className="grid w-full grid-cols-2 mb-5">
            <TabsTrigger
              value="login"
              className="data-[state=active]:accent-gradient data-[state=active]:text-white"
            >
              Đăng nhập
            </TabsTrigger>
            <TabsTrigger
              value="register"
              className="data-[state=active]:accent-gradient data-[state=active]:text-white"
            >
              Tạo tài khoản
            </TabsTrigger>
          </TabsList>

          <form onSubmit={handleSubmit} className="space-y-4">
            <TabsContent value="register" className="mt-0 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Tên hiển thị
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Minh Anh"
                    className="pl-10"
                    required={mode === 'register'}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Số điện thoại (tùy chọn)
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0901234567"
                    className="pl-10"
                  />
                </div>
              </div>
            </TabsContent>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="minh@demo.com"
                  className="pl-10"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Mật khẩu
              </label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                required
              />
            </div>

            <Button type="submit" className="w-full h-11" disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === 'login' ? (
                'Vào không gian PulseChat'
              ) : (
                'Đăng ký & Khởi tạo Vault'
              )}
            </Button>
          </form>
        </Tabs>

        {/* Nut Dien nhanh tai khoan demo */}
        <div className="mt-6 border-t border-border/60 pt-4">
          <div className="mb-2.5 flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Zap className="h-3.5 w-3.5 text-primary" />
              Điền nhanh tài khoản mẫu
            </span>
            <span className="font-mono text-[11px]">MK: 123456</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {DEMO_QUICK_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => handleQuickFill(acc.email)}
                className={cn(
                  'rounded-xl border border-border/70 bg-secondary/40 px-2 py-1.5 text-center transition-all hover:border-primary/60 hover:bg-primary/15 cursor-pointer',
                  email === acc.email && mode === 'login'
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'text-muted-foreground',
                )}
              >
                <div className="text-xs font-semibold text-foreground">
                  {acc.shortName}
                </div>
                <div className="truncate text-[10px]">{acc.role}</div>
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
