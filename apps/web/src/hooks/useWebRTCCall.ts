import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { UserPublic } from '@pulsechat/shared';
import { getPulseSocket } from '@/lib/socket';
import { soundFx } from '@/lib/soundFx';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCallStore } from '@/stores/useCallStore';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function useWebRTCCall() {
  const token = useAuthStore((s) => s.token);
  const callStatus = useCallStore((s) => s.status);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const cleanupPeerAndStreams = useCallback(() => {
    pendingIceRef.current = [];
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((t) => t.stop());
      remoteStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  }, []);

  const attachMediaToElements = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, []);

  const obtainLocalMedia = useCallback(async (mode: 'audio' | 'video') => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      localStreamRef.current = stream;
      return stream;
    } catch {
      // Thu fallback chi lay audio neu khong co camera
      if (mode === 'video') {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          toast.warning('Không tìm thấy webcam — chuyển sang gọi thoại micro');
          localStreamRef.current = audioOnly;
          return audioOnly;
        } catch {
          // Bo qua ben duoi
        }
      }
      toast.warning(
        'Không thể truy cập micro/camera — cuộc gọi tiếp tục ở chế độ chỉ nghe',
      );
      return null;
    }
  }, []);

  const createPeerConnection = useCallback(
    (callId: string, conversationId: string, targetUserId: string) => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.ontrack = (ev) => {
        for (const track of ev.streams[0]?.getTracks() ?? [ev.track]) {
          remoteStream.addTrack(track);
        }
        attachMediaToElements();
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          getPulseSocket()?.emit('call:ice', {
            callId,
            conversationId,
            targetUserId,
            data: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          useCallStore.getState().markConnected();
        }
      };

      pcRef.current = pc;
      attachMediaToElements();
      return pc;
    },
    [attachMediaToElements],
  );

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const candidate of queue) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
    }
  }, []);

  // Phat nhac chuong khi co cuoc goi den
  useEffect(() => {
    if (callStatus !== 'incoming') return;
    soundFx.playRingPulse();
    const timer = window.setInterval(() => soundFx.playRingPulse(), 1800);
    return () => window.clearInterval(timer);
  }, [callStatus]);

  useEffect(() => {
    if (!token) {
      cleanupPeerAndStreams();
      useCallStore.getState().resetCall();
      return;
    }

    const sock = getPulseSocket();
    if (!sock) return;

    const onIncoming = (payload: {
      callId: string;
      conversationId: string;
      caller: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
      mode: 'audio' | 'video';
    }) => {
      const state = useCallStore.getState();
      if (state.status !== 'idle') {
        sock.emit('call:reject', {
          callId: payload.callId,
          conversationId: payload.conversationId,
          callerId: payload.caller.id,
          reason: 'busy',
        });
        return;
      }
      state.setIncomingCall(payload);
    };

    const onAccepted = async (payload: {
      callId: string;
      conversationId: string;
      peerId: string;
    }) => {
      const state = useCallStore.getState();
      if (state.callId !== payload.callId) return;

      const pc = createPeerConnection(
        payload.callId,
        payload.conversationId,
        payload.peerId,
      );
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sock.emit('call:offer', {
        callId: payload.callId,
        conversationId: payload.conversationId,
        targetUserId: payload.peerId,
        data: offer,
      });
      state.markConnected();
    };

    const onOffer = async (payload: {
      callId: string;
      fromUserId: string;
      data: RTCSessionDescriptionInit;
    }) => {
      const state = useCallStore.getState();
      if (state.callId !== payload.callId || !state.conversationId) return;

      const pc =
        pcRef.current ||
        createPeerConnection(payload.callId, state.conversationId, payload.fromUserId);

      await pc.setRemoteDescription(new RTCSessionDescription(payload.data));
      await flushPendingIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sock.emit('call:answer', {
        callId: payload.callId,
        conversationId: state.conversationId,
        targetUserId: payload.fromUserId,
        data: answer,
      });
      state.markConnected();
    };

    const onAnswer = async (payload: {
      callId: string;
      data: RTCSessionDescriptionInit;
    }) => {
      const pc = pcRef.current;
      if (!pc || useCallStore.getState().callId !== payload.callId) return;
      await pc.setRemoteDescription(new RTCSessionDescription(payload.data));
      await flushPendingIce(pc);
    };

    const onIce = async (payload: {
      callId: string;
      data: RTCIceCandidateInit;
    }) => {
      if (useCallStore.getState().callId !== payload.callId) return;
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingIceRef.current.push(payload.data);
        return;
      }
      await pc.addIceCandidate(new RTCIceCandidate(payload.data)).catch(() => undefined);
    };

    const onRejected = (payload: { reason?: string }) => {
      toast.info(
        payload.reason === 'busy'
          ? 'Người nhận đang ở trong một cuộc gọi khác'
          : 'Người nhận đã từ chối cuộc gọi',
      );
      cleanupPeerAndStreams();
      useCallStore.getState().resetCall();
    };

    const onEnded = () => {
      toast.info('Cuộc gọi đã kết thúc');
      cleanupPeerAndStreams();
      useCallStore.getState().resetCall();
    };

    sock.on('call:incoming', onIncoming);
    sock.on('call:accepted', onAccepted);
    sock.on('call:offer', onOffer as (p: { callId: string; fromUserId: string; data: unknown }) => void);
    sock.on('call:answer', onAnswer as (p: { callId: string; fromUserId: string; data: unknown }) => void);
    sock.on('call:ice', onIce as (p: { callId: string; fromUserId: string; data: unknown }) => void);
    sock.on('call:rejected', onRejected);
    sock.on('call:ended', onEnded);

    return () => {
      sock.off('call:incoming', onIncoming);
      sock.off('call:accepted', onAccepted);
      sock.off('call:offer', onOffer as (p: { callId: string; fromUserId: string; data: unknown }) => void);
      sock.off('call:answer', onAnswer as (p: { callId: string; fromUserId: string; data: unknown }) => void);
      sock.off('call:ice', onIce as (p: { callId: string; fromUserId: string; data: unknown }) => void);
      sock.off('call:rejected', onRejected);
      sock.off('call:ended', onEnded);
    };
  }, [token, createPeerConnection, flushPendingIce, cleanupPeerAndStreams]);

  const startCall = useCallback(
    async (params: {
      conversationId: string;
      peer: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
      mode: 'audio' | 'video';
    }) => {
      const sock = getPulseSocket();
      if (!sock?.connected) {
        toast.error('Cần kết nối mạng để thực hiện cuộc gọi');
        return;
      }

      const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await obtainLocalMedia(params.mode);
      useCallStore.getState().setOutgoingCall({
        callId,
        conversationId: params.conversationId,
        mode: params.mode,
        peer: params.peer,
      });

      sock.emit('call:invite', {
        callId,
        conversationId: params.conversationId,
        targetUserId: params.peer.id,
        mode: params.mode,
      });
    },
    [obtainLocalMedia],
  );

  const acceptCall = useCallback(async () => {
    const state = useCallStore.getState();
    if (!state.callId || !state.conversationId || !state.peer) return;
    await obtainLocalMedia(state.mode);
    createPeerConnection(state.callId, state.conversationId, state.peer.id);
    getPulseSocket()?.emit('call:accept', {
      callId: state.callId,
      conversationId: state.conversationId,
      callerId: state.peer.id,
    });
    state.markConnected();
  }, [obtainLocalMedia, createPeerConnection]);

  const rejectCall = useCallback(() => {
    const state = useCallStore.getState();
    if (state.callId && state.conversationId && state.peer) {
      getPulseSocket()?.emit('call:reject', {
        callId: state.callId,
        conversationId: state.conversationId,
        callerId: state.peer.id,
      });
    }
    cleanupPeerAndStreams();
    state.resetCall();
  }, [cleanupPeerAndStreams]);

  const endCall = useCallback(() => {
    const state = useCallStore.getState();
    const durationSec = state.connectedAt
      ? Math.max(1, Math.round((Date.now() - state.connectedAt) / 1000))
      : undefined;

    if (state.callId && state.conversationId && state.peer) {
      getPulseSocket()?.emit('call:end', {
        callId: state.callId,
        conversationId: state.conversationId,
        targetUserId: state.peer.id,
        durationSec,
      });
    }
    cleanupPeerAndStreams();
    state.resetCall();
  }, [cleanupPeerAndStreams]);

  const toggleMic = useCallback(() => {
    const next = !useCallStore.getState().micMuted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    useCallStore.getState().setMicMuted(next);
  }, []);

  const toggleCamera = useCallback(() => {
    const next = !useCallStore.getState().camOff;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    useCallStore.getState().setCamOff(next);
  }, []);

  const toggleScreenShare = useCallback(async () => {
    const state = useCallStore.getState();
    const pc = pcRef.current;
    if (!pc) return;

    if (!state.screenSharing) {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
        });
        const screenTrack = displayStream.getVideoTracks()[0];
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender && screenTrack) {
          await sender.replaceTrack(screenTrack);
          state.setScreenSharing(true);
          screenTrack.onended = () => {
            const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
            if (camTrack) {
              void sender.replaceTrack(camTrack);
            }
            useCallStore.getState().setScreenSharing(false);
          };
        }
      } catch {
        toast.info('Đã hủy chia sẻ màn hình');
      }
    } else {
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack);
      }
      state.setScreenSharing(false);
    }
  }, []);

  return {
    localVideoRef,
    remoteVideoRef,
    attachMediaToElements,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
  };
}
