import {
  CONVERSATION_TYPES,
  MESSAGE_TYPES,
  PARTICIPANT_ROLES,
  type ConversationSummaryDTO,
  type MessageDTO,
} from '@pulsechat/shared';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  conversationSummaryInclude,
  messageInclude,
  serializeConversationSummary,
  serializeMessage,
} from '../lib/serializers';
import { presenceService } from './presence.service';

export function buildDirectKey(userA: string, userB: string): string {
  return userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
}

export async function requireParticipant(
  conversationId: string,
  userId: string,
) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId },
    },
    include: {
      conversation: true,
    },
  });

  if (!participant) {
    throw new AppError(
      403,
      'NOT_CONVERSATION_MEMBER',
      'Bạn không phải thành viên của cuộc trò chuyện này',
    );
  }

  return participant;
}

export async function requireGroupOwner(
  conversationId: string,
  userId: string,
) {
  const participant = await requireParticipant(conversationId, userId);
  if (participant.conversation.type !== CONVERSATION_TYPES.GROUP) {
    throw new AppError(400, 'NOT_A_GROUP', 'Thao tác chỉ áp dụng cho nhóm chat');
  }
  if (participant.role !== PARTICIPANT_ROLES.OWNER) {
    throw new AppError(
      403,
      'OWNER_REQUIRED',
      'Chỉ trưởng nhóm mới có quyền thực hiện thao tác này',
    );
  }
  return participant;
}

export async function emitConversationSummaries(
  conversationId: string,
): Promise<ConversationSummaryDTO[]> {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: conversationSummaryInclude,
  });
  if (!conv) return [];

  const io = presenceService.getIO();
  const summaries: ConversationSummaryDTO[] = [];

  for (const participant of conv.participants) {
    const summary = serializeConversationSummary(conv, participant.userId);
    summaries.push(summary);
    if (io) {
      io.to(`user:${participant.userId}`).emit('conversation:updated', {
        conversation: summary,
      });
    }
  }

  return summaries;
}

export async function createSystemMessage(
  conversationId: string,
  actorId: string,
  content: string,
  metadata?: Record<string, unknown>,
): Promise<MessageDTO> {
  const created = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId: actorId,
        type: MESSAGE_TYPES.SYSTEM,
        content,
        metadataJson: metadata ? JSON.stringify(metadata) : null,
        status: 'SEEN',
      },
      include: messageInclude,
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageId: msg.id,
        lastMessagePreview: content.slice(0, 120),
        lastMessageType: MESSAGE_TYPES.SYSTEM,
        lastSenderId: actorId,
        lastSenderName: msg.sender.displayName,
        lastMessageAt: msg.createdAt,
      },
    });

    return msg;
  });

  const dto = serializeMessage(created, actorId);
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

export async function getOrCreateVaultConversation(userId: string) {
  const existing = await prisma.conversation.findFirst({
    where: {
      type: CONVERSATION_TYPES.VAULT,
      ownerId: userId,
    },
    include: conversationSummaryInclude,
  });

  if (existing) {
    return serializeConversationSummary(existing, userId);
  }

  const created = await prisma.$transaction(async (tx) => {
    const conv = await tx.conversation.create({
      data: {
        type: CONVERSATION_TYPES.VAULT,
        name: 'Kho cá nhân',
        ownerId: userId,
        participants: {
          create: {
            userId,
            role: PARTICIPANT_ROLES.OWNER,
            lastReadAt: new Date(),
          },
        },
      },
    });

    const welcomeMsg = await tx.message.create({
      data: {
        conversationId: conv.id,
        senderId: userId,
        type: MESSAGE_TYPES.SYSTEM,
        content:
          'Kho cá nhân của bạn — nơi lưu trữ nhanh ghi chú, hình ảnh và tài liệu riêng tư.',
        status: 'SEEN',
      },
    });

    return tx.conversation.update({
      where: { id: conv.id },
      data: {
        lastMessageId: welcomeMsg.id,
        lastMessagePreview: welcomeMsg.content.slice(0, 120),
        lastMessageType: MESSAGE_TYPES.SYSTEM,
        lastSenderId: userId,
        lastMessageAt: welcomeMsg.createdAt,
      },
      include: conversationSummaryInclude,
    });
  });

  await presenceService.joinUserToConversationRoom(userId, created.id);
  return serializeConversationSummary(created, userId);
}

export async function getOrCreateDirectConversation(
  userId: string,
  targetUserId: string,
): Promise<ConversationSummaryDTO> {
  if (userId === targetUserId) {
    return getOrCreateVaultConversation(userId);
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true },
  });
  if (!targetUser) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Người dùng không tồn tại');
  }

  const directKey = buildDirectKey(userId, targetUserId);
  let conv = await prisma.conversation.findUnique({
    where: { directKey },
    include: conversationSummaryInclude,
  });

  if (!conv) {
    conv = await prisma.conversation.create({
      data: {
        type: CONVERSATION_TYPES.DIRECT,
        directKey,
        lastMessagePreview: 'Bắt đầu cuộc trò chuyện mới',
        participants: {
          create: [
            { userId, role: PARTICIPANT_ROLES.MEMBER },
            { userId: targetUserId, role: PARTICIPANT_ROLES.MEMBER },
          ],
        },
      },
      include: conversationSummaryInclude,
    });

    await Promise.all([
      presenceService.joinUserToConversationRoom(userId, conv.id),
      presenceService.joinUserToConversationRoom(targetUserId, conv.id),
    ]);
    await emitConversationSummaries(conv.id);
  }

  return serializeConversationSummary(conv, userId);
}

export async function createGroupConversation(
  ownerId: string,
  name: string,
  memberIds: string[],
): Promise<ConversationSummaryDTO> {
  const uniqueMembers = Array.from(
    new Set(memberIds.filter((id) => id !== ownerId)),
  );
  if (uniqueMembers.length < 2) {
    throw new AppError(
      400,
      'GROUP_MIN_MEMBERS',
      'Nhóm cần có ít nhất 3 thành viên (bao gồm bạn)',
    );
  }

  const foundUsers = await prisma.user.findMany({
    where: { id: { in: [ownerId, ...uniqueMembers] } },
    select: { id: true, displayName: true },
  });
  if (foundUsers.length !== uniqueMembers.length + 1) {
    throw new AppError(
      400,
      'INVALID_GROUP_MEMBERS',
      'Một số thành viên được chọn không tồn tại',
    );
  }

  const owner = foundUsers.find((u) => u.id === ownerId)!;

  const conv = await prisma.conversation.create({
    data: {
      type: CONVERSATION_TYPES.GROUP,
      name,
      ownerId,
      participants: {
        create: [
          { userId: ownerId, role: PARTICIPANT_ROLES.OWNER },
          ...uniqueMembers.map((uid) => ({
            userId: uid,
            role: PARTICIPANT_ROLES.MEMBER,
          })),
        ],
      },
    },
    include: conversationSummaryInclude,
  });

  await Promise.all(
    conv.participants.map((p) =>
      presenceService.joinUserToConversationRoom(p.userId, conv.id),
    ),
  );

  await createSystemMessage(
    conv.id,
    ownerId,
    `${owner.displayName} đã tạo nhóm "${name}"`,
    { action: 'GROUP_CREATED', actorId: ownerId },
  );

  const refreshed = await prisma.conversation.findUniqueOrThrow({
    where: { id: conv.id },
    include: conversationSummaryInclude,
  });

  return serializeConversationSummary(refreshed, ownerId);
}
