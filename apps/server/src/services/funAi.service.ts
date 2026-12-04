import crypto from 'node:crypto';
import {
  CONVERSATION_TYPES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  RPS_MOVES,
  type AiEngineInfo,
  type AiSummaryDTO,
  type MessageDTO,
  type RpsGameMetadata,
  type RpsMove,
} from '@pulsechat/shared';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { messageInclude, serializeMessage } from '../lib/serializers';
import {
  emitConversationSummaries,
  requireParticipant,
} from './conversation.service';
import type { RuntimeAiConfig } from './llm.service';
import { presenceService } from './presence.service';
import {
  suggestQuickRepliesWithAi,
  summarizeConversationWithAi,
} from './pulseAi.service';

function resolveRpsWinner(
  challengerId: string,
  challengerMove: RpsMove,
  opponentId: string,
  opponentMove: RpsMove,
): string | 'DRAW' {
  if (challengerMove === opponentMove) return 'DRAW';
  if (
    (challengerMove === 'ROCK' && opponentMove === 'SCISSORS') ||
    (challengerMove === 'PAPER' && opponentMove === 'ROCK') ||
    (challengerMove === 'SCISSORS' && opponentMove === 'PAPER')
  ) {
    return challengerId;
  }
  return opponentId;
}

export async function rollDiceOrCoin(params: {
  conversationId: string;
  userId: string;
  kind: 'DICE' | 'COIN';
}): Promise<MessageDTO> {
  const { conversationId, userId, kind } = params;
  await requireParticipant(conversationId, userId);

  const actor = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { displayName: true },
  });

  let result: number | 'HEADS' | 'TAILS';
  let label: string;
  if (kind === 'DICE') {
    result = crypto.randomInt(1, 7);
    label = `${actor.displayName} vừa tung xúc xắc ra ${result} điểm 🎲`;
  } else {
    const flip = crypto.randomInt(0, 2) === 0 ? 'HEADS' : 'TAILS';
    result = flip;
    label = `${actor.displayName} tung đồng xu: ${flip === 'HEADS' ? 'Mặt Ngửa 🪙' : 'Mặt Sấp 🪙'}`;
  }

  const now = new Date();
  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        type: MESSAGE_TYPES.GAME,
        content: label,
        metadataJson: JSON.stringify({
          game: kind,
          result,
          label,
        }),
        status: MESSAGE_STATUSES.DELIVERED,
        deliveredAt: now,
      },
      include: messageInclude,
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageId: msg.id,
        lastMessagePreview: label.slice(0, 120),
        lastMessageType: MESSAGE_TYPES.GAME,
        lastSenderId: userId,
        lastSenderName: actor.displayName,
        lastMessageAt: msg.createdAt,
      },
    });

    await tx.conversationParticipant.updateMany({
      where: { conversationId, userId: { not: userId } },
      data: { unreadCount: { increment: 1 } },
    });

    return msg;
  });

  const dto = serializeMessage(created, userId);
  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${conversationId}`).emit('message:new', {
      conversationId,
      message: dto,
    });
  }
  await emitConversationSummaries(conversationId);
  return dto;
}

export async function startRpsChallenge(params: {
  conversationId: string;
  userId: string;
  move: RpsMove;
}): Promise<MessageDTO> {
  const { conversationId, userId, move } = params;
  const part = await requireParticipant(conversationId, userId);

  const actor = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { displayName: true },
  });

  const isVault = part.conversation.type === CONVERSATION_TYPES.VAULT;
  let meta: RpsGameMetadata;

  if (isVault) {
    const botMove = RPS_MOVES[crypto.randomInt(0, 3)];
    const winnerId = resolveRpsWinner(userId, move, 'PULSE_BOT', botMove);
    meta = {
      game: 'RPS',
      challengerId: userId,
      challengerName: actor.displayName,
      opponentId: 'PULSE_BOT',
      opponentName: 'PulseBot AI',
      challengerMoved: true,
      opponentMoved: true,
      challengerMove: move,
      opponentMove: botMove,
      winnerId,
      isFinished: true,
    };
  } else {
    meta = {
      game: 'RPS',
      challengerId: userId,
      challengerName: actor.displayName,
      opponentId: null,
      opponentName: null,
      challengerMoved: true,
      opponentMoved: false,
      challengerMove: move,
      opponentMove: null,
      winnerId: null,
      isFinished: false,
    };
  }

  const label = isVault
    ? `${actor.displayName} đấu Kéo-Búa-Bao với PulseBot AI`
    : `${actor.displayName} gửi lời thách đấu Kéo - Búa - Bao!`;

  const now = new Date();
  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        type: MESSAGE_TYPES.GAME,
        content: label,
        metadataJson: JSON.stringify(meta),
        status: MESSAGE_STATUSES.DELIVERED,
        deliveredAt: now,
      },
      include: messageInclude,
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageId: msg.id,
        lastMessagePreview: label.slice(0, 120),
        lastMessageType: MESSAGE_TYPES.GAME,
        lastSenderId: userId,
        lastSenderName: actor.displayName,
        lastMessageAt: msg.createdAt,
      },
    });

    if (!isVault) {
      await tx.conversationParticipant.updateMany({
        where: { conversationId, userId: { not: userId } },
        data: { unreadCount: { increment: 1 } },
      });
    }

    return msg;
  });

  // Phat ban da che nuoc di cua challenger cho ca phong (challenger giu ban day du tu API tra ve)
  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${conversationId}`).emit('message:new', {
      conversationId,
      message: serializeMessage(created, ''),
    });
  }
  await emitConversationSummaries(conversationId);

  return serializeMessage(created, userId);
}

