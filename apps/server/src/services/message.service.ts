import {
  CONVERSATION_TYPES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  PAGINATION_DEFAULT_LIMIT,
  PAGINATION_MAX_LIMIT,
  RECALL_WINDOW_MS,
  type AttachmentDTO,
  type MessageDTO,
  type PinnedMessageDTO,
  type PollDTO,
  type ReactionEmoji,
  type ReactionSummaryDTO,
  type SendMessagePayload,
  type UploadedAttachmentInput,
} from '@pulsechat/shared';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  aggregateReactions,
  messageInclude,
  pollInclude,
  serializeMessage,
  serializePinnedMessage,
  serializePoll,
} from '../lib/serializers';
import {
  createSystemMessage,
  emitConversationSummaries,
  requireParticipant,
} from './conversation.service';
import { presenceService } from './presence.service';

export function formatMessagePreview(
  type: string,
  content: string,
  attachmentsCount: number,
  firstAttachmentName?: string,
): string {
  const trimmed = content.trim();
  if (type === MESSAGE_TYPES.IMAGE) {
    return trimmed
      ? `[Hình ảnh] ${trimmed.slice(0, 80)}`
      : attachmentsCount > 1
        ? `[${attachmentsCount} hình ảnh]`
        : '[Hình ảnh]';
  }
  if (type === MESSAGE_TYPES.AUDIO) {
    return '[Tin nhắn thoại]';
  }
  if (type === MESSAGE_TYPES.POLL) {
    return `[Bình chọn] ${trimmed.slice(0, 85)}`;
  }
  if (type === MESSAGE_TYPES.GAME) {
    return `[Mini-Game] ${trimmed.slice(0, 85)}`;
  }
  if (type === MESSAGE_TYPES.FILE) {
    return trimmed
      ? `[Tệp] ${trimmed.slice(0, 80)}`
      : `[Tệp] ${firstAttachmentName || 'Đính kèm'}`.slice(0, 100);
  }
  return trimmed.slice(0, 120);
}

async function getPinnedMessageIdSet(conversationId: string): Promise<Set<string>> {
  const pins = await prisma.pinnedMessage.findMany({
    where: { conversationId },
    select: { messageId: true },
  });
  return new Set(pins.map((p) => p.messageId));
}

export async function sendMessageAndBroadcast(
  senderId: string,
  payload: SendMessagePayload & { extraMetadata?: Record<string, unknown> },
): Promise<MessageDTO> {
  const {
    conversationId,
    tempId,
    type,
    content,
    replyToId,
    attachments = [],
    effect,
    extraMetadata,
  } = payload;

  const participant = await requireParticipant(conversationId, senderId);

  const duplicate = await prisma.message.findFirst({
    where: {
      conversationId,
      senderId,
      clientTempId: tempId,
    },
    include: messageInclude,
  });

  if (duplicate) {
    const pinnedSet = await getPinnedMessageIdSet(conversationId);
    return serializeMessage(duplicate, senderId, pinnedSet);
  }

  if (replyToId) {
    const targetReply = await prisma.message.findFirst({
      where: { id: replyToId, conversationId },
      select: { id: true },
    });
    if (!targetReply) {
      throw new AppError(
        400,
        'INVALID_REPLY_TARGET',
        'Tin nhắn được trả lời không tồn tại trong cuộc trò chuyện này',
      );
    }
  }

  const members = await prisma.conversationParticipant.findMany({
    where: { conversationId },
    select: { userId: true },
  });
  const memberIds = members.map((m) => m.userId);
  const onlineRecipients = presenceService.getOnlinePeers(memberIds, senderId);
  const isVault = participant.conversation.type === CONVERSATION_TYPES.VAULT;

  const now = new Date();
  const initialStatus = isVault
    ? MESSAGE_STATUSES.SEEN
    : onlineRecipients.length > 0
      ? MESSAGE_STATUSES.DELIVERED
      : MESSAGE_STATUSES.SENT;

  const preview = formatMessagePreview(
    type,
    content,
    attachments.length,
    attachments[0]?.fileName,
  );

  const combinedMeta: Record<string, unknown> = {
    ...(extraMetadata || {}),
    ...(effect && effect !== 'none' ? { effect } : {}),
  };
  const metadataJson =
    Object.keys(combinedMeta).length > 0 ? JSON.stringify(combinedMeta) : null;

  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId,
        clientTempId: tempId,
        type,
        content,
        metadataJson,
        replyToId: replyToId ?? null,
        status: initialStatus,
        deliveredAt: initialStatus !== MESSAGE_STATUSES.SENT ? now : null,
        seenAt: isVault ? now : null,
        attachments: attachments.length
          ? {
              create: attachments.map((att) => ({
                kind: att.kind,
                fileName: att.fileName,
                mimeType: att.mimeType,
                sizeBytes: att.sizeBytes,
                url: att.url,
                thumbnailUrl: att.thumbnailUrl,
                width: att.width,
                height: att.height,
                isHd: att.isHd,
                durationSec: att.durationSec ?? null,
                waveformJson: att.waveform ? JSON.stringify(att.waveform) : null,
              })),
            }
          : undefined,
      },
      include: messageInclude,
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageId: msg.id,
        lastMessagePreview: preview,
        lastMessageType: type,
        lastSenderId: senderId,
        lastSenderName: msg.sender.displayName,
        lastMessageAt: msg.createdAt,
      },
    });

    if (!isVault) {
      await tx.conversationParticipant.updateMany({
        where: {
          conversationId,
          userId: { not: senderId },
        },
        data: {
          unreadCount: { increment: 1 },
        },
      });
    }

    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: senderId } },
      data: {
        unreadCount: 0,
        lastReadMessageId: msg.id,
        lastReadAt: msg.createdAt,
      },
    });

    return msg;
  });

  const dto = serializeMessage(created, senderId);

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

