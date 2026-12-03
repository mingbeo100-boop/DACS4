import React, { useState } from 'react';
import { BarChart3, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiRequestError, messageApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

interface CreatePollModalProps {
  conversationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const CreatePollModal: React.FC<CreatePollModalProps> = ({
  conversationId,
  open,
  onOpenChange,
}) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleOptionChange = (idx: number, val: string) => {
    setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (question.trim().length < 3) {
      toast.error('Câu hỏi bình chọn tối thiểu 3 ký tự');
      return;
    }
    if (cleanOptions.length < 2) {
      toast.error('Vui lòng nhập ít nhất 2 lựa chọn');
      return;
    }

    setSubmitting(true);
    try {
      await messageApi.createPoll(conversationId, {
        question: question.trim(),
        options: cleanOptions,
        allowMultiple,
      });
      setQuestion('');
      setOptions(['', '']);
      setAllowMultiple(false);
      onOpenChange(false);
      toast.success('Đã tạo cuộc bình chọn mới!');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể tạo bình chọn',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            Tạo bình chọn nhóm
          </DialogTitle>
          <DialogDescription>
            Khảo sát ý kiến thành viên ngay trong luồng tin nhắn thời gian thực.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Câu hỏi bình chọn
            </label>
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ví dụ: Tối nay họp đồ án lúc mấy giờ?"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">
              Các phương án ({options.length}/8)
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input
                  value={opt}
                  onChange={(e) => handleOptionChange(idx, e.target.value)}
                  placeholder={`Phương án ${idx + 1}`}
                  required={idx < 2}
                />
                {options.length > 2 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-lg p-2 text-muted-foreground hover:bg-destructive/15 hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            ))}

            {options.length < 8 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setOptions((prev) => [...prev, ''])}
                className="w-full"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm phương án
              </Button>
            ) : null}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/60 bg-background/40 px-3 py-2.5">
            <span className="text-xs font-medium">Cho phép chọn nhiều đáp án</span>
            <Switch checked={allowMultiple} onCheckedChange={setAllowMultiple} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Gửi bình chọn'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
