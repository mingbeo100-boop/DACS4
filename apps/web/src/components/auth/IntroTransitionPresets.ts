import gsap from 'gsap';
import type React from 'react';
import {
  Bot,
  Box,
  CheckCheck,
  Columns,
  Gamepad2,
  Layers,
  Mic,
  Search,
  ShieldCheck,
  Video,
  Zap,
} from 'lucide-react';
import { PeekMark } from '@/components/ui/PeekLogo';
import type { IntroVisualKind } from './IntroVisualStage';

export type BarbaTransitionMode =
  | 'curtain-split'
  | 'diagonal-wipe'
  | 'circular-iris'
  | 'flip-3d'
  | 'spotlight-rail'
  | 'multi-blinds'
  | 'spiral-vortex'
  | 'prism-converge';

export interface IntroChapter {
  code: string;
  mode: BarbaTransitionMode;
  modeLabel: string;
  directionLabel: string;
  textSide: 'left' | 'right';
  visualKind: IntroVisualKind;
  accentGradient: string;
  badgeClass: string;
  tag: string;
  title: string;
  subtitle: string;
  specs: Array<{ label: string; value: string }>;
  icons: React.FC<{ className?: string }>[];
}

export const INTRO_CHAPTERS: IntroChapter[] = [
  {
    code: '01 / 08',
    mode: 'curtain-split',
    modeLabel: 'CURTAIN SPLIT · XÉ DỌC',
    directionLabel: '↗ Tiến sâu trực diện',
    textSide: 'left',
    visualKind: 'hero',
    accentGradient: 'linear-gradient(135deg, #6366f1, #06b6d4, #ec4899)',
    badgeClass: 'bg-indigo-500/20 text-cyan-200 border-cyan-400/40',
    tag: 'PEEK · THẾ HỆ MỚI',
    title: 'Không gian Chat Đa sắc với 8 Kiểu Chuyển cảnh Biến hóa',
    subtitle:
      'Cuộn mượt bằng Lenis hoặc xem tự trình diễn 48s: mỗi phân đoạn kích hoạt một kiểu chuyển trang Barba + GSAP hoàn toàn khác nhau cùng sân khấu chat 3D.',
    specs: [
      { label: 'CUỘN MƯỢT', value: 'LENIS INERTIA' },
      { label: 'CHUYỂN CẢNH', value: '8 KIỂU GSAP' },
      { label: 'ĐỒ HỌA', value: 'THREE.JS CHAT' },
    ],
    icons: [PeekMark, Layers, ShieldCheck],
  },
  {
    code: '02 / 08',
    mode: 'diagonal-wipe',
    modeLabel: 'RAZOR WIPE · QUÉT CHÉO',
    directionLabel: '← Quét Phải → Trái',
    textSide: 'right',
    visualKind: 'realtime',
    accentGradient: 'linear-gradient(135deg, #2563eb, #14b8a6, #38bdf8)',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    tag: 'TRUYỀN TIN 0MS & ẢNH HD',
    title: 'Hiển thị tức thì 0ms · 4 Trạng thái & Nén ảnh Sharp WebP',
    subtitle:
      'Optimistic UI chèn tin ngay khi gõ Enter, đồng bộ Đang gửi → Đã gửi → Đã nhận → Đã xem qua Socket ACK và giữ nguyên tỷ lệ khung hình ảnh CLS = 0.',
    specs: [
      { label: 'TRẠNG THÁI', value: '4 BƯỚC ACK' },
      { label: 'XỬ LÝ ẢNH', value: 'SHARP WEBP + HD' },
      { label: 'CHỐNG RỚT', value: 'AUTO RE-SYNC' },
    ],
    icons: [CheckCheck, Zap, Box],
  },
  {
    code: '03 / 08',
    mode: 'circular-iris',
    modeLabel: 'IRIS PORTAL · KHẨU ĐỘ TRÒN',
    directionLabel: '◎ Mở tròn Từ tâm',
    textSide: 'left',
    visualKind: 'virtual-scroll',
    accentGradient: 'linear-gradient(135deg, #06b6d4, #3b82f6, #a855f7)',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
    tag: 'HIỆU NĂNG CHUẨN ZALO',
    title: 'Cuộn 60fps trên hàng nghìn tin & Tìm kiếm Không dấu',
    subtitle:
      'Ảo hóa danh sách TanStack Virtual chỉ dựng các bong bóng đang nhìn thấy, truy vấn Cursor 30 tin chỉ O(log N) và tìm bạn bè tiếng Việt không cần dấu.',
    specs: [
      { label: 'VIRTUALIZE', value: 'TANSTACK 60FPS' },
      { label: 'CHỈ MỤC DB', value: 'O(LOG N) INDEX' },
      { label: 'TÌM KIẾM', value: 'KHÔNG DẤU VN' },
    ],
    icons: [Search, Layers, Zap],
  },
  {
    code: '04 / 08',
    mode: 'flip-3d',
    modeLabel: '3D FLIP · LẬT KHÔNG GIAN',
    directionLabel: '↓ Lật 3D Trên → Xuống',
    textSide: 'right',
    visualKind: 'voice-poll',
    accentGradient: 'linear-gradient(135deg, #10b981, #0ea5e9, #f59e0b)',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    tag: 'TƯƠNG TÁC NHÓM ĐA PHƯƠNG TIỆN',
    title: 'Voice Note Sóng âm 2x & Bình chọn nhóm trực tiếp',
    subtitle:
      'Ghi âm tin nhắn thoại kèm biểu đồ sóng âm trực tiếp với tốc độ 1x / 1.5x / 2x, kết hợp khảo sát nhóm bình chọn nhiều đáp án nhảy phần trăm tức thì.',
    specs: [
      { label: 'GHI ÂM', value: 'SÓNG ÂM LIVE 2X' },
      { label: 'KHẢO SÁT', value: 'POLL REALTIME' },
      { label: 'MARKDOWN', value: 'CODE COPY 1-CLICK' },
    ],
    icons: [Mic, CheckCheck, Box],
  },
  {
    code: '05 / 08',
    mode: 'spotlight-rail',
    modeLabel: 'SPOTLIGHT RAIL · CUỘN NGANG',
    directionLabel: '↔ Trượt ngang Spotlight',
    textSide: 'left',
    visualKind: 'spotlight-rail',
    accentGradient: 'linear-gradient(135deg, #f59e0b, #ec4899, #6366f1)',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    tag: 'BỘ SƯU TẬP KHÔNG GIAN PEEK',
    title: 'Cuộn dọc biến thành Dải thẻ Trượt ngang Liên tục',
    subtitle:
      'Lấy cảm hứng từ spotlight cuộn ngang của Ilimitado Studio: khi bạn tiếp tục lăn chuột xuống, cả 4 không gian tính năng của Peek lướt ngang qua tầm mắt.',
    specs: [
      { label: 'CHẾ ĐỘ', value: 'PIN HORIZONTAL' },
      { label: 'MARQUEE', value: 'ĐỔI CHIỀU THEO CUỘN' },
      { label: 'KHO RIÊNG', value: 'VAULT + CTRL K' },
    ],
    icons: [Columns, PeekMark, Layers],
  },
  {
    code: '06 / 08',
    mode: 'multi-blinds',
    modeLabel: 'SLIDE BLINDS · RÈM LÁ MÀU',
    directionLabel: '→ Đảo Trái → Phải',
    textSide: 'right',
    visualKind: 'video-ai',
    accentGradient: 'linear-gradient(135deg, #f97316, #f43f5e, #8b5cf6)',
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    tag: 'KẾT NỐI & TRÍ TUỆ NHÂN TẠO',
    title: 'Video Call WebRTC Chia sẻ màn hình & Trợ lý Peek AI',
    subtitle:
      'Gọi thoại & Video 1-1 qua Socket Signaling, chia sẻ slide thuyết trình trực tiếp, cùng trợ lý Peek AI tóm tắt nhanh và gợi ý 3 câu trả lời tiếng Việt.',
    specs: [
      { label: 'CUỘC GỌI', value: 'WEBRTC HD + SHARE' },
      { label: 'TRỢ LÝ AI', value: 'TÓM TẮT & GỢI Ý' },
      { label: 'BẢO MẬT', value: 'JWT + RATE LIMIT' },
    ],
    icons: [Video, Bot, ShieldCheck],
  },
  {
    code: '07 / 08',
    mode: 'spiral-vortex',
    modeLabel: 'SPIRAL ZOOM · XOÁY VÀO TÂM',
    directionLabel: '⤴ Xoắn ốc Dưới → Lên',
    textSide: 'left',
    visualKind: 'fun-games',
    accentGradient: 'linear-gradient(135deg, #d946ef, #eab308, #06b6d4)',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
    tag: 'GIẢI TRÍ & TƯƠNG TÁC VUI NHỘN',
    title: 'Chọc nhẹ Rung màn hình, Bão Emoji & Kéo-Búa-Bao bí mật',
    subtitle:
      'Gửi từ khóa lễ hội kích hoạt pháo hoa 60fps, thả bão Emoji, tung xúc xắc, đồng xu và thách đấu Kéo-Búa-Bao khóa nước đi chống gian lận.',
    specs: [
      { label: 'MINI-GAME', value: 'RPS + XÚC XẮC' },
      { label: 'PHÁO HOA', value: 'CANVAS 60FPS' },
      { label: 'CHỮ ĐẸP', value: 'NHẢY · CẦU VỒNG' },
    ],
    icons: [Gamepad2, PeekMark, Zap],
  },
  {
    code: '08 / 08',
    mode: 'prism-converge',
    modeLabel: 'PRISM CONVERGE · HỘI TỤ ĐA SẮC',
    directionLabel: '✦ Toàn cảnh Panorama',
    textSide: 'left',
    visualKind: 'collage',
    accentGradient: 'linear-gradient(135deg, #6366f1, #06b6d4, #ec4899)',
    badgeClass: 'bg-violet-500/25 text-white border-white/30',
    tag: 'PEEK DACS4 · SẴN SÀNG',
    title: '5 Tài khoản Demo, 135+ Tin nhắn & Đổi 4 Bảng màu Đồng bộ',
    subtitle:
      'Từ Intro đến Đăng nhập và Phòng chat bên trong đều đồng nhất bảng màu 3 sắc kèm 3D Mode Cao/Nhẹ/Tắt. Nhấn nút nam châm bên dưới để vào Peek ngay!',
    specs: [
      { label: 'TÀI KHOẢN', value: '5 DEMO CÓ SẴN' },
      { label: 'CHỦ ĐỀ', value: '4 BẢNG MÀU PRISM' },
      { label: 'GIÁM SÁT', value: 'HUD FPS & MS' },
    ],
    icons: [PeekMark, CheckCheck, Box],
  },
];

