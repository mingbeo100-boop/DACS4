import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import {
  ATTACHMENT_KINDS,
  UPLOAD_LIMITS,
  type UploadedAttachmentInput,
} from '@pulsechat/shared';
import { env } from '../config/env';
import { AppError } from './errors';

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_AUDIO_MIME = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/aac',
]);

const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.ps1',
  '.sh',
  '.vbs',
  '.js',
  '.mjs',
  '.cjs',
  '.dll',
  '.scr',
]);

export function ensureUploadDirs(): void {
  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(env.THUMBS_DIR, { recursive: true });
}

export function normalizeBaseMime(mimeType: string): string {
  return mimeType.split(';')[0]?.trim().toLowerCase() || '';
}

export function isImageMime(mimeType: string): boolean {
  return ALLOWED_IMAGE_MIME.has(normalizeBaseMime(mimeType));
}

export function isAudioMime(mimeType: string): boolean {
  return ALLOWED_AUDIO_MIME.has(normalizeBaseMime(mimeType));
}

function fixFilenameEncoding(rawName: string): string {
  try {
    const utf8 = Buffer.from(rawName, 'latin1').toString('utf8');
    if (!utf8.includes('\uFFFD')) {
      return path.basename(utf8).slice(0, 200);
    }
  } catch {
    // fallback ben duoi
  }
  return path.basename(rawName).slice(0, 200);
}

export async function processUploadedImage(
  file: Express.Multer.File,
  isHd: boolean,
): Promise<UploadedAttachmentInput> {
  ensureUploadDirs();
  if (file.size > UPLOAD_LIMITS.MAX_IMAGE_BYTES) {
    throw new AppError(
      400,
      'IMAGE_TOO_LARGE',
      `Ảnh vượt quá giới hạn ${UPLOAD_LIMITS.MAX_IMAGE_BYTES / (1024 * 1024)}MB`,
    );
  }

  const fileId = crypto.randomUUID();
  const safeName = fixFilenameEncoding(file.originalname || 'image.png');
  const isGif = normalizeBaseMime(file.mimetype) === 'image/gif';

  let outputBuffer: Buffer;
  let storedFileName: string;
  let outputMime = 'image/webp';
  let width: number | null = null;
  let height: number | null = null;

  if (isGif) {
    const meta = await sharp(file.buffer, { animated: false }).metadata();
    width = meta.width ?? null;
    height = meta.height ?? null;
    outputBuffer = file.buffer;
    storedFileName = `${fileId}.gif`;
    outputMime = 'image/gif';
  } else {
    const pipeline = sharp(file.buffer).rotate();
    const oriented = isHd
      ? pipeline.webp({ quality: 92, effort: 3 })
      : pipeline
          .resize({
            width: 1600,
            height: 1600,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 82, effort: 3 });

    const { data, info } = await oriented.toBuffer({ resolveWithObject: true });
    outputBuffer = data;
    width = info.width;
    height = info.height;
    storedFileName = `${fileId}${isHd ? '_hd' : ''}.webp`;
  }

  const mainPath = path.join(env.UPLOAD_DIR, storedFileName);
  await fsp.writeFile(mainPath, outputBuffer);

  const thumbFileName = `${fileId}_thumb.webp`;
  const thumbPath = path.join(env.THUMBS_DIR, thumbFileName);
  await sharp(file.buffer)
    .rotate()
    .resize({
      width: UPLOAD_LIMITS.THUMB_MAX_WIDTH,
      withoutEnlargement: true,
    })
    .webp({ quality: UPLOAD_LIMITS.THUMB_QUALITY })
    .toFile(thumbPath);

  return {
    kind: ATTACHMENT_KINDS.IMAGE,
    fileName: safeName,
    mimeType: outputMime,
    sizeBytes: outputBuffer.byteLength,
    url: `/uploads/${storedFileName}`,
    thumbnailUrl: `/uploads/thumbs/${thumbFileName}`,
    width,
    height,
    isHd,
  };
}

