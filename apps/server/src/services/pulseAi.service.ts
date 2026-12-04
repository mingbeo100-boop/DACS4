import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import {
  AI_BOT_EMAIL,
  LEGACY_AI_BOT_EMAIL,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  normalizeSearchText,
  type AiAskResultDTO,
  type AiChatResultDTO,
  type AiEngineInfo,
  type AiGeneratedPollDTO,
  type AiMessageAction,
  type AiMessageInsightDTO,
  type AiRewriteMode,
  type AiRewriteResultDTO,
  type AiSentimentDTO,
  type AiSummaryDTO,
  type ConversationSummaryDTO,
  type MessageDTO,
} from '@pulsechat/shared';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  conversationSummaryInclude,
  messageInclude,
  serializeConversationSummary,
  serializeMessage,
} from '../lib/serializers';
import {
  buildDirectKey,
  emitConversationSummaries,
  requireParticipant,
} from './conversation.service';
import {
  callLiveLlmJson,
  callLiveLlmText,
  type RuntimeAiConfig,
} from './llm.service';
import { presenceService } from './presence.service';

const LOCAL_ENGINE: AiEngineInfo = {
  provider: 'local',
  model: 'peek-local-heuristic',
  isLiveLlm: false,
};

const STOP_WORDS = new Set([
  'của', 'và', 'là', 'có', 'không', 'được', 'cho', 'với', 'này', 'đó', 'một',
  'những', 'các', 'để', 'trong', 'từ', 'khi', 'như', 'về', 'thì', 'mà', 'cũng',
  'rồi', 'đã', 'đang', 'sẽ', 'nhé', 'nha', 'ơi', 'ạ', 'mình', 'tớ', 'cậu', 'bạn',
  'em', 'anh', 'chị', 'vậy', 'nên', 'vì', 'nếu', 'hay', 'hoặc', 'gì', 'sao', 'đâu',
]);

interface TranscriptEntry {
  id: string;
  senderId: string;
  senderName: string;
  type: string;
  content: string;
  createdAt: Date;
  attachments: Array<{ kind: string; fileName: string }>;
}

let cachedBotUserId: string | null = null;

export async function getOrCreateAiBotUser() {
  if (cachedBotUserId) {
    const existing = await prisma.user.findUnique({ where: { id: cachedBotUserId } });
    if (existing) return existing;
    cachedBotUserId = null;
  }

  let bot = await prisma.user.findUnique({ where: { email: AI_BOT_EMAIL } });
  if (!bot) {
    const legacyBot = await prisma.user.findUnique({
      where: { email: LEGACY_AI_BOT_EMAIL },
    });
    if (legacyBot) {
      bot = await prisma.user.update({
        where: { id: legacyBot.id },
        data: {
          email: AI_BOT_EMAIL,
          displayName: 'Peek AI Copilot',
          bio: 'Trợ lý Peek AI thời gian thực hỗ trợ Gemini & OpenAI',
          isOnline: true,
        },
      });
    } else {
      const randomPass = await bcrypt.hash(crypto.randomUUID(), 8);
      bot = await prisma.user.create({
        data: {
          email: AI_BOT_EMAIL,
          displayName: 'Peek AI Copilot',
          bio: 'Trợ lý Peek AI thời gian thực hỗ trợ Gemini & OpenAI',
          passwordHash: randomPass,
          isOnline: true,
        },
      });
    }
  } else if (!bot.isOnline || bot.displayName !== 'Peek AI Copilot') {
    bot = await prisma.user.update({
      where: { id: bot.id },
      data: {
        isOnline: true,
        displayName: 'Peek AI Copilot',
      },
    });
  }

  cachedBotUserId = bot.id;
  return bot;
}

export async function getOrCreateAiCopilotConversation(
  userId: string,
): Promise<ConversationSummaryDTO> {
  const bot = await getOrCreateAiBotUser();
  const directKey = buildDirectKey(userId, bot.id);

  let existing = await prisma.conversation.findUnique({
    where: { directKey },
    include: conversationSummaryInclude,
  });

  if (existing) {
    return serializeConversationSummary(existing, userId);
  }

  const welcomeText = [
    'Xin chào! Mình là **Peek AI Copilot**.',
    '',
    '- Bạn có thể chat trực tiếp mọi câu hỏi tại đây (viết code, giải thích tài liệu, lên kế hoạch, dịch thuật...).',
    '- Trong bất kỳ cuộc trò chuyện nhóm hoặc bạn bè nào khác, chỉ cần gõ **`@ai <câu hỏi>`** để gọi mình vào hỗ trợ theo ngữ cảnh đoạn chat.',
    '- Vào **Cài đặt → Peek AI & LLM** để dán **Gemini API Key** hoặc **OpenAI API Key** cho phản hồi LLM thực thụ.',
  ].join('\n');

  const now = new Date();
  const created = await prisma.$transaction(async (tx) => {
    const conv = await tx.conversation.create({
      data: {
        type: 'DIRECT',
        directKey,
        participants: {
          create: [
            { userId, role: 'MEMBER' },
            { userId: bot.id, role: 'MEMBER' },
          ],
        },
      },
    });

    const msg = await tx.message.create({
      data: {
        conversationId: conv.id,
        senderId: bot.id,
        type: MESSAGE_TYPES.TEXT,
        content: welcomeText,
        metadataJson: JSON.stringify({
          isAiBot: true,
          aiProvider: 'local',
          aiModel: 'onboarding',
        }),
        status: MESSAGE_STATUSES.SEEN,
        deliveredAt: now,
        seenAt: now,
      },
    });

    await tx.conversation.update({
      where: { id: conv.id },
      data: {
        lastMessageId: msg.id,
        lastMessagePreview: 'Xin chào! Mình là Peek AI Copilot.',
        lastMessageType: MESSAGE_TYPES.TEXT,
        lastSenderId: bot.id,
        lastSenderName: bot.displayName,
        lastMessageAt: msg.createdAt,
      },
    });

    return tx.conversation.findUniqueOrThrow({
      where: { id: conv.id },
      include: conversationSummaryInclude,
    });
  });

  return serializeConversationSummary(created, userId);
}

