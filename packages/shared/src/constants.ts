export const CONVERSATION_TYPES = {
  DIRECT: 'DIRECT',
  GROUP: 'GROUP',
  VAULT: 'VAULT',
} as const;
export type ConversationType =
  (typeof CONVERSATION_TYPES)[keyof typeof CONVERSATION_TYPES];

export const PARTICIPANT_ROLES = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
} as const;
export type ParticipantRole =
  (typeof PARTICIPANT_ROLES)[keyof typeof PARTICIPANT_ROLES];

export const FRIENDSHIP_STATUSES = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
} as const;
export type FriendshipStatus =
  (typeof FRIENDSHIP_STATUSES)[keyof typeof FRIENDSHIP_STATUSES];

export const MESSAGE_TYPES = {
  TEXT: 'TEXT',
  IMAGE: 'IMAGE',
  FILE: 'FILE',
  AUDIO: 'AUDIO',
  POLL: 'POLL',
  GAME: 'GAME',
  SYSTEM: 'SYSTEM',
} as const;
export type MessageType = (typeof MESSAGE_TYPES)[keyof typeof MESSAGE_TYPES];

export const MESSAGE_STATUSES = {
  SENDING: 'SENDING',
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  SEEN: 'SEEN',
  FAILED: 'FAILED',
} as const;
export type MessageStatus =
  (typeof MESSAGE_STATUSES)[keyof typeof MESSAGE_STATUSES];

export const ATTACHMENT_KINDS = {
  IMAGE: 'IMAGE',
  FILE: 'FILE',
  AUDIO: 'AUDIO',
} as const;
export type AttachmentKind =
  (typeof ATTACHMENT_KINDS)[keyof typeof ATTACHMENT_KINDS];

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export const GRAPHICS_MODES = ['high', 'light', 'off'] as const;
export type GraphicsMode = (typeof GRAPHICS_MODES)[number];

export const FUN_TEXT_EFFECTS = ['none', 'bounce', 'rainbow', 'confetti'] as const;
export type FunTextEffect = (typeof FUN_TEXT_EFFECTS)[number];

export const RPS_MOVES = ['ROCK', 'PAPER', 'SCISSORS'] as const;
export type RpsMove = (typeof RPS_MOVES)[number];

export const ACCENT_THEMES = {
  indigo: {
    id: 'indigo',
    label: 'Intro Prism',
    primaryHex: '#6366F1',
    secondaryHex: '#06B6D4',
    tertiaryHex: '#EC4899',
    primaryRgb: [99 / 255, 102 / 255, 241 / 255] as const,
    secondaryRgb: [6 / 255, 182 / 255, 212 / 255] as const,
    tertiaryRgb: [236 / 255, 72 / 255, 153 / 255] as const,
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald Solar',
    primaryHex: '#10B981',
    secondaryHex: '#0EA5E9',
    tertiaryHex: '#F59E0B',
    primaryRgb: [16 / 255, 185 / 255, 129 / 255] as const,
    secondaryRgb: [14 / 255, 165 / 255, 233 / 255] as const,
    tertiaryRgb: [245 / 255, 158 / 255, 11 / 255] as const,
  },
  coral: {
    id: 'coral',
    label: 'Sunset Neon',
    primaryHex: '#F97316',
    secondaryHex: '#F43F5E',
    tertiaryHex: '#8B5CF6',
    primaryRgb: [249 / 255, 115 / 255, 22 / 255] as const,
    secondaryRgb: [244 / 255, 63 / 255, 94 / 255] as const,
    tertiaryRgb: [139 / 255, 92 / 255, 246 / 255] as const,
  },
  cyan: {
    id: 'cyan',
    label: 'Cyber Aurora',
    primaryHex: '#06B6D4',
    secondaryHex: '#D946EF',
    tertiaryHex: '#EAB308',
    primaryRgb: [6 / 255, 182 / 255, 212 / 255] as const,
    secondaryRgb: [217 / 255, 70 / 255, 239 / 255] as const,
    tertiaryRgb: [234 / 255, 179 / 255, 8 / 255] as const,
  },
} as const;
export type AccentThemeId = keyof typeof ACCENT_THEMES;

export const PAGINATION_DEFAULT_LIMIT = 30;
export const PAGINATION_MAX_LIMIT = 60;
export const RECALL_WINDOW_MS = 24 * 60 * 60 * 1000;

export const UPLOAD_LIMITS = {
  MAX_IMAGE_BYTES: 15 * 1024 * 1024,
  MAX_FILE_BYTES: 25 * 1024 * 1024,
  MAX_AUDIO_BYTES: 15 * 1024 * 1024,
  MAX_FILES_PER_MESSAGE: 8,
  THUMB_MAX_WIDTH: 480,
  THUMB_QUALITY: 72,
  AVATAR_SIZE: 256,
} as const;

export const AI_BOT_EMAIL = 'peekai@peek.bot';
export const LEGACY_AI_BOT_EMAIL = 'pulseai@peek.bot';

export const AI_PROVIDERS = ['auto', 'gemini', 'openai'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_REWRITE_MODES = [
  'polish',
  'concise',
  'friendly',
  'professional',
  'fix_grammar',
  'translate_en',
  'translate_vi',
  'expand',
] as const;
export type AiRewriteMode = (typeof AI_REWRITE_MODES)[number];

export const AI_MESSAGE_ACTIONS = [
  'translate_vi',
  'translate_en',
  'explain',
  'extract_tasks',
] as const;
export type AiMessageAction = (typeof AI_MESSAGE_ACTIONS)[number];
