import { Router } from 'express';
import multer from 'multer';
import { UPLOAD_LIMITS, type UploadedAttachmentInput } from '@pulsechat/shared';
import { AppError, asyncHandler } from '../lib/errors';
import {
  isAudioMime,
  isImageMime,
  processAudioFile,
  processGenericFile,
  processUploadedImage,
} from '../lib/media';
import { requireAuth } from '../middlewares/auth';
import { uploadLimiter } from '../middlewares/rateLimiter';

const router = Router();

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: UPLOAD_LIMITS.MAX_FILE_BYTES,
    files: UPLOAD_LIMITS.MAX_FILES_PER_MESSAGE,
  },
});

router.post(
  '/media',
  requireAuth,
  uploadLimiter,
  mediaUpload.array('files', UPLOAD_LIMITS.MAX_FILES_PER_MESSAGE),
  asyncHandler(async (req, res) => {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files || files.length === 0) {
      throw new AppError(400, 'NO_FILES', 'Vui lòng chọn ít nhất một tệp để tải lên');
    }

    const isHd =
      req.body?.hd === 'true' ||
      req.body?.hd === true ||
      req.query?.hd === 'true';

    const rawDuration = req.body?.durationSec;
    const durationSec =
      typeof rawDuration === 'string' && rawDuration
        ? Number.parseFloat(rawDuration)
        : null;

    let waveform: number[] | null = null;
    if (typeof req.body?.waveform === 'string' && req.body.waveform) {
      try {
        const parsed = JSON.parse(req.body.waveform);
        if (Array.isArray(parsed)) {
          waveform = parsed.filter((n) => typeof n === 'number');
        }
      } catch {
        waveform = null;
      }
    }

    const attachments: UploadedAttachmentInput[] = [];
    for (const file of files) {
      if (isImageMime(file.mimetype)) {
        attachments.push(await processUploadedImage(file, isHd));
      } else if (isAudioMime(file.mimetype)) {
        attachments.push(await processAudioFile(file, durationSec, waveform));
      } else {
        attachments.push(await processGenericFile(file));
      }
    }

    res.status(201).json({
      success: true,
      data: { attachments },
    });
  }),
);

export const uploadRoutes = router;
