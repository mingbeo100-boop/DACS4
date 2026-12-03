import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Coins,
  Dices,
  FileText,
  Gamepad2,
  Image as ImageIcon,
  Mic,
  Paperclip,
  PartyPopper,
  SendHorizontal,
  Smile,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  UPLOAD_LIMITS,
  type FunTextEffect,
  type MessageDTO,
  type RpsMove,
} from '@pulsechat/shared';
import { ApiRequestError, messageApi } from '@/lib/api';
import { formatBytes } from '@/lib/imageCompress';
import { getPulseSocket } from '@/lib/socket';
import { soundFx } from '@/lib/soundFx';
import { cn } from '@/lib/utils';
import { useFunStore } from '@/stores/useFunStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { VoiceRecorderBar } from './VoiceMessage';

const QUICK_EMOJI_GROUPS = [
  {
    label: 'Cảm xúc',
    items: ['😀', '😂', '🥰', '😍', '😎', '🤩', '🤔', '😅', '😭', '😮', '🔥', '✨'],
  },
  {
    label: 'Cử chỉ & Khen ngợi',
    items: ['👍', '👏', '🙌', '❤️', '💯', '🚀', '🎉', '💡', '✅', '📌', '⚡', '💻'],
  },
];

const BURST_EMOJIS = ['🎉', '❤️', '🔥', '😂', '🚀', '🥳'];

const TEXT_EFFECT_OPTIONS: Array<{ id: FunTextEffect; label: string }> = [
  { id: 'none', label: 'Thường' },
  { id: 'bounce', label: 'Nhảy tưng 🎉' },
  { id: 'rainbow', label: 'Cầu vồng 🌈' },
  { id: 'confetti', label: 'Nổ pháo ✨' },
];

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string | null;
  isImage: boolean;
}

interface ComposerProps {
  conversationId: string;
  isGroup: boolean;
  replyTarget: MessageDTO | null;
  droppedFiles: File[];
  onClearDroppedFiles: () => void;
  onCancelReply: () => void;
  onOpenPollModal: () => void;
  onTypingSignal: (isTyping: boolean) => void;
  onSend: (payload: {
    text: string;
    files: File[];
    replyToId: string | null;
    effect: FunTextEffect;
    audioMeta?: { durationSec: number; waveform: number[] };
  }) => Promise<void>;
}