export async function editMessageAndBroadcast(
  messageId: string,
  userId: string,
  newContent: string,
): Promise<MessageDTO> {
  const msg = await prisma.message.findUnique({
    where: { id: messageId },
    include: { conversation: true },
  });
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Tin nhắn không tồn tại');
  }

  await requireParticipant(msg.conversationId, userId);

  if (msg.senderId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'Chỉ có thể sửa tin nhắn do chính bạn gửi');
  }
  if (msg.isRecalled) {
    throw new AppError(400, 'MESSAGE_RECALLED', 'Không thể sửa tin nhắn đã thu hồi');
  }
  if (msg.type !== MESSAGE_TYPES.TEXT) {
    throw new AppError(400, 'CANNOT_EDIT_TYPE', 'Chỉ hỗ trợ chỉnh sửa tin nhắn văn bản');
  }

  const editedAt = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const nextMsg = await tx.message.update({
      where: { id: messageId },
      data: {
        content: newContent,
        isEdited: true,
        editedAt,
      },
      include: messageInclude,
    });

    if (msg.conversation.lastMessageId === messageId) {
      await tx.conversation.update({
        where: { id: msg.conversationId },
        data: {
          lastMessagePreview: newContent.slice(0, 120),
        },
      });
    }

    return nextMsg;
  });

  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${msg.conversationId}`).emit('message:edited', {
      conversationId: msg.conversationId,
      messageId,
      content: newContent,
      editedAt: editedAt.toISOString(),
    });
  }
  await emitConversationSummaries(msg.conversationId);

  const pinnedIds = await getPinnedMessageIdSet(msg.conversationId);
  return serializeMessage(updated, userId, pinnedIds);
}

export async function forwardMessageToConversations(
  messageId: string,
  userId: string,
  targetConversationIds: string[],
): Promise<MessageDTO[]> {
  const source = await prisma.message.findUnique({
    where: { id: messageId },
    include: messageInclude,
  });
  if (!source) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Tin nhắn gốc không tồn tại');
  }
  await requireParticipant(source.conversationId, userId);

  if (source.isRecalled) {
    throw new AppError(400, 'MESSAGE_RECALLED', 'Không thể chuyển tiếp tin nhắn đã thu hồi');
  }
  if (source.type === MESSAGE_TYPES.POLL || source.type === MESSAGE_TYPES.GAME || source.type === MESSAGE_TYPES.SYSTEM) {
    throw new AppError(400, 'CANNOT_FORWARD_TYPE', 'Loại tin nhắn này không hỗ trợ chuyển tiếp');
  }

  const uniqueTargets = Array.from(new Set(targetConversationIds));
  const attachments: UploadedAttachmentInput[] = source.attachments.map((a) => ({
    kind: a.kind as UploadedAttachmentInput['kind'],
    fileName: a.fileName,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    url: a.url,
    thumbnailUrl: a.thumbnailUrl,
    width: a.width,
    height: a.height,
    isHd: a.isHd,
    durationSec: a.durationSec,
    waveform: a.waveformJson ? (JSON.parse(a.waveformJson) as number[]) : null,
  }));

  const results: MessageDTO[] = [];
  for (const targetConvId of uniqueTargets) {
    const forwarded = await sendMessageAndBroadcast(userId, {
      tempId: `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      conversationId: targetConvId,
      type: source.type as SendMessagePayload['type'],
      content: source.content,
      attachments,
      extraMetadata: { forwardedFrom: source.sender.displayName },
    });
    results.push(forwarded);
  }

  return results;
}

