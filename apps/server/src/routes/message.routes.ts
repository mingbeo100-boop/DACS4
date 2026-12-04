import { Router } from 'express';
import {
  aiAskSchema,
  aiChatSchema,
  aiGeneratePollSchema,
  aiMessageAnalyzeSchema,
  createPollSchema,
  editMessageSchema,
  forwardMessageSchema,
  normalizeSearchText,
  pinMessageSchema,
  playRpsSchema,
  rollFunSchema,
  startRpsSchema,
  votePollSchema,
} from '@pulsechat/shared';
import { AppError, asyncHandler, getParam } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { messageInclude, serializeMessage, serializePinnedMessage } from '../lib/serializers';
import { requireAuth } from '../middlewares/auth';
import { requireParticipant } from '../services/conversation.service';
import {
  playRpsChallenge,
  rollDiceOrCoin,
  startRpsChallenge,
  suggestQuickRepliesWithEngine,
  summarizeConversation,
} from '../services/funAi.service';
import { extractRuntimeAiConfig } from '../services/llm.service';
import {
  analyzeMessageWithAi,
  askConversationWithAi,
  generatePollWithAi,
  replyCopilotInConversation,
} from '../services/pulseAi.service';
import {
  createPollMessage,
  deleteMessageForMe,
  editMessageAndBroadcast,
  forwardMessageToConversations,
  getConversationMedia,
  getPaginatedMessages,
  recallMessage,
  setMessagePinned,
  votePollAndBroadcast,
} from '../services/message.service';

export const conversationMessageRoutes = Router({ mergeParams: true });
export const standaloneMessageRoutes = Router();
export const pollRoutes = Router();

conversationMessageRoutes.get(
  '/messages',
  requireAuth,
  asyncHandler(async (req, res) => {
    const conversationId = getParam(req, 'id');
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
    const direction = req.query.direction === 'after' ? 'after' : 'before';
    const aroundMessageId =
      typeof req.query.aroundMessageId === 'string'
        ? req.query.aroundMessageId
        : undefined;
    const limit =
      typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : undefined;

    const result = await getPaginatedMessages({
      conversationId,
      userId: req.user!.id,
      cursor,
      direction,
      aroundMessageId,
      limit: Number.isFinite(limit) ? limit : undefined,
    });

    res.json({ success: true, data: result });
  }),
);

conversationMessageRoutes.get(
  '/messages/search',
  requireAuth,
  asyncHandler(async (req, res) => {
    const conversationId = getParam(req, 'id');
    const userId = req.user!.id;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    await requireParticipant(conversationId, userId);

    if (!q) {
      res.json({ success: true, data: { messages: [] } });
      return;
    }

    const candidates = await prisma.message.findMany({
      where: {
        conversationId,
        isRecalled: false,
        deletions: { none: { userId } },
      },
      include: messageInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 300,
    });

    const normalizedQ = normalizeSearchText(q);

    const matched = candidates
      .filter((m) => {
        const text = normalizeSearchText(m.content);
        const fileMatch = m.attachments.some((a) =>
          normalizeSearchText(a.fileName).includes(normalizedQ),
        );
        return text.includes(normalizedQ) || fileMatch;
      })
      .slice(0, 40);

    res.json({
      success: true,
      data: {
        messages: matched.map((m) => serializeMessage(m, userId)),
      },
    });
  }),
);

conversationMessageRoutes.get(
  '/media',
  requireAuth,
  asyncHandler(async (req, res) => {
    const kind = req.query.kind === 'FILE' ? 'FILE' : 'IMAGE';
    const items = await getConversationMedia({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      kind,
    });

    res.json({ success: true, data: { items } });
  }),
);

conversationMessageRoutes.get(
  '/pins',
  requireAuth,
  asyncHandler(async (req, res) => {
    const conversationId = getParam(req, 'id');
    const userId = req.user!.id;
    await requireParticipant(conversationId, userId);

    const pins = await prisma.pinnedMessage.findMany({
      where: { conversationId },
      include: {
        pinnedBy: { select: { displayName: true } },
        message: { include: messageInclude },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        pins: pins.map((p) => serializePinnedMessage(p, userId)),
      },
    });
  }),
);

conversationMessageRoutes.post(
  '/pins',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { messageId, pinned } = pinMessageSchema.parse(req.body);
    const pinnedItem = await setMessagePinned({
      conversationId: getParam(req, 'id'),
      messageId,
      userId: req.user!.id,
      pinned,
    });

    res.json({ success: true, data: { pinned, pinnedItem } });
  }),
);

