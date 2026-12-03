import type { Prisma } from '@prisma/client';
import {
  REACTION_EMOJIS,
  type AttachmentDTO,
  type ConversationParticipantDTO,
  type ConversationSummaryDTO,
  type FriendshipDTO,
  type MessageDTO,
  type PinnedMessageDTO,
  type PollDTO,
  type ReactionEmoji,
  type ReactionSummaryDTO,
  type UserPublic,
} from '@pulsechat/shared';

export const userPublicSelect = {
  id: true,
  email: true,
  phone: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  isOnline: true,
  lastSeenAt: true,
} satisfies Prisma.UserSelect;

type SelectedUser = Prisma.UserGetPayload<{ select: typeof userPublicSelect }>;

export function serializeUserPublic(user: SelectedUser): UserPublic {
  return {
    ...user,
    lastSeenAt: user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
  };
}

export const pollInclude = {
  options: {
    include: {
      votes: { select: { userId: true } },
    },
    orderBy: { orderIndex: 'asc' },
  },
} satisfies Prisma.PollInclude;

export type PollWithRelations = Prisma.PollGetPayload<{
  include: typeof pollInclude;
}>;

export function serializePoll(
  poll: PollWithRelations,
  viewerUserId: string,
): PollDTO {
  const uniqueVoters = new Set<string>();
  const options = poll.options.map((opt) => {
    const voterIds = opt.votes.map((v) => v.userId);
    voterIds.forEach((uid) => uniqueVoters.add(uid));
    return {
      id: opt.id,
      text: opt.text,
      orderIndex: opt.orderIndex,
      voteCount: voterIds.length,
      voterIds,
      votedByMe: voterIds.includes(viewerUserId),
    };
  });

  return {
    id: poll.id,
    question: poll.question,
    allowMultiple: poll.allowMultiple,
    isClosed: poll.isClosed,
    totalVotes: uniqueVoters.size,
    options,
  };
}

export const messageInclude = {
  sender: {
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
    },
  },
  attachments: true,
  reactions: true,
  poll: {
    include: pollInclude,
  },
  replyTo: {
    select: {
      id: true,
      senderId: true,
      type: true,
      content: true,
      isRecalled: true,
      sender: { select: { displayName: true } },
      attachments: {
        take: 1,
        select: { thumbnailUrl: true, kind: true },
      },
    },
  },
} satisfies Prisma.MessageInclude;

export type MessageWithRelations = Prisma.MessageGetPayload<{
  include: typeof messageInclude;
}>;

function safeParseJson<T = Record<string, unknown>>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function redactGameMetadata(
  rawMeta: Record<string, unknown> | null,
  viewerUserId: string,
): Record<string, unknown> | null {
  if (!rawMeta) return null;
  if (rawMeta.game === 'RPS' && rawMeta.isFinished !== true) {
    const sanitized = { ...rawMeta };
    if (sanitized.challengerId !== viewerUserId) {
      delete sanitized.challengerMove;
    }
    if (sanitized.opponentId !== viewerUserId) {
      delete sanitized.opponentMove;
    }
    return sanitized;
  }
  return rawMeta;
}

export function aggregateReactions(
  reactions: Array<{ userId: string; emoji: string }>,
  viewerUserId: string,
): ReactionSummaryDTO[] {
  const map = new Map<ReactionEmoji, Set<string>>();
  for (const r of reactions) {
    if (!REACTION_EMOJIS.includes(r.emoji as ReactionEmoji)) continue;
    const key = r.emoji as ReactionEmoji;
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(r.userId);
  }

  const result: ReactionSummaryDTO[] = [];
  for (const emoji of REACTION_EMOJIS) {
    const set = map.get(emoji);
    if (!set || set.size === 0) continue;
    result.push({
      emoji,
      count: set.size,
      userIds: Array.from(set),
      reactedByMe: set.has(viewerUserId),
    });
  }
  return result;
}

