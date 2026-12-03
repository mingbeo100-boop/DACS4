import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { AttachmentDTO } from '@pulsechat/shared';
import { cn, resolveAssetUrl } from '@/lib/utils';

interface VoiceMessagePlayerProps {
  attachment: AttachmentDTO;
  isMe: boolean;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({
  attachment,
  isMe,
}) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(attachment.durationSec ?? 0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  const bars =
    attachment.waveform && attachment.waveform.length > 0
      ? attachment.waveform
      : [0.3, 0.55, 0.8, 0.45, 0.9, 0.7, 0.35, 0.75, 0.95, 0.6, 0.4, 0.85, 0.5, 0.65, 0.4];

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      void el.play().catch(() => toast.error('Không thể phát âm thanh'));
    }
  };

  const cycleRate = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div className="flex items-center gap-2.5 min-w-[220px] py-0.5">
      <audio
        ref={audioRef}
        src={resolveAssetUrl(attachment.url)}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          const d = e.currentTarget.duration || duration;
          if (d > 0) setProgress(e.currentTarget.currentTime / d);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Tạm dừng thoại' : 'Phát tin nhắn thoại'}
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer',
          isMe
            ? 'bg-white/25 text-white hover:bg-white/35'
            : 'accent-gradient text-white',
        )}
      >
        {playing ? (
          <Pause className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4 ml-0.5" />
        )}
      </button>

      <div className="flex flex-1 flex-col gap-1">
        <div className="flex h-6 items-center gap-[3px]">
          {bars.slice(0, 24).map((val, i) => {
            const barRatio = i / Math.min(bars.length, 24);
            const active = barRatio <= progress;
            return (
              <span
                key={i}
                className={cn(
                  'w-1 rounded-full transition-colors',
                  active
                    ? isMe
                      ? 'bg-white'
                      : 'bg-primary'
                    : isMe
                      ? 'bg-white/35'
                      : 'bg-muted-foreground/35',
                )}
                style={{
                  height: `${Math.max(22, Math.min(100, Math.round(val * 100)))}%`,
                }}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] opacity-80">
          <span className="font-mono">
            {formatSeconds(duration * progress || duration)}
          </span>
          <button
            type="button"
            onClick={cycleRate}
            className="rounded px-1 font-mono font-bold hover:bg-black/15 cursor-pointer"
          >
            {rate}x
          </button>
        </div>
      </div>
    </div>
  );
};

interface VoiceRecorderBarProps {
  onCancel: () => void;
  onFinish: (file: File, durationSec: number, waveform: number[]) => void;
}

export const VoiceRecorderBar: React.FC<VoiceRecorderBarProps> = ({
  onCancel,
  onFinish,
}) => {
  const [seconds, setSeconds] = useState(0);
  const [liveBars, setLiveBars] = useState<number[]>(Array(20).fill(0.2));

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const waveformHistoryRef = useRef<number[]>([]);
  const shouldSendRef = useRef(false);
  const startMsRef = useRef(Date.now());

  useEffect(() => {
    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    let cancelled = false;

    async function init() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm';
        const recorder = new MediaRecorder(stream, { mimeType: mime });
        recorderRef.current = recorder;
        startMsRef.current = Date.now();

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          if (!shouldSendRef.current) return;

          const blob = new Blob(chunksRef.current, { type: mime });
          const durSec = Math.max(1, (Date.now() - startMsRef.current) / 1000);
          const samples = waveformHistoryRef.current;
          const downsampled: number[] = [];
          const step = Math.max(1, Math.floor(samples.length / 24));
          for (let i = 0; i < samples.length && downsampled.length < 24; i += step) {
            downsampled.push(Number(samples[i].toFixed(2)));
          }
          const file = new File([blob], `voice-${Date.now()}.webm`, { type: mime });
          onFinish(
            file,
            durSec,
            downsampled.length > 0 ? downsampled : [0.35, 0.65, 0.5, 0.8],
          );
        };

        recorder.start(120);

        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const sampleLoop = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const norm = Math.max(0.15, Math.min(1, sum / (data.length * 140)));
          waveformHistoryRef.current.push(norm);
          setLiveBars((prev) => [...prev.slice(1), norm]);
          rafId = requestAnimationFrame(sampleLoop);
        };
        rafId = requestAnimationFrame(sampleLoop);
      } catch {
        toast.error('Không thể mở micro trên thiết bị này');
        onCancel();
      }
    }

    void init();
    const timer = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (rafId) cancelAnimationFrame(rafId);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => undefined);
      }
    };
  }, [onCancel, onFinish]);

  const handleStopAndSend = () => {
    shouldSendRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-3 w-3 rounded-full bg-rose-500 animate-pulse" />
        <Mic className="h-4 w-4 text-rose-400" />
        <span className="font-mono text-xs font-bold text-rose-300">
          {formatSeconds(seconds)}
        </span>
      </div>

      <div className="flex flex-1 items-center justify-center gap-1 h-7">
        {liveBars.map((b, i) => (
          <span
            key={i}
            className="w-1 rounded-full bg-rose-400 transition-all duration-75"
            style={{ height: `${Math.round(b * 100)}%` }}
          />
        ))}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl p-2 text-muted-foreground hover:bg-background/60 hover:text-rose-400 cursor-pointer"
          aria-label="Hủy ghi âm"
        >
          <Trash2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleStopAndSend}
          className="accent-gradient inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          Gửi thoại
        </button>
      </div>
    </div>
  );
};
