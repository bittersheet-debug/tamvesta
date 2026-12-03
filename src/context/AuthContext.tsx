import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '../types/index.ts';
import { api, getStoredToken, setStoredToken, removeStoredToken } from '../lib/api.ts';
import { realtimeSync } from '../lib/realtimeSync.ts';
import { setClientSessionId } from '../lib/deviceIdentity.ts';

function detectDeviceMetadata() {
  if (typeof navigator === 'undefined') {
    return { deviceType: 'desktop' as const, os: 'Unknown', browser: 'Browser', deviceName: 'Web Browser' };
  }
  const ua = navigator.userAgent || '';
  const isMobile = /Android|iPhone|iPod|Mobile/i.test(ua);
  const isTablet = /iPad|Tablet/i.test(ua);
  const deviceType: 'mobile' | 'tablet' | 'desktop' = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS/i.test(ua)
    ? 'macOS'
    : 'Linux';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /Chrome/i.test(ua)
    ? 'Chrome'
    : /Safari/i.test(ua)
    ? 'Safari'
    : /Firefox/i.test(ua)
    ? 'Firefox'
    : 'TAMVESTA App';
  return { deviceType, os, browser, deviceName: `${os} (${browser})` };
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  mustChangePassword: boolean;
  justLoggedIn: boolean;
  loginNotice: string | null;
  idleWarningSeconds: number | null;
  setLoginNotice: (val: string | null) => void;
  acknowledgeLoginAnimation: () => void;
  login: (username: string, password: string) => Promise<{ mustChangePassword: boolean }>;
  logout: () => void;
  extendSession: () => void;
  refreshUser: () => Promise<void>;
  setMustChangePassword: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [sessionIdleMinutes, setSessionIdleMinutes] = useState<number>(30);
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      realtimeSync.stop();
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await api.getMe();
      if (res?.user) {
        setUser(res.user);
        setMustChangePassword(!!res.mustChangePassword);
        if (typeof res.sessionIdleMinutes === 'number' && res.sessionIdleMinutes >= 5) {
          setSessionIdleMinutes(res.sessionIdleMinutes);
        }
        lastActivityRef.current = Date.now();
        realtimeSync.start(token, res.user);
      }
    } catch (err: any) {
      console.warn('Failed to restore session:', err);
      if (
        err?.status === 401 ||
        err?.status === 403 ||
        err?.status === 423 ||
        err?.code === 'SESSION_REVOKED' ||
        err?.code === 'ACCOUNT_DISABLED' ||
        err?.code === 'ACCOUNT_LOCKED' ||
        err?.code === 'SESSION_IDLE_TIMEOUT' ||
        err?.message?.includes('401') ||
        err?.message?.includes('kadaluarsa')
      ) {
        realtimeSync.stop();
        removeStoredToken();
        setUser(null);
        if (err?.message) {
          setLoginNotice(err.message);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Connect real-time multi-device stream & handle session revocation across devices
  useEffect(() => {
    const token = getStoredToken();
    if (user && token) {
      realtimeSync.start(token, user);
    } else {
      realtimeSync.stop();
    }

    const handleRevoked = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      realtimeSync.stop();
      removeStoredToken();
      setUser(null);
      setMustChangePassword(false);
      setLoginNotice(detail?.reason || 'Sesi akun Anda telah dicabut atau akun dinonaktifkan oleh Admin.');
    };

    const handleRealtimeUserSync = (e: Event) => {
      const ev = (e as CustomEvent)?.detail;
      if (ev?.entity === 'users' || ev?.entity === 'system' || ev?.entity === 'devices') {
        refreshUser();
      }
    };

    window.addEventListener('tamvesta_session_revoked', handleRevoked);
    window.addEventListener('tamvesta_realtime_sync', handleRealtimeUserSync);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('tamvesta_admin_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'REFRESH_ALL' || event.data?.userId === user?.id) {
          refreshUser();
        }
      };
    } catch (_) {}

    return () => {
      window.removeEventListener('tamvesta_session_revoked', handleRevoked);
      window.removeEventListener('tamvesta_realtime_sync', handleRealtimeUserSync);
      try {
        channel?.close();
      } catch (_) {}
    };
  }, [user?.id, refreshUser]);

  const login = async (username: string, password: string) => {
    const res = await api.login({ username, password });
    setStoredToken(res.token);
    if ((res as any).sessionId) {
      setClientSessionId((res as any).sessionId);
    }
    if (typeof (res as any).sessionIdleMinutes === 'number' && (res as any).sessionIdleMinutes >= 5) {
      setSessionIdleMinutes((res as any).sessionIdleMinutes);
    }
    lastActivityRef.current = Date.now();
    setIdleWarningSeconds(null);
    setUser(res.user);
    setMustChangePassword(res.mustChangePassword);
    setJustLoggedIn(true);
    sessionStorage.removeItem('tamvesta_welcome_shown');
    realtimeSync.start(res.token, res.user);
    // Keep metadata enriched for device monitor
    try {
      const meta = detectDeviceMetadata();
      const sessRes = await api.recordDeviceSession({
        ...meta,
        id: (res as any).sessionId,
      });
      if (sessRes?.session?.id) {
        setClientSessionId(sessRes.session.id);
      }
    } catch (_) {}
    return { mustChangePassword: res.mustChangePassword };
  };

  const acknowledgeLoginAnimation = useCallback(() => {
    setJustLoggedIn(false);
    try {
      sessionStorage.setItem('tamvesta_welcome_shown', 'true');
    } catch (_) {}
  }, []);

  const logout = useCallback(() => {
    api.logoutServer().catch(() => {});
    realtimeSync.stop();
    removeStoredToken();
    setUser(null);
    setMustChangePassword(false);
    setJustLoggedIn(false);
    setIdleWarningSeconds(null);
    sessionStorage.removeItem('tamvesta_welcome_shown');
  }, []);

  const extendSession = useCallback(() => {
    lastActivityRef.current = Date.now();
    setIdleWarningSeconds(null);
    api.getMe().catch(() => {});
  }, []);

  // Automatic Idle Logout Guard (default 30 menit tidak aktif)
  useEffect(() => {
    if (!user) {
      setIdleWarningSeconds(null);
      return;
    }

    const markActive = () => {
      lastActivityRef.current = Date.now();
      setIdleWarningSeconds(null);
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const idleLimitMs = Math.max(5, sessionIdleMinutes) * 60 * 1000;
    const warningWindowMs = 90 * 1000;

    const timer = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = idleLimitMs - elapsed;
      if (remaining <= 0) {
        logout();
        setLoginNotice(`Sesi berakhir otomatis karena tidak ada aktivitas selama ${sessionIdleMinutes} menit demi keamanan akun.`);
      } else if (remaining <= warningWindowMs) {
        setIdleWarningSeconds(Math.max(1, Math.ceil(remaining / 1000)));
      } else {
        setIdleWarningSeconds(null);
      }
    }, 5000);

    return () => {
      clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, markActive));
    };
  }, [user?.id, sessionIdleMinutes, logout]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        mustChangePassword,
        justLoggedIn,
        loginNotice,
        idleWarningSeconds,
        setLoginNotice,
        acknowledgeLoginAnimation,
        login,
        logout,
        extendSession,
        refreshUser,
        setMustChangePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