export async function processAudioFile(
  file: Express.Multer.File,
  durationSec?: number | null,
  waveform?: number[] | null,
): Promise<UploadedAttachmentInput> {
  ensureUploadDirs();
  if (file.size > UPLOAD_LIMITS.MAX_AUDIO_BYTES) {
    throw new AppError(
      400,
      'AUDIO_TOO_LARGE',
      `Tin nhắn thoại vượt quá giới hạn ${UPLOAD_LIMITS.MAX_AUDIO_BYTES / (1024 * 1024)}MB`,
    );
  }

  const baseMime = normalizeBaseMime(file.mimetype);
  const ext =
    baseMime === 'audio/ogg'
      ? '.ogg'
      : baseMime === 'audio/mp4'
        ? '.m4a'
        : baseMime === 'audio/mpeg' || baseMime === 'audio/mp3'
          ? '.mp3'
          : baseMime === 'audio/wav'
            ? '.wav'
            : '.webm';

  const safeName = fixFilenameEncoding(file.originalname || `voice-note${ext}`);
  const storedFileName = `voice_${crypto.randomUUID()}${ext}`;
  await fsp.writeFile(path.join(env.UPLOAD_DIR, storedFileName), file.buffer);

  return {
    kind: ATTACHMENT_KINDS.AUDIO,
    fileName: safeName,
    mimeType: baseMime || 'audio/webm',
    sizeBytes: file.size,
    url: `/uploads/${storedFileName}`,
    thumbnailUrl: null,
    width: null,
    height: null,
    isHd: false,
    durationSec: typeof durationSec === 'number' && Number.isFinite(durationSec) ? durationSec : null,
    waveform: Array.isArray(waveform) ? waveform.slice(0, 64) : null,
  };
}

export async function processAvatarImage(
  file: Express.Multer.File,
): Promise<string> {
  ensureUploadDirs();
  if (!isImageMime(file.mimetype)) {
    throw new AppError(400, 'INVALID_AVATAR', 'Chỉ hỗ trợ ảnh JPG, PNG, WebP hoặc GIF');
  }

  const fileName = `avatar_${crypto.randomUUID()}.webp`;
  const outPath = path.join(env.UPLOAD_DIR, fileName);
  await sharp(file.buffer)
    .rotate()
    .resize(UPLOAD_LIMITS.AVATAR_SIZE, UPLOAD_LIMITS.AVATAR_SIZE, {
      fit: 'cover',
      position: 'attention',
    })
    .webp({ quality: 86 })
    .toFile(outPath);

  return `/uploads/${fileName}`;
}

export async function processGenericFile(
  file: Express.Multer.File,
): Promise<UploadedAttachmentInput> {
  ensureUploadDirs();
  if (file.size > UPLOAD_LIMITS.MAX_FILE_BYTES) {
    throw new AppError(
      400,
      'FILE_TOO_LARGE',
      `Tệp vượt quá giới hạn ${UPLOAD_LIMITS.MAX_FILE_BYTES / (1024 * 1024)}MB`,
    );
  }

  const safeName = fixFilenameEncoding(file.originalname || 'attachment.bin');
  const ext = path.extname(safeName).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) {
    throw new AppError(
      400,
      'UNSAFE_FILE_TYPE',
      'Định dạng tệp thực thi không được phép tải lên vì lý do bảo mật',
    );
  }

  const cleanExt = ext.replace(/[^a-z0-9.]/gi, '').slice(0, 12);
  const storedFileName = `${crypto.randomUUID()}${cleanExt}`;
  await fsp.writeFile(path.join(env.UPLOAD_DIR, storedFileName), file.buffer);

  return {
    kind: ATTACHMENT_KINDS.FILE,
    fileName: safeName,
    mimeType: file.mimetype || 'application/octet-stream',
    sizeBytes: file.size,
    url: `/uploads/${storedFileName}`,
    thumbnailUrl: null,
    width: null,
    height: null,
    isHd: false,
  };
}
