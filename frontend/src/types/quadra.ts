export type NavTab = 'home' | 'explore' | 'messages' | 'profile';

export type FeedFilter =
  | 'all'
  | 'for-you'
  | 'REEL'
  | 'ACHIEVEMENT'
  | 'INTERNSHIP'
  | 'STARTUP'
  | 'FACULTY';

export type PostKind = 'POST' | 'REEL' | 'ACHIEVEMENT' | 'INTERNSHIP' | 'STARTUP' | 'FACULTY';

export type PostVisibility =
  | 'PUBLIC'
  | 'UNIVERSITY'
  | 'BATCH'
  | 'DEPARTMENT'
  | 'SECTION'
  | 'GROUP'
  | 'PRIVATE';

export interface UserProfile {
  displayName?: string | null;
  headline?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  instagramUrl?: string | null;
  whatsappNumber?: string | null;
  currentRole?: string | null;
  company?: string | null;
  city?: string | null;
}

export interface AuthUser {
  id: string;
  universityId: string;
  universityIdNumber?: string;
  universityName?: string;
  universityDomain?: string;
  email?: string;
  roles?: string[];
  permissions?: string[];
  isPlatformAdmin?: boolean;
  alumniAt?: string | null;
  displayName?: string;
  avatarUrl?: string | null;
  headline?: string | null;
  bio?: string | null;
  profile?: UserProfile | null;
  cohort?: {
    batchName?: string | null;
    departmentName?: string | null;
    sectionName?: string | null;
  } | null;
}

export interface PostMedia {
  id?: string;
  url: string;
  type: 'image' | 'video';
  width?: number | null;
  height?: number | null;
  alt?: string | null;
}

export interface PostAuthor {
  id: string;
  displayName: string;
  headline?: string | null;
  avatarUrl?: string | null;
  universityIdNumber?: string | null;
  alumni?: boolean;
}

export interface Post {
  id: string;
  kind: PostKind;
  visibility: PostVisibility;
  title?: string | null;
  body: string;
  createdAt: string;
  updatedAt?: string;
  author: PostAuthor;
  media: PostMedia[];
  counts: {
    likes: number;
    comments: number;
    shares: number;
    bookmarks: number;
    reactions?: number;
  };
  viewerReaction: string | null;
  viewerBookmarked: boolean;
  isRecommended?: boolean;
  reason?: string;
}

export interface CommentItem {
  id: string;
  body: string;
  createdAt: string;
  author: {
    id: string;
    displayName: string;
    avatarUrl?: string | null;
    headline?: string | null;
  };
}

export interface GroupItem {
  id: string;
  name: string;
  type: string;
  description?: string | null;
  memberCount?: number;
  isMember?: boolean;
}

export interface ChatMessage {
  id: string;
  groupId?: string;
  body: string;
  createdAt: string;
  attachmentUrl?: string | null;
  author: {
    id: string;
    displayName: string;
    avatarUrl?: string | null;
  };
}

export interface NotificationItem {
  id: string;
  type?: string;
  title: string;
  body: string;
  readAt?: string | null;
  createdAt: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  body: string;
  category: string;
  pinned?: boolean;
  createdAt: string;
}

export interface LabItem {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  departmentName?: string | null;
  leadName?: string | null;
}

export interface HubOverview {
  noticeCount: number;
  openLabs: number;
  pinnedNotices?: NoticeItem[];
}

export interface SocietyItem {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  category?: string | null;
  memberCount?: number;
  isMember?: boolean;
}

export interface ElectionItem {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  endsAt?: string | null;
}

export interface ListingItem {
  id: string;
  title: string;
  description?: string | null;
  priceCents?: number;
  currency?: string;
  category?: string;
  condition?: string;
  status?: string;
}

export interface StartupItem {
  id: string;
  name: string;
  tagline?: string | null;
  stage?: string;
  lookingFor?: string | null;
}

export interface CarpoolItem {
  id: string;
  origin: string;
  destination: string;
  departureAt: string;
  seatsAvailable: number;
  fareCents?: number | null;
  driver?: {
    displayName: string;
    avatarUrl?: string | null;
  };
}

export interface AlumniItem {
  id: string;
  displayName: string;
  headline?: string | null;
  currentRole?: string | null;
  company?: string | null;
  city?: string | null;
  avatarUrl?: string | null;
  graduationYear?: number | null;
}

export interface AiResult {
  output: string;
  provider?: string;
  model?: string;
  disclaimer?: string;
}

export interface StoryItem {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  cover: string;
  caption: string;
  isLive?: boolean;
  tag: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info';
}
