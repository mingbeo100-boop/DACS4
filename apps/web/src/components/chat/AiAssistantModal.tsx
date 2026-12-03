import React, { useEffect, useState } from 'react';
import { Bot, CheckSquare, Hash, Loader2, Sparkles } from 'lucide-react';
import type { AiSummaryDTO } from '@pulsechat/shared';
import { messageApi } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface AiAssistantModalProps {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const AiAssistantModal: React.FC<AiAssistantModalProps> = ({
  conversationId,
  open,
  onOpenChange,
}) => {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<AiSummaryDTO | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    messageApi
      .aiSummary(conversationId)
      .then((res) => setSummary(res.summary))
      .catch(() => setSummary(null))
      .finally(() => setLoading(false));
  }, [open, conversationId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="accent-gradient flex h-7 w-7 items-center justify-center rounded-lg text-white">
              <Bot className="h-4 w-4" />
            </span>
            PulseAI — Tóm tắt hội thoại
          </DialogTitle>
          <DialogDescription>
            Phân tích thông minh nội dung 60 tin nhắn gần nhất, đầu việc cần làm và chủ đề nổi bật.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            PulseAI đang tổng hợp ngữ cảnh cuộc trò chuyện...
          </div>
        ) : summary ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                <Sparkles className="h-3.5 w-3.5" />
                Điểm chính ({summary.messageCountAnalyzed} tin nhắn)
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed list-disc pl-4">
                {summary.summaryBullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </div>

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
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Không thể tổng hợp dữ liệu ngay lúc này.
          </p>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
