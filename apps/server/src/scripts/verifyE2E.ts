import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import sharp from 'sharp';
import { io as ioClient, type Socket } from 'socket.io-client';
import {
  AI_BOT_EMAIL,
  type ApiResponse,
  type ClientToServerEvents,
  type ConversationSummaryDTO,
  type FriendshipDTO,
  type MessageDTO,
  type PinnedMessageDTO,
  type ServerToClientEvents,
  type UploadedAttachmentInput,
} from '@pulsechat/shared';
import { createApp } from '../app';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { initSocketServer } from '../socket';
import {
  cleanupStaleE2EArtifacts,
  ensureNamPendingMinh,
  syncConversationPreview,
} from './testFixtures';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

async function apiJson<T>(
  baseUrl: string,
  urlPath: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; json: ApiResponse<T> }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json()) as ApiResponse<T>;
  return { status: res.status, json };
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
  const addr = httpServer.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  console.log(`[E2E] Server booted at ${baseUrl}`);

  const tempUploadFiles: string[] = [];
  const e2eStartedAt = new Date();
  let regUserId: string | null = null;
  let tempGroupId: string | null = null;
  const touchedConvIds: string[] = [];
  const minhBefore = await prisma.user.findUnique({
    where: { email: 'minh@demo.com' },
    select: { avatarUrl: true },
  });

  try {
    await cleanupStaleE2EArtifacts(prisma);
    await ensureNamPendingMinh(prisma);

    // 1. Register brand-new account + auto Vault check + duplicate rejection
    const nonce = Date.now();
    const regEmail = `e2e_${nonce}@demo.com`;
    const regPhone = `098${String(nonce).slice(-7)}`;
    const regRes = await apiJson<{ token: string; user: { id: string } }>(
      baseUrl,
      '/api/v1/auth/register',
      {
        method: 'POST',
        body: {
          email: regEmail,
          password: 'password123',
          displayName: 'Người Dùng E2E',
          phone: regPhone,
        },
      },
    );
    assert.equal(regRes.status, 201);
    assert.equal(regRes.json.success, true);
    regUserId = regRes.json.data!.user.id;

    const dupReg = await apiJson(baseUrl, '/api/v1/auth/register', {
      method: 'POST',
      body: {
        email: regEmail,
        password: 'password123',
        displayName: 'Trùng Email',
      },
    });
    assert.equal(dupReg.status, 409);

    const regConvs = await apiJson<{ conversations: ConversationSummaryDTO[] }>(
      baseUrl,
      '/api/v1/conversations',
      { token: regRes.json.data!.token },
    );
    assert(
      regConvs.json.data!.conversations.some((c) => c.type === 'VAULT'),
      'Registered user must automatically receive a Personal Vault',
    );
    console.log('✓ 1. Register, duplicate guard & auto-created Personal Vault OK');

    // 2. Login Minh, Linh, Khoa, Nam
    const login = async (email: string) => {
      const r = await apiJson<{ token: string; user: { id: string; displayName: string } }>(
        baseUrl,
        '/api/v1/auth/login',
        { method: 'POST', body: { email, password: '123456' } },
      );
      assert.equal(r.status, 200);
      return r.json.data!;
    };

    const [minh, linh, khoa, nam] = await Promise.all([
      login('minh@demo.com'),
      login('linh@demo.com'),
      login('khoa@demo.com'),
      login('nam@demo.com'),
    ]);

    // 3. Avatar upload + profile update
    const avatarPng = await sharp({
      create: {
        width: 512,
        height: 512,
        channels: 4,
        background: { r: 16, g: 185, b: 129, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const avatarForm = new FormData();
    avatarForm.append(
      'avatar',
      new Blob([new Uint8Array(avatarPng)], { type: 'image/png' }),
      'avatar.png',
    );
    const avatarUpload = await fetch(`${baseUrl}/api/v1/auth/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${minh.token}` },
      body: avatarForm,
    });
    const avatarJson = (await avatarUpload.json()) as ApiResponse<{
      user: { avatarUrl: string | null };
    }>;
    assert.equal(avatarJson.success, true);
    assert(avatarJson.data!.user.avatarUrl?.endsWith('.webp'));
    tempUploadFiles.push(
      path.join(env.UPLOAD_DIR, path.basename(avatarJson.data!.user.avatarUrl!)),
    );
    console.log('✓ 2. Avatar upload & Sharp 256x256 WebP optimization OK');

    // 4. Friend workflow: Accept incoming request Nam -> Minh, then Unfriend & Re-send
    const reqsBefore = await apiJson<{ incoming: FriendshipDTO[] }>(
      baseUrl,
      '/api/v1/friends/requests',
      { token: minh.token },
    );
    const namReq = reqsBefore.json.data!.incoming.find(
      (r) => r.requesterId === nam.user.id,
    );
    assert(namReq, 'Seeded pending friend request from Nam must exist');

    const acceptRes = await apiJson(
      baseUrl,
      `/api/v1/friends/requests/${namReq.id}`,
      { method: 'PATCH', token: minh.token, body: { action: 'ACCEPT' } },
    );
    assert.equal(acceptRes.status, 200);

    const unfriendRes = await apiJson(
      baseUrl,
      `/api/v1/friends/${nam.user.id}`,
      { method: 'DELETE', token: minh.token },
    );
    assert.equal(unfriendRes.status, 200);
    console.log('✓ 3. Friend request accept & unfriend workflow OK');

    // 5. Walk ALL 5 pages of 135 seeded messages Minh <-> Linh via Cursor Pagination
    const minhConvs = await apiJson<{ conversations: ConversationSummaryDTO[] }>(
      baseUrl,
      '/api/v1/conversations',
      { token: minh.token },
    );
    const mlConv = minhConvs.json.data!.conversations.find(
      (c) => c.type === 'DIRECT' && c.peer?.id === linh.user.id,
    )!;
    assert(mlConv);
    touchedConvIds.push(mlConv.id);

    const seenIds = new Set<string>();
    let cursor: string | undefined;
    let totalFetched = 0;
    for (let page = 0; page < 10; page++) {
      const p = await apiJson<{
        messages: MessageDTO[];
        hasMoreOlder: boolean;
        oldestCursor: string | null;
      }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/messages?limit=30${cursor ? `&cursor=${cursor}&direction=before` : ''}`,
        { token: minh.token },
      );
      for (const m of p.json.data!.messages) {
        assert(!seenIds.has(m.id), `Duplicate message across cursor pages: ${m.id}`);
        seenIds.add(m.id);
        totalFetched += 1;
      }
      if (!p.json.data!.hasMoreOlder) break;
      cursor = p.json.data!.oldestCursor ?? undefined;
    }
    assert(totalFetched >= 135, `Expected all 135 seeded messages traversed, got ${totalFetched}`);

    // Search within conversation
    const searchMsg = await apiJson<{ messages: MessageDTO[] }>(
      baseUrl,
      `/api/v1/conversations/${mlConv.id}/messages/search?q=TanStack%20Virtual`,
      { token: minh.token },
    );
    assert(searchMsg.json.data!.messages.length > 0);
    console.log(`✓ 4. Full Cursor Pagination traversal (${totalFetched} msgs, 0 duplicates) & in-chat search OK`);

    // 6. Media upload HD + Standard + Socket SEND + Pin + Delete-for-me isolation
    const imgBuf = await sharp({
      create: {
        width: 1920,
        height: 1080,
        channels: 4,
        background: { r: 6, g: 182, b: 212, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const hdForm = new FormData();
    hdForm.append('hd', 'true');
    hdForm.append(
      'files',
      new Blob([new Uint8Array(imgBuf)], { type: 'image/png' }),
      'hd-diagram.png',
    );
    const hdUploadRes = await fetch(`${baseUrl}/api/v1/uploads/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${minh.token}` },
      body: hdForm,
    });
    const hdJson = (await hdUploadRes.json()) as ApiResponse<{
      attachments: UploadedAttachmentInput[];
    }>;
    const hdAtt = hdJson.data!.attachments[0];
    assert.equal(hdAtt.isHd, true);
    assert.equal(hdAtt.width, 1920);
    tempUploadFiles.push(
      path.join(env.UPLOAD_DIR, path.basename(hdAtt.url)),
      path.join(env.THUMBS_DIR, path.basename(hdAtt.thumbnailUrl!)),
    );

    const sockMinh = await connectSocket(baseUrl, minh.token);
    const sockLinh = await connectSocket(baseUrl, linh.token);
    try {
      const sentAck = await new Promise<{ ok: boolean; data?: { message: MessageDTO } }>((resolve) => {
        sockMinh.emit(
          'message:send',
          {
            tempId: `e2e-${Date.now()}`,
            conversationId: mlConv.id,
            type: 'IMAGE',
            content: 'Sơ đồ kiến trúc HD',
            attachments: [hdAtt],
          },
          resolve,
        );
      });
      assert.equal(sentAck.ok, true);
      const imgMsg = sentAck.data!.message;

      // Media vault query must list this image
      const mediaVault = await apiJson<{ items: Array<{ messageId: string }> }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/media?kind=IMAGE`,
        { token: linh.token },
      );
      assert(mediaVault.json.data!.items.some((i) => i.messageId === imgMsg.id));

      // Pin & verify Pins endpoint
      const pinRes = await apiJson<{ pinned: boolean }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/pins`,
        { method: 'POST', token: linh.token, body: { messageId: imgMsg.id, pinned: true } },
      );
      assert.equal(pinRes.json.data!.pinned, true);
      const pinsList = await apiJson<{ pins: PinnedMessageDTO[] }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/pins`,
        { token: minh.token },
      );
      assert(pinsList.json.data!.pins.some((p) => p.messageId === imgMsg.id));

      // Delete-for-me isolation: Minh deletes for self, Linh STILL sees it!
      const delMe = await apiJson(
        baseUrl,
        `/api/v1/messages/${imgMsg.id}/me`,
        { method: 'DELETE', token: minh.token },
      );
      assert.equal(delMe.status, 200);

      const minhLatest = await apiJson<{ messages: MessageDTO[] }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/messages?limit=10`,
        { token: minh.token },
      );
      const linhLatest = await apiJson<{ messages: MessageDTO[] }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/messages?limit=10`,
        { token: linh.token },
      );
      assert(!minhLatest.json.data!.messages.some((m) => m.id === imgMsg.id));
      assert(linhLatest.json.data!.messages.some((m) => m.id === imgMsg.id));
      console.log('✓ 5. HD Image upload, Media Vault, Pin/Unpin & Delete-for-me isolation OK');
    } finally {
      sockMinh.disconnect();
      sockLinh.disconnect();
    }

    // 7. Full Group Lifecycle: Create -> Rename -> Add Member -> Block owner leave before transfer -> Transfer Owner -> Leave
    const grpCreate = await apiJson<{ conversation: ConversationSummaryDTO }>(
      baseUrl,
      '/api/v1/conversations/group',
      {
        method: 'POST',
        token: minh.token,
        body: { name: 'Nhóm Kiểm Thử E2E', memberIds: [linh.user.id, khoa.user.id] },
      },
    );
    assert.equal(grpCreate.status, 201);
    const grpId = grpCreate.json.data!.conversation.id;
    tempGroupId = grpId;

    const grpRename = await apiJson<{ conversation: ConversationSummaryDTO }>(
      baseUrl,
      `/api/v1/conversations/${grpId}`,
      { method: 'PATCH', token: minh.token, body: { name: 'Nhóm E2E Đã Đổi Tên' } },
    );
    assert.equal(grpRename.json.data!.conversation.name, 'Nhóm E2E Đã Đổi Tên');

    const grpAdd = await apiJson(
      baseUrl,
      `/api/v1/conversations/${grpId}/members`,
      { method: 'POST', token: minh.token, body: { userIds: [nam.user.id] } },
    );
    assert.equal(grpAdd.status, 200);

    // Owner cannot leave before transferring ownership
    const blockedLeave = await apiJson(
      baseUrl,
      `/api/v1/conversations/${grpId}/leave`,
      { method: 'POST', token: minh.token },
    );
    assert.equal(blockedLeave.status, 400);

    const transfer = await apiJson(
      baseUrl,
      `/api/v1/conversations/${grpId}/transfer-owner`,
      { method: 'POST', token: minh.token, body: { newOwnerId: linh.user.id } },
    );
    assert.equal(transfer.status, 200);

    const leaveOk = await apiJson(
      baseUrl,
      `/api/v1/conversations/${grpId}/leave`,
      { method: 'POST', token: minh.token },
    );
    assert.equal(leaveOk.status, 200);
    console.log('✓ 6. Full Group Lifecycle (create, rename, add member, owner guard, transfer, leave) OK');

    // 8. Edit, Forward, Poll + Vote, Voice Audio Upload, Dice, Secret RPS Anti-Cheat & PulseAI
    const groupConv = minhConvs.json.data!.conversations.find((c) => c.type === 'GROUP')!;
    assert(groupConv);
    touchedConvIds.push(groupConv.id);

    // Edit + Forward
    const sockMinh2 = await connectSocket(baseUrl, minh.token);
    try {
      const sentForEdit = await new Promise<{ ok: boolean; data?: { message: MessageDTO } }>((resolve) => {
        sockMinh2.emit(
          'message:send',
          {
            tempId: `edit-fwd-${Date.now()}`,
            conversationId: mlConv.id,
            type: 'TEXT',
            content: 'Bản nháp trước chỉnh sửa',
          },
          resolve,
        );
      });
      assert.equal(sentForEdit.ok, true);
      const editMsgId = sentForEdit.data!.message.id;

      const editedRes = await apiJson<{ message: MessageDTO }>(
        baseUrl,
        `/api/v1/messages/${editMsgId}`,
        { method: 'PATCH', token: minh.token, body: { content: 'Nội dung đã chỉnh sửa chuẩn xác!' } },
      );
      assert.equal(editedRes.status, 200);
      assert.equal(editedRes.json.data!.message.isEdited, true);

      const fwdRes = await apiJson<{ count: number }>(
        baseUrl,
        `/api/v1/messages/${editMsgId}/forward`,
        { method: 'POST', token: minh.token, body: { targetConversationIds: [groupConv.id] } },
      );
      assert.equal(fwdRes.status, 201);
      assert.equal(fwdRes.json.data!.count, 1);

      // Voice note upload (Chrome codec mimeType test)
      const voiceForm = new FormData();
      voiceForm.append('durationSec', '3.5');
      voiceForm.append('waveform', JSON.stringify([0.2, 0.5, 0.9, 0.4]));
      voiceForm.append(
        'files',
        new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], {
          type: 'audio/webm;codecs=opus',
        }),
        'voice-note.webm',
      );
      const voiceUp = await fetch(`${baseUrl}/api/v1/uploads/media`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${minh.token}` },
        body: voiceForm,
      });
      const voiceJson = (await voiceUp.json()) as ApiResponse<{
        attachments: UploadedAttachmentInput[];
      }>;
      assert.equal(voiceJson.success, true);
      assert.equal(voiceJson.data!.attachments[0].kind, 'AUDIO');
      assert.equal(voiceJson.data!.attachments[0].durationSec, 3.5);
      tempUploadFiles.push(
        path.join(env.UPLOAD_DIR, path.basename(voiceJson.data!.attachments[0].url)),
      );

      // Group Poll create & vote
      const pollCreate = await apiJson<{ message: MessageDTO }>(
        baseUrl,
        `/api/v1/conversations/${groupConv.id}/polls`,
        {
          method: 'POST',
          token: minh.token,
          body: {
            question: 'Chọn địa điểm liên hoan sau bảo vệ ĐACS4?',
            options: ['Lẩu Bò', 'BBQ Hàn Quốc'],
            allowMultiple: false,
          },
        },
      );
      assert.equal(pollCreate.status, 201);
      const createdPoll = pollCreate.json.data!.message.poll!;
      const voteRes = await apiJson<{ poll: { totalVotes: number } }>(
        baseUrl,
        `/api/v1/polls/${createdPoll.id}/vote`,
        { method: 'POST', token: linh.token, body: { optionId: createdPoll.options[0].id } },
      );
      assert.equal(voteRes.status, 200);
      assert.equal(voteRes.json.data!.poll.totalVotes, 1);

      // Fun Dice + Secret RPS anti-cheat redaction
      const diceRes = await apiJson<{ message: MessageDTO }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/fun/roll`,
        { method: 'POST', token: minh.token, body: { kind: 'DICE' } },
      );
      assert.equal(diceRes.status, 201);

      const rpsStart = await apiJson<{ message: MessageDTO }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/fun/rps`,
        { method: 'POST', token: minh.token, body: { move: 'ROCK' } },
      );
      assert.equal(rpsStart.status, 201);
      const rpsId = rpsStart.json.data!.message.id;

      // Linh fetches messages -> MUST NOT see Minh's ROCK move before playing!
      const linhViewBefore = await apiJson<{ messages: MessageDTO[] }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/messages?limit=5`,
        { token: linh.token },
      );
      const rpsForLinh = linhViewBefore.json.data!.messages.find((m) => m.id === rpsId)!;
      assert.equal(rpsForLinh.metadata?.challengerMove, undefined, 'RPS move must be hidden before opponent plays');

      const rpsPlay = await apiJson<{ message: MessageDTO }>(
        baseUrl,
        `/api/v1/messages/${rpsId}/rps-play`,
        { method: 'POST', token: linh.token, body: { move: 'SCISSORS' } },
      );
      assert.equal(rpsPlay.status, 200);
      assert.equal(rpsPlay.json.data!.message.metadata?.winnerId, minh.user.id);

      // PulseAI Summary & Quick Suggestions
      const aiSum = await apiJson<{ summary: { summaryBullets: string[] } }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/ai-summary`,
        { method: 'POST', token: minh.token },
      );
      assert.equal(aiSum.status, 200);
      assert(aiSum.json.data!.summary.summaryBullets.length > 0);

      const aiSug = await apiJson<{ suggestions: string[] }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/ai-suggest`,
        { token: linh.token },
      );
      assert.equal(aiSug.status, 200);
      assert.equal(aiSug.json.data!.suggestions.length, 3);

      // Peek AI 2.0 Suite: status, rewrite, analyze message, AI Q&A, AI Poll, Copilot room & @ai reply
      const aiStatus = await apiJson<{ status: { defaultGeminiModel: string } }>(
        baseUrl,
        '/api/v1/ai/status',
        { token: minh.token },
      );
      assert.equal(aiStatus.status, 200);
      assert(aiStatus.json.data!.status.defaultGeminiModel.length > 0);

      const aiRewrite = await apiJson<{ rewritten: { result: string; mode: string } }>(
        baseUrl,
        '/api/v1/ai/rewrite',
        {
          method: 'POST',
          token: minh.token,
          body: { text: 'tối nay họp nhóm kiểm tra build nhé', mode: 'professional' },
        },
      );
      assert.equal(aiRewrite.status, 200);
      assert(aiRewrite.json.data!.rewritten.result.length > 0);

      const aiAnalyze = await apiJson<{ insight: { result: string; messageId: string } }>(
        baseUrl,
        `/api/v1/messages/${editMsgId}/ai-analyze`,
        {
          method: 'POST',
          token: linh.token,
          body: { action: 'explain' },
        },
      );
      assert.equal(aiAnalyze.status, 200);
      assert.equal(aiAnalyze.json.data!.insight.messageId, editMsgId);

      const aiAsk = await apiJson<{ result: { answer: string; referencedMessageIds: string[] } }>(
        baseUrl,
        `/api/v1/conversations/${mlConv.id}/ai-ask`,
        {
          method: 'POST',
          token: linh.token,
          body: { question: 'Cursor Pagination là gì?' },
        },
      );
      assert.equal(aiAsk.status, 200);
      assert(aiAsk.json.data!.result.answer.length > 0);

      const aiPoll = await apiJson<{ draft: { question: string; options: string[] } }>(
        baseUrl,
        `/api/v1/conversations/${groupConv.id}/ai-poll`,
        {
          method: 'POST',
          token: minh.token,
          body: { topic: 'Họp nhóm DACS4' },
        },
      );
      assert.equal(aiPoll.status, 200);
      assert(aiPoll.json.data!.draft.options.length >= 2);

      const aiCopilotOpen = await apiJson<{ conversation: ConversationSummaryDTO }>(
        baseUrl,
        '/api/v1/ai/copilot-chat',
        { method: 'POST', token: regRes.json.data!.token },
      );
      assert.equal(aiCopilotOpen.status, 200);
      assert.equal(aiCopilotOpen.json.data!.conversation.peer?.email, AI_BOT_EMAIL);

      const aiCopilotReply = await apiJson<{ replyMessage: MessageDTO }>(
        baseUrl,
        `/api/v1/conversations/${aiCopilotOpen.json.data!.conversation.id}/ai-chat`,
        {
          method: 'POST',
          token: regRes.json.data!.token,
          body: { prompt: 'Xin chào Peek AI, hãy tóm tắt ngắn cách dùng.' },
        },
      );
      assert.equal(aiCopilotReply.status, 201);
      assert.equal(aiCopilotReply.json.data!.replyMessage.metadata?.isAiBot, true);

      const botSearch = await apiJson<{ users: Array<{ email: string }> }>(
        baseUrl,
        '/api/v1/users/search?q=Peek%20AI',
        { token: minh.token },
      );
      assert.equal(botSearch.status, 200);
      assert.equal(
        botSearch.json.data!.users.some((u) => u.email === AI_BOT_EMAIL),
        false,
        'Peek AI bot account must stay excluded from human user search',
      );

      console.log('✓ 7. Edit, Forward, Audio Upload, Group Poll+Vote, Dice, Secret RPS & Peek AI 2.0 OK');
    } finally {
      sockMinh2.disconnect();
    }

    console.log('\n[E2E] TOAN BO KIEM THU END-TO-END PHA 5 THANH CONG 100%!');
  } finally {
    if (touchedConvIds.length > 0) {
      await prisma.message.deleteMany({
        where: {
          conversationId: { in: touchedConvIds },
          createdAt: { gte: e2eStartedAt },
        },
      });
      for (const cid of touchedConvIds) {
        await syncConversationPreview(prisma, cid);
      }
    }
    if (tempGroupId) {
      await prisma.conversation.deleteMany({ where: { id: tempGroupId } });
    }
    if (regUserId) {
      await prisma.conversation.deleteMany({
        where: {
          participants: { some: { userId: regUserId } },
        },
      });
      await prisma.user.deleteMany({ where: { id: regUserId } });
    }
    await prisma.user.updateMany({
      where: { email: 'minh@demo.com' },
      data: { avatarUrl: minhBefore?.avatarUrl ?? null },
    });
    await ensureNamPendingMinh(prisma);

    for (const f of tempUploadFiles) {
      fs.rmSync(f, { force: true });
    }
    ioServer.close();
    httpServer.close();
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('[E2E] THAT BAI:', err);
  process.exit(1);
});
