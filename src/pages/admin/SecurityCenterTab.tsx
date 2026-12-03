import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  Lock,
  Unlock,
  KeyRound,
  RefreshCw,
  UserPlus,
  Edit3,
  Trash2,
  RotateCcw,
  BadgeCheck,
  Activity,
  MonitorSmartphone,
  Database,
  Download,
  Upload,
  Settings,
  CheckCircle2,
  AlertTriangle,
  Search,
  Copy,
  X,
  EyeOff,
  Server,
  FileCheck2,
  Power,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { VerifiedBadge, UserBadges } from '../../components/VerifiedBadge';
import type {
  DeviceSession,
  LoginHistoryEntry,
  SecurityAuditEntry,
  SecurityBackupRecord,
  SecurityCenterOverview,
  SuspiciousActivityEntry,
  SystemSecuritySettings,
  User,
  UserRole,
} from '../../types';

type SecuritySubTab = 'overview' | 'accounts' | 'logins' | 'audit' | 'backups' | 'settings';

interface SecurityCenterTabProps {
  currentUser?: User | null;
  onUsersUpdated?: () => void;
}

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'admin', label: 'Administrator' },
  { value: 'support', label: 'Support Helpdesk' },
  { value: 'osis', label: 'OSIS' },
  { value: 'guru', label: 'Guru / Pembina' },
  { value: 'siswa', label: 'Siswa' },
];

const formatDateTime = (iso?: string) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const generateStrongPasswordClient = (length = 14): string => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%&*?';
  const all = upper + lower + digits + special;
  const arr = [
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    special[Math.floor(Math.random() * special.length)],
  ];
  while (arr.length < Math.max(12, length)) {
    arr.push(all[Math.floor(Math.random() * all.length)]);
  }
  return arr.sort(() => Math.random() - 0.5).join('');
};

const isStrongPasswordLocal = (pw: string, minLen = 12): { valid: boolean; reason?: string } => {
  if (!pw || pw.length < minLen) {
    return { valid: false, reason: `Password minimal ${minLen} karakter.` };
  }
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/[0-9]/.test(pw)) {
    return {
      valid: false,
      reason: 'Password wajib mengandung huruf besar, huruf kecil, dan angka.',
    };
  }
  return { valid: true };
};

const isUserVerified = (u: User): boolean => {
  if (u.verified === false || u.isVerified === false) return false;
  return Boolean(u.verified || u.isVerified || (Array.isArray(u.badges) && u.badges.includes('blue')));
};

