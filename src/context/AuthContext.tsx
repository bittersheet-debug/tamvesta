import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '../types/index.ts';
import {
  api,
  getStoredToken,
  getStoredRefreshToken,
  setStoredToken,
  setStoredRefreshToken,
  removeStoredToken,
  refreshAccessToken,
} from '../lib/api.ts';
import { offlineStore } from '../lib/offlineStore.ts';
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
  login: (username: string, password: string) => Promise<{ mustChangePassword: boolean; user: User }>;
  logout: () => void;
  extendSession: () => void;
  refreshUser: () => Promise<void>;
  setMustChangePassword: (val: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const hasSession = Boolean(getStoredToken() || getStoredRefreshToken());
      if (!hasSession) return null;
      return offlineStore.getCurrentUser();
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => {
    try {
      const hasSession = Boolean(getStoredToken() || getStoredRefreshToken());
      const cached = offlineStore.getCurrentUser();
      return hasSession && !cached;
    } catch {
      return true;
    }
  });
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const lastLoginAtRef = useRef<number>(0);

  const refreshUser = useCallback(async () => {
    let token = getStoredToken();
    const refreshToken = getStoredRefreshToken();

    if (!token && refreshToken) {
      token = await refreshAccessToken();
    }

    if (!token && !refreshToken) {
      realtimeSync.stop();
      setUser(null);
      setMustChangePassword(false);
      setLoading(false);
      return;
    }

    try {
      const res = await api.getMe();
      if (res?.user) {
        setUser(res.user);
        setMustChangePassword(false);
        setLoginNotice(null);
        const latestToken = getStoredToken();
        if (latestToken) {
          realtimeSync.start(latestToken, res.user);
        }
      }
    } catch (err: any) {
      console.warn('Session check status:', err);
      const isAuthRevocation =
        err?.status === 401 ||
        err?.status === 403 ||
        err?.status === 423 ||
        err?.code === 'SESSION_REVOKED' ||
        err?.code === 'ACCOUNT_DISABLED' ||
        err?.code === 'ACCOUNT_LOCKED';

      if (isAuthRevocation) {
        // Coba pulihkan menggunakan refresh token sebelum menyerah
        const renewed = getStoredRefreshToken() ? await refreshAccessToken() : null;
        if (renewed) {
          try {
            const retried = await api.getMe();
            if (retried?.user) {
              setUser(retried.user);
              setMustChangePassword(false);
              setLoginNotice(null);
              realtimeSync.start(renewed, retried.user);
              return;
            }
          } catch (_) {}
        }

        realtimeSync.stop();
        removeStoredToken();
        setUser(null);
        setMustChangePassword(false);
        if (
          err?.code === 'ACCOUNT_LOCKED' ||
          err?.code === 'ACCOUNT_DISABLED' ||
          err?.code === 'SESSION_REVOKED'
        ) {
          setLoginNotice(err.message || null);
        }
      } else {
        // Offline / koneksi sementara terputus: pertahankan sesi yang tersimpan di perangkat
        const cached = offlineStore.getCurrentUser();
        if (cached) {
          setUser(cached);
          setMustChangePassword(false);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Perbarui access token di latar belakang saat aplikasi dibuka kembali ke foreground / secara berkala
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && (getStoredToken() || getStoredRefreshToken())) {
        refreshUser();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    const keepAliveTimer = setInterval(() => {
      if (getStoredRefreshToken()) {
        refreshAccessToken().catch(() => {});
      }
    }, 30 * 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(keepAliveTimer);
    };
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
      // Abaikan sinyal usang dalam 5 detik pertama setelah login baru berhasil
      if (Date.now() - lastLoginAtRef.current < 5000) {
        return;
      }
      const detail = (e as CustomEvent)?.detail;
      realtimeSync.stop();
      removeStoredToken();
      setUser(null);
      setMustChangePassword(false);
      setLoginNotice(detail?.reason || 'Sesi akun Anda telah berakhir. Silakan masuk kembali.');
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
    lastLoginAtRef.current = Date.now();
    setStoredToken(res.token);
    if (res.refreshToken) {
      setStoredRefreshToken(res.refreshToken);
    }
    if (res.sessionId) {
      setClientSessionId(res.sessionId);
    }
    setLoginNotice(null);
    setUser(res.user);
    setMustChangePassword(false);
    setJustLoggedIn(true);
    try {
      sessionStorage.removeItem('tamvesta_welcome_shown');
    } catch (_) {}
    realtimeSync.start(res.token, res.user);
    // Perkaya metadata perangkat secara aman di latar belakang tanpa memengaruhi login
    try {
      const meta = detectDeviceMetadata();
      const sessRes = await api.recordDeviceSession({
        ...meta,
        id: res.sessionId,
      });
      if (sessRes?.session?.id) {
        setClientSessionId(sessRes.session.id);
      }
    } catch (_) {}
    return { mustChangePassword: false, user: res.user };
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
    setLoginNotice(null);
    try {
      sessionStorage.removeItem('tamvesta_welcome_shown');
    } catch (_) {}
  }, []);

  const extendSession = useCallback(() => {
    refreshAccessToken().catch(() => {});
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        mustChangePassword,
        justLoggedIn,
        loginNotice,
        idleWarningSeconds: null,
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
