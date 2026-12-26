import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X, Sparkles } from 'lucide-react';
import { CAMPUS_STORIES } from '../lib/format';
import type { StoryItem } from '../types/quadra';

interface StoriesRailProps {
  onAddStory: () => void;
}

export function StoriesRail({ onAddStory }: StoriesRailProps) {
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [viewedIds, setViewedIds] = useState<Set<string>>(new Set());

  const openStory = (story: StoryItem) => {
    setActiveStory(story);
    setViewedIds((prev) => new Set(prev).add(story.id));
  };

  return (
    <>
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar py-1 px-1">
        {/* Add Story button matching mockup */}
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.94 }}
          onClick={onAddStory}
          className="flex flex-col items-center gap-1.5 shrink-0 group cursor-pointer"
        >
          <span className="w-[62px] h-[62px] rounded-full bg-[#FFF0EB] dark:bg-[#F24822]/15 border border-[#F24822]/20 flex items-center justify-center text-[#F24822] shadow-xs group-hover:bg-[#F24822] group-hover:text-white transition-colors">
            <Plus className="w-6 h-6 stroke-[2.2]" />
          </span>
          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
            Add story
          </span>
        </motion.button>

        {CAMPUS_STORIES.map((story) => {
          const isViewed = viewedIds.has(story.id);
          return (
            <motion.button
              key={story.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => openStory(story)}
              className="relative flex flex-col items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span
                className={`relative p-[2.5px] rounded-full ${
                  isViewed
                    ? 'bg-neutral-300 dark:bg-neutral-700'
                    : 'coral-ring shadow-[0_6px_16px_rgba(242,72,34,0.22)]'
                }`}
              >
                <span className="block w-[57px] h-[57px] rounded-full p-[2px] bg-[#F5F3F1] dark:bg-[#0B0C10]">
                  <img
                    src={story.avatar}
                    alt={story.name}
                    className="w-full h-full rounded-full object-cover"
                  />
                </span>
                {story.isLive && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full coral-gradient text-[9px] font-extrabold uppercase tracking-wider text-white ring-2 ring-[#F5F3F1] dark:ring-[#0B0C10]">
                    Live
                  </span>
                )}
              </span>
              <span className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 max-w-[64px] truncate">
                {story.name}
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* Story Viewer Modal */}
      <AnimatePresence>
        {activeStory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveStory(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 18 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[400px] aspect-[9/15] rounded-[28px] overflow-hidden shadow-2xl bg-neutral-900"
            >
              <img
                src={activeStory.cover}
                alt={activeStory.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/45" />

              {/* Progress bar */}
              <div className="absolute top-3.5 inset-x-4 h-1 rounded-full bg-white/25 overflow-hidden">
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 5, ease: 'linear' }}
                  onAnimationComplete={() => setActiveStory(null)}
                  className="h-full bg-white rounded-full"
                />
              </div>

              {/* Header */}
              <div className="absolute top-7 inset-x-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={activeStory.avatar}
                    alt={activeStory.name}
                    className="w-9 h-9 rounded-full object-cover ring-2 ring-white/40"
                  />
                  <div>
                    <p className="text-sm font-bold text-white leading-tight">{activeStory.name}</p>
                    <p className="text-[11px] text-white/75">{activeStory.handle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveStory(null)}
                  className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Caption */}
              <div className="absolute bottom-6 inset-x-5 text-white">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-bold mb-2.5">
                  <Sparkles className="w-3 h-3" />
                  {activeStory.tag}
                </span>
                <p className="text-sm font-medium leading-relaxed text-white/95">
                  {activeStory.caption}
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
