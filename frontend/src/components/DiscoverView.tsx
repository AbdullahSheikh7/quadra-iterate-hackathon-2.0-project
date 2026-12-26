import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Search, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import type { FeedFilter, Post } from '../types/quadra';
import { FeedCard } from './FeedCard';
import { StoriesRail } from './StoriesRail';

interface DiscoverViewProps {
  newPost: Post | null;
  onOpenCreate: () => void;
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

const FILTERS: Array<{ id: FeedFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'for-you', label: 'For You' },
  { id: 'REEL', label: 'Reels' },
  { id: 'ACHIEVEMENT', label: 'Achievements' },
  { id: 'INTERNSHIP', label: 'Internships' },
  { id: 'STARTUP', label: 'Startups' },
  { id: 'FACULTY', label: 'Faculty' },
];

export function DiscoverView({ newPost, onOpenCreate, onToast }: DiscoverViewProps) {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [search, setSearch] = useState('');
  const [posts, setPosts] = useState<Post[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadFeed = useCallback(
    async (activeFilter: FeedFilter, query: string, cursor?: string) => {
      if (cursor) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        if (activeFilter === 'for-you') {
          const res = await api.getRecommendations();
          setPosts(res.items || []);
          setNextCursor(null);
        } else if (activeFilter === 'REEL') {
          const res = await api.getReels(cursor);
          setPosts((prev) => (cursor ? [...prev, ...(res.items || [])] : res.items || []));
          setNextCursor(res.nextCursor || null);
        } else {
          const res = await api.getFeed({
            limit: 15,
            cursor,
            kind: activeFilter === 'all' ? undefined : activeFilter,
            q: query.trim() || undefined,
          });
          setPosts((prev) => (cursor ? [...prev, ...(res.items || [])] : res.items || []));
          setNextCursor(res.nextCursor || null);
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Unable to load feed', 'error');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [onToast],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFeed(filter, search);
    }, 180);
    return () => clearTimeout(timer);
  }, [filter, search, loadFeed]);

  useEffect(() => {
    if (newPost) {
      setPosts((prev) => (prev.some((p) => p.id === newPost.id) ? prev : [newPost, ...prev]));
    }
  }, [newPost]);

  const handleUpdatePost = (updated: Post) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  return (
    <div className="space-y-5">
      {/* Discover Header matching mockup */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-extrabold tracking-tight text-neutral-900 dark:text-white">
          Discover
        </h1>
        <motion.button
          type="button"
          whileTap={{ rotate: 180, scale: 0.92 }}
          onClick={() => loadFeed(filter, search)}
          aria-label="Refresh feed"
          className="w-9 h-9 rounded-full bg-white dark:bg-[#181A22] border border-black/6 dark:border-white/10 flex items-center justify-center text-neutral-600 dark:text-neutral-300 shadow-xs hover:text-[#F24822] transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </motion.button>
      </div>

      {/* Stories Rail */}
      <StoriesRail onAddStory={onOpenCreate} />

      {/* Search + Filter Chips */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campus posts, internships, startups..."
            className="w-full pl-11 pr-4 py-2.5 rounded-full bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 text-sm outline-none focus:border-[#F24822] shadow-2xs transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`relative px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'bg-white dark:bg-[#14161D] text-neutral-600 dark:text-neutral-300 border border-black/6 dark:border-white/10 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="feedFilterPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full coral-gradient shadow-[0_6px_16px_rgba(242,72,34,0.28)]"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feed List */}
      {loading ? (
        <div className="space-y-5">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="w-full aspect-[4/3.65] rounded-[26px] bg-neutral-200/80 dark:bg-[#1B1E28] animate-pulse"
            />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[26px] bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 p-10 text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF0EB] dark:bg-[#F24822]/15 text-[#F24822] mx-auto flex items-center justify-center mb-3">
            <Sparkles className="w-6 h-6" />
          </div>
          <h3 className="text-base font-extrabold text-neutral-900 dark:text-white">
            No campus posts yet
          </h3>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1 max-w-xs mx-auto">
            Share the first moment, internship lead, or reel with your university!
          </p>
          <button
            type="button"
            onClick={onOpenCreate}
            className="mt-4 px-5 py-2.5 rounded-full coral-gradient text-white text-xs font-bold shadow-md cursor-pointer"
          >
            Create First Post
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {posts.map((post, idx) => (
            <FeedCard
              key={post.id}
              post={post}
              index={idx}
              onUpdate={handleUpdatePost}
              onToast={onToast}
            />
          ))}

          {nextCursor && (
            <div className="pt-2 flex justify-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                disabled={loadingMore}
                onClick={() => loadFeed(filter, search, nextCursor)}
                className="px-6 py-2.5 rounded-full bg-white dark:bg-[#14161D] border border-black/8 dark:border-white/10 text-xs font-bold text-neutral-700 dark:text-neutral-200 hover:border-[#F24822] transition-colors cursor-pointer"
              >
                {loadingMore ? 'Loading more...' : 'Load more posts'}
              </motion.button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
