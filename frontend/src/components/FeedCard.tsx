import { useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bookmark,
  Heart,
  MessageCircle,
  Send,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCount, getAvatar, getPostCover, timeAgo, toHandle } from '../lib/format';
import type { CommentItem, Post } from '../types/quadra';

interface FeedCardProps {
  post: Post;
  index: number;
  onUpdate: (updated: Post) => void;
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

export function FeedCard({ post, index, onUpdate, onToast }: FeedCardProps) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const isLiked = Boolean(post.viewerReaction);
  const coverUrl = getPostCover(post.id, post.media?.[0]?.url);
  const avatarUrl = getAvatar(post.author.id, post.author.avatarUrl);
  const handle = toHandle(post.author.displayName, post.author.universityIdNumber);

  const handleLike = async () => {
    const optimisticLiked = !isLiked;
    const optimisticLikes = Math.max(0, post.counts.likes + (optimisticLiked ? 1 : -1));
    onUpdate({
      ...post,
      viewerReaction: optimisticLiked ? 'LIKE' : null,
      counts: { ...post.counts, likes: optimisticLikes },
    });

    try {
      const res = await api.reactToPost(post.id, 'LIKE');
      onUpdate({
        ...post,
        viewerReaction: res.viewerReaction,
        counts: { ...post.counts, likes: res.likes },
      });
    } catch (err) {
      onUpdate(post);
      onToast(err instanceof Error ? err.message : 'Failed to react', 'error');
    }
  };

