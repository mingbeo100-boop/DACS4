import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Dices, Coins, Swords, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import type {
  MessageDTO,
  RollGameMetadata,
  RpsGameMetadata,
  RpsMove,
} from '@pulsechat/shared';
import { ApiRequestError, messageApi } from '@/lib/api';
import { soundFx } from '@/lib/soundFx';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useChatStore } from '@/stores/useChatStore';
import { useFunStore } from '@/stores/useFunStore';

const MOVE_DISPLAY: Record<RpsMove, { emoji: string; label: string }> = {
  ROCK: { emoji: '✊', label: 'Búa' },
  PAPER: { emoji: '✋', label: 'Bao' },
  SCISSORS: { emoji: '✌️', label: 'Kéo' },
};

interface GameCardProps {
  message: MessageDTO;
  isMe: boolean;
}

export const GameCard: React.FC<GameCardProps> = ({ message, isMe }) => {
  const myUserId = useAuthStore((s) => s.user?.id || '');
  const [playingMove, setPlayingMove] = useState(false);

  const meta = message.metadata as
    | (RollGameMetadata | RpsGameMetadata | null);

  if (!meta) return <span>{message.content}</span>;

  if (meta.game === 'DICE' || meta.game === 'COIN') {
    const isDice = meta.game === 'DICE';
    return (
      <motion.div
        initial={{ scale: 0.78, rotate: -8 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 16 }}
        className="flex items-center gap-3 min-w-[200px]"
      >
        <div
          className={cn(
            'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl font-display font-extrabold shadow-inner',
            isMe ? 'bg-white/20 text-white' : 'accent-gradient text-white',
          )}
        >
          {isDice ? (
            meta.result
          ) : meta.result === 'HEADS' ? (
            '👑'
          ) : (
            '⚡'
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider opacity-80">
            {isDice ? <Dices className="h-3.5 w-3.5" /> : <Coins className="h-3.5 w-3.5" />}
            {isDice ? 'Tung xúc xắc' : 'Tung đồng xu'}
          </div>
          <div className="text-xs font-medium mt-0.5">{meta.label}</div>
        </div>
      </motion.div>
    );
  }

  // Keo - Bua - Bao (RPS)
  if (meta.game !== 'RPS') return <span>{message.content}</span>;
  const rps = meta;
  const amIChallenger = rps.challengerId === myUserId;

  const handlePlayRps = async (move: RpsMove) => {
    setPlayingMove(true);
    try {
      const res = await messageApi.playRps(message.id, move);
      useChatStore.getState().applyGameUpdate(message.conversationId, res.message);
      soundFx.playConfetti();
      useFunStore.getState().triggerBurst('confetti');
    } catch (err) {
      toast.error(
        err instanceof ApiRequestError ? err.message : 'Không thể ra chiêu',
      );
    } finally {
      setPlayingMove(false);
    }
  };

  return (
    <div className="min-w-[240px] space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold">
        <Swords className="h-4 w-4 shrink-0" />
        <span>Thách đấu Kéo - Búa - Bao</span>
      </div>

      {!rps.isFinished ? (
        amIChallenger ? (
          <div className="rounded-xl bg-black/20 px-3 py-2 text-xs">
            <p>
              Bạn đã ra chiêu bí mật:{' '}
              {rps.challengerMove ? (
                <strong>
                  {MOVE_DISPLAY[rps.challengerMove].emoji}{' '}
                  {MOVE_DISPLAY[rps.challengerMove].label}
                </strong>
              ) : (
                '🔒 Đã khóa'
              )}
            </p>
            <p className="text-[11px] opacity-80 mt-0.5">
              Đang chờ đối phương chọn chiêu để lật bài...
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs opacity-90">
              {rps.challengerName} đã khóa nước đi bí mật 🔒. Chọn chiêu của bạn:
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['ROCK', 'PAPER', 'SCISSORS'] as RpsMove[]).map((mv) => (
                <button
                  key={mv}
                  type="button"
                  disabled={playingMove}
                  onClick={() => handlePlayRps(mv)}
                  className="flex flex-col items-center justify-center rounded-xl border border-border/60 bg-background/60 py-2 hover:border-primary hover:bg-primary/20 transition-all cursor-pointer"
                >
                  <span className="text-lg">{MOVE_DISPLAY[mv].emoji}</span>
                  <span className="text-[10px] font-semibold">
                    {MOVE_DISPLAY[mv].label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="rounded-xl bg-black/20 p-2.5 space-y-2">
          <div className="grid grid-cols-3 items-center text-center text-xs">
            <div>
              <div className="text-xl">
                {rps.challengerMove ? MOVE_DISPLAY[rps.challengerMove].emoji : '?'}
              </div>
              <div className="truncate font-semibold text-[11px]">
                {rps.challengerName}
              </div>
            </div>
            <div className="font-display font-black text-[11px] opacity-75">
              VS
            </div>
            <div>
              <div className="text-xl">
                {rps.opponentMove ? MOVE_DISPLAY[rps.opponentMove].emoji : '?'}
              </div>
              <div className="truncate font-semibold text-[11px]">
                {rps.opponentName}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            {rps.winnerId === 'DRAW'
              ? 'Hòa nhau bất phân thắng bại!'
              : rps.winnerId === rps.challengerId
                ? `${rps.challengerName} giành chiến thắng!`
                : `${rps.opponentName} giành chiến thắng!`}
          </div>
        </div>
      )}
    </div>
  );
};
