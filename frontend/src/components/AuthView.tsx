import { useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../lib/api';
import { ThemeToggle } from './ThemeToggle';

interface AuthViewProps {
  onToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
}

export function AuthView({ onToast }: AuthViewProps) {
  const { login, completeMfa, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('ayesha@quadra.edu.pk');
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [universityIdNumber, setUniversityIdNumber] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mfaToken) {
        await completeMfa(mfaToken, mfaCode.trim());
        onToast('Welcome back to QUADRA!', 'success');
        return;
      }

      if (mode === 'login') {
        const res = await login(email.trim(), password);
        if (res.mfaRequired && res.mfaToken) {
          setMfaToken(res.mfaToken);
          onToast('Enter your 6-digit MFA code to finish signing in.', 'info');
        } else {
          onToast('Signed in to QUADRA', 'success');
        }
      } else {
        const res = await register({
          universityIdNumber: universityIdNumber.trim(),
          email: email.trim(),
          password,
          displayName: displayName.trim() || undefined,
        });
        onToast(res.message || 'Account created! Check your university email.', 'success');
        setMode('login');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword(DEMO_PASSWORD);
    setMode('login');
    setMfaToken('');
    setBusy(true);
    try {
      const res = await login(demoEmail, DEMO_PASSWORD);
      if (res.mfaRequired && res.mfaToken) {
        setMfaToken(res.mfaToken);
        onToast('MFA code required for this account.', 'info');
      } else {
        onToast(`Signed in as ${demoEmail}`, 'success');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to sign in — is backend running?', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-8 ambient-mesh-light dark:ambient-mesh-dark">
      <div className="absolute top-5 right-5 z-20">
        <ThemeToggle />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[980px] grid grid-cols-1 lg:grid-cols-12 rounded-[32px] overflow-hidden bg-white/85 dark:bg-[#14161D]/90 backdrop-blur-2xl border border-black/6 dark:border-white/10 shadow-[0_24px_60px_rgba(22,22,26,0.12)]"
      >
        {/* Left editorial hero */}
        <div className="lg:col-span-5 relative p-8 sm:p-10 flex flex-col justify-between coral-gradient text-white overflow-hidden">
          <div className="absolute -right-14 -bottom-14 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none" />
          <div className="absolute -left-10 top-16 w-40 h-40 rounded-full bg-amber-300/20 blur-2xl pointer-events-none" />

          <div>
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/18 backdrop-blur-md text-xs font-bold tracking-wide uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              QUADRA Campus Network
            </div>

            <h1 className="mt-7 text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.1]">
              One university.
              <br />
              Connected for life.
            </h1>
            <p className="mt-4 text-sm text-white/85 leading-relaxed">
              Discover campus reels, research labs, societies, live batch chats, startups, and verified alumni — all isolated securely per university.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/14 backdrop-blur-md border border-white/15">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white/80">Verified .edu.pk</p>
                <p className="text-xs text-white/90">Strict tenant isolation across batches &amp; alumni</p>
              </div>
            </div>
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/14 backdrop-blur-md border border-white/15">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white/80">Real-Time &amp; AI Ready</p>
                <p className="text-xs text-white/90">Socket.IO group rooms + QUADRA AI assistant</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right form */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-neutral-900 dark:text-white">
                {mfaToken
                  ? 'Two-Factor Check'
                  : mode === 'login'
                    ? 'Welcome back'
                    : 'Join your campus'}
              </h2>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                {mfaToken
                  ? 'Enter your authenticator TOTP code'
                  : 'Sign in with your university account or try a demo profile'}
              </p>
            </div>
          </div>

          {!mfaToken && (
            <div className="grid grid-cols-2 p-1 rounded-full bg-neutral-100 dark:bg-[#1D202A] mb-6">
              {(['login', 'register'] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setMode(tab)}
                    className={`relative py-2.5 text-sm font-bold rounded-full transition-colors cursor-pointer ${
                      active
                        ? 'text-neutral-900 dark:text-white'
                        : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="authModePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white dark:bg-[#272B38] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">
                      {tab === 'login' ? 'Sign In' : 'Register .edu.pk'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <AnimatePresence mode="wait">
              {mfaToken ? (
                <motion.div
                  key="mfa"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="space-y-3"
                >
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Authenticator Code
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="123456"
                      required
                      className="w-full pl-11 pr-4 py-3 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] border border-transparent focus:border-[#F24822] focus:bg-white dark:focus:bg-[#181A22] outline-none text-sm font-medium transition-all"
                    />
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="space-y-3.5"
                >
                  {mode === 'register' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">
                          University ID
                        </label>
                        <div className="relative">
                          <GraduationCap className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={universityIdNumber}
                            onChange={(e) => setUniversityIdNumber(e.target.value)}
                            placeholder="22K-4109"
                            required
                            className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] border border-transparent focus:border-[#F24822] focus:bg-white dark:focus:bg-[#181A22] outline-none text-sm transition-all"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">
                          Display Name
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Sara Ahmed"
                            className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] border border-transparent focus:border-[#F24822] focus:bg-white dark:focus:bg-[#181A22] outline-none text-sm transition-all"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">
                      University Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="ayesha@quadra.edu.pk"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] border border-transparent focus:border-[#F24822] focus:bg-white dark:focus:bg-[#181A22] outline-none text-sm transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 12 characters"
                        required
                        className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-neutral-100 dark:bg-[#1D202A] border border-transparent focus:border-[#F24822] focus:bg-white dark:focus:bg-[#181A22] outline-none text-sm transition-all"
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="submit"
              disabled={busy}
              whileTap={{ scale: 0.98 }}
              className="w-full py-3.5 rounded-full coral-gradient text-white font-bold text-sm shadow-[0_10px_24px_rgba(242,72,34,0.34)] hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>
                {busy
                  ? 'Connecting...'
                  : mfaToken
                    ? 'Verify MFA'
                    : mode === 'login'
                      ? 'Sign In to QUADRA'
                      : 'Create University Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
          </form>

          {/* 1-Click Demo Accounts */}
          <div className="mt-7 pt-5 border-t border-black/6 dark:border-white/8">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                1-Click Demo Sign In
              </span>
              <span className="text-[11px] font-medium text-neutral-400">
                Password: {DEMO_PASSWORD}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <motion.button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => quickLogin(acc.email)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-neutral-100 hover:bg-[#FFF0EB] hover:text-[#F24822] dark:bg-[#1D202A] dark:hover:bg-[#F24822]/20 dark:hover:text-[#FF7857] text-neutral-700 dark:text-neutral-200 border border-transparent hover:border-[#F24822]/25 transition-colors cursor-pointer"
                >
                  {acc.name.split(' ')[0]} · {acc.role}
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
