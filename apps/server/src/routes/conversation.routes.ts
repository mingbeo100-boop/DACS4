import { Router } from 'express';
import {
  CONVERSATION_TYPES,
  PARTICIPANT_ROLES,
  addGroupMembersSchema,
  createDirectConversationSchema,
  createGroupConversationSchema,
  markReadSchema,
  transferOwnerSchema,
  updateGroupConversationSchema,
} from '@pulsechat/shared';
import { AppError, asyncHandler, getParam } from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  conversationSummaryInclude,
  serializeConversationSummary,
  serializeParticipant,
} from '../lib/serializers';
import { requireAuth } from '../middlewares/auth';
import {
  createGroupConversation,
  createSystemMessage,
  emitConversationSummaries,
  getOrCreateDirectConversation,
  getOrCreateVaultConversation,
  requireGroupOwner,
  requireParticipant,
} from '../services/conversation.service';
import { markConversationSeen } from '../services/message.service';
import { presenceService } from '../services/presence.service';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    await getOrCreateVaultConversation(meId);

    const conversations = await prisma.conversation.findMany({
      where: {
        participants: { some: { userId: meId } },
      },
      include: conversationSummaryInclude,
      orderBy: { lastMessageAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        conversations: conversations.map((c) => serializeConversationSummary(c, meId)),
      },
    });
  }),
);

router.get(
  '/vault',
  requireAuth,
  asyncHandler(async (req, res) => {
    const vault = await getOrCreateVaultConversation(req.user!.id);
    res.json({ success: true, data: { conversation: vault } });
  }),
);

router.post(
  '/direct',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { targetUserId } = createDirectConversationSchema.parse(req.body);
    const conversation = await getOrCreateDirectConversation(
      req.user!.id,
      targetUserId,
    );
    res.status(200).json({ success: true, data: { conversation } });
  }),
);

router.post(
  '/group',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { name, memberIds } = createGroupConversationSchema.parse(req.body);
    const conversation = await createGroupConversation(
      req.user!.id,
      name,
      memberIds,
    );
    res.status(201).json({ success: true, data: { conversation } });
  }),
);

router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const conversationId = getParam(req, 'id');
    await requireParticipant(conversationId, meId);

    const conv = await prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: conversationSummaryInclude,
    });

    res.json({
      success: true,
      data: {
        conversation: serializeConversationSummary(conv, meId),
        participants: conv.participants.map(serializeParticipant),
      },
    });
  }),
);

router.patch(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const conversationId = getParam(req, 'id');
    const participant = await requireParticipant(conversationId, meId);

    if (participant.conversation.type !== CONVERSATION_TYPES.GROUP) {
      throw new AppError(400, 'NOT_A_GROUP', 'Chỉ có thể đổi thông tin của nhóm chat');
    }

    const input = updateGroupConversationSchema.parse(req.body);
    const updated = await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
      include: conversationSummaryInclude,
    });

    if (input.name && input.name !== participant.conversation.name) {
      await createSystemMessage(
        conversationId,
        meId,
        `${req.user!.displayName} đã đổi tên nhóm thành "${input.name}"`,
        { action: 'GROUP_RENAMED', newName: input.name },
      );
    } else {
      await emitConversationSummaries(conversationId);
    }

    res.json({
      success: true,
      data: { conversation: serializeConversationSummary(updated, meId) },
    });
  }),
);

router.post(
  '/:id/members',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const conversationId = getParam(req, 'id');
    const participant = await requireParticipant(conversationId, meId);

    if (participant.conversation.type !== CONVERSATION_TYPES.GROUP) {
      throw new AppError(400, 'NOT_A_GROUP', 'Chỉ nhóm chat mới có thể thêm thành viên');
    }

    const { userIds } = addGroupMembersSchema.parse(req.body);
    const existing = await prisma.conversationParticipant.findMany({
      where: { conversationId, userId: { in: userIds } },
      select: { userId: true },
    });
    const existingSet = new Set(existing.map((e) => e.userId));
    const toAdd = Array.from(new Set(userIds)).filter((id) => !existingSet.has(id));

    if (toAdd.length === 0) {
      throw new AppError(400, 'MEMBERS_ALREADY_IN_GROUP', 'Các người dùng đã có mặt trong nhóm');
    }

    const users = await prisma.user.findMany({
      where: { id: { in: toAdd } },
      select: { id: true, displayName: true },
    });
    if (users.length === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng hợp lệ');
    }

    await prisma.conversationParticipant.createMany({
      data: users.map((u) => ({
        conversationId,
        userId: u.id,
        role: PARTICIPANT_ROLES.MEMBER,
      })),
    });

    await Promise.all(
      users.map((u) => presenceService.joinUserToConversationRoom(u.id, conversationId)),
    );

    const addedNames = users.map((u) => u.displayName).join(', ');
    await createSystemMessage(
      conversationId,
      meId,
      `${req.user!.displayName} đã thêm ${addedNames} vào nhóm`,
      { action: 'MEMBERS_ADDED', addedIds: users.map((u) => u.id) },
    );

    const refreshed = await prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: conversationSummaryInclude,
    });

    res.json({
      success: true,
      data: {
        conversation: serializeConversationSummary(refreshed, meId),
        participants: refreshed.participants.map(serializeParticipant),
      },
    });
  }),
);