export const Composer: React.FC<ComposerProps> = ({
  conversationId,
  isGroup,
  replyTarget,
  droppedFiles,
  onClearDroppedFiles,
  onCancelReply,
  onOpenPollModal,
  onTypingSignal,
  onSend,
}) => {
  const hdUpload = useSettingsStore((s) => s.hdUpload);
  const setHdUpload = useSettingsStore((s) => s.setHdUpload);

  const [text, setText] = useState('');
  const [queued, setQueued] = useState<QueuedFile[]>([]);
  const [sending, setSending] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [effect, setEffect] = useState<FunTextEffect>('none');
  const [funPopoverOpen, setFunPopoverOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [loadingSuggest, setLoadingSuggest] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingActiveRef = useRef(false);
  const queuedRef = useRef<QueuedFile[]>([]);

  useEffect(() => {
    queuedRef.current = queued;
  }, [queued]);

  useEffect(() => {
    setSuggestions(null);
    setRecordingVoice(false);
  }, [conversationId]);

  const appendFiles = (files: File[]) => {
    setQueued((prev) => {
      const remaining = Math.max(0, UPLOAD_LIMITS.MAX_FILES_PER_MESSAGE - prev.length);
      const nextItems = files.slice(0, remaining).map((file) => {
        const isImage = file.type.startsWith('image/');
        return {
          id: `${file.name}-${Date.now()}-${Math.random()}`,
          file,
          isImage,
          previewUrl: isImage ? URL.createObjectURL(file) : null,
        };
      });
      return [...prev, ...nextItems];
    });
  };

  useEffect(() => {
    if (droppedFiles.length > 0) {
      appendFiles(droppedFiles);
      onClearDroppedFiles();
    }
  }, [droppedFiles, onClearDroppedFiles]);

  useEffect(() => {
    return () => {
      queuedRef.current.forEach((q) => {
        if (q.previewUrl) URL.revokeObjectURL(q.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (isTypingActiveRef.current) {
        onTypingSignal(false);
        isTypingActiveRef.current = false;
      }
    };
  }, [onTypingSignal]);

  const removeQueued = (id: string) => {
    setQueued((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.id !== id);
    });
  };

  const notifyTyping = (value: string) => {
    const hasContent = value.trim().length > 0;
    if (hasContent && !isTypingActiveRef.current) {
      isTypingActiveRef.current = true;
      onTypingSignal(true);
    }
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);

    if (hasContent) {
      typingTimeoutRef.current = window.setTimeout(() => {
        isTypingActiveRef.current = false;
        onTypingSignal(false);
      }, 2200);
    } else if (isTypingActiveRef.current) {
      isTypingActiveRef.current = false;
      onTypingSignal(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    if (sending) return;
    const rawText = overrideText !== undefined ? overrideText : text;
    const trimmed = rawText.trim();
    if (!trimmed && queued.length === 0) return;

    const sentSnapshot = queued;
    const filesToSend = sentSnapshot.map((q) => q.file);
    const replyToId = replyTarget?.id ?? null;
    const chosenEffect = effect;

    if (overrideText === undefined) setText('');
    setQueued([]);
    setEffect('none');
    setSuggestions(null);
    onCancelReply();

    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (isTypingActiveRef.current) {
      isTypingActiveRef.current = false;
      onTypingSignal(false);
    }

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    setSending(true);
    try {
      await onSend({
        text: trimmed,
        files: filesToSend,
        replyToId,
        effect: chosenEffect,
      });
    } finally {
      sentSnapshot.forEach((q) => {
        if (q.previewUrl) URL.revokeObjectURL(q.previewUrl);
      });
      setSending(false);
    }
  };

  const handleSendVoice = async (
    file: File,
    durationSec: number,
    waveform: number[],
  ) => {
    setRecordingVoice(false);
    setSending(true);
    try {
      await onSend({
        text: '',
        files: [file],
        replyToId: replyTarget?.id ?? null,
        effect: 'none',
        audioMeta: { durationSec, waveform },
      });
      onCancelReply();
    } finally {
      setSending(false);
    }
  };

  const handleRoll = async (kind: 'DICE' | 'COIN') => {
    setFunPopoverOpen(false);
    soundFx.playDice();
    try {
      await messageApi.rollFun(conversationId, kind);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Lỗi tung minigame');
    }
  };

  const handleStartRps = async (move: RpsMove) => {
    setFunPopoverOpen(false);
    soundFx.playDice();
    try {
      await messageApi.startRps(conversationId, move);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Không thể thách đấu');
    }
  };

  const handleEmojiBurst = (emoji: string) => {
    setFunPopoverOpen(false);
    useFunStore.getState().triggerBurst('emoji', emoji);
    soundFx.playConfetti();
    getPulseSocket()?.emit('fun:emoji_burst', { conversationId, emoji });
  };

  const handleFetchSuggestions = async () => {
    if (suggestions) {
      setSuggestions(null);
      return;
    }
    setLoadingSuggest(true);
    try {
      const res = await messageApi.aiSuggest(conversationId);
      setSuggestions(res.suggestions);
    } catch {
      toast.error('Không thể tải gợi ý trả lời');
    } finally {
      setLoadingSuggest(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      appendFiles(imageFiles);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    } else if (e.key === 'Escape' && replyTarget) {
      onCancelReply();
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setText((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  return (
    <div className="border-t border-border/60 p-3 space-y-2.5 bg-background/25">
      {/* Goi y tra loi nhanh PulseAI */}
      {suggestions && suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary mr-1">
            <Sparkles className="h-3 w-3" />
            Gợi ý AI:
          </span>
          {suggestions.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => void handleSend(s)}
              className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium hover:bg-primary/20 transition-colors cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>
      ) : null}

      {/* Thanh Reply Preview */}
      {replyTarget ? (
        <div className="flex items-center justify-between rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-primary">
              Đang trả lời {replyTarget.sender.displayName}
            </span>
            <p className="truncate text-muted-foreground">
              {replyTarget.content || '[Đính kèm phương tiện]'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="rounded-lg p-1 text-muted-foreground hover:bg-background/60 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Thanh xem truoc anh/file */}
      {queued.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
          {queued.map((item) => (
            <div
              key={item.id}
              className="relative shrink-0 rounded-xl border border-border/70 bg-secondary/70 p-1.5"
            >
              {item.isImage && item.previewUrl ? (
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-16 w-16 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-16 w-40 items-center gap-2 px-2">
                  <FileText className="h-5 w-5 text-primary shrink-0" />
                  <div className="min-w-0 text-xs">
                    <div className="truncate font-medium">{item.file.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {formatBytes(item.file.size)}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => removeQueued(item.id)}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-background border border-border text-foreground shadow hover:bg-destructive hover:text-white cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {recordingVoice ? (
        <VoiceRecorderBar
          onCancel={() => setRecordingVoice(false)}
          onFinish={handleSendVoice}
        />
      ) : (
        <div className="flex items-end gap-1.5 rounded-2xl border border-border/70 bg-background/50 p-2 focus-within:border-primary/60 transition-colors">
          <div className="flex flex-wrap items-center gap-0.5 pb-0.5">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              aria-label="Chọn hình ảnh"
              className="rounded-xl p-1.5 sm:p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
            >
              <ImageIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Đính kèm tệp"
              className="rounded-xl p-1.5 sm:p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setRecordingVoice(true)}
              aria-label="Ghi âm tin nhắn thoại"
              title="Gửi tin nhắn thoại"
              className="rounded-xl p-1.5 sm:p-2 text-muted-foreground hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
            >
              <Mic className="h-4 w-4" />
            </button>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Chèn Emoji"
                  className="rounded-xl p-1.5 sm:p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                >
                  <Smile className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-3" side="top" align="start">
                <div className="space-y-3">
                  {QUICK_EMOJI_GROUPS.map((grp) => (
                    <div key={grp.label}>
                      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {grp.label}
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {grp.items.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => insertEmoji(em)}
                            className="rounded-lg p-1.5 text-lg hover:bg-accent transition-colors cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {/* Menu Mini-Game & Vui nhon */}
            <Popover open={funPopoverOpen} onOpenChange={setFunPopoverOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Giải trí & Bình chọn"
                  title="Mini-game, Bão Emoji & Bình chọn"
                  className="rounded-xl p-1.5 sm:p-2 text-muted-foreground hover:bg-primary/15 hover:text-primary transition-colors cursor-pointer"
                >
                  <Gamepad2 className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-3 space-y-3" side="top" align="start">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <PartyPopper className="h-3.5 w-3.5 text-primary" />
                  Tương tác vui nhộn & Nhóm
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRoll('DICE')}
                    className="justify-start"
                  >
                    <Dices className="h-3.5 w-3.5 text-primary" />
                    Tung xúc xắc
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRoll('COIN')}
                    className="justify-start"
                  >
                    <Coins className="h-3.5 w-3.5 text-amber-400" />
                    Tung đồng xu
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Thách đấu Kéo - Búa - Bao bí mật
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleStartRps('ROCK')}
                    >
                      ✊ Búa
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleStartRps('SCISSORS')}
                    >
                      ✌️ Kéo
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleStartRps('PAPER')}
                    >
                      ✋ Bao
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Thả Bão Emoji toàn màn hình
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {BURST_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => handleEmojiBurst(em)}
                        className="rounded-lg bg-secondary/60 py-1.5 text-base hover:scale-110 hover:bg-primary/20 transition-all cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {isGroup ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setFunPopoverOpen(false);
                      onOpenPollModal();
                    }}
                    className="w-full"
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Tạo bình chọn nhóm
                  </Button>
                ) : null}
              </PopoverContent>
            </Popover>

            {/* Hieu ung chu dac biet */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Hiệu ứng tin nhắn"
                  title="Chọn hiệu ứng tin nhắn"
                  className={cn(
                    'rounded-xl p-1.5 sm:p-2 transition-colors cursor-pointer',
                    effect !== 'none'
                      ? 'bg-primary/20 text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Wand2 className="h-4 w-4" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-44 p-1.5 space-y-1" side="top">
                {TEXT_EFFECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEffect(opt.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs cursor-pointer',
                      effect === opt.id
                        ? 'accent-gradient text-white font-semibold'
                        : 'hover:bg-accent',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </PopoverContent>
            </Popover>

            {/* Nut goi y AI */}
            <button
              type="button"
              onClick={() => void handleFetchSuggestions()}
              disabled={loadingSuggest}
              aria-label="Gợi ý trả lời PulseAI"
              title="PulseAI gợi ý trả lời nhanh"
              className={cn(
                'rounded-xl p-1.5 sm:p-2 transition-colors cursor-pointer',
                suggestions
                  ? 'bg-primary/20 text-primary'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Sparkles className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setHdUpload(!hdUpload)}
              title={
                hdUpload
                  ? 'Đang bật gửi ảnh HD (giữ độ phân giải cao)'
                  : 'Chế độ Chuẩn (nén nhẹ ảnh trước khi tải lên)'
              }
              className={cn(
                'ml-0.5 inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-[11px] font-bold transition-all cursor-pointer',
                hdUpload
                  ? 'accent-gradient border-transparent text-white shadow-sm'
                  : 'border-border/80 bg-secondary/60 text-muted-foreground hover:text-foreground',
              )}
            >
              HD
            </button>
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={(e) => {
              if (e.target.files) appendFiles(Array.from(e.target.files));
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => {
              if (e.target.files) appendFiles(Array.from(e.target.files));
              e.target.value = '';
            }}
            className="hidden"
          />

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              notifyTyping(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 128)}px`;
            }}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            placeholder="Nhắn tin, dán ảnh Ctrl+V, hoặc ```code```..."
            className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-muted-foreground custom-scrollbar"
          />

          <Button
            type="button"
            size="icon"
            onClick={() => void handleSend()}
            disabled={sending || (!text.trim() && queued.length === 0)}
            aria-label="Gửi tin nhắn"
            className="h-9 w-9 shrink-0 rounded-xl"
          >
            <SendHorizontal className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
};
