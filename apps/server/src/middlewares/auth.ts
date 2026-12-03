import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors';
import { verifyAccessToken } from '../lib/jwt';
import { prisma } from '../lib/prisma';

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục'));
    return;
  }

  const token = header.slice(7).trim();
  try {
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, displayName: true },
    });

    if (!user) {
      next(new AppError(401, 'USER_NOT_FOUND', 'Phiên đăng nhập không còn tồn tại'));
      return;
    }

    req.user = user;
    next();
  } catch {
    next(new AppError(401, 'INVALID_TOKEN', 'Phiên đăng nhập hết hạn hoặc không hợp lệ'));
  }
}
