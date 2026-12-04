import type {
  AiMessageAction,
  AiProvider,
  AiRewriteMode,
  AttachmentKind,
  ConversationType,
  FriendshipStatus,
  FunTextEffect,
  MessageStatus,
  MessageType,
  ParticipantRole,
  ReactionEmoji,
  RpsMove,
} from './constants';

export interface UserPublic {
  id: string;
  email: string;
  phone: string | null;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
}

export type FriendRelationState =
  | 'NONE'
  | 'FRIEND'
  | 'OUTGOING_PENDING'
  | 'INCOMING_PENDING';

export interface UserSearchResult extends UserPublic {
  relationState: FriendRelationState;
  friendshipId: string | null;
}

export interface FriendshipDTO {
  id: string;
  status: FriendshipStatus;
  requesterId: string;
  recipientId: string;
  createdAt: string;
  updatedAt: string;
  requester?: UserPublic;
  recipient?: UserPublic;
  peer?: UserPublic;
}

export interface AttachmentDTO {
  id: string;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  thumbnailUrl: string | null;
  width: number | null;
  height: number | null;
  isHd: boolean;
  durationSec?: number | null;
  waveform?: number[] | null;
}

export interface PollOptionDTO {
  id: string;
  text: string;
  orderIndex: number;
  voteCount: number;
  voterIds: string[];
  votedByMe: boolean;
}

export interface PollDTO {
  id: string;
  question: string;
  allowMultiple: boolean;
  isClosed: boolean;
  totalVotes: number;
  options: PollOptionDTO[];
}

export interface ReactionSummaryDTO {
  emoji: ReactionEmoji;
  count: number;
  userIds: string[];
  reactedByMe: boolean;
}

export interface ReplyPreviewDTO {
  id: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  content: string;
  isRecalled: boolean;
  thumbnailUrl: string | null;
}

export interface RpsGameMetadata {
  game: 'RPS';
  challengerId: string;
  challengerName: string;
  opponentId: string | null;
  opponentName: string | null;
  challengerMoved: boolean;
  opponentMoved: boolean;
  challengerMove?: RpsMove | null;
  opponentMove?: RpsMove | null;
  winnerId: string | 'DRAW' | null;
  isFinished: boolean;
}

export interface RollGameMetadata {
  game: 'DICE' | 'COIN';
  result: number | 'HEADS' | 'TAILS';
  label: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  sender: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
  clientTempId: string | null;
  type: MessageType;
  content: string;
  metadata: Record<string, unknown> | null;
  replyToId: string | null;
  replyTo: ReplyPreviewDTO | null;
  status: MessageStatus;
  deliveredAt: string | null;
  seenAt: string | null;
  isEdited: boolean;
  editedAt: string | null;
  isRecalled: boolean;
  recalledAt: string | null;
  createdAt: string;
  attachments: AttachmentDTO[];
  reactions: ReactionSummaryDTO[];
  poll: PollDTO | null;
  isPinned: boolean;
}

export interface ConversationParticipantDTO {
  id: string;
  userId: string;
  role: ParticipantRole;
  nickname: string | null;
  unreadCount: number;
  lastReadMessageId: string | null;
  lastReadAt: string | null;
  lastDeliveredAt: string | null;
  joinedAt: string;
  user: UserPublic;
}

export interface ConversationSummaryDTO {
  id: string;
  type: ConversationType;
  name: string | null;
  avatarUrl: string | null;
  ownerId: string | null;
  lastMessageId: string | null;
  lastMessagePreview: string | null;
  lastMessageType: MessageType | null;
  lastSenderId: string | null;
  lastSenderName: string | null;
  lastMessageAt: string;
  unreadCount: number;
  myRole: ParticipantRole;
  peer: UserPublic | null;
  memberCount: number;
  participantsPreview: Array<Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl' | 'isOnline'>>;
}

export interface PinnedMessageDTO {
  id: string;
  conversationId: string;
  messageId: string;
  pinnedById: string;
  pinnedByName: string;
  createdAt: string;
  message: MessageDTO;
}

export interface AiEngineInfo {
  provider: 'gemini' | 'openai' | 'local';
  model: string;
  isLiveLlm: boolean;
}

export interface AiSentimentDTO {
  label: 'Tích cực' | 'Hài hòa' | 'Tập trung' | 'Cần chú ý';
  score: number;
  note: string;
}

export interface AiSummaryDTO {
  messageCountAnalyzed: number;
  summaryBullets: string[];
  topKeywords: string[];
  actionItems: string[];
  sentiment?: AiSentimentDTO;
  engine?: AiEngineInfo;
  generatedAt: string;
}

export interface AiStatusDTO {
  hasServerGeminiKey: boolean;
  hasServerOpenaiKey: boolean;
  defaultProvider: AiProvider | 'local';
  defaultGeminiModel: string;
  defaultOpenaiModel: string;
}

export interface AiTestResultDTO {
  ok: boolean;
  provider: 'gemini' | 'openai';
  model: string;
  latencyMs: number;
  message: string;
}

export interface AiRewriteResultDTO {
  result: string;
  mode: AiRewriteMode;
  engine: AiEngineInfo;
}

export interface AiMessageInsightDTO {
  messageId: string;
  action: AiMessageAction;
  result: string;
  bullets?: string[];
  engine: AiEngineInfo;
}

export interface AiAskResultDTO {
  answer: string;
  referencedMessageIds: string[];
  engine: AiEngineInfo;
}

export interface AiGeneratedPollDTO {
  question: string;
  options: string[];
  allowMultiple: boolean;
  engine: AiEngineInfo;
}

export interface AiSuggestResultDTO {
  suggestions: string[];
  engine: AiEngineInfo;
}

