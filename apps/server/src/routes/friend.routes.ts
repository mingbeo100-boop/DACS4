import { Router } from 'express';
import {
  FRIENDSHIP_STATUSES,
  friendRequestSchema,
  respondFriendRequestSchema,
} from '@pulsechat/shared';
import { AppError, asyncHandler, getParam } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { serializeFriendship, userPublicSelect } from '../lib/serializers';
import { requireAuth } from '../middlewares/auth';
import { presenceService } from '../services/presence.service';

const router = Router();

const friendshipInclude = {
  requester: { select: userPublicSelect },
  recipient: { select: userPublicSelect },
};

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const rows = await prisma.friendship.findMany({
      where: {
        status: FRIENDSHIP_STATUSES.ACCEPTED,
        OR: [{ requesterId: meId }, { recipientId: meId }],
      },
      include: friendshipInclude,
      orderBy: { updatedAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        friends: rows.map((f) => serializeFriendship(f, meId)),
      },
    });
  }),
);

router.get(
  '/requests',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const rows = await prisma.friendship.findMany({
      where: {
        status: FRIENDSHIP_STATUSES.PENDING,
        OR: [{ requesterId: meId }, { recipientId: meId }],
      },
      include: friendshipInclude,
      orderBy: { createdAt: 'desc' },
    });

    const incoming = rows
      .filter((r) => r.recipientId === meId)
      .map((r) => serializeFriendship(r, meId));
    const outgoing = rows
      .filter((r) => r.requesterId === meId)
      .map((r) => serializeFriendship(r, meId));

    res.json({
      success: true,
      data: { incoming, outgoing },
    });
  }),
);

router.post(
  '/requests',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const { recipientId } = friendRequestSchema.parse(req.body);

    if (recipientId === meId) {
      throw new AppError(400, 'CANNOT_ADD_SELF', 'Không thể tự kết bạn với chính mình');
    }

    const recipient = await prisma.user.findUnique({
      where: { id: recipientId },
      select: { id: true },
    });
    if (!recipient) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng');
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: meId, recipientId },
          { requesterId: recipientId, recipientId: meId },
        ],
      },
    });

    const io = presenceService.getIO();

    if (existing) {
      if (existing.status === FRIENDSHIP_STATUSES.ACCEPTED) {
        throw new AppError(409, 'ALREADY_FRIENDS', 'Hai bạn đã là bạn bè');
      }

      if (existing.status === FRIENDSHIP_STATUSES.PENDING) {
        if (existing.requesterId === meId) {
          throw new AppError(409, 'REQUEST_PENDING', 'Bạn đã gửi lời mời trước đó rồi');
        }
        // Neu doi phuong da gui loi moi cho minh -> tu dong chap nhan luon
        const accepted = await prisma.friendship.update({
          where: { id: existing.id },
          data: { status: FRIENDSHIP_STATUSES.ACCEPTED },
          include: friendshipInclude,
        });
        const dtoForMe = serializeFriendship(accepted, meId);
        const dtoForOther = serializeFriendship(accepted, recipientId);
        if (io) {
          io.to(`user:${recipientId}`).emit('friend:accepted', { friendship: dtoForOther });
          io.to(`user:${meId}`).emit('friend:accepted', { friendship: dtoForMe });
        }
        res.status(200).json({ success: true, data: { friendship: dtoForMe } });
        return;
      }

      // Neu tung bi tu choi -> cho phep gui lai voi vai tro moi
      const reopened = await prisma.friendship.update({
        where: { id: existing.id },
        data: {
          requesterId: meId,
          recipientId,
          status: FRIENDSHIP_STATUSES.PENDING,
        },
        include: friendshipInclude,
      });
      const dto = serializeFriendship(reopened, recipientId);
      if (io) {
        io.to(`user:${recipientId}`).emit('friend:request', { friendship: dto });
      }
      res.status(201).json({
        success: true,
        data: { friendship: serializeFriendship(reopened, meId) },
      });
      return;
    }

    const created = await prisma.friendship.create({
      data: {
        requesterId: meId,
        recipientId,
        status: FRIENDSHIP_STATUSES.PENDING,
      },
      include: friendshipInclude,
    });

    if (io) {
      io.to(`user:${recipientId}`).emit('friend:request', {
        friendship: serializeFriendship(created, recipientId),
      });
    }

    res.status(201).json({
      success: true,
      data: { friendship: serializeFriendship(created, meId) },
    });
  }),
);

router.patch(
  '/requests/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const requestId = getParam(req, 'id');
    const { action } = respondFriendRequestSchema.parse(req.body);

    const friendship = await prisma.friendship.findUnique({
      where: { id: requestId },
      include: friendshipInclude,
    });
    if (!friendship) {
      throw new AppError(404, 'REQUEST_NOT_FOUND', 'Lời mời kết bạn không tồn tại');
    }
    if (friendship.status !== FRIENDSHIP_STATUSES.PENDING) {
      throw new AppError(400, 'REQUEST_ALREADY_HANDLED', 'Lời mời này đã được xử lý');
    }

    const io = presenceService.getIO();

    if (action === 'CANCEL') {
      if (friendship.requesterId !== meId) {
        throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền hủy lời mời này');
      }
      await prisma.friendship.delete({ where: { id: requestId } });
      res.json({ success: true, data: { cancelledId: requestId } });
      return;
    }

    if (friendship.recipientId !== meId) {
      throw new AppError(403, 'FORBIDDEN', 'Chỉ người nhận mới có thể phản hồi lời mời');
    }

    const nextStatus =
      action === 'ACCEPT'
        ? FRIENDSHIP_STATUSES.ACCEPTED
        : FRIENDSHIP_STATUSES.REJECTED;

    const updated = await prisma.friendship.update({
      where: { id: requestId },
      data: { status: nextStatus },
      include: friendshipInclude,
    });

    if (action === 'ACCEPT' && io) {
      io.to(`user:${updated.requesterId}`).emit('friend:accepted', {
        friendship: serializeFriendship(updated, updated.requesterId),
      });
      io.to(`user:${updated.recipientId}`).emit('friend:accepted', {
        friendship: serializeFriendship(updated, updated.recipientId),
      });
    }

    res.json({
      success: true,
      data: { friendship: serializeFriendship(updated, meId) },
    });
  }),
);

router.delete(
  '/:friendId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const meId = req.user!.id;
    const friendId = getParam(req, 'friendId');

    const friendship = await prisma.friendship.findFirst({
      where: {
        status: FRIENDSHIP_STATUSES.ACCEPTED,
        OR: [
          { requesterId: meId, recipientId: friendId },
          { requesterId: friendId, recipientId: meId },
        ],
      },
    });

    if (!friendship) {
      throw new AppError(404, 'FRIENDSHIP_NOT_FOUND', 'Hai người chưa phải là bạn bè');
    }

    await prisma.friendship.delete({ where: { id: friendship.id } });

    const io = presenceService.getIO();
    if (io) {
      io.to(`user:${friendId}`).emit('friend:removed', { userId: meId });
    }

    res.json({ success: true, data: { removedUserId: friendId } });
  }),
);

export const friendRoutes = router;
