import type {
  AiAskResultDTO,
  AiChatResultDTO,
  AiEngineInfo,
  AiGeneratedPollDTO,
  AiMessageAction,
  AiMessageInsightDTO,
  AiRewriteMode,
  AiRewriteResultDTO,
  AiStatusDTO,
  AiSummaryDTO,
  AiTestResultDTO,
  ApiResponse,
  AttachmentDTO,
  ConversationParticipantDTO,
  ConversationSummaryDTO,
  FriendshipDTO,
  MessageDTO,
  PinnedMessageDTO,
  PollDTO,
  RpsMove,
  UploadedAttachmentInput,
  UserPublic,
  UserSearchResult,
} from '@pulsechat/shared';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettingsStore } from '@/stores/useSettingsStore';

export class ApiRequestError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const API_BASE = `${import.meta.env.VITE_API_ORIGIN || ''}/api/v1`;

async function request<T>(
  path: string,
  options: RequestInit & { skipAuthRedirect?: boolean } = {},
): Promise<T> {
  const token = useAuthStore.getState().token;
  const isFormData = options.body instanceof FormData;
  const isAiPath = path.startsWith('/ai') || path.includes('/ai-');
  const { aiProvider, aiApiKey, aiModel } = useSettingsStore.getState();

  const headers: HeadersInit = {
    ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(isAiPath
      ? {
          'x-ai-provider': aiProvider,
          ...(aiApiKey.trim() ? { 'x-ai-key': aiApiKey.trim() } : {}),
          ...(aiModel.trim() ? { 'x-ai-model': aiModel.trim() } : {}),
        }
      : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;

  if (res.status === 401 && !options.skipAuthRedirect) {
    useAuthStore.getState().logout();
  }

  if (!res.ok || !json?.success) {
    throw new ApiRequestError(
      res.status,
      json?.error?.code || 'REQUEST_ERROR',
      json?.error?.message || 'Không thể kết nối tới máy chủ Peek',
    );
  }

  return json.data as T;
}

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: UserPublic }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    }),
  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
  }) =>
    request<{ token: string; user: UserPublic }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    }),
  me: () => request<{ user: UserPublic }>('/auth/me'),
  updateProfile: (payload: {
    displayName?: string;
    bio?: string;
    avatarUrl?: string | null;
  }) =>
    request<{ user: UserPublic }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return request<{ user: UserPublic }>('/auth/avatar', {
      method: 'POST',
      body: form,
    });
  },
};

export const userApi = {
  search: (q: string) =>
    request<{ users: UserSearchResult[] }>(
      `/users/search?q=${encodeURIComponent(q)}`,
    ),
};

