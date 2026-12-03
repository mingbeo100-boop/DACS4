import crypto from 'node:crypto';
import {
  CONVERSATION_TYPES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  RPS_MOVES,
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
import { presenceService } from './presence.service';

const STOP_WORDS = new Set([
  'của', 'và', 'là', 'có', 'không', 'được', 'cho', 'với', 'này', 'đó', 'một',
  'những', 'các', 'để', 'trong', 'từ', 'khi', 'như', 'về', 'thì', 'mà', 'cũng',
  'rồi', 'đã', 'đang', 'sẽ', 'nhé', 'nha', 'ơi', 'ạ', 'mình', 'tớ', 'cậu', 'bạn',
  'em', 'anh', 'chị', 'vậy', 'nên', 'vì', 'nếu', 'hay', 'hoặc', 'gì', 'sao', 'đâu',
]);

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
): Promise<AiSummaryDTO> {
  await requireParticipant(conversationId, userId);

  const recent = await prisma.message.findMany({
    where: {
      conversationId,
      isRecalled: false,
      deletions: { none: { userId } },
    },
    include: {
      sender: { select: { displayName: true } },
      attachments: { select: { kind: true, fileName: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 60,
  });

  const chronological = [...recent].reverse();
  const speakerCounts = new Map<string, number>();
  const wordFreq = new Map<string, number>();
  const questions: string[] = [];
  const actions: string[] = [];
  let imageCount = 0;
  let fileCount = 0;
  let audioCount = 0;

  for (const m of chronological) {
    speakerCounts.set(m.sender.displayName, (speakerCounts.get(m.sender.displayName) ?? 0) + 1);
    for (const att of m.attachments) {
      if (att.kind === 'IMAGE') imageCount += 1;
      else if (att.kind === 'AUDIO') audioCount += 1;
      else fileCount += 1;
    }
    if (m.type !== MESSAGE_TYPES.TEXT || !m.content.trim()) continue;
    const text = m.content.trim();

    if (text.includes('?') && questions.length < 3) {
      questions.push(`${m.sender.displayName}: "${text.slice(0, 95)}"`);
    }
    if (
      /\b(nhớ|cần|chốt|hẹn|nộp|kiểm tra|test|review|deadline|làm|fix)\b/i.test(text) &&
      actions.length < 4
    ) {
      actions.push(`${m.sender.displayName}: ${text.slice(0, 105)}`);
    }

    const tokens = text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

    for (const tk of tokens) {
      wordFreq.set(tk, (wordFreq.get(tk) ?? 0) + 1);
    }
  }

  const topSpeakers = Array.from(speakerCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, cnt]) => `${name} (${cnt} tin)`)
    .join(', ');

  const topKeywords = Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);

  const summaryBullets: string[] = [];
  if (chronological.length === 0) {
    summaryBullets.push('Cuộc trò chuyện chưa có đủ dữ liệu để tóm tắt.');
  } else {
    summaryBullets.push(
      `Đã phân tích ${chronological.length} tin nhắn gần nhất; thành viên tương tác nổi bật: ${topSpeakers || '—'}.`,
    );
    if (imageCount + fileCount + audioCount > 0) {
      summaryBullets.push(
        `Đã chia sẻ ${imageCount} hình ảnh, ${fileCount} tệp tài liệu và ${audioCount} tin nhắn thoại.`,
      );
    }
    if (questions.length > 0) {
      summaryBullets.push(`Câu hỏi nổi bật: ${questions[0]}`);
    }
    const latestMeaningful = [...chronological]
      .reverse()
      .find((m) => m.type === MESSAGE_TYPES.TEXT && m.content.trim().length > 8);
    if (latestMeaningful) {
      summaryBullets.push(
        `Diễn biến mới nhất (${latestMeaningful.sender.displayName}): "${latestMeaningful.content.slice(0, 100)}"`,
      );
    }
  }

  return {
    messageCountAnalyzed: chronological.length,
    summaryBullets,
    topKeywords,
    actionItems: actions,
    generatedAt: new Date().toISOString(),
  };
}

export async function suggestQuickReplies(
  conversationId: string,
  userId: string,
): Promise<string[]> {
  await requireParticipant(conversationId, userId);

  const recent = await prisma.message.findMany({
    where: {
      conversationId,
      isRecalled: false,
      deletions: { none: { userId } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 5,
    select: { senderId: true, type: true, content: true },
  });

  const lastIncoming = recent.find((m) => m.senderId !== userId) ?? recent[0];
  if (!lastIncoming) {
    return ['Chào bạn, hôm nay tiến độ thế nào rồi?', 'Rất vui được kết nối trên PulseChat! ✨', 'Khi nào rảnh trao đổi chút nhé 👍'];
  }

  const txt = lastIncoming.content.toLowerCase();

  if (lastIncoming.type === MESSAGE_TYPES.IMAGE) {
    return ['Ảnh nét quá, mình nhận được rồi nhé! 👌', 'Để mình xem chi tiết ảnh này ngay 🔍', 'Chuẩn bài luôn, cảm ơn bạn 🔥'];
  }
  if (lastIncoming.type === MESSAGE_TYPES.AUDIO) {
    return ['Mình vừa nghe tin nhắn thoại rồi nha 🎧', 'Okie bạn, nhất trí luôn! 👍', 'Chờ mình xíu mình ghi âm lại nhé 🎙️'];
  }
  if (lastIncoming.type === MESSAGE_TYPES.FILE) {
    return ['Mình đã tải tệp về để kiểm tra rồi 📄', 'Cảm ơn đã gửi tài liệu nhé! ✅', 'File chuẩn rồi đó bạn 👍'];
  }
  if (txt.includes('```') || txt.includes('code') || txt.includes('bug') || txt.includes('lỗi')) {
    return ['Để mình review đoạn code này xem sao 💻', 'Bạn thử kiểm tra lại log xem có báo dòng nào không?', 'Đoạn logic này hợp lý rồi đó! ✅'];
  }
  if (txt.includes('họp') || txt.includes('lịch') || txt.includes('mấy giờ') || txt.includes('khi nào')) {
    return ['Mình rảnh lúc 20h tối nay nhé! ⏰', 'Chốt giờ đó luôn cho gọn bạn ơi 👍', 'Tạo bình chọn nhóm để mọi người tick lịch nha 🗳️'];
  }
  if (txt.includes('cảm ơn') || txt.includes('thanks') || txt.includes('tuyệt')) {
    return ['Không có chi đâu nè! ✨', 'Cùng nhau hoàn thành xuất sắc nha 🚀', 'Chúc bạn một ngày năng suất 💯'];
  }
  if (txt.includes('?')) {
    return ['Đúng rồi bạn ơi! 👍', 'Chờ mình 2 phút kiểm tra lại rồi báo ngay nhé ⏳', 'Mình thấy phương án đó khả thi nhất đó 🔥'];
  }

  return ['Okie bạn nhé! 👍', 'Nhất trí luôn, triển khai ngay thôi 🚀', 'Chuẩn quá, thả tim cái nè ❤️'];
}
