import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  Bot,
  CheckCheck,
  Flame,
  Heart,
  Image as ImageIcon,
  Mic,
  PhoneCall,
  Search,
  Trophy,
  Vote,
  Zap,
} from 'lucide-react';
import { PeekMark } from '@/components/ui/PeekLogo';
import chatFunGamesImg from '@/assets/intro/chat-fun-games.webp';
import chatHeroImg from '@/assets/intro/chat-hero.webp';
import chatVideoAiImg from '@/assets/intro/chat-video-ai.webp';
import chatVoicePollImg from '@/assets/intro/chat-voice-poll.webp';
import { cn } from '@/lib/utils';

export type IntroVisualKind =
  | 'hero'
  | 'realtime'
  | 'virtual-scroll'
  | 'voice-poll'
  | 'spotlight-rail'
  | 'video-ai'
  | 'fun-games'
  | 'collage';

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  strength?: number;
}

/**
 * Nut hít con trỏ nam châm kiểu Ilimitado Studio (GSAP Elastic easeOut).
 */
export const MagneticButton: React.FC<MagneticButtonProps> = ({
  children,
  className,
  strength = 0.28,
  ...rest
}) => {
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = btnRef.current;
    if (!el || window.matchMedia('(pointer: coarse)').matches) return;

    const onMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
      gsap.to(el, {
        x: dx,
        y: dy,
        duration: 0.55,
        ease: 'power4.out',
      });
    };

    const onLeave = () => {
      gsap.to(el, {
        x: 0,
        y: 0,
        duration: 0.9,
        ease: 'elastic.out(1, 0.45)',
      });
    };

    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', onLeave);
    return () => {
      el.removeEventListener('mousemove', onMove);
      el.removeEventListener('mouseleave', onLeave);
      gsap.killTweensOf(el);
    };
  }, [strength]);

  return (
    <button ref={btnRef} type="button" className={className} {...rest}>
      {children}
    </button>
  );
};

interface IntroVisualStageProps {
  kind: IntroVisualKind;
  accentGradient: string;
  railTrackRef?: React.RefObject<HTMLDivElement>;
}

const IMAGE_BY_KIND: Record<
  Exclude<IntroVisualKind, 'collage' | 'spotlight-rail'>,
  string
> = {
  hero: chatHeroImg,
  realtime: chatHeroImg,
  'virtual-scroll': chatHeroImg,
  'voice-poll': chatVoicePollImg,
  'video-ai': chatVideoAiImg,
  'fun-games': chatFunGamesImg,
};