export async function createPollMessage(params: {
  conversationId: string;
  userId: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
}): Promise<MessageDTO> {
  const { conversationId, userId, question, options, allowMultiple } = params;
  await requireParticipant(conversationId, userId);

  const now = new Date();
  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        type: MESSAGE_TYPES.POLL,
        content: question,
        status: MESSAGE_STATUSES.DELIVERED,
        deliveredAt: now,
        poll: {
          create: {
            question,
            allowMultiple,
            options: {
              create: options.map((text, idx) => ({
                text,
                orderIndex: idx,
              })),
            },
          },
        },
      },
      include: messageInclude,
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageId: msg.id,
        lastMessagePreview: `[Bình chọn] ${question}`.slice(0, 120),
        lastMessageType: MESSAGE_TYPES.POLL,
        lastSenderId: userId,
        lastSenderName: msg.sender.displayName,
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

export async function votePollAndBroadcast(params: {
  pollId: string;
  optionId: string;
  userId: string;
}): Promise<PollDTO> {
  const { pollId, optionId, userId } = params;

  const poll = await prisma.poll.findUnique({
    where: { id: pollId },
    include: {
      message: { select: { id: true, conversationId: true } },
      options: { select: { id: true } },
    },
  });
  if (!poll) {
    throw new AppError(404, 'POLL_NOT_FOUND', 'Cuộc bình chọn không tồn tại');
  }
  if (poll.isClosed) {
    throw new AppError(400, 'POLL_CLOSED', 'Cuộc bình chọn này đã đóng');
  }
  if (!poll.options.some((o) => o.id === optionId)) {
    throw new AppError(400, 'OPTION_NOT_FOUND', 'Lựa chọn không thuộc bình chọn này');
  }

  await requireParticipant(poll.message.conversationId, userId);

  const existingSame = await prisma.pollVote.findUnique({
    where: {
      pollId_optionId_userId: { pollId, optionId, userId },
    },
  });

  await prisma.$transaction(async (tx) => {
    if (!poll.allowMultiple) {
      await tx.pollVote.deleteMany({
        where: { pollId, userId },
      });
      if (!existingSame) {
        await tx.pollVote.create({
          data: { pollId, optionId, userId },
        });
      }
    } else if (existingSame) {
      await tx.pollVote.delete({ where: { id: existingSame.id } });
    } else {
      await tx.pollVote.create({
        data: { pollId, optionId, userId },
      });
    }
  });

  const refreshed = await prisma.poll.findUniqueOrThrow({
    where: { id: pollId },
    include: pollInclude,
  });

  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${poll.message.conversationId}`).emit('poll:updated', {
      conversationId: poll.message.conversationId,
      messageId: poll.message.id,
      poll: serializePoll(refreshed, ''),
    });
  }

  return serializePoll(refreshed, userId);
}

export async function markMessagesDeliveredForOnlineUser(userId: string): Promise<void> {
  const participations = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true },
  });
  if (participations.length === 0) return;

  const now = new Date();
  const io = presenceService.getIO();

  for (const { conversationId } of participations) {
    const latestUndelivered = await prisma.message.findFirst({
      where: {
        conversationId,
        senderId: { not: userId },
        status: MESSAGE_STATUSES.SENT,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });

    if (!latestUndelivered) continue;

    await prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: userId },
        status: MESSAGE_STATUSES.SENT,
      },
      data: {
        status: MESSAGE_STATUSES.DELIVERED,
        deliveredAt: now,
      },
    });

    if (io) {
      io.to(`conversation:${conversationId}`).emit('message:status', {
        conversationId,
        upToMessageId: latestUndelivered.id,
        status: MESSAGE_STATUSES.DELIVERED,
        userId,
        timestamp: now.toISOString(),
      });
    }
  }
}

export async function markConversationSeen(
  conversationId: string,
  userId: string,
  lastReadMessageId: string,
): Promise<{ unreadCount: number }> {
  await requireParticipant(conversationId, userId);

  const targetMsg = await prisma.message.findFirst({
    where: { id: lastReadMessageId, conversationId },
    select: { id: true, createdAt: true },
  });

  if (!targetMsg) {
    await prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { unreadCount: 0, lastReadAt: new Date() },
    });
    await emitConversationSummaries(conversationId);
    return { unreadCount: 0 };
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: {
        unreadCount: 0,
        lastReadMessageId: targetMsg.id,
        lastReadAt: now,
      },
    }),
    prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: userId },
        status: { in: [MESSAGE_STATUSES.SENT, MESSAGE_STATUSES.DELIVERED] },
        OR: [
          { createdAt: { lt: targetMsg.createdAt } },
          { createdAt: targetMsg.createdAt, id: { lte: targetMsg.id } },
        ],
      },
      data: {
        status: MESSAGE_STATUSES.SEEN,
        deliveredAt: now,
        seenAt: now,
      },
    }),
  ]);

  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${conversationId}`).emit('message:status', {
      conversationId,
      upToMessageId: targetMsg.id,
      status: MESSAGE_STATUSES.SEEN,
      userId,
      timestamp: now.toISOString(),
    });
  }
  await emitConversationSummaries(conversationId);

  return { unreadCount: 0 };
}