export interface TransitionStageRefs {
  stageEl: HTMLElement | null;
  textEl: HTMLElement | null;
  visualEl: HTMLElement | null;
  curtainTopEl: HTMLElement | null;
  curtainBottomEl: HTMLElement | null;
  wipeSheetEl: HTMLElement | null;
  blindsContainerEl: HTMLElement | null;
}

/**
 * Thuc thi chuyen canh dong kieu Barba + GSAP khac nhau cho tung chang.
 */
export function runBarbaStyleTransition(
  refs: TransitionStageRefs,
  mode: BarbaTransitionMode,
  isForward: boolean,
): void {
  const {
    stageEl,
    textEl,
    visualEl,
    curtainTopEl,
    curtainBottomEl,
    wipeSheetEl,
    blindsContainerEl,
  } = refs;
  if (!stageEl || !textEl || !visualEl) return;

  const targets = [
    stageEl,
    textEl,
    visualEl,
    curtainTopEl,
    curtainBottomEl,
    wipeSheetEl,
    blindsContainerEl,
  ].filter(Boolean);
  gsap.killTweensOf(targets);

  const dir = isForward ? 1 : -1;

  // Reset toan bo thuoc tinh transform/clipPath truoc khi doi sang kieu chuyen trang moi
  gsap.set([stageEl, textEl, visualEl], {
    clearProps: 'clipPath,transform,opacity',
  });

  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    gsap.fromTo([textEl, visualEl], { opacity: 0.6 }, { opacity: 1, duration: 0.15 });
    return;
  }

  // Reset trang thai lop phu Barba truoc moi hieu ung
  if (curtainTopEl && curtainBottomEl) {
    gsap.set([curtainTopEl, curtainBottomEl], { yPercent: (i) => (i === 0 ? -105 : 105), opacity: 0 });
  }
  if (wipeSheetEl) {
    gsap.set(wipeSheetEl, { xPercent: -115, opacity: 0 });
  }
  if (blindsContainerEl) {
    const bars = Array.from(blindsContainerEl.children);
    gsap.killTweensOf(bars);
    gsap.set(bars, { scaleY: 0, opacity: 0 });
  }

  switch (mode) {
    case 'curtain-split': {
      if (curtainTopEl && curtainBottomEl) {
        gsap.fromTo(
          curtainTopEl,
          { yPercent: 0, opacity: 0.92 },
          { yPercent: -105, opacity: 0, duration: 0.65, ease: 'expo.inOut' },
        );
        gsap.fromTo(
          curtainBottomEl,
          { yPercent: 0, opacity: 0.92 },
          { yPercent: 105, opacity: 0, duration: 0.65, ease: 'expo.inOut' },
        );
      }
      gsap.fromTo(
        textEl,
        { y: 64 * dir, opacity: 0, scale: 0.95 },
        { y: 0, opacity: 1, scale: 1, duration: 0.55, ease: 'power4.out' },
      );
      gsap.fromTo(
        visualEl,
        { y: -56 * dir, opacity: 0, scale: 0.9 },
        { y: 0, opacity: 1, scale: 1, duration: 0.62, ease: 'power4.out', delay: 0.05 },
      );
      break;
    }

    case 'diagonal-wipe': {
      if (wipeSheetEl) {
        gsap.fromTo(
          wipeSheetEl,
          { xPercent: -105 * dir, skewX: -14 * dir, opacity: 0.85 },
          { xPercent: 115 * dir, skewX: -14 * dir, opacity: 0, duration: 0.68, ease: 'expo.inOut' },
        );
      }
      gsap.fromTo(
        stageEl,
        { clipPath: dir > 0 ? 'polygon(0 0, 18% 0, 0 100%, 0 100%)' : 'polygon(82% 0, 100% 0, 100% 100%, 100% 100%)', opacity: 0.3 },
        { clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)', opacity: 1, duration: 0.62, ease: 'expo.out' },
      );
      gsap.fromTo(
        textEl,
        { x: 90 * dir, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.55, ease: 'power3.out' },
      );
      gsap.fromTo(
        visualEl,
        { x: -90 * dir, rotate: -3 * dir, opacity: 0 },
        { x: 0, rotate: 0, opacity: 1, duration: 0.6, ease: 'power3.out' },
      );
      break;
    }

    case 'circular-iris': {
      gsap.fromTo(
        stageEl,
        { clipPath: 'circle(10% at 50% 50%)', opacity: 0.45 },
        { clipPath: 'circle(135% at 50% 50%)', opacity: 1, duration: 0.72, ease: 'expo.out' },
      );
      gsap.fromTo(
        textEl,
        { scale: 0.86, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.58, ease: 'back.out(1.4)' },
      );
      gsap.fromTo(
        visualEl,
        { scale: 1.14, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.62, ease: 'power4.out' },
      );
      break;
    }

    case 'flip-3d': {
      gsap.fromTo(
        stageEl,
        { transformPerspective: 1400, rotationY: 18 * dir, opacity: 0.25 },
        { transformPerspective: 1400, rotationY: 0, opacity: 1, duration: 0.68, ease: 'expo.out' },
      );
      gsap.fromTo(
        textEl,
        { transformPerspective: 1100, rotationX: -22 * dir, y: -44 * dir, opacity: 0 },
        { transformPerspective: 1100, rotationX: 0, y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' },
      );
      gsap.fromTo(
        visualEl,
        { transformPerspective: 1100, rotationY: -24 * dir, opacity: 0 },
        { transformPerspective: 1100, rotationY: 0, opacity: 1, duration: 0.65, ease: 'power3.out' },
      );
      break;
    }

    case 'spotlight-rail': {
      gsap.fromTo(
        stageEl,
        { clipPath: 'inset(0 40% 0 40%)', opacity: 0.4 },
        { clipPath: 'inset(0 0% 0 0%)', opacity: 1, duration: 0.62, ease: 'expo.out' },
      );
      gsap.fromTo(
        textEl,
        { x: -64, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.52, ease: 'power4.out' },
      );
      gsap.fromTo(
        visualEl,
        { x: 110, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.58, ease: 'power4.out' },
      );
      break;
    }

    case 'multi-blinds': {
      if (blindsContainerEl) {
        const bars = Array.from(blindsContainerEl.children);
        gsap.fromTo(
          bars,
          { scaleY: 1, opacity: 0.88, transformOrigin: dir > 0 ? 'top center' : 'bottom center' },
          {
            scaleY: 0,
            opacity: 0,
            duration: 0.52,
            stagger: 0.055,
            ease: 'expo.inOut',
          },
        );
      }
      gsap.fromTo(
        textEl,
        { x: 76 * dir, y: 20, opacity: 0 },
        { x: 0, y: 0, opacity: 1, duration: 0.58, ease: 'power4.out', delay: 0.08 },
      );
      gsap.fromTo(
        visualEl,
        { x: -76 * dir, y: -20, opacity: 0 },
        { x: 0, y: 0, opacity: 1, duration: 0.62, ease: 'power4.out', delay: 0.08 },
      );
      break;
    }

    case 'spiral-vortex': {
      gsap.fromTo(
        stageEl,
        { rotate: -6 * dir, scale: 0.84, opacity: 0.2 },
        { rotate: 0, scale: 1, opacity: 1, duration: 0.64, ease: 'back.out(1.25)' },
      );
      gsap.fromTo(
        textEl,
        { x: -48, y: 48, rotate: -3, opacity: 0 },
        { x: 0, y: 0, rotate: 0, opacity: 1, duration: 0.56, ease: 'power3.out' },
      );
      gsap.fromTo(
        visualEl,
        { x: 48, y: -48, rotate: 3, opacity: 0 },
        { x: 0, y: 0, rotate: 0, opacity: 1, duration: 0.6, ease: 'power3.out' },
      );
      break;
    }

    case 'prism-converge': {
      gsap.fromTo(
        stageEl,
        { clipPath: 'inset(12% 12% 12% 12% round 28px)', opacity: 0.35 },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)', opacity: 1, duration: 0.64, ease: 'expo.out' },
      );
      gsap.fromTo(
        textEl,
        { x: -80, scale: 0.94, opacity: 0 },
        { x: 0, scale: 1, opacity: 1, duration: 0.58, ease: 'power4.out' },
      );
      gsap.fromTo(
        visualEl,
        { x: 80, scale: 0.94, opacity: 0 },
        { x: 0, scale: 1, opacity: 1, duration: 0.62, ease: 'power4.out' },
      );
      break;
    }
  }
}
