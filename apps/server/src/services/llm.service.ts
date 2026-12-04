import type { Request } from 'express';
import {
  AI_PROVIDERS,
  type AiEngineInfo,
  type AiProvider,
  type AiStatusDTO,
  type AiTestResultDTO,
} from '@pulsechat/shared';
import { env } from '../config/env';
import { AppError } from '../lib/errors';

export interface RuntimeAiConfig {
  provider?: AiProvider | 'local';
  apiKey?: string;
  model?: string;
}

export interface ResolvedLlmTarget {
  kind: 'gemini' | 'openai' | 'local';
  apiKey: string;
  model: string;
  explicitUserKey: boolean;
}

const REQUEST_TIMEOUT_MS = 22_000;
const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
] as const;

export function extractRuntimeAiConfig(req: Request): RuntimeAiConfig {
  const rawProvider = req.header('x-ai-provider')?.trim().toLowerCase();
  const rawKey = req.header('x-ai-key')?.trim();
  const rawModel = req.header('x-ai-model')?.trim();

  const validProviders = new Set<string>([...AI_PROVIDERS, 'local']);
  const provider =
    rawProvider && validProviders.has(rawProvider)
      ? (rawProvider as AiProvider | 'local')
      : undefined;

  return {
    provider,
    apiKey: rawKey && rawKey.length <= 300 ? rawKey : undefined,
    model: rawModel && rawModel.length <= 120 ? rawModel : undefined,
  };
}

function inferProviderFromKey(key: string): 'gemini' | 'openai' {
  if (key.startsWith('sk-') || key.startsWith('sess-')) {
    return 'openai';
  }
  return 'gemini';
}

export function resolveTargetLlm(runtime?: RuntimeAiConfig): ResolvedLlmTarget {
  const requestedProvider = runtime?.provider ?? env.AI_PROVIDER;
  const userKey = runtime?.apiKey?.trim() || '';
  const customModel = runtime?.model?.trim() || '';

  if (requestedProvider === 'local') {
    return {
      kind: 'local',
      apiKey: '',
      model: 'peek-local-heuristic',
      explicitUserKey: false,
    };
  }

  if (userKey) {
    const kind =
      requestedProvider === 'gemini' || requestedProvider === 'openai'
        ? requestedProvider
        : inferProviderFromKey(userKey);
    const defaultModel = kind === 'openai' ? env.OPENAI_MODEL : env.GEMINI_MODEL;
    return {
      kind,
      apiKey: userKey,
      model: customModel || defaultModel,
      explicitUserKey: true,
    };
  }

  const serverGemini = env.GEMINI_API_KEY?.trim() || '';
  const serverOpenai = env.OPENAI_API_KEY?.trim() || '';

  if (requestedProvider === 'gemini') {
    if (serverGemini) {
      return {
        kind: 'gemini',
        apiKey: serverGemini,
        model: customModel || env.GEMINI_MODEL,
        explicitUserKey: false,
      };
    }
    return {
      kind: 'local',
      apiKey: '',
      model: 'peek-local-heuristic',
      explicitUserKey: false,
    };
  }

  if (requestedProvider === 'openai') {
    if (serverOpenai) {
      return {
        kind: 'openai',
        apiKey: serverOpenai,
        model: customModel || env.OPENAI_MODEL,
        explicitUserKey: false,
      };
    }
    return {
      kind: 'local',
      apiKey: '',
      model: 'peek-local-heuristic',
      explicitUserKey: false,
    };
  }

  if (serverGemini) {
    return {
      kind: 'gemini',
      apiKey: serverGemini,
      model: customModel || env.GEMINI_MODEL,
      explicitUserKey: false,
    };
  }

  if (serverOpenai) {
    return {
      kind: 'openai',
      apiKey: serverOpenai,
      model: customModel || env.OPENAI_MODEL,
      explicitUserKey: false,
    };
  }

  return {
    kind: 'local',
    apiKey: '',
    model: 'peek-local-heuristic',
    explicitUserKey: false,
  };
}