async function fetchRecentTranscript(
  conversationId: string,
  userId: string,
  limit = 50,
): Promise<TranscriptEntry[]> {
  await requireParticipant(conversationId, userId);
  const rows = await prisma.message.findMany({
    where: {
      conversationId,
      isRecalled: false,
      deletions: { none: { userId } },
    },
    include: {
      sender: { select: { displayName: true } },
      attachments: { select: { kind: true, fileName: true } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });

  return [...rows].reverse().map((m) => ({
    id: m.id,
    senderId: m.senderId,
    senderName: m.sender.displayName,
    type: m.type,
    content: m.content.trim(),
    createdAt: m.createdAt,
    attachments: m.attachments,
  }));
}

function formatTranscriptForPrompt(entries: TranscriptEntry[], withIds = false): string {
  return entries
    .map((e) => {
      const hhmm = e.createdAt.toISOString().slice(11, 16);
      const attachNote =
        e.attachments.length > 0
          ? ` [${e.attachments.map((a) => `${a.kind}:${a.fileName}`).join(', ')}]`
          : '';
      const body = e.content || attachNote || `[${e.type}]`;
      return withIds
        ? `[id=${e.id} | ${hhmm}] ${e.senderName}: ${body.slice(0, 320)}`
        : `[${hhmm}] ${e.senderName}: ${body.slice(0, 320)}`;
    })
    .join('\n');
}

function computeLocalSentiment(entries: TranscriptEntry[]): AiSentimentDTO {
  const positiveRe = /\b(tốt|tuyệt|đỉnh|ổn|mượt|nhất trí|okie|cảm ơn|thanks|chuẩn|xịn|vui|thành công)\b/i;
  const urgentRe = /\b(lỗi|bug|gấp|deadline|kẹt|chậm|hỏng|fail|nguy|cảnh báo|thiếu)\b/i;

  let pos = 0;
  let neg = 0;
  for (const e of entries) {
    if (positiveRe.test(e.content)) pos += 1;
    if (urgentRe.test(e.content)) neg += 1;
  }

  if (neg > pos + 1) {
    return {
      label: 'Cần chú ý',
      score: Math.max(45, 72 - neg * 4),
      note: 'Có một số trao đổi liên quan tới lỗi kỹ thuật hoặc tiến độ gấp.',
    };
  }
  if (pos >= 3) {
    return {
      label: 'Tích cực',
      score: Math.min(96, 80 + pos * 2),
      note: 'Không khí trao đổi sôi nổi, hợp tác và đồng thuận cao.',
    };
  }
  if (entries.length >= 6) {
    return {
      label: 'Tập trung',
      score: 78,
      note: 'Nhịp trao đổi bám sát chủ đề công việc và thảo luận trực tiếp.',
    };
  }
  return {
    label: 'Hài hòa',
    score: 82,
    note: 'Cuộc trò chuyện đang diễn ra nhẹ nhàng, rõ ràng.',
  };
}

function buildLocalSummary(entries: TranscriptEntry[]): AiSummaryDTO {
  const speakerCounts = new Map<string, number>();
  const wordFreq = new Map<string, number>();
  const questions: string[] = [];
  const actions: string[] = [];
  let imageCount = 0;
  let fileCount = 0;
  let audioCount = 0;

  for (const m of entries) {
    speakerCounts.set(m.senderName, (speakerCounts.get(m.senderName) ?? 0) + 1);
    for (const att of m.attachments) {
      if (att.kind === 'IMAGE') imageCount += 1;
      else if (att.kind === 'AUDIO') audioCount += 1;
      else fileCount += 1;
    }
    if (m.type !== MESSAGE_TYPES.TEXT || !m.content) continue;

    if (m.content.includes('?') && questions.length < 3) {
      questions.push(`${m.senderName}: "${m.content.slice(0, 95)}"`);
    }
    if (
      /\b(nhớ|cần|chốt|hẹn|nộp|kiểm tra|test|review|deadline|làm|fix)\b/i.test(
        m.content,
      ) &&
      actions.length < 4
    ) {
      actions.push(`${m.senderName}: ${m.content.slice(0, 105)}`);
    }

    const tokens = m.content
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

    for (const tk of tokens) {
      wordFreq.set(tk, (wordFreq.get(tk) ?? 0) + 1);
    }
  }

  const topSpeakers = Array.from(speakerCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, cnt]) => `${name} (${cnt} tin)`)
    .join(', ');

  const topKeywords = Array.from(wordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word]) => word);

  const summaryBullets: string[] = [];
  if (entries.length === 0) {
    summaryBullets.push('Cuộc trò chuyện chưa có đủ dữ liệu để tóm tắt.');
  } else {
    summaryBullets.push(
      `Đã phân tích ${entries.length} tin nhắn gần nhất; thành viên tương tác nổi bật: ${topSpeakers || '—'}.`,
    );
    if (imageCount + fileCount + audioCount > 0) {
      summaryBullets.push(
        `Đã chia sẻ ${imageCount} hình ảnh, ${fileCount} tệp tài liệu và ${audioCount} tin nhắn thoại.`,
      );
    }
    if (questions.length > 0) {
      summaryBullets.push(`Câu hỏi nổi bật: ${questions[0]}`);
    }
    const latestMeaningful = [...entries]
      .reverse()
      .find((m) => m.type === MESSAGE_TYPES.TEXT && m.content.length > 8);
    if (latestMeaningful) {
      summaryBullets.push(
        `Diễn biến mới nhất (${latestMeaningful.senderName}): "${latestMeaningful.content.slice(0, 100)}"`,
      );
    }
  }

  return {
    messageCountAnalyzed: entries.length,
    summaryBullets,
    topKeywords,
    actionItems: actions,
    sentiment: computeLocalSentiment(entries),
    engine: LOCAL_ENGINE,
    generatedAt: new Date().toISOString(),
  };
}

