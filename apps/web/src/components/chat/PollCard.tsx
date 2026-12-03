import React, { useState } from 'react';
import { BarChart3, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import type { PollDTO } from '@pulsechat/shared';
import { ApiRequestError, messageApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useChatStore } from '@/stores/useChatStore';

interface PollCardProps {
  conversationId: string;
  messageId: string;
  poll: PollDTO;
  isMe: boolean;
}

export const PollCard: React.FC<PollCardProps> = ({
  conversationId,
  messageId,
  poll,
  isMe,
}) => {
  const myUserId = useAuthStore((s) => s.user?.id || '');
  const [votingOptionId, setVotingOptionId] = useState<string | null>(null);

  const handleVote = async (optionId: string) => {
    setVotingOptionId(optionId);
    try {
      const res = await messageApi.votePoll(poll.id, optionId);
      useChatStore
        .getState()
        .applyPollUpdate(conversationId, messageId, res.poll, myUserId);
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể bình chọn',
      );
    } finally {
      setVotingOptionId(null);
    }
  };

  const totalOptionVotes = poll.options.reduce((acc, o) => acc + o.voteCount, 0);

  return (
    <div className="min-w-[250px] sm:min-w-[290px] space-y-2.5">
      <div className="flex items-start gap-2">
        <BarChart3
          className={cn(
            'h-4 w-4 shrink-0 mt-0.5',
            isMe ? 'text-white' : 'text-primary',
          )}
        />
        <div>
          <div className="font-display text-sm font-bold leading-snug">
            {poll.question}
          </div>
          <div className="text-[10px] opacity-80">
            {poll.allowMultiple ? 'Chọn nhiều đáp án' : 'Chọn 1 đáp án'} ·{' '}
            {poll.totalVotes} người tham gia
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const pct =
            totalOptionVotes > 0
              ? Math.round((opt.voteCount / totalOptionVotes) * 100)
              : 0;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={votingOptionId !== null || poll.isClosed}
              onClick={() => handleVote(opt.id)}
              className={cn(
                'relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition-all cursor-pointer',
                isMe
                  ? opt.votedByMe
                    ? 'border-white/70 bg-black/25'
                    : 'border-white/25 bg-black/15 hover:bg-black/25'
                  : opt.votedByMe
                    ? 'border-primary bg-primary/15'
                    : 'border-border/70 bg-background/50 hover:bg-background/80',
              )}
            >
              <div
                className={cn(
                  'absolute inset-y-0 left-0 transition-all duration-300',
                  isMe ? 'bg-white/20' : 'bg-primary/20',
                )}
                style={{ width: `${pct}%` }}
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium">
                  {opt.votedByMe ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : null}
                  {opt.text}
                </span>
                <span className="shrink-0 font-mono text-[11px] font-bold">
                  {opt.voteCount} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
