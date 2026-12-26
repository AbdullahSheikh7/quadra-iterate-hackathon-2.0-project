import { useCallback, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppShell } from './components/AppShell';
import { AuthView } from './components/AuthView';
import { CreatePostModal } from './components/CreatePostModal';
import { DiscoverView } from './components/DiscoverView';
import { ExploreView } from './components/ExploreView';
import { MessagesView } from './components/MessagesView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { ProfileView } from './components/ProfileView';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import type { NavTab, Post, ToastMessage } from './types/quadra';

function QuadraAppContent() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [createOpen, setCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestCreatedPost, setLatestCreatedPost] = useState<Post | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (text: string, kind: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now();
      setToast({ id, text, kind });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3600);
    },
    [],
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center ambient-mesh-light dark:ambient-mesh-dark">
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 1.4 }}
          className="w-14 h-14 rounded-2xl coral-gradient text-white flex items-center justify-center font-black text-2xl shadow-xl"
        >
          Q
        </motion.div>
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthView onToast={showToast} />
      ) : (
        <AppShell
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onOpenCreate={() => setCreateOpen(true)}
          onOpenNotifications={() => setNotifOpen(true)}
          unreadNotifications={unreadCount}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeTab === 'home' && (
                <DiscoverView
                  newPost={latestCreatedPost}
                  onOpenCreate={() => setCreateOpen(true)}
                  onToast={showToast}
                />
              )}
              {activeTab === 'explore' && <ExploreView onToast={showToast} />}
              {activeTab === 'messages' && <MessagesView onToast={showToast} />}
              {activeTab === 'profile' && (
                <ProfileView onBack={() => setActiveTab('home')} onToast={showToast} />
              )}
            </motion.div>
          </AnimatePresence>

          <CreatePostModal
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            onCreated={(post) => {
              setLatestCreatedPost(post);
              setActiveTab('home');
            }}
            onToast={showToast}
          />

          <NotificationsDrawer
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            onUnreadCountChange={setUnreadCount}
            onToast={showToast}
          />
        </AppShell>
      )}

      {/* Global Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className={`fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-bold shadow-xl backdrop-blur-md ${
              toast.kind === 'error'
                ? 'bg-red-600 text-white'
                : toast.kind === 'success'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <QuadraAppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
