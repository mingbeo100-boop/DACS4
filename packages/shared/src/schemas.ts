import { z } from 'zod';
import {
  AI_MESSAGE_ACTIONS,
  AI_REWRITE_MODES,
  FUN_TEXT_EFFECTS,
  MESSAGE_TYPES,
  REACTION_EMOJIS,
  RPS_MOVES,
} from './constants';

export const registerSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').toLowerCase(),
  password: z
    .string()
    .min(6, 'Mật khẩu tối thiểu 6 ký tự')
    .max(72, 'Mật khẩu tối đa 72 ký tự'),
  displayName: z
    .string()
    .trim()
    .min(2, 'Tên hiển thị tối thiểu 2 ký tự')
    .max(50, 'Tên hiển thị tối đa 50 ký tự'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{9,15}$/, 'Số điện thoại không hợp lệ')
    .optional()
    .or(z.literal('')),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ').toLowerCase(),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Tên hiển thị tối thiểu 2 ký tự')
    .max(50, 'Tên hiển thị tối đa 50 ký tự')
    .optional(),
  bio: z.string().trim().max(160, 'Giới thiệu tối đa 160 ký tự').optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
});

export const friendRequestSchema = z.object({
  recipientId: z.string().min(1, 'Thiếu mã người nhận'),
});

export const respondFriendRequestSchema = z.object({
  action: z.enum(['ACCEPT', 'REJECT', 'CANCEL']),
});

export const createDirectConversationSchema = z.object({
  targetUserId: z.string().min(1, 'Thiếu mã người dùng'),
});

export const createGroupConversationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Tên nhóm tối thiểu 2 ký tự')
    .max(80, 'Tên nhóm tối đa 80 ký tự'),
  memberIds: z
    .array(z.string().min(1))
    .min(2, 'Nhóm cần chọn thêm ít nhất 2 thành viên'),
});

export const updateGroupConversationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Tên nhóm tối thiểu 2 ký tự')
    .max(80, 'Tên nhóm tối đa 80 ký tự')
    .optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
});

export const addGroupMembersSchema = z.object({
  userIds: z.array(z.string().min(1)).min(1, 'Chọn ít nhất 1 thành viên'),
});

export const transferOwnerSchema = z.object({
  newOwnerId: z.string().min(1, 'Thiếu mã trưởng nhóm mới'),
});

export const uploadedAttachmentInputSchema = z.object({
  kind: z.enum(['IMAGE', 'FILE', 'AUDIO']),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().nonnegative(),
  url: z.string().min(1).max(500),
  thumbnailUrl: z.string().max(500).nullable(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  isHd: z.boolean(),
  durationSec: z.number().nonnegative().nullable().optional(),
  waveform: z.array(z.number()).max(80).nullable().optional(),
});

export const sendMessageSocketSchema = z
  .object({
    tempId: z.string().min(1).max(100),
    conversationId: z.string().min(1),
    type: z.enum([
      MESSAGE_TYPES.TEXT,
      MESSAGE_TYPES.IMAGE,
      MESSAGE_TYPES.FILE,
      MESSAGE_TYPES.AUDIO,
    ]),
    content: z.string().max(8000),
    replyToId: z.string().min(1).nullable().optional(),
    attachments: z.array(uploadedAttachmentInputSchema).max(8).optional(),
    effect: z.enum(FUN_TEXT_EFFECTS).optional(),
  })
  .refine(
    (data) =>
      data.content.trim().length > 0 ||
      (data.attachments && data.attachments.length > 0),
    { message: 'Tin nhắn không được để trống' },
  );

export const editMessageSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung chỉnh sửa không được để trống')
    .max(8000),
});

export const forwardMessageSchema = z.object({
  targetConversationIds: z
    .array(z.string().min(1))
    .min(1, 'Chọn ít nhất 1 cuộc trò chuyện')
    .max(10),
});

export const createPollSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, 'Câu hỏi bình chọn tối thiểu 3 ký tự')
    .max(200),
  options: z
    .array(z.string().trim().min(1, 'Lựa chọn không được trống').max(120))
    .min(2, 'Cần ít nhất 2 lựa chọn')
    .max(8, 'Tối đa 8 lựa chọn'),
  allowMultiple: z.boolean().default(false),
});

export const votePollSchema = z.object({
  optionId: z.string().min(1),
});

export const rollFunSchema = z.object({
  kind: z.enum(['DICE', 'COIN']),
});

export const startRpsSchema = z.object({
  move: z.enum(RPS_MOVES),
});

export const playRpsSchema = z.object({
  move: z.enum(RPS_MOVES),
});

export const reactMessageSchema = z.object({
  conversationId: z.string().min(1),
  messageId: z.string().min(1),
  emoji: z.enum(REACTION_EMOJIS),
});

export const pinMessageSchema = z.object({
  messageId: z.string().min(1),
  pinned: z.boolean(),
});

export const markReadSchema = z.object({
  messageId: z.string().min(1),
});

export const aiAskSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Câu hỏi cần ít nhất 2 ký tự')
    .max(500, 'Câu hỏi tối đa 500 ký tự'),
});

export const aiRewriteSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập nội dung cần AI xử lý')
    .max(4000, 'Nội dung tối đa 4000 ký tự'),
  mode: z.enum(AI_REWRITE_MODES),
});

export const aiMessageAnalyzeSchema = z.object({
  action: z.enum(AI_MESSAGE_ACTIONS),
});

export const aiChatSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, 'Nội dung hỏi Peek AI không được để trống')
    .max(2000, 'Câu hỏi tối đa 2000 ký tự'),
  replyToId: z.string().min(1).nullable().optional(),
});

export const aiGeneratePollSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(2, 'Chủ đề tạo bình chọn tối thiểu 2 ký tự')
    .max(200, 'Chủ đề tối đa 200 ký tự'),
});

export const aiTestConnectionSchema = z.object({
  provider: z.enum(['gemini', 'openai']),
  apiKey: z.string().trim().min(8, 'API Key quá ngắn'),
  model: z.string().trim().min(2).max(120).optional(),
});
