import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@pulsechat/shared';
import { useNetworkStore } from '@/stores/useNetworkStore';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: TypedClientSocket | null = null;
let currentToken: string | null = null;

export function connectPulseSocket(token: string): TypedClientSocket {
  if (socketInstance && currentToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  disconnectPulseSocket();
  currentToken = token;

  const { setSocketStatus } = useNetworkStore.getState();
  setSocketStatus('connecting');

  const origin = import.meta.env.VITE_API_ORIGIN || window.location.origin;
  const socket: TypedClientSocket = io(origin, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
  });

  socket.on('connect', () => {
    useNetworkStore.getState().setSocketStatus('connected');
  });

  socket.on('disconnect', () => {
    useNetworkStore.getState().setSocketStatus('disconnected');
  });

  socket.io.on('reconnect_attempt', () => {
    useNetworkStore.getState().setSocketStatus('reconnecting');
  });

  socket.io.on('reconnect', () => {
    useNetworkStore.getState().setSocketStatus('connected');
  });

  socket.on('connect_error', () => {
    useNetworkStore.getState().setSocketStatus('reconnecting');
  });

  socketInstance = socket;
  return socket;
}

export function getPulseSocket(): TypedClientSocket | null {
  return socketInstance;
}

export function disconnectPulseSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
  currentToken = null;
  useNetworkStore.getState().setSocketStatus('disconnected');
  useNetworkStore.getState().setSocketRttMs(null);
}
