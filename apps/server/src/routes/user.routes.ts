import { Router } from 'express';
import {
  AI_BOT_EMAIL,
  LEGACY_AI_BOT_EMAIL,
  FRIENDSHIP_STATUSES,
  normalizeSearchText,
  type FriendRelationState,
  type UserSearchResult,
} from '@pulsechat/shared';
import { asyncHandler } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { serializeUserPublic, userPublicSelect } from '../lib/serializers';
import { requireAuth } from '../middlewares/auth';

const router = Router();

router.get(
  '/search',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const meId = req.user!.id;

    // Tai tap ung vien va loc khong phan biet dau tieng Viet cho SQLite
    const users = await prisma.user.findMany({
      where: {
        id: { not: meId },
        email: { notIn: [AI_BOT_EMAIL, LEGACY_AI_BOT_EMAIL] },
      },
      select: userPublicSelect,
      orderBy: [{ isOnline: 'desc' }, { displayName: 'asc' }],
      take: 100,
    });

    const normalizedQuery = normalizeSearchText(rawQuery);
    const matched = normalizedQuery
      ? users.filter((u) => {
          const name = normalizeSearchText(u.displayName);
          const email = u.email.toLowerCase();
          const phone = u.phone?.toLowerCase() ?? '';
          return (
            name.includes(normalizedQuery) ||
            email.includes(normalizedQuery) ||
            phone.includes(normalizedQuery)
          );
        })
      : users;

    const friendships = await prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: meId }, { recipientId: meId }],
      },
    });

    const relationMap = new Map<
      string,
      { relationState: FriendRelationState; friendshipId: string }
    >();
    for (const f of friendships) {
      const otherId = f.requesterId === meId ? f.recipientId : f.requesterId;
      if (f.status === FRIENDSHIP_STATUSES.ACCEPTED) {
        relationMap.set(otherId, { relationState: 'FRIEND', friendshipId: f.id });
      } else if (f.status === FRIENDSHIP_STATUSES.PENDING) {
        relationMap.set(otherId, {
          relationState:
            f.requesterId === meId ? 'OUTGOING_PENDING' : 'INCOMING_PENDING',
          friendshipId: f.id,
        });
      }
    }

    const results: UserSearchResult[] = matched.slice(0, 30).map((u) => {
      const rel = relationMap.get(u.id);
      return {
        ...serializeUserPublic(u),
        relationState: rel?.relationState ?? 'NONE',
        friendshipId: rel?.friendshipId ?? null,
      };
    });

    res.json({ success: true, data: { users: results } });
  }),
);

export const userRoutes = router;
