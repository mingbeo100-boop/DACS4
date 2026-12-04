import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Box,
  Loader2,
  Mail,
  Maximize2,
  Minimize2,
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

const EASE_CINEMATIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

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
  const [cardOpen, setCardOpen] = useState(true);
  const [enteringApp, setEnteringApp] = useState(false);
  const [backdropPulse, setBackdropPulse] = useState(0);
  const [portalWaveKey, setPortalWaveKey] = useState(1);

  const [email, setEmail] = useState('minh@demo.com');
  const [password, setPassword] = useState('123456');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode: 'login' | 'register') => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setPortalWaveKey((k) => k + 1);
    setBackdropPulse((p) => p + 1);
  };

  const toggleCardPortal = (open: boolean) => {
    setCardOpen(open);
    setBackdropPulse((p) => p + 1);
    if (open) {
      setPortalWaveKey((k) => k + 1);
    }
  };

  // Cho phep nhan Enter / Space de mo lai bang neu dang thu gon xem nen 3D
  useEffect(() => {
    if (cardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleCardPortal(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cardOpen]);

  const handleQuickFill = (demoEmail: string) => {
    if (mode !== 'login') {
      switchMode('login');
    }
    setEmail(demoEmail);
    setPassword('123456');
    toast.info(`Đã điền tài khoản ${demoEmail} (mật khẩu: 123456)`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || enteringApp) return;
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await authApi.login({ email, password })
          : await authApi.register({
              email,
              password,
              displayName,
              phone: phone || undefined,
            });

      setEnteringApp(true);
      setBackdropPulse((p) => p + 1);
      toast.success(
        mode === 'login'
          ? `Chào mừng trở lại, ${res.user.displayName}!`
          : 'Đăng ký thành công! Kho cá nhân của bạn đã sẵn sàng.',
      );

      // Cho hieu ung dich chuyen khong gian chay muot 480ms truoc khi vao Workspace
      window.setTimeout(() => {
        setAuth(res.token, res.user);
      }, 480);
    } catch (err) {
      const msg =
        err instanceof ApiRequestError
          ? err.message
          : 'Không thể xác thực tài khoản';
      toast.error(msg);
      setLoading(false);
    }
  };

  const graphicsLabel =
    graphics3d === 'high' ? '3D: Cao' : graphics3d === 'light' ? '3D: Nhẹ' : '3D: Tắt';

  const isRegister = mode === 'register';

  return (
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden p-4"
      style={{ perspective: '1400px' }}
    >
      {/* San khau 3D WebGL + Aurora da sac goc phan hoi nhip chuyen doi */}
      <AuthHeroBackdrop pulseTick={backdropPulse} />

      {/* Thanh tuy chinh nhanh goc phai tren */}
      <div className="fixed right-4 top-4 z-20 flex flex-wrap items-center gap-2 rounded-2xl glass-panel px-3 py-2">
        <div className="flex items-center gap-1.5 pr-2 border-r border-border/60">
          {THEME_OPTIONS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setAccentTheme(t.id);
                setBackdropPulse((p) => p + 1);
              }}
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

      {/* Cong Portal Dang nhap / Dang ky dong mo dien anh */}
      <AnimatePresence mode="wait">
        {cardOpen && !enteringApp ? (
          <motion.div
            key="auth-portal-card"
            layout
            initial={{
              opacity: 0,
              scale: 0.84,
              y: 44,
              rotateX: 16,
              rotateY: -6,
              filter: 'blur(18px)',
            }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              rotateX: 0,
              rotateY: isRegister ? [6, 0] : [-6, 0],
              filter: 'blur(0px)',
            }}
            exit={{
              opacity: 0,
              scale: 0.72,
              y: 52,
              rotateX: -20,
              rotateY: 10,
              filter: 'blur(20px)',
            }}
            transition={{
              duration: 0.86,
              ease: EASE_CINEMATIC,
              layout: { duration: 0.62, ease: EASE_CINEMATIC },
            }}
            style={{ transformStyle: 'preserve-3d' }}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl glass-panel-strong p-7 shadow-2xl"
          >
            {/* Vach sang quet cheo Hologram moi lan mo hoac doi tab */}
            <motion.div
              key={portalWaveKey}
              aria-hidden="true"
              initial={{ x: '-130%', opacity: 0 }}
              animate={{ x: '160%', opacity: [0, 0.72, 0] }}
              transition={{ duration: 1.05, ease: EASE_CINEMATIC }}
              className="pointer-events-none absolute inset-y-0 -left-1/3 w-2/3 -skew-x-12"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.22) 45%, rgba(56,189,248,0.28) 55%, rgba(236,72,153,0.18) 68%, transparent 100%)',
              }}
            />

            <div className="accent-gradient absolute left-0 top-0 h-1.5 w-full" />

            {/* Nut thu gon bang de ngam toan bo nen 3D */}
            <button
              type="button"
              onClick={() => toggleCardPortal(false)}
              title="Thu gọn bảng để xem không gian 3D"
              aria-label="Thu gọn bảng đăng nhập"
              className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-xl border border-border/50 bg-background/40 text-muted-foreground transition-all hover:scale-105 hover:border-primary/50 hover:text-foreground cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>

            <div className="mb-6 flex items-center gap-3.5 pt-1 pr-9">
              <motion.div
                animate={{
                  rotate: isRegister ? 180 : 0,
                  scale: isRegister ? [1, 1.12, 1] : [1, 1.12, 1],
                }}
                transition={{ duration: 0.78, ease: EASE_CINEMATIC }}
                className="accent-gradient accent-glow flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white"
              >
                <Sparkles className="h-6 w-6" />
              </motion.div>
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold tracking-tight">
                  Peek
                </h1>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={mode}
                    initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                    transition={{ duration: 0.24, ease: EASE_CINEMATIC }}
                    className="truncate text-xs text-muted-foreground"
                  >
                    {isRegister
                      ? 'Tạo tài khoản & Khởi tạo Kho Vault 3D'
                      : 'Không gian kết nối thời gian thực · Đồ án DACS4'}
                  </motion.p>
                </AnimatePresence>
              </div>
            </div>

            {/* Thanh chuyen tab co vien sang truot layoutId */}
            <div
              role="tablist"
              aria-label="Chọn chế độ xác thực"
              className="relative mb-5 grid w-full grid-cols-2 rounded-xl bg-muted/60 p-1 border border-border/40"
            >
              {(['login', 'register'] as const).map((tabId) => {
                const active = mode === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchMode(tabId)}
                    className={cn(
                      'relative z-10 flex items-center justify-center rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer',
                      active
                        ? 'text-white'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="auth-mode-active-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 30,
                          mass: 0.9,
                        }}
                        className="accent-gradient accent-glow absolute inset-0 -z-10 rounded-lg"
                      />
                    ) : null}
                    {tabId === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Truong mo rong khi sang Tao tai khoan voi hieu ung 3D bung khong gian */}
              <AnimatePresence initial={false}>
                {isRegister ? (
                  <motion.div
                    key="register-extra-fields"
                    initial={{
                      opacity: 0,
                      height: 0,
                      y: -14,
                      scale: 0.95,
                      rotateX: -16,
                      filter: 'blur(10px)',
                    }}
                    animate={{
                      opacity: 1,
                      height: 'auto',
                      y: 0,
                      scale: 1,
                      rotateX: 0,
                      filter: 'blur(0px)',
                    }}
                    exit={{
                      opacity: 0,
                      height: 0,
                      y: -12,
                      scale: 0.95,
                      rotateX: 16,
                      filter: 'blur(10px)',
                    }}
                    transition={{ duration: 0.58, ease: EASE_CINEMATIC }}
                    style={{ transformOrigin: 'top center' }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-4 pb-1">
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
                            required={isRegister}
                            disabled={!isRegister}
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
                            disabled={!isRegister}
                          />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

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

              <Button type="submit" className="w-full h-11 font-semibold" disabled={loading}>
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={mode}
                      initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                      transition={{ duration: 0.22, ease: EASE_CINEMATIC }}
                    >
                      {isRegister
                        ? 'Đăng ký & Khởi tạo Vault'
                        : 'Vào không gian Peek'}
                    </motion.span>
                  </AnimatePresence>
                )}
              </Button>
            </form>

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
        ) : !cardOpen && !enteringApp ? (
          <motion.button
            key="auth-portal-reopen"
            type="button"
            onClick={() => toggleCardPortal(true)}
            initial={{ opacity: 0, scale: 0.8, y: 36, filter: 'blur(12px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.85, y: 20, filter: 'blur(10px)' }}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.44, ease: EASE_CINEMATIC }}
            className="fixed bottom-10 z-20 inline-flex items-center gap-3 rounded-full glass-panel-strong px-6 py-3.5 text-sm font-semibold text-foreground shadow-2xl cursor-pointer border border-primary/40 hover:border-primary/70"
          >
            <span className="accent-gradient accent-glow flex h-8 w-8 items-center justify-center rounded-full text-white">
              <Maximize2 className="h-4 w-4" />
            </span>
            <span>Mở cổng Đăng nhập / Đăng ký Peek</span>
          </motion.button>
        ) : (
          <motion.div
            key="auth-portal-warp"
            initial={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            animate={{ opacity: 0, scale: 1.12, y: -12, filter: 'blur(16px)' }}
            transition={{ duration: 0.34, ease: EASE_CINEMATIC }}
            className="relative z-10 flex flex-col items-center gap-3 text-center"
          >
            <div className="accent-gradient accent-glow flex h-14 w-14 items-center justify-center rounded-2xl text-white">
              <Sparkles className="h-7 w-7 animate-pulse" />
            </div>
            <p className="font-display text-sm font-semibold tracking-wider text-foreground/90 uppercase">
              Đang kết nối vào Peek...
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
