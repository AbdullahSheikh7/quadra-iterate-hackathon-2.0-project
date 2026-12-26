import type {
  AiResult,
  AlumniItem,
  AuthUser,
  CarpoolItem,
  ChatMessage,
  CommentItem,
  ElectionItem,
  GroupItem,
  HubOverview,
  LabItem,
  ListingItem,
  NoticeItem,
  NotificationItem,
  Post,
  PostKind,
  PostVisibility,
  SocietyItem,
  StartupItem,
} from '../types/quadra';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '';
const API_PREFIX = `${API_BASE}/api/v1`;

const KEYS = {
  accessToken: 'quadra.accessToken',
  csrfToken: 'quadra.csrfToken',
  user: 'quadra.user',
};

export interface SessionBundle {
  accessToken: string;
  csrfToken: string;
  user: AuthUser;
}

export interface LoginResult {
  mfaRequired: boolean;
  mfaToken?: string;
  accessToken?: string;
  csrfToken?: string;
  user?: AuthUser;
}

export const DEMO_ACCOUNTS = [
  { name: 'Ayesha Khan', email: 'ayesha@quadra.edu.pk', role: 'Student', tenant: 'QUADRA' },
  { name: 'Hamza Raza', email: 'hamza@quadra.edu.pk', role: 'Alumni', tenant: 'QUADRA' },
  { name: 'Dr. Fatima Noor', email: 'fatima@quadra.edu.pk', role: 'Faculty', tenant: 'QUADRA' },
  { name: 'Quadra Admin', email: 'admin@quadra.edu.pk', role: 'Admin', tenant: 'QUADRA' },
  { name: 'Usman Tariq', email: 'usman@metro.edu.pk', role: 'Student', tenant: 'Metro' },
];

export const DEMO_PASSWORD = 'QuadraDev!2026';

export function getStoredSession(): {
  accessToken: string;
  csrfToken: string;
  user: AuthUser | null;
} {
  try {
    const rawUser = sessionStorage.getItem(KEYS.user);
    return {
      accessToken: sessionStorage.getItem(KEYS.accessToken) || '',
      csrfToken: sessionStorage.getItem(KEYS.csrfToken) || '',
      user: rawUser ? (JSON.parse(rawUser) as AuthUser) : null,
    };
  } catch {
    return { accessToken: '', csrfToken: '', user: null };
  }
}

export function saveStoredSession(bundle: Partial<SessionBundle>) {
  if (bundle.accessToken !== undefined) {
    sessionStorage.setItem(KEYS.accessToken, bundle.accessToken);
  }
  if (bundle.csrfToken !== undefined) {
    sessionStorage.setItem(KEYS.csrfToken, bundle.csrfToken);
  }
  if (bundle.user !== undefined) {
    sessionStorage.setItem(KEYS.user, JSON.stringify(bundle.user));
  }
}

export function clearStoredSession() {
  sessionStorage.removeItem(KEYS.accessToken);
  sessionStorage.removeItem(KEYS.csrfToken);
  sessionStorage.removeItem(KEYS.user);
}