export async function summarizeConversationWithAi(
  conversationId: string,
  userId: string,
  runtime?: RuntimeAiConfig,
): Promise<AiSummaryDTO> {
  const entries = await fetchRecentTranscript(conversationId, userId, 60);
  const local = buildLocalSummary(entries);
  if (entries.length === 0) return local;

  const transcript = formatTranscriptForPrompt(entries);
  const llmRes = await callLiveLlmJson<{
    summaryBullets?: string[];
    actionItems?: string[];
    topKeywords?: string[];
    sentiment?: { label?: string; score?: number; note?: string };
  }>({
    runtime,
    system: [
      'Bạn là Peek AI, trợ lý phân tích hội thoại tiếng Việt cực kỳ súc tích và chính xác.',
      'Hãy trả về JSON hợp lệ với các field:',
      '- summaryBullets: mảng 3-4 gạch đầu dòng tiếng Việt tóm tắt mạch nội dung chính.',
      '- actionItems: mảng 0-4 đầu việc/quyết định cần làm nếu có.',
      '- topKeywords: mảng tối đa 6 từ khóa ngắn (1-2 từ, không chứa #).',
      '- sentiment: { label: "Tích cực" | "Hài hòa" | "Tập trung" | "Cần chú ý", score: 0..100, note: 1 câu ngắn }.',
    ].join('\n'),
    prompt: `Hãy tóm tắt đoạn hội thoại sau (${entries.length} tin nhắn):\n\n${transcript}`,
    temperature: 0.3,
    maxTokens: 900,
  });

  if (!llmRes) return local;

  const allowedLabels = new Set(['Tích cực', 'Hài hòa', 'Tập trung', 'Cần chú ý']);
  const d = llmRes.data;
  const bullets = Array.isArray(d.summaryBullets)
    ? d.summaryBullets.filter((x) => typeof x === 'string' && x.trim()).slice(0, 5)
    : [];

  return {
    messageCountAnalyzed: entries.length,
    summaryBullets: bullets.length > 0 ? bullets : local.summaryBullets,
    actionItems: Array.isArray(d.actionItems)
      ? d.actionItems.filter((x) => typeof x === 'string' && x.trim()).slice(0, 5)
      : local.actionItems,
    topKeywords: Array.isArray(d.topKeywords)
      ? d.topKeywords
          .filter((x) => typeof x === 'string' && x.trim())
          .map((x) => x.replace(/^#/, '').trim())
          .slice(0, 6)
      : local.topKeywords,
    sentiment:
      d.sentiment && typeof d.sentiment.note === 'string'
        ? {
            label: allowedLabels.has(d.sentiment.label || '')
              ? (d.sentiment.label as AiSentimentDTO['label'])
              : local.sentiment!.label,
            score:
              typeof d.sentiment.score === 'number'
                ? Math.min(100, Math.max(0, Math.round(d.sentiment.score)))
                : local.sentiment!.score,
            note: d.sentiment.note.slice(0, 140),
          }
        : local.sentiment,
    engine: llmRes.engine,
    generatedAt: new Date().toISOString(),
  };
}

function buildLocalQuickReplies(
  entries: TranscriptEntry[],
  userId: string,
): string[] {
  const lastIncoming =
    [...entries].reverse().find((m) => m.senderId !== userId) ?? entries[entries.length - 1];
  if (!lastIncoming) {
    return [
      'Chào bạn, hôm nay tiến độ thế nào rồi?',
      'Rất vui được kết nối trên Peek! ✨',
      'Khi nào rảnh trao đổi chút nhé 👍',
    ];
  }

  const txt = lastIncoming.content.toLowerCase();
  if (lastIncoming.type === MESSAGE_TYPES.IMAGE) {
    return [
      'Ảnh nét quá, mình nhận được rồi nhé! 👌',
      'Để mình xem chi tiết ảnh này ngay 🔍',
      'Chuẩn bài luôn, cảm ơn bạn 🔥',
    ];
  }
  if (lastIncoming.type === MESSAGE_TYPES.AUDIO) {
    return [
      'Mình vừa nghe tin nhắn thoại rồi nha 🎧',
      'Okie bạn, nhất trí luôn! 👍',
      'Chờ mình xíu mình ghi âm lại nhé 🎙️',
    ];
  }
  if (lastIncoming.type === MESSAGE_TYPES.FILE) {
    return [
      'Mình đã tải tệp về để kiểm tra rồi 📄',
      'Cảm ơn đã gửi tài liệu nhé! ✅',
      'File chuẩn rồi đó bạn 👍',
    ];
  }
  if (txt.includes('```') || txt.includes('code') || txt.includes('bug') || txt.includes('lỗi')) {
    return [
      'Để mình review đoạn code này xem sao 💻',
      'Bạn thử kiểm tra lại log xem có báo dòng nào không?',
      'Đoạn logic này hợp lý rồi đó! ✅',
    ];
  }
  if (txt.includes('họp') || txt.includes('lịch') || txt.includes('mấy giờ') || txt.includes('khi nào')) {
    return [
      'Mình rảnh lúc 20h tối nay nhé! ⏰',
      'Chốt giờ đó luôn cho gọn bạn ơi 👍',
      'Tạo bình chọn nhóm để mọi người tick lịch nha 🗳️',
    ];
  }
  if (txt.includes('cảm ơn') || txt.includes('thanks') || txt.includes('tuyệt')) {
    return [
      'Không có chi đâu nè! ✨',
      'Cùng nhau hoàn thành xuất sắc nha 🚀',
      'Chúc bạn một ngày năng suất 💯',
    ];
  }
  if (txt.includes('?')) {
    return [
      'Đúng rồi bạn ơi! 👍',
      'Chờ mình 2 phút kiểm tra lại rồi báo ngay nhé ⏳',
      'Mình thấy phương án đó khả thi nhất đó 🔥',
    ];
  }
  return [
    'Okie bạn nhé! 👍',
    'Nhất trí luôn, triển khai ngay thôi 🚀',
    'Chuẩn quá, thả tim cái nè ❤️',
  ];
}

export async function suggestQuickRepliesWithAi(
  conversationId: string,
  userId: string,
  runtime?: RuntimeAiConfig,
): Promise<{ suggestions: string[]; engine: AiEngineInfo }> {
  const entries = await fetchRecentTranscript(conversationId, userId, 10);
  const local = buildLocalQuickReplies(entries, userId);

  if (entries.length === 0) {
    return { suggestions: local, engine: LOCAL_ENGINE };
  }

  try {
    const transcript = formatTranscriptForPrompt(entries);
    const llmRes = await callLiveLlmJson<{ suggestions?: string[] }>({
      runtime,
      system:
        'Bạn gợi ý 3 câu trả lời nhanh tự nhiên bằng tiếng Việt (ngắn dưới 15 từ mỗi câu, có thể kèm 1 emoji hợp lý). Trả về JSON: { "suggestions": ["...", "...", "..."] }.',
      prompt: `Dựa trên ngữ cảnh chat sau, gợi ý 3 câu trả lời tiếp theo phù hợp nhất:\n\n${transcript}`,
      temperature: 0.65,
      maxTokens: 280,
    });

    if (llmRes && Array.isArray(llmRes.data.suggestions)) {
      const cleaned = llmRes.data.suggestions
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 120));

      if (cleaned.length > 0) {
        while (cleaned.length < 3) {
          cleaned.push(local[cleaned.length % local.length]);
        }
        return {
          suggestions: cleaned.slice(0, 3),
          engine: llmRes.engine,
        };
      }
    }
  } catch (err) {
    // Khong lam ngat luong goi y nhanh neu key nguoi dung tam thoi bi loi
    if (runtime?.apiKey) {
      throw err;
    }
  }

  return { suggestions: local, engine: LOCAL_ENGINE };
}

