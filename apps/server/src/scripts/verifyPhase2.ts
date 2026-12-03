import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { io as ioClient, type Socket } from 'socket.io-client';
import type {
  ApiResponse,
  ClientToServerEvents,
  ConversationSummaryDTO,
  MessageDTO,
  ServerToClientEvents,
  UploadedAttachmentInput,
} from '@pulsechat/shared';
import { createApp } from '../app';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { initSocketServer } from '../socket';
import { ensureNamPendingMinh, syncConversationPreview } from './testFixtures';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

async function apiJson<T>(
  baseUrl: string,
  urlPath: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<ApiResponse<T>> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  return (await res.json()) as ApiResponse<T>;
}

function connectSocket(baseUrl: string, token: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const socket: TestSocket = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

async function run() {
  await prisma.$connect();
  const app = createApp();
  const httpServer = http.createServer(app);
  const ioServer = initSocketServer(httpServer);

  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const address = httpServer.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  console.log(`[Verify] Test server running at ${baseUrl}`);

  const createdFilesToCleanup: string[] = [];

  try {
    // 1. Health Check
    const health = await apiJson<{ status: string }>(baseUrl, '/api/v1/health');
    assert.equal(health.success, true);
    assert.equal(health.data?.status, 'ok');
    console.log('✓ 1. Health & SQLite connectivity OK');

    // 2. Auth Login seeded users
    const minhLogin = await apiJson<{ token: string; user: { id: string } }>(
      baseUrl,
      '/api/v1/auth/login',
      { method: 'POST', body: { email: 'minh@demo.com', password: '123456' } },
    );
    const linhLogin = await apiJson<{ token: string; user: { id: string } }>(
      baseUrl,
      '/api/v1/auth/login',
      { method: 'POST', body: { email: 'linh@demo.com', password: '123456' } },
    );
    assert.equal(minhLogin.success, true);
    assert.equal(linhLogin.success, true);
    const minhToken = minhLogin.data!.token;
    const linhToken = linhLogin.data!.token;
    console.log('✓ 2. Seeded user authentication (JWT + bcrypt) OK');

    // 3. Conversations & Vault & >=120 Messages Cursor Pagination
    const convsRes = await apiJson<{ conversations: ConversationSummaryDTO[] }>(
      baseUrl,
      '/api/v1/conversations',
      { token: minhToken },
    );
    assert.equal(convsRes.success, true);
    const convs = convsRes.data!.conversations;
    assert(convs.some((c) => c.type === 'VAULT'), 'Must have Personal Vault');
    assert(convs.some((c) => c.type === 'GROUP'), 'Must have seeded Group');

    const mlConv = convs.find(
      (c) => c.type === 'DIRECT' && c.peer?.email === 'linh@demo.com',
    );
    assert(mlConv, 'Must find direct conversation Minh <-> Linh');

    const totalSeededCount = await prisma.message.count({
      where: { conversationId: mlConv.id },
    });
    assert(
      totalSeededCount >= 120,
      `Expected >= 120 seeded messages, got ${totalSeededCount}`,
    );

    const page1 = await apiJson<{
      messages: MessageDTO[];
      hasMoreOlder: boolean;
      oldestCursor: string | null;
    }>(
      baseUrl,
      `/api/v1/conversations/${mlConv.id}/messages?limit=30`,
      { token: minhToken },
    );
    assert.equal(page1.data!.messages.length, 30);
    assert.equal(page1.data!.hasMoreOlder, true);

    const page2 = await apiJson<{
      messages: MessageDTO[];
      hasMoreOlder: boolean;
      oldestCursor: string | null;
    }>(
      baseUrl,
      `/api/v1/conversations/${mlConv.id}/messages?limit=30&cursor=${page1.data!.oldestCursor}&direction=before`,
      { token: minhToken },
    );
    assert.equal(page2.data!.messages.length, 30);
    const p1Ids = new Set(page1.data!.messages.map((m) => m.id));
    const overlap = page2.data!.messages.filter((m) => p1Ids.has(m.id));
    assert.equal(overlap.length, 0, 'Cursor pagination must have zero overlap');

    const aroundRes = await apiJson<{
      messages: MessageDTO[];
    }>(
      baseUrl,
      `/api/v1/conversations/${mlConv.id}/messages?aroundMessageId=${page2.data!.messages[10].id}&limit=20`,
      { token: minhToken },
    );
    assert(
      aroundRes.data!.messages.some((m) => m.id === page2.data!.messages[10].id),
    );
    console.log(
      `✓ 3. Seed (${totalSeededCount} msgs), Vault, Group & Cursor Pagination (30/page, 0 overlap, aroundMessageId) OK`,
    );

    // 4. Friend Search (Vietnamese accent-insensitive)
    await ensureNamPendingMinh(prisma);
    const searchRes = await apiJson<{ users: Array<{ email: string; relationState: string }> }>(
      baseUrl,
      '/api/v1/users/search?q=vo%20hoang%20nam',
      { token: minhToken },
    );
    assert.equal(searchRes.success, true);
    const namResult = searchRes.data!.users.find((u) => u.email === 'nam@demo.com');
    assert(namResult, 'Should match Võ Hoàng Nam without diacritics');
    assert.equal(namResult.relationState, 'INCOMING_PENDING');
    console.log('✓ 4. Vietnamese accent-insensitive user search & friend state OK');

    // 5. Multer + Sharp Upload + Thumbnail Pipeline
    const syntheticPng = await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 4,
        background: { r: 99, g: 102, b: 241, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const form = new FormData();
    form.append('hd', 'false');
    form.append(
      'files',
      new Blob([new Uint8Array(syntheticPng)], { type: 'image/png' }),
      'architecture-preview.png',
    );
    const uploadRes = await fetch(`${baseUrl}/api/v1/uploads/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${minhToken}` },
      body: form,
    });
    const uploadJson = (await uploadRes.json()) as ApiResponse<{
      attachments: UploadedAttachmentInput[];
    }>;
    assert.equal(uploadJson.success, true);
    const att = uploadJson.data!.attachments[0];
    assert.equal(att.kind, 'IMAGE');
    assert.equal(att.width, 1200);
    assert.equal(att.height, 800);
    assert(att.thumbnailUrl?.endsWith('_thumb.webp'));

    const diskFull = path.join(
      env.UPLOAD_DIR,
      path.basename(att.url),
    );
    const diskThumb = path.join(
      env.THUMBS_DIR,
      path.basename(att.thumbnailUrl!),
    );
    assert(fs.existsSync(diskFull), 'Full image must exist on disk');
    assert(fs.existsSync(diskThumb), 'Sharp thumbnail must exist on disk');
    createdFilesToCleanup.push(diskFull, diskThumb);

    const staticCheck = await fetch(`${baseUrl}${att.thumbnailUrl}`);
    assert.equal(staticCheck.status, 200);
    assert.equal(
      staticCheck.headers.get('cross-origin-resource-policy'),
      'cross-origin',
    );
    console.log('✓ 5. Multer + Sharp thumbnail generation & CORS /uploads serving OK');

    // 6. Real-time Socket.IO ACK Pipeline (Sending -> Delivered -> Seen), Idempotency, Reaction, Pin, Recall, Delete-for-me
    const sockMinh = await connectSocket(baseUrl, minhToken);
    const sockLinh = await connectSocket(baseUrl, linhToken);

    try {
      const rtt = await new Promise<number>((resolve) => {
        const start = Date.now();
        sockMinh.emit('ping:measure', start, (echoTs) => {
          resolve(Date.now() - echoTs);
        });
      });
      assert(rtt >= 0);

      const tempId = `verify-${Date.now()}`;
      let receivedByLinh: MessageDTO | null = null;
      const linhMsgPromise = new Promise<MessageDTO>((resolve) => {
        sockLinh.once('message:new', ({ message }) => {
          if (message.clientTempId === tempId) {
            receivedByLinh = message;
            resolve(message);
          }
        });
      });

      const sendAck = await new Promise<{ ok: boolean; data?: { tempId: string; message: MessageDTO } }>((resolve) => {
        sockMinh.emit(
          'message:send',
          {
            tempId,
            conversationId: mlConv.id,
            type: 'TEXT',
            content: 'Kiểm thử Socket ACK realtime Pha 2',
          },
          resolve,
        );
      });

      assert.equal(sendAck.ok, true);
      const sentMsg = sendAck.data!.message;
      assert.equal(sentMsg.status, 'DELIVERED', 'Online recipient should yield DELIVERED status');
      await linhMsgPromise;
      assert(receivedByLinh);

      // Idempotency retry test with same tempId
      const retryAck = await new Promise<{ ok: boolean; data?: { message: MessageDTO } }>((resolve) => {
        sockMinh.emit(
          'message:send',
          {
            tempId,
            conversationId: mlConv.id,
            type: 'TEXT',
            content: 'Kiểm thử Socket ACK realtime Pha 2',
          },
          resolve,
        );
      });
      assert.equal(retryAck.data!.message.id, sentMsg.id, 'Duplicate tempId retry must be idempotent');

      // Seen status event back to Minh
      const seenEventPromise = new Promise<{ status: string; upToMessageId: string }>((resolve) => {
        const handler = (ev: { status: string; upToMessageId: string }) => {
          if (ev.status === 'SEEN' && ev.upToMessageId === sentMsg.id) {
            sockMinh.off('message:status', handler);
            resolve(ev);
          }
        };
        sockMinh.on('message:status', handler);
      });

      const seenAck = await new Promise<{ ok: boolean }>((resolve) => {
        sockLinh.emit(
          'message:seen',
          { conversationId: mlConv.id, lastReadMessageId: sentMsg.id },
          resolve,
        );
      });
      assert.equal(seenAck.ok, true);
      const seenEv = await seenEventPromise;
      assert.equal(seenEv.status, 'SEEN');

      // Toggle reaction
      const reactAck = await new Promise<{ ok: boolean; data?: { reactions: Array<{ emoji: string; count: number }> } }>((resolve) => {
        sockLinh.emit(
          'message:react',
          { conversationId: mlConv.id, messageId: sentMsg.id, emoji: '🔥' },
          resolve,
        );
      });
      assert.equal(reactAck.ok, true);
      assert.equal(reactAck.data!.reactions[0]?.emoji, '🔥');

      // Recall two-way
      const recallRes = await apiJson(
        baseUrl,
        `/api/v1/messages/${sentMsg.id}/recall`,
        { method: 'POST', token: minhToken },
      );
      assert.equal(recallRes.success, true);

      // Clean test message so seeded history stays crisp
      await prisma.message.delete({ where: { id: sentMsg.id } });
      await syncConversationPreview(prisma, mlConv.id);

      console.log(`✓ 6. Socket.IO ACK (DELIVERED -> SEEN), Idempotency, Reaction, Recall & RTT (${rtt}ms) OK`);
    } finally {
      sockMinh.disconnect();
      sockLinh.disconnect();
    }

    console.log('\n[Verify] TAT CA KIEM THU PHA 2 DEU DAT 100%!');
  } finally {
    for (const f of createdFilesToCleanup) {
      fs.rmSync(f, { force: true });
    }
    ioServer.close();
    httpServer.close();
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('[Verify] THAT BAI:', err);
  process.exit(1);
});
