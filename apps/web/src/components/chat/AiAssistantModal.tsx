import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckSquare,
  CornerDownRight,
  Hash,
  KeyRound,
  Loader2,
  MessageSquareText,
  RefreshCw,
  SendHorizontal,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AiAskResultDTO, AiSummaryDTO } from '@pulsechat/shared';
import { ApiRequestError, messageApi } from '@/lib/api';
import { useUiStore } from '@/stores/useUiStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface AiAssistantModalProps {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJumpToMessage?: (messageId: string) => void;
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  conversationId,
  open,
  onOpenChange,
  onJumpToMessage,
}) => {
  const openSettings = useUiStore((s) => s.openSettings);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<AiSummaryDTO | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaResult, setQaResult] = useState<AiAskResultDTO | null>(null);

  const loadSummary = () => {
    setLoading(true);
    setErrorText(null);
    messageApi
      .aiSummary(conversationId)
      .then((res) => setSummary(res.summary))
      .catch((err) => {
        setSummary(null);
        setErrorText(
          err instanceof ApiRequestError
            ? err.message
            : 'Không thể tổng hợp dữ liệu ngay lúc này.',
        );
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!open) return;
    setQaResult(null);
    setQuestion('');
    loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, conversationId]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 2) return;
    setAsking(true);
    try {
      const { result } = await messageApi.aiAsk(conversationId, q);
      setQaResult(result);
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể tra cứu câu hỏi',
      );
    } finally {
      setAsking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[86vh] overflow-y-auto custom-scrollbar">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 pr-6">
            <span className="flex items-center gap-2">
              <span className="accent-gradient flex h-7 w-7 items-center justify-center rounded-lg text-white">
                <Bot className="h-4 w-4" />
              </span>
              Peek AI — Phân tích & Hỏi đáp
            </span>
            {summary?.engine ? (
              <span className="rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-primary">
                {summary.engine.isLiveLlm
                  ? `${summary.engine.provider.toUpperCase()} · ${summary.engine.model}`
                  : 'Local Fallback'}
              </span>
            ) : null}
          </DialogTitle>
          <DialogDescription>
            Tóm tắt 60 tin gần nhất, đo sắc thái cuộc trò chuyện và hỏi đáp trực tiếp trên lịch sử chat.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            Peek AI đang tổng hợp ngữ cảnh cuộc trò chuyện...
          </div>
        ) : summary ? (
          <div className="space-y-4">
            {/* Tom tat diem chinh */}
            <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-primary">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Điểm chính ({summary.messageCountAnalyzed} tin nhắn)
                </span>
                <button
                  type="button"
                  onClick={loadSummary}
                  title="Phân tích lại"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium hover:bg-primary/15 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Làm mới
                </button>
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed list-disc pl-4">
                {summary.summaryBullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>

            {/* Mood / Sentiment */}
            {summary.sentiment ? (
              <div className="rounded-2xl border border-border/60 bg-background/45 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
                    <Activity className="h-3.5 w-3.5 text-emerald-400" />
                    Sắc thái hội thoại: <strong className="text-foreground">{summary.sentiment.label}</strong>
                  </span>
                  <span className="font-mono text-xs font-bold text-primary">
                    {summary.sentiment.score}/100
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="accent-gradient h-full rounded-full transition-all duration-500"
                    style={{ width: `${summary.sentiment.score}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">{summary.sentiment.note}</p>
              </div>
            ) : null}

            {summary.actionItems.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
                  Đầu việc / Ghi chú đáng chú ý
                </div>
                <div className="space-y-1.5">
                  {summary.actionItems.map((act, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-border/60 bg-background/40 px-3 py-2 text-xs"
                    >
                      {act}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {summary.topKeywords.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Hash className="h-3.5 w-3.5 text-primary" />
                  Từ khóa nổi bật
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {summary.topKeywords.map((kw) => (
                    <Badge key={kw} variant="secondary">
                      #{kw}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Hoi dap lich su chat (AI Q&A) */}
            <div className="space-y-2.5 rounded-2xl border border-border/70 bg-background/50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <MessageSquareText className="h-3.5 w-3.5 text-primary" />
                Hỏi đáp trên lịch sử đoạn chat
              </div>
              <form onSubmit={handleAsk} className="flex items-center gap-2">
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="VD: Nhóm hẹn mấy giờ họp? Ai xử lý Backend?"
                  className="text-xs h-9"
                />
                <Button type="submit" size="sm" disabled={asking || question.trim().length < 2}>
                  {asking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <SendHorizontal className="h-3.5 w-3.5" />
                  )}
                </Button>
              </form>

              {qaResult ? (
                <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs">
                  <p className="whitespace-pre-wrap leading-relaxed">{qaResult.answer}</p>
                  {qaResult.referencedMessageIds.length > 0 && onJumpToMessage ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {qaResult.referencedMessageIds.map((msgId, idx) => (
                        <button
                          key={msgId}
                          type="button"
                          onClick={() => {
                            onOpenChange(false);
                            onJumpToMessage(msgId);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-background/70 px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/20 cursor-pointer"
                        >
                          <CornerDownRight className="h-3 w-3" />
                          Xem tin liên quan #{idx + 1}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="py-6 text-center space-y-2">
            <p className="text-sm text-rose-400">
              {errorText || 'Không thể tổng hợp dữ liệu ngay lúc này.'}
            </p>
            <Button variant="outline" size="sm" onClick={loadSummary}>
              Thử lại
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onOpenChange(false);
              openSettings('ai');
            }}
            className="gap-1.5 text-xs text-muted-foreground"
          >
            <KeyRound className="h-3.5 w-3.5 text-primary" />
            Cấu hình Gemini / OpenAI Key
          </Button>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
