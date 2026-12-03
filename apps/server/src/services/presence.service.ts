import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@pulsechat/shared';

export type TypedSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  {
    userId: string;
    email: string;
    displayName: string;
    conversationIds: string[];
  }
>;

class PresenceService {
  private io: TypedSocketServer | null = null;
  private userSockets = new Map<string, Set<string>>();

  setSocketServer(io: TypedSocketServer): void {
    this.io = io;
  }

  getIO(): TypedSocketServer | null {
    return this.io;
  }

  addSocket(userId: string, socketId: string): { isFirstConnection: boolean } {
    let set = this.userSockets.get(userId);
    const isFirstConnection = !set || set.size === 0;
    if (!set) {
      set = new Set();
      this.userSockets.set(userId, set);
    }
    set.add(socketId);
    return { isFirstConnection };
  }

  removeSocket(userId: string, socketId: string): { isLastConnection: boolean } {
    const set = this.userSockets.get(userId);
    if (!set) return { isLastConnection: true };
    set.delete(socketId);
    if (set.size === 0) {
      this.userSockets.delete(userId);
      return { isLastConnection: true };
    }
    return { isLastConnection: false };
  }

  isUserOnline(userId: string): boolean {
    const set = this.userSockets.get(userId);
    return Boolean(set && set.size > 0);
  }

  getOnlinePeers(userIds: string[], excludeUserId?: string): string[] {
    return userIds.filter(
      (id) => id !== excludeUserId && this.isUserOnline(id),
    );
  }

  async joinUserToConversationRoom(
    userId: string,
    conversationId: string,
  ): Promise<void> {
    if (!this.io) return;
    const sockets = this.userSockets.get(userId);
    if (!sockets || sockets.size === 0) return;

    const room = `conversation:${conversationId}`;
    for (const socketId of sockets) {
      const sock = this.io.sockets.sockets.get(socketId);
      if (sock) {
        await sock.join(room);
      }
    }
  }
}

export const presenceService = new PresenceService();
