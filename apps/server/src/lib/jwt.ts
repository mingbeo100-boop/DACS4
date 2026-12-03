import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface JwtPayloadData {
  userId: string;
  email: string;
}

export function signAccessToken(payload: JwtPayloadData): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '7d' });
}

export function verifyAccessToken(token: string): JwtPayloadData {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.userId !== 'string' ||
    typeof decoded.email !== 'string'
  ) {
    throw new Error('Token không hợp lệ');
  }
  return { userId: decoded.userId, email: decoded.email };
}
