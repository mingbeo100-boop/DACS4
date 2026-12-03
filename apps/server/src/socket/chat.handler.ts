import type { Socket } from 'socket.io';
import {
  MESSAGE_STATUSES,
  reactMessageSchema,
  sendMessageSocketSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@pulsechat/shared';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { createSystemMessage, requireParticipant } from '../services/conversation.service';
import {
  markConversationSeen,
  sendMessageAndBroadcast,
  toggleReactionAndBroadcast,
} from '../services/message.service';

export interface SocketUserData {
  userId: string;
  displayName: string;
  email: string;
  conversationIds: string[];
}

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketUserData
>;

const nudgeCooldownMap = new Map<string, number>();

export function registerChatHandlers(socket: TypedSocket): void {
  const userId = socket.data.userId;
  const displayName = socket.data.displayName;

  socket.on('conversation:join', async ({ conversationId }) => {
    try {
      if (!conversationId) return;
      await requireParticipant(conversationId, userId);
      await socket.join(`conversation:${conversationId}`);
    } catch {
      // Khong join phong neu khong phai thanh vien
    }
  });

  socket.on('message:send', async (rawPayload, ack) => {
    try {
      const payload = sendMessageSocketSchema.parse(rawPayload);
      const message = await sendMessageAndBroadcast(userId, payload);
      ack?.({
        ok: true,
        data: { tempId: payload.tempId, message },
      });
    } catch (err) {
      const errorPayload =
        err instanceof AppError
          ? { code: err.code, message: err.message }
          : { code: 'SEND_FAILED', message: 'Không thể gửi tin nhắn' };
      ack?.({ ok: false, error: errorPayload });
    }
  });

  socket.on('message:delivered', async ({ conversationId, messageIds }) => {
    try {
      if (!conversationId || !Array.isArray(messageIds) || messageIds.length === 0) {
        return;
      }
      await requireParticipant(conversationId, userId);
      const now = new Date();
      await prisma.message.updateMany({
        where: {
          id: { in: messageIds },
          conversationId,
          senderId: { not: userId },
          status: MESSAGE_STATUSES.SENT,
        },
        data: {
          status: MESSAGE_STATUSES.DELIVERED,
          deliveredAt: now,
        },
      });

      const lastId = messageIds[messageIds.length - 1];
      socket.to(`conversation:${conversationId}`).emit('message:status', {
        conversationId,
        upToMessageId: lastId,
        status: 'DELIVERED',
        userId,
        timestamp: now.toISOString(),
      });
    } catch {
      // Bo qua neu khong hop le
    }
  });

  socket.on('message:seen', async (payload, ack) => {
    try {
      if (!payload?.conversationId || !payload?.lastReadMessageId) {
        ack?.({
          ok: false,
          error: { code: 'INVALID_PAYLOAD', message: 'Thiếu dữ liệu đánh dấu đã xem' },
        });
        return;
      }
      const result = await markConversationSeen(
        payload.conversationId,
        userId,
        payload.lastReadMessageId,
      );
      ack?.({
        ok: true,
        data: { conversationId: payload.conversationId, unreadCount: result.unreadCount },
      });
    } catch (err) {
      const errorPayload =
        err instanceof AppError
          ? { code: err.code, message: err.message }
          : { code: 'SEEN_FAILED', message: 'Không thể cập nhật trạng thái đã xem' };
      ack?.({ ok: false, error: errorPayload });
    }
  });

  socket.on('message:react', async (rawPayload, ack) => {
    try {
      const payload = reactMessageSchema.parse(rawPayload);
      const reactions = await toggleReactionAndBroadcast({
        ...payload,
        userId,
      });
      ack?.({
        ok: true,
        data: { messageId: payload.messageId, reactions },
      });
    } catch (err) {
      const errorPayload =
        err instanceof AppError
          ? { code: err.code, message: err.message }
          : { code: 'REACT_FAILED', message: 'Không thể thả cảm xúc' };
      ack?.({ ok: false, error: errorPayload });
    }
  });

  socket.on('typing:start', ({ conversationId }) => {
    if (!conversationId) return;
    socket.to(`conversation:${conversationId}`).emit('typing:update', {
      conversationId,
      userId,
      displayName,
      isTyping: true,
    });
  });

  socket.on('typing:stop', ({ conversationId }) => {
    if (!conversationId) return;
    socket.to(`conversation:${conversationId}`).emit('typing:update', {
      conversationId,
      userId,
      displayName,
      isTyping: false,
    });
  });

  socket.on('ping:measure', (clientTs, ack) => {
    if (typeof ack === 'function') {
      ack(clientTs, Date.now());
    }
  });

  // --- TINH NANG VUI NHON REALTIME ---
  socket.on('fun:nudge', async ({ conversationId }, ack) => {
    try {
      await requireParticipant(conversationId, userId);
      const key = `${userId}:${conversationId}`;
      const last = nudgeCooldownMap.get(key) ?? 0;
      if (Date.now() - last < 4000) {
        ack?.({
          ok: false,
          error: { code: 'COOLDOWN', message: 'Chờ 4 giây trước khi chọc nhẹ tiếp nhé!' },
        });
        return;
      }
      nudgeCooldownMap.set(key, Date.now());

      socket.to(`conversation:${conversationId}`).emit('fun:nudge', {
        conversationId,
        senderId: userId,
        senderName: displayName,
      });

      await createSystemMessage(
        conversationId,
        userId,
        `${displayName} đã gửi một cú chọc rung màn hình 👋`,
        { action: 'NUDGE' },
      );

      ack?.({ ok: true, data: { nudged: true } });
    } catch {
      ack?.({ ok: false, error: { code: 'NUDGE_FAILED', message: 'Không thể chọc nhẹ' } });
    }
  });

  socket.on('fun:emoji_burst', async ({ conversationId, emoji }) => {
    try {
      if (!conversationId || !emoji) return;
      await requireParticipant(conversationId, userId);
      socket.to(`conversation:${conversationId}`).emit('fun:emoji_burst', {
        conversationId,
        senderId: userId,
        emoji: emoji.slice(0, 8),
      });
    } catch {
      // bo qua
    }
  });

  // --- WEBRTC CALL SIGNALING ---
  socket.on('call:invite', async ({ callId, conversationId, targetUserId, mode }) => {
    try {
      await requireParticipant(conversationId, userId);
      await requireParticipant(conversationId, targetUserId);
      const caller = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, displayName: true, avatarUrl: true },
      });
      if (!caller) return;
      socket.to(`user:${targetUserId}`).emit('call:incoming', {
        callId,
        conversationId,
        caller,
        mode,
      });
    } catch {
      // bo qua
    }
  });

  socket.on('call:accept', ({ callId, conversationId, callerId }) => {
    socket.to(`user:${callerId}`).emit('call:accepted', {
      callId,
      conversationId,
      peerId: userId,
    });
  });

  socket.on('call:reject', async ({ callId, conversationId, callerId, reason }) => {
    socket.to(`user:${callerId}`).emit('call:rejected', {
      callId,
      conversationId,
      reason,
    });
    await createSystemMessage(
      conversationId,
      userId,
      reason === 'busy'
        ? `${displayName} đang bận, không thể nhận cuộc gọi`
        : `${displayName} đã từ chối cuộc gọi`,
      { action: 'CALL_MISSED' },
    ).catch(() => undefined);
  });

  socket.on('call:end', async ({ callId, conversationId, targetUserId, durationSec }) => {
    socket.to(`user:${targetUserId}`).emit('call:ended', {
      callId,
      conversationId,
    });
    if (typeof durationSec === 'number' && durationSec > 0) {
      const mins = Math.floor(durationSec / 60);
      const secs = durationSec % 60;
      const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      await createSystemMessage(
        conversationId,
        userId,
        `Cuộc gọi đã kết thúc · Thời lượng ${formatted}`,
        { action: 'CALL_ENDED', durationSec },
      ).catch(() => undefined);
    }
  });

  socket.on('call:offer', ({ callId, targetUserId, data }) => {
    socket.to(`user:${targetUserId}`).emit('call:offer', {
      callId,
      fromUserId: userId,
      data,
    });
  });

  socket.on('call:answer', ({ callId, targetUserId, data }) => {
    socket.to(`user:${targetUserId}`).emit('call:answer', {
      callId,
      fromUserId: userId,
      data,
    });
  });

  socket.on('call:ice', ({ callId, targetUserId, data }) => {
    socket.to(`user:${targetUserId}`).emit('call:ice', {
      callId,
      fromUserId: userId,
      data,
    });
  });
}
