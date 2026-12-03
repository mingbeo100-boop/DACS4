import http from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { initSocketServer } from './socket';

async function bootstrap() {
  await prisma.$connect();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    console.log(
      `[PulseChat Server] Dang chay tai http://localhost:${env.PORT} (${env.NODE_ENV})`,
    );
  });

  const shutdown = async () => {
    console.log('[PulseChat Server] Dang tat may chu...');
    io.close();
    httpServer.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[PulseChat Server] Khoi dong that bai:', err);
  process.exit(1);
});