const REWRITE_MODE_PROMPTS: Record<AiRewriteMode, string> = {
  polish: 'Chỉnh sửa câu chữ mượt mà, tự nhiên và rõ ý hơn bằng tiếng Việt, giữ nguyên ý định gốc.',
  concise: 'Rút gọn thật súc tích, bỏ từ thừa nhưng giữ đủ ý chính.',
  friendly: 'Viết lại theo giọng điệu thân thiện, gần gũi, ấm áp (có thể thêm 1 emoji nhẹ nếu phù hợp).',
  professional: 'Viết lại theo văn phong lịch sự, chuyên nghiệp phù hợp trao đổi công việc/đồ án.',
  fix_grammar: 'Chỉ sửa lỗi chính tả, dấu câu và ngữ pháp, giữ nguyên phong cách người viết.',
  translate_en: 'Translate accurately into natural, fluent English preserving tone and markdown/code if present.',
  translate_vi: 'Dịch chính xác sang tiếng Việt tự nhiên, giữ nguyên thuật ngữ kỹ thuật hoặc code block nếu có.',
  expand: 'Mở rộng nội dung chi tiết, mạch lạc và đầy đủ ý hơn để người đọc dễ hiểu ngay.',
};

function buildLocalRewriteFallback(text: string, mode: AiRewriteMode): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const capitalized = clean ? clean[0].toUpperCase() + clean.slice(1) : clean;

  switch (mode) {
    case 'fix_grammar':
      return /[.!?…]$/.test(capitalized) ? capitalized : `${capitalized}.`;
    case 'concise':
      return capitalized.length > 110 ? `${capitalized.slice(0, 107).trim()}...` : capitalized;
    case 'friendly':
      return `${capitalized} nhé bạn ơi ✨`;
    case 'professional':
      return `Chào bạn, ${clean[0].toLowerCase() + clean.slice(1)}. Nhờ bạn xem qua và phản hồi giúp mình nhé, cảm ơn bạn!`;
    case 'expand':
      return `${capitalized}. Mình gửi thêm thông tin để cả nhóm dễ nắm bối cảnh và trao đổi nhanh hơn nhé.`;
    case 'translate_en':
      return `${capitalized}\n\n[Gợi ý: Nhập Gemini/OpenAI Key trong Cài đặt → Peek AI & LLM để dịch Anh-Việt chính xác mọi câu chữ]`;
    case 'translate_vi':
      return `${capitalized}\n\n[Gợi ý: Nhập Gemini/OpenAI Key trong Cài đặt → Peek AI & LLM để dịch Việt hóa tự nhiên]`;
    case 'polish':
    default:
      return /[.!?…]$/.test(capitalized) ? capitalized : `${capitalized} nhé!`;
  }
}

