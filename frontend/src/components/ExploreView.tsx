import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  Briefcase,
  Building2,
  Car,
  FlaskConical,
  Megaphone,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Users,
  Vote,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatMoney, getAvatar, timeAgo } from '../lib/format';
import type {
  AiResult,
  AlumniItem,
  CarpoolItem,
  ElectionItem,
  HubOverview,
  LabItem,
  ListingItem,
  NoticeItem,
  SocietyItem,
  StartupItem,
} from '../types/quadra';

interface ExploreViewProps {
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

type ExploreSection = 'hub' | 'societies' | 'market' | 'carpools' | 'alumni' | 'ai';

const SECTIONS: Array<{ id: ExploreSection; label: string }> = [
  { id: 'hub', label: 'Campus Hub' },
  { id: 'societies', label: 'Societies' },
  { id: 'market', label: 'Marketplace' },
  { id: 'carpools', label: 'Carpools' },
  { id: 'alumni', label: 'Alumni' },
  { id: 'ai', label: 'QUADRA AI' },
];

export function ExploreView({ onToast }: ExploreViewProps) {
  const [section, setSection] = useState<ExploreSection>('hub');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState<HubOverview | null>(null);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [labs, setLabs] = useState<LabItem[]>([]);
  const [societies, setSocieties] = useState<SocietyItem[]>([]);
  const [elections, setElections] = useState<ElectionItem[]>([]);
  const [listings, setListings] = useState<ListingItem[]>([]);
  const [startups, setStartups] = useState<StartupItem[]>([]);
  const [carpools, setCarpools] = useState<CarpoolItem[]>([]);
  const [alumni, setAlumni] = useState<AlumniItem[]>([]);

  // AI assistant
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResult, setAiResult] = useState<AiResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSection = async () => {
      if (section === 'ai') return;
      setLoading(true);
      try {
        if (section === 'hub') {
          const [ov, n, l] = await Promise.all([
            api.getHubOverview(),
            api.getNotices(query.trim() || undefined),
            api.getLabs(query.trim() || undefined),
          ]);
          if (!active) return;
          setOverview(ov);
          setNotices(n.items || []);
          setLabs(l.items || []);
        } else if (section === 'societies') {
          const [s, e] = await Promise.all([
            api.getSocieties(query.trim() || undefined),
            api.getElections(),
          ]);
          if (!active) return;
          setSocieties(s.items || []);
          setElections(e.items || []);
        } else if (section === 'market') {
          const [l, st] = await Promise.all([
            api.getListings(query.trim() || undefined),
            api.getStartups(),
          ]);
          if (!active) return;
          setListings(l.items || []);
          setStartups(st.items || []);
        } else if (section === 'carpools') {
          const c = await api.getCarpools();
          if (!active) return;
          setCarpools(c.items || []);
        } else if (section === 'alumni') {
          const al = await api.getAlumni(query.trim() || undefined);
          if (!active) return;
          setAlumni(al.items || []);
        }
      } catch (err) {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Unable to load campus data', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const timer = setTimeout(loadSection, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [section, query, onToast]);

  const handleJoinSociety = async (id: string) => {
    try {
      await api.joinSociety(id);
      setSocieties((prev) =>
        prev.map((s) => (s.id === id ? { ...s, isMember: true, memberCount: (s.memberCount || 0) + 1 } : s)),
      );
      onToast('Joined society!', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not join society', 'error');
    }
  };

  const handleAskAi = async (e: FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiBusy(true);
    try {
      const { result } = await api.askAi(aiPrompt.trim());
      setAiResult(result);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI assistant error', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-extrabold tracking-tight text-neutral-900 dark:text-white">
          Explore Campus
        </h1>
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          Notices, research labs, societies, startups, carpools &amp; QUADRA AI
        </p>
      </div>

      {section !== 'ai' && (
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${section}...`}
            className="w-full pl-11 pr-4 py-2.5 rounded-full bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 text-sm outline-none focus:border-[#F24822]"
          />
        </div>
      )}

      {/* Pill Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {SECTIONS.map((s) => {
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`relative px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'text-white'
                  : 'bg-white dark:bg-[#14161D] text-neutral-600 dark:text-neutral-300 border border-black/6 dark:border-white/10'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="exploreTabPill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full coral-gradient shadow-sm"
                />
              )}
              <span className="relative z-10">{s.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 rounded-3xl bg-neutral-200/80 dark:bg-[#1B1E28] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {section === 'hub' && (
            <div className="space-y-4">
              {overview && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10">
                    <div className="flex items-center gap-2 text-[#F24822]">
                      <Megaphone className="w-4 h-4" />
                      <span className="text-xs font-bold uppercase">Notices</span>
                    </div>
                    <p className="mt-2 text-2xl font-extrabold text-neutral-900 dark:text-white">
                      {overview.noticeCount}
                    </p>
                  </div>
                  <div className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10">
                    <div className="flex items-center gap-2 text-emerald-500">
                      <FlaskConical className="w-4 h-4" />
                      <span className="text-xs font-bold uppercase">Open Labs</span>
                    </div>
                    <p className="mt-2 text-2xl font-extrabold text-neutral-900 dark:text-white">
                      {overview.openLabs}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
                  University Notices
                </h2>
                {notices.length === 0 ? (
                  <p className="text-sm text-neutral-400 py-4">No notices posted.</p>
                ) : (
                  notices.map((n) => (
                    <div
                      key={n.id}
                      className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0EB] dark:bg-[#F24822]/20 text-[#F24822] text-[10px] font-extrabold uppercase">
                          {n.category}
                        </span>
                        <span className="text-[11px] text-neutral-400">{timeAgo(n.createdAt)}</span>
                      </div>
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-white">{n.title}</h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                        {n.body}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
                  Research Labs
                </h2>
                {labs.map((lab) => (
                  <div
                    key={lab.id}
                    className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                        {lab.name}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {lab.description || lab.departmentName || 'Faculty Research Group'}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                        lab.status === 'OPEN'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                      }`}
                    >
                      {lab.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'societies' && (
            <div className="space-y-4">
              {elections.length > 0 && (
                <div className="space-y-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                    <Vote className="w-3.5 h-3.5 text-[#F24822]" /> Campus Elections
                  </h2>
                  {elections.map((el) => (
                    <div
                      key={el.id}
                      className="p-4 rounded-3xl coral-gradient text-white shadow-md flex items-center justify-between gap-3"
                    >
                      <div>
                        <h3 className="text-sm font-extrabold">{el.title}</h3>
                        <p className="text-xs text-white/85 mt-0.5">
                          {el.description || 'Anonymous one-ID-one-vote ballot'}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-white/20 text-[11px] font-bold uppercase">
                        {el.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Student Societies
                </h2>
                {societies.map((soc) => (
                  <div
                    key={soc.id}
                    className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {soc.name}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 mt-0.5">
                        {soc.description || `${soc.memberCount ?? 0} members`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={soc.isMember}
                      onClick={() => handleJoinSociety(soc.id)}
                      className={`px-4 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${
                        soc.isMember
                          ? 'bg-neutral-100 dark:bg-[#1D202A] text-neutral-400'
                          : 'coral-gradient text-white shadow-xs'
                      }`}
                    >
                      {soc.isMember ? 'Joined' : 'Join'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'market' && (
            <div className="space-y-4">
              {startups.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#F24822]" /> Campus Startups
                  </h2>
                  {startups.map((st) => (
                    <div
                      key={st.id}
                      className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                          {st.name}
                        </h3>
                        {st.stage && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0EB] dark:bg-[#F24822]/20 text-[#F24822] text-[10px] font-bold">
                            {st.stage}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                        {st.tagline || st.lookingFor || 'Student-led campus venture'}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5" /> Marketplace Listings
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {listings.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10"
                    >
                      <span className="text-[10px] font-bold uppercase text-[#F24822]">
                        {item.category || 'Campus Item'}
                      </span>
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-white mt-0.5">
                        {item.title}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 line-clamp-2">
                        {item.description}
                      </p>
                      <p className="mt-2.5 text-sm font-extrabold text-neutral-900 dark:text-white">
                        {formatMoney(item.priceCents, item.currency)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === 'carpools' && (
            <div className="space-y-3">
              {carpools.length === 0 ? (
                <p className="text-sm text-neutral-400 text-center py-8">No active carpool rides.</p>
              ) : (
                carpools.map((ride) => (
                  <div
                    key={ride.id}
                    className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-[#FFF0EB] dark:bg-[#F24822]/15 text-[#F24822] flex items-center justify-center shrink-0">
                        <Car className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                          {ride.origin} → {ride.destination}
                        </h3>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          {ride.seatsAvailable} seats · {new Date(ride.departureAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-extrabold text-[#F24822]">
                      {formatMoney(ride.fareCents)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'alumni' && (
            <div className="space-y-3">
              {alumni.length === 0 ? (
                <p className="text-sm text-neutral-400 text-center py-8">No alumni found.</p>
              ) : (
                alumni.map((al) => (
                  <div
                    key={al.id}
                    className="p-4 rounded-3xl bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 flex items-center gap-3.5"
                  >
                    <img
                      src={getAvatar(al.id, al.avatarUrl)}
                      alt={al.displayName}
                      className="w-12 h-12 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-neutral-900 dark:text-white truncate">
                        {al.displayName}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate flex items-center gap-1">
                        <Building2 className="w-3 h-3 shrink-0" />
                        {al.currentRole || al.headline || 'Alumni'}
                        {al.company ? ` @ ${al.company}` : ''}
                      </p>
                    </div>
                    {al.city && (
                      <span className="px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-[#1D202A] text-[10px] font-bold text-neutral-600 dark:text-neutral-300">
                        {al.city}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'ai' && (
            <div className="rounded-[28px] bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 p-6 space-y-4 shadow-xs">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl coral-gradient text-white flex items-center justify-center shadow-md">
                  <Bot className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-neutral-900 dark:text-white">
                    QUADRA Campus AI
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Ask about courses, study tips, internships, or campus life
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  'How do I prepare for a summer software internship?',
                  'Tips to balance FYP and midterms',
                  'How can I join a research lab?',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setAiPrompt(prompt)}
                    className="px-3 py-1.5 rounded-full bg-neutral-100 dark:bg-[#1D202A] hover:bg-[#FFF0EB] hover:text-[#F24822] text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form onSubmit={handleAskAi} className="flex gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Ask QUADRA AI anything..."
                  className="flex-1 px-4 py-3 rounded-full bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40"
                />
                <motion.button
                  type="submit"
                  disabled={aiBusy || !aiPrompt.trim()}
                  whileTap={{ scale: 0.94 }}
                  className="px-5 py-3 rounded-full coral-gradient text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {aiBusy ? 'Thinking...' : 'Ask'}
                </motion.button>
              </form>

              {aiResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 rounded-2xl bg-[#FFF0EB]/60 dark:bg-[#1D202A] border border-[#F24822]/15 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#F24822]">
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiResult.provider || 'QUADRA AI'}
                  </div>
                  <p className="text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed">
                    {aiResult.output}
                  </p>
                </motion.div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
