import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import { useCallStore } from '@/stores/useCallStore';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';

interface CallOverlayProps {
  localVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  remoteVideoRef: React.MutableRefObject<HTMLVideoElement | null>;
  attachMediaToElements: () => void;
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  localVideoRef,
  remoteVideoRef,
  attachMediaToElements,
  onAccept,
  onReject,
  onEnd,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
}) => {
  const {
    status,
    mode,
    peer,
    connectedAt,
    micMuted,
    camOff,
    screenSharing,
  } = useCallStore();
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (status !== 'idle') {
      attachMediaToElements();
    }
  }, [status, attachMediaToElements]);

  useEffect(() => {
    if (status !== 'connected' || !connectedAt) {
      setElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - connectedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status, connectedAt]);

  if (status === 'idle' || !peer) return null;

  const mins = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const secs = String(elapsedSec % 60).padStart(2, '0');

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xl p-4"
    >
      <div className="glass-panel-strong relative flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl p-6 text-center shadow-2xl">
        {/* Video view */}
        <div className="relative mb-5 aspect-video w-full overflow-hidden rounded-2xl bg-black/50 border border-white/10 flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="h-full w-full object-cover"
          />

          {status !== 'connected' || mode === 'audio' ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-background/60 to-background/90">
              <UserAvatar
                name={peer.displayName}
                avatarUrl={peer.avatarUrl}
                seed={peer.id}
                size="xl"
                className={status !== 'connected' ? 'animate-pulse' : ''}
              />
              <div>
                <h3 className="font-display text-xl font-bold">{peer.displayName}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {status === 'incoming'
                    ? mode === 'video'
                      ? 'Cuộc gọi Video đến...'
                      : 'Cuộc gọi thoại đến...'
                    : status === 'outgoing'
                      ? 'Đang đổ chuông...'
                      : `${mins}:${secs}`}
                </p>
              </div>
            </div>
          ) : null}

          {mode === 'video' ? (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-3 right-3 h-28 w-40 rounded-xl border border-white/20 bg-black object-cover shadow-lg"
            />
          ) : null}

          {status === 'connected' && mode === 'video' ? (
            <span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 font-mono text-xs text-white backdrop-blur-md">
              {mins}:{secs}
            </span>
          ) : null}
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-3">
          {status === 'incoming' ? (
            <>
              <Button
                variant="destructive"
                size="lg"
                onClick={onReject}
                className="rounded-full px-6"
              >
                <PhoneOff className="h-5 w-5" />
                Từ chối
              </Button>
              <Button
                size="lg"
                onClick={onAccept}
                className="rounded-full bg-emerald-500 hover:bg-emerald-600 px-6"
              >
                <Phone className="h-5 w-5" />
                Nghe máy
              </Button>
            </>
          ) : (
            <>
              <Button
                variant={micMuted ? 'destructive' : 'secondary'}
                size="icon"
                onClick={onToggleMic}
                className="h-12 w-12 rounded-full"
                aria-label="Tắt bật micro"
              >
                {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </Button>

              {mode === 'video' ? (
                <>
                  <Button
                    variant={camOff ? 'destructive' : 'secondary'}
                    size="icon"
                    onClick={onToggleCamera}
                    className="h-12 w-12 rounded-full"
                    aria-label="Tắt bật camera"
                  >
                    {camOff ? (
                      <VideoOff className="h-5 w-5" />
                    ) : (
                      <Video className="h-5 w-5" />
                    )}
                  </Button>

                  <Button
                    variant={screenSharing ? 'default' : 'secondary'}
                    size="icon"
                    onClick={onToggleScreenShare}
                    className="h-12 w-12 rounded-full"
                    aria-label="Chia sẻ màn hình"
                  >
                    <MonitorUp className="h-5 w-5" />
                  </Button>
                </>
              ) : null}

              <Button
                variant="destructive"
                size="lg"
                onClick={onEnd}
                className="rounded-full px-6"
              >
                <PhoneOff className="h-5 w-5" />
                Kết thúc
              </Button>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};