export function serializeMessage(
  msg: MessageWithRelations,
  viewerUserId: string,
  pinnedMessageIds: Set<string> = new Set(),
): MessageDTO {
  const attachments: AttachmentDTO[] = msg.isRecalled
    ? []
    : msg.attachments.map((att) => ({
        id: att.id,
        kind: att.kind as AttachmentDTO['kind'],
        fileName: att.fileName,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        url: att.url,
        thumbnailUrl: att.thumbnailUrl,
        width: att.width,
        height: att.height,
        isHd: att.isHd,
        durationSec: att.durationSec,
        waveform: safeParseJson<number[]>(att.waveformJson),
      }));

  const replyTo = msg.replyTo
    ? {
        id: msg.replyTo.id,
        senderId: msg.replyTo.senderId,
        senderName: msg.replyTo.sender.displayName,
        type: msg.replyTo.type as MessageDTO['type'],
        content: msg.replyTo.isRecalled ? 'Tin nhắn đã được thu hồi' : msg.replyTo.content,
        isRecalled: msg.replyTo.isRecalled,
        thumbnailUrl: msg.replyTo.isRecalled
          ? null
          : msg.replyTo.attachments[0]?.thumbnailUrl ?? null,
      }
    : null;

  const parsedMeta = safeParseJson<Record<string, unknown>>(msg.metadataJson);
  const metadata = redactGameMetadata(parsedMeta, viewerUserId);

  return {
    id: msg.id,
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    sender: msg.sender,
    clientTempId: msg.clientTempId,
    type: msg.type as MessageDTO['type'],
    content: msg.isRecalled ? '' : msg.content,
    metadata,
    replyToId: msg.replyToId,
    replyTo,
    status: msg.status as MessageDTO['status'],
    deliveredAt: msg.deliveredAt ? msg.deliveredAt.toISOString() : null,
    seenAt: msg.seenAt ? msg.seenAt.toISOString() : null,
    isEdited: msg.isEdited,
    editedAt: msg.editedAt ? msg.editedAt.toISOString() : null,
    isRecalled: msg.isRecalled,
    recalledAt: msg.recalledAt ? msg.recalledAt.toISOString() : null,
    createdAt: msg.createdAt.toISOString(),
    attachments,
    reactions: msg.isRecalled ? [] : aggregateReactions(msg.reactions, viewerUserId),
    poll: msg.isRecalled || !msg.poll ? null : serializePoll(msg.poll, viewerUserId),
    isPinned: pinnedMessageIds.has(msg.id),
  };
}

export const conversationSummaryInclude = {
  participants: {
    include: {
      user: { select: userPublicSelect },
    },
    orderBy: { joinedAt: 'asc' },
  },
} satisfies Prisma.ConversationInclude;

export type ConversationWithParticipants = Prisma.ConversationGetPayload<{
  include: typeof conversationSummaryInclude;
}>;

export function serializeParticipant(
  p: ConversationWithParticipants['participants'][number],
): ConversationParticipantDTO {
  return {
    id: p.id,
    userId: p.userId,
    role: p.role as ConversationParticipantDTO['role'],
    nickname: p.nickname,
    unreadCount: p.unreadCount,
    lastReadMessageId: p.lastReadMessageId,
    lastReadAt: p.lastReadAt ? p.lastReadAt.toISOString() : null,
    lastDeliveredAt: p.lastDeliveredAt ? p.lastDeliveredAt.toISOString() : null,
    joinedAt: p.joinedAt.toISOString(),
    user: serializeUserPublic(p.user),
  };
}

export function serializeConversationSummary(
  conv: ConversationWithParticipants,
  viewerUserId: string,
): ConversationSummaryDTO {
  const me = conv.participants.find((p) => p.userId === viewerUserId);
  const others = conv.participants.filter((p) => p.userId !== viewerUserId);
  const peer =
    conv.type === 'DIRECT' && others[0] ? serializeUserPublic(others[0].user) : null;

  const orderedForPreview = [...others, ...(me ? [me] : [])].slice(0, 4);

  return {
    id: conv.id,
    type: conv.type as ConversationSummaryDTO['type'],
    name: conv.name,
    avatarUrl: conv.avatarUrl,
    ownerId: conv.ownerId,
    lastMessageId: conv.lastMessageId,
    lastMessagePreview: conv.lastMessagePreview,
    lastMessageType: conv.lastMessageType as ConversationSummaryDTO['lastMessageType'],
    lastSenderId: conv.lastSenderId,
    lastSenderName: conv.lastSenderName,
    lastMessageAt: conv.lastMessageAt.toISOString(),
    unreadCount: me?.unreadCount ?? 0,
    myRole: (me?.role ?? 'MEMBER') as ConversationSummaryDTO['myRole'],
    peer,
    memberCount: conv.participants.length,
    participantsPreview: orderedForPreview.map((p) => ({
      id: p.user.id,
      displayName: p.user.displayName,
      avatarUrl: p.user.avatarUrl,
      isOnline: p.user.isOnline,
    })),
  };
}

export function serializePinnedMessage(
  pin: Prisma.PinnedMessageGetPayload<{
    include: {
      pinnedBy: { select: { displayName: true } };
      message: { include: typeof messageInclude };
    };
  }>,
  viewerUserId: string,
): PinnedMessageDTO {
  return {
    id: pin.id,
    conversationId: pin.conversationId,
    messageId: pin.messageId,
    pinnedById: pin.pinnedById,
    pinnedByName: pin.pinnedBy.displayName,
    createdAt: pin.createdAt.toISOString(),
    message: serializeMessage(pin.message, viewerUserId, new Set([pin.messageId])),
  };
}

export function serializeFriendship(
  f: Prisma.FriendshipGetPayload<{
    include: {
      requester: { select: typeof userPublicSelect };
      recipient: { select: typeof userPublicSelect };
    };
  }>,
  viewerUserId?: string,
): FriendshipDTO {
  const requester = serializeUserPublic(f.requester);
  const recipient = serializeUserPublic(f.recipient);
  const peer =
    viewerUserId === f.requesterId
      ? recipient
      : viewerUserId === f.recipientId
        ? requester
        : undefined;

  return {
    id: f.id,
    status: f.status as FriendshipDTO['status'],
    requesterId: f.requesterId,
    recipientId: f.recipientId,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
    requester,
    recipient,
    peer,
  };
}
