import { useSettingsStore } from '@/stores/useSettingsStore';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (!useSettingsStore.getState().soundEnabled) return null;
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0,
  endFreq?: number,
) {
  const ctx = getCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export const soundFx = {
  playSend() {
    playTone(520, 0.09, 'sine', 0.06, 0, 780);
  },
  playReceive() {
    playTone(587.33, 0.12, 'triangle', 0.07, 0);
    playTone(880, 0.16, 'sine', 0.06, 0.06);
  },
  playNudge() {
    playTone(220, 0.12, 'sawtooth', 0.06, 0, 340);
    playTone(260, 0.15, 'sawtooth', 0.06, 0.14, 420);
  },
  playConfetti() {
    playTone(523.25, 0.12, 'triangle', 0.07, 0);
    playTone(659.25, 0.12, 'triangle', 0.07, 0.06);
    playTone(783.99, 0.14, 'triangle', 0.07, 0.12);
    playTone(1046.5, 0.22, 'sine', 0.08, 0.18);
  },
  playDice() {
    for (let i = 0; i < 4; i++) {
      playTone(300 + i * 75, 0.045, 'square', 0.035, i * 0.055);
    }
  },
  playRingPulse() {
    playTone(659.25, 0.2, 'sine', 0.06, 0);
    playTone(783.99, 0.28, 'sine', 0.06, 0.22);
  },
};
