import { useEffect, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  Eye,
  LogOut,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import {
  BANNER_FALLBACKS,
  formatCount,
  getAvatar,
  getPostCover,
  PROFILE_GALLERY_FALLBACK,
  toHandle,
} from '../lib/format';
import type { Post } from '../types/quadra';

interface ProfileViewProps {
  onBack: () => void;
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

type ProfileTab = 'posts' | 'reels' | 'saved';

export function ProfileView({ onBack, onToast }: ProfileViewProps) {
  const { user, logout, refreshUser } = useAuth();
  const [tab, setTab] = useState<ProfileTab>('posts');
  const [posts, setPosts] = useState<Post[]>([]);
  const [groupCount, setGroupCount] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [aiBioOpen, setAiBioOpen] = useState(false);

  // Edit profile state
  const [displayName, setDisplayName] = useState(
    user?.profile?.displayName || user?.displayName || '',
  );
  const [headline, setHeadline] = useState(user?.profile?.headline || user?.headline || '');
  const [bio, setBio] = useState(user?.profile?.bio || user?.bio || '');
  const [city, setCity] = useState(user?.profile?.city || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // AI Bio state
  const [bioTone, setBioTone] = useState<'professional' | 'friendly' | 'concise'>('friendly');
  const [aiBioOutput, setAiBioOutput] = useState('');
  const [generatingBio, setGeneratingBio] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.getFeed({ limit: 30 }), api.getMyGroups()])
      .then(([feedRes, groupRes]) => {
        if (!active) return;
        setPosts(feedRes.items || []);
        setGroupCount(groupRes.groups?.length || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const name = user?.profile?.displayName || user?.displayName || 'QUADRA Member';
  const handle = toHandle(name, user?.universityIdNumber);
  const avatar = getAvatar(user?.id || 'me', user?.profile?.avatarUrl || user?.avatarUrl);
  const cover = BANNER_FALLBACKS[0];

  const myPosts = posts.filter((p) => p.author.id === user?.id);
  const reelPosts = posts.filter((p) => p.kind === 'REEL');
  const savedPosts = posts.filter((p) => p.viewerBookmarked);

  const activePosts = tab === 'posts' ? myPosts : tab === 'reels' ? reelPosts : savedPosts;
  const savedCount = savedPosts.length;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateProfile({
        displayName: displayName.trim() || undefined,
        headline: headline.trim() || undefined,
        bio: bio.trim() || undefined,
        city: city.trim() || undefined,
      });
      await refreshUser();
      onToast('Profile updated!', 'success');
      setEditOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleGenerateAiBio = async () => {
    setGeneratingBio(true);
    try {
      const { result } = await api.generateBio({
        role: user?.roles?.[0] || 'University Student',
        interests: ['Innovation', 'Campus Leadership', 'Technology'],
        tone: bioTone,
      });
      setAiBioOutput(result.output);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI bio unavailable', 'error');
    } finally {
      setGeneratingBio(false);
    }
  };

  const applyAiBio = async () => {
    if (!aiBioOutput.trim()) return;
    setBio(aiBioOutput);
    try {
      await api.updateProfile({ bio: aiBioOutput.slice(0, 1900) });
      await refreshUser();
      onToast('AI bio saved to your profile!', 'success');
      setAiBioOpen(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not apply AI bio', 'error');
    }
  };

  return (
    <div className="rounded-[28px] overflow-hidden bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 shadow-[0_14px_38px_rgba(22,22,26,0.08)]">
      {/* Cover banner matching right-hand mockup */}
      <div className="relative h-44 sm:h-52 w-full overflow-hidden">
        <img src={cover} alt="Cover" className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/20" />

        <div className="absolute top-4 inset-x-4 flex items-center justify-between">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onBack}
            aria-label="Back to Discover"
            className="w-10 h-10 rounded-full bg-white/90 dark:bg-[#14161D]/90 backdrop-blur-md text-neutral-900 dark:text-white flex items-center justify-center shadow-md cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={logout}
            title="Sign out"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/90 dark:bg-[#14161D]/90 backdrop-blur-md text-xs font-bold text-neutral-800 dark:text-neutral-200 shadow-md hover:text-[#F24822] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </motion.button>
        </div>
      </div>

      {/* Overlapping Avatar + Identity */}
      <div className="px-6 pb-6 -mt-12 relative z-10 text-center">
        <div className="inline-block relative">
          <img
            src={avatar}
            alt={name}
            className="w-24 h-24 rounded-full object-cover ring-4 ring-white dark:ring-[#14161D] shadow-lg bg-white"
          />
          <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full coral-gradient ring-2 ring-white dark:ring-[#14161D]" />
        </div>

        <h2 className="mt-3 text-xl font-extrabold tracking-tight text-neutral-900 dark:text-white">
          {name}
        </h2>
        <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mt-0.5">
          {handle} {user?.universityName ? `· ${user.universityName}` : ''}
        </p>

        {(user?.profile?.headline || user?.profile?.bio || user?.bio) && (
          <p className="mt-2.5 text-xs text-neutral-600 dark:text-neutral-300 max-w-sm mx-auto leading-relaxed">
            {user?.profile?.bio || user?.bio || user?.profile?.headline}
          </p>
        )}

        {/* 3-Column Stats matching mockup */}
        <div className="mt-5 grid grid-cols-3 divide-x divide-black/8 dark:divide-white/10 max-w-sm mx-auto">
          <div className="px-2">
            <p className="text-lg font-extrabold text-neutral-900 dark:text-white">
              {myPosts.length || posts.length}
            </p>
            <p className="text-[11px] font-semibold text-neutral-400">Posts</p>
          </div>
          <div className="px-2">
            <p className="text-lg font-extrabold text-neutral-900 dark:text-white">{groupCount}</p>
            <p className="text-[11px] font-semibold text-neutral-400">Groups</p>
          </div>
          <div className="px-2">
            <p className="text-lg font-extrabold text-neutral-900 dark:text-white">{savedCount}</p>
            <p className="text-[11px] font-semibold text-neutral-400">Saved</p>
          </div>
        </div>

        {/* Dual Pill CTAs matching Follow / Message buttons */}
        <div className="mt-5 flex items-center justify-center gap-3 max-w-xs mx-auto">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setEditOpen(true)}
            className="flex-1 py-2.5 px-4 rounded-full coral-gradient text-white text-xs font-bold shadow-[0_8px_20px_rgba(242,72,34,0.3)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Profile
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setAiBioOpen(true)}
            className="flex-1 py-2.5 px-4 rounded-full bg-neutral-100 hover:bg-neutral-200 dark:bg-[#1D202A] dark:hover:bg-[#262A37] text-neutral-800 dark:text-neutral-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F24822]" />
            AI Bio
          </motion.button>
        </div>

        {/* 3-Tab Animated Underline Switcher */}
        <div className="mt-7 border-b border-black/8 dark:border-white/10 grid grid-cols-3">
          {(
            [
              { id: 'posts', label: 'Posts' },
              { id: 'reels', label: 'Reels' },
              { id: 'saved', label: 'Saved' },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative pb-3 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'text-neutral-900 dark:text-white'
                    : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                }`}
              >
                {t.label}
                {active && (
                  <motion.span
                    layoutId="profileUnderline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute bottom-0 inset-x-4 h-[2.5px] rounded-full bg-neutral-900 dark:bg-[#F24822]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 2-Column Rounded Visual Grid matching mockup */}
        <div className="mt-4 grid grid-cols-2 gap-3 text-left">
          {activePosts.length > 0
            ? activePosts.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="group relative aspect-square rounded-[20px] overflow-hidden bg-neutral-900 shadow-xs"
                >
                  <img
                    src={getPostCover(p.id, p.media?.[0]?.url)}
                    alt={p.title || p.body}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-white">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                      <Eye className="w-3.5 h-3.5" />
                      {formatCount(p.counts.likes + p.counts.comments + 120)}
                    </span>
                    <span className="text-[10px] font-semibold text-white/80 truncate max-w-[90px]">
                      {p.kind}
                    </span>
                  </div>
                </motion.div>
              ))
            : PROFILE_GALLERY_FALLBACK.map((item) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="group relative aspect-square rounded-[20px] overflow-hidden bg-neutral-900 shadow-xs"
                >
                  <img
                    src={item.url}
                    alt={item.label}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 text-white text-[11px] font-bold">
                    <Eye className="w-3.5 h-3.5" />
                    {item.views}
                  </div>
                </motion.div>
              ))}
        </div>
      </div>

      {/* Edit Profile Modal */}
      <AnimatePresence>
        {editOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] rounded-[28px] bg-white dark:bg-[#14161D] border border-black/8 dark:border-white/10 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Edit Profile
                </h3>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-[#1D202A] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Display Name"
                  className="w-full px-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40"
                />
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Headline (e.g. CS Senior · AI Lab)"
                  className="w-full px-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40"
                />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-full px-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40"
                />
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell your university community about yourself..."
                  rows={3}
                  className="w-full px-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40 resize-none"
                />
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full py-3 rounded-full coral-gradient text-white text-sm font-bold shadow-md cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Bio Generator Modal */}
      <AnimatePresence>
        {aiBioOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAiBioOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] rounded-[28px] bg-white dark:bg-[#14161D] border border-black/8 dark:border-white/10 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F24822]" />
                  QUADRA AI Bio Writer
                </h3>
                <button
                  type="button"
                  onClick={() => setAiBioOpen(false)}
                  className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-[#1D202A] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex gap-2">
                {(['friendly', 'professional', 'concise'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBioTone(t)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize cursor-pointer ${
                      bioTone === t
                        ? 'coral-gradient text-white'
                        : 'bg-neutral-100 dark:bg-[#1D202A] text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={generatingBio}
                onClick={handleGenerateAiBio}
                className="w-full py-2.5 rounded-full bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-bold cursor-pointer"
              >
                {generatingBio ? 'Generating...' : 'Generate Bio with AI'}
              </button>
              {aiBioOutput && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {aiBioOutput}
                  </div>
                  <button
                    type="button"
                    onClick={applyAiBio}
                    className="w-full py-2.5 rounded-full coral-gradient text-white text-xs font-bold cursor-pointer"
                  >
                    Apply to My Profile
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