export async function rewriteTextWithAi(params: {
  text: string;
  mode: AiRewriteMode;
  runtime?: RuntimeAiConfig;
}): Promise<AiRewriteResultDTO> {
  const trimmed = params.text.trim();
  const llmRes = await callLiveLlmText({
    runtime: params.runtime,
    system: [
      'Bạn là trợ lý biên tập tin nhắn chat.',
      REWRITE_MODE_PROMPTS[params.mode],
      'CHỈ trả về đúng đoạn văn bản đã chỉnh sửa/dịch, không giải thích thêm, không bọc dấu ngoặc kép thừa.',
    ].join(' '),
    prompt: trimmed,
    temperature: 0.4,
    maxTokens: 700,
  });

  if (llmRes) {
    return {
      result: llmRes.text,
      mode: params.mode,
      engine: llmRes.engine,
    };
  }

  return {
    result: buildLocalRewriteFallback(trimmed, params.mode),
    mode: params.mode,
    engine: LOCAL_ENGINE,
  };
}

const MESSAGE_ACTION_PROMPTS: Record<AiMessageAction, string> = {
  translate_vi:
    'Dịch chính xác tin nhắn sau sang tiếng Việt tự nhiên. Trả về JSON { "result": "...", "bullets": [] }.',
  translate_en:
    'Translate the message accurately into clear English. Return JSON { "result": "...", "bullets": [] }.',
  explain:
    'Giải thích ngắn gọn, dễ hiểu ý nghĩa hoặc đoạn code trong tin nhắn này bằng tiếng Việt. Trả về JSON { "result": "1 đoạn tóm tắt ngắn", "bullets": ["ý 1", "ý 2"] }.',
  extract_tasks:
    'Trích xuất các đầu việc (action items), mốc thời gian hoặc checklist cần làm từ tin nhắn này. Trả về JSON { "result": "Tổng quan ngắn", "bullets": ["việc 1", "việc 2"] }.',
};

