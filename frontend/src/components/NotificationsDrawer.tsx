import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, CheckCheck, X } from 'lucide-react';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';
import type { NotificationItem } from '../types/quadra';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

export function NotificationsDrawer({
  open,
  onClose,
  onUnreadCountChange,
  onToast,
}: NotificationsDrawerProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getNotifications()
      .then((res) => {
        if (!active) return;
        const list = res.items || [];
        setItems(list);
        onUnreadCountChange(list.filter((n) => !n.readAt).length);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, onUnreadCountChange]);

  const markAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
      onUnreadCountChange(0);
      onToast('All notifications marked read', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to mark read', 'error');
    }
  };

  const markOneRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setItems((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
        onUnreadCountChange(next.filter((n) => !n.readAt).length);
        return next;
      });
    } catch {
      // ignore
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
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] h-full bg-white dark:bg-[#14161D] border-l border-black/8 dark:border-white/10 shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#F24822]" />
                <h3 className="text-base font-extrabold text-neutral-900 dark:text-white">
                  Notifications
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-[#1D202A] text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:text-[#F24822] cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Read all
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-[#1D202A] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {loading ? (
                <p className="text-xs text-neutral-400 text-center py-8">Loading...</p>
              ) : items.length === 0 ? (
                <p className="text-xs text-neutral-400 text-center py-10">
                  You&apos;re all caught up on campus updates!
                </p>
              ) : (
                items.map((n) => {
                  const unread = !n.readAt;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => unread && markOneRead(n.id)}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                        unread
                          ? 'bg-[#FFF0EB]/70 dark:bg-[#F24822]/12 border-[#F24822]/25'
                          : 'bg-neutral-50 dark:bg-[#1B1E28] border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-neutral-900 dark:text-white">
                          {n.title}
                        </span>
                        <span className="text-[10px] text-neutral-400">{timeAgo(n.createdAt)}</span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                        {n.body}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
