import { create } from 'zustand';
import type { UserPublic } from '@pulsechat/shared';

export type CallStatus = 'idle' | 'outgoing' | 'incoming' | 'connected';

interface CallState {
  status: CallStatus;
  callId: string | null;
  conversationId: string | null;
  mode: 'audio' | 'video';
  peer: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'> | null;
  connectedAt: number | null;
  micMuted: boolean;
  camOff: boolean;
  screenSharing: boolean;

  setOutgoingCall: (params: {
    callId: string;
    conversationId: string;
    mode: 'audio' | 'video';
    peer: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
  }) => void;
  setIncomingCall: (params: {
    callId: string;
    conversationId: string;
    mode: 'audio' | 'video';
    caller: Pick<UserPublic, 'id' | 'displayName' | 'avatarUrl'>;
  }) => void;
  markConnected: () => void;
  setMicMuted: (muted: boolean) => void;
  setCamOff: (off: boolean) => void;
  setScreenSharing: (sharing: boolean) => void;
  resetCall: () => void;
}

export const useCallStore = create<CallState>((set) => ({
  status: 'idle',
  callId: null,
  conversationId: null,
  mode: 'video',
  peer: null,
  connectedAt: null,
  micMuted: false,
  camOff: false,
  screenSharing: false,

  setOutgoingCall: ({ callId, conversationId, mode, peer }) =>
    set({
      status: 'outgoing',
      callId,
      conversationId,
      mode,
      peer,
      connectedAt: null,
      micMuted: false,
      camOff: mode === 'audio',
      screenSharing: false,
    }),

  setIncomingCall: ({ callId, conversationId, mode, caller }) =>
    set({
      status: 'incoming',
      callId,
      conversationId,
      mode,
      peer: caller,
      connectedAt: null,
      micMuted: false,
      camOff: mode === 'audio',
      screenSharing: false,
    }),

  markConnected: () =>
    set((s) => ({
      status: 'connected',
      connectedAt: s.connectedAt ?? Date.now(),
    })),

  setMicMuted: (micMuted) => set({ micMuted }),
  setCamOff: (camOff) => set({ camOff }),
  setScreenSharing: (screenSharing) => set({ screenSharing }),

  resetCall: () =>
    set({
      status: 'idle',
      callId: null,
      conversationId: null,
      mode: 'video',
      peer: null,
      connectedAt: null,
      micMuted: false,
      camOff: false,
      screenSharing: false,
    }),
}));
