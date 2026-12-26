import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  api,
  clearStoredSession,
  getStoredSession,
  saveStoredSession,
  type LoginResult,
} from '../lib/api';
import type { AuthUser } from '../types/quadra';

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  completeMfa: (mfaToken: string, code: string) => Promise<void>;
  register: (payload: {
    universityIdNumber: string;
    email: string;
    password: string;
    displayName?: string;
  }) => Promise<{ message: string; verificationToken?: string }>;
  refreshUser: () => Promise<void>;
  updateLocalUser: (patch: Partial<AuthUser>) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const initial = getStoredSession();
  const [user, setUser] = useState<AuthUser | null>(initial.user);
  const [accessToken, setAccessToken] = useState<string>(initial.accessToken);
  const [loading, setLoading] = useState<boolean>(Boolean(initial.accessToken));

  const refreshUser = useCallback(async () => {
    try {
      const { user: freshUser } = await api.me();
      setUser(freshUser);
      saveStoredSession({ user: freshUser });
    } catch {
      clearStoredSession();
      setUser(null);
      setAccessToken('');
    }
  }, []);

  useEffect(() => {
    if (!initial.accessToken) {
      setLoading(false);
      return;
    }
    let active = true;
    api
      .me()
      .then(({ user: freshUser }) => {
        if (!active) return;
        setUser(freshUser);
        saveStoredSession({ user: freshUser });
      })
      .catch(() => {
        if (!active) return;
        clearStoredSession();
        setUser(null);
        setAccessToken('');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initial.accessToken]);

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password);
    if (!res.mfaRequired && res.accessToken && res.user) {
      saveStoredSession({
        accessToken: res.accessToken,
        csrfToken: res.csrfToken || '',
        user: res.user,
      });
      setAccessToken(res.accessToken);
      setUser(res.user);
      // Fetch enriched /me in background
      api
        .me()
        .then(({ user: full }) => {
          setUser(full);
          saveStoredSession({ user: full });
        })
        .catch(() => {});
    }
    return res;
  };

  const completeMfa = async (mfaToken: string, code: string) => {
    const res = await api.mfaLogin(mfaToken, code);
    if (res.accessToken && res.user) {
      saveStoredSession({
        accessToken: res.accessToken,
        csrfToken: res.csrfToken || '',
        user: res.user,
      });
      setAccessToken(res.accessToken);
      setUser(res.user);
    }
  };

  const register = (payload: {
    universityIdNumber: string;
    email: string;
    password: string;
    displayName?: string;
  }) => api.register(payload);

  const updateLocalUser = (patch: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const merged = { ...prev, ...patch };
      saveStoredSession({ user: merged });
      return merged;
    });
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout network errors
    } finally {
      clearStoredSession();
      setUser(null);
      setAccessToken('');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        login,
        completeMfa,
        register,
        refreshUser,
        updateLocalUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
