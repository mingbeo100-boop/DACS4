import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCheck,
  Flame,
  Lock,
  Mic,
  Pause,
  Play,
  RotateCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { PeekTier } from '@/three/oryzo/OryzoEngine';
import { SplitHeadline } from './SplitHeadline';

export function hashSecretMessage(input: string, move: string): string {
  const payload = `${move}::${input || 'PEEK-1'}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `0x${h1.toString(16).padStart(8, '0').toUpperCase()}${h2.toString(16).padStart(8, '0').toUpperCase()}`;
}

export const HOTSPOT_SPECS = [
  {
    id: 'shell',
    code: '01 · SHELL',
    title: 'Vỏ Kính Tán sắc 48-Bevel',
    detail:
      'Dựng thủ tục bằng ExtrudeGeometry, tự giải phóng geometry/material/texture ngay khi unmount (0 MB VRAM leak).',
  },
  {
    id: 'core',
    code: '02 · CORE',
    title: 'Lõi Typing[3] Zero-Latency',
    detail:
      'Optimistic UI chèn bong bóng 0.00ms trước khi Socket ACK xác nhận 4 trạng thái: Đang gửi → Đã gửi → Đã nhận → Đã xem.',
  },
  {
    id: 'media',
    code: '03 · OPTICS',
    title: 'Bộ nén Sharp WebP CLS = 0',
    detail:
      'Tính trước tỷ lệ khung hình width/height và tạo thumbnail 480px trên server; danh sách TanStack Virtual cuộn 1.000+ tin ở 60fps.',
  },
] as const;

export const JOURNAL_REVIEWS = [
  {
    quote:
      '“Gõ xong chưa kịp nhấc ngón tay khỏi phím Enter, bong bóng đã định cư gọn ghẽ trên màn hình ở độ trễ 0ms.”',
    author: 'Trần Quang Minh',
    role: 'System Architect · ĐACS4',
    rating: '5.0 / 5',
  },
  {
    quote:
      '“DPR bị khóa chặt ở 1.5 và WebGL tự ngủ khi chuyển tab. Lần đầu tiên quạt laptop tôi im phăng phắc lúc thuyết trình.”',
    author: 'Nguyễn Khánh Linh',
    role: 'WebGL & Shader Lead',
    rating: '4.9 / 5',
  },
  {
    quote:
      '“Gõ tìm bạn không dấu ‘vo hoang nam’, chỉ mục O(log N) trả kết quả trước cả khi tôi kịp nhớ mình quên gõ dấu huyền.”',
    author: 'Lê Đăng Khoa',
    role: 'Prisma Indexing',
    rating: '4.9 / 5',
  },
  {
    quote:
      '“Chống OOM khi cuộn ngược 135 tin nhắn lịch sử ổn định hơn cả cà phê sáng thứ Hai.”',
    author: 'Phạm Thu Trang',
    role: 'QA 60fps Telemetry',
    rating: '5.0 / 5',
  },
  {
    quote:
      '“Minh vẫn chưa chấp nhận lời mời kết bạn, nhưng nút hủy và gửi lại mượt đến mức tôi không nỡ giận.”',
    author: 'Võ Hoàng Nam',
    role: 'External Beta Node',
    rating: '4.8 / 5',
  },
] as const;

export const TIER_OPTIONS: Array<{
  id: PeekTier;
  name: string;
  subtitle: string;
  specLines: string[];
  badge: string;
  price: string;
}> = [
  {
    id: 'standard',
    name: 'PEEK-1 Standard',
    subtitle: 'Kiến trúc Wireframe / 2D Thuần khiết',
    badge: 'TIẾT KIỆM ĐIỆN',
    specLines: [
      'Khung dây tuyến tính tối giản · 0% hạt vệ tinh',
      'Optimistic UI 0ms + 4 trạng thái ACK đầy đủ',
      'Cuộn ảo hóa TanStack Virtual · Không tốn GPU',
    ],
    price: '0₫ · Mở sẵn',
  },
  {
    id: 'pro',
    name: 'PEEK-1 Pro',
    subtitle: 'Anodized Olive Matte · Battery Guard',
    badge: 'CÂN BẰNG',
    specLines: [
      'Vỏ satin #445231 · Khóa DPR 1.0 · 18 hạt quỹ đạo',
      'Đủ Voice Note 2x, Group Poll, WebRTC & PulseAI',
      'Tự ngủ hoàn toàn khi ẩn tab trình duyệt',
    ],
    price: '0₫ · Khuyên dùng',
  },
  {
    id: 'pro-max',
    name: 'PEEK-1 Pro Max',
    subtitle: 'Full Thermal Shader + Fluid Curl Trail',
    badge: 'FLAGSHIP',
    specLines: [
      'Shader #DC5000 + 42 hạt + Ping-Pong Fluid Trail',
      'Chế độ nhiệt T=0.1..10, Smart Flip 180° & Peel',
      'Đầy đủ Mini-Game, Pháo hoa 60fps & Nudge',
    ],
    price: '0₫ · DACS4 Edition',
  },
];

export const AnatomyPanel: React.FC<{ revealed: boolean }> = ({ revealed }) => {
  const [activeId, setActiveId] = useState<'shell' | 'core' | 'media'>('shell');
  const current = HOTSPOT_SPECS.find((h) => h.id === activeId) ?? HOTSPOT_SPECS[0];

  return (
    <div className="col-span-8 lg:col-span-7 space-y-5 pointer-events-auto">
      <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.22em] text-[#DC5000]">
        03 // 27% – 45% · GIẢI PHẪU KỸ THUẬT &amp; FOCUS REVEAL
      </div>
      <h2 className="oryzo-display oryzo-type-h2 font-extrabold text-[#FFEDD7]">
        <SplitHeadline text="Kỹ nghệ Viền Kín." revealed={revealed} />
      </h2>
      <p className="oryzo-type-body2 text-[#FFEDD7]/80 max-w-xl">
        Độ mờ quang học thu về 0px đúng nhịp cuộn khi khối PEEK-1 tách lớp linh kiện: vỏ thủy tinh, lõi Typing[3] và đường ống ảnh Sharp WebP.
      </p>

      <div className="flex flex-wrap gap-2">
        {HOTSPOT_SPECS.map((sp) => {
          const active = sp.id === activeId;
          return (
            <button
              key={sp.id}
              type="button"
              onClick={() => setActiveId(sp.id)}
              className={`oryzo-mono rounded-full border px-3.5 py-1.5 text-xs transition-colors cursor-pointer ${
                active
                  ? 'border-[#DC5000] bg-[#DC5000] text-[#FFEDD7]'
                  : 'border-[#6C5F51]/60 bg-[#100904]/80 text-[#FFEDD7]/80 hover:border-[#FFEDD7]'
              }`}
            >
              {sp.code}
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[#6C5F51]/50 bg-[#100904]/88 p-4 backdrop-blur-md">
        <div className="oryzo-display text-base font-bold text-[#FFEDD7] mb-1">
          {current.title}
        </div>
        <div className="oryzo-type-caption text-[#FFEDD7]/80 leading-relaxed">
          {current.detail}
        </div>
      </div>
    </div>
  );
};

export const ThermalControlPanel: React.FC<{
  revealed: boolean;
  temperature: number;
  onChangeTemp: (t: number) => void;
}> = ({ revealed, temperature, onChangeTemp }) => {
  const modeInfo =
    temperature < 0.6
      ? {
          tag: 'DETERMINISTIC · T = 0.1',
          msg: 'Minh: Đã đồng bộ cursor 30 tin, sai số 0 byte.',
          meta: 'Đã xem ✓✓ · Socket ACK 1.8ms',
          style: 'border-[#6C5F51] bg-[#100904]/90 text-[#FFEDD7]',
        }
      : temperature <= 3.5
        ? {
            tag: `BALANCED · T = ${temperature.toFixed(1)}`,
            msg: 'PulseAI: Nhóm chốt họp lúc 20:00 + Voice Note tốc độ 2x sẵn sàng.',
            meta: 'Voice Wavefront + AI Summary',
            style: 'border-[#DC5000]/70 bg-[#382416]/90 text-[#FFEDD7]',
          }
        : {
            tag: `CREATIVE · T = ${temperature.toFixed(1)}`,
            msg: 'Chúc mừng bảo vệ DACS4!! 🎉🔥 Bão Emoji & Pháo hoa 60fps kích hoạt!',
            meta: 'Rainbow Text + Confetti Canvas',
            style: 'border-[#FFEDD7] bg-[#DC5000]/90 text-[#100904] font-semibold',
          };

  return (
    <div className="col-span-8 lg:col-span-7 lg:col-start-10 space-y-4 pointer-events-auto rounded-2xl border border-[#6C5F51]/55 bg-[#100904]/85 p-5 sm:p-6 backdrop-blur-xl">
      <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.22em] text-[#DC5000]">
        04 // 46% – 55% · THERMAL DIFFUSION MODEL
      </div>
      <h2 className="oryzo-display oryzo-type-h3 font-extrabold text-[#FFEDD7]">
        <SplitHeadline text="Mô phỏng Nhiệt Ngữ cảnh." revealed={revealed} />
      </h2>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between oryzo-mono text-xs text-[#FFEDD7]">
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-[#DC5000]" />
            TEMPERATURE
          </span>
          <span className="rounded bg-[#DC5000] px-2 py-0.5 font-bold text-[#FFEDD7]">
            T = {temperature.toFixed(1)}
          </span>
        </div>

        <input
          type="range"
          min={0.1}
          max={10}
          step={0.1}
          value={temperature}
          aria-label="Điều chỉnh Temperature"
          onChange={(e) => onChangeTemp(Number(e.target.value))}
          className="oryzo-range w-full"
        />

        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'T = 0.1 Chuẩn xác', val: 0.1 },
            { label: 'T = 1.0 Cân bằng', val: 1.0 },
            { label: 'T = 10 Sáng tạo', val: 10.0 },
          ].map((preset) => (
            <button
              key={preset.val}
              type="button"
              onClick={() => onChangeTemp(preset.val)}
              className={`oryzo-mono rounded-lg border px-2 py-1.5 text-[11px] transition-colors cursor-pointer ${
                Math.abs(temperature - preset.val) < 0.25
                  ? 'border-[#DC5000] bg-[#DC5000]/25 text-[#FFEDD7]'
                  : 'border-[#6C5F51]/50 text-[#FFEDD7]/75 hover:border-[#FFEDD7]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Output Preview reacting to Temperature */}
      <div className={`rounded-xl border p-3.5 transition-colors ${modeInfo.style}`}>
        <div className="oryzo-mono text-[10px] tracking-wider opacity-80 mb-1">
          {modeInfo.tag}
        </div>
        <div className="text-sm leading-snug mb-1.5">{modeInfo.msg}</div>
        <div className="oryzo-mono flex items-center gap-1.5 text-[11px] opacity-85">
          {temperature < 0.6 ? (
            <CheckCheck className="h-3.5 w-3.5" />
          ) : temperature <= 3.5 ? (
            <Mic className="h-3.5 w-3.5" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {modeInfo.meta}
        </div>
      </div>
    </div>
  );
};

export const SmartFlipPanel: React.FC<{
  revealed: boolean;
  flipped: boolean;
  onToggleFlip: () => void;
}> = ({ revealed, flipped, onToggleFlip }) => {
  const [secretText, setSecretText] = useState('Chốt đề tài ĐACS4 nhé');
  const [move, setMove] = useState<'✊ Búa' | '✋ Bao' | '✌️ Kéo'>('✊ Búa');

  const cipherDigest = useMemo(
    () => hashSecretMessage(secretText, move),
    [secretText, move],
  );

  return (
    <div className="col-span-8 lg:col-span-7 space-y-4 pointer-events-auto rounded-2xl border border-[#6C5F51]/55 bg-[#100904]/88 p-5 sm:p-6 backdrop-blur-xl">
      <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.22em] text-[#DC5000]">
        05 // 56% – 63% · SMART FLIP ENCRYPTION
      </div>
      <h2 className="oryzo-display oryzo-type-h3 font-extrabold text-[#FFEDD7]">
        <SplitHeadline text="Mã hóa Lật Vật lý 180°." revealed={revealed} />
      </h2>
      <p className="text-xs sm:text-sm text-[#FFEDD7]/80">
        Nhập thông điệp hoặc chọn nước đi Kéo-Búa-Bao, rồi nhấn lật khối 3D để niêm phong dữ liệu trước khi đối phương phản hồi.
      </p>

      <div className="space-y-2.5">
        <input
          type="text"
          value={secretText}
          onChange={(e) => setSecretText(e.target.value)}
          placeholder="Nhập tin nhắn bí mật..."
          className="oryzo-mono w-full rounded-xl border border-[#6C5F51] bg-[#100904] px-3 py-2 text-xs text-[#FFEDD7] focus:border-[#DC5000] focus:outline-none"
        />

        <div className="flex flex-wrap gap-2">
          {(['✊ Búa', '✋ Bao', '✌️ Kéo'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMove(m)}
              className={`oryzo-mono rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                move === m
                  ? 'border-[#DC5000] bg-[#DC5000] text-[#FFEDD7]'
                  : 'border-[#6C5F51]/60 text-[#FFEDD7]/80 hover:border-[#FFEDD7]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleFlip}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC5000] px-4 py-2.5 text-xs font-bold text-[#FFEDD7] hover:bg-[#DC5000]/90 transition-colors cursor-pointer"
        >
          <RotateCw className={`h-4 w-4 transition-transform duration-500 ${flipped ? 'rotate-180' : ''}`} />
          {flipped ? 'Lật mở lại mặt trước (0°)' : 'Lật & Niêm phong khối 3D (180°)'}
        </button>

        <div className="rounded-xl border border-[#382416] bg-[#382416]/45 p-3 oryzo-mono text-xs text-[#FFEDD7]">
          <div className="flex items-center gap-1.5 text-[10px] text-[#DC5000] mb-1">
            <Lock className="h-3 w-3" />
            {flipped ? 'TRẠNG THÁI: ĐÃ NIÊM PHONG MẶT SAU' : 'TRẠNG THÁI: ĐANG MỞ MẶT TRƯỚC'}
          </div>
          <div className="truncate font-bold">
            {flipped ? `SEALED :: ${cipherDigest}` : `${move} · ${secretText || '(trống)'}`}
          </div>
        </div>
      </div>
    </div>
  );
};

export const SustainabilityPeelPanel: React.FC<{
  revealed: boolean;
  isLight: boolean;
  gpuPausedDemo: boolean;
  onToggleGpuDemo: () => void;
}> = ({ revealed, isLight, gpuPausedDemo, onToggleGpuDemo }) => {
  const ink = isLight ? 'text-[#100904]' : 'text-[#FFEDD7]';
  const muted = isLight ? 'text-[#382416]' : 'text-[#FFEDD7]/80';
  const border = isLight ? 'border-[#100904]/25 bg-[#FFEDD7]/85' : 'border-[#6C5F51]/60 bg-[#100904]/85';

  return (
    <div className={`col-span-8 lg:col-span-8 space-y-4 pointer-events-auto rounded-2xl border p-5 sm:p-6 backdrop-blur-md transition-colors duration-300 ${border}`}>
      <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.22em] text-[#DC5000]">
        06 // 64% – 73% · PEEL TRANSITION &amp; ON-DEVICE TELEMETRY
      </div>
      <h2 className={`oryzo-display oryzo-type-h2 font-extrabold ${ink}`}>
        <SplitHeadline text="0W Khi Ẩn Tab. Không Bao Giờ OOM." revealed={revealed} />
      </h2>
      <p className={`oryzo-type-body2 ${muted}`}>
        Nén ảnh ngay trên trình duyệt, khóa DPR [1, 1.5], giải phóng từng buffer khi rời khung hình và tự đóng băng render lúc ẩn tab.
      </p>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onToggleGpuDemo}
          className="inline-flex items-center gap-2 rounded-xl border border-[#DC5000] bg-[#DC5000] px-4 py-2 text-xs font-bold text-[#FFEDD7] cursor-pointer"
        >
          {gpuPausedDemo ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          {gpuPausedDemo ? 'Đánh thức Render Loop 60fps' : 'Giả lập Chuyển Tab (0% GPU)'}
        </button>
        <span className={`oryzo-mono text-xs ${muted}`}>
          {gpuPausedDemo ? 'frameloop = "paused" (0W)' : 'frameloop = "active" · ACES RGB'}
        </span>
      </div>
    </div>
  );
};

export const EditorialReviewsPanel: React.FC<{ revealed: boolean }> = ({ revealed }) => (
  <div className="col-span-8 lg:col-span-10 space-y-4 pointer-events-auto">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#100904]/25 pb-2.5">
      <div>
        <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.22em] text-[#DC5000]">
          07 // 74% – 90% · FIELD TELEMETRY &amp; PRESS
        </div>
        <h2 className="oryzo-display oryzo-type-h3 font-extrabold text-[#100904]">
          <SplitHeadline text="Xác nhận từ Hiện trường." revealed={revealed} />
        </h2>
      </div>
      <div className="oryzo-mono text-sm font-bold text-[#100904]">
        4.94 / 5.0 ★
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
      {JOURNAL_REVIEWS.map((rev) => (
        <article
          key={rev.author}
          className="flex flex-col justify-between rounded-xl border border-[#100904]/20 bg-[#FFEDD7]/92 p-3.5 shadow-sm"
        >
          <p className="oryzo-serif text-xs sm:text-[13px] italic leading-relaxed text-[#100904]">
            {rev.quote}
          </p>
          <div className="mt-3 flex items-center justify-between border-t border-[#100904]/15 pt-2 oryzo-mono text-[10px]">
            <div>
              <div className="font-bold text-[#100904]">{rev.author}</div>
              <div className="text-[#6C5F51]">{rev.role}</div>
            </div>
            <span className="font-bold text-[#DC5000]">{rev.rating}</span>
          </div>
        </article>
      ))}
    </div>
  </div>
);

export const TierComparePanel: React.FC<{
  revealed: boolean;
  tier: PeekTier;
  onSelectTier: (tier: PeekTier) => void;
  onLaunch: () => void;
}> = ({ revealed, tier, onSelectTier, onLaunch }) => (
  <div className="col-span-8 lg:col-span-16 space-y-4 pointer-events-auto">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="oryzo-mono oryzo-type-caption uppercase tracking-[0.22em] text-[#DC5000]">
          08 // 91% – 100% · CHỌN KIẾN TRÚC PHẦN CỨNG PEEK-1
        </div>
        <h2 className="oryzo-display oryzo-type-h2 font-extrabold text-[#100904]">
          <SplitHeadline text="Ba cấp độ Đồ họa. Một Tốc độ 0ms." revealed={revealed} />
        </h2>
      </div>

      <button
        type="button"
        onClick={onLaunch}
        className="inline-flex items-center gap-2 rounded-xl bg-[#DC5000] px-5 py-3 text-sm font-bold text-[#FFEDD7] shadow-lg hover:bg-[#100904] transition-colors cursor-pointer"
      >
        Khởi chạy PEEK-1 ngay
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {TIER_OPTIONS.map((item) => {
        const active = tier === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTier(item.id)}
            className={`text-left rounded-2xl border p-4 transition-all cursor-pointer ${
              active
                ? 'border-[#DC5000] bg-[#100904] text-[#FFEDD7] shadow-xl scale-[1.01]'
                : 'border-[#100904]/25 bg-[#FFEDD7]/92 text-[#100904] hover:border-[#DC5000]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="oryzo-display text-base font-extrabold">{item.name}</span>
              <span
                className={`oryzo-mono rounded px-2 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-[#DC5000] text-[#FFEDD7]' : 'bg-[#382416]/15 text-[#382416]'
                }`}
              >
                {item.badge}
              </span>
            </div>
            <div className={`oryzo-mono text-[11px] mb-2.5 ${active ? 'text-[#FFEDD7]/75' : 'text-[#6C5F51]'}`}>
              {item.subtitle}
            </div>
            <ul className="space-y-1 text-xs mb-3">
              {item.specLines.map((line) => (
                <li key={line} className="flex items-start gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#DC5000]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <div className="oryzo-mono text-xs font-bold text-[#DC5000] border-t border-current/15 pt-2">
              {item.price} {active ? '· ĐANG CHỌN TRÊN MÔ HÌNH 3D' : ''}
            </div>
          </button>
        );
      })}
    </div>
  </div>
);