export async function getPaginatedMessages(params: {
  conversationId: string;
  userId: string;
  cursor?: string;
  direction?: 'before' | 'after';
  aroundMessageId?: string;
  limit?: number;
}) {
  const { conversationId, userId, cursor, direction = 'before', aroundMessageId } =
    params;
  await requireParticipant(conversationId, userId);

  const take = Math.min(
    Math.max(params.limit ?? PAGINATION_DEFAULT_LIMIT, 1),
    PAGINATION_MAX_LIMIT,
  );
  const pinnedIds = await getPinnedMessageIdSet(conversationId);

  if (aroundMessageId) {
    const anchor = await prisma.message.findFirst({
      where: {
        id: aroundMessageId,
        conversationId,
        deletions: { none: { userId } },
      },
      include: messageInclude,
    });
    if (!anchor) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Không tìm thấy tin nhắn cần nhảy tới');
    }

    const half = Math.floor(take / 2);
    const [olderDesc, newerAsc] = await Promise.all([
      prisma.message.findMany({
        where: {
          conversationId,
          deletions: { none: { userId } },
          OR: [
            { createdAt: { lt: anchor.createdAt } },
            { createdAt: anchor.createdAt, id: { lt: anchor.id } },
          ],
        },
        include: messageInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: half + 1,
      }),
      prisma.message.findMany({
        where: {
          conversationId,
          deletions: { none: { userId } },
          OR: [
            { createdAt: { gt: anchor.createdAt } },
            { createdAt: anchor.createdAt, id: { gt: anchor.id } },
          ],
        },
        include: messageInclude,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: half + 1,
      }),
    ]);

    const hasMoreOlder = olderDesc.length > half;
    const hasMoreNewer = newerAsc.length > half;
    const olderSlice = olderDesc.slice(0, half).reverse();
    const newerSlice = newerAsc.slice(0, half);
    const combined = [...olderSlice, anchor, ...newerSlice];

    return {
      messages: combined.map((m) => serializeMessage(m, userId, pinnedIds)),
      hasMoreOlder,
      hasMoreNewer,
      oldestCursor: combined[0]?.id ?? null,
      newestCursor: combined[combined.length - 1]?.id ?? null,
    };
  }

  if (cursor && direction === 'after') {
    const cursorMsg = await prisma.message.findFirst({
      where: { id: cursor, conversationId },
      select: { id: true, createdAt: true },
    });
    if (!cursorMsg) {
      return {
        messages: [],
        hasMoreOlder: false,
        hasMoreNewer: false,
        oldestCursor: null,
        newestCursor: null,
      };
    }

    const rows = await prisma.message.findMany({
      where: {
        conversationId,
        deletions: { none: { userId } },
        OR: [
          { createdAt: { gt: cursorMsg.createdAt } },
          { createdAt: cursorMsg.createdAt, id: { gt: cursorMsg.id } },
        ],
      },
      include: messageInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: take + 1,
    });

    const hasMoreNewer = rows.length > take;
    const slice = rows.slice(0, take);
    return {
      messages: slice.map((m) => serializeMessage(m, userId, pinnedIds)),
      hasMoreOlder: false,
      hasMoreNewer,
      oldestCursor: slice[0]?.id ?? null,
      newestCursor: slice[slice.length - 1]?.id ?? null,
    };
  }

  let beforeCondition = {};
  if (cursor) {
    const cursorMsg = await prisma.message.findFirst({
      where: { id: cursor, conversationId },
      select: { id: true, createdAt: true },
    });
    if (cursorMsg) {
      beforeCondition = {
        OR: [
          { createdAt: { lt: cursorMsg.createdAt } },
          { createdAt: cursorMsg.createdAt, id: { lt: cursorMsg.id } },
        ],
      };
    }
  }

  const rowsDesc = await prisma.message.findMany({
    where: {
      conversationId,
      deletions: { none: { userId } },
      ...beforeCondition,
    },
    include: messageInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
  });

  const hasMoreOlder = rowsDesc.length > take;
  const slice = rowsDesc.slice(0, take).reverse();

  return {
    messages: slice.map((m) => serializeMessage(m, userId, pinnedIds)),
    hasMoreOlder,
    hasMoreNewer: false,
    oldestCursor: slice[0]?.id ?? null,
    newestCursor: slice[slice.length - 1]?.id ?? null,
  };
}

