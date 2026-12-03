import { create } from 'zustand';

export type SocketConnectionState =
  | 'connected'
  | 'connecting'
  | 'reconnecting'
  | 'disconnected';

interface NetworkState {
  isBrowserOnline: boolean;
  socketStatus: SocketConnectionState;
  socketRttMs: number | null;
  setBrowserOnline: (online: boolean) => void;
  setSocketStatus: (status: SocketConnectionState) => void;
  setSocketRttMs: (rtt: number | null) => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isBrowserOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  socketStatus: 'disconnected',
  socketRttMs: null,
  setBrowserOnline: (isBrowserOnline) => set({ isBrowserOnline }),
  setSocketStatus: (socketStatus) => set({ socketStatus }),
  setSocketRttMs: (socketRttMs) => set({ socketRttMs }),
}));