router.delete(
  '/:id/members/:userId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const conversationId = getParam(req, 'id');
    const targetUserId = getParam(req, 'userId');
    await requireGroupOwner(conversationId, meId);

    if (targetUserId === meId) {
      throw new AppError(400, 'CANNOT_REMOVE_SELF', 'Hãy dùng chức năng rời nhóm');
    }

    const target = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: targetUserId } },
      include: { user: { select: { displayName: true } } },
    });
    if (!target) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Thành viên không có trong nhóm');
    }

    await prisma.conversationParticipant.delete({
      where: { id: target.id },
    });

    await createSystemMessage(
      conversationId,
      meId,
      `${req.user!.displayName} đã mời ${target.user.displayName} ra khỏi nhóm`,
      { action: 'MEMBER_REMOVED', targetUserId },
    );

    res.json({ success: true, data: { removedUserId: targetUserId } });
  }),
);

router.post(
  '/:id/transfer-owner',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const conversationId = getParam(req, 'id');
    await requireGroupOwner(conversationId, meId);
    const { newOwnerId } = transferOwnerSchema.parse(req.body);

    if (newOwnerId === meId) {
      throw new AppError(400, 'ALREADY_OWNER', 'Bạn đang là trưởng nhóm');
    }

    const target = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: newOwnerId } },
      include: { user: { select: { displayName: true } } },
    });
    if (!target) {
      throw new AppError(404, 'MEMBER_NOT_FOUND', 'Người nhận quyền phải là thành viên nhóm');
    }

    await prisma.$transaction([
      prisma.conversation.update({
        where: { id: conversationId },
        data: { ownerId: newOwnerId },
      }),
      prisma.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId: meId } },
        data: { role: PARTICIPANT_ROLES.MEMBER },
      }),
      prisma.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId: newOwnerId } },
        data: { role: PARTICIPANT_ROLES.OWNER },
      }),
    ]);

    await createSystemMessage(
      conversationId,
      meId,
      `${req.user!.displayName} đã chuyển quyền trưởng nhóm cho ${target.user.displayName}`,
      { action: 'OWNER_TRANSFERRED', newOwnerId },
    );

    res.json({ success: true, data: { newOwnerId } });
  }),
);

router.post(
  '/:id/leave',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const conversationId = getParam(req, 'id');
    const participant = await requireParticipant(conversationId, meId);

    if (participant.conversation.type !== CONVERSATION_TYPES.GROUP) {
      throw new AppError(400, 'NOT_A_GROUP', 'Chỉ có thể rời khỏi nhóm chat');
    }

    const totalMembers = await prisma.conversationParticipant.count({
      where: { conversationId },
    });

    if (participant.role === PARTICIPANT_ROLES.OWNER && totalMembers > 1) {
      throw new AppError(
        400,
        'TRANSFER_OWNER_BEFORE_LEAVE',
        'Vui lòng chuyển quyền trưởng nhóm cho thành viên khác trước khi rời nhóm',
      );
    }

    if (totalMembers <= 1) {
      await prisma.conversation.delete({ where: { id: conversationId } });
      res.json({ success: true, data: { deletedConversationId: conversationId } });
      return;
    }

    await prisma.conversationParticipant.delete({
      where: { conversationId_userId: { conversationId, userId: meId } },
    });

    await createSystemMessage(
      conversationId,
      meId,
      `${req.user!.displayName} đã rời khỏi nhóm`,
      { action: 'MEMBER_LEFT', userId: meId },
    );

    res.json({ success: true, data: { leftConversationId: conversationId } });
  }),
);

router.post(
  '/:id/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { messageId } = markReadSchema.parse(req.body);
    const result = await markConversationSeen(getParam(req, 'id'), req.user!.id, messageId);
    res.json({ success: true, data: result });
  }),
);

export const conversationRoutes = router;
