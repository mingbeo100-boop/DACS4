import { create } from 'zustand';

export interface FunBurstEvent {
  id: number;
  kind: 'confetti' | 'emoji';
  emoji?: string;
}

interface FunState {
  shakeTick: number;
  latestBurst: FunBurstEvent | null;
  triggerShake: () => void;
  triggerBurst: (kind: 'confetti' | 'emoji', emoji?: string) => void;
}

export const useFunStore = create<FunState>((set) => ({
  shakeTick: 0,
  latestBurst: null,
  triggerShake: () => set((s) => ({ shakeTick: s.shakeTick + 1 })),
  triggerBurst: (kind, emoji) =>
    set({
      latestBurst: { id: Date.now() + Math.random(), kind, emoji },
    }),
}));

const KEYWORD_BURST_MAP: Array<{ pattern: RegExp; emoji?: string; kind: 'confetti' | 'emoji' }> = [
  { pattern: /(chúc mừng|sinh nhật|happy birthday|10 điểm|xuất sắc|thành công)/i, kind: 'confetti' },
  { pattern: /(yêu|thả tim|love you|❤️|💖|💕)/i, kind: 'emoji', emoji: '❤️' },
  { pattern: /(tuyệt vời|đỉnh nóc|quá đỉnh|🔥)/i, kind: 'emoji', emoji: '🔥' },
  { pattern: /(haha|hihi|cười xỉu|😂|🤣)/i, kind: 'emoji', emoji: '😂' },
];

export function detectFunKeywordBurst(text: string): { kind: 'confetti' | 'emoji'; emoji?: string } | null {
  for (const rule of KEYWORD_BURST_MAP) {
    if (rule.pattern.test(text)) {
      return { kind: rule.kind, emoji: rule.emoji };
    }
  }
  return null;
}
