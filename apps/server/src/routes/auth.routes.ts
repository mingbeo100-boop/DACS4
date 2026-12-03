import { Router } from 'express';
import bcrypt from 'bcrypt';
import multer from 'multer';
import {
  UPLOAD_LIMITS,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '@pulsechat/shared';
import { AppError, asyncHandler } from '../lib/errors';
import { signAccessToken } from '../lib/jwt';
import { processAvatarImage } from '../lib/media';
import { prisma } from '../lib/prisma';
import { serializeUserPublic, userPublicSelect } from '../lib/serializers';
import { requireAuth } from '../middlewares/auth';
import { authLimiter, uploadLimiter } from '../middlewares/rateLimiter';
import { getOrCreateVaultConversation } from '../services/conversation.service';

const router = Router();
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_LIMITS.MAX_IMAGE_BYTES },
});

router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const phone = input.phone?.trim() ? input.phone.trim() : null;

    const existingEmail = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new AppError(409, 'EMAIL_EXISTS', 'Email này đã được đăng ký');
    }

    if (phone) {
      const existingPhone = await prisma.user.findUnique({
        where: { phone },
        select: { id: true },
      });
      if (existingPhone) {
        throw new AppError(409, 'PHONE_EXISTS', 'Số điện thoại này đã được sử dụng');
      }
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        phone,
        passwordHash,
        displayName: input.displayName,
        bio: 'Sẵn sàng kết nối trên Peek',
      },
      select: userPublicSelect,
    });

    await getOrCreateVaultConversation(user.id);

    const token = signAccessToken({ userId: user.id, email: user.email });
    res.status(201).json({
      success: true,
      data: {
        token,
        user: serializeUserPublic(user),
      },
    });
  }),
);

router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: {
        ...userPublicSelect,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new AppError(
        401,
        'INVALID_CREDENTIALS',
        'Email hoặc mật khẩu không chính xác',
      );
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        401,
        'INVALID_CREDENTIALS',
        'Email hoặc mật khẩu không chính xác',
      );
    }

    await getOrCreateVaultConversation(user.id);

    const { passwordHash: _ignored, ...safeUser } = user;
    const token = signAccessToken({ userId: safeUser.id, email: safeUser.email });
    res.json({
      success: true,
      data: {
        token,
        user: serializeUserPublic(safeUser),
      },
    });
  }),
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user!.id },
      select: userPublicSelect,
    });

    res.json({
      success: true,
      data: { user: serializeUserPublic(user) },
    });
  }),
);

router.patch(
  '/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = updateProfileSchema.parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
      select: userPublicSelect,
    });

    res.json({
      success: true,
      data: { user: serializeUserPublic(updated) },
    });
  }),
);

router.post(
  '/avatar',
  requireAuth,
  uploadLimiter,
  avatarUpload.single('avatar'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'MISSING_FILE', 'Vui lòng chọn ảnh đại diện');
    }

    const avatarUrl = await processAvatarImage(req.file);
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: { avatarUrl },
      select: userPublicSelect,
    });

    res.json({
      success: true,
      data: { user: serializeUserPublic(updated) },
    });
  }),
);

export const authRoutes = router;
