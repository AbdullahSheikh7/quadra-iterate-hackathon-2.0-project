import { useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Image, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import { COVER_FALLBACKS } from '../lib/format';
import type { Post, PostKind, PostVisibility } from '../types/quadra';

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (post: Post) => void;
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

const KINDS: PostKind[] = ['POST', 'REEL', 'ACHIEVEMENT', 'INTERNSHIP', 'STARTUP', 'FACULTY'];
const VISIBILITIES: PostVisibility[] = ['UNIVERSITY', 'BATCH', 'DEPARTMENT', 'SECTION', 'PUBLIC'];

export function CreatePostModal({ open, onClose, onCreated, onToast }: CreatePostModalProps) {
  const [kind, setKind] = useState<PostKind>('POST');
  const [visibility, setVisibility] = useState<PostVisibility>('UNIVERSITY');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      const cleanMedia = mediaUrl.trim();
      const mediaPayload =
        cleanMedia && /^https?:\/\//i.test(cleanMedia)
          ? [{ url: cleanMedia, type: kind === 'REEL' ? ('video' as const) : ('image' as const) }]
          : undefined;

      const { post } = await api.createPost({
        kind,
        visibility,
        title: title.trim() || undefined,
        body: body.trim(),
        media: mediaPayload,
      });

      onCreated(post);
      onToast('Published to QUADRA!', 'success');
      setTitle('');
      setBody('');
      setMediaUrl('');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to publish post', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[500px] rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#14161D] border border-black/8 dark:border-white/10 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full coral-gradient text-white flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Share to QUADRA
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-[#1D202A] flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Kind Chips */}
              <div className="flex flex-wrap gap-1.5">
                {KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      kind === k
                        ? 'coral-gradient text-white shadow-sm'
                        : 'bg-neutral-100 dark:bg-[#1D202A] text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Optional headline..."
                maxLength={160}
                className="w-full px-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-sm font-semibold outline-none focus:ring-2 focus:ring-[#F24822]/40"
              />

              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="What's happening on campus today? Add #hashtags..."
                rows={4}
                required
                className="w-full px-4 py-3 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40 resize-none"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <Image className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="Optional image URL (https://...)"
                    className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-xs outline-none focus:ring-2 focus:ring-[#F24822]/40"
                  />
                </div>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as PostVisibility)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] text-xs font-semibold outline-none focus:ring-2 focus:ring-[#F24822]/40"
                >
                  {VISIBILITIES.map((v) => (
                    <option key={v} value={v}>
                      Visibility: {v}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick visual preview strip */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                {COVER_FALLBACKS.slice(0, 4).map((img) => (
                  <img
                    key={img}
                    src={img}
                    alt="Artwork preview"
                    className="w-12 h-12 rounded-xl object-cover opacity-75"
                  />
                ))}
                <span className="text-[11px] text-neutral-400 leading-tight">
                  Text-only posts auto-pair with QUADRA editorial artwork.
                </span>
              </div>

              <motion.button
                type="submit"
                disabled={busy || !body.trim()}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3.5 rounded-full coral-gradient text-white font-bold text-sm shadow-[0_10px_24px_rgba(242,72,34,0.34)] disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Publishing...' : 'Publish Post'}
              </motion.button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
