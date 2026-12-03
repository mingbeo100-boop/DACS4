import React, { useEffect, useState } from 'react';
import { Download, Loader2, Sparkles, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { AttachmentDTO } from '@pulsechat/shared';
import { formatBytes } from '@/lib/imageCompress';
import { resolveAssetUrl } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface MediaLightboxProps {
  attachment: Pick<
    AttachmentDTO,
    'url' | 'fileName' | 'width' | 'height' | 'sizeBytes' | 'isHd'
  > | null;
  onClose: () => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  attachment,
  onClose,
}) => {
  const [zoomed, setZoomed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setZoomed(false);
    setLoaded(false);
  }, [attachment?.url]);

  useEffect(() => {
    if (!attachment) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [attachment, onClose]);

  if (!attachment) return null;

  const fullSrc = resolveAssetUrl(attachment.url);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh độ phân giải cao"
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-md animate-in fade-in-0 duration-150"
    >
      {/* Top toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between px-5 py-3.5 text-white border-b border-white/10"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="truncate text-sm font-medium">
            {attachment.fileName}
          </span>
          {attachment.isHd ? (
            <Badge className="gap-1">
              <Sparkles className="h-3 w-3" />
              HD
            </Badge>
          ) : null}
          {attachment.width && attachment.height ? (
            <span className="hidden sm:inline font-mono text-xs text-white/60">
              {attachment.width}×{attachment.height} · {formatBytes(attachment.sizeBytes)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="rounded-xl bg-white/10 p-2 hover:bg-white/20 transition-colors cursor-pointer"
            aria-label={zoomed ? 'Thu nhỏ' : 'Phóng to'}
          >
            {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
          </button>

          <a
            href={fullSrc}
            download={attachment.fileName}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-white/10 p-2 hover:bg-white/20 transition-colors"
            aria-label="Tải ảnh gốc"
          >
            <Download className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/10 p-2 hover:bg-rose-500/70 transition-colors cursor-pointer"
            aria-label="Đóng Lightbox"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Image Viewport */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-1 items-center justify-center overflow-auto p-6"
      >
        {!loaded ? (
          <div className="flex flex-col items-center gap-2 text-white/70">
            <Loader2 className="h-7 w-7 animate-spin" />
            <span className="text-xs">Đang tải ảnh gốc độ phân giải cao...</span>
          </div>
        ) : null}

        <img
          src={fullSrc}
          alt={attachment.fileName}
          onLoad={() => setLoaded(true)}
          onClick={() => setZoomed((z) => !z)}
          className={`rounded-xl shadow-2xl transition-transform duration-200 select-none ${
            loaded ? 'opacity-100' : 'opacity-0 absolute'
          } ${
            zoomed
              ? 'max-w-none cursor-zoom-out scale-125'
              : 'max-h-[84vh] max-w-[90vw] object-contain cursor-zoom-in'
          }`}
        />
      </div>
    </div>
  );
};
