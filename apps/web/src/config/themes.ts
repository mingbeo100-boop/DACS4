import { ACCENT_THEMES, type AccentThemeId } from '@pulsechat/shared';

export const THEME_OPTIONS = Object.values(ACCENT_THEMES);

export function getAccentTheme(id: AccentThemeId) {
  return ACCENT_THEMES[id] ?? ACCENT_THEMES.indigo;
}

export const DEMO_QUICK_ACCOUNTS = [
  { email: 'minh@demo.com', shortName: 'Minh', role: 'Nhóm trưởng' },
  { email: 'linh@demo.com', shortName: 'Linh', role: 'WebGL / UI' },
  { email: 'khoa@demo.com', shortName: 'Khoa', role: 'Backend' },
  { email: 'trang@demo.com', shortName: 'Trang', role: 'QA 60fps' },
  { email: 'nam@demo.com', shortName: 'Nam', role: 'Kết bạn mới' },
] as const;
