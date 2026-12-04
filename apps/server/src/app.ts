import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { ensureUploadDirs } from './lib/media';
import { prisma } from './lib/prisma';
import { errorHandler } from './middlewares/errorHandler';
import { apiLimiter } from './middlewares/rateLimiter';
import { aiRoutes } from './routes/ai.routes';
import { authRoutes } from './routes/auth.routes';
import { conversationRoutes } from './routes/conversation.routes';
import { friendRoutes } from './routes/friend.routes';
import {
  conversationMessageRoutes,
  pollRoutes,
  standaloneMessageRoutes,
} from './routes/message.routes';
import { uploadRoutes } from './routes/upload.routes';
import { userRoutes } from './routes/user.routes';

function resolveWebDistDir(): string | null {
  const explicit = process.env.PEEK_WEB_DIST_DIR?.trim();
  if (explicit && fs.existsSync(path.join(explicit, 'index.html'))) {
    return explicit;
  }
  let dir = __dirname;
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, 'apps', 'web', 'dist');
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function createApp() {
  ensureUploadDirs();

  const app = express();

  const serveWebSpa = process.env.PEEK_SERVE_WEB === '1';

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      ...(serveWebSpa ? { contentSecurityPolicy: false } : {}),
    }),
  );
  app.use(
    cors({
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.use(
    '/uploads',
    express.static(env.UPLOAD_DIR, {
      maxAge: '7d',
      immutable: true,
    }),
  );

  app.get('/api/v1/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'peek-server',
        uptimeSec: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1', apiLimiter);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/friends', friendRoutes);
  app.use('/api/v1/conversations', conversationRoutes);
  app.use('/api/v1/conversations/:id', conversationMessageRoutes);
  app.use('/api/v1/messages', standaloneMessageRoutes);
  app.use('/api/v1/polls', pollRoutes);
  app.use('/api/v1/uploads', uploadRoutes);

  const webDistDir = resolveWebDistDir();
  if (serveWebSpa && webDistDir) {
    const webDistIndex = path.join(webDistDir, 'index.html');
    app.use(express.static(webDistDir));
    app.get(/^(?!\/api\/|\/uploads\/|\/socket\.io\/).*/, (_req, res) => {
      res.sendFile(webDistIndex);
    });
  }

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Không tìm thấy đường dẫn API yêu cầu',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