async function refreshSession(): Promise<boolean> {
  const { csrfToken } = getStoredSession();
  try {
    const res = await fetch(`${API_PREFIX}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
    });
    if (!res.ok) return false;
    const data = (await res.json()) as Partial<SessionBundle>;
    saveStoredSession(data);
    return true;
  } catch {
    return false;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  retry?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method || 'GET';
  const authenticated = options.auth !== false;
  const { accessToken, csrfToken } = getStoredSession();

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (authenticated && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (csrfToken && method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken;
  }

  const url = path.startsWith('http') ? path : `${API_PREFIX}${path}`;
  const response = await fetch(url, {
    method,
    headers,
    credentials: 'include',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (
    response.status === 401 &&
    authenticated &&
    options.retry !== false &&
    !path.includes('/auth/refresh') &&
    !path.includes('/auth/login')
  ) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return request<T>(path, { ...options, retry: false });
    }
    clearStoredSession();
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const errObj = payload as { error?: { message?: string }; message?: string } | null;
    const message =
      errObj?.error?.message || errObj?.message || `Request failed (HTTP ${response.status})`;
    throw new Error(message);
  }

  return payload as T;
}

export const api = {
  // Auth
  login(email: string, password: string) {
    return request<LoginResult>('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    });
  },
  mfaLogin(mfaToken: string, code: string) {
    return request<LoginResult>('/auth/mfa/login', {
      method: 'POST',
      auth: false,
      body: { mfaToken, code },
    });
  },
  register(payload: {
    universityIdNumber: string;
    email: string;
    password: string;
    displayName?: string;
  }) {
    return request<{ message: string; verificationToken?: string }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: payload,
    });
  },
  me() {
    return request<{ user: AuthUser }>('/auth/me');
  },
  logout() {
    return request<void>('/auth/logout', { method: 'POST' });
  },

  // Feed & Recommendations
  getFeed(params: { limit?: number; cursor?: string; kind?: string; q?: string } = {}) {
    const search = new URLSearchParams();
    search.set('limit', String(params.limit ?? 20));
    if (params.cursor) search.set('cursor', params.cursor);
    if (params.kind) search.set('kind', params.kind);
    if (params.q) search.set('q', params.q);
    return request<{ items: Post[]; nextCursor: string | null; hasMore?: boolean }>(
      `/feed?${search.toString()}`,
    );
  },
  getReels(cursor?: string) {
    const search = new URLSearchParams({ limit: '20' });
    if (cursor) search.set('cursor', cursor);
    return request<{ items: Post[]; nextCursor: string | null }>(`/feed/reels?${search.toString()}`);
  },
  getRecommendations() {
    return request<{ items: Post[] }>('/recommendations?refresh=true');
  },
  createPost(payload: {
    kind?: PostKind;
    title?: string;
    body: string;
    visibility?: PostVisibility;
    media?: Array<{ url: string; type: 'image' | 'video'; alt?: string }>;
  }) {
    return request<{ post: Post }>('/feed', { method: 'POST', body: payload });
  },
  deletePost(id: string) {
    return request<void>(`/feed/${id}`, { method: 'DELETE' });
  },
  reactToPost(id: string, type: 'LIKE' | 'LOVE' | 'CELEBRATE' | 'SUPPORT' = 'LIKE') {
    return request<{ viewerReaction: string | null; likes: number }>(`/feed/${id}/reactions`, {
      method: 'POST',
      body: { type },
    });
  },
  toggleBookmark(id: string) {
    return request<{ bookmarked: boolean; bookmarks: number }>(`/feed/${id}/bookmark`, {
      method: 'POST',
    });
  },
  getComments(postId: string) {
    return request<{ items: CommentItem[] }>(`/feed/${postId}/comments`);
  },
  addComment(postId: string, body: string) {
    return request<{ comment: CommentItem }>(`/feed/${postId}/comments`, {
      method: 'POST',
      body: { body },
    });
  },

  // Groups & Chat
  getMyGroups() {
    return request<{ groups: GroupItem[] }>('/groups/mine');
  },
  getGroupMessages(groupId: string) {
    return request<{ group: GroupItem; items: ChatMessage[]; nextCursor: string | null }>(
      `/groups/${groupId}/messages?limit=50`,
    );
  },
  sendGroupMessage(groupId: string, body: string) {
    return request<{ message: ChatMessage }>(`/groups/${groupId}/messages`, {
      method: 'POST',
      body: { body },
    });
  },
  joinGroup(groupId: string) {
    return request<{ joined: boolean }>(`/groups/${groupId}/join`, { method: 'POST' });
  },

  // Profile
  updateProfile(payload: {
    displayName?: string;
    headline?: string;
    bio?: string;
    avatarUrl?: string | null;
    currentRole?: string;
    company?: string;
    city?: string;
  }) {
    return request<{ profile: AuthUser['profile'] }>('/users/me/profile', {
      method: 'PATCH',
      body: payload,
    });
  },
  getMyInterests() {
    return request<{ interests: Array<{ key: string; label: string }> }>('/users/me/interests');
  },

  // Hub & Explore
  getHubOverview() {
    return request<HubOverview>('/hub/overview');
  },
  getNotices(q?: string) {
    const search = new URLSearchParams({ limit: '20' });
    if (q) search.set('q', q);
    return request<{ items: NoticeItem[] }>(`/hub/notices?${search.toString()}`);
  },
  getLabs(q?: string) {
    const search = new URLSearchParams({ limit: '20' });
    if (q) search.set('q', q);
    return request<{ items: LabItem[] }>(`/hub/labs?${search.toString()}`);
  },
  getSocieties(q?: string) {
    const search = new URLSearchParams({ limit: '20' });
    if (q) search.set('q', q);
    return request<{ items: SocietyItem[] }>(`/societies?${search.toString()}`);
  },
  joinSociety(id: string) {
    return request<{ member: boolean }>(`/societies/${id}/join`, { method: 'POST' });
  },
  getElections() {
    return request<{ items: ElectionItem[] }>('/elections?limit=15');
  },
  getListings(q?: string) {
    const search = new URLSearchParams({ limit: '20' });
    if (q) search.set('q', q);
    return request<{ items: ListingItem[] }>(`/marketplace/listings?${search.toString()}`);
  },
  getStartups() {
    return request<{ items: StartupItem[] }>('/marketplace/startups?limit=20');
  },
  getCarpools() {
    return request<{ items: CarpoolItem[] }>('/carpools?limit=20');
  },
  getAlumni(q?: string) {
    const search = new URLSearchParams({ limit: '20' });
    if (q) search.set('q', q);
    return request<{ items: AlumniItem[] }>(`/alumni?${search.toString()}`);
  },

  // AI
  askAi(question: string) {
    return request<{ result: AiResult }>('/ai/ask', { method: 'POST', body: { question } });
  },
  generateBio(payload: { role?: string; interests?: string[]; tone?: 'professional' | 'friendly' | 'concise' }) {
    return request<{ result: AiResult }>('/ai/bio', { method: 'POST', body: payload });
  },
  getCareerAdvice(payload: { interests: string[]; skills?: string[]; targetRole?: string }) {
    return request<{ result: AiResult }>('/ai/career', { method: 'POST', body: payload });
  },
  getStudyPlan(payload: { subject: string; hoursPerDay: number; days: number; goals?: string }) {
    return request<{ result: AiResult }>('/ai/study-plan', { method: 'POST', body: payload });
  },

  // Notifications
  getNotifications() {
    return request<{ items: NotificationItem[] }>('/notifications?limit=30');
  },
  markAllNotificationsRead() {
    return request<void>('/notifications/read-all', { method: 'POST' });
  },
  markNotificationRead(id: string) {
    return request<void>(`/notifications/${id}/read`, { method: 'POST' });
  },
};
