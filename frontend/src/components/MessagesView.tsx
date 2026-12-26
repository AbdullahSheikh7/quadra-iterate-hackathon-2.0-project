import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Hash, Send, Wifi, WifiOff } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { getAvatar, timeAgo } from '../lib/format';
import { createQuadraSocket } from '../lib/socket';
import type { ChatMessage, GroupItem } from '../types/quadra';

interface MessagesViewProps {
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

export function MessagesView({ onToast }: MessagesViewProps) {
  const { user, accessToken } = useAuth();
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [socketOnline, setSocketOnline] = useState(false);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const activeGroupRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeGroupRef.current = activeGroupId;
  }, [activeGroupId]);

  useEffect(() => {
    let active = true;
    api
      .getMyGroups()
      .then((res) => {
        if (!active) return;
        const list = res.groups || [];
        setGroups(list);
        if (list.length > 0) setActiveGroupId(list[0].id);
      })
      .catch((err) => {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Unable to load groups', 'error');
        }
      })
      .finally(() => {
        if (active) setLoadingGroups(false);
      });
    return () => {
      active = false;
    };
  }, [onToast]);

  // Socket.IO connection
  useEffect(() => {
    if (!accessToken) return;
    const socket = createQuadraSocket(accessToken);
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketOnline(true);
      if (activeGroupRef.current) {
        socket.emit('group:join', { groupId: activeGroupRef.current });
      }
    });

    socket.on('disconnect', () => {
      setSocketOnline(false);
    });

    socket.on('message:new', (msg: ChatMessage) => {
      if (msg.groupId && msg.groupId !== activeGroupRef.current) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketOnline(false);
    };
  }, [accessToken]);

  // Load messages when activeGroupId changes
  useEffect(() => {
    if (!activeGroupId) return;
    let active = true;
    setLoadingMsgs(true);

    if (socketRef.current?.connected) {
      socketRef.current.emit('group:join', { groupId: activeGroupId });
    }

    api
      .getGroupMessages(activeGroupId)
      .then((res) => {
        if (!active) return;
        const ordered = [...(res.items || [])].reverse();
        setMessages(ordered);
      })
      .catch((err) => {
        if (active) {
          onToast(err instanceof Error ? err.message : 'Could not load chat', 'error');
        }
      })
      .finally(() => {
        if (active) setLoadingMsgs(false);
      });

    return () => {
      active = false;
      if (socketRef.current?.connected) {
        socketRef.current.emit('group:leave', { groupId: activeGroupId });
      }
    };
  }, [activeGroupId, onToast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeGroupId) return;
    setDraft('');

    const sock = socketRef.current;
    if (sock && sock.connected) {
      sock.emit(
        'message:send',
        { groupId: activeGroupId, body: text },
        (ack: { ok?: boolean; message?: ChatMessage; error?: string }) => {
          if (ack?.ok && ack.message) {
            const msg = ack.message;
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          } else if (ack?.error) {
            onToast(ack.error, 'error');
          }
        },
      );
      return;
    }

    try {
      const { message } = await api.sendGroupMessage(activeGroupId, text);
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Message failed to send', 'error');
    }
  };

  const activeGroup = groups.find((g) => g.id === activeGroupId);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[28px] font-extrabold tracking-tight text-neutral-900 dark:text-white">
            Messages
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Live batch, department &amp; campus group channels
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${
            socketOnline
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
          }`}
        >
          {socketOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          {socketOnline ? 'Live' : 'REST'}
        </span>
      </div>

      {/* Group selector pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {loadingGroups ? (
          <div className="h-9 w-36 rounded-full bg-neutral-200 dark:bg-[#1B1E28] animate-pulse" />
        ) : groups.length === 0 ? (
          <p className="text-xs text-neutral-400">No group channels assigned yet.</p>
        ) : (
          groups.map((g) => {
            const active = g.id === activeGroupId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveGroupId(g.id)}
                className={`relative inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'bg-white dark:bg-[#14161D] text-neutral-600 dark:text-neutral-300 border border-black/6 dark:border-white/10'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="chatGroupPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full coral-gradient shadow-sm"
                  />
                )}
                <Hash className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{g.name}</span>
              </button>
            );
          })
        )}
      </div>

      {/* Chat Panel */}
      <div className="rounded-[28px] bg-white dark:bg-[#14161D] border border-black/6 dark:border-white/10 shadow-[0_14px_34px_rgba(22,22,26,0.06)] flex flex-col h-[520px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/6 dark:border-white/8 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-neutral-900 dark:text-white">
              {activeGroup ? activeGroup.name : 'Select a channel'}
            </h2>
            {activeGroup && (
              <p className="text-[11px] text-neutral-400">
                {activeGroup.type} · {activeGroup.memberCount ?? 0} members
              </p>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loadingMsgs ? (
            <p className="text-xs text-neutral-400 text-center py-10">Loading messages...</p>
          ) : messages.length === 0 ? (
            <p className="text-xs text-neutral-400 text-center py-10">
              Say hello to your group! Messages update in real time.
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.author?.id === user?.id;
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-end gap-2.5 ${mine ? 'flex-row-reverse' : ''}`}
                >
                  {!mine && (
                    <img
                      src={getAvatar(m.author?.id || 'u', m.author?.avatarUrl)}
                      alt={m.author?.displayName || 'Member'}
                      className="w-7 h-7 rounded-full object-cover shrink-0"
                    />
                  )}
                  <div
                    className={`max-w-[76%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                      mine
                        ? 'coral-gradient text-white rounded-br-sm'
                        : 'bg-neutral-100 dark:bg-[#1D202A] text-neutral-800 dark:text-neutral-100 rounded-bl-sm'
                    }`}
                  >
                    {!mine && (
                      <p className="text-[10px] font-bold text-[#F24822] mb-0.5">
                        {m.author?.displayName || 'Member'}
                      </p>
                    )}
                    <p>{m.body}</p>
                    <p
                      className={`text-[9px] mt-1 ${
                        mine ? 'text-white/75 text-right' : 'text-neutral-400'
                      }`}
                    >
                      {timeAgo(m.createdAt)}
                    </p>
                  </div>
                </motion.div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={handleSend}
          className="p-3.5 border-t border-black/6 dark:border-white/8 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={draft}
            disabled={!activeGroupId}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={activeGroup ? `Message #${activeGroup.name}...` : 'Join a group first'}
            className="flex-1 px-4 py-2.5 rounded-full bg-neutral-100 dark:bg-[#1D202A] text-sm outline-none focus:ring-2 focus:ring-[#F24822]/40"
          />
          <motion.button
            type="submit"
            disabled={!activeGroupId || !draft.trim()}
            whileTap={{ scale: 0.92 }}
            className="w-10 h-10 rounded-full coral-gradient text-white flex items-center justify-center disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </motion.button>
        </form>
      </div>
    </div>
  );
}
