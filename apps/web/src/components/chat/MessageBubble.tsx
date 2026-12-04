import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileText,
  Forward,
  Languages,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  Reply,
  RotateCcw,
  SmilePlus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  REACTION_EMOJIS,
  RECALL_WINDOW_MS,
  type AiMessageAction,
  type AiMessageInsightDTO,
  type AttachmentDTO,
  type FunTextEffect,
  type MessageDTO,
  type ReactionEmoji,
} from '@pulsechat/shared';
import { ApiRequestError, messageApi } from '@/lib/api';
import { formatBytes } from '@/lib/imageCompress';
import { cn, formatShortTime, resolveAssetUrl } from '@/lib/utils';
import { useUiStore } from '@/stores/useUiStore';
import { UserAvatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { GameCard } from './GameCard';
import { MessageMarkdown } from './MessageMarkdown';
import { PollCard } from './PollCard';
import { VoiceMessagePlayer } from './VoiceMessage';

interface MessageBubbleProps {
  message: MessageDTO;
  isMe: boolean;
  isGroup: boolean;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  isHighlighted: boolean;
  onReply: (msg: MessageDTO) => void;
  onReact: (messageId: string, emoji: ReactionEmoji) => void;
  onTogglePin: (messageId: string, currentlyPinned: boolean) => void;
  onEditSave: (messageId: string, newContent: string) => Promise<void>;
  onForward: (msg: MessageDTO) => void;
  onRecall: (messageId: string) => void;
  onDeleteForMe: (messageId: string) => void;
  onRetry: (msg: MessageDTO) => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenLightbox: (att: AttachmentDTO) => void;
}

function renderStatusBadge(status: MessageDTO['status'], onRetry: () => void) {
  switch (status) {
    case 'SENDING':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Đang gửi
        </span>
      );
    case 'SENT':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <Check className="h-3 w-3" />
          Đã gửi
        </span>
      );
    case 'DELIVERED':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
          <CheckCheck className="h-3 w-3" />
          Đã nhận
        </span>
      );
    case 'SEEN':
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary">
          <CheckCheck className="h-3 w-3" />
          Đã xem
        </span>
      );
    case 'FAILED':
      return (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400 hover:bg-rose-500/25 cursor-pointer"
        >
          <AlertCircle className="h-3 w-3" />
          Lỗi · Thử gửi lại
        </button>
      );
  }
}

const MESSAGE_AI_ACTIONS: Array<{ id: AiMessageAction; label: string }> = [
  { id: 'translate_vi', label: 'Dịch → Tiếng Việt' },
  { id: 'translate_en', label: 'Dịch → Tiếng Anh' },
  { id: 'explain', label: 'Giải thích ý & Code' },
  { id: 'extract_tasks', label: 'Trích xuất đầu việc' },
];