export async function toggleReactionAndBroadcast(params: {
  conversationId: string;
  messageId: string;
  userId: string;
  emoji: ReactionEmoji;
}): Promise<ReactionSummaryDTO[]> {
  const { conversationId, messageId, userId, emoji } = params;
  await requireParticipant(conversationId, userId);

  const msg = await prisma.message.findFirst({
    where: { id: messageId, conversationId },
    select: { id: true, isRecalled: true },
  });
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Tin nhắn không tồn tại');
  }
  if (msg.isRecalled) {
    throw new AppError(400, 'MESSAGE_RECALLED', 'Không thể thả cảm xúc tin nhắn đã thu hồi');
  }

  const existing = await prisma.messageReaction.findUnique({
    where: { messageId_userId_emoji: { messageId, userId, emoji } },
  });

  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.messageReaction.create({
      data: { messageId, userId, emoji },
    });
  }

  const allReactions = await prisma.messageReaction.findMany({
    where: { messageId },
    select: { userId: true, emoji: true },
  });

  const summaryForActor = aggregateReactions(allReactions, userId);
  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${conversationId}`).emit('message:reaction', {
      conversationId,
      messageId,
      reactions: aggregateReactions(allReactions, ''),
    });
  }

  return summaryForActor;
}

export async function recallMessage(
  messageId: string,
  userId: string,
): Promise<{ messageId: string; recalledAt: string }> {
  const msg = await prisma.message.findUnique({
    where: { id: messageId },
    include: { conversation: true },
  });
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Tin nhắn không tồn tại');
  }

  await requireParticipant(msg.conversationId, userId);

  if (msg.senderId !== userId) {
    throw new AppError(
      403,
      'CANNOT_RECALL_OTHERS',
      'Bạn chỉ có thể thu hồi tin nhắn do chính mình gửi',
    );
  }
  if (msg.type === MESSAGE_TYPES.SYSTEM) {
    throw new AppError(400, 'CANNOT_RECALL_SYSTEM', 'Không thể thu hồi thông báo hệ thống');
  }
  if (Date.now() - msg.createdAt.getTime() > RECALL_WINDOW_MS) {
    throw new AppError(400, 'RECALL_EXPIRED', 'Đã quá thời hạn thu hồi tin nhắn (24 giờ)');
  }

  const recalledAt = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.message.update({
      where: { id: messageId },
      data: {
        isRecalled: true,
        recalledAt,
        content: '',
      },
    });

    await tx.pinnedMessage.deleteMany({ where: { messageId } });

    if (msg.conversation.lastMessageId === messageId) {
      await tx.conversation.update({
        where: { id: msg.conversationId },
        data: {
          lastMessagePreview: 'Tin nhắn đã được thu hồi',
        },
      });
    }
  });

  const io = presenceService.getIO();
  if (io) {
    io.to(`conversation:${msg.conversationId}`).emit('message:recalled', {
      conversationId: msg.conversationId,
      messageId,
      recalledAt: recalledAt.toISOString(),
    });
  }
  await emitConversationSummaries(msg.conversationId);

  return { messageId, recalledAt: recalledAt.toISOString() };
}

export async function deleteMessageForMe(
  messageId: string,
  userId: string,
): Promise<void> {
  const msg = await prisma.message.findUnique({
    where: { id: messageId },
    select: { id: true, conversationId: true },
  });
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Tin nhắn không tồn tại');
  }
  await requireParticipant(msg.conversationId, userId);

  await prisma.messageDeletion.upsert({
    where: { messageId_userId: { messageId, userId } },
    create: { messageId, userId },
    update: {},
  });
}

export async function setMessagePinned(params: {
  conversationId: string;
  messageId: string;
  userId: string;
  pinned: boolean;
}): Promise<PinnedMessageDTO | null> {
  const { conversationId, messageId, userId, pinned } = params;
  await requireParticipant(conversationId, userId);

  const msg = await prisma.message.findFirst({
    where: { id: messageId, conversationId },
    select: { id: true, isRecalled: true, type: true },
  });
  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Tin nhắn không tồn tại trong cuộc trò chuyện');
  }
  if (pinned && (msg.isRecalled || msg.type === MESSAGE_TYPES.SYSTEM)) {
    throw new AppError(400, 'CANNOT_PIN_MESSAGE', 'Không thể ghim tin nhắn này');
  }

  const actor = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { displayName: true },
  });

  const io = presenceService.getIO();

  if (!pinned) {
    await prisma.pinnedMessage.deleteMany({
      where: { conversationId, messageId },
    });
    if (io) {
      io.to(`conversation:${conversationId}`).emit('message:pinned', {
        conversationId,
        messageId,
        pinned: false,
        pinnedItem: null,
      });
    }
    return null;
  }

  const pinRecord = await prisma.pinnedMessage.upsert({
    where: { conversationId_messageId: { conversationId, messageId } },
    create: { conversationId, messageId, pinnedById: userId },
    update: { pinnedById: userId },
    include: {
      pinnedBy: { select: { displayName: true } },
      message: { include: messageInclude },
    },
  });

  const pinnedDto = serializePinnedMessage(pinRecord, userId);
  if (io) {
    io.to(`conversation:${conversationId}`).emit('message:pinned', {
      conversationId,
      messageId,
      pinned: true,
      pinnedItem: pinnedDto,
    });
  }

  await createSystemMessage(
    conversationId,
    userId,
    `${actor.displayName} đã ghim một tin nhắn`,
    { action: 'MESSAGE_PINNED', targetMessageId: messageId },
  );

  return pinnedDto;
}

export async function getConversationMedia(params: {
  conversationId: string;
  userId: string;
  kind: 'IMAGE' | 'FILE';
  limit?: number;
}): Promise<Array<AttachmentDTO & { createdAt: string; messageId: string; senderName: string }>> {
  const { conversationId, userId, kind, limit = 50 } = params;
  await requireParticipant(conversationId, userId);

  const items = await prisma.messageAttachment.findMany({
    where: {
      kind,
      message: {
        conversationId,
        isRecalled: false,
        deletions: { none: { userId } },
      },
    },
    include: {
      message: {
        select: {
          id: true,
          createdAt: true,
          sender: { select: { displayName: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: Math.min(limit, 100),
  });

  return items.map((item) => ({
    id: item.id,
    kind: item.kind as AttachmentDTO['kind'],
    fileName: item.fileName,
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    url: item.url,
    thumbnailUrl: item.thumbnailUrl,
    width: item.width,
    height: item.height,
    isHd: item.isHd,
    durationSec: item.durationSec,
    createdAt: item.message.createdAt.toISOString(),
    messageId: item.message.id,
    senderName: item.message.sender.displayName,
  }));
}