conversationMessageRoutes.post(
  '/polls',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = createPollSchema.parse(req.body);
    const message = await createPollMessage({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      question: input.question,
      options: input.options,
      allowMultiple: input.allowMultiple,
    });

    res.status(201).json({ success: true, data: { message } });
  }),
);

conversationMessageRoutes.post(
  '/fun/roll',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { kind } = rollFunSchema.parse(req.body);
    const message = await rollDiceOrCoin({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      kind,
    });
    res.status(201).json({ success: true, data: { message } });
  }),
);

conversationMessageRoutes.post(
  '/fun/rps',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { move } = startRpsSchema.parse(req.body);
    const message = await startRpsChallenge({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      move,
    });
    res.status(201).json({ success: true, data: { message } });
  }),
);

conversationMessageRoutes.post(
  '/ai-summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const summary = await summarizeConversation(
      getParam(req, 'id'),
      req.user!.id,
      extractRuntimeAiConfig(req),
    );
    res.json({ success: true, data: { summary } });
  }),
);

conversationMessageRoutes.get(
  '/ai-suggest',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await suggestQuickRepliesWithEngine(
      getParam(req, 'id'),
      req.user!.id,
      extractRuntimeAiConfig(req),
    );
    res.json({
      success: true,
      data: {
        suggestions: result.suggestions,
        engine: result.engine,
      },
    });
  }),
);

conversationMessageRoutes.post(
  '/ai-chat',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = aiChatSchema.parse(req.body);
    const result = await replyCopilotInConversation({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      prompt: input.prompt,
      replyToId: input.replyToId,
      runtime: extractRuntimeAiConfig(req),
    });
    res.status(201).json({ success: true, data: result });
  }),
);

conversationMessageRoutes.post(
  '/ai-ask',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = aiAskSchema.parse(req.body);
    const result = await askConversationWithAi({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      question: input.question,
      runtime: extractRuntimeAiConfig(req),
    });
    res.json({ success: true, data: { result } });
  }),
);

conversationMessageRoutes.post(
  '/ai-poll',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = aiGeneratePollSchema.parse(req.body);
    const draft = await generatePollWithAi({
      conversationId: getParam(req, 'id'),
      userId: req.user!.id,
      topic: input.topic,
      runtime: extractRuntimeAiConfig(req),
    });
    res.json({ success: true, data: { draft } });
  }),
);

standaloneMessageRoutes.patch(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { content } = editMessageSchema.parse(req.body);
    const message = await editMessageAndBroadcast(
      getParam(req, 'id'),
      req.user!.id,
      content,
    );
    res.json({ success: true, data: { message } });
  }),
);

standaloneMessageRoutes.post(
  '/:id/forward',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { targetConversationIds } = forwardMessageSchema.parse(req.body);
    const messages = await forwardMessageToConversations(
      getParam(req, 'id'),
      req.user!.id,
      targetConversationIds,
    );
    res.status(201).json({ success: true, data: { count: messages.length } });
  }),
);

standaloneMessageRoutes.post(
  '/:id/rps-play',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { move } = playRpsSchema.parse(req.body);
    const message = await playRpsChallenge({
      messageId: getParam(req, 'id'),
      userId: req.user!.id,
      move,
    });
    res.json({ success: true, data: { message } });
  }),
);

standaloneMessageRoutes.post(
  '/:id/recall',
  requireAuth,
  asyncHandler(async (req, res) => {
    const result = await recallMessage(getParam(req, 'id'), req.user!.id);
    res.json({ success: true, data: result });
  }),
);

standaloneMessageRoutes.delete(
  '/:id/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const messageId = getParam(req, 'id');
    await deleteMessageForMe(messageId, req.user!.id);
    res.json({ success: true, data: { deletedMessageId: messageId } });
  }),
);

standaloneMessageRoutes.post(
  '/:id/ai-analyze',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = aiMessageAnalyzeSchema.parse(req.body);
    const insight = await analyzeMessageWithAi({
      messageId: getParam(req, 'id'),
      userId: req.user!.id,
      action: input.action,
      runtime: extractRuntimeAiConfig(req),
    });
    res.json({ success: true, data: { insight } });
  }),
);

standaloneMessageRoutes.get(
  '/:id',
  requireAuth,
  asyncHandler(async () => {
    throw new AppError(404, 'NOT_FOUND', 'Endpoint không tồn tại');
  }),
);

pollRoutes.post(
  '/:pollId/vote',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { optionId } = votePollSchema.parse(req.body);
    const poll = await votePollAndBroadcast({
      pollId: getParam(req, 'pollId'),
      optionId,
      userId: req.user!.id,
    });
    res.json({ success: true, data: { poll } });
  }),
);
