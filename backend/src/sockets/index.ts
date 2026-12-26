import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { loadAuthFromToken } from '../middleware/auth.js';
import { logger } from '../lib/logger.js';
import { assertGroupAccess, sendMessage } from '../modules/groups/groups.service.js';
import type { AuthContext } from '../types/auth.js';
import { groupRoom, setSocketServer, userRoom } from './io.js';

interface SocketData {
  auth?: AuthContext;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGINS,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 1_000_000,
    pingTimeout: 25_000,
    connectTimeout: 15_000,
  });

  io.use(async (socket, next) => {
    try {
      const token =
        (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
        (typeof socket.handshake.query.token === 'string' && socket.handshake.query.token) ||
        undefined;
      if (!token) {
        next(new Error('Authentication required'));
        return;
      }
      const { auth } = await loadAuthFromToken(token);
      (socket.data as SocketData).auth = auth;
      next();
    } catch (error) {
      logger.warn({ err: error, socketId: socket.id }, 'socket authentication failed');
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const auth = (socket.data as SocketData).auth;
    if (!auth) {
      socket.disconnect(true);
      return;
    }
    socket.join(userRoom(auth.universityId, auth.userId));
    logger.debug({ userId: auth.userId, universityId: auth.universityId }, 'socket connected');

    socket.on(
      'group:join',
      async (payload: { groupId?: string }, ack?: (response: unknown) => void) => {
        try {
          if (!payload?.groupId) throw new Error('groupId is required');
          const group = await assertGroupAccess(auth, payload.groupId);
          await socket.join(groupRoom(auth.universityId, payload.groupId));
          ack?.({ ok: true, groupId: group.id });
        } catch (error) {
          logger.debug({ err: error, userId: auth.userId }, 'socket group join failed');
          ack?.({ ok: false, error: 'Unable to join group' });
        }
      },
    );

    socket.on('group:leave', (payload: { groupId?: string }) => {
      if (!payload?.groupId) return;
      socket.leave(groupRoom(auth.universityId, payload.groupId));
    });

    socket.on(
      'message:send',
      async (
        payload: { groupId?: string; body?: string; attachmentUrl?: string; replyToId?: string },
        ack?: (response: unknown) => void,
      ) => {
        try {
          if (!payload?.groupId || !payload.body) throw new Error('groupId and body are required');
          const message = await sendMessage(auth, payload.groupId, {
            body: payload.body,
            attachmentUrl: payload.attachmentUrl,
            replyToId: payload.replyToId,
          });
          ack?.({ ok: true, message });
        } catch (error) {
          logger.debug({ err: error, userId: auth.userId }, 'socket message send failed');
          ack?.({ ok: false, error: 'Unable to send message' });
        }
      },
    );

    socket.on('typing:start', (payload: { groupId?: string }) => {
      if (!payload?.groupId) return;
      socket.to(groupRoom(auth.universityId, payload.groupId)).emit('typing:start', {
        groupId: payload.groupId,
        userId: auth.userId,
        displayName: auth.displayName,
      });
    });

    socket.on('typing:stop', (payload: { groupId?: string }) => {
      if (!payload?.groupId) return;
      socket.to(groupRoom(auth.universityId, payload.groupId)).emit('typing:stop', {
        groupId: payload.groupId,
        userId: auth.userId,
      });
    });

    socket.on('disconnect', (reason) => {
      logger.debug({ userId: auth.userId, reason }, 'socket disconnected');
    });
  });

  setSocketServer(io);
  return io;
}

export async function socketHealth(): Promise<{ ok: boolean; connections: number }> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, connections: 0 };
  } catch {
    return { ok: false, connections: 0 };
  }
}
