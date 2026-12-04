import { Router } from 'express';
import { aiRewriteSchema, aiTestConnectionSchema } from '@pulsechat/shared';
import { asyncHandler } from '../lib/errors';
import { requireAuth } from '../middlewares/auth';
import {
  extractRuntimeAiConfig,
  getAiStatus,
  testAiConnection,
} from '../services/llm.service';
import {
  getOrCreateAiCopilotConversation,
  rewriteTextWithAi,
} from '../services/pulseAi.service';

const router = Router();

router.get(
  '/status',
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json({
      success: true,
      data: { status: getAiStatus() },
    });
  }),
);

router.post(
  '/test',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = aiTestConnectionSchema.parse(req.body);
    const result = await testAiConnection(input);
    res.json({
      success: true,
      data: { result },
    });
  }),
);

router.post(
  '/rewrite',
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = aiRewriteSchema.parse(req.body);
    const rewritten = await rewriteTextWithAi({
      text: input.text,
      mode: input.mode,
      runtime: extractRuntimeAiConfig(req),
    });
    res.json({
      success: true,
      data: { rewritten },
    });
  }),
);

router.post(
  '/copilot-chat',
  requireAuth,
  asyncHandler(async (req, res) => {
    const conversation = await getOrCreateAiCopilotConversation(req.user!.id);
    res.json({
      success: true,
      data: { conversation },
    });
  }),
);

export const aiRoutes = router;
