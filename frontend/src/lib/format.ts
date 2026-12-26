import type { StoryItem } from '../types/quadra';

export const COVER_FALLBACKS = [
  '/assets/post-architecture.svg',
  '/assets/post-ceramics.svg',
  '/assets/post-coast.svg',
  '/assets/post-coffee.svg',
  '/assets/reel-matcha.svg',
  '/assets/reel-rooftop.svg',
  '/assets/reel-studio.svg',
];

export const AVATAR_FALLBACKS = [
  '/assets/avatar-maya.svg',
  '/assets/avatar-devon.svg',
  '/assets/avatar-liam.svg',
  '/assets/avatar-nadia.svg',
];

export const BANNER_FALLBACKS = [
  '/assets/cover-maya.svg',
  '/assets/cover-devon.svg',
  '/assets/cover-nadia.svg',
];

export const CAMPUS_STORIES: StoryItem[] = [
  {
    id: 'story-1',
    name: 'Brian S',
    handle: '@brians_cs',
    avatar: '/assets/avatar-devon.svg',
    cover: '/assets/reel-studio.svg',
    caption: 'Live from Robotics Lab Demo Day — autonomous rover trials starting now!',
    isLive: true,
    tag: 'AI & Robotics',
  },
  {
    id: 'story-2',
    name: 'Jennie',
    handle: '@jennie.art',
    avatar: '/assets/avatar-maya.svg',
    cover: '/assets/post-ceramics.svg',
    caption: 'Golden hour at the central quad courtyard before design studio.',
    tag: 'Campus Life',
  },
  {
    id: 'story-3',
    name: 'James',
    handle: '@james_dev',
    avatar: '/assets/avatar-liam.svg',
    cover: '/assets/reel-rooftop.svg',
    caption: 'ACM Hackathon sprint team locked in for the final 6 hours.',
    tag: 'Hackathon',
  },
  {
    id: 'story-4',
    name: 'Roés',
    handle: '@roes.arch',
    avatar: '/assets/avatar-nadia.svg',
    cover: '/assets/post-architecture.svg',
    caption: 'Minimalist studio exhibition space open in Block C until 6 PM.',
    tag: 'Exhibition',
  },
  {
    id: 'story-5',
    name: 'Alumni',
    handle: '@quadra.alumni',
    avatar: '/assets/avatar-maya.svg',
    cover: '/assets/post-coast.svg',
    caption: 'Summer internship mentorship referrals open for 2026 graduates.',
    tag: 'Mentorship',
  },
];

export const PROFILE_GALLERY_FALLBACK = [
  {
    id: 'g-1',
    url: '/assets/post-architecture.svg',
    views: '2.2K',
    label: 'Studio Lounge',
  },
  {
    id: 'g-2',
    url: '/assets/post-ceramics.svg',
    views: '2.28K',
    label: 'Ceramic Craft',
  },
  {
    id: 'g-3',
    url: '/assets/reel-matcha.svg',
    views: '1.9K',
    label: 'Morning Brew',
  },
  {
    id: 'g-4',
    url: '/assets/post-coast.svg',
    views: '3.4K',
    label: 'Horizon Walk',
  },
];

export function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 100000;
  }
  return Math.abs(hash);
}

export function getPostCover(id: string, mediaUrl?: string | null): string {
  if (mediaUrl) return mediaUrl;
  return COVER_FALLBACKS[hashSeed(id) % COVER_FALLBACKS.length];
}

export function getAvatar(id: string, avatarUrl?: string | null): string {
  if (avatarUrl) return avatarUrl;
  return AVATAR_FALLBACKS[hashSeed(id) % AVATAR_FALLBACKS.length];
}

export function initials(name?: string | null): string {
  const parts = String(name || 'Q')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] || 'Q') + (parts[1]?.[0] || '')).toUpperCase().slice(0, 2);
}

export function formatCount(count?: number | null): string {
  const n = Number(count ?? 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

export function timeAgo(value?: string | null): string {
  if (!value) return 'just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'recently';
  const sec = Math.max(1, Math.round((Date.now() - date.getTime()) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.round(hr / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

export function formatMoney(cents?: number | null, currency = 'PKR'): string {
  if (typeof cents !== 'number') return 'Free';
  if (cents === 0) return 'Free';
  return `${currency} ${(cents / 100).toLocaleString()}`;
}

export function toHandle(displayName?: string | null, idNumber?: string | null): string {
  if (idNumber) return `@${idNumber.toLowerCase().replace(/[^a-z0-9_]/g, '')}`;
  const clean = String(displayName || 'quadra')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 16);
  return `@${clean || 'quadra'}`;
}