export async function analyzeMessageWithAi(params: {
  messageId: string;
  userId: string;
  action: AiMessageAction;
  runtime?: RuntimeAiConfig;
}): Promise<AiMessageInsightDTO> {
  const msg = await prisma.message.findUnique({
    where: { id: params.messageId },
    include: { sender: { select: { displayName: true } } },
  });

  if (!msg) {
    throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Không tìm thấy tin nhắn');
  }
  await requireParticipant(msg.conversationId, params.userId);

  if (msg.isRecalled || !msg.content.trim()) {
    throw new AppError(400, 'EMPTY_MESSAGE', 'Tin nhắn này không có nội dung văn bản để AI phân tích');
  }

  const llmRes = await callLiveLlmJson<{ result?: string; bullets?: string[] }>({
    runtime: params.runtime,
    system: MESSAGE_ACTION_PROMPTS[params.action],
    prompt: `Người gửi (${msg.sender.displayName}):\n${msg.content}`,
    temperature: 0.25,
    maxTokens: 650,
  });

  if (llmRes?.data.result) {
    return {
      messageId: msg.id,
      action: params.action,
      result: llmRes.data.result.trim(),
      bullets: Array.isArray(llmRes.data.bullets)
        ? llmRes.data.bullets.filter((b) => typeof b === 'string' && b.trim()).slice(0, 5)
        : undefined,
      engine: llmRes.engine,
    };
  }

  // Fallback cuc bo neu chua nhap Gemini/OpenAI Key
  const sentences = msg.content
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (params.action === 'extract_tasks') {
    const tasks = sentences.filter((s) =>
      /\b(cần|nhớ|làm|fix|kiểm tra|test|nộp|hẹn|chốt|gửi|tạo)\b/i.test(s),
    );
    return {
      messageId: msg.id,
      action: params.action,
      result:
        tasks.length > 0
          ? `Tìm thấy ${tasks.length} đầu việc gợi ý từ tin nhắn của ${msg.sender.displayName}:`
          : 'Không phát hiện đầu việc rõ ràng bằng từ khóa (nhập Gemini/OpenAI Key để AI suy luận ngữ nghĩa sâu hơn).',
      bullets: tasks.slice(0, 4),
      engine: LOCAL_ENGINE,
    };
  }

  if (params.action === 'explain') {
    const hasCode = msg.content.includes('```') || /[{}();=>]/.test(msg.content);
    return {
      messageId: msg.id,
      action: params.action,
      result: hasCode
        ? `Tin nhắn chứa đoạn mã / cú pháp kỹ thuật từ ${msg.sender.displayName} (${msg.content.length} ký tự). Nhập API Key Gemini/OpenAI để AI giải thích từng dòng code chi tiết.`
        : `Ý chính từ ${msg.sender.displayName}: ${sentences[0]?.slice(0, 160) || msg.content.slice(0, 160)}`,
      bullets: sentences.slice(0, 3),
      engine: LOCAL_ENGINE,
    };
  }

  return {
    messageId: msg.id,
    action: params.action,
    result:
      params.action === 'translate_en'
        ? `[Cần Gemini/OpenAI Key để dịch Anh-Việt chính xác]\nNội dung gốc: ${msg.content.slice(0, 220)}`
        : `[Cần Gemini/OpenAI Key để dịch tự nhiên]\nNội dung gốc: ${msg.content.slice(0, 220)}`,
    engine: LOCAL_ENGINE,
  };
}