export interface AiChatResultDTO {
  replyMessage: MessageDTO;
  engine: AiEngineInfo;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiErrorPayload;
}

export interface UploadedAttachmentInput {
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  thumbnailUrl: string | null;
  width: number | null;
  height: number | null;
  isHd: boolean;
  durationSec?: number | null;
  waveform?: number[] | null;
}

export interface SendMessagePayload {
  tempId: string;
  conversationId: string;
  type: Exclude<MessageType, 'SYSTEM' | 'POLL' | 'GAME'>;
  content: string;
  replyToId?: string | null;
  attachments?: UploadedAttachmentInput[];
  effect?: FunTextEffect;
}

export interface SocketAck<T = unknown> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface CallInvitePayload {
  callId: string;
  conversationId: string;
  targetUserId: string;
  mode: 'audio' | 'video';
}

export interface CallSignalPayload {
  callId: string;
  conversationId: string;
  targetUserId: string;
  data: unknown;
}

export interface ClientToServerEvents {
  'message:send': (
    payload: SendMessagePayload,
    ack?: (res: SocketAck<{ tempId: string; message: MessageDTO }>) => void,
  ) => void;
  'message:delivered': (payload: {
    conversationId: string;
    messageIds: string[];
  }) => void;
  'message:seen': (
    payload: { conversationId: string; lastReadMessageId: string },
    ack?: (res: SocketAck<{ conversationId: string; unreadCount: number }>) => void,
  ) => void;
  'message:react': (
    payload: { conversationId: string; messageId: string; emoji: ReactionEmoji },
    ack?: (res: SocketAck<{ messageId: string; reactions: ReactionSummaryDTO[] }>) => void,
  ) => void;
  'typing:start': (payload: { conversationId: string }) => void;
  'typing:stop': (payload: { conversationId: string }) => void;
  'conversation:join': (payload: { conversationId: string }) => void;
  'ping:measure': (
    clientTs: number,
    ack: (echoClientTs: number, serverTs: number) => void,
  ) => void;
  // Tinh nang vui nhon
  'fun:nudge': (
    payload: { conversationId: string },
    ack?: (res: SocketAck<{ nudged: boolean }>) => void,
  ) => void;
  'fun:emoji_burst': (payload: { conversationId: string; emoji: string }) => void;
  // WebRTC Call Signaling
  'call:invite': (payload: CallInvitePayload) => void;
  'call:accept': (payload: {
    callId: string;
    conversationId: string;
    callerId: string;
  }) => void;
  'call:reject': (payload: {
    callId: string;
    conversationId: string;
    callerId: string;
    reason?: string;
  }) => void;
  'call:end': (payload: {
    callId: string;
    conversationId: string;
    targetUserId: string;
    durationSec?: number;
  }) => void;
  'call:offer': (payload: CallSignalPayload) => void;
  'call:answer': (payload: CallSignalPayload) => void;
  'call:ice': (payload: CallSignalPayload) => void;
}

export interface ServerToClientEvents {
  'message:new': (payload: { conversationId: string; message: MessageDTO }) => void;
  'message:edited': (payload: {
    conversationId: string;
    messageId: string;
    content: string;
    editedAt: string;
  }) => void;
  'message:status': (payload: {
    conversationId: string;
    upToMessageId: string;
    status: Extract<MessageStatus, 'DELIVERED' | 'SEEN'>;
    userId: string;
    timestamp: string;
  }) => void;
  'message:reaction': (payload: {
    conversationId: string;
    messageId: string;
    reactions: ReactionSummaryDTO[];
  }) => void;
  'message:recalled': (payload: {
    conversationId: string;
    messageId: string;
    recalledAt: string;
  }) => void;
  'message:pinned': (payload: {
    conversationId: string;
    messageId: string;
    pinned: boolean;
    pinnedItem: PinnedMessageDTO | null;
  }) => void;
  'poll:updated': (payload: {
    conversationId: string;
    messageId: string;
    poll: PollDTO;
  }) => void;
  'game:updated': (payload: {
    conversationId: string;
    message: MessageDTO;
  }) => void;
  'conversation:updated': (payload: {
    conversation: ConversationSummaryDTO;
  }) => void;
  'typing:update': (payload: {
    conversationId: string;
    userId: string;
    displayName: string;
    isTyping: boolean;
  }) => void;
  'presence:update': (payload: {
    userId: string;
    isOnline: boolean;
    lastSeenAt: string | null;
  }) => void;
  'friend:request': (payload: { friendship: FriendshipDTO }) => void;
  'friend:accepted': (payload: { friendship: FriendshipDTO }) => void;
  'friend:removed': (payload: { userId: string }) => void;
  // Tinh nang vui nhon
  'fun:nudge': (payload: {
    conversationId: string;
    senderId: string;
    senderName: string;
  }) => void;
  'fun:emoji_burst': (payload: {
    conversationId: string;
    senderId: string;
    emoji: string;
  }) => void;
  // WebRTC Call Signaling
  'call:incoming': (payload: {
    callId: string;
    conversationId: string;
    caller: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
    mode: 'audio' | 'video';
  }) => void;
  'call:accepted': (payload: {
    callId: string;
    conversationId: string;
    peerId: string;
  }) => void;
  'call:rejected': (payload: {
    callId: string;
    conversationId: string;
    reason?: string;
  }) => void;
  'call:ended': (payload: {
    callId: string;
    conversationId: string;
  }) => void;
  'call:offer': (payload: { callId: string; fromUserId: string; data: unknown }) => void;
  'call:answer': (payload: { callId: string; fromUserId: string; data: unknown }) => void;
  'call:ice': (payload: { callId: string; fromUserId: string; data: unknown }) => void;
}
