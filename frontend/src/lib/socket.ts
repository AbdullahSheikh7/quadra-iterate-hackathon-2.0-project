import { io, type Socket } from 'socket.io-client';

const SOCKET_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || undefined;

export function createQuadraSocket(accessToken: string): Socket {
  return io(SOCKET_URL, {
    auth: { token: accessToken },
    transports: ['websocket', 'polling'],
  });
}