export function getAiStatus(): AiStatusDTO {
  const hasServerGeminiKey = Boolean(env.GEMINI_API_KEY?.trim());
  const hasServerOpenaiKey = Boolean(env.OPENAI_API_KEY?.trim());
  let defaultProvider: AiStatusDTO['defaultProvider'] = 'local';

  if (env.AI_PROVIDER === 'gemini' && hasServerGeminiKey) {
    defaultProvider = 'gemini';
  } else if (env.AI_PROVIDER === 'openai' && hasServerOpenaiKey) {
    defaultProvider = 'openai';
  } else if (env.AI_PROVIDER === 'auto') {
    defaultProvider = hasServerGeminiKey
      ? 'gemini'
      : hasServerOpenaiKey
        ? 'openai'
        : 'local';
  }

  return {
    hasServerGeminiKey,
    hasServerOpenaiKey,
    defaultProvider,
    defaultGeminiModel: env.GEMINI_MODEL,
    defaultOpenaiModel: env.OPENAI_MODEL,
  };
}

async function parseUpstreamError(res: Response, provider: string): Promise<string> {
  const raw = await res.text().catch(() => '');
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: string; status?: string };
      message?: string;
    };
    const msg = parsed?.error?.message || parsed?.message;
    if (msg) return `${provider} (${res.status}): ${msg}`;
  } catch {
    // Bo qua loi parse JSON loi tu upstream
  }
  return `${provider} trả về mã lỗi HTTP ${res.status}`;
}

