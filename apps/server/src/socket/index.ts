import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@pulsechat/shared';
import { env } from '../config/env';
import { verifyAccessToken } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { markMessagesDeliveredForOnlineUser } from '../services/message.service';
import { presenceService } from '../services/presence.service';
import { registerChatHandlers, type TypedSocket } from './chat.handler';

interface SocketData {
  userId: string;
  email: string;
  displayName: string;
  conversationIds: string[];
}

export function initSocketServer(httpServer: HttpServer) {
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  presenceService.setSocketServer(io);

  io.use(async (socket, next) => {
    try {
      const rawAuth = socket.handshake.auth?.token;
      const headerAuth = socket.handshake.headers.authorization;
      const token =
        typeof rawAuth === 'string' && rawAuth.trim()
          ? rawAuth.trim()
          : typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')
            ? headerAuth.slice(7).trim()
            : '';

      if (!token) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      const payload = verifyAccessToken(token);
      const [user, memberships] = await Promise.all([
        prisma.user.findUnique({
          where: { id: payload.userId },
          select: { id: true, email: true, displayName: true },
        }),
        prisma.conversationParticipant.findMany({
          where: { userId: payload.userId },
          select: { conversationId: true },
        }),
      ]);

      if (!user) {
        next(new Error('USER_NOT_FOUND'));
        return;
      }

      socket.data.userId = user.id;
      socket.data.email = user.email;
      socket.data.displayName = user.displayName;
      socket.data.conversationIds = memberships.map((m) => m.conversationId);
      next();
    } catch {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as TypedSocket;
    const { userId, conversationIds } = socket.data;

    // Dang ky room va event handlers dong bo ngay lap tuc truoc bat ky DB async nao
    const { isFirstConnection } = presenceService.addSocket(userId, socket.id);
    const roomsToJoin = [
      `user:${userId}`,
      ...conversationIds.map((id) => `conversation:${id}`),
    ];
    void socket.join(roomsToJoin);
    registerChatHandlers(socket);

    if (isFirstConnection) {
      void prisma.user
        .update({
          where: { id: userId },
          data: { isOnline: true },
        })
        .then(() => {
          io.emit('presence:update', {
            userId,
            isOnline: true,
            lastSeenAt: null,
          });
        })
        .catch(() => undefined);
    }

    // Tu dong nang cac tin nhan SENT truoc do thanh DELIVERED
    markMessagesDeliveredForOnlineUser(userId).catch((err) => {
      console.error('[Socket] Delivered sync failed:', err);
    });

    socket.on('disconnect', async () => {
      const { isLastConnection } = presenceService.removeSocket(userId, socket.id);
      if (isLastConnection) {
        const lastSeenAt = new Date();
        await prisma.user
          .update({
            where: { id: userId },
            data: { isOnline: false, lastSeenAt },
          })
          .catch(() => undefined);

        io.emit('presence:update', {
          userId,
          isOnline: false,
          lastSeenAt: lastSeenAt.toISOString(),
        });
      }
    });
  });

  return io;
}