export const friendApi = {
  list: () => request<{ friends: FriendshipDTO[] }>('/friends'),
  requests: () =>
    request<{ incoming: FriendshipDTO[]; outgoing: FriendshipDTO[] }>(
      '/friends/requests',
    ),
  sendRequest: (recipientId: string) =>
    request<{ friendship: FriendshipDTO }>('/friends/requests', {
      method: 'POST',
      body: JSON.stringify({ recipientId }),
    }),
  respond: (requestId: string, action: 'ACCEPT' | 'REJECT' | 'CANCEL') =>
    request<{ friendship?: FriendshipDTO; cancelledId?: string }>(
      `/friends/requests/${requestId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      },
    ),
  unfriend: (friendId: string) =>
    request<{ removedUserId: string }>(`/friends/${friendId}`, {
      method: 'DELETE',
    }),
};

export const conversationApi = {
  list: () =>
    request<{ conversations: ConversationSummaryDTO[] }>('/conversations'),
  getVault: () =>
    request<{ conversation: ConversationSummaryDTO }>('/conversations/vault'),
  createDirect: (targetUserId: string) =>
    request<{ conversation: ConversationSummaryDTO }>('/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  createGroup: (payload: { name: string; memberIds: string[] }) =>
    request<{ conversation: ConversationSummaryDTO }>('/conversations/group', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  detail: (conversationId: string) =>
    request<{
      conversation: ConversationSummaryDTO;
      participants: ConversationParticipantDTO[];
    }>(`/conversations/${conversationId}`),
  updateGroup: (
    conversationId: string,
    payload: { name?: string; avatarUrl?: string | null },
  ) =>
    request<{ conversation: ConversationSummaryDTO }>(
      `/conversations/${conversationId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),
  addMembers: (conversationId: string, userIds: string[]) =>
    request<{
      conversation: ConversationSummaryDTO;
      participants: ConversationParticipantDTO[];
    }>(`/conversations/${conversationId}/members`, {
      method: 'POST',
      body: JSON.stringify({ userIds }),
    }),
  removeMember: (conversationId: string, userId: string) =>
    request<{ removedUserId: string }>(
      `/conversations/${conversationId}/members/${userId}`,
      { method: 'DELETE' },
    ),
  transferOwner: (conversationId: string, newOwnerId: string) =>
    request<{ newOwnerId: string }>(
      `/conversations/${conversationId}/transfer-owner`,
      {
        method: 'POST',
        body: JSON.stringify({ newOwnerId }),
      },
    ),
  leaveGroup: (conversationId: string) =>
    request<{ leftConversationId?: string; deletedConversationId?: string }>(
      `/conversations/${conversationId}/leave`,
      { method: 'POST' },
    ),
  markRead: (conversationId: string, messageId: string) =>
    request<{ unreadCount: number }>(`/conversations/${conversationId}/read`, {
      method: 'POST',
      body: JSON.stringify({ messageId }),
    }),
};

export interface PaginatedMessagesResponse {
  messages: MessageDTO[];
  hasMoreOlder: boolean;
  hasMoreNewer: boolean;
  oldestCursor: string | null;
  newestCursor: string | null;
}

export interface ConversationMediaItem extends AttachmentDTO {
  createdAt: string;
  messageId: string;
  senderName: string;
}

export const messageApi = {
  list: (
    conversationId: string,
    params: {
      cursor?: string;
      direction?: 'before' | 'after';
      aroundMessageId?: string;
      limit?: number;
    } = {},
  ) => {
    const sp = new URLSearchParams();
    if (params.cursor) sp.set('cursor', params.cursor);
    if (params.direction) sp.set('direction', params.direction);
    if (params.aroundMessageId) sp.set('aroundMessageId', params.aroundMessageId);
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return request<PaginatedMessagesResponse>(
      `/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`,
    );
  },
  search: (conversationId: string, q: string) =>
    request<{ messages: MessageDTO[] }>(
      `/conversations/${conversationId}/messages/search?q=${encodeURIComponent(q)}`,
    ),
  media: (conversationId: string, kind: 'IMAGE' | 'FILE') =>
    request<{ items: ConversationMediaItem[] }>(
      `/conversations/${conversationId}/media?kind=${kind}`,
    ),
  pins: (conversationId: string) =>
    request<{ pins: PinnedMessageDTO[] }>(`/conversations/${conversationId}/pins`),
  setPin: (conversationId: string, messageId: string, pinned: boolean) =>
    request<{ pinned: boolean; pinnedItem: PinnedMessageDTO | null }>(
      `/conversations/${conversationId}/pins`,
      {
        method: 'POST',
        body: JSON.stringify({ messageId, pinned }),
      },
    ),
  edit: (messageId: string, content: string) =>
    request<{ message: MessageDTO }>(`/messages/${messageId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    }),
  forward: (messageId: string, targetConversationIds: string[]) =>
    request<{ count: number }>(`/messages/${messageId}/forward`, {
      method: 'POST',
      body: JSON.stringify({ targetConversationIds }),
    }),
  createPoll: (
    conversationId: string,
    payload: { question: string; options: string[]; allowMultiple: boolean },
  ) =>
    request<{ message: MessageDTO }>(`/conversations/${conversationId}/polls`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  votePoll: (pollId: string, optionId: string) =>
    request<{ poll: PollDTO }>(`/polls/${pollId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ optionId }),
    }),
  rollFun: (conversationId: string, kind: 'DICE' | 'COIN') =>
    request<{ message: MessageDTO }>(`/conversations/${conversationId}/fun/roll`, {
      method: 'POST',
      body: JSON.stringify({ kind }),
    }),
  startRps: (conversationId: string, move: RpsMove) =>
    request<{ message: MessageDTO }>(`/conversations/${conversationId}/fun/rps`, {
      method: 'POST',
      body: JSON.stringify({ move }),
    }),
  playRps: (messageId: string, move: RpsMove) =>
    request<{ message: MessageDTO }>(`/messages/${messageId}/rps-play`, {
      method: 'POST',
      body: JSON.stringify({ move }),
    }),
  aiSummary: (conversationId: string) =>
    request<{ summary: AiSummaryDTO }>(`/conversations/${conversationId}/ai-summary`, {
      method: 'POST',
    }),
  aiSuggest: (conversationId: string) =>
    request<{ suggestions: string[]; engine?: AiEngineInfo }>(
      `/conversations/${conversationId}/ai-suggest`,
    ),
  aiChat: (
    conversationId: string,
    payload: { prompt: string; replyToId?: string | null },
  ) =>
    request<AiChatResultDTO>(`/conversations/${conversationId}/ai-chat`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiAsk: (conversationId: string, question: string) =>
    request<{ result: AiAskResultDTO }>(`/conversations/${conversationId}/ai-ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  aiPoll: (conversationId: string, topic: string) =>
    request<{ draft: AiGeneratedPollDTO }>(`/conversations/${conversationId}/ai-poll`, {
      method: 'POST',
      body: JSON.stringify({ topic }),
    }),
  aiAnalyzeMessage: (messageId: string, action: AiMessageAction) =>
    request<{ insight: AiMessageInsightDTO }>(`/messages/${messageId}/ai-analyze`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  recall: (messageId: string) =>
    request<{ messageId: string; recalledAt: string }>(
      `/messages/${messageId}/recall`,
      { method: 'POST' },
    ),
  deleteForMe: (messageId: string) =>
    request<{ deletedMessageId: string }>(`/messages/${messageId}/me`, {
      method: 'DELETE',
    }),
};

export const uploadApi = {
  media: (
    files: File[],
    isHd: boolean,
    audioMeta?: { durationSec?: number; waveform?: number[] },
  ) => {
    const form = new FormData();
    form.append('hd', String(isHd));
    if (audioMeta?.durationSec !== undefined) {
      form.append('durationSec', String(audioMeta.durationSec));
    }
    if (audioMeta?.waveform) {
      form.append('waveform', JSON.stringify(audioMeta.waveform));
    }
    for (const file of files) {
      form.append('files', file);
    }
    return request<{ attachments: UploadedAttachmentInput[] }>(
      '/uploads/media',
      {
        method: 'POST',
        body: form,
      },
    );
  },
};

export const aiApi = {
  status: () => request<{ status: AiStatusDTO }>('/ai/status'),
  test: (payload: {
    provider: 'gemini' | 'openai';
    apiKey: string;
    model?: string;
  }) =>
    request<{ result: AiTestResultDTO }>('/ai/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  rewrite: (payload: { text: string; mode: AiRewriteMode }) =>
    request<{ rewritten: AiRewriteResultDTO }>('/ai/rewrite', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  openCopilotChat: () =>
    request<{ conversation: ConversationSummaryDTO }>('/ai/copilot-chat', {
      method: 'POST',
    }),
};

export { request as apiRequest };