async function requestGeminiOnce(params: {
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
}): Promise<{ ok: true; text: string } | { ok: false; status: number; detail: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model,
  )}:generateContent`;

  const body: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: params.system }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: params.prompt }],
      },
    ],
    generationConfig: {
      temperature: params.temperature,
      maxOutputTokens:
        params.maxTokens <= 64 ? params.maxTokens : Math.max(params.maxTokens, 1536),
      ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new AppError(
      502,
      'AI_NETWORK_ERROR',
      err instanceof Error && err.name === 'TimeoutError'
        ? 'Kết nối tới Gemini bị quá thời gian phản hồi (timeout)'
        : 'Không thể kết nối tới máy chủ Google Gemini',
    );
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      detail: await parseUpstreamError(res, 'Gemini'),
    };
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
    }>;
  };

  const text =
    data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('')
      .trim() || '';

  if (!text) {
    return {
      ok: false,
      status: 502,
      detail: 'Gemini không trả về nội dung văn bản hợp lệ',
    };
  }

  return { ok: true, text };
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
}): Promise<{ text: string; usedModel: string }> {
  const candidates = Array.from(
    new Set([params.model, ...GEMINI_FALLBACK_MODELS]),
  );

  let lastStatus = 502;
  let lastDetail = 'Không thể gọi Gemini';

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const res = await requestGeminiOnce({ ...params, model });
    if (res.ok) {
      return { text: res.text, usedModel: model };
    }
    lastStatus = res.status;
    lastDetail = res.detail;

    // Chi thu model du phong khi gap spike qua tai (503) hoac model cu khong con ho tro (404)
    const canRetryFallback = res.status === 503 || res.status === 404;
    if (!canRetryFallback || i === candidates.length - 1) {
      break;
    }
  }

  throw new AppError(
    lastStatus >= 400 && lastStatus < 500 ? 400 : 502,
    'AI_PROVIDER_ERROR',
    lastDetail,
  );
}

async function callOpenAI(params: {
  apiKey: string;
  model: string;
  system: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
  jsonMode: boolean;
}): Promise<string> {
  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: params.system },
          { role: 'user', content: params.prompt },
        ],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new AppError(
      502,
      'AI_NETWORK_ERROR',
      err instanceof Error && err.name === 'TimeoutError'
        ? 'Kết nối tới OpenAI bị quá thời gian phản hồi (timeout)'
        : 'Không thể kết nối tới máy chủ OpenAI',
    );
  }

  if (!res.ok) {
    const detail = await parseUpstreamError(res, 'OpenAI');
    throw new AppError(
      res.status >= 400 && res.status < 500 ? 400 : 502,
      'AI_PROVIDER_ERROR',
      detail,
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };

  const text = data.choices?.[0]?.message?.content?.trim() || '';
  if (!text) {
    throw new AppError(
      502,
      'AI_EMPTY_RESPONSE',
      'OpenAI không trả về nội dung văn bản hợp lệ',
    );
  }

  return text;
}

export async function callLiveLlmText(params: {
  runtime?: RuntimeAiConfig;
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<{ text: string; engine: AiEngineInfo } | null> {
  const target = resolveTargetLlm(params.runtime);
  if (target.kind === 'local') {
    return null;
  }

  const temperature = params.temperature ?? 0.45;
  const maxTokens = params.maxTokens ?? 1024;
  const jsonMode = params.jsonMode ?? false;

  if (target.kind === 'gemini') {
    const res = await callGemini({
      apiKey: target.apiKey,
      model: target.model,
      system: params.system,
      prompt: params.prompt,
      temperature,
      maxTokens,
      jsonMode,
    });
    return {
      text: res.text,
      engine: {
        provider: 'gemini',
        model: res.usedModel,
        isLiveLlm: true,
      },
    };
  }

  const text = await callOpenAI({
    apiKey: target.apiKey,
    model: target.model,
    system: params.system,
    prompt: params.prompt,
    temperature,
    maxTokens,
    jsonMode,
  });

  return {
    text,
    engine: {
      provider: 'openai',
      model: target.model,
      isLiveLlm: true,
    },
  };
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function callLiveLlmJson<T>(params: {
  runtime?: RuntimeAiConfig;
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ data: T; engine: AiEngineInfo } | null> {
  const res = await callLiveLlmText({
    ...params,
    jsonMode: true,
  });
  if (!res) return null;

  try {
    const cleaned = extractJsonObject(res.text);
    const data = JSON.parse(cleaned) as T;
    return { data, engine: res.engine };
  } catch (err) {
    console.warn('[LLM] Không thể parse JSON từ model, fallback cục bộ:', err);
    return null;
  }
}

export async function testAiConnection(params: {
  provider: 'gemini' | 'openai';
  apiKey: string;
  model?: string;
}): Promise<AiTestResultDTO> {
  const defaultModel =
    params.provider === 'openai' ? env.OPENAI_MODEL : env.GEMINI_MODEL;
  const chosenModel = params.model?.trim() || defaultModel;
  const startedAt = Date.now();

  if (params.provider === 'gemini') {
    const { text, usedModel } = await callGemini({
      apiKey: params.apiKey.trim(),
      model: chosenModel,
      system: 'Bạn là trình kiểm tra kết nối. Trả lời cực ngắn.',
      prompt: 'Trả lời đúng 1 cụm từ: Kết nối OK',
      temperature: 0,
      maxTokens: 32,
      jsonMode: false,
    });
    return {
      ok: true,
      provider: 'gemini',
      model: usedModel,
      latencyMs: Math.max(1, Date.now() - startedAt),
      message: `Kết nối GEMINI (${usedModel}) thành công: "${text.slice(0, 40)}"`,
    };
  }

  const text = await callOpenAI({
    apiKey: params.apiKey.trim(),
    model: chosenModel,
    system: 'Bạn là trình kiểm tra kết nối. Trả lời cực ngắn.',
    prompt: 'Trả lời đúng 1 cụm từ: Kết nối OK',
    temperature: 0,
    maxTokens: 32,
    jsonMode: false,
  });

  return {
    ok: true,
    provider: 'openai',
    model: chosenModel,
    latencyMs: Math.max(1, Date.now() - startedAt),
    message: `Kết nối OPENAI (${chosenModel}) thành công: "${text.slice(0, 40)}"`,
  };
}