export const SecurityCenterTab: React.FC<SecurityCenterTabProps> = ({ currentUser: propUser, onUsersUpdated }) => {
  const { user: authUser } = useAuth();
  const currentUser = propUser ?? authUser;
  const [subTab, setSubTab] = useState<SecuritySubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [overview, setOverview] = useState<SecurityCenterOverview | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [suspicious, setSuspicious] = useState<SuspiciousActivityEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditEntry[]>([]);
  const [backups, setBackups] = useState<SecurityBackupRecord[]>([]);
  const [settingsForm, setSettingsForm] = useState<SystemSecuritySettings | null>(null);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'verified' | 'locked' | 'disabled' | 'deleted'>('all');
  const [auditSearch, setAuditSearch] = useState('');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    username: '',
    role: 'siswa' as UserRole,
    kelas: '',
    jabatan: '',
    nisn: '',
    email: '',
    phone: '',
    password: '',
    mustChangePassword: true,
    verified: true,
  });

  const [editUser, setEditUser] = useState<User | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    username: '',
    role: 'siswa' as UserRole,
    kelas: '',
    jabatan: '',
    nisn: '',
    email: '',
    phone: '',
    isActive: true,
  });

  const [tempPwTarget, setTempPwTarget] = useState<User | null>(null);
  const [tempPwInput, setTempPwInput] = useState('');
  const [tempPwNote, setTempPwNote] = useState('Password sementara diterbitkan Administrator');
  const [issuedTempPassword, setIssuedTempPassword] = useState<{ username: string; password: string } | null>(null);

  const [lockTarget, setLockTarget] = useState<User | null>(null);
  const [lockReason, setLockReason] = useState('Dikunci sementara oleh Administrator untuk verifikasi keamanan.');

  const [backupLabel, setBackupLabel] = useState('');

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  }, []);

  const loadAllSecurityData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, allUsersRes, logins, sess, susp, audits, bks] = await Promise.all([
        api.getSecurityOverview().catch(() => null),
        api.getAllAdminUsers(true).catch(() => ({ users: [] as User[] })),
        api.getLoginHistory().catch(() => [] as LoginHistoryEntry[]),
        api.getAllAdminDeviceSessions().catch(() => [] as DeviceSession[]),
        api.getSuspiciousActivities().catch(() => [] as SuspiciousActivityEntry[]),
        api.getSecurityAuditLogs().catch(() => [] as SecurityAuditEntry[]),
        api.getSecurityBackups().catch(() => [] as SecurityBackupRecord[]),
      ]);

      if (ov) {
        setOverview(ov);
        setSettingsForm(ov.settings);
      }
      setUsers(Array.isArray(allUsersRes?.users) ? allUsersRes.users : []);
      setLoginHistory(Array.isArray(logins) ? logins : []);
      setDevices(Array.isArray(sess) ? sess : []);
      setSuspicious(Array.isArray(susp) ? susp : []);
      setAuditLogs(Array.isArray(audits) ? audits : []);
      setBackups(Array.isArray(bks) ? bks : []);
    } catch (err: any) {
      notify('error', err?.message || 'Gagal memuat data Security Center.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAllSecurityData();
  }, [loadAllSecurityData]);

  const minPwLen = settingsForm?.minPasswordLength || overview?.apiStatus.minPasswordLength || 12;

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const deleted = Boolean(u.isDeleted);
      if (statusFilter === 'deleted' && !deleted) return false;
      if (statusFilter !== 'deleted' && deleted) return false;
      if (statusFilter === 'active' && (u.isActive === false || u.isLocked)) return false;
      if (statusFilter === 'verified' && !isUserVerified(u)) return false;
      if (statusFilter === 'locked' && !u.isLocked) return false;
      if (statusFilter === 'disabled' && u.isActive !== false) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        (u.name || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.nisn || '').toLowerCase().includes(q) ||
        (u.kelas || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, roleFilter, statusFilter]);

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        (a.action || '').toLowerCase().includes(q) ||
        (a.actorUsername || '').toLowerCase().includes(q) ||
        (a.targetUsername || '').toLowerCase().includes(q) ||
        (a.details || '').toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', `${label} berhasil disalin ke clipboard.`);
    } catch {
      notify('error', 'Browser menolak akses clipboard.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = isStrongPasswordLocal(createForm.password, minPwLen);
    if (!check.valid) {
      notify('error', check.reason || 'Password belum memenuhi standar.');
      return;
    }
    setBusyAction('create-user');
    try {
      const payload: Partial<User> & { password: string } = {
        name: createForm.name.trim(),
        username: createForm.username.trim(),
        role: createForm.role,
        kelas: createForm.role === 'siswa' ? createForm.kelas.trim() || 'UMUM' : undefined,
        jabatan: createForm.role !== 'siswa' ? createForm.jabatan.trim() : undefined,
        nisn: createForm.nisn.trim() || undefined,
        email: createForm.email.trim() || undefined,
        phone: createForm.phone.trim() || undefined,
        password: createForm.password,
        mustChangePassword: createForm.mustChangePassword,
        isVerified: createForm.verified,
        verified: createForm.verified,
        badges: createForm.verified ? ['blue'] : [],
      };
      const res = await api.createUserByAdmin(payload);
      notify('success', res.message || `Akun @${createForm.username} dibuat dengan Centang Biru otomatis.`);
      setShowCreateModal(false);
      setCreateForm({
        name: '',
        username: '',
        role: 'siswa',
        kelas: '',
        jabatan: '',
        nisn: '',
        email: '',
        phone: '',
        password: '',
        mustChangePassword: true,
        verified: true,
      });
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal membuat akun baru.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setBusyAction('edit-user');
    try {
      const res = await api.updateUserByAdmin(editUser.id, {
        name: editForm.name.trim(),
        username: editForm.username.trim(),
        role: editForm.role,
        kelas: editForm.kelas.trim() || undefined,
        jabatan: editForm.jabatan.trim() || undefined,
        nisn: editForm.nisn.trim() || undefined,
        email: editForm.email.trim() || undefined,
        phone: editForm.phone.trim() || undefined,
        isActive: editForm.isActive,
        expectedUpdatedAt: editUser.updatedAt,
      });
      notify('success', res.message || 'Data akun berhasil diperbarui.');
      setEditUser(null);
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal memperbarui data akun.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleVerified = async (u: User) => {
    const nextVal = !isUserVerified(u);
    setBusyAction(`verify-${u.id}`);
    try {
      const res = await api.setUserVerified(u.id, nextVal);
      notify('success', res.message || (nextVal ? 'Centang biru diberikan.' : 'Centang biru dicabut.'));
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal mengubah status centang biru.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmLock = async () => {
    if (!lockTarget) return;
    const targetLocked = !lockTarget.isLocked;
    setBusyAction(`lock-${lockTarget.id}`);
    try {
      const res = await api.lockUserAccount(lockTarget.id, targetLocked, targetLocked ? lockReason : undefined);
      notify('success', res.message);
      setLockTarget(null);
      await loadAllSecurityData();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal memproses status kunci akun.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleActive = async (u: User) => {
    setBusyAction(`active-${u.id}`);
    try {
      const res = await api.toggleUserActiveByAdmin(u.id);
      notify('success', res.message);
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal mengubah status aktif akun.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleIssueTempPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempPwTarget) return;
    if (tempPwInput.trim()) {
      const check = isStrongPasswordLocal(tempPwInput.trim(), minPwLen);
      if (!check.valid) {
        notify('error', check.reason || 'Password sementara terlalu lemah.');
        return;
      }
    }
    setBusyAction(`temppw-${tempPwTarget.id}`);
    try {
      const res = await api.setTemporaryPassword(
        tempPwTarget.id,
        tempPwInput.trim() || undefined,
        tempPwNote.trim() || undefined
      );
      setIssuedTempPassword({
        username: tempPwTarget.username,
        password: res.temporaryPassword,
      });
      setTempPwTarget(null);
      setTempPwInput('');
      notify('success', res.message || 'Password sementara berhasil ditetapkan.');
      await loadAllSecurityData();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal menetapkan password sementara.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSoftDeleteOrRestore = async (u: User, action: 'soft' | 'restore' | 'permanent') => {
    const confirmText =
      action === 'permanent'
        ? `HAPUS PERMANEN akun @${u.username}? Tindakan ini tidak bisa dibatalkan.`
        : action === 'restore'
        ? `Pulihkan akun @${u.username} dari arsip soft-delete?`
        : `Nonaktifkan & pindahkan akun @${u.username} ke Soft Delete?`;
    if (!window.confirm(confirmText)) return;

    setBusyAction(`del-${u.id}`);
    try {
      if (action === 'restore') {
        const res = await api.restoreUserAccount(u.id);
        notify('success', res.message);
      } else {
        const res = await api.softDeleteUserAccount(u.id, action === 'permanent', 'Dikelola Administrator dari Security Center');
        notify('success', res.message);
      }
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal memproses siklus akun.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBackup = async () => {
    setBusyAction('create-backup');
    try {
      const res = await api.createSecurityBackup(backupLabel.trim() || undefined);
      notify('success', res.message || 'Snapshot backup persisten berhasil dibuat.');
      setBackupLabel('');
      await loadAllSecurityData();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal membuat backup database.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadBackup = async (b: SecurityBackupRecord) => {
    setBusyAction(`dl-${b.id}`);
    try {
      const jsonStr = await api.downloadSecurityBackup(b.id);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tamvesta-backup-${b.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('success', `Backup ${b.id} berhasil diunduh.`);
    } catch (err: any) {
      notify('error', err?.message || 'Gagal mengunduh backup.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreBackup = async (b: SecurityBackupRecord) => {
    if (!window.confirm(`Pulihkan database ke snapshot "${b.label}" (${formatDateTime(b.createdAt)})? Snapshot kondisi sekarang akan disimpan otomatis.`)) {
      return;
    }
    setBusyAction(`restore-bk-${b.id}`);
    try {
      const res = await api.restoreSecurityBackup(b.id);
      notify('success', res.message || 'Database berhasil dipulihkan.');
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal memulihkan snapshot.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(`Impor dan pulihkan database dari file "${file.name}"?`)) return;
    setBusyAction('import-backup');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.importSecurityBackup(parsed);
      notify('success', res.message || 'File backup berhasil dipulihkan.');
      await loadAllSecurityData();
      onUsersUpdated?.();
    } catch (err: any) {
      notify('error', err?.message || 'Format file backup tidak valid.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setBusyAction('save-settings');
    try {
      const res = await api.updateSecuritySettings(settingsForm);
      setSettingsForm(res.settings);
      notify('success', res.message || 'Kebijakan keamanan & hak akses diperbarui.');
      await loadAllSecurityData();
    } catch (err: any) {
      notify('error', err?.message || 'Gagal menyimpan pengaturan keamanan.');
    } finally {
      setBusyAction(null);
    }
  };

  const counts = overview?.counts;

  return (
    <div className="space-y-5">
      {/* Top Navy Security Header */}
      <div className="rounded-3xl bg-[#0B1F3A] text-white p-5 sm:p-6 shadow-xl border border-sky-900/60 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-sky-500/15 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-sky-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
                  TAMVESTA Security & Account Center
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/20 text-sky-200 border border-sky-400/30">
                  bcrypt Cost-12 • RBAC Enforced
                </span>
              </div>
              <p className="text-xs sm:text-sm text-sky-100/80 mt-1">
                Pusat kendali akun permanen, verifikasi centang biru otomatis, proteksi API, audit log berantai SHA-256, dan backup persisten.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadAllSecurityData}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
            <button
              onClick={() => {
                setCreateForm((prev) => ({ ...prev, password: generateStrongPasswordClient(14), verified: true, mustChangePassword: true }));
                setShowCreateModal(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-sky-900/40 transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Buat Akun Baru
            </button>
            <button
              onClick={handleCreateBackup}
              disabled={busyAction === 'create-backup'}
              className="px-3.5 py-2 rounded-xl bg-white text-[#0B1F3A] hover:bg-sky-50 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Database className="w-3.5 h-3.5 text-sky-600" />
              Backup Cepat
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 border shadow-sm ${
            banner.type === 'success'
              ? 'bg-sky-50 border-sky-200 text-[#0B1F3A]'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button onClick={() => setBanner(null)} className="text-xs opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* One-time Issued Temporary Password Display (never stored in DOM table) */}
      {issuedTempPassword && (
        <div className="rounded-2xl bg-[#0B1F3A] text-white p-4 border-2 border-sky-400 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sky-300 text-xs font-bold uppercase tracking-wider">
              <KeyRound className="w-4 h-4" />
              Password Sementara Sekali Lihat — @{issuedTempPassword.username}
            </div>
            <p className="text-xs text-sky-100/80 mt-1">
              Salin dan kirimkan secara aman kepada pemilik akun. Pemilik wajib mengganti sandi saat login berikutnya.
            </p>
            <code className="inline-block mt-2 px-3 py-1.5 rounded-lg bg-white/10 font-mono text-sm font-bold tracking-wider text-sky-200">
              {issuedTempPassword.password}
            </code>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleCopy(issuedTempPassword.password, 'Password sementara')}
              className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              Salin
            </button>
            <button
              onClick={() => setIssuedTempPassword(null)}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: 'Akun Aktif',
            value: counts?.activeUsers ?? users.filter((u) => !u.isDeleted && u.isActive !== false && !u.isLocked).length,
            sub: `dari ${counts?.totalUsers ?? users.length} total akun`,
            icon: Users,
            accent: 'text-sky-600 bg-sky-50',
          },
          {
            label: 'Centang Biru',
            value: counts?.verifiedUsers ?? users.filter((u) => !u.isDeleted && isUserVerified(u)).length,
            sub: 'terverifikasi permanen',
            icon: BadgeCheck,
            accent: 'text-sky-600 bg-sky-50',
          },
          {
            label: 'Akun Terkunci',
            value: counts?.lockedUsers ?? users.filter((u) => !u.isDeleted && u.isLocked).length,
            sub: `${counts?.softDeletedUsers ?? 0} di arsip hapus`,
            icon: Lock,
            accent: (counts?.lockedUsers ?? 0) > 0 ? 'text-amber-600 bg-amber-50' : 'text-[#0B1F3A] bg-slate-100',
          },
          {
            label: 'Alert Mencurigakan',
            value: counts?.suspiciousOpenCount ?? suspicious.filter((s) => s.status !== 'resolved').length,
            sub: `${counts?.loginFailed24h ?? 0} gagal login 24j`,
            icon: ShieldAlert,
            accent: (counts?.suspiciousOpenCount ?? 0) > 0 ? 'text-rose-600 bg-rose-50' : 'text-emerald-600 bg-emerald-50',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm hover:border-sky-300 transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">{card.label}</span>
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${card.accent}`}>
                <card.icon className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-extrabold text-[#0B1F3A] mt-2">{card.value}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Security Center Sub-Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
        {(
          [
            { id: 'overview', label: 'Status Sistem', icon: Server },
            { id: 'accounts', label: `Akun & Centang Biru (${users.length})`, icon: Users },
            { id: 'logins', label: `Login & Perangkat (${devices.length})`, icon: MonitorSmartphone },
            { id: 'audit', label: `Ancaman & Audit (${auditLogs.length})`, icon: FileCheck2 },
            { id: 'backups', label: `Backup (${backups.length})`, icon: Database },
            { id: 'settings', label: 'Kebijakan & Hak Akses', icon: Settings },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                active
                  ? 'bg-[#0B1F3A] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700'
              }`}
            >
              <tab.icon className={`w-3.5 h-3.5 ${active ? 'text-sky-300' : 'text-sky-600'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: SYSTEM HEALTH OVERVIEW */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0B1F3A] flex items-center gap-2 text-sm">
                <Server className="w-4 h-4 text-sky-600" />
                Kesehatan API & Proteksi Backend
              </h3>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {overview?.apiStatus.status === 'healthy' ? 'ONLINE & PROTECTED' : 'STANDBY'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Algoritma Hash</div>
                <div className="font-bold text-[#0B1F3A] mt-0.5">{overview?.apiStatus.passwordHashing || 'bcrypt (cost 12)'}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Min Password & Idle</div>
                <div className="font-bold text-[#0B1F3A] mt-0.5">
                  {overview?.apiStatus.minPasswordLength || 12} karakter • {overview?.apiStatus.sessionIdleMinutes || 30} mnt
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Rate Limiting & Anti-SQLi</div>
                <div className="font-bold text-emerald-700 mt-0.5">
                  {overview?.apiStatus.rateLimitingActive ? 'Aktif' : '-'} • {overview?.apiStatus.injectionProtectionActive ? 'Terproteksi' : '-'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <div className="text-slate-500">Endpoint Publik Akun</div>
                <div className="font-bold text-sky-700 mt-0.5">
                  {overview?.apiStatus.publicUserDumpDisabled ? 'Terkunci (Auth Only)' : 'Protected'}
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2 text-[11px]">
              <span className={`px-2.5 py-1 rounded-lg font-semibold ${overview?.apiStatus.envVars.tokenSecretConfigured ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700'}`}>
                Token Secret: {overview?.apiStatus.envVars.tokenSecretConfigured ? 'ENV Configured' : 'Persistent Auto-Key'}
              </span>
              <span className={`px-2.5 py-1 rounded-lg font-semibold ${overview?.apiStatus.envVars.githubSyncTokenConfigured ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'}`}>
                Cloud GitHub Sync: {overview?.apiStatus.envVars.githubSyncTokenConfigured ? 'Connected' : 'Local Disk'}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0B1F3A] flex items-center gap-2 text-sm">
                <Database className="w-4 h-4 text-sky-600" />
                Database Persisten & Integritas
              </h3>
              <span className="text-[11px] font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
                Sync v{overview?.dbStatus.syncVersion ?? 0}
              </span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Storage Engine</span>
                <span className="font-bold text-[#0B1F3A]">{overview?.dbStatus.engine || 'Atomic JSON + Cloud Sync'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Total Entitas Tersimpan</span>
                <span className="font-bold text-[#0B1F3A]">{overview?.dbStatus.totalEntitiesStored ?? 0} record</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Backup Terakhir</span>
                <span className="font-semibold text-[#0B1F3A]">{formatDateTime(overview?.dbStatus.lastBackupAt)}</span>
              </div>
              <div className="pt-1">
                <div className="text-slate-500 mb-1">Checksum Integritas SHA-256</div>
                <div className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 break-all text-[#0B1F3A]">
                  {overview?.dbStatus.checksumSha256 || '-'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: USER ACCOUNTS & BLUE BADGE MANAGEMENT */}
      {subTab === 'accounts' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Cari nama, @username, NISN, atau kelas..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0B1F3A] bg-white"
              >
                <option value="all">Semua Role</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#0B1F3A] bg-white"
              >
                <option value="all">Aktif & Tersedia</option>
                <option value="verified">Terverifikasi (Centang Biru)</option>
                <option value="locked">Terkunci</option>
                <option value="disabled">Nonaktif</option>
                <option value="deleted">Soft Deleted (Arsip)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B1F3A] text-white">
                  <th className="p-3.5 font-bold">Pengguna</th>
                  <th className="p-3.5 font-bold">Role & Unit</th>
                  <th className="p-3.5 font-bold">Status Keamanan</th>
                  <th className="p-3.5 font-bold">Login Terakhir</th>
                  <th className="p-3.5 font-bold text-right">Kontrol Administrator</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500">
                      Tidak ada akun yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const verified = isUserVerified(u);
                    const isSelf = currentUser?.id === u.id;
                    return (
                      <tr key={u.id} className={`hover:bg-sky-50/40 transition ${u.isDeleted ? 'bg-rose-50/30 opacity-80' : ''}`}>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#0B1F3A]">{u.name}</span>
                            {verified && <UserBadges user={u} size="xs" />}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            @{u.username} • ID: {u.id.slice(0, 10)}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-lg bg-sky-50 text-sky-700 font-bold uppercase text-[10px]">
                            {u.role}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {u.kelas ? `Kelas ${u.kelas}` : u.jabatan || '-'}
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div className="flex flex-wrap gap-1">
                            {u.isDeleted ? (
                              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-bold text-[10px]">
                                Soft Deleted
                              </span>
                            ) : u.isLocked ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold text-[10px]">
                                Terkunci
                              </span>
                            ) : u.isActive === false ? (
                              <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[10px]">
                                Nonaktif
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 font-bold text-[10px]">
                                Aktif
                              </span>
                            )}
                            {u.mustChangePassword && (
                              <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 font-bold text-[10px]">
                                Wajib Ganti Sandi
                              </span>
                            )}
                            {!verified && !u.isDeleted && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px]">
                                Belum Verified
                              </span>
                            )}
                          </div>
                          {u.lockReason && u.isLocked && (
                            <div className="text-[10px] text-amber-700 mt-1">{u.lockReason}</div>
                          )}
                        </td>
                        <td className="p-3.5 text-[11px] text-slate-600">
                          <div>{formatDateTime(u.lastLoginAt)}</div>
                          {u.lastLoginIp && <div className="font-mono text-[10px] text-slate-400">{u.lastLoginIp}</div>}
                        </td>
                        <td className="p-3.5">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {!u.isDeleted ? (
                              <>
                                <button
                                  onClick={() => handleToggleVerified(u)}
                                  disabled={busyAction === `verify-${u.id}`}
                                  title={verified ? 'Cabut Centang Biru' : 'Beri Centang Biru'}
                                  className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 border transition ${
                                    verified
                                      ? 'bg-sky-600 text-white border-sky-600 hover:bg-sky-700'
                                      : 'bg-white text-sky-700 border-sky-300 hover:bg-sky-50'
                                  }`}
                                >
                                  <BadgeCheck className="w-3.5 h-3.5" />
                                  {verified ? 'Verified' : 'Verifikasi'}
                                </button>
                                <button
                                  onClick={() => {
                                    setEditUser(u);
                                    setEditForm({
                                      name: u.name || '',
                                      username: u.username || '',
                                      role: u.role,
                                      kelas: u.kelas || '',
                                      jabatan: u.jabatan || '',
                                      nisn: u.nisn || '',
                                      email: u.email || '',
                                      phone: u.phone || '',
                                      isActive: u.isActive !== false,
                                    });
                                  }}
                                  title="Edit Informasi & Username"
                                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setTempPwTarget(u);
                                    setTempPwInput(generateStrongPasswordClient(14));
                                  }}
                                  title="Atur Password Sementara"
                                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-sky-50 text-sky-700"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>
                                {!isSelf && (
                                  <>
                                    <button
                                      onClick={() => {
                                        setLockTarget(u);
                                        setLockReason(
                                          u.isLocked
                                            ? ''
                                            : 'Dikunci sementara oleh Administrator untuk pemeriksaan keamanan.'
                                        );
                                      }}
                                      title={u.isLocked ? 'Buka Kunci Akun' : 'Kunci Akun'}
                                      className={`p-1.5 rounded-lg border transition ${
                                        u.isLocked
                                          ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                          : 'border-slate-200 text-slate-700 hover:bg-amber-50'
                                      }`}
                                    >
                                      {u.isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                    </button>
                                    <button
                                      onClick={() => handleToggleActive(u)}
                                      disabled={busyAction === `active-${u.id}`}
                                      title={u.isActive === false ? 'Aktifkan Akun' : 'Nonaktifkan Akun'}
                                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                                    >
                                      <Power className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleSoftDeleteOrRestore(u, 'soft')}
                                      title="Soft Delete Akun"
                                      className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => handleSoftDeleteOrRestore(u, 'restore')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px] flex items-center gap-1 hover:bg-emerald-700"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  Pulihkan
                                </button>
                                <button
                                  onClick={() => handleSoftDeleteOrRestore(u, 'permanent')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px] hover:bg-rose-700"
                                >
                                  Hapus Permanen
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: LOGIN HISTORY & ACTIVE DEVICES */}
      {subTab === 'logins' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
            <h3 className="font-bold text-[#0B1F3A] text-sm flex items-center gap-2">
              <MonitorSmartphone className="w-4 h-4 text-sky-600" />
              Perangkat & Sesi Aktif ({devices.filter((d) => !d.isRevoked).length})
            </h3>
            <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
              {devices.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Belum ada sesi perangkat tercatat.</p>
              ) : (
                devices.map((d) => (
                  <div
                    key={d.id}
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                      d.isRevoked ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-[#0B1F3A] flex items-center gap-2">
                        <span>{d.userName || d.username}</span>
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] uppercase">{d.userRole}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {d.deviceName} • {d.os} • {d.browser}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        IP: {d.ipAddress || '-'} • Aktif: {formatDateTime(d.lastActive)}
                      </div>
                    </div>
                    {!d.isRevoked ? (
                      <button
                        onClick={async () => {
                          await api.terminateDeviceSession(d.id);
                          notify('success', `Sesi ${d.username} diputus.`);
                          loadAllSecurityData();
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-bold text-[11px] shrink-0"
                      >
                        Putuskan
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-500">Revoked</span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
            <h3 className="font-bold text-[#0B1F3A] text-sm flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-600" />
              Riwayat Login Terbaru ({loginHistory.length})
            </h3>
            <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
              {loginHistory.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Belum ada riwayat login.</p>
              ) : (
                loginHistory.map((item) => (
                  <div key={item.id} className="p-3 rounded-xl border border-slate-200 text-xs flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase ${
                            item.status === 'success'
                              ? 'bg-emerald-100 text-emerald-700'
                              : item.status === 'locked'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {item.status}
                        </span>
                        <span className="font-bold text-[#0B1F3A]">@{item.username}</span>
                        {item.role && <span className="text-[10px] text-slate-500">({item.role})</span>}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        {item.deviceName || 'Device'} • {item.os || '-'} • {item.browser || '-'}
                      </div>
                      {item.reason && <div className="text-[11px] text-rose-600 mt-0.5">{item.reason}</div>}
                    </div>
                    <div className="text-right text-[10px] text-slate-500 shrink-0">
                      <div>{formatDateTime(item.timestamp)}</div>
                      <div className="font-mono">{item.ipAddress || '-'}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: SUSPICIOUS ACTIVITIES & IMMUTABLE AUDIT LOG */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          {/* Suspicious Activity Alerts */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
            <h3 className="font-bold text-[#0B1F3A] text-sm flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Deteksi Aktivitas Mencurigakan ({suspicious.length})
            </h3>
            {suspicious.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">Belum ada aktivitas mencurigakan terdeteksi.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suspicious.map((s) => (
                  <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase ${
                          s.severity === 'critical' || s.severity === 'high'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.severity} • {s.type}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 uppercase">{s.status}</span>
                    </div>
                    <div className="font-semibold text-[#0B1F3A]">{s.description}</div>
                    <div className="text-[11px] text-slate-500">
                      Akun: <span className="font-mono font-bold">@{s.username || '-'}</span> • IP: {s.ipAddress || '-'} • {formatDateTime(s.timestamp)}
                    </div>
                    {s.status !== 'resolved' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={async () => {
                            await api.resolveSuspiciousActivity(s.id, 'investigating');
                            notify('success', 'Status diubah ke Investigasi.');
                            loadAllSecurityData();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold text-[11px]"
                        >
                          Investigasi
                        </button>
                        <button
                          onClick={async () => {
                            await api.resolveSuspiciousActivity(s.id, 'resolved');
                            notify('success', 'Insiden ditandai selesai.');
                            loadAllSecurityData();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                        >
                          Selesaikan
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Immutable Chained Audit Log */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-[#0B1F3A] text-sm flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-sky-600" />
                  Audit Log Keamanan (Append-Only SHA-256)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mencatat login/logout, CRUD akun, perubahan sandi/role/verifikasi, lockout, backup, dan pelanggaran akses.
                </p>
              </div>
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter aksi / username..."
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs w-full sm:w-64"
              />
            </div>
            <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 text-xs">
              {filteredAudits.length === 0 ? (
                <div className="p-6 text-center text-slate-500">Tidak ada log audit cocok.</div>
              ) : (
                filteredAudits.map((a) => (
                  <div key={a.id} className="p-3.5 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0B1F3A] text-sky-300 font-mono text-[10px] font-bold">
                          {a.action}
                        </span>
                        <span className="font-bold text-[#0B1F3A]">@{a.actorUsername}</span>
                        {a.targetUsername && (
                          <span className="text-slate-600">
                            → <span className="font-semibold">@{a.targetUsername}</span>
                          </span>
                        )}
                      </div>
                      {a.details && <div className="text-slate-600 text-[11px]">{a.details}</div>}
                      <div className="text-[10px] text-slate-400 font-mono">
                        Hash: {a.integrityHash?.slice(0, 24)}... • IP: {a.ipAddress || '-'}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 shrink-0">{formatDateTime(a.timestamp)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 5: BACKUP & RECOVERY */}
      {subTab === 'backups' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-[#0B1F3A] text-sm flex items-center gap-2">
                <Database className="w-4 h-4 text-sky-600" />
                Backup Persisten & Pemulihan Database
              </h3>
              <p className="text-xs text-slate-500">
                Snapshot tersimpan permanen di server & dapat diunduh atau dipulihkan kapan saja.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={backupLabel}
                onChange={(e) => setBackupLabel(e.target.value)}
                placeholder="Label backup (opsional)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                onClick={handleCreateBackup}
                disabled={busyAction === 'create-backup'}
                className="px-3.5 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-bold hover:bg-sky-900 flex items-center gap-1.5"
              >
                <Database className="w-3.5 h-3.5 text-sky-300" />
                Buat Snapshot
              </button>
              <label className="px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-700 text-xs font-bold hover:bg-sky-100 cursor-pointer flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                Impor JSON
                <input type="file" accept="application/json" className="hidden" onChange={handleImportBackupFile} />
              </label>
            </div>
          </div>

          <div className="space-y-2.5">
            {backups.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">Belum ada snapshot backup.</p>
            ) : (
              backups.map((b) => (
                <div key={b.id} className="p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#0B1F3A]">{b.label}</span>
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold uppercase">
                        {b.trigger}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      Dibuat {formatDateTime(b.createdAt)} oleh @{b.createdBy} • {b.userCount} akun • {formatBytes(b.sizeBytes)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      SHA-256: {b.sha256Checksum?.slice(0, 32)}...
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleDownloadBackup(b)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 font-bold text-[#0B1F3A] flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5 text-sky-600" />
                      Unduh
                    </button>
                    <button
                      onClick={() => handleRestoreBackup(b)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 text-white hover:bg-sky-700 font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Pulihkan
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 6: SECURITY POLICIES & ROLE PERMISSIONS */}
      {subTab === 'settings' && settingsForm && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="font-bold text-[#0B1F3A] text-sm border-b border-slate-100 pb-2">
                Kebijakan Autentikasi & Session
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="block">
                  <span className="font-semibold text-slate-700">Min Panjang Password</span>
                  <input
                    type="number"
                    min={12}
                    max={64}
                    value={settingsForm.minPasswordLength}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, minPasswordLength: Math.max(12, Number(e.target.value) || 12) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Maks Percobaan Gagal</span>
                  <input
                    type="number"
                    min={3}
                    max={20}
                    value={settingsForm.maxLoginAttempts}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, maxLoginAttempts: Math.max(3, Number(e.target.value) || 5) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Durasi Lockout (menit)</span>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={settingsForm.lockoutMinutes}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, lockoutMinutes: Math.max(5, Number(e.target.value) || 15) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-slate-700">Idle Logout (menit)</span>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    value={settingsForm.sessionIdleMinutes}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, sessionIdleMinutes: Math.max(5, Number(e.target.value) || 30) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={settingsForm.autoVerifyAdminCreated}
                  onChange={(e) => setSettingsForm({ ...settingsForm, autoVerifyAdminCreated: e.target.checked })}
                />
                Centang Biru otomatis untuk setiap akun buatan Administrator
              </label>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <h3 className="font-bold text-[#0B1F3A] text-sm border-b border-slate-100 pb-2 mb-2">
                  Hak Akses OSIS (Dikontrol Administrator)
                </h3>
                <div className="space-y-1.5">
                  {(
                    [
                      ['manageEvents', 'Kelola Acara & QR Absensi OSIS'],
                      ['scanAttendance', 'Scan QR Kehadiran Siswa'],
                      ['publishAnnouncements', 'Publikasi Pengumuman OSIS'],
                      ['viewStudentDirectory', 'Lihat Direktori Siswa'],
                      ['exportReports', 'Ekspor Laporan Kegiatan OSIS'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={settingsForm.osisPermissions[key]}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            osisPermissions: { ...settingsForm.osisPermissions, [key]: e.target.checked },
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-bold text-[#0B1F3A] text-sm border-b border-slate-100 pb-2 mb-2">
                  Hak Akses Support Helpdesk (Khusus Siswa)
                </h3>
                <div className="space-y-1.5">
                  {(
                    [
                      ['assistStudentPasswordReset', 'Bantu Reset Sandi Siswa'],
                      ['unlockStudentAccount', 'Buka Kunci Akun Siswa'],
                      ['verifyStudentIdentity', 'Verifikasi Identitas Siswa'],
                      ['viewAppReports', 'Lihat & Balas Laporan Kendala'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={settingsForm.supportPermissions[key]}
                        onChange={(e) =>
                          setSettingsForm({
                            ...settingsForm,
                            supportPermissions: { ...settingsForm.supportPermissions, [key]: e.target.checked },
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyAction === 'save-settings'}
              className="px-5 py-2.5 rounded-xl bg-[#0B1F3A] text-white text-xs font-bold hover:bg-sky-900 shadow-sm"
            >
              Simpan Kebijakan & Hak Akses
            </button>
          </div>
        </form>
      )}

      {/* CREATE ACCOUNT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-[#0B1F3A] text-base">Tambah Akun Permanen Baru</h3>
                <p className="text-[11px] text-sky-700 font-semibold flex items-center gap-1 mt-0.5">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Otomatis mendapatkan Centang Biru terverifikasi
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-700">Nama Lengkap *</span>
                <input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Username Login *</span>
                <input
                  required
                  value={createForm.username}
                  onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Role *</span>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
              {createForm.role === 'siswa' ? (
                <label className="block">
                  <span className="font-semibold text-slate-700">Kelas</span>
                  <input
                    value={createForm.kelas}
                    onChange={(e) => setCreateForm({ ...createForm, kelas: e.target.value })}
                    placeholder="mis. XI TJKT 1"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </label>
              ) : (
                <label className="block">
                  <span className="font-semibold text-slate-700">Jabatan</span>
                  <input
                    value={createForm.jabatan}
                    onChange={(e) => setCreateForm({ ...createForm, jabatan: e.target.value })}
                    placeholder="mis. Pengurus OSIS"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </label>
              )}
              <label className="block">
                <span className="font-semibold text-slate-700">Email</span>
                <input
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">NISN / Telepon</span>
                <input
                  value={createForm.nisn}
                  onChange={(e) => setCreateForm({ ...createForm, nisn: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
            </div>

            <div className="text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Password Awal (min {minPwLen} karakter) *</span>
                <button
                  type="button"
                  onClick={() => setCreateForm({ ...createForm, password: generateStrongPasswordClient(14) })}
                  className="text-sky-600 font-bold hover:underline"
                >
                  Generate Kuat
                </button>
              </div>
              <input
                required
                minLength={minPwLen}
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={createForm.verified}
                  onChange={(e) => setCreateForm({ ...createForm, verified: e.target.checked })}
                />
                Berikan Centang Biru Otomatis (`verified = true`)
              </label>
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={createForm.mustChangePassword}
                  onChange={(e) => setCreateForm({ ...createForm, mustChangePassword: e.target.checked })}
                />
                Wajib ganti password saat login pertama
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyAction === 'create-user'}
                className="px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-bold hover:bg-sky-900"
              >
                Simpan Akun Permanen
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT ACCOUNT MODAL */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditUser}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-[#0B1F3A] text-base">Edit Akun @{editUser.username}</h3>
              <button type="button" onClick={() => setEditUser(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-semibold text-slate-700">Nama Lengkap</span>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Username</span>
                <input
                  required
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Role</span>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Kelas / Jabatan</span>
                <input
                  value={editForm.role === 'siswa' ? editForm.kelas : editForm.jabatan}
                  onChange={(e) =>
                    editForm.role === 'siswa'
                      ? setEditForm({ ...editForm, kelas: e.target.value })
                      : setEditForm({ ...editForm, jabatan: e.target.value })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Email</span>
                <input
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
              <label className="block">
                <span className="font-semibold text-slate-700">Telepon</span>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={editForm.isActive}
                onChange={(e) => setEditForm({ ...editForm, isActive: e.target.checked })}
              />
              Akun Aktif
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyAction === 'edit-user'}
                className="px-4 py-2 rounded-xl bg-[#0B1F3A] text-white text-xs font-bold"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TEMPORARY PASSWORD MODAL */}
      {tempPwTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleIssueTempPassword}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-[#0B1F3A] text-sm">
                Password Sementara — @{tempPwTarget.username}
              </h3>
              <button type="button" onClick={() => setTempPwTarget(null)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 flex items-start gap-2">
              <EyeOff className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>Password di-hash langsung dengan bcrypt & akun otomatis diwajibkan mengganti sandi saat login.</span>
            </div>
            <label className="block">
              <div className="flex justify-between mb-1">
                <span className="font-semibold text-slate-700">Password Sementara (min {minPwLen} kar)</span>
                <button
                  type="button"
                  onClick={() => setTempPwInput(generateStrongPasswordClient(14))}
                  className="text-sky-600 font-bold"
                >
                  Acak Baru
                </button>
              </div>
              <input
                value={tempPwInput}
                onChange={(e) => setTempPwInput(e.target.value)}
                minLength={minPwLen}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700">Catatan Audit</span>
              <input
                value={tempPwNote}
                onChange={(e) => setTempPwNote(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTempPwTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
              >
                Batal
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B1F3A] text-white font-bold">
                Terapkan Sandi Sementara
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LOCK / UNLOCK CONFIRMATION MODAL */}
      {lockTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-xs">
            <h3 className="font-extrabold text-[#0B1F3A] text-sm">
              {lockTarget.isLocked ? `Buka Kunci Akun @${lockTarget.username}?` : `Kunci Akun @${lockTarget.username}?`}
            </h3>
            {!lockTarget.isLocked ? (
              <label className="block">
                <span className="font-semibold text-slate-700">Alasan Penguncian</span>
                <textarea
                  rows={3}
                  value={lockReason}
                  onChange={(e) => setLockReason(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </label>
            ) : (
              <p className="text-slate-600">
                Akun akan dibuka kuncinya dan penghitung percobaan gagal login di-reset ke 0.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setLockTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmLock}
                className={`px-4 py-2 rounded-xl text-white font-bold ${
                  lockTarget.isLocked ? 'bg-emerald-600' : 'bg-amber-600'
                }`}
              >
                {lockTarget.isLocked ? 'Buka Kunci' : 'Kunci Akun'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default SecurityCenterTab;