export async function askConversationWithAi(params: {
  conversationId: string;
  userId: string;
  question: string;
  runtime?: RuntimeAiConfig;
}): Promise<AiAskResultDTO> {
  const entries = await fetchRecentTranscript(params.conversationId, params.userId, 60);
  if (entries.length === 0) {
    return {
      answer: 'Cuộc trò chuyện này chưa có tin nhắn nào để Peek AI tra cứu.',
      referencedMessageIds: [],
      engine: LOCAL_ENGINE,
    };
  }

  const validIdSet = new Set(entries.map((e) => e.id));
  const transcriptWithIds = formatTranscriptForPrompt(entries, true);

  const llmRes = await callLiveLlmJson<{
    answer?: string;
    referencedMessageIds?: string[];
  }>({
    runtime: params.runtime,
    system: [
      'Bạn là Peek AI Q&A chuyên tra cứu lịch sử chat trên Peek.',
      'Trả lời chính xác dựa trên các tin nhắn được cung cấp, KHÔNG bịa đặt thông tin không có trong đoạn chat.',
      'Trả về JSON: { "answer": "câu trả lời tiếng Việt ngắn gọn rõ ràng", "referencedMessageIds": ["id tin liên quan (tối đa 3)"] }.',
    ].join('\n'),
    prompt: `Lịch sử 60 tin nhắn gần nhất:\n${transcriptWithIds}\n\nCâu hỏi của người dùng: ${params.question}`,
    temperature: 0.2,
    maxTokens: 650,
  });

  if (llmRes?.data.answer) {
    const refs = Array.isArray(llmRes.data.referencedMessageIds)
      ? llmRes.data.referencedMessageIds
          .filter((id) => typeof id === 'string' && validIdSet.has(id))
          .slice(0, 3)
      : [];
    return {
      answer: llmRes.data.answer.trim(),
      referencedMessageIds: refs,
      engine: llmRes.engine,
    };
  }

  // Fallback cuc bo: tim tin nhan trung khop tu khoa nhat
  const qTokens = normalizeSearchText(params.question)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  const scored = entries
    .filter((e) => e.content.length > 0)
    .map((e) => {
      const norm = normalizeSearchText(e.content);
      let score = 0;
      for (const t of qTokens) {
        if (norm.includes(t)) score += 1;
      }
      return { entry: e, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    return {
      answer:
        'Chưa tìm thấy tin nhắn khớp trực tiếp bằng từ khóa trong 60 tin gần nhất. Nhập Gemini/OpenAI Key trong Cài đặt để Peek AI hiểu ngữ cảnh câu hỏi sâu hơn.',
      referencedMessageIds: [],
      engine: LOCAL_ENGINE,
    };
  }

  const lines = scored.map(
    ({ entry }) => `• **${entry.senderName}**: "${entry.content.slice(0, 120)}"`,
  );

  return {
    answer: `Mình tìm thấy ${scored.length} tin nhắn liên quan trong lịch sử gần đây:\n${lines.join('\n')}`,
    referencedMessageIds: scored.map((s) => s.entry.id),
    engine: LOCAL_ENGINE,
  };
}

export async function generatePollWithAi(params: {
  conversationId: string;
  userId: string;
  topic: string;
  runtime?: RuntimeAiConfig;
}): Promise<AiGeneratedPollDTO> {
  await requireParticipant(params.conversationId, params.userId);

  const llmRes = await callLiveLlmJson<{
    question?: string;
    options?: string[];
    allowMultiple?: boolean;
  }>({
    runtime: params.runtime,
    system: [
      'Bạn là trợ lý tạo bình chọn nhóm tiếng Việt súc tích, hài hước nhẹ nhàng.',
      'Trả về JSON hợp lệ: { "question": "câu hỏi rõ ràng", "options": ["3 đến 5 lựa chọn ngắn gọn"], "allowMultiple": false }.',
    ].join('\n'),
    prompt: `Hãy tạo bình chọn về chủ đề: ${params.topic}`,
    temperature: 0.6,
    maxTokens: 350,
  });

  if (llmRes?.data.question && Array.isArray(llmRes.data.options)) {
    const cleanOpts = llmRes.data.options
      .filter((o) => typeof o === 'string' && o.trim())
      .map((o) => o.trim().slice(0, 100))
      .slice(0, 6);
    if (cleanOpts.length >= 2) {
      return {
        question: llmRes.data.question.trim().slice(0, 180),
        options: cleanOpts,
        allowMultiple: Boolean(llmRes.data.allowMultiple),
        engine: llmRes.engine,
      };
    }
  }

  const lower = params.topic.toLowerCase();
  if (/(ăn|trưa|tối|uống|trà sữa|cà phê)/i.test(lower)) {
    return {
      question: `Hôm nay chốt món gì cho chủ đề "${params.topic}"?`,
      options: ['Cơm / Bún truyền thống 🍜', 'Lẩu / Nướng tụ tập 🔥', 'Trà sữa & đồ ăn vặt 🧋', 'Sao cũng được 👍'],
      allowMultiple: false,
      engine: LOCAL_ENGINE,
    };
  }
  if (/(họp|lịch|giờ|meeting|deadline|bảo vệ)/i.test(lower)) {
    return {
      question: `Thống nhất khung giờ cho: ${params.topic}`,
      options: ['19:30 tối nay', '20:30 tối nay', '09:00 sáng mai', 'Linh hoạt theo nhóm'],
      allowMultiple: true,
      engine: LOCAL_ENGINE,
    };
  }

  return {
    question: `Ý kiến của mọi người về: ${params.topic}?`,
    options: ['Đồng ý triển khai ngay ✅', 'Cần thảo luận thêm 💬', 'Đề xuất phương án khác 💡'],
    allowMultiple: false,
    engine: LOCAL_ENGINE,
  };
}

function buildLocalCopilotReply(
  prompt: string,
  entries: TranscriptEntry[],
): string {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();

  if (/(tóm tắt|summary|vừa nói gì|nội dung gì)/i.test(lower)) {
    const textEntries = entries.filter((e) => e.content && e.type === MESSAGE_TYPES.TEXT);
    const tail = textEntries.slice(-5);
    if (tail.length === 0) {
      return 'Hiện tại phòng chat chưa có tin nhắn văn bản nào để mình tóm tắt.';
    }
    return [
      `**Tóm tắt nhanh ${tail.length} tin gần nhất:**`,
      ...tail.map((t) => `- **${t.senderName}**: ${t.content.slice(0, 110)}`),
      '',
      '> 💡 Nhập **Gemini / OpenAI Key** trong **Cài đặt → Peek AI & LLM** để mình phân tích sâu và trả lời bằng LLM thật nhé!',
    ].join('\n');
  }

  if (/(code|typescript|react|sql|bug|lỗi|express|socket)/i.test(lower)) {
    return [
      `Mình đã nhận câu hỏi kỹ thuật của bạn: *"${clean.slice(0, 120)}"*.`,
      '',
      '- Gợi ý debug nhanh trên **Peek (DACS4)**: kiểm tra `tsc --noEmit` ở `@pulsechat/shared`, `@pulsechat/server`, `@pulsechat/web` và log Socket/Express.',
      '- Hiện chưa cấu hình **Gemini / OpenAI API Key** nên mình đang chạy ở **chế độ nội bộ (Local)**. Hãy dán API Key vào **Cài đặt → Peek AI & LLM** để nhận code & giải thích chi tiết từ LLM thật!',
    ].join('\n');
  }

  return [
    `Đã nhận yêu cầu: **"${clean.slice(0, 160)}"**.`,
    '',
    'Hiện server chưa có `GEMINI_API_KEY` / `OPENAI_API_KEY` (hoặc bạn chưa dán key trong **Cài đặt → Peek AI & LLM**), nên mình đang trả lời ở chế độ dự phòng nội bộ.',
    'Chỉ cần dán API Key Gemini (miễn phí từ Google AI Studio) hoặc OpenAI Key vào Cài đặt là mình sẽ trả lời bằng AI thật ngay lập tức!',
  ].join('\n');
}

export async function replyCopilotInConversation(params: {
  conversationId: string;
  userId: string;
  prompt: string;
  replyToId?: string | null;
  runtime?: RuntimeAiConfig;
}): Promise<AiChatResultDTO> {
  await requireParticipant(params.conversationId, params.userId);
  const bot = await getOrCreateAiBotUser();
  const io = presenceService.getIO();

  const emitBotTyping = (isTyping: boolean) => {
    io?.to(`conversation:${params.conversationId}`).emit('typing:update', {
      conversationId: params.conversationId,
      userId: bot.id,
      displayName: bot.displayName,
      isTyping,
    });
  };

  emitBotTyping(true);
  try {
    const history = await fetchRecentTranscript(params.conversationId, params.userId, 20);
    const transcript = formatTranscriptForPrompt(history);

    let replyContent = '';
    let engine: AiEngineInfo = LOCAL_ENGINE;

    const llmRes = await callLiveLlmText({
      runtime: params.runtime,
      system: [
        'Bạn là Peek AI Copilot bên trong ứng dụng chat thời gian thực Peek.',
        'Hãy trả lời thông minh, súc tích, hỗ trợ Markdown/code block đẹp mắt và bám sát ngữ cảnh cuộc trò chuyện nếu người dùng đang hỏi trong nhóm.',
        'Mặc định dùng tiếng Việt (trừ khi người dùng yêu cầu ngoại ngữ khác).',
      ].join('\n'),
      prompt: transcript
        ? `Ngữ cảnh gần đây trong phòng chat:\n${transcript}\n\nYêu cầu mới nhất dành cho Peek AI: ${params.prompt}`
        : params.prompt,
      temperature: 0.55,
      maxTokens: 1200,
    });

    if (llmRes) {
      replyContent = llmRes.text;
      engine = llmRes.engine;
    } else {
      replyContent = buildLocalCopilotReply(params.prompt, history);
    }

    const validReplyTarget = params.replyToId
      ? await prisma.message.findFirst({
          where: { id: params.replyToId, conversationId: params.conversationId },
          select: { id: true },
        })
      : null;

    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
      const msg = await tx.message.create({
        data: {
          conversationId: params.conversationId,
          senderId: bot.id,
          type: MESSAGE_TYPES.TEXT,
          content: replyContent,
          replyToId: validReplyTarget?.id ?? null,
          metadataJson: JSON.stringify({
            isAiBot: true,
            aiProvider: engine.provider,
            aiModel: engine.model,
            isLiveLlm: engine.isLiveLlm,
            triggerUserId: params.userId,
          }),
          status: MESSAGE_STATUSES.DELIVERED,
          deliveredAt: now,
        },
        include: messageInclude,
      });

      await tx.conversation.update({
        where: { id: params.conversationId },
        data: {
          lastMessageId: msg.id,
          lastMessagePreview: `[Peek AI] ${replyContent.replace(/\s+/g, ' ').slice(0, 105)}`,
          lastMessageType: MESSAGE_TYPES.TEXT,
          lastSenderId: bot.id,
          lastSenderName: bot.displayName,
          lastMessageAt: msg.createdAt,
        },
      });

      return msg;
    });

    const dto: MessageDTO = serializeMessage(created, params.userId);

    if (io) {
      io.to(`conversation:${params.conversationId}`).emit('message:new', {
        conversationId: params.conversationId,
        message: dto,
      });
    }
    await emitConversationSummaries(params.conversationId);

    return { replyMessage: dto, engine };
  } finally {
    emitBotTyping(false);
  }
}