export async function playRpsChallenge(params: {
  messageId: string;
  userId: string;
  move: RpsMove;
}): Promise<MessageDTO> {
  const { messageId, userId, move } = params;
  const msg = await prisma.message.findUnique({
    where: { id: messageId },
    include: messageInclude,
  });
  if (!msg || msg.type !== MESSAGE_TYPES.GAME || !msg.metadataJson) {
    throw new AppError(404, 'GAME_NOT_FOUND', 'Không tìm thấy ván Kéo-Búa-Bao');
  }

  await requireParticipant(msg.conversationId, userId);

  const meta = JSON.parse(msg.metadataJson) as RpsGameMetadata;
  if (meta.game !== 'RPS') {
    throw new AppError(400, 'INVALID_GAME', 'Tin nhắn này không phải ván Kéo-Búa-Bao');
  }
  if (meta.isFinished) {
    throw new AppError(400, 'GAME_FINISHED', 'Ván đấu này đã kết thúc rồi');
  }
  if (meta.challengerId === userId) {
    throw new AppError(400, 'CANNOT_PLAY_SELF', 'Đang chờ người khác nhận lời thách đấu');
  }

  const opponent = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { displayName: true },
  });

  const challengerMove = meta.challengerMove!;
  const winnerId = resolveRpsWinner(meta.challengerId, challengerMove, userId, move);

  const finishedMeta: RpsGameMetadata = {
    ...meta,
    opponentId: userId,
    opponentName: opponent.displayName,
    opponentMoved: true,
    opponentMove: move,
    winnerId,
    isFinished: true,
  };

  const resultLabel =
    winnerId === 'DRAW'
      ? `Kéo-Búa-Bao: ${meta.challengerName} hòa ${opponent.displayName}!`
      : winnerId === meta.challengerId
        ? `Kéo-Búa-Bao: ${meta.challengerName} thắng ${opponent.displayName}!`
        : `Kéo-Búa-Bao: ${opponent.displayName} thắng ${meta.challengerName}!`;

  const updated = await prisma.message.update({
    where: { id: messageId },
    data: {
      content: resultLabel,
      metadataJson: JSON.stringify(finishedMeta),
    },
    include: messageInclude,
  });

  const dto = serializeMessage(updated, userId);
  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${msg.conversationId}`).emit('game:updated', {
      conversationId: msg.conversationId,
      message: dto,
    });
  }

  return dto;
}

export async function summarizeConversation(
  conversationId: string,
  userId: string,
  runtime?: RuntimeAiConfig,
): Promise<AiSummaryDTO> {
  return summarizeConversationWithAi(conversationId, userId, runtime);
}

export async function suggestQuickReplies(
  conversationId: string,
  userId: string,
  runtime?: RuntimeAiConfig,
): Promise<string[]> {
  const { suggestions } = await suggestQuickRepliesWithAi(conversationId, userId, runtime);
  return suggestions;
}

export async function suggestQuickRepliesWithEngine(
  conversationId: string,
  userId: string,
  runtime?: RuntimeAiConfig,
): Promise<{ suggestions: string[]; engine: AiEngineInfo }> {
  return suggestQuickRepliesWithAi(conversationId, userId, runtime);
}
