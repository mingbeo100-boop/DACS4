import type { PrismaClient } from '@prisma/client';
import { FRIENDSHIP_STATUSES } from '@pulsechat/shared';

/**
 * Dam bao trang thai ban dau Nam -> Minh dang cho ket ban (PENDING),
 * giup cac kich ban kiem thu luon on dinh khi chay lap lai.
 */
export async function ensureNamPendingMinh(prisma: PrismaClient): Promise<void> {
  const [minh, nam] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'minh@demo.com' }, select: { id: true } }),
    prisma.user.findUnique({ where: { email: 'nam@demo.com' }, select: { id: true } }),
  ]);
  if (!minh || !nam) return;

  await prisma.friendship.deleteMany({
    where: {
      OR: [
        { requesterId: minh.id, recipientId: nam.id },
        { requesterId: nam.id, recipientId: minh.id },
      ],
    },
  });

  await prisma.friendship.create({
    data: {
      requesterId: nam.id,
      recipientId: minh.id,
      status: FRIENDSHIP_STATUSES.PENDING,
    },
  });
}

/**
 * Don dep du lieu rac tu cac lan chay E2E truoc do (nguoi dung e2e_* va nhom tam).
 */
export async function cleanupStaleE2EArtifacts(prisma: PrismaClient): Promise<void> {
  const staleUsers = await prisma.user.findMany({
    where: { email: { startsWith: 'e2e_' } },
    select: { id: true },
  });
  const staleUserIds = staleUsers.map((u) => u.id);

  if (staleUserIds.length > 0) {
    await prisma.conversation.deleteMany({
      where: {
        type: 'VAULT',
        participants: { some: { userId: { in: staleUserIds } } },
      },
    });
    await prisma.user.deleteMany({
      where: { id: { in: staleUserIds } },
    });
  }

  await prisma.conversation.deleteMany({
    where: {
      type: 'GROUP',
      name: { in: ['Nhóm Kiểm Thử E2E', 'Nhóm E2E Đã Đổi Tên'] },
    },
  });
}

/**
 * Dong bo lai thong tin tin nhan cuoi (denormalized preview) sau khi xoa tin nhan thu nghiem.
 */
export async function syncConversationPreview(
  prisma: PrismaClient,
  conversationId: string,
): Promise<void> {
  const latest = await prisma.message.findFirst({
    where: { conversationId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { sender: { select: { displayName: true } } },
  });

  if (!latest) return;

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      lastMessageId: latest.id,
      lastMessagePreview: latest.content.slice(0, 120),
      lastMessageType: latest.type,
      lastSenderId: latest.senderId,
      lastSenderName: latest.sender.displayName,
      lastMessageAt: latest.createdAt,
    },
  });
}