export const MessageBubble: React.FC<MessageBubbleProps> = React.memo(
  ({
    message,
    isMe,
    isGroup,
    isFirstInGroup,
    isLastInGroup,
    isHighlighted,
    onReply,
    onReact,
    onTogglePin,
    onEditSave,
    onForward,
    onRecall,
    onDeleteForMe,
    onRetry,
    onJumpToMessage,
    onOpenLightbox,
  }) => {
    const [editing, setEditing] = useState(false);
    const [editText, setEditText] = useState(message.content);
    const [savingEdit, setSavingEdit] = useState(false);
    const [aiPopoverOpen, setAiPopoverOpen] = useState(false);
    const [analyzingAi, setAnalyzingAi] = useState(false);
    const [aiInsight, setAiInsight] = useState<AiMessageInsightDTO | null>(null);

    if (message.type === 'SYSTEM') {
      return (
        <div className="flex justify-center py-2 px-4">
          <span className="rounded-full border border-border/60 bg-secondary/50 px-3.5 py-1 text-[11px] text-muted-foreground text-center">
            {message.content}
          </span>
        </div>
      );
    }

    const canEdit =
      isMe &&
      !message.isRecalled &&
      message.type === 'TEXT' &&
      message.status !== 'SENDING' &&
      message.status !== 'FAILED';

    const canRecall =
      isMe &&
      !message.isRecalled &&
      message.status !== 'SENDING' &&
      message.status !== 'FAILED' &&
      Date.now() - new Date(message.createdAt).getTime() <= RECALL_WINDOW_MS;

    const canForward =
      !message.isRecalled &&
      message.status !== 'SENDING' &&
      message.type !== 'POLL' &&
      message.type !== 'GAME';

    const effect = (message.metadata?.effect as FunTextEffect | undefined) ?? 'none';
    const isAiBot = Boolean(message.metadata?.isAiBot);
    const aiModelLabel =
      typeof message.metadata?.aiModel === 'string'
        ? message.metadata.aiModel
        : null;
    const forwardedFrom =
      typeof message.metadata?.forwardedFrom === 'string'
        ? message.metadata.forwardedFrom
        : null;

    const canAnalyzeAi =
      !message.isRecalled &&
      message.type === 'TEXT' &&
      message.content.trim().length > 0 &&
      message.status !== 'SENDING' &&
      message.status !== 'FAILED';

    const handleAnalyzeMessage = async (action: AiMessageAction) => {
      setAiPopoverOpen(false);
      setAnalyzingAi(true);
      try {
        const res = await messageApi.aiAnalyzeMessage(message.id, action);
        setAiInsight(res.insight);
      } catch (err) {
        toast.error(
          err instanceof ApiRequestError
            ? err.message
            : 'Peek AI không thể phân tích tin nhắn này',
          {
            action: {
              label: 'Cài đặt AI',
              onClick: () => useUiStore.getState().openSettings('ai'),
            },
          },
        );
      } finally {
        setAnalyzingAi(false);
      }
    };

    const imageAttachments = message.attachments.filter((a) => a.kind === 'IMAGE');
    const audioAttachments = message.attachments.filter((a) => a.kind === 'AUDIO');
    const fileAttachments = message.attachments.filter((a) => a.kind === 'FILE');

    const submitEdit = async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = editText.trim();
      if (!trimmed || trimmed === message.content) {
        setEditing(false);
        return;
      }
      setSavingEdit(true);
      try {
        await onEditSave(message.id, trimmed);
        setEditing(false);
      } finally {
        setSavingEdit(false);
      }
    };

    return (
      <div
        className={cn(
          'group relative flex gap-2.5 px-4 transition-colors duration-300',
          isFirstInGroup ? 'pt-2.5' : 'pt-0.5',
          isLastInGroup ? 'pb-1.5' : 'pb-0.5',
          isMe ? 'justify-end' : 'justify-start',
          isHighlighted && 'bg-primary/15 rounded-2xl',
        )}
      >
        {!isMe ? (
          <div className="w-8 shrink-0 flex items-end pb-1">
            {isLastInGroup ? (
              isAiBot ? (
                <div className="accent-gradient accent-glow flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm">
                  <Bot className="h-4 w-4" />
                </div>
              ) : (
                <UserAvatar
                  name={message.sender.displayName}
                  avatarUrl={message.sender.avatarUrl}
                  seed={message.sender.id}
                  size="sm"
                />
              )
            ) : null}
          </div>
        ) : null}

        <div
          className={cn(
            'relative flex max-w-[82%] sm:max-w-[70%] flex-col',
            isMe ? 'items-end' : 'items-start',
          )}
        >
          {!isMe && (isGroup || isAiBot) && isFirstInGroup ? (
            <div className="mb-1 ml-1 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <span>{message.sender.displayName}</span>
              {isAiBot ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-primary">
                  <Sparkles className="h-2.5 w-2.5" />
                  {aiModelLabel || 'AI'}
                </span>
              ) : null}
            </div>
          ) : null}

          <div
            className={cn(
              'relative flex items-center gap-1.5',
              isMe ? 'flex-row-reverse' : 'flex-row',
            )}
          >
            {/* Bong bong tin nhan co ho tro hieu ung spring vui nhon */}
            <motion.div
              initial={
                effect === 'bounce'
                  ? { scale: 0.72, y: 12 }
                  : effect === 'confetti'
                    ? { scale: 0.85 }
                    : false
              }
              animate={{ scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 16 }}
              className={cn(
                'relative rounded-2xl px-3.5 py-2 text-sm shadow-sm transition-all',
                message.isRecalled
                  ? 'border border-dashed border-border/80 bg-secondary/40 text-muted-foreground italic'
                  : effect === 'rainbow'
                    ? 'bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-amber-500 text-white shadow-lg ring-1 ring-white/30'
                    : effect === 'confetti'
                      ? 'accent-gradient text-white ring-2 ring-amber-300/70 shadow-lg'
                      : isMe
                        ? 'accent-gradient accent-glow text-white shadow-md'
                        : isAiBot
                          ? 'bg-card/90 text-foreground border border-primary/40 shadow-md backdrop-blur-md'
                          : 'bg-card/85 text-foreground border border-border/80 backdrop-blur-md',
                isHighlighted && 'ring-2 ring-primary ring-offset-2 ring-offset-background',
              )}
            >
              {message.isPinned ? (
                <div
                  className={cn(
                    'mb-1 flex items-center gap-1 text-[10px] font-semibold',
                    isMe ? 'text-white/80' : 'text-primary',
                  )}
                >
                  <Pin className="h-3 w-3" />
                  Đã ghim
                </div>
              ) : null}

              {forwardedFrom && !message.isRecalled ? (
                <div
                  className={cn(
                    'mb-1 flex items-center gap-1 text-[10px] italic opacity-80',
                  )}
                >
                  <Forward className="h-3 w-3" />
                  Chuyển tiếp từ {forwardedFrom}
                </div>
              ) : null}

              {effect !== 'none' && !message.isRecalled ? (
                <div className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-semibold opacity-85 mr-1">
                  <Sparkles className="h-2.5 w-2.5" />
                </div>
              ) : null}

              {message.isRecalled ? (
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <RotateCcw className="h-3 w-3" />
                  Tin nhắn đã được thu hồi
                </span>
              ) : editing ? (
                <form onSubmit={submitEdit} className="flex items-center gap-1.5 min-w-[210px]">
                  <Input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
                    className="h-8 bg-black/25 text-white border-white/30 text-xs"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="rounded-lg bg-white/20 p-1.5 hover:bg-white/30 cursor-pointer"
                    aria-label="Lưu chỉnh sửa"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 cursor-pointer"
                    aria-label="Hủy"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  {/* Trich dan Reply */}
                  {message.replyTo ? (
                    <button
                      type="button"
                      onClick={() => onJumpToMessage(message.replyTo!.id)}
                      className={cn(
                        'mb-2 flex w-full items-center gap-2 rounded-xl border-l-2 px-2.5 py-1.5 text-left text-xs transition-opacity hover:opacity-90 cursor-pointer',
                        isMe
                          ? 'border-white/70 bg-black/20 text-white/90'
                          : 'border-primary bg-background/55 text-foreground',
                      )}
                    >
                      {message.replyTo.thumbnailUrl ? (
                        <img
                          src={resolveAssetUrl(message.replyTo.thumbnailUrl)}
                          alt=""
                          className="h-8 w-8 rounded object-cover shrink-0"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-[11px]">
                          {message.replyTo.senderName}
                        </div>
                        <div className="truncate opacity-85">
                          {message.replyTo.isRecalled
                            ? 'Tin nhắn đã được thu hồi'
                            : message.replyTo.content || '[Đính kèm]'}
                        </div>
                      </div>
                    </button>
                  ) : null}

                  {/* Binh chon nhom */}
                  {message.type === 'POLL' && message.poll ? (
                    <PollCard
                      conversationId={message.conversationId}
                      messageId={message.id}
                      poll={message.poll}
                      isMe={isMe}
                    />
                  ) : null}

                  {/* Mini-Game */}
                  {message.type === 'GAME' ? (
                    <GameCard message={message} isMe={isMe} />
                  ) : null}

                  {/* Tin nhan thoai Audio */}
                  {audioAttachments.length > 0 ? (
                    <div className="space-y-1.5">
                      {audioAttachments.map((att) => (
                        <VoiceMessagePlayer key={att.id} attachment={att} isMe={isMe} />
                      ))}
                    </div>
                  ) : null}

                  {/* Luoi Anh Thumbnail */}
                  {imageAttachments.length > 0 ? (
                    <div
                      className={cn(
                        'grid gap-1.5',
                        imageAttachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1',
                        message.content ? 'mb-2' : '',
                      )}
                    >
                      {imageAttachments.map((att) => {
                        const thumb = resolveAssetUrl(att.thumbnailUrl || att.url);
                        const aspect =
                          att.width && att.height ? att.width / att.height : 4 / 3;
                        return (
                          <button
                            key={att.id}
                            type="button"
                            onClick={() => onOpenLightbox(att)}
                            className="group/img relative overflow-hidden rounded-xl bg-black/20 cursor-pointer"
                            style={{
                              width: imageAttachments.length > 1 ? 132 : 240,
                              maxWidth: '100%',
                              aspectRatio: String(Math.min(Math.max(aspect, 0.65), 1.8)),
                            }}
                          >
                            <img
                              src={thumb}
                              alt={att.fileName}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-200 group-hover/img:scale-[1.03]"
                            />
                            {att.isHd ? (
                              <span className="absolute right-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white backdrop-blur-sm">
                                HD
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Tep dinh kem */}
                  {fileAttachments.length > 0 ? (
                    <div className={cn('space-y-1.5', message.content ? 'mb-2' : '')}>
                      {fileAttachments.map((att) => (
                        <a
                          key={att.id}
                          href={resolveAssetUrl(att.url)}
                          download={att.fileName}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(
                            'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition-colors',
                            isMe
                              ? 'bg-black/20 hover:bg-black/30 text-white'
                              : 'bg-background/60 hover:bg-background/80 text-foreground border border-border/60',
                          )}
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{att.fileName}</div>
                            <div className="text-[10px] opacity-75">
                              {formatBytes(att.sizeBytes)}
                            </div>
                          </div>
                          <Download className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        </a>
                      ))}
                    </div>
                  ) : null}

                  {/* Noi dung Text + Markdown + Code Block */}
                  {message.content &&
                  message.type !== 'POLL' &&
                  message.type !== 'GAME' &&
                  message.type !== 'AUDIO' ? (
                    <MessageMarkdown content={message.content} isMe={isMe} />
                  ) : null}

                  {/* The ket qua AI phan tich / dich inline */}
                  {analyzingAi ? (
                    <div
                      className={cn(
                        'mt-2 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px]',
                        isMe
                          ? 'bg-black/25 text-white/90'
                          : 'bg-primary/10 text-primary border border-primary/25',
                      )}
                    >
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Peek AI đang phân tích tin nhắn...
                    </div>
                  ) : aiInsight ? (
                    <div
                      className={cn(
                        'mt-2 rounded-xl p-2.5 text-xs space-y-1.5',
                        isMe
                          ? 'bg-black/25 text-white/95 border border-white/20'
                          : 'bg-background/70 text-foreground border border-primary/35',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-bold text-primary">
                          <Sparkles className="h-2.5 w-2.5" />
                          Peek AI · {aiInsight.engine.model}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              const fullText = [
                                aiInsight.result,
                                ...(aiInsight.bullets || []).map((b) => `- ${b}`),
                              ].join('\n');
                              void navigator.clipboard?.writeText(fullText);
                              toast.success('Đã sao chép kết quả AI');
                            }}
                            aria-label="Sao chép kết quả AI"
                            className="rounded p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setAiInsight(null)}
                            aria-label="Đóng thẻ AI"
                            className="rounded p-0.5 opacity-75 hover:opacity-100 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {aiInsight.result}
                      </p>
                      {aiInsight.bullets && aiInsight.bullets.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-0.5 opacity-95">
                          {aiInsight.bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
            </motion.div>

            {/* Floating Action Pill khi hover */}
            {!message.isRecalled && message.status !== 'SENDING' && !editing ? (
              <div className="flex items-center gap-0.5 rounded-full glass-panel-strong px-1.5 py-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Thả cảm xúc"
                      className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                    >
                      <SmilePlus className="h-3.5 w-3.5" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-1.5" side="top">
                    <div className="flex items-center gap-1">
                      {REACTION_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => onReact(message.id, emoji)}
                          className="rounded-lg p-1.5 text-base hover:scale-125 hover:bg-accent/70 transition-transform cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>

                <button
                  type="button"
                  onClick={() => onReply(message)}
                  aria-label="Trả lời"
                  className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <Reply className="h-3.5 w-3.5" />
                </button>

                {canAnalyzeAi ? (
                  <Popover open={aiPopoverOpen} onOpenChange={setAiPopoverOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        aria-label="Phân tích tin nhắn với Peek AI"
                        title="AI: Dịch, giải thích, trích việc cần làm"
                        className="rounded-full p-1 text-muted-foreground hover:bg-primary/20 hover:text-primary cursor-pointer"
                      >
                        <Languages className="h-3.5 w-3.5" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-48 p-1.5 space-y-1" side="top">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Peek AI Tin nhắn
                      </div>
                      {MESSAGE_AI_ACTIONS.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => void handleAnalyzeMessage(act.id)}
                          className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-primary/15 hover:text-primary transition-colors cursor-pointer"
                        >
                          {act.label}
                        </button>
                      ))}
                    </PopoverContent>
                  </Popover>
                ) : null}

                {canForward ? (
                  <button
                    type="button"
                    onClick={() => onForward(message)}
                    aria-label="Chuyển tiếp"
                    className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    <Forward className="h-3.5 w-3.5" />
                  </button>
                ) : null}

                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditText(message.content);
                      setEditing(true);
                    }}
                    aria-label="Chỉnh sửa tin nhắn"
                    className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => onTogglePin(message.id, message.isPinned)}
                  aria-label={message.isPinned ? 'Bỏ ghim' : 'Ghim tin nhắn'}
                  className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  {message.isPinned ? (
                    <PinOff className="h-3.5 w-3.5" />
                  ) : (
                    <Pin className="h-3.5 w-3.5" />
                  )}
                </button>

                {canRecall ? (
                  <button
                    type="button"
                    onClick={() => onRecall(message.id)}
                    aria-label="Thu hồi hai chiều"
                    className="rounded-full p-1 text-muted-foreground hover:bg-amber-500/20 hover:text-amber-400 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => onDeleteForMe(message.id)}
                  aria-label="Xóa phía tôi"
                  className="rounded-full p-1 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>

          {/* Reaction Pills */}
          {message.reactions.length > 0 ? (
            <div className="mt-1 flex flex-wrap gap-1 px-1">
              {message.reactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => onReact(message.id, r.emoji)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                    r.reactedByMe
                      ? 'border-primary/60 bg-primary/20 text-foreground font-semibold'
                      : 'border-border/70 bg-secondary/70 text-muted-foreground hover:bg-accent',
                  )}
                >
                  <span>{r.emoji}</span>
                  <span>{r.count}</span>
                </button>
              ))}
            </div>
          ) : null}

          {/* Thoi gian, Trang thai chinh sua & ACK */}
          {isLastInGroup ||
          message.isEdited ||
          message.status === 'SENDING' ||
          message.status === 'FAILED' ? (
            <div className="mt-1 flex items-center gap-2 px-1">
              <span className="text-[10px] text-muted-foreground">
                {formatShortTime(message.createdAt)}
              </span>
              {message.isEdited && !message.isRecalled ? (
                <span className="text-[10px] italic text-muted-foreground">
                  (đã sửa)
                </span>
              ) : null}
              {isMe ? renderStatusBadge(message.status, () => onRetry(message)) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  },
);

MessageBubble.displayName = 'MessageBubble';
