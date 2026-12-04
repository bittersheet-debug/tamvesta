import {
  offlineStore,
  isDemoStudent,
} from './offlineStore.ts';
import { isAppOnline } from './onlineStatus.ts';
import { getClientDeviceId, getClientSessionId, setClientSessionId, clearClientSessionId } from './deviceIdentity.ts';
import type {
  User,
  UserRole,
  UserBadgeCode,
  StoryHighlight,
  PostMediaItem,
  PostMusicAttachment,
  MusicTrack,
  MusicPlaylist,
  MusicUserLibrary,
  AttendanceScanLog,
  PasswordAuditEntry,
  Subject,
  DigitalBook,
  Announcement,
  Quiz,
  QuizAttempt,
  AttendanceEvent,
  AttendanceRecord,
  PresenceHistoryEntry,
  ScanResultPayload,
  PasswordResetRequest,
  StudentPost,
  PostComment,
  Story,
  PersonalNote,
  AppNotification,
  GameRoom,
  GamePlayer,
  GameType,
  SpySettings,
  MafiaSettings,
  DirectMessage,
  DMConversation,
  StudentNote,
  LostFoundItem,
  LostFoundClaim,
  ActivityPermission,
  AppReport,
  AppReportStatus,
  ClassSchedule,
  DeviceSession,
  SchoolClass,
  SchoolActivityLog,
  LoginHistoryEntry,
  SuspiciousActivityEntry,
  SecurityAuditEntry,
  SecurityBackupRecord,
  SystemSecuritySettings,
  SecurityCenterOverview,
  OsisPermissionsConfig,
  SupportPermissionsConfig,
} from '../types/index.ts';
import {
  createGameRoom,
  joinOrReconnectRoom,
  startSpyGame,
  startMafiaGame,
  evaluateSpyVoting,
  evaluateMafiaNight,
  evaluateMafiaVoting,
} from './gameEngine.ts';

const TOKEN_KEY = 'tamvesta_auth_token';
const REFRESH_TOKEN_KEY = 'tamvesta_refresh_token';
const SERVER_URL_KEY = 'tamvesta_server_url';
export const DEFAULT_SERVER_URL = 'https://tamvesta.vercel.app';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export function setStoredRefreshToken(refreshToken: string) {
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function removeStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  clearClientSessionId();
  offlineStore.setCurrentUserId(null);
}

/** Ambil base URL server yang tersimpan, default ke Vercel Cloud https://tamvesta.vercel.app */
export function getServerUrl(): string {
  const stored = localStorage.getItem(SERVER_URL_KEY);
  // Bersihkan URL lama dan selalu arahkan ke https://tamvesta.vercel.app
  if (stored && !stored.startsWith('https://tamvesta.vercel.app')) {
    localStorage.removeItem(SERVER_URL_KEY);
    return DEFAULT_SERVER_URL;
  }
  return DEFAULT_SERVER_URL;
}

/** Simpan base URL server agar APK bisa konek ke laptop */
export function setServerUrl(url: string) {
  const trimmed = url.replace(/\/+$/, ''); // hapus trailing slash
  localStorage.setItem(SERVER_URL_KEY, trimmed);
}

export function clearServerUrl() {
  localStorage.removeItem(SERVER_URL_KEY);
}

/**
 * Cek apakah server yang dikonfigurasi bisa dijangkau.
 * Return true jika /api/health merespons OK.
 */
