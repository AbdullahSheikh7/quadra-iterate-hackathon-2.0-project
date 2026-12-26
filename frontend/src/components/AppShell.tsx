import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  Compass,
  GraduationCap,
  Home,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAvatar, toHandle } from '../lib/format';
import type { NavTab } from '../types/quadra';
import { ThemeToggle } from './ThemeToggle';

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onOpenCreate: () => void;
  onOpenNotifications: () => void;
  unreadNotifications: number;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onTabChange,
  onOpenCreate,
  onOpenNotifications,
  unreadNotifications,
  children,
}: AppShellProps) {
  const { user } = useAuth();
  const displayName = user?.profile?.displayName || user?.displayName || 'QUADRA Member';
  const avatar = getAvatar(user?.id || 'me', user?.profile?.avatarUrl || user?.avatarUrl);
  const handle = toHandle(displayName, user?.universityIdNumber);

  const navItems: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Search', icon: Search },
    { id: 'messages', label: 'Message', icon: MessageCircle },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen ambient-mesh-light dark:ambient-mesh-dark pb-24 lg:pb-10">
      {/* Mobile Top Bar matching left mockup */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#F5F3F1]/80 dark:bg-[#0B0C10]/85 backdrop-blur-xl px-4 py-3 flex items-center justify-between border-b border-black/5 dark:border-white/6">
        <button
          type="button"
          onClick={() => onTabChange('profile')}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <img
            src={avatar}
            alt={displayName}
            className="w-9 h-9 rounded-full object-cover ring-2 ring-[#F24822]/30"
          />
          <span className="text-sm font-extrabold tracking-tight text-neutral-900 dark:text-white">
            QUADRA
          </span>
        </button>

        <div className="flex items-center gap-2">
          <ThemeToggle compact />
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative w-10 h-10 rounded-full bg-white/90 dark:bg-[#1C1E26]/90 border border-black/8 dark:border-white/10 flex items-center justify-center text-neutral-700 dark:text-neutral-200 shadow-xs cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#F24822] ring-2 ring-white dark:ring-[#1C1E26]" />
            )}
          </motion.button>
        </div>
      </header>

      {/* Responsive Desktop + Mobile Centered Layout */}
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6 lg:pt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Desktop Left Navigation Sidebar */}
        <aside className="hidden lg:flex lg:col-span-3 sticky top-7 flex-col gap-5 rounded-[28px] bg-white/85 dark:bg-[#14161D]/90 backdrop-blur-xl border border-black/6 dark:border-white/10 p-5 shadow-[0_14px_34px_rgba(22,22,26,0.06)]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl coral-gradient text-white flex items-center justify-center font-black text-base shadow-sm">
                Q
              </span>
              <div>
                <p className="text-base font-extrabold tracking-tight text-neutral-900 dark:text-white leading-none">
                  QUADRA
                </p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mt-1">
                  {user?.universityName || 'Campus Network'}
                </p>
              </div>
            </div>
            <ThemeToggle compact />
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-colors cursor-pointer ${
                    active
                      ? 'text-[#F24822]'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1D202A]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavActive"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-2xl bg-[#FFF0EB] dark:bg-[#F24822]/15"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={onOpenNotifications}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl text-sm font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1D202A] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Bell className="w-4 h-4" />
                Notifications
              </span>
              {unreadNotifications > 0 && (
                <span className="px-2 py-0.5 rounded-full coral-gradient text-white text-[10px] font-extrabold">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </nav>

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={onOpenCreate}
            className="w-full py-3.5 rounded-full coral-gradient text-white font-bold text-sm shadow-[0_10px_24px_rgba(242,72,34,0.34)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Create Post
          </motion.button>

          <button
            type="button"
            onClick={() => onTabChange('profile')}
            className="mt-2 pt-4 border-t border-black/6 dark:border-white/8 flex items-center gap-3 text-left cursor-pointer"
          >
            <img src={avatar} alt={displayName} className="w-10 h-10 rounded-full object-cover" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-neutral-900 dark:text-white truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-neutral-400 truncate">{handle}</p>
            </div>
          </button>
        </aside>

        {/* Main Feed / View Column */}
        <main className="lg:col-span-6 w-full max-w-[540px] mx-auto pt-4 lg:pt-0">
          {children}
        </main>

        {/* Desktop Right Campus Pulse Column */}
        <aside className="hidden lg:flex lg:col-span-3 sticky top-7 flex-col gap-4">
          <div className="rounded-[28px] bg-white/85 dark:bg-[#14161D]/90 backdrop-blur-xl border border-black/6 dark:border-white/10 p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-[#F24822]">
              <GraduationCap className="w-4 h-4" />
              <span className="text-xs font-extrabold uppercase tracking-wider">Campus Tenant</span>
            </div>
            <p className="text-sm font-extrabold text-neutral-900 dark:text-white">
              {user?.universityName || 'QUADRA University'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Your feed, groups, elections, and marketplace are strictly isolated to your verified university community.
            </p>
          </div>

          <div className="rounded-[28px] coral-gradient text-white p-5 shadow-[0_14px_34px_rgba(242,72,34,0.28)] space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span className="text-xs font-extrabold uppercase tracking-wider">QUADRA AI</span>
            </div>
            <p className="text-sm font-bold leading-snug">
              Need career advice, a study plan, or a standout campus bio?
            </p>
            <button
              type="button"
              onClick={() => onTabChange('explore')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#F24822] text-xs font-extrabold cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              Open Explore &amp; AI
            </button>
          </div>
        </aside>
      </div>

      {/* Mobile Floating Bottom Navigation Bar matching mockup */}
      <nav className="lg:hidden fixed bottom-3 inset-x-4 z-40 max-w-[460px] mx-auto">
        <div className="relative h-[68px] rounded-[28px] bg-white/95 dark:bg-[#14161D]/95 backdrop-blur-xl border border-black/8 dark:border-white/10 shadow-[0_14px_36px_rgba(22,22,26,0.14)] px-3 grid grid-cols-5 items-center">
          {/* Home */}
          <MobileNavButton
            active={activeTab === 'home'}
            label="Home"
            icon={<Home className="w-5 h-5" />}
            onClick={() => onTabChange('home')}
          />

          {/* Search */}
          <MobileNavButton
            active={activeTab === 'explore'}
            label="Search"
            icon={<Search className="w-5 h-5" />}
            onClick={() => onTabChange('explore')}
          />

          {/* Raised Coral + FAB in center */}
          <div className="flex items-center justify-center">
            <motion.button
              type="button"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.9 }}
              onClick={onOpenCreate}
              aria-label="Create post"
              className="-mt-7 w-14 h-14 rounded-full coral-gradient text-white flex items-center justify-center shadow-[0_10px_24px_rgba(242,72,34,0.45)] ring-4 ring-[#F5F3F1] dark:ring-[#0B0C10] cursor-pointer"
            >
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </motion.button>
          </div>

          {/* Message */}
          <MobileNavButton
            active={activeTab === 'messages'}
            label="Message"
            icon={<MessageCircle className="w-5 h-5" />}
            onClick={() => onTabChange('messages')}
          />

          {/* Profile */}
          <MobileNavButton
            active={activeTab === 'profile'}
            label="Profile"
            icon={<User className="w-5 h-5" />}
            onClick={() => onTabChange('profile')}
          />
        </div>
      </nav>
    </div>
  );
}

function MobileNavButton({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 py-1 transition-colors cursor-pointer ${
        active
          ? 'text-[#F24822]'
          : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-200'
      }`}
    >
      {icon}
      <span className="text-[10px] font-bold">{label}</span>
    </button>
  );
}
