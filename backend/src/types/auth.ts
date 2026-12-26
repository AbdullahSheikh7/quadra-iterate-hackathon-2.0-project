export interface AuthContext {
  userId: string;
  sessionId: string;
  universityId: string;
  roles: string[];
  permissions: string[];
  tokenVersion: number;
  isPlatformAdmin: boolean;
  alumniAt: Date | null;
  displayName: string;
  universityEmail: string;
}

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}