  const handleBookmark = async () => {
    const nextSaved = !post.viewerBookmarked;
    onUpdate({
      ...post,
      viewerBookmarked: nextSaved,
      counts: {
        ...post.counts,
        bookmarks: Math.max(0, post.counts.bookmarks + (nextSaved ? 1 : -1)),
      },
    });
    try {
      const res = await api.toggleBookmark(post.id);
      onUpdate({
        ...post,
        viewerBookmarked: res.bookmarked,
        counts: { ...post.counts, bookmarks: res.bookmarks },
      });
      onToast(res.bookmarked ? 'Saved to your collection' : 'Removed from saved', 'info');
    } catch (err) {
      onUpdate(post);
      onToast(err instanceof Error ? err.message : 'Failed to bookmark', 'error');
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${post.author.displayName}: ${post.body}`);
      }
      onToast('Post copied to clipboard', 'success');
    } catch {
      onToast('Ready to share with campus', 'info');
    }
  };

  const openComments = async () => {
    setCommentsOpen(true);
    setLoadingComments(true);
    try {
      const res = await api.getComments(post.id);
      setComments(res.items || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load comments', 'error');
    } finally {
      setLoadingComments(false);
    }
  };

  const submitComment = async (e: FormEvent) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    setSubmittingComment(true);
    try {
      const { comment } = await api.addComment(post.id, text);
      setComments((prev) => [comment, ...prev]);
      setCommentText('');
      onUpdate({
        ...post,
        counts: { ...post.counts, comments: post.counts.comments + 1 },
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not post comment', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.25), ease: [0.22, 1, 0.36, 1] }}
        className="group relative w-full aspect-[4/4.35] sm:aspect-[4/3.65] rounded-[26px] overflow-hidden shadow-[0_14px_34px_rgba(22,22,26,0.1)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.4)] bg-neutral-900"
      >
        <img
          src={coverUrl}
          alt={post.title || post.author.displayName}
          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        />

        {/* Scrim overlays matching mockup */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/25 to-black/15 pointer-events-none" />

        {/* Top badges */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2">
            {post.kind !== 'POST' && (
              <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md text-[11px] font-bold uppercase tracking-wider text-white border border-white/15">
                {post.kind}
              </span>
            )}
            {post.isRecommended && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full coral-gradient text-[11px] font-bold text-white shadow-sm">
                <Sparkles className="w-3 h-3" />
                For You
              </span>
            )}
          </div>
          <span className="px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md text-[11px] font-medium text-white/85">
            {timeAgo(post.createdAt)}
          </span>
        </div>

        {/* Right-side floating vertical engagement stack (exact mockup layout) */}
        <div className="absolute right-4 bottom-5 flex flex-col items-center gap-3.5 z-10">
          <motion.button
            type="button"
            whileTap={{ scale: 0.8 }}
            onClick={handleLike}
            aria-label="Like post"
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                isLiked
                  ? 'bg-[#F24822] text-white shadow-[0_6px_16px_rgba(242,72,34,0.45)]'
                  : 'bg-black/35 text-white hover:bg-black/55'
              }`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
            </span>
            <span className="text-[11px] font-bold text-white drop-shadow">
              {formatCount(post.counts.likes)}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.86 }}
            onClick={handleShare}
            aria-label="Share post"
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md text-white flex items-center justify-center transition-colors">
              <Share2 className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-white drop-shadow">
              {formatCount(post.counts.shares)}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.86 }}
            onClick={openComments}
            aria-label="Comment on post"
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-black/35 hover:bg-black/55 backdrop-blur-md text-white flex items-center justify-center transition-colors">
              <MessageCircle className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-bold text-white drop-shadow">
              {formatCount(post.counts.comments)}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.86 }}
            onClick={handleBookmark}
            aria-label="Save post"
            className="flex flex-col items-center gap-1 cursor-pointer"
          >
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                post.viewerBookmarked
                  ? 'bg-white text-[#F24822]'
                  : 'bg-black/35 text-white hover:bg-black/55'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${post.viewerBookmarked ? 'fill-[#F24822]' : ''}`} />
            </span>
          </motion.button>
        </div>

        {/* Bottom-left author & caption */}
        <div className="absolute left-5 right-18 bottom-5 text-white z-10">
          <div className="flex items-center gap-2.5 mb-2.5">
            <img
              src={avatarUrl}
              alt={post.author.displayName}
              className="w-10 h-10 rounded-full object-cover ring-2 ring-white/40 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-bold text-white truncate">{post.author.displayName}</p>
                {post.author.alumni && (
                  <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[10px] font-bold uppercase">
                    Alumni
                  </span>
                )}
              </div>
              <p className="text-xs text-white/75 truncate">{handle}</p>
            </div>
          </div>

          {post.title && (
            <h3 className="text-sm font-bold text-white mb-1 line-clamp-1">{post.title}</h3>
          )}
          <p className="text-[13px] text-white/92 leading-snug line-clamp-3">
            {post.body}
          </p>
          {post.reason && (
            <p className="mt-1.5 text-[11px] font-medium text-[#FFB088]">{post.reason}</p>
          )}
        </div>
      </motion.article>

      {/* Comments Drawer Modal */}
      <AnimatePresence>
        {commentsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCommentsOpen(false)}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-[460px] max-h-[80vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#14161D] border border-black/8 dark:border-white/10 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between">
                <div>
                  <h4 className="text-base font-extrabold text-neutral-900 dark:text-white">
                    Comments ({post.counts.comments})
                  </h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate max-w-[300px]">
                    {post.author.displayName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCommentsOpen(false)}
                  className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-[#1D202A] flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {loadingComments ? (
                  <p className="text-sm text-neutral-400 text-center py-8">Loading comments...</p>
                ) : comments.length === 0 ? (
                  <p className="text-sm text-neutral-400 text-center py-8">
                    No comments yet. Start the campus conversation!
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex items-start gap-3">
                      <img
                        src={getAvatar(c.author.id, c.author.avatarUrl)}
                        alt={c.author.displayName}
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                      <div className="flex-1 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-900 dark:text-white">
                            {c.author.displayName}
                          </span>
                          <span className="text-[10px] text-neutral-400">{timeAgo(c.createdAt)}</span>
                        </div>
                        <p className="text-xs text-neutral-700 dark:text-neutral-200 mt-1 leading-relaxed">
                          {c.body}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={submitComment}
                className="p-4 border-t border-black/6 dark:border-white/8 flex items-center gap-2.5 bg-white dark:bg-[#14161D]"
              >
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 px-4 py-2.5 rounded-full bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40"
                />
                <motion.button
                  type="submit"
                  disabled={submittingComment || !commentText.trim()}
                  whileTap={{ scale: 0.92 }}
                  className="w-10 h-10 rounded-full coral-gradient text-white flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