export const IntroVisualStage: React.FC<IntroVisualStageProps> = ({
  kind,
  accentGradient,
  railTrackRef,
}) => {
  if (kind === 'spotlight-rail') {
    const cards = [
      {
        src: chatHeroImg,
        title: '01 · Chat 0ms & Ảnh HD',
        sub: 'Optimistic UI + Socket ACK',
        badge: 'ZALO SPEED',
      },
      {
        src: chatVoicePollImg,
        title: '02 · Voice 2x & Bình chọn',
        sub: 'Sóng âm live & Poll realtime',
        badge: 'TEAM WORK',
      },
      {
        src: chatVideoAiImg,
        title: '03 · WebRTC & Peek AI',
        sub: 'Gọi Video + Tóm tắt AI',
        badge: 'AI ASSIST',
      },
      {
        src: chatFunGamesImg,
        title: '04 · Game & Pháo hoa',
        sub: 'Kéo-Búa-Bao, Xúc xắc, Nudge',
        badge: 'FUN 60FPS',
      },
    ];

    return (
      <div className="relative overflow-hidden rounded-3xl border border-white/25 bg-slate-950/85 p-3 sm:p-4 shadow-2xl backdrop-blur-xl">
        <div
          className="pointer-events-none absolute -inset-1.5 -z-10 rounded-[28px] opacity-55 blur-xl"
          style={{ background: accentGradient }}
        />

        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="font-mono text-[10px] font-bold tracking-widest text-amber-300">
            SPOTLIGHT HORIZONTAL RAIL · TỰ TRƯỢT THEO CUỘN
          </span>
          <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] text-white">
            4 MODULES →
          </span>
        </div>

        <div className="overflow-hidden rounded-2xl">
          <div
            ref={railTrackRef}
            className="flex gap-3 will-change-transform"
            style={{ width: 'max-content' }}
          >
            {cards.map((card) => (
              <div
                key={card.title}
                className="relative w-[220px] sm:w-[260px] shrink-0 overflow-hidden rounded-2xl border border-white/20 bg-slate-900/90"
              >
                <img
                  src={card.src}
                  alt={card.title}
                  className="h-32 sm:h-40 w-full object-cover"
                />
                <div className="p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-bold text-white">
                      {card.title}
                    </span>
                    <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200">
                      {card.badge}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-slate-300">
                    {card.sub}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'collage') {
    const tiles = [
      { src: chatHeroImg, label: 'Chat 0ms & Ảnh HD', tag: 'REALTIME' },
      { src: chatVoicePollImg, label: 'Voice Note & Poll', tag: 'NHÓM' },
      { src: chatVideoAiImg, label: 'Video Call & Peek AI', tag: 'AI PRO' },
      { src: chatFunGamesImg, label: 'Mini-Game & Pháo hoa', tag: 'VUI NHỘN' },
    ];
    return (
      <div className="relative rounded-3xl border border-white/25 bg-slate-950/80 p-3 sm:p-4 shadow-2xl backdrop-blur-xl">
        <div
          className="pointer-events-none absolute -inset-1 -z-10 rounded-[26px] opacity-55 blur-xl"
          style={{ background: accentGradient }}
        />
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {tiles.map((tile) => (
            <div
              key={tile.label}
              className="group relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/20"
            >
              <img
                src={tile.src}
                alt={tile.label}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
              <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-bold text-white drop-shadow">
                  {tile.label}
                </span>
                <span className="shrink-0 rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white backdrop-blur-md">
                  {tile.tag}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const artSrc = IMAGE_BY_KIND[kind];

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/25 bg-slate-950/85 shadow-2xl backdrop-blur-xl">
      <div
        className="pointer-events-none absolute -inset-1.5 -z-10 rounded-[28px] opacity-60 blur-xl"
        style={{ background: accentGradient }}
      />

      <div className="relative aspect-[16/9] lg:aspect-[16/10] max-h-[28vh] sm:max-h-[34vh] lg:max-h-none w-full overflow-hidden">
        <img
          src={artSrc}
          alt={`Minh họa ${kind}`}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/35 to-slate-950/20" />

        <div className="absolute inset-0 flex flex-col justify-between p-3.5 sm:p-5">
          {kind === 'hero' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 px-3 py-1 font-mono text-[10px] font-bold text-cyan-300 border border-cyan-400/40 backdrop-blur-md">
                  <PeekMark className="h-3.5 w-3.5" />
                  PEEK LIVE PREVIEW
                </span>
                <span className="rounded-full bg-emerald-500/25 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-200 border border-emerald-400/40">
                  ● ONLINE · 12ms
                </span>
              </div>

              <div className="space-y-2">
                <div className="max-w-[82%] rounded-2xl rounded-bl-sm bg-slate-900/90 px-3.5 py-2.5 text-xs sm:text-sm text-white border border-white/15 shadow-lg">
                  <div className="font-semibold text-cyan-300 text-[11px] mb-0.5">
                    Nguyễn Khánh Linh
                  </div>
                  Minh ơi, giao diện WebGL & Shader mới phản hồi theo tin nhắn mượt quá! ✨
                </div>
                <div className="ml-auto max-w-[78%] rounded-2xl rounded-br-sm bg-gradient-to-r from-indigo-600 via-cyan-500 to-pink-600 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-white shadow-lg">
                  Đã đồng bộ 60fps + 4 chủ đề sắc màu trên Peek rồi đó!
                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/90">
                    <span>22:05</span>
                    <CheckCheck className="h-3.5 w-3.5 text-cyan-200" />
                    <span>Đã xem</span>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {kind === 'realtime' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 font-mono text-[10px] font-bold text-sky-300 border border-sky-400/40 backdrop-blur-md">
                  <ImageIcon className="h-3 w-3" />
                  ẢNH HD & SOCKET ACK 0MS
                </span>
                <div className="flex items-center gap-1 rounded-full bg-slate-950/80 px-2.5 py-1 text-[11px] text-rose-300 border border-white/15">
                  <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
                  <Flame className="h-3 w-3 fill-amber-400 text-amber-400" />
                  <span className="font-bold text-white">12</span>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-950/88 p-3.5 border border-white/15 backdrop-blur-xl">
                <div className="flex items-center gap-2.5">
                  <img
                    src={chatVoicePollImg}
                    alt="Thumbnail trong chat"
                    className="h-12 w-16 rounded-lg object-cover border border-white/25"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-white">
                      architecture-hd-preview.webp
                    </div>
                    <div className="text-[11px] text-sky-300">
                      Nén WebP Sharp · Giữ nguyên tỷ lệ CLS = 0
                    </div>
                  </div>
                  <span className="rounded-md bg-sky-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                    HD
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-300 border-t border-white/10 pt-2">
                  <span>Trạng thái tin nhắn:</span>
                  <span className="font-semibold text-emerald-300">
                    Đang gửi → Đã gửi → Đã nhận → Đã xem ✓✓
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {kind === 'virtual-scroll' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 font-mono text-[10px] font-bold text-cyan-300 border border-cyan-400/40 backdrop-blur-md">
                  <Search className="h-3 w-3" />
                  CURSOR PAGINATION & CTRL+K
                </span>
                <span className="rounded-full bg-violet-500/30 px-2.5 py-1 font-mono text-[10px] font-bold text-violet-100 border border-violet-400/40">
                  1,000+ MSGS · 60FPS
                </span>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-950/90 p-3.5 border border-cyan-400/30 backdrop-blur-xl">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="flex items-center gap-1.5 text-cyan-300">
                    <Zap className="h-3.5 w-3.5" /> Truy vấn Cursor 30 tin/lần
                  </span>
                  <span className="font-mono text-[11px] text-emerald-300">0.8ms</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-xl bg-white/10 px-2.5 py-1.5 text-slate-100">
                    <div className="text-[10px] text-cyan-300 font-mono">COMPOSITE</div>
                    <div className="font-bold">O(log N) Index</div>
                  </div>
                  <div className="rounded-xl bg-white/10 px-2.5 py-1.5 text-slate-100">
                    <div className="text-[10px] text-cyan-300 font-mono">TIẾNG VIỆT</div>
                    <div className="font-bold">&quot;vo hoang nam&quot;</div>
                  </div>
                  <div className="rounded-xl bg-white/10 px-2.5 py-1.5 text-slate-100">
                    <div className="text-[10px] text-cyan-300 font-mono">CHỐNG TRÙNG</div>
                    <div className="font-bold">Zero Overlap</div>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {kind === 'voice-poll' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 font-mono text-[10px] font-bold text-emerald-300 border border-emerald-400/40 backdrop-blur-md">
                  <Mic className="h-3 w-3" />
                  VOICE NOTE 1.5X & GROUP POLL
                </span>
                <span className="rounded-full bg-amber-500/25 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-200 border border-amber-400/40">
                  REALTIME VOTE
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-slate-950/90 p-3 border border-emerald-400/30 backdrop-blur-md">
                  <div className="flex items-center justify-between text-xs font-bold text-white mb-2">
                    <span className="flex items-center gap-1.5 text-emerald-300">
                      <Mic className="h-3.5 w-3.5" /> Ghi âm nhóm
                    </span>
                    <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                      1.5x · 0:14
                    </span>
                  </div>
                  <div className="flex items-end gap-1 h-7">
                    {[35, 70, 50, 95, 60, 85, 45, 90, 65, 80, 40, 75].map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-full bg-gradient-to-t from-emerald-500 to-amber-300"
                        style={{ height: `${h}%` }}
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-950/90 p-3 border border-amber-400/30 backdrop-blur-md space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Vote className="h-3.5 w-3.5" /> Liên hoan sau bảo vệ?
                  </div>
                  <div className="space-y-1 text-[11px] font-medium text-white">
                    <div className="flex justify-between">
                      <span>🍲 Lẩu Bò Nhúng Dấm</span>
                      <span className="text-emerald-300 font-bold">65%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                      <div className="h-full w-[65%] rounded-full bg-gradient-to-r from-emerald-400 to-teal-300" />
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}

          {kind === 'video-ai' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 font-mono text-[10px] font-bold text-rose-300 border border-rose-400/40 backdrop-blur-md">
                  <PhoneCall className="h-3 w-3" />
                  WEBRTC VIDEO CALL + SCREEN SHARE
                </span>
                <span className="rounded-full bg-fuchsia-500/25 px-2.5 py-1 font-mono text-[10px] font-bold text-fuchsia-200 border border-fuchsia-400/40">
                  PEEK AI
                </span>
              </div>

              <div className="rounded-2xl bg-slate-950/90 p-3.5 border border-rose-400/30 backdrop-blur-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
                  <Bot className="h-4 w-4" />
                  Tóm tắt nhanh bởi Peek AI
                </div>
                <p className="text-xs text-slate-100 leading-relaxed">
                  • Đã hoàn thành WebRTC Call 1-1 chia sẻ màn hình · Nhóm họp lúc 20:00 để chạy E2E demo.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {['"Okie chốt 20h nhé!"', '"Để tớ share màn hình"'].map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-gradient-to-r from-orange-500/30 to-pink-500/30 px-2.5 py-1 text-[11px] font-medium text-white border border-pink-400/30"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {kind === 'fun-games' ? (
            <>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 font-mono text-[10px] font-bold text-yellow-300 border border-yellow-400/40 backdrop-blur-md">
                  <Trophy className="h-3 w-3" />
                  KÉO - BÚA - BAO · XÚC XẮC · PHÁO HOA
                </span>
                <span className="rounded-full bg-pink-500/30 px-2.5 py-1 font-mono text-[10px] font-bold text-pink-100 border border-pink-400/40">
                  CHỐNG GIAN LẬN
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-slate-950/90 p-3 border border-fuchsia-400/35 backdrop-blur-md">
                  <div className="text-[11px] font-bold text-fuchsia-300 mb-1">
                    ✊ vs ✌️ · Kết quả bí mật
                  </div>
                  <div className="text-xs font-bold text-white">
                    Minh (Búa) thắng Linh (Kéo)! 🎉
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-950/90 p-3 border border-yellow-400/35 backdrop-blur-md">
                  <div className="text-[11px] font-bold text-yellow-300 mb-1">
                    ⚡ Chọc nhẹ & Bão Emoji
                  </div>
                  <div className="text-xs font-medium text-slate-100">
                    Rung màn hình + Pháo hoa 60fps
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      <div className={cn('h-1.5 w-full')} style={{ background: accentGradient }} />
    </div>
  );
};
