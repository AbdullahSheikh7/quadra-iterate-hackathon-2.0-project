import type { Server } from 'socket.io';

let ioInstance: Server | undefined;

export function setSocketServer(io: Server): void {
  ioInstance = io;
}

export function getSocketServer(): Server | undefined {
  return ioInstance;
}

export function groupRoom(universityId: string, groupId: string): string {
  return `u:${universityId}:group:${groupId}`;
}

export function userRoom(universityId: string, userId: string): string {
  return `u:${universityId}:user:${userId}`;
}

export function electionRoom(universityId: string, electionId: string): string {
  return `u:${universityId}:election:${electionId}`;
}

export function emitToGroup(
  universityId: string,
  groupId: string,
  event: string,
  payload: unknown,
): void {
  ioInstance?.to(groupRoom(universityId, groupId)).emit(event, payload);
}

export function emitToUser(
  universityId: string,
  userId: string,
  event: string,
  payload: unknown,
): void {
  ioInstance?.to(userRoom(universityId, userId)).emit(event, payload);
}

export function emitToElection(
  universityId: string,
  electionId: string,
  event: string,
  payload: unknown,
): void {
  ioInstance?.to(electionRoom(universityId, electionId)).emit(event, payload);
}