export async function pingServer(customUrl?: string): Promise<boolean> {
  const base = (customUrl !== undefined ? customUrl : getServerUrl()).replace(/\/+$/, '');
  if (!base) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${base}/api/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

// Detect if running in native Capacitor standalone APK or without remote backend
const isStandalone = typeof window !== 'undefined' && (
  window.location.protocol === 'capacitor:' ||
  window.location.protocol === 'file:' ||
  (window as any).Capacitor?.isNativePlatform?.() ||
  !window.location.hostname
);

/**
 * Resolves a relative endpoint like '/api/auth/login' to the full URL.
 * Priority: (1) if browser is directly accessing via HTTP/HTTPS, use relative path or custom server URL.
 * (2) configured/default server URL for standalone APK.
 */
export function resolveUrl(endpoint: string): string {
  if (typeof window !== 'undefined') {
    const resolvedServer = getServerUrl();
    const hasExplicitCustomServer = Boolean(localStorage.getItem(SERVER_URL_KEY));
    if (hasExplicitCustomServer && resolvedServer) {
      return `${resolvedServer.replace(/\/+$/, '')}${endpoint}`;
    }

    const host = window.location.hostname || '';
    const port = window.location.port || '';
    const isCapacitorWebView =
      isStandalone ||
      ((host === 'localhost' || host === '127.0.0.1') && !port);

    // Jika berjalan di browser web (Vercel, Vite dev, localhost:PORT, atau LAN IP:PORT), gunakan relative endpoint
    if (!isCapacitorWebView && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
      return endpoint;
    }

    // Jika di Android APK (Capacitor / WebView tanpa port HTTP dev)
    return `${DEFAULT_SERVER_URL}${endpoint}`;
  }
  const base = getServerUrl();
  if (base) return `${base}${endpoint}`;
  return endpoint;
}

let refreshInFlight: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken) return null;

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const url = resolveUrl('/api/auth/refresh');
    const deviceId = getClientDeviceId();
    const sessionId = getClientSessionId();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Device-Id': deviceId,
      'Cache-Control': 'no-cache',
    };
    if (sessionId) headers['X-Session-Id'] = sessionId;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (
          res.status === 401 ||
          res.status === 403 ||
          res.status === 423
        ) {
          const code = data?.code;
          if (code === 'SESSION_REVOKED' || code === 'ACCOUNT_DISABLED' || code === 'ACCOUNT_LOCKED' || code === 'INVALID_TOKEN' || code === 'NO_REFRESH_TOKEN') {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('tamvesta_session_revoked', {
                  detail: { reason: data?.error || 'Sesi login Anda telah berakhir. Silakan masuk kembali.' },
                })
              );
            }
          }
        }
        return null;
      }

      if (data?.token) {
        setStoredToken(data.token);
        if (data.refreshToken) setStoredRefreshToken(data.refreshToken);
        if (data.sessionId) setClientSessionId(data.sessionId);
        if (data.user) {
          offlineStore.setCurrentUserId(data.user.id);
          offlineStore.syncUserFromServer(data.user);
        }
        return data.token as string;
      }
      return null;
    } catch {
      clearTimeout(timer);
      // Kegagalan jaringan sementara TIDAK mencabut sesi permanen pengguna
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function tryServerRequest<T>(endpoint: string, options: RequestInit = {}, _retried = false): Promise<T> {
  const url = resolveUrl(endpoint);
  const isPublicAuthEndpoint =
    endpoint.startsWith('/api/auth/login') ||
    endpoint.startsWith('/api/auth/refresh') ||
    endpoint.startsWith('/api/auth/register');
  const token = isPublicAuthEndpoint ? null : getStoredToken();
  const deviceId = getClientDeviceId();
  const sessionId = isPublicAuthEndpoint ? null : getClientSessionId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Device-Id': deviceId,
    'Cache-Control': 'no-cache',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (sessionId) {
    headers['X-Session-Id'] = sessionId;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 14000);

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Pembaruan token otomatis tanpa mengganggu pengguna jika access token habis masa berlaku
      if (
        response.status === 401 &&
        !isPublicAuthEndpoint &&
        !_retried &&
        (data?.code === 'TOKEN_EXPIRED' || data?.code === 'INVALID_TOKEN') &&
        getStoredRefreshToken()
      ) {
        const renewedToken = await refreshAccessToken();
        if (renewedToken) {
          return tryServerRequest<T>(endpoint, options, true);
        }
      }

      if (
        (response.status === 401 || response.status === 403 || response.status === 423) &&
        typeof window !== 'undefined' &&
        (data?.code === 'SESSION_REVOKED' ||
          data?.code === 'ACCOUNT_DISABLED' ||
          data?.code === 'ACCOUNT_LOCKED' ||
          (data?.code === 'INVALID_TOKEN' && (_retried || !getStoredRefreshToken()))) &&
        !isPublicAuthEndpoint
      ) {
        window.dispatchEvent(
          new CustomEvent('tamvesta_session_revoked', {
            detail: { reason: data.error || 'Sesi atau akun Anda telah dihentikan.' },
          })
        );
      }
      const err: any = new Error(data.error || data.message || `Request gagal (${response.status})`);
      err.status = response.status;
      err.code = data?.code;
      err.retryAfterMinutes = data?.retryAfterMinutes;
      err.retryAfterSeconds = data?.retryAfterSeconds;
      throw err;
    }
    return data as T;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

export const api = {
  // Pre-sync directory cache (WAJIB terautentikasi — tidak pernah memanggil tanpa token)
  syncPublicUsers: async (forceRefresh = false) => {
    if (!getStoredToken()) return null;
    try {
      const endpoint = forceRefresh ? `/api/users/public-sync?_t=${Date.now()}` : '/api/users/public-sync';
      const syncRes = await tryServerRequest<{ users: User[]; deletedUserIds?: string[] }>(endpoint, {
        headers: forceRefresh ? { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } : undefined,
      });
      if (Array.isArray(syncRes?.deletedUserIds) && syncRes.deletedUserIds.length > 0) {
        offlineStore.recordDeletedUserIds(syncRes.deletedUserIds);
      }
      if (Array.isArray(syncRes?.users)) {
        const cleanUsers = syncRes.users.filter((u: any) => !isDemoStudent(u));
        offlineStore.mergeUsersFromServer(cleanUsers);
        return cleanUsers;
      }
    } catch (_) {}
    return null;
  },

  getPublicUsers: async (): Promise<User[]> => {
    if (!getStoredToken()) return [];
    try {
      const res = await tryServerRequest<{ users: User[] }>('/api/users/public');
      if (Array.isArray(res?.users)) {
        return res.users.filter((u: any) => !isDemoStudent(u));
      }
    } catch (_) {}
    return offlineStore.getAllUsers();
  },

  // Disabled stale local upload resurrection so deleted/modified accounts remain strictly authoritative on server
  syncLocalUsersToServer: async () => {
    return null;
  },

  syncLocalTicketsToServer: async () => {
    return null;
  },

  // Auth
  registerStudent: async (data: { name: string; username: string; password: string; confirmPassword?: string; gender: 'Laki-laki' | 'Perempuan'; kelas: string }) => {
    try {
      return await tryServerRequest<{ message: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      const local = offlineStore.createStudent(data);
      return { message: 'Pendaftaran akun siswa berhasil! Silakan masuk.', user: local };
    }
  },

  registerPortalStudent: async (data: {
    name: string;
    username: string;
    password: string;
    confirmPassword?: string;
    gender: 'Laki-laki' | 'Perempuan';
    kelas: string;
    nisn?: string;
    phone?: string;
    parentName?: string;
    birthPlaceDate?: string;
    address?: string;
  }) => {
    try {
      return await tryServerRequest<{ success: boolean; message: string; registrationNumber: string; user: User }>('/api/auth/register-portal', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (err: any) {
      if (err.message && (err.message.includes('sudah') || err.message.includes('wajib') || err.message.includes('minimal') || err.message.includes('cocok'))) {
        throw err;
      }
      const local = offlineStore.registerPortalStudent(data);
      return {
        success: true,
        message: 'Pendaftaran berhasil dikirim! Status akun Anda saat ini: MENUNGGU ACC dari pihak sekolah.',
        registrationNumber: local.registrationNumber,
        user: local.user,
      };
    }
  },

  checkRegistrationStatus: async (query: string) => {
    try {
      return await tryServerRequest<{
        found: boolean;
        message?: string;
        user?: {
          name: string;
          username: string;
          registrationNumber: string;
          kelas: string;
          gender: string;
          registeredAt?: string;
          approvedAt?: string;
          approvedBy?: string;
          status: string;
          isActive: boolean;
        };
      }>(`/api/public/registration-status/${encodeURIComponent(query.trim())}`);
    } catch (_) {
      const cleanQ = query.trim().toLowerCase().replace(/^@+/, '');
      const allUsers = await api.getPublicUsers();
      const match = allUsers.find((u) => {
        if (u.role !== 'siswa') return false;
        const reg = (u.registrationNumber || '').toLowerCase();
        const uname = (u.username || '').toLowerCase().replace(/^@+/, '');
        const phone = (u.phone || '').replace(/[^0-9]/g, '');
        const qDigits = query.replace(/[^0-9]/g, '');
        return reg === cleanQ || uname === cleanQ || (qDigits.length >= 7 && phone.includes(qDigits));
      });
      if (!match) {
        return { found: false, message: 'Data pendaftaran tidak ditemukan.' };
      }
      return {
        found: true,
        user: {
          name: match.name,
          username: match.username,
          registrationNumber: match.registrationNumber || '-',
          kelas: match.kelas || '-',
          gender: match.gender || '-',
          registeredAt: match.registeredAt || match.createdAt,
          approvedAt: match.approvedAt,
          approvedBy: match.approvedBy,
          status: match.registrationStatus || (match.isActive ? 'approved' : 'pending'),
          isActive: match.isActive,
        },
      };
    }
  },

  approveStudentRegistration: async (studentId: string) => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/registrations/${studentId}/approve`, {
      method: 'POST',
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  rejectStudentRegistration: async (studentId: string) => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/registrations/${studentId}/reject`, {
      method: 'POST',
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  login: async (credentials: { username: string; password: string }) => {
    const cleanCredentials = {
      username: credentials.username.trim().toLowerCase().replace(/^@+/, ''),
      password: credentials.password,
    };

    try {
      const res = await tryServerRequest<{
        token: string;
        refreshToken?: string;
        sessionId?: string;
        user: User;
        mustChangePassword: boolean;
        persistentSession?: boolean;
        sessionIdleMinutes?: number;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(cleanCredentials),
      });
      setStoredToken(res.token);
      if (res.refreshToken) setStoredRefreshToken(res.refreshToken);
      if (res.sessionId) setClientSessionId(res.sessionId);
      offlineStore.setCurrentUserId(res.user.id);
      offlineStore.syncUserFromServer(res.user);
      return {
        ...res,
        mustChangePassword: false,
      };
    } catch (err: any) {
      if ([400, 401, 403, 423, 429].includes(err?.status)) {
        throw err;
      }
      throw new Error(
        err?.name === 'AbortError'
          ? 'Koneksi ke server utama TAMVESTA habis waktu. Periksa koneksi internet Anda.'
          : (err?.message || 'Tidak dapat terhubung ke database utama TAMVESTA. Pastikan server aktif.')
      );
    }
  },

  logoutServer: async () => {
    if (!getStoredToken()) return;
    try {
      await tryServerRequest<{ success: boolean }>('/api/auth/logout', { method: 'POST' });
    } catch (_) {}
  },

  getMe: async () => {
    const res = await tryServerRequest<{ user: User; mustChangePassword: boolean; sessionIdleMinutes?: number }>('/api/auth/me');
    offlineStore.setCurrentUserId(res.user.id);
    offlineStore.syncUserFromServer(res.user);
    return res;
  },

  changePassword: async (passwords: { oldPassword: string; newPassword: string }) => {
    const res = await tryServerRequest<{ message: string; user: User; token?: string; refreshToken?: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(passwords),
    });
    if (res.token) setStoredToken(res.token);
    if (res.refreshToken) setStoredRefreshToken(res.refreshToken);
    if (res.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  updateUsername: async (newUsername: string) => {
    const res = await tryServerRequest<{ message: string; user: User; token: string; refreshToken?: string }>('/api/auth/username', {
      method: 'PUT',
      body: JSON.stringify({ newUsername }),
    });
    if (res.token) setStoredToken(res.token);
    if (res.refreshToken) setStoredRefreshToken(res.refreshToken);
    if (res.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  updateProfile: async (data: { avatarUrl?: string; bio?: string; phone?: string; email?: string }) => {
    const res = await tryServerRequest<{ message: string; user: User }>('/api/users/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    if (res && res.user) {
      offlineStore.syncUserFromServer(res.user);
    }
    try {
      const channel = new BroadcastChannel('tamvesta_admin_sync');
      channel.postMessage({ type: 'REFRESH_ALL', timestamp: Date.now() });
      channel.close();
    } catch (_) {}
    return res;
  },

  requestPasswordReset: async (data: { newPassword: string; confirmPassword?: string; reason?: string }) => {
    try {
      const res = await tryServerRequest<{ message: string; request: PasswordResetRequest }>('/api/auth/password-reset-request', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      if (res && res.request) {
        offlineStore.saveTicketDirect(res.request);
      }
      return res;
    } catch (_) {
      const user = offlineStore.getCurrentUser();
      const req = offlineStore.createPasswordResetRequest({
        userId: user ? user.id : 'unknown',
        newPassword: data.newPassword,
        reason: data.reason,
      });
      return {
        message: 'Pengajuan ganti sandi berhasil dikirim! Menunggu persetujuan Administrator.',
        request: req,
      };
    }
  },

  getStudentTickets: async () => {
    const user = offlineStore.getCurrentUser();
    const local = user ? offlineStore.getStudentTickets(user.id) : [];
    try {
      const serverTickets = await tryServerRequest<PasswordResetRequest[]>('/api/student/tickets');
      if (Array.isArray(serverTickets)) {
        serverTickets.forEach((t) => offlineStore.saveTicketDirect(t));
      }
      const map = new Map<string, PasswordResetRequest>();
      local.forEach((t) => map.set(t.id, t));
      if (Array.isArray(serverTickets)) {
        serverTickets.forEach((t) => map.set(t.id, t));
      }
      // Sync any local tickets (e.g. offline rejections) to server
      try {
        if (local.length > 0) {
          tryServerRequest('/api/admin/sync-local-tickets', {
            method: 'POST',
            body: JSON.stringify({ tickets: local }),
          }).catch(() => {});
        }
      } catch (_) {}

      return Array.from(map.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } catch (_) {
      return local;
    }
  },

  // Admin
  getPasswordResetRequests: async () => {
    const localRequests = offlineStore.getPasswordResetRequests();
    let serverRequests: PasswordResetRequest[] = [];
    try {
      serverRequests = await tryServerRequest<PasswordResetRequest[]>('/api/admin/password-reset-requests');
    } catch (_) {
      serverRequests = [];
    }

    const map = new Map<string, PasswordResetRequest>();
    localRequests.forEach((r) => map.set(r.id, r));
    if (Array.isArray(serverRequests) && serverRequests.length > 0) {
      serverRequests.forEach((r) => {
        map.set(r.id, r);
        offlineStore.saveTicketDirect(r);
      });
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  processPasswordResetRequest: async (id: string, status: 'approved' | 'rejected' | 'acc', adminNote?: string) => {
    const normalizedStatus = status === 'acc' ? 'approved' : status;
    const finalNote = adminNote || (normalizedStatus === 'approved' ? 'ACC' : 'Ditolak');
    try {
      const serverRes = await tryServerRequest<{ message: string; request?: PasswordResetRequest }>(
        `/api/admin/password-reset-requests/${id}/process`,
        {
          method: 'POST',
          body: JSON.stringify({ status: normalizedStatus, adminNote: finalNote }),
        }
      );
      try {
        offlineStore.processPasswordResetRequest(id, normalizedStatus, finalNote);
      } catch (_) {}
      return serverRes;
    } catch (_) {
      const req = offlineStore.processPasswordResetRequest(id, normalizedStatus, finalNote);
      return { message: `Pengajuan ganti sandi berhasil di-${normalizedStatus === 'approved' ? 'ACC' : 'tolak'}.`, request: req };
    }
  },

  getStudents: async (forceRefresh = false) => {
    const endpoint = forceRefresh ? `/api/admin/students?withDeleted=true&_t=${Date.now()}` : '/api/admin/students?withDeleted=true';
    const resp = await tryServerRequest<any>(endpoint, {
      headers: forceRefresh ? { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } : undefined,
    });
    let serverStudents: User[] = [];
    if (Array.isArray(resp)) {
      serverStudents = resp;
    } else if (resp && Array.isArray(resp.students)) {
      serverStudents = resp.students;
      if (Array.isArray(resp.deletedUserIds) && resp.deletedUserIds.length > 0) {
        offlineStore.recordDeletedUserIds(resp.deletedUserIds);
      }
    }
    const cleanStudents = serverStudents.filter((ss) => !isDemoStudent(ss));
    offlineStore.mergeUsersFromServer(cleanStudents);
    return cleanStudents;
  },

  getDirectoryStudents: async (): Promise<User[]> => {
    const res = await tryServerRequest<User[]>('/api/osis/students');
    const clean = Array.isArray(res) ? res.filter((ss) => !isDemoStudent(ss)) : [];
    offlineStore.mergeUsersFromServer(clean);
    return clean;
  },

  updateStudent: async (id: string, data: Partial<User> & { password?: string; isActive?: boolean; role?: UserRole; jabatan?: string; expectedUpdatedAt?: string }) => {
    const res = await tryServerRequest<{ message: string; student: User }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    if (res?.student) {
      offlineStore.syncStudentEntity(res.student);
    }
    return res;
  },

  deleteStudent: async (id: string) => {
    const res = await tryServerRequest<{ message: string }>(`/api/admin/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    offlineStore.deleteStudent(id);
    return res;
  },

  createStudent: async (studentData: Partial<User> & { password?: string }) => {
    const rawPass = (studentData.password || '').trim();
    if (!rawPass || rawPass.length < 6) {
      throw new Error('Password awal wajib diisi minimal 6 karakter.');
    }
    const res = await tryServerRequest<{ message: string; student: User }>('/api/admin/students', {
      method: 'POST',
      body: JSON.stringify({
        ...studentData,
        password: rawPass,
      }),
    });
    if (res?.student) {
      offlineStore.syncUserFromServer(res.student);
    }
    return res;
  },

  toggleStudentStatus: async (studentId: string) => {
    return await tryServerRequest<{ message: string; isActive: boolean }>(`/api/admin/students/${encodeURIComponent(studentId)}/toggle-active`, {
      method: 'PATCH',
    });
  },

  resetStudentPassword: async (studentId: string, newPassword?: string) => {
    return await tryServerRequest<{ message: string }>(`/api/admin/students/${encodeURIComponent(studentId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },

  getAllUsersAdmin: async (): Promise<User[]> => {
    const res = await tryServerRequest<{ users: User[]; deletedUserIds?: string[] }>('/api/admin/users');
    if (Array.isArray(res?.deletedUserIds) && res.deletedUserIds.length > 0) {
      offlineStore.recordDeletedUserIds(res.deletedUserIds);
    }
    const users = Array.isArray(res?.users) ? res.users : [];
    offlineStore.mergeUsersFromServer(users);
    return users;
  },

  createUserByAdmin: async (data: Partial<User> & { password: string }) => {
    const res = await tryServerRequest<{ message: string; user: User }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  updateUserByAdmin: async (id: string, data: Partial<User> & { password?: string; expectedUpdatedAt?: string }) => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  toggleUserActiveByAdmin: async (id: string) => {
    return await tryServerRequest<{ message: string; isActive: boolean; user: User }>(`/api/admin/users/${encodeURIComponent(id)}/toggle-active`, {
      method: 'PATCH',
    });
  },

  deleteUserByAdmin: async (id: string) => {
    const res = await tryServerRequest<{ message: string }>(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    offlineStore.recordDeletedUserIds([id]);
    return res;
  },

  getStaff: async () => {
    const serverStaff = await tryServerRequest<User[]>('/api/admin/staff');
    const clean = Array.isArray(serverStaff) ? serverStaff : [];
    offlineStore.mergeUsersFromServer(clean);
    return clean;
  },

  resetStaffInitialPassword: async (staffId: string) => {
    return await tryServerRequest<{ message: string; initialPassword?: string }>(`/api/admin/staff/${encodeURIComponent(staffId)}/reset-initial`, {
      method: 'POST',
    });
  },

  // Subjects
  getSubjects: async () => {
    try {
      return await tryServerRequest<Subject[]>('/api/subjects');
    } catch (_) {
      return offlineStore.getSubjects();
    }
  },

  createSubject: async (data: Partial<Subject>) => {
    return await tryServerRequest<Subject>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateSubject: async (id: string, data: Partial<Subject>) => {
    return await tryServerRequest<Subject>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteSubject: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/subjects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Books
  getBooks: async () => {
    try {
      return await tryServerRequest<DigitalBook[]>('/api/books');
    } catch (_) {
      return offlineStore.getBooks();
    }
  },

  createBook: async (data: Partial<DigitalBook>) => {
    return await tryServerRequest<DigitalBook>('/api/books', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateBook: async (id: string, data: Partial<DigitalBook>) => {
    return await tryServerRequest<DigitalBook>(`/api/books/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteBook: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/books/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Announcements
  getAnnouncements: async () => {
    try {
      return await tryServerRequest<Announcement[]>('/api/announcements');
    } catch (_) {
      return offlineStore.getAnnouncements();
    }
  },

  createAnnouncement: async (data: Partial<Announcement>) => {
    return await tryServerRequest<Announcement>('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateAnnouncement: async (id: string, data: Partial<Announcement>) => {
    return await tryServerRequest<Announcement>(`/api/announcements/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteAnnouncement: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/announcements/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Quizzes
  getQuizzes: async () => {
    try {
      const res = await tryServerRequest<Quiz[]>('/api/quizzes');
      if (Array.isArray(res)) {
        offlineStore.setQuizzes(res);
        return res;
      }
      return [];
    } catch (_) {
      return offlineStore.getQuizzes();
    }
  },

  syncLocalQuizzesToServer: async () => {
    return null;
  },

  getQuizById: async (id: string) => {
    try {
      const res = await tryServerRequest<Quiz>(`/api/quizzes/${id}`);
      if (res && res.id) {
        offlineStore.saveQuiz(res);
      }
      return res;
    } catch (_) {
      return offlineStore.getQuizById(id);
    }
  },

  verifyQuizToken: async (payload: { token: string; studentName?: string; password?: string }) => {
    const cleanPayload = {
      ...payload,
      token: payload.token ? payload.token.trim().toUpperCase() : '',
    };
    try {
      const res = await tryServerRequest<{ success: boolean; quiz: Quiz }>('/api/quizzes/verify-token', {
        method: 'POST',
        body: JSON.stringify(cleanPayload),
      });
      if (res && res.quiz) {
        offlineStore.saveQuiz(res.quiz);
        try {
          const currentUser = offlineStore.getCurrentUser();
          offlineStore.recordQuizParticipant({
            quizId: res.quiz.id,
            quizTitle: res.quiz.title,
            studentId: currentUser?.id || `stu_${Date.now()}`,
            studentName: cleanPayload.studentName || currentUser?.name || 'Siswa',
            studentUsername: currentUser?.username || '',
            studentKelas: currentUser?.kelas || '-',
            tokenUsed: cleanPayload.token,
          });
        } catch (_) {}
      }
      return res;
    } catch (_) {
      const fallback = offlineStore.verifyQuizToken(cleanPayload.token, cleanPayload.password);
      if (fallback && fallback.quiz) {
        try {
          const currentUser = offlineStore.getCurrentUser();
          offlineStore.recordQuizParticipant({
            quizId: fallback.quiz.id,
            quizTitle: fallback.quiz.title,
            studentId: currentUser?.id || `stu_${Date.now()}`,
            studentName: cleanPayload.studentName || currentUser?.name || 'Siswa',
            studentUsername: currentUser?.username || '',
            studentKelas: currentUser?.kelas || '-',
            tokenUsed: cleanPayload.token,
          });
        } catch (_) {}
      }
      return fallback;
    }
  },

  generateQuizToken: async (quizId: string) => {
    try {
      return await tryServerRequest<{ token: string }>('/api/quizzes/generate-token', {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      });
    } catch (_) {
      return { token: Math.random().toString(36).substring(2, 8).toUpperCase() };
    }
  },

  createQuiz: async (data: Partial<Quiz>) => {
    const cleanToken = data.token ? data.token.trim().toUpperCase() : `TVQ-${Math.floor(1000 + Math.random() * 9000)}`;
    const preparedData = {
      ...data,
      token: cleanToken,
    };
    try {
      const res = await tryServerRequest<Quiz>('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify(preparedData),
      });
      if (res && res.id) {
        offlineStore.saveQuiz(res);
      }
      return res;
    } catch (err: any) {
      console.error('[API] Failed to create quiz on server:', err);
      const localQuiz = {
        id: 'quiz_' + Date.now(),
        title: data.title || '',
        subjectId: data.subjectId || '',
        subjectName: data.subjectName || '',
        durationMinutes: data.durationMinutes || 60,
        token: cleanToken,
        questions: data.questions || [],
        isActive: data.isActive !== false,
        status: data.status || 'active',
        createdAt: new Date().toISOString(),
      } as Quiz;
      offlineStore.saveQuiz(localQuiz);
      if (err?.status === 400 || err?.status === 401 || err?.status === 403) {
        throw new Error(err.message || 'Gagal menerbitkan kuis di server');
      }
      api.syncLocalQuizzesToServer().catch(() => {});
      return localQuiz;
    }
  },

  reportQuizViolation: async (quizId: string, data: { studentName: string; violationType: string; violationDetail: string }) => {
    // Simpan di store lokal & broadcast secara real-time
    try {
      const q = (offlineStore.getQuizzes() || []).find((x) => x.id === quizId);
      const currentUser = offlineStore.getCurrentUser();
      offlineStore.recordQuizViolation({
        quizId,
        quizTitle: q?.title || 'Kuis & Ujian Sekolah',
        studentId: currentUser?.id || '',
        studentName: data.studentName || currentUser?.name || 'Siswa',
        studentUsername: currentUser?.username || '',
        violationType: data.violationType as any,
        violationDetail: data.violationDetail,
      });
    } catch (_) {}

    try {
      return await tryServerRequest<{ success: boolean; violation?: any }>(`/api/quizzes/${quizId}/violation`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return { success: true };
    }
  },

  getQuizViolations: async (quizId?: string) => {
    try {
      const query = quizId ? `?quizId=${quizId}` : '';
      const serverViolations = await tryServerRequest<any[]>(`/api/quizzes/violations${query}`);
      if (Array.isArray(serverViolations)) {
        offlineStore.mergeQuizViolations(serverViolations);
        const deleted = offlineStore.getExplicitlyDeletedQuizIds();
        return serverViolations.filter((v: any) => !deleted.includes(v.quizId));
      }
    } catch (_) {}
    return offlineStore.getQuizViolations(quizId);
  },

  clearQuizViolations: async (quizId?: string) => {
    offlineStore.clearQuizViolations(quizId);
    try {
      const url = quizId ? `/api/quizzes/${quizId}/violations` : `/api/quizzes/violations`;
      return await tryServerRequest<{ success: boolean; message: string }>(url, {
        method: 'DELETE',
      });
    } catch (_) {
      return { success: true, message: 'Pelanggaran berhasil dibersihkan.' };
    }
  },

  deleteQuizViolation: async (violationId: string) => {
    const res = await tryServerRequest<{ success: boolean; message: string }>(`/api/quizzes/violations/${encodeURIComponent(violationId)}`, {
      method: 'DELETE',
    });
    offlineStore.deleteQuizViolation(violationId);
    return res;
  },

  updateQuiz: async (id: string, data: Partial<Quiz>) => {
    return await tryServerRequest<Quiz>(`/api/quizzes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteQuiz: async (id: string) => {
    const res = await tryServerRequest<{ message: string }>(`/api/quizzes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    offlineStore.deleteQuiz(id);
    offlineStore.clearQuizViolations(id);
    return res;
  },

  submitQuiz: async (quizId: string, payload: { answers: { questionId: string; selectedOption: number }[] | Record<string, string>; tokenUsed?: string }) => {
    try {
      const res = await tryServerRequest<{ message: string; attempt: QuizAttempt }>(`/api/quizzes/${quizId}/submit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res && res.attempt) {
        try {
          offlineStore.completeQuizParticipant(quizId, res.attempt.studentId || res.attempt.studentName, res.attempt.score);
        } catch (_) {}
      }
      return res;
    } catch (_) {
      const answersRecord: Record<string, string> = {};
      if (Array.isArray(payload.answers)) {
        (payload.answers as { questionId: string; selectedOption: number }[]).forEach((a) => {
          answersRecord[a.questionId] = String(a.selectedOption);
        });
      } else {
        Object.assign(answersRecord, payload.answers);
      }
      const attempt = offlineStore.submitQuizAttempt(quizId, answersRecord);
      try {
        offlineStore.completeQuizParticipant(quizId, attempt.studentId || attempt.studentName, attempt.score);
      } catch (_) {}
      return { message: 'Quiz berhasil diselesaikan!', attempt };
    }
  },

  getQuizAttempts: async (quizId?: string) => {
    try {
      const query = quizId ? `?quizId=${quizId}` : '';
      const serverAttempts = await tryServerRequest<QuizAttempt[]>(`/api/quiz-attempts${query}`);
      if (Array.isArray(serverAttempts)) {
        const deleted = offlineStore.getExplicitlyDeletedQuizIds();
        return serverAttempts.filter((a) => !deleted.includes(a.quizId));
      }
    } catch (_) {}
    return [];
  },

  getQuizParticipants: async (quizId?: string) => {
    try {
      const query = quizId ? `?quizId=${quizId}` : '';
      const serverParticipants = await tryServerRequest<any[]>(`/api/quizzes/participants${query}`);
      if (Array.isArray(serverParticipants)) {
        offlineStore.mergeQuizParticipants(serverParticipants);
        const deleted = offlineStore.getExplicitlyDeletedQuizIds();
        return serverParticipants.filter((p: any) => !deleted.includes(p.quizId));
      }
    } catch (_) {}
    return offlineStore.getQuizParticipants(quizId);
  },

  // Attendance
  getAttendanceEvents: async () => {
    try {
      return await tryServerRequest<AttendanceEvent[]>('/api/attendance/events');
    } catch (_) {
      return offlineStore.getAttendanceEvents();
    }
  },

  getActiveAttendanceEvent: async () => {
    try {
      return await tryServerRequest<AttendanceEvent | null>('/api/attendance/events/active');
    } catch (_) {
      return offlineStore.getActiveAttendanceEvent();
    }
  },

  scanAttendance: async (payload: {
    qrData?: string;
    qrToken?: string;
    eventId?: string;
    isManualEntry?: boolean;
    allowCorrection?: boolean;
    correctionReason?: string;
  }): Promise<ScanResultPayload> => {
    if (!isAppOnline()) {
      return {
        status: 'SERVER_ERROR',
        reasonCode: 'OFFLINE',
        message: 'Koneksi internet diperlukan untuk memvalidasi absensi QR.',
        scanTime: new Date().toISOString(),
      };
    }
    return await tryServerRequest<ScanResultPayload>('/api/attendance/scan', {
      method: 'POST',
      body: JSON.stringify({
        qrData: payload.qrData || payload.qrToken || '',
        eventId: payload.eventId,
        isManualEntry: payload.isManualEntry,
        allowCorrection: payload.allowCorrection,
        correctionReason: payload.correctionReason,
      }),
    });
  },

  getStudentAttendance: async (studentId: string) => {
    try {
      return await tryServerRequest<AttendanceRecord[]>(`/api/attendance/student/${studentId}`);
    } catch (_) {
      return offlineStore.getStudentAttendance(studentId);
    }
  },

  getAttendanceStats: async () => {
    try {
      return await tryServerRequest<{ hadir: number; sakit: number; izin: number; alpha: number }>('/api/attendance/stats');
    } catch (_) {
      return offlineStore.getAttendanceStats();
    }
  },

  getMyPresenceHistory: async (): Promise<PresenceHistoryEntry[]> => {
    const res = await tryServerRequest<PresenceHistoryEntry[]>('/api/presence/my-history');
    return Array.isArray(res) ? res : [];
  },

  validateQrIdentity: async (qrData: string): Promise<{
    valid: boolean;
    kind: 'tsid' | 'event' | 'unknown';
    status: string;
    message: string;
    user?: Partial<User>;
    event?: AttendanceEvent;
  }> => {
    return await tryServerRequest('/api/attendance/validate-qr', {
      method: 'POST',
      body: JSON.stringify({ qrData }),
    });
  },

  selfCheckinAttendance: async (payload: { qrData?: string; eventId?: string }): Promise<ScanResultPayload> => {
    if (!isAppOnline()) {
      return {
        status: 'SERVER_ERROR',
        reasonCode: 'OFFLINE',
        message: 'Koneksi internet diperlukan untuk melakukan absensi QR.',
        scanTime: new Date().toISOString(),
      };
    }
    return await tryServerRequest<ScanResultPayload>('/api/attendance/self-checkin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Student Feed Posts (Hanya diisi oleh akun terdaftar)
  getPosts: async () => {
    const deletedPostIds = offlineStore.getDeletedPostIds();
    const localPosts = offlineStore.getPosts().filter((p) => !p.id.startsWith('post_seed_'));
    let serverPosts: StudentPost[] = [];
    try {
      serverPosts = await tryServerRequest<StudentPost[]>('/api/posts');
      if (Array.isArray(serverPosts)) {
        serverPosts = serverPosts.filter((p) => !p.id.startsWith('post_seed_'));
      }
    } catch (_) {
      serverPosts = [];
    }

    const postMap = new Map<string, StudentPost>();
    localPosts.forEach((p) => {
      if (!deletedPostIds.includes(p.id)) {
        postMap.set(p.id, p);
      }
    });

    if (Array.isArray(serverPosts) && serverPosts.length > 0) {
      serverPosts.forEach((p) => {
        if (!deletedPostIds.includes(p.id)) {
          if (postMap.has(p.id)) {
            postMap.set(p.id, { ...postMap.get(p.id)!, ...p });
          } else {
            postMap.set(p.id, p);
          }
        }
      });
    }

    const merged = Array.from(postMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    offlineStore.setPostsList(merged);
    return merged;
  },

  createPost: async (data: {
    caption: string;
    mediaUrl?: string;
    mediaType?: 'photo' | 'video' | 'none';
    mediaName?: string;
    mediaUrls?: PostMediaItem[];
    location?: string;
    privacy?: 'public' | 'followers' | 'class';
    music?: PostMusicAttachment;
    isPinned?: boolean;
  }) => {
    if (!isAppOnline()) {
      throw new Error('Koneksi internet diperlukan untuk menerbitkan postingan dan mengunggah media.');
    }
    const res = await tryServerRequest<StudentPost>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    offlineStore.savePostDirect(res);
    return res;
  },

  toggleLikePost: async (postId: string) => {
    try {
      return await tryServerRequest<{ isLiked: boolean; likesCount: number }>(`/api/posts/${postId}/like`, {
        method: 'POST',
      });
    } catch (_) {
      return offlineStore.toggleLikePost(postId);
    }
  },

  addComment: async (
    postId: string,
    text: string,
    replyData?: {
      replyToCommentId?: string;
      replyToUsername?: string;
      replyToAuthorName?: string;
      replyToAuthorId?: string;
    }
  ) => {
    try {
      return await tryServerRequest<PostComment>(`/api/posts/${postId}/comment`, {
        method: 'POST',
        body: JSON.stringify({
          text,
          content: text,
          ...replyData,
        }),
      });
    } catch (_) {
      return offlineStore.addComment(postId, text, replyData);
    }
  },

  updatePost: async (postId: string, caption: string) => {
    try {
      return await tryServerRequest<StudentPost>(`/api/posts/${postId}`, {
        method: 'PUT',
        body: JSON.stringify({ caption }),
      });
    } catch (_) {
      return offlineStore.updatePost(postId, caption);
    }
  },

  deletePost: async (postId: string) => {
    const res = await tryServerRequest<{ message: string }>(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    offlineStore.deletePost(postId);
    return res;
  },

  togglePinPost: async (postId: string) => {
    try {
      const res = await tryServerRequest<{ message: string; post: StudentPost }>(`/api/posts/${postId}/pin`, {
        method: 'POST',
      });
      if (res?.post) {
        offlineStore.savePostDirect(res.post);
      }
      return res;
    } catch (_) {
      const post = offlineStore.togglePinPost(postId);
      return { message: post.isPinned ? 'Postingan disematkan!' : 'Sematan dilepas.', post };
    }
  },

  sendRefreshSignal: async (data?: { userName?: string; userKelas?: string }) => {
    const me = offlineStore.getCurrentUser();
    try {
      const res = await tryServerRequest<{ success: boolean; message: string; signal: any }>('/api/refresh-signals', {
        method: 'POST',
        body: JSON.stringify(data || {}),
      });
      if (res?.signal) {
        offlineStore.addRefreshSignal(res.signal);
      }
      return res;
    } catch (err) {
      if (me) {
        const sig = offlineStore.addRefreshSignal({
          userId: me.id,
          userName: data?.userName || me.name,
          userUsername: me.username,
          userKelas: data?.userKelas || me.kelas || '-',
        });
        return { success: true, message: 'Sinyal refresh tersinkron ke Admin Dashboard!', signal: sig };
      }
      throw err;
    }
  },

  getRefreshSignals: async () => {
    try {
      const res = await tryServerRequest<{ signals: any[] }>('/api/refresh-signals');
      if (res?.signals) return res.signals;
      return offlineStore.getRefreshSignals();
    } catch (_) {
      return offlineStore.getRefreshSignals();
    }
  },

  resetStudentAvatar: async (studentId: string, reason: string) => {
    const me = offlineStore.getCurrentUser();
    try {
      const res = await tryServerRequest<{ success: boolean; message: string; user: any }>('/api/moderation/avatar-reset', {
        method: 'POST',
        body: JSON.stringify({ studentId, reason }),
      });
      if (res?.user) {
        offlineStore.saveUser(res.user);
      }
      return res;
    } catch (err) {
      if (me) {
        return offlineStore.resetStudentAvatar(studentId, { id: me.id, name: me.name, username: me.username }, reason);
      }
      throw err;
    }
  },

  getModerationLogs: async () => {
    try {
      const res = await tryServerRequest<{ logs: any[] }>('/api/moderation/logs');
      if (res?.logs) return res.logs;
      return offlineStore.getModerationLogs();
    } catch (_) {
      return offlineStore.getModerationLogs();
    }
  },

  toggleFollow: async (targetUserId: string) => {
    try {
      return await tryServerRequest<{ isFollowing: boolean; followersCount: number; followingCount: number }>(
        `/api/users/${targetUserId}/follow`,
        { method: 'POST' }
      );
    } catch (_) {
      return offlineStore.toggleFollow(targetUserId);
    }
  },

  getUserProfile: async (username: string) => {
    try {
      return await tryServerRequest<{
        user: Partial<User>;
        posts: StudentPost[];
        followersCount: number;
        followingCount: number;
        isSelf: boolean;
        isFollowing: boolean;
      }>(`/api/users/profile/${username}`);
    } catch (_) {
      return offlineStore.getUserProfile(username);
    }
  },

  // Stories (Hanya diisi oleh akun terdaftar - Permanen)
  getStories: async () => {
    const deletedStoryIds: string[] = offlineStore.getDeletedStoryIds();
    let serverStories: Story[] = [];
    try {
      serverStories = await tryServerRequest<Story[]>('/api/stories');
      if (Array.isArray(serverStories)) {
        serverStories = serverStories.filter((s) => !s.id.startsWith('story_seed_') && !deletedStoryIds.includes(s.id));
      }
    } catch (_) {
      serverStories = [];
    }
    const localStories = offlineStore.getStories().filter((s) => !s.id.startsWith('story_seed_') && !deletedStoryIds.includes(s.id));
    const storyMap = new Map<string, Story>();
    localStories.forEach((s) => {
      storyMap.set(s.id, s);
    });
    if (Array.isArray(serverStories) && serverStories.length > 0) {
      serverStories.forEach((s) => {
        if (storyMap.has(s.id)) {
          storyMap.set(s.id, { ...storyMap.get(s.id)!, ...s });
        } else {
          storyMap.set(s.id, s);
        }
      });
    }
    const merged = Array.from(storyMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    offlineStore.setStoriesList(merged);
    return merged;
  },

  createStory: async (data: {
    mediaUrl: string;
    mediaType: 'photo' | 'video';
    caption?: string;
    durationSeconds?: number;
    durationHours?: number;
    privacy?: 'public' | 'followers' | 'class';
  }) => {
    if (!isAppOnline()) {
      throw new Error('Koneksi internet diperlukan untuk mengunggah Story baru.');
    }
    const res = await tryServerRequest<Story>('/api/stories', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    offlineStore.saveStoryDirect(res);
    return res;
  },

  deleteStory: async (id: string) => {
    const res = await tryServerRequest<{ message: string }>(`/api/stories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    offlineStore.deleteStory(id);
    return res;
  },

  // Personal Notes (Arsip Siswa)
  getNotes: async () => {
    try {
      return await tryServerRequest<PersonalNote[]>('/api/notes');
    } catch (_) {
      return offlineStore.getNotes();
    }
  },

  createNote: async (data: { title: string; content: string; color?: string }) => {
    try {
      return await tryServerRequest<PersonalNote>('/api/notes', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.createNote(data);
    }
  },

  updateNote: async (id: string, data: { title: string; content: string; color?: string }) => {
    try {
      return await tryServerRequest<PersonalNote>(`/api/notes/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.updateNote(id, data);
    }
  },

  deleteNote: async (id?: string) => {
    if (id) {
      try {
        return await tryServerRequest<{ message: string }>(`/api/notes/${id}`, {
          method: 'DELETE',
        });
      } catch (_) {
        return offlineStore.deleteNote(id);
      }
    }
    try {
      const res = await tryServerRequest<{ success: boolean }>('/api/notes', {
        method: 'DELETE',
      });
      return res?.success ?? true;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      return offlineStore.deleteStudentNote(curId);
    }
  },

  deleteStudentNote: async (): Promise<boolean> => {
    try {
      const res = await tryServerRequest<{ success: boolean }>('/api/notes', {
        method: 'DELETE',
      });
      return res?.success ?? true;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      return offlineStore.deleteStudentNote(curId);
    }
  },

  // Notifications
  getNotifications: async () => {
    try {
      return await tryServerRequest<(AppNotification & { isRead: boolean })[]>('/api/notifications');
    } catch (_) {
      return offlineStore.getNotifications();
    }
  },

  markNotificationRead: async (id: string) => {
    return await tryServerRequest<{ success: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    });
  },

  markAllNotificationsRead: async () => {
    return await tryServerRequest<{ success: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    });
  },

  deleteNotification: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  createNotification: async (data: {
    title: string;
    message: string;
    type?: string;
    isImportant?: boolean;
    linkType?: string;
    linkId?: string;
    targetRole?: string;
    targetClass?: string;
  }) => {
    const res = await tryServerRequest<{ success: boolean; message: string; notification: AppNotification }>('/api/notifications', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.notification;
  },

  getAdminNotifications: async () => {
    return await tryServerRequest<AppNotification[]>('/api/admin/notifications');
  },

  deleteNotificationAdmin: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/admin/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // -------------------------------------------------------------
  // ARTIKEL GURU & METODE PEMBELAJARAN
  // -------------------------------------------------------------
  getArticles: async (category?: string, onlyPublished?: boolean) => {
    try {
      const q = new URLSearchParams();
      if (category) q.set('category', category);
      if (onlyPublished) q.set('onlyPublished', 'true');
      return await tryServerRequest<any[]>(`/api/articles?${q.toString()}`);
    } catch (_) {
      return offlineStore.getArticles(category, onlyPublished);
    }
  },

  getArticleById: async (id: string) => {
    try {
      return await tryServerRequest<any>(`/api/articles/${id}`);
    } catch (_) {
      const all = offlineStore.getArticles();
      return all.find((a: any) => a.id === id) || null;
    }
  },

  createArticle: async (data: any) => {
    try {
      return await tryServerRequest<any>('/api/articles', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.createArticle(data);
    }
  },

  updateArticle: async (id: string, data: any) => {
    try {
      return await tryServerRequest<any>(`/api/articles/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.updateArticle(id, data);
    }
  },

  deleteArticle: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/articles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // -------------------------------------------------------------
  // ABSENSI KELAS GURU (QR & MANUAL)
  // -------------------------------------------------------------
  getClassAttendance: async (filters: { date?: string; kelas?: string; studentId?: string; status?: string }) => {
    try {
      const q = new URLSearchParams();
      if (filters.date) q.set('date', filters.date);
      if (filters.kelas) q.set('kelas', filters.kelas);
      if (filters.studentId) q.set('studentId', filters.studentId);
      if (filters.status) q.set('status', filters.status);
      return await tryServerRequest<any[]>(`/api/class-attendance?${q.toString()}`);
    } catch (_) {
      return offlineStore.getClassAttendance(filters);
    }
  },

  recordClassAttendance: async (entries: any[]) => {
    try {
      return await tryServerRequest<{ message: string; count: number }>('/api/class-attendance', {
        method: 'POST',
        body: JSON.stringify({ entries }),
      });
    } catch (_) {
      return offlineStore.recordClassAttendance(entries);
    }
  },

  // -------------------------------------------------------------
  // TATA USAHA (TU) - TAGIHAN, TRANSAKSI, DOKUMEN & CHAT RESMI
  // -------------------------------------------------------------
  getTuitionBills: async (studentId?: string, kelas?: string, status?: string) => {
    try {
      const q = new URLSearchParams();
      if (studentId) q.set('studentId', studentId);
      if (kelas) q.set('kelas', kelas);
      if (status) q.set('status', status);
      return await tryServerRequest<any[]>(`/api/tu/bills?${q.toString()}`);
    } catch (_) {
      return offlineStore.getTuitionBills(studentId, kelas, status);
    }
  },

  createTuitionBill: async (data: any) => {
    try {
      return await tryServerRequest<any>('/api/tu/bills', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.createTuitionBill(data);
    }
  },

  updateTuitionBill: async (id: string, data: any) => {
    try {
      return await tryServerRequest<any>(`/api/tu/bills/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.updateTuitionBill(id, data);
    }
  },

  deleteTuitionBill: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/tu/bills/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getTuitionTransactions: async (type?: string) => {
    try {
      const q = type ? `?type=${type}` : '';
      return await tryServerRequest<any[]>(`/api/tu/transactions${q}`);
    } catch (_) {
      return offlineStore.getTuitionTransactions(type);
    }
  },

  createTuitionTransaction: async (data: any) => {
    try {
      return await tryServerRequest<any>('/api/tu/transactions', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.createTuitionTransaction(data);
    }
  },

  getTuDocuments: async (category?: string) => {
    try {
      const q = category ? `?category=${category}` : '';
      return await tryServerRequest<any[]>(`/api/tu/documents${q}`);
    } catch (_) {
      return offlineStore.getTuDocuments(category);
    }
  },

  createTuDocument: async (data: any) => {
    try {
      return await tryServerRequest<any>('/api/tu/documents', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.createTuDocument(data);
    }
  },

  deleteTuDocument: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/tu/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getTuChatMessages: async (studentId?: string) => {
    try {
      const q = studentId ? `?studentId=${studentId}` : '';
      return await tryServerRequest<any[]>(`/api/tu/chat${q}`);
    } catch (_) {
      return offlineStore.getTuChatMessages(studentId);
    }
  },

  createTuChatMessage: async (data: any) => {
    try {
      return await tryServerRequest<any>('/api/tu/chat', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return offlineStore.createTuChatMessage(data);
    }
  },

  // -------------------------------------------------------------
  // MANAJEMEN GURU, CENTANG BIRU & ALUMNI
  // -------------------------------------------------------------
  createTeacher: async (data: any) => {
    const res = await tryServerRequest<{ message: string; teacher: User }>('/api/admin/teachers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.teacher) {
      offlineStore.syncUserFromServer(res.teacher);
    }
    return res;
  },

  updateTeacher: async (id: string, data: any) => {
    const res = await tryServerRequest<{ message: string; teacher: User }>(`/api/admin/teachers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    if (res?.teacher) {
      offlineStore.syncUserFromServer(res.teacher);
    }
    return res;
  },

  deleteTeacher: async (id: string) => {
    const res = await tryServerRequest<{ message: string }>(`/api/admin/teachers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    offlineStore.deleteTeacherAccount(id);
    return res;
  },

  toggleVerifiedBadge: async (userId: string) => {
    return await tryServerRequest<{ message: string; isVerified: boolean }>(`/api/admin/users/${encodeURIComponent(userId)}/verified`, {
      method: 'PATCH',
    });
  },

  toggleAlumniStatus: async (studentId: string) => {
    return await tryServerRequest<{ message: string; isAlumni: boolean }>(`/api/admin/students/${encodeURIComponent(studentId)}/alumni`, {
      method: 'PATCH',
    });
  },

  createTeacherAccount: async (data: any) => {
    return api.createTeacher(data);
  },

  resetStaffPasswordToInitial: async (staffId: string) => {
    return api.resetStaffInitialPassword(staffId);
  },

  resetStaffToInitialPassword: async (staffId: string) => {
    return api.resetStaffInitialPassword(staffId);
  },

  toggleStudentActive: async (studentId: string) => {
    return api.toggleStudentStatus(studentId);
  },

  addSubject: async (data: any) => {
    return api.createSubject(data);
  },

  addBook: async (data: any) => {
    return api.createBook(data);
  },

  addAnnouncement: async (data: any) => {
    return api.createAnnouncement(data);
  },

  addQuiz: async (data: any) => {
    return api.createQuiz(data);
  },

  createAttendanceEvent: async (data: any) => {
    return await tryServerRequest<any>('/api/attendance/events', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  toggleEventSession: async (eventId: string) => {
    return await tryServerRequest<any>(`/api/attendance/events/${encodeURIComponent(eventId)}/toggle-session`, {
      method: 'PATCH',
    });
  },

  deleteAttendanceEvent: async (eventId: string) => {
    return await tryServerRequest<any>(`/api/attendance/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
    });
  },

  getAttendanceRecords: async (eventId?: string) => {
    try {
      const q = eventId ? `?eventId=${eventId}` : '';
      return await tryServerRequest<any[]>(`/api/attendance/records${q}`);
    } catch (_) {
      return [];
    }
  },

  scanQr: async (
    payload: {
      qrData?: string;
      qrToken?: string;
      eventId?: string;
      isManualEntry?: boolean;
      allowCorrection?: boolean;
      correctionReason?: string;
    } | string,
    eventId?: string
  ): Promise<ScanResultPayload> => {
    const token = typeof payload === 'string' ? payload : (payload.qrData || payload.qrToken || '');
    const evId = typeof payload === 'string' ? eventId : (payload.eventId || eventId);
    if (!isAppOnline()) {
      return {
        status: 'SERVER_ERROR',
        reasonCode: 'OFFLINE',
        message: 'Koneksi internet diperlukan untuk melakukan absensi QR.',
        scanTime: new Date().toISOString(),
      };
    }
    try {
      return await tryServerRequest<ScanResultPayload>('/api/attendance/scan', {
        method: 'POST',
        body: JSON.stringify({
          qrData: token,
          eventId: evId,
          isManualEntry: typeof payload === 'object' ? payload.isManualEntry : false,
          allowCorrection: typeof payload === 'object' ? payload.allowCorrection : false,
          correctionReason: typeof payload === 'object' ? payload.correctionReason : undefined,
        }),
      });
    } catch (err: any) {
      return {
        status: 'SERVER_ERROR',
        message: err?.message || 'Koneksi ke server bermasalah saat memvalidasi QR.',
        scanTime: new Date().toISOString(),
      };
    }
  },

  toggleVerified: async (userId: string) => {
    return api.toggleVerifiedBadge(userId);
  },

  getExportUrl: (eventId?: string) => {
    return eventId ? `/api/attendance/export/${encodeURIComponent(eventId)}` : '/api/attendance/export';
  },

  getPublicProfile: async (userId: string) => {
    try {
      return await tryServerRequest<any>(`/api/users/profile/${userId}`);
    } catch (_) {
      try {
        return await tryServerRequest<any>(`/api/users/${userId}/public-profile`);
      } catch (__) {
        const all = offlineStore.getStudents();
        const target = all.find((u) => u.id === userId || u.username === userId);
        return target
          ? { user: target, posts: [], followersCount: 0, followingCount: 0 }
          : null;
      }
    }
  },

  getTuMonthlyReports: async () => {
    try {
      return await tryServerRequest<any[]>('/api/tu/monthly-reports');
    } catch (_) {
      return offlineStore.getTuMonthlyReports();
    }
  },

  createTuMonthlyReport: async (data: any) => {
    try {
      const res = await tryServerRequest<{ message: string; report: any }>('/api/tu/monthly-reports', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      offlineStore.createTuMonthlyReport(data);
      return res;
    } catch (_) {
      const report = offlineStore.createTuMonthlyReport(data);
      return { message: 'Laporan bulanan berhasil dikirimkan ke Pemimpin & Kepala Sekolah.', report };
    }
  },

  // =============================================================
  // =============================================================
  // MULTIPLAYER GAMES API: WHO'S THE SPY & MAFIA
  // =============================================================

  getGameRooms: async () => {
    try {
      const res = await tryServerRequest<{ rooms: GameRoom[] }>('/api/games/rooms');
      if (res?.rooms && Array.isArray(res.rooms) && res.rooms.length > 0) {
        res.rooms.forEach((r) => offlineStore.saveGameRoom(r));
        return offlineStore.getGameRooms();
      }
    } catch (_) {}

    // Cloud fallback: fetch directly from data-sync on GitHub if serverless lambda has cold start/lag
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const cloudRes = await fetch(`https://raw.githubusercontent.com/bittersheet-debug/tamvesta/data-sync/data/tamvesta-data.json?_t=${Date.now()}`, {
        signal: ctrl.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (cloudRes.ok) {
        const cloudData = await cloudRes.json().catch(() => null);
        if (cloudData && Array.isArray(cloudData.gameRooms)) {
          cloudData.gameRooms.forEach((r: GameRoom) => offlineStore.saveGameRoom(r));
          return offlineStore.getGameRooms();
        }
      }
    } catch (_) {}

    return offlineStore.getGameRooms();
  },

  createGameRoom: async (gameType: GameType, spySettings?: Partial<SpySettings>, mafiaSettings?: Partial<MafiaSettings>) => {
    const me = offlineStore.getCurrentUser();
    const payload = {
      gameType,
      spySettings,
      mafiaSettings,
      user: me,
      userId: me?.id,
      userName: me?.name,
      userUsername: me?.username,
      userKelas: me?.kelas,
      userAvatarUrl: me?.avatarUrl,
    };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>('/api/games/rooms', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      if (!me) throw new Error('Pengguna belum login.');
      const room = createGameRoom(me, gameType, spySettings, mafiaSettings);
      offlineStore.saveGameRoom(room);
      return room;
    }
  },

  getGameRoom: async (code: string) => {
    const cleanCode = (code || '').trim().toUpperCase();
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(cleanCode)}`);
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
        return res.room;
      }
    } catch (_) {}

    // Periksa cache offlineStore (dengan 3-tier resilient matching)
    let local = offlineStore.getGameRoom(cleanCode);
    if (local) return local;

    // Cloud fallback langsung ke branch data-sync
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const cloudRes = await fetch(`https://raw.githubusercontent.com/bittersheet-debug/tamvesta/data-sync/data/tamvesta-data.json?_t=${Date.now()}`, {
        signal: ctrl.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (cloudRes.ok) {
        const cloudData = await cloudRes.json().catch(() => null);
        if (cloudData && Array.isArray(cloudData.gameRooms)) {
          cloudData.gameRooms.forEach((r: GameRoom) => offlineStore.saveGameRoom(r));
          local = offlineStore.getGameRoom(cleanCode);
          if (local) return local;
        }
      }
    } catch (_) {}

    throw new Error('Room tidak ditemukan.');
  },

  joinGameRoom: async (code: string) => {
    const cleanCode = (code || '').trim().toUpperCase();
    const me = offlineStore.getCurrentUser();
    const payload = {
      user: me,
      userId: me?.id,
      userName: me?.name,
      userUsername: me?.username,
      userKelas: me?.kelas,
      userAvatarUrl: me?.avatarUrl,
    };

    try {
      const res = await tryServerRequest<{ room: GameRoom; player: GamePlayer }>(`/api/games/rooms/${encodeURIComponent(cleanCode)}/join`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res;
    } catch (err: any) {
      let local = offlineStore.getGameRoom(cleanCode);
      if (!local) {
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 6000);
          const cloudRes = await fetch(`https://raw.githubusercontent.com/bittersheet-debug/tamvesta/data-sync/data/tamvesta-data.json?_t=${Date.now()}`, {
            signal: ctrl.signal,
            cache: 'no-store',
          });
          clearTimeout(timer);
          if (cloudRes.ok) {
            const cloudData = await cloudRes.json().catch(() => null);
            if (cloudData && Array.isArray(cloudData.gameRooms)) {
              cloudData.gameRooms.forEach((r: GameRoom) => offlineStore.saveGameRoom(r));
              local = offlineStore.getGameRoom(cleanCode);
            }
          }
        } catch (_) {}
      }

      if (!local) {
        throw new Error(err?.message || 'Room tidak ditemukan. Pastikan kode room sudah sesuai.');
      }

      if (!me) throw new Error('Pengguna belum login.');
      const result = joinOrReconnectRoom(local, me);
      offlineStore.saveGameRoom(result.room);

      // Sinkronisasi background ke server jika memungkinkan
      tryServerRequest(`/api/games/rooms/${encodeURIComponent(result.room.code)}/join`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }).catch(() => {});

      return result;
    }
  },

  toggleGameReady: async (code: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/ready`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      if (!me) throw new Error('Pengguna belum login.');
      const cleanU = me.username.toLowerCase();
      const p = local.players.find((pl) => pl.userId === me.id || pl.username.toLowerCase() === cleanU);
      if (p) p.isReady = !p.isReady;
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  updateGameSettings: async (code: string, settings: { spySettings?: Partial<SpySettings>; mafiaSettings?: Partial<MafiaSettings> }) => {
    const me = offlineStore.getCurrentUser();
    const payload = { ...settings, userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/settings`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      if (settings.spySettings) local.spySettings = { ...local.spySettings, ...settings.spySettings };
      if (settings.mafiaSettings) local.mafiaSettings = { ...local.mafiaSettings, ...settings.mafiaSettings };
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  startGame: async (code: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/start`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const started = local.gameType === 'spy' ? startSpyGame(local) : startMafiaGame(local);
      offlineStore.saveGameRoom(started);
      return started;
    }
  },

  advanceGamePhase: async (code: string, targetPhase: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { targetPhase, userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/next-phase`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const now = Date.now();
      if (local.gameType === 'spy') {
        if (targetPhase === 'clues') {
          local.phase = 'clues';
          local.activeCluePlayerIndex = 0;
          local.phaseDurationSeconds = local.spySettings.clueDuration || 30;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        } else if (targetPhase === 'next_clue') {
          const alive = local.players.filter((p) => p.isAlive && !p.isSpectator);
          const nextIdx = (local.activeCluePlayerIndex || 0) + 1;
          if (nextIdx < alive.length) {
            local.activeCluePlayerIndex = nextIdx;
            local.phaseDurationSeconds = local.spySettings.clueDuration || 30;
            local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
          } else {
            local.phase = 'discussion';
            local.phaseDurationSeconds = local.spySettings.discussionDuration || 60;
            local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
          }
        } else if (targetPhase === 'discussion') {
          local.phase = 'discussion';
          local.phaseDurationSeconds = local.spySettings.discussionDuration || 60;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        } else if (targetPhase === 'voting') {
          local.phase = 'voting';
          local.votes = {};
          local.phaseDurationSeconds = local.spySettings.votingDuration || 30;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        } else if (targetPhase === 'evaluate_vote') {
          const ev = evaluateSpyVoting(local);
          offlineStore.saveGameRoom(ev);
          return ev;
        } else if (targetPhase === 'next_round') {
          local.round = (local.round || 1) + 1;
          local.phase = 'clues';
          local.activeCluePlayerIndex = 0;
          local.votes = {};
          local.phaseDurationSeconds = local.spySettings.clueDuration || 30;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        }
      } else if (local.gameType === 'mafia') {
        if (targetPhase === 'night') {
          local.phase = 'night';
          local.nightActions = { mafiaVotes: {}, doctorTargetId: null, detectiveTargetId: null, detectiveResult: null };
          local.nightVictimId = null;
          local.savedByDoctor = false;
          local.phaseDurationSeconds = local.mafiaSettings.nightDuration || 30;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        } else if (targetPhase === 'evaluate_night') {
          const ev = evaluateMafiaNight(local);
          offlineStore.saveGameRoom(ev);
          return ev;
        } else if (targetPhase === 'discussion') {
          local.phase = 'discussion';
          local.phaseDurationSeconds = local.mafiaSettings.discussionDuration || 60;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        } else if (targetPhase === 'voting') {
          local.phase = 'voting';
          local.votes = {};
          local.phaseDurationSeconds = local.mafiaSettings.votingDuration || 30;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        } else if (targetPhase === 'evaluate_vote') {
          const ev = evaluateMafiaVoting(local);
          offlineStore.saveGameRoom(ev);
          return ev;
        } else if (targetPhase === 'next_round') {
          local.round = (local.round || 1) + 1;
          local.phase = 'night';
          local.nightActions = { mafiaVotes: {}, doctorTargetId: null, detectiveTargetId: null, detectiveResult: null };
          local.nightVictimId = null;
          local.savedByDoctor = false;
          local.phaseDurationSeconds = local.mafiaSettings.nightDuration || 30;
          local.phaseEndTime = now + local.phaseDurationSeconds * 1000;
        }
      }
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  castGameVote: async (code: string, targetPlayerId: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { targetPlayerId, userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/vote`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      if (!me) throw new Error('Pengguna belum login.');
      const cleanU = me.username.toLowerCase();
      const voter = local.players.find((p) => p.userId === me.id || p.username.toLowerCase() === cleanU);
      if (!voter || !voter.isAlive || voter.isSpectator) throw new Error('Tidak dapat memberikan suara.');
      if (!local.votes) local.votes = {};
      local.votes[voter.id] = targetPlayerId;
      voter.voteTargetId = targetPlayerId;

      const alive = local.players.filter((p) => p.isAlive && !p.isSpectator);
      const allVoted = alive.length > 0 && alive.every((p) => Boolean(local.votes?.[p.id]));
      if (allVoted) {
        const ev = local.gameType === 'spy' ? evaluateSpyVoting(local) : evaluateMafiaVoting(local);
        offlineStore.saveGameRoom(ev);
        return ev;
      }
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  submitSpyGuess: async (code: string, guess: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { guess, userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/spy-guess`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const cleanGuess = (guess || '').trim().toLowerCase();
      const actual = (local.civilianWord || '').trim().toLowerCase();
      const isCorrect = cleanGuess === actual || (cleanGuess.length >= 4 && actual.includes(cleanGuess));
      local.spyGuessResult = { guess, isCorrect, spyName: me?.name || 'Imposter' };
      local.status = 'ended';
      local.phase = 'ended';
      if (isCorrect) {
        local.winner = 'spies';
        local.winReason = `Tebakan Imposter Benar! Imposter berhasil menebak kata: "${local.civilianWord}"!`;
      } else {
        local.winner = 'civilians';
        local.winReason = `Tebakan Imposter Salah ("${guess}"). Kata sebenarnya: "${local.civilianWord}".`;
      }
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  submitMafiaNightAction: async (code: string, actionType: 'mafia_kill' | 'doctor_heal' | 'detective_inspect', targetPlayerId: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { actionType, targetPlayerId, userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/night-action`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const cleanU = me?.username.toLowerCase() || '';
      const player = local.players.find((p) => p.userId === me?.id || p.username.toLowerCase() === cleanU);
      if (!player) throw new Error('Pemain tidak ditemukan.');
      if (!local.nightActions) local.nightActions = {};

      if (actionType === 'mafia_kill') {
        if (!local.nightActions.mafiaVotes) local.nightActions.mafiaVotes = {};
        local.nightActions.mafiaVotes[player.id] = targetPlayerId;
        player.nightTargetId = targetPlayerId;
      } else if (actionType === 'doctor_heal') {
        local.nightActions.doctorTargetId = targetPlayerId;
        player.nightTargetId = targetPlayerId;
      } else if (actionType === 'detective_inspect') {
        local.nightActions.detectiveTargetId = targetPlayerId;
        player.nightTargetId = targetPlayerId;
        const targetP = local.players.find((p) => p.id === targetPlayerId);
        if (targetP) {
          local.nightActions.detectiveResult = {
            targetId: targetP.id,
            targetName: targetP.name,
            isMafia: targetP.role === 'mafia',
          };
        }
      }

      const aliveMafia = local.players.filter((p) => p.isAlive && p.role === 'mafia');
      const aliveDoc = local.players.filter((p) => p.isAlive && p.role === 'doctor');
      const aliveDet = local.players.filter((p) => p.isAlive && p.role === 'detective');

      const mafiaDone = aliveMafia.length === 0 || aliveMafia.every((m) => Boolean(local.nightActions?.mafiaVotes?.[m.id]));
      const docDone = aliveDoc.length === 0 || Boolean(local.nightActions?.doctorTargetId);
      const detDone = aliveDet.length === 0 || Boolean(local.nightActions?.detectiveTargetId);

      if (mafiaDone && docDone && detDone) {
        const ev = evaluateMafiaNight(local);
        offlineStore.saveGameRoom(ev);
        return ev;
      }
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  sendGameChat: async (code: string, text: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { text, userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom; message: any }>(`/api/games/rooms/${encodeURIComponent(code)}/chat`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const now = Date.now();
      const msg = {
        id: `msg_${now}_${Math.random().toString(36).substring(2, 6)}`,
        senderId: me?.id || 'unknown',
        senderName: me?.name || 'Siswa',
        senderUsername: me?.username || 'user',
        text: text.trim(),
        timestamp: now,
        isSystem: false,
      };
      if (!local.chatMessages) local.chatMessages = [];
      local.chatMessages.push(msg);
      offlineStore.saveGameRoom(local);
      return { room: local, message: msg };
    }
  },

  restartGame: async (code: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/restart`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      local.status = 'waiting';
      local.phase = 'lobby';
      local.round = 1;
      local.winner = null;
      local.winReason = undefined;
      local.civilianWord = undefined;
      local.spyWord = undefined;
      local.spyGuessResult = null;
      local.nightActions = undefined;
      local.nightVictimId = null;
      local.savedByDoctor = false;
      local.lastEliminatedPlayerId = null;
      local.votes = {};
      local.voteTally = {};
      local.players = local.players.map((p) => ({
        ...p,
        isReady: false,
        isAlive: true,
        isSpectator: false,
        role: undefined,
        secretWord: undefined,
        voteTargetId: null,
        nightTargetId: null,
      }));
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  leaveGameRoom: async (code: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      await tryServerRequest(`/api/games/rooms/${encodeURIComponent(code)}/leave`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (local) {
        const cleanU = me?.username.toLowerCase() || '';
        local.players = local.players.filter((p) => p.userId !== me?.id && p.username.toLowerCase() !== cleanU);
        if (local.players.length === 0) {
          offlineStore.deleteGameRoom(code);
        } else {
          if (local.hostId === me?.id || local.hostUsername.toLowerCase() === cleanU) {
            local.players[0].isHost = true;
            local.hostId = local.players[0].userId;
            local.hostUsername = local.players[0].username;
          }
          offlineStore.saveGameRoom(local);
        }
      }
    }
  },

  addGameBot: async (code: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ success: boolean; room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/bot`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const botCount = local.players.filter((p) => p.username.startsWith('bot_')).length + 1;
      const botId = `bot_${Date.now()}_${botCount}`;
      const botPlayer: any = {
        id: botId,
        userId: botId,
        username: `bot_siswa_${botCount}`,
        name: `Siswa Simulasi ${botCount}`,
        kelas: 'Tamansiswa',
        avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=Bot${botCount}`,
        isHost: false,
        isReady: true,
        isAlive: true,
        isSpectator: false,
        joinedAt: Date.now(),
        lastSeenAt: Date.now(),
      };
      local.players.push(botPlayer);
      offlineStore.saveGameRoom(local);
      return local;
    }
  },

  removeGameBot: async (code: string) => {
    const me = offlineStore.getCurrentUser();
    const payload = { userId: me?.id, userName: me?.name, userUsername: me?.username };
    try {
      const res = await tryServerRequest<{ success: boolean; room: GameRoom }>(`/api/games/rooms/${encodeURIComponent(code)}/bot`, {
        method: 'DELETE',
        body: JSON.stringify(payload),
      });
      if (res?.room) {
        offlineStore.saveGameRoom(res.room);
      }
      return res.room;
    } catch (_) {
      const local = offlineStore.getGameRoom(code);
      if (!local) throw new Error('Room tidak ditemukan.');
      const bots = local.players.filter((p) => p.username.startsWith('bot_'));
      if (bots.length > 0) {
        const lastBot = bots[bots.length - 1];
        local.players = local.players.filter((p) => p.id !== lastBot.id);
        offlineStore.saveGameRoom(local);
      }
      return local;
    }
  },

  // -------------------------------------------------------------
  // DIRECT MESSAGES (DM)
  // -------------------------------------------------------------
  getDMConversations: async (): Promise<DMConversation[]> => {
    try {
      const res = await tryServerRequest<{ conversations: DMConversation[] }>('/api/dm/conversations');
      return res.conversations;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      return offlineStore.getDMConversations(curId);
    }
  },

  getDirectMessages: async (partnerId: string): Promise<DirectMessage[]> => {
    try {
      const res = await tryServerRequest<{ messages: DirectMessage[] }>(`/api/dm/messages/${encodeURIComponent(partnerId)}`);
      return res.messages;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      offlineStore.markMessagesAsRead(partnerId, curId);
      return offlineStore.getDirectMessages(curId, partnerId);
    }
  },

  sendDirectMessage: async (payload: {
    recipientId: string;
    recipientName?: string;
    recipientUsername?: string;
    recipientAvatar?: string;
    text?: string;
    mediaType?: 'text' | 'image' | 'video' | 'audio';
    mediaUrl?: string;
    audioDuration?: number;
    replyToMessage?: any;
    replyToStory?: any;
    forwardedFrom?: string;
    senderId?: string;
    senderName?: string;
    senderUsername?: string;
    senderAvatar?: string;
  }): Promise<DirectMessage> => {
    try {
      const res = await tryServerRequest<{ message: DirectMessage }>('/api/dm/messages', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.message;
    } catch (_) {
      const curId = payload.senderId || offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId) || offlineStore.getCurrentUser();
      return offlineStore.sendDirectMessage({
        senderId: curId,
        senderName: payload.senderName || curUser?.name || 'Siswa',
        senderUsername: payload.senderUsername || curUser?.username || '',
        senderAvatar: payload.senderAvatar || curUser?.avatarUrl,
        ...payload,
      });
    }
  },

  reactToDirectMessage: async (messageId: string, emoji: string): Promise<DirectMessage> => {
    try {
      const res = await tryServerRequest<{ message: DirectMessage }>(`/api/dm/messages/${encodeURIComponent(messageId)}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      return res.message;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const updated = offlineStore.reactToDirectMessage(messageId, emoji, curId);
      if (!updated) throw new Error('Pesan tidak ditemukan.');
      return updated;
    }
  },

  deleteDirectMessage: async (messageId: string): Promise<boolean> => {
    const curId = offlineStore.getCurrentUserId() || '';
    // Record tombstone locally agar pesan tidak muncul kembali
    offlineStore.deleteDirectMessage(messageId, curId);
    try {
      await tryServerRequest(`/api/dm/messages/${encodeURIComponent(messageId)}`, {
        method: 'DELETE',
      });
      return true;
    } catch (_) {
      return true; // sudah dihapus lokal
    }
  },

  // -------------------------------------------------------------
  // CATATAN (NOTES) - KEDALUWARSA 24 JAM
  // -------------------------------------------------------------
  getActiveNotes: async (): Promise<StudentNote[]> => {
    try {
      const res = await tryServerRequest<{ notes: StudentNote[] }>('/api/notes/active');
      return res.notes;
    } catch (_) {
      return offlineStore.getActiveNotes();
    }
  },

  createOrUpdateNote: async (text: string): Promise<StudentNote> => {
    try {
      const res = await tryServerRequest<{ note: StudentNote }>('/api/notes', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      return res.note;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      return offlineStore.createOrUpdateNote({
        userId: curId,
        userName: curUser?.name || 'Siswa',
        userUsername: curUser?.username || '',
        userAvatar: curUser?.avatarUrl,
        userKelas: curUser?.kelas,
        text,
      });
    }
  },

  // -------------------------------------------------------------
  // LOST AND FOUND (BARANG HILANG & DITEMUKAN)
  // -------------------------------------------------------------
  getLostFoundItems: async (filter?: { type?: 'lost' | 'found'; status?: string }): Promise<LostFoundItem[]> => {
    try {
      const params = new URLSearchParams();
      if (filter?.type) params.set('type', filter.type);
      if (filter?.status) params.set('status', filter.status);
      const q = params.toString() ? `?${params.toString()}` : '';
      const res = await tryServerRequest<{ items: LostFoundItem[] }>(`/api/lost-found${q}`);
      return res.items;
    } catch (_) {
      return offlineStore.getLostFoundItems(filter);
    }
  },

  createLostFoundItem: async (payload: Partial<LostFoundItem>): Promise<LostFoundItem> => {
    try {
      const res = await tryServerRequest<{ item: LostFoundItem }>('/api/lost-found', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.item;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      return offlineStore.createLostFoundItem({
        reporterId: curId,
        reporterName: curUser?.name || 'Siswa',
        reporterUsername: curUser?.username || '',
        reporterKelas: curUser?.kelas,
        ...payload,
      });
    }
  },

  updateLostFoundItem: async (id: string, updates: Partial<LostFoundItem>): Promise<LostFoundItem> => {
    try {
      const res = await tryServerRequest<{ item: LostFoundItem }>(`/api/lost-found/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return res.item;
    } catch (_) {
      const item = offlineStore.updateLostFoundItem(id, updates);
      if (!item) throw new Error('Barang tidak ditemukan.');
      return item;
    }
  },

  claimLostFoundItem: async (id: string, claimPayload: { reason: string; identifyingFeatures: string; additionalInfo?: string }): Promise<LostFoundItem> => {
    try {
      const res = await tryServerRequest<{ item: LostFoundItem }>(`/api/lost-found/${encodeURIComponent(id)}/claim`, {
        method: 'POST',
        body: JSON.stringify(claimPayload),
      });
      return res.item;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const item = offlineStore.claimLostFoundItem(id, {
        claimantId: curId,
        claimantName: curUser?.name || 'Siswa',
        claimantUsername: curUser?.username || '',
        claimantKelas: curUser?.kelas,
        ...claimPayload,
      });
      if (!item) throw new Error('Barang tidak ditemukan.');
      return item;
    }
  },

  updateLostFoundClaim: async (itemId: string, claimId: string, updates: Partial<LostFoundClaim>): Promise<LostFoundItem> => {
    try {
      const res = await tryServerRequest<{ item: LostFoundItem }>(`/api/lost-found/${encodeURIComponent(itemId)}/claims/${encodeURIComponent(claimId)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return res.item;
    } catch (_) {
      const item = offlineStore.updateLostFoundClaim(itemId, claimId, updates);
      if (!item) throw new Error('Klaim atau barang tidak ditemukan.');
      return item;
    }
  },

  // -------------------------------------------------------------
  // PERIZINAN TEMPAT DAN KEGIATAN
  // -------------------------------------------------------------
  getActivityPermissions: async (): Promise<ActivityPermission[]> => {
    try {
      const res = await tryServerRequest<{ permissions: ActivityPermission[] }>('/api/activity-permissions');
      return res.permissions;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const isOfficer = curUser && ['satpam', 'kepala_sekolah', 'admin', 'guru'].includes(curUser.role);
      return offlineStore.getActivityPermissions(isOfficer ? undefined : curId);
    }
  },

  createActivityPermission: async (payload: Partial<ActivityPermission>): Promise<ActivityPermission> => {
    try {
      const res = await tryServerRequest<{ permission: ActivityPermission }>('/api/activity-permissions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.permission;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      return offlineStore.createActivityPermission({
        applicantId: curId,
        applicantName: curUser?.name || 'Siswa',
        applicantUsername: curUser?.username || '',
        applicantKelas: curUser?.kelas,
        ...payload,
      });
    }
  },

  reviewActivityPermissionSatpam: async (id: string, review: { safetyChecked: boolean; facilityAvailable: boolean; notes?: string }): Promise<ActivityPermission> => {
    try {
      const res = await tryServerRequest<{ permission: ActivityPermission }>(`/api/activity-permissions/${encodeURIComponent(id)}/satpam-review`, {
        method: 'POST',
        body: JSON.stringify(review),
      });
      return res.permission;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const perm = offlineStore.reviewActivityPermissionSatpam(id, {
        reviewedBy: curUser?.name || 'Satpam Sekolah',
        ...review,
      });
      if (!perm) throw new Error('Perizinan tidak ditemukan.');
      return perm;
    }
  },

  decideActivityPermissionPrincipal: async (id: string, decision: { approved: boolean; isRevision?: boolean; revisionNote?: string; rejectionReason?: string }): Promise<ActivityPermission> => {
    try {
      const res = await tryServerRequest<{ permission: ActivityPermission }>(`/api/activity-permissions/${encodeURIComponent(id)}/principal-decision`, {
        method: 'POST',
        body: JSON.stringify(decision),
      });
      return res.permission;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const perm = offlineStore.decideActivityPermissionPrincipal(id, {
        decidedBy: curUser?.name || 'Kepala Sekolah',
        ...decision,
      });
      if (!perm) throw new Error('Perizinan tidak ditemukan.');
      return perm;
    }
  },

  updateActivityPermission: async (id: string, updates: Partial<ActivityPermission>): Promise<ActivityPermission> => {
    try {
      const res = await tryServerRequest<{ permission: ActivityPermission }>(`/api/activity-permissions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return res.permission;
    } catch (_) {
      const perm = offlineStore.updateActivityPermission(id, updates);
      if (!perm) throw new Error('Perizinan tidak ditemukan.');
      return perm;
    }
  },

  // -------------------------------------------------------------
  // LAPORAN APLIKASI TAMVESTA
  // -------------------------------------------------------------
  getAppReports: async (): Promise<AppReport[]> => {
    try {
      const res = await tryServerRequest<{ reports: AppReport[] }>('/api/app-reports');
      return res.reports;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const role = curUser?.role;
      let targetHandler: string | undefined;
      let reporterId: string | undefined;
      if (role === 'siswa') reporterId = curId;
      else if (role === 'tata_usaha') targetHandler = 'administrasi';
      else if (role === 'support') targetHandler = 'support';
      return offlineStore.getAppReports(reporterId, targetHandler);
    }
  },

  createAppReport: async (payload: Partial<AppReport>): Promise<AppReport> => {
    try {
      const res = await tryServerRequest<{ report: AppReport }>('/api/app-reports', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return res.report;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      return offlineStore.createAppReport({
        reporterId: curId,
        reporterName: curUser?.name || 'Siswa',
        reporterUsername: curUser?.username || '',
        reporterKelas: curUser?.kelas,
        ...payload,
      });
    }
  },

  respondAppReportAdmin: async (id: string, response: { message: string; newStatus?: AppReportStatus }): Promise<AppReport> => {
    try {
      const res = await tryServerRequest<{ report: AppReport }>(`/api/app-reports/${encodeURIComponent(id)}/admin-response`, {
        method: 'POST',
        body: JSON.stringify(response),
      });
      return res.report;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const rep = offlineStore.respondAppReportAdmin(id, {
        respondedBy: curUser?.name || 'Tata Usaha',
        ...response,
      });
      if (!rep) throw new Error('Laporan tidak ditemukan.');
      return rep;
    }
  },

  respondAppReportSupport: async (id: string, response: { technicalNotes: string; newStatus?: AppReportStatus }): Promise<AppReport> => {
    try {
      const res = await tryServerRequest<{ report: AppReport }>(`/api/app-reports/${encodeURIComponent(id)}/support-response`, {
        method: 'POST',
        body: JSON.stringify(response),
      });
      return res.report;
    } catch (_) {
      const curId = offlineStore.getCurrentUserId() || '';
      const curUser = offlineStore.findUserById(curId);
      const rep = offlineStore.respondAppReportSupport(id, {
        respondedBy: curUser?.name || 'Support TAMVESTA',
        ...response,
      });
      if (!rep) throw new Error('Laporan tidak ditemukan.');
      return rep;
    }
  },

  updateAppReport: async (id: string, updates: Partial<AppReport>): Promise<AppReport> => {
    try {
      const res = await tryServerRequest<{ report: AppReport }>(`/api/app-reports/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      return res.report;
    } catch (_) {
      const rep = offlineStore.updateAppReport(id, updates);
      if (!rep) throw new Error('Laporan tidak ditemukan.');
      return rep;
    }
  },

  // -------------------------------------------------------------
  // PEMBUATAN AKUN ADMINISTRASI & STAF (SINKRONISASI MULTI-DEVICE)
  // -------------------------------------------------------------
  createStaffAccount: async (data: {
    name: string;
    username: string;
    role: UserRole;
    jabatan?: string;
    password?: string;
    email?: string;
    phone?: string;
  }) => {
    const res = await tryServerRequest<{ message: string; staff: User; teacher?: User }>('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    const created = res?.staff || res?.teacher;
    if (created) {
      offlineStore.syncUserFromServer(created);
    }
    return {
      message: res?.message || 'Akun staf berhasil dibuat',
      staff: created,
      teacher: created,
    };
  },

  deleteLostFoundItem: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/lost-found/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  deleteActivityPermission: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/activity-permissions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  deleteAppReport: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/app-reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // -------------------------------------------------------------
  // JADWAL MATA PELAJARAN (CLASS SCHEDULES)
  // -------------------------------------------------------------
  getSchedules: async (): Promise<ClassSchedule[]> => {
    try {
      const res = await tryServerRequest<{ schedules: ClassSchedule[] }>('/api/schedules');
      if (Array.isArray(res?.schedules)) return res.schedules;
    } catch (_) {}
    return (offlineStore as any).getSchedules?.() || [];
  },

  saveSchedule: async (data: Partial<ClassSchedule> & { grade: string; academicYear: string; imageUrl: string; title?: string; description?: string; isPublished?: boolean }) => {
    try {
      const method = data.id ? 'PUT' : 'POST';
      const endpoint = data.id ? `/api/schedules/${encodeURIComponent(data.id)}` : '/api/schedules';
      const res = await tryServerRequest<{ message: string; schedule: ClassSchedule }>(endpoint, {
        method,
        body: JSON.stringify(data),
      });
      return res;
    } catch (err: any) {
      throw new Error(err.message || 'Gagal menyimpan jadwal pelajaran');
    }
  },

  deleteSchedule: async (id: string) => {
    try {
      return await tryServerRequest<{ message: string }>(`/api/schedules/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (err: any) {
      throw new Error(err.message || 'Gagal menghapus jadwal pelajaran');
    }
  },

  // -------------------------------------------------------------
  // INFORMASI & SESI PERANGKAT (DEVICE SESSIONS)
  // -------------------------------------------------------------
  getMyDeviceSessions: async (): Promise<DeviceSession[]> => {
    try {
      const res = await tryServerRequest<{ sessions: DeviceSession[] }>('/api/devices/me');
      if (Array.isArray(res?.sessions)) return res.sessions;
    } catch (_) {}
    return [];
  },

  recordDeviceSession: async (data: Partial<DeviceSession>) => {
    try {
      return await tryServerRequest<{ session: DeviceSession }>('/api/devices/session', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (_) {
      return null;
    }
  },

  terminateDeviceSession: async (id: string) => {
    try {
      return await tryServerRequest<{ message: string }>(`/api/devices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (err: any) {
      throw new Error(err.message || 'Gagal mengakhiri sesi perangkat');
    }
  },

  getAllAdminDeviceSessions: async (): Promise<DeviceSession[]> => {
    try {
      const res = await tryServerRequest<{ sessions: DeviceSession[] }>('/api/admin/devices');
      if (Array.isArray(res?.sessions)) return res.sessions;
    } catch (_) {}
    return [];
  },

  // -------------------------------------------------------------
  // MANAJEMEN KELAS & WALI KELAS (SCHOOL CLASSES)
  // -------------------------------------------------------------
  getSchoolClasses: async (): Promise<SchoolClass[]> => {
    try {
      const res = await tryServerRequest<{ classes: SchoolClass[] }>('/api/classes');
      if (Array.isArray(res?.classes)) return res.classes;
    } catch (err) {
      console.warn('[API] Gagal memuat daftar kelas dari server:', err);
    }
    return [];
  },

  saveSchoolClass: async (data: Partial<SchoolClass> & { name: string; grade: string }) => {
    try {
      return await tryServerRequest<{ message: string; classItem: SchoolClass }>('/api/classes', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (err: any) {
      throw new Error(err.message || 'Gagal menyimpan data kelas');
    }
  },

  deleteSchoolClass: async (id: string) => {
    try {
      return await tryServerRequest<{ message: string }>(`/api/classes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (err: any) {
      throw new Error(err.message || 'Gagal menghapus kelas');
    }
  },

  assignStudentsToClass: async (classId: string, studentIds: string[]) => {
    return await tryServerRequest<{ message: string; classItem: SchoolClass; updatedCount: number }>(
      `/api/classes/${encodeURIComponent(classId)}/assign-students`,
      {
        method: 'POST',
        body: JSON.stringify({ studentIds }),
      }
    );
  },

  // -------------------------------------------------------------
  // RIWAYAT AKTIVITAS SEKOLAH (AUDIT LOGS)
  // -------------------------------------------------------------
  getActivityLogs: async (): Promise<SchoolActivityLog[]> => {
    try {
      const res = await tryServerRequest<{ logs: SchoolActivityLog[] }>('/api/admin/activity-logs');
      if (Array.isArray(res?.logs)) return res.logs;
    } catch (_) {}
    return [];
  },

  // -------------------------------------------------------------
  // SEARCH ACCOUNT, BADGES, FOLLOWERS DISPLAY, TSID & ANALYTICS
  // -------------------------------------------------------------
  searchUsers: async (q: string, limit = 20): Promise<Partial<User>[]> => {
    try {
      return await tryServerRequest<Partial<User>[]>(`/api/users/search?q=${encodeURIComponent(q)}&limit=${limit}`);
    } catch (_) {
      const ql = q.trim().toLowerCase().replace(/^@+/, '');
      return offlineStore
        .getAllUsers()
        .filter(
          (u) =>
            !ql ||
            u.name.toLowerCase().includes(ql) ||
            u.username.toLowerCase().includes(ql) ||
            (u.tsidNumber || '').toLowerCase().includes(ql)
        )
        .slice(0, limit);
    }
  },

  updateUserBadges: async (userId: string, badges: UserBadgeCode[]) => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/users/${encodeURIComponent(userId)}/badges`, {
      method: 'PATCH',
      body: JSON.stringify({ badges }),
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  updateFollowersDisplay: async (userId: string, followersCountDisplay: string) => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/students/${encodeURIComponent(userId)}/followers-display`, {
      method: 'PATCH',
      body: JSON.stringify({ followersCountDisplay }),
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  regenerateStudentTsid: async (studentId: string) => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/students/${encodeURIComponent(studentId)}/tsid/regenerate`, {
      method: 'POST',
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  setTsidStatus: async (studentId: string, status: 'active' | 'revoked' | 'inactive') => {
    const res = await tryServerRequest<{ message: string; user: User }>(`/api/admin/students/${encodeURIComponent(studentId)}/tsid/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  getAdminAnalytics: async () => {
    return await tryServerRequest<{
      totalStudents: number;
      activeAccounts: number;
      inactiveAccounts: number;
      totalUsers: number;
      totalFollowers: number;
      totalPosts: number;
      totalStories: number;
      totalAttendance: number;
      totalEvents: number;
      roleDistribution: Record<string, number>;
      recentActivities: SchoolActivityLog[];
      usageStats: { dailyLogins: number; tsidIssuedCount: number; verifiedCount: number };
    }>('/api/admin/analytics');
  },

  // -------------------------------------------------------------
  // PORTAL OSIS & EVENT ATTENDANCE REPORTS
  // -------------------------------------------------------------
  getOsisStudents: async (): Promise<Partial<User>[]> => {
    return await tryServerRequest<Partial<User>[]>('/api/osis/students');
  },

  updateAttendanceEvent: async (eventId: string, updates: Partial<AttendanceEvent>) => {
    return await tryServerRequest<AttendanceEvent>(`/api/attendance/events/${encodeURIComponent(eventId)}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  getAttendanceEventReport: async (eventId: string) => {
    return await tryServerRequest<{
      event: AttendanceEvent;
      records: AttendanceRecord[];
      presentStudents: Partial<User>[];
      absentStudents: Partial<User>[];
      totalStudents: number;
      presentCount: number;
      absentCount: number;
    }>(`/api/attendance/events/${encodeURIComponent(eventId)}/report`);
  },

  getAttendanceScanLogs: async (eventId?: string): Promise<AttendanceScanLog[]> => {
    const q = eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
    return await tryServerRequest<AttendanceScanLog[]>(`/api/attendance/scan-logs${q}`);
  },

  // -------------------------------------------------------------
  // SUPPORT BANTUAN AKUN & PERGANTIAN PASSWORD
  // -------------------------------------------------------------
  supportGetUsers: async (q = ''): Promise<User[]> => {
    return await tryServerRequest<User[]>(`/api/support/users?q=${encodeURIComponent(q)}`);
  },

  supportVerifyIdentity: async (payload: { query: string; tsidNumber?: string; kelas?: string; emailOrPhone?: string }) => {
    return await tryServerRequest<{ verified: boolean; user?: Partial<User>; matchedFields: string[]; message: string }>(
      '/api/support/verify-identity',
      { method: 'POST', body: JSON.stringify(payload) }
    );
  },

  supportResetPassword: async (payload: { userId: string; newPassword: string; note?: string }) => {
    return await tryServerRequest<{ message: string }>('/api/support/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  supportGetPasswordLogs: async (): Promise<PasswordAuditEntry[]> => {
    return await tryServerRequest<PasswordAuditEntry[]>('/api/support/password-logs');
  },

  supportSendSecurityAlert: async (payload: { targetUserId?: string; title: string; message: string }) => {
    return await tryServerRequest<{ success: boolean; notification: AppNotification }>('/api/support/security-alert', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // -------------------------------------------------------------
  // SOROTAN / HIGHLIGHTS PROFIL
  // -------------------------------------------------------------
  getHighlightsForUser: async (userId: string): Promise<StoryHighlight[]> => {
    try {
      return await tryServerRequest<StoryHighlight[]>(`/api/highlights/user/${encodeURIComponent(userId)}`);
    } catch (_) {
      return [];
    }
  },

  saveHighlight: async (payload: { id?: string; title: string; coverUrl?: string; storyId?: string; storyIds?: string[] }) => {
    if (!isAppOnline()) {
      throw new Error('Koneksi internet diperlukan untuk menyimpan Sorotan.');
    }
    return await tryServerRequest<StoryHighlight>('/api/highlights', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteHighlight: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/highlights/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // -------------------------------------------------------------
  // TAMVESTA MUSIC & PUSH NOTIFICATIONS
  // -------------------------------------------------------------
  searchMusicCatalog: async (
    q = '',
    genre = ''
  ): Promise<{ tracks: MusicTrack[]; spotifyConfigured: boolean; youtubeConfigured?: boolean }> => {
    return await tryServerRequest<{ tracks: MusicTrack[]; spotifyConfigured: boolean; youtubeConfigured?: boolean }>(
      `/api/music/catalog?q=${encodeURIComponent(q)}&genre=${encodeURIComponent(genre)}`
    );
  },

  getMusicLibrary: async (): Promise<MusicUserLibrary> => {
    return await tryServerRequest<MusicUserLibrary>('/api/music/library');
  },

  toggleFavoriteMusic: async (track: MusicTrack): Promise<MusicUserLibrary> => {
    return await tryServerRequest<MusicUserLibrary>('/api/music/favorites', {
      method: 'POST',
      body: JSON.stringify({ track }),
    });
  },

  recordRecentlyPlayedMusic: async (track: MusicTrack): Promise<MusicUserLibrary> => {
    return await tryServerRequest<MusicUserLibrary>('/api/music/history', {
      method: 'POST',
      body: JSON.stringify({ track }),
    });
  },

  saveMusicPlaylist: async (payload: { id?: string; name: string; description?: string; coverUrl?: string; tracks?: MusicTrack[] }): Promise<MusicPlaylist> => {
    return await tryServerRequest<MusicPlaylist>('/api/music/playlists', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteMusicPlaylist: async (id: string) => {
    return await tryServerRequest<{ message: string }>(`/api/music/playlists/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  sendTestPushNotification: async () => {
    return await tryServerRequest<{ success: boolean; notification: AppNotification }>('/api/push/test', {
      method: 'POST',
    });
  },

  // -------------------------------------------------------------
  // TAMVESTA SECURITY & ACCOUNT MANAGEMENT CENTER API
  // -------------------------------------------------------------
  getAllAdminUsers: async (includeDeleted = false): Promise<{ users: User[]; deletedUserIds: string[] }> => {
    return await tryServerRequest<{ users: User[]; deletedUserIds: string[] }>(
      `/api/admin/users?includeDeleted=${includeDeleted ? 'true' : 'false'}`
    );
  },

  setUserVerified: async (userId: string, verified?: boolean) => {
    const res = await tryServerRequest<{ message: string; isVerified: boolean; verified: boolean; user: User }>(
      `/api/admin/users/${encodeURIComponent(userId)}/verified`,
      {
        method: 'PATCH',
        body: JSON.stringify(verified !== undefined ? { verified } : {}),
      }
    );
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  lockUserAccount: async (userId: string, locked: boolean, reason?: string) => {
    const res = await tryServerRequest<{ message: string; user: User }>(
      `/api/admin/users/${encodeURIComponent(userId)}/lock`,
      {
        method: 'PATCH',
        body: JSON.stringify({ locked, reason }),
      }
    );
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  setTemporaryPassword: async (userId: string, newPassword?: string, note?: string) => {
    return await tryServerRequest<{ message: string; generatedPassword?: string; temporaryPassword?: string; user: User }>(
      `/api/admin/users/${encodeURIComponent(userId)}/temporary-password`,
      {
        method: 'POST',
        body: JSON.stringify({ newPassword, note }),
      }
    );
  },

  restoreUserAccount: async (userId: string) => {
    const res = await tryServerRequest<{ message: string; user: User }>(
      `/api/admin/users/${encodeURIComponent(userId)}/restore`,
      { method: 'POST' }
    );
    if (res?.user) offlineStore.syncUserFromServer(res.user);
    return res;
  },

  softDeleteUserAccount: async (userId: string, permanent = false, reason?: string) => {
    return await tryServerRequest<{ message: string; user?: User }>(
      `/api/admin/users/${encodeURIComponent(userId)}?permanent=${permanent ? 'true' : 'false'}`,
      {
        method: 'DELETE',
        body: reason ? JSON.stringify({ reason }) : undefined,
      }
    );
  },

  getSecurityOverview: async (): Promise<SecurityCenterOverview> => {
    return await tryServerRequest<SecurityCenterOverview>('/api/admin/security/overview');
  },

  getLoginHistory: async (): Promise<LoginHistoryEntry[]> => {
    const res = await tryServerRequest<{ history: LoginHistoryEntry[] }>('/api/admin/security/login-history');
    return Array.isArray(res?.history) ? res.history : [];
  },

  getSuspiciousActivities: async (): Promise<SuspiciousActivityEntry[]> => {
    const res = await tryServerRequest<{ alerts: SuspiciousActivityEntry[] }>('/api/admin/security/suspicious');
    return Array.isArray(res?.alerts) ? res.alerts : [];
  },

  resolveSuspiciousActivity: async (id: string, status: 'investigating' | 'resolved') => {
    return await tryServerRequest<{ message: string; alert: SuspiciousActivityEntry }>(
      `/api/admin/security/suspicious/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) }
    );
  },

  getSecurityAuditLogs: async (): Promise<SecurityAuditEntry[]> => {
    const res = await tryServerRequest<{ logs: SecurityAuditEntry[] }>('/api/admin/security/audit-logs');
    return Array.isArray(res?.logs) ? res.logs : [];
  },

  getSecurityBackups: async (): Promise<SecurityBackupRecord[]> => {
    const res = await tryServerRequest<{ backups: SecurityBackupRecord[] }>('/api/admin/security/backups');
    return Array.isArray(res?.backups) ? res.backups : [];
  },

  createSecurityBackup: async (label?: string) => {
    return await tryServerRequest<{ message: string; backup: SecurityBackupRecord }>('/api/admin/security/backups', {
      method: 'POST',
      body: JSON.stringify({ label }),
    });
  },

  downloadSecurityBackup: async (id: string): Promise<string> => {
    const url = resolveUrl(`/api/admin/security/backups/${encodeURIComponent(id)}/download`);
    const token = getStoredToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Gagal mengunduh file backup database.');
    return await res.text();
  },

  restoreSecurityBackup: async (id: string) => {
    return await tryServerRequest<{ message: string }>(
      `/api/admin/security/backups/${encodeURIComponent(id)}/restore`,
      { method: 'POST' }
    );
  },

  importSecurityBackup: async (backup: any) => {
    return await tryServerRequest<{ message: string }>('/api/admin/security/backups/import', {
      method: 'POST',
      body: JSON.stringify({ backup }),
    });
  },

  getSecuritySettings: async (): Promise<SystemSecuritySettings> => {
    const res = await tryServerRequest<{ settings: SystemSecuritySettings }>('/api/admin/security/settings');
    return res.settings;
  },

  updateSecuritySettings: async (partial: Partial<SystemSecuritySettings>) => {
    return await tryServerRequest<{ message: string; settings: SystemSecuritySettings }>(
      '/api/admin/security/settings',
      { method: 'PUT', body: JSON.stringify(partial) }
    );
  },

  supportUnlockStudent: async (userId: string, reason?: string) => {
    return await tryServerRequest<{ message: string; user: User }>(
      `/api/support/users/${encodeURIComponent(userId)}/unlock`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
  },

  supportGetResetTickets: async (): Promise<PasswordResetRequest[]> => {
    return await tryServerRequest<PasswordResetRequest[]>('/api/support/password-reset-requests');
  },

  supportAssistResetTicket: async (id: string, status: 'approved' | 'rejected', note?: string) => {
    return await tryServerRequest<{ message: string; request: PasswordResetRequest }>(
      `/api/support/password-reset-requests/${encodeURIComponent(id)}/assist`,
      { method: 'POST', body: JSON.stringify({ status, note }) }
    );
  },

  supportGetPermissions: async (): Promise<SupportPermissionsConfig> => {
    return await tryServerRequest<SupportPermissionsConfig>('/api/support/permissions');
  },

  getOsisPermissions: async (): Promise<OsisPermissionsConfig> => {
    return await tryServerRequest<OsisPermissionsConfig>('/api/osis/permissions');
  },
};

export const gameApi = {
  createGameRoom: api.createGameRoom,
  getGameRooms: api.getGameRooms,
  getGameRoom: api.getGameRoom,
  joinGameRoom: api.joinGameRoom,
  toggleGameReady: api.toggleGameReady,
  updateGameSettings: api.updateGameSettings,
  startGame: api.startGame,
  advanceGamePhase: api.advanceGamePhase,
  castGameVote: api.castGameVote,
  submitSpyGuess: api.submitSpyGuess,
  submitMafiaNightAction: api.submitMafiaNightAction,
  sendGameChat: api.sendGameChat,
  restartGame: api.restartGame,
  leaveGameRoom: api.leaveGameRoom,
  addGameBot: api.addGameBot,
  removeGameBot: api.removeGameBot,
};

export { offlineStore };
