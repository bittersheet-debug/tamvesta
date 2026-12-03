import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  UserCheck,
  History,
  BellRing,
  Search,
  CheckCircle2,
  XCircle,
  Lock,
  Send,
  LifeBuoy,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import type { AppReport, PasswordAuditEntry, User } from '../../types/index.ts';
import { UserBadges } from '../../components/VerifiedBadge.tsx';

type SupportSubTab = 'reset' | 'verify' | 'logs' | 'tickets' | 'security';

const SupportScopeBanner: React.FC = () => {
  const [perms, setPerms] = React.useState<{
    assistStudentPasswordReset: boolean;
    unlockStudentAccount: boolean;
    verifyStudentIdentity: boolean;
    viewAppReports: boolean;
  } | null>(null);

  React.useEffect(() => {
    api.supportGetPermissions().then(setPerms).catch(() => {});
  }, []);

  if (!perms) return null;
  return (
    <div className="rounded-2xl bg-[#0B1F3A] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs border border-sky-800 shadow-sm">
      <div className="flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
        <span className="font-bold">Hak Akses Support Helpdesk (Khusus Siswa • Terkunci dari Pengaturan Admin):</span>
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        <span className={`px-2 py-0.5 rounded-full font-semibold ${perms.assistStudentPasswordReset ? 'bg-sky-500/20 text-sky-200' : 'bg-rose-500/20 text-rose-200'}`}>
          Reset Sandi: {perms.assistStudentPasswordReset ? 'Diizinkan' : 'Dinonaktifkan'}
        </span>
        <span className={`px-2 py-0.5 rounded-full font-semibold ${perms.unlockStudentAccount ? 'bg-sky-500/20 text-sky-200' : 'bg-rose-500/20 text-rose-200'}`}>
          Buka Kunci: {perms.unlockStudentAccount ? 'Diizinkan' : 'Dinonaktifkan'}
        </span>
        <span className={`px-2 py-0.5 rounded-full font-semibold ${perms.verifyStudentIdentity ? 'bg-sky-500/20 text-sky-200' : 'bg-rose-500/20 text-rose-200'}`}>
          Verifikasi Identitas: {perms.verifyStudentIdentity ? 'Diizinkan' : 'Dinonaktifkan'}
        </span>
      </div>
    </div>
  );
};

const SupportResetTicketsSection: React.FC<{ onAssisted?: () => void }> = ({ onAssisted }) => {
  const [resetTickets, setResetTickets] = React.useState<any[]>([]);
  const [loadingTickets, setLoadingTickets] = React.useState(true);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const loadTickets = React.useCallback(async () => {
    setLoadingTickets(true);
    try {
      const list = await api.supportGetResetTickets();
      setResetTickets(Array.isArray(list) ? list : []);
    } catch {
      setResetTickets([]);
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  React.useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleAssist = async (id: string, status: 'approved' | 'rejected') => {
    try {
      const res = await api.supportAssistResetTicket(
        id,
        status,
        status === 'approved' ? 'Diverifikasi & dibantu oleh Support Helpdesk' : 'Ditolak Support (identitas belum valid)'
      );
      setFeedback(res.message);
      await loadTickets();
      onAssisted?.();
    } catch (err: any) {
      setFeedback(err?.message || 'Gagal memproses tiket reset sandi.');
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-black text-sm text-[#0B1F3A]">Pengajuan Reset Password Siswa ({resetTickets.length})</h3>
        {feedback && <span className="text-[11px] font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-lg">{feedback}</span>}
      </div>
      {loadingTickets ? (
        <p className="text-xs text-slate-400">Memuat tiket pengajuan sandi siswa...</p>
      ) : resetTickets.length === 0 ? (
        <p className="text-xs text-slate-400">Tidak ada pengajuan reset password siswa saat ini.</p>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {resetTickets.map((rt) => (
            <div key={rt.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-[#0B1F3A]">{rt.studentName || rt.username}</span>
                  <span className="text-[11px] text-slate-500 font-mono">@{rt.username}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${rt.status === 'pending' ? 'bg-amber-100 text-amber-800' : rt.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {rt.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">Alasan: {rt.reason || '-'}</div>
              </div>
              {rt.status === 'pending' && (
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAssist(rt.id, 'approved')}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px]"
                  >
                    Bantu Setujui
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAssist(rt.id, 'rejected')}
                    className="px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold text-[11px]"
                  >
                    Tolak
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SupportHelpdeskPanel: React.FC<{ onOpenFeed?: () => void }> = ({ onOpenFeed }) => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [tab, setTab] = useState<SupportSubTab>('reset');
  const [users, setUsers] = useState<User[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  // Verify Identity State
  const [verifyQuery, setVerifyQuery] = useState('');
  const [verifyTsid, setVerifyTsid] = useState('');
  const [verifyKelas, setVerifyKelas] = useState('');
  const [verifyContact, setVerifyContact] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    user?: Partial<User>;
    matchedFields: string[];
    message: string;
  } | null>(null);

  // Logs & Tickets
  const [passwordLogs, setPasswordLogs] = useState<PasswordAuditEntry[]>([]);
  const [tickets, setTickets] = useState<AppReport[]>([]);

  // Security Alert
  const [alertTargetId, setAlertTargetId] = useState('');
  const [alertTitle, setAlertTitle] = useState('Pemberitahuan Keamanan Akun TAMVESTA');
  const [alertMessage, setAlertMessage] = useState('');
  const [sendingAlert, setSendingAlert] = useState(false);

  const loadData = async () => {
    try {
      const [uRes, lRes, tRes] = await Promise.all([
        api.supportGetUsers(userSearch),
        api.supportGetPasswordLogs(),
        api.getAppReports().catch(() => [] as AppReport[]),
      ]);
      setUsers(Array.isArray(uRes) ? uRes : []);
      setPasswordLogs(Array.isArray(lRes) ? lRes : []);
      setTickets(Array.isArray(tRes) ? tRes : []);
    } catch (err) {
      console.error('Support panel load error:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, [userSearch]);

  const studentsOnly = users.filter((u) => u.role === 'siswa');

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || newPassword.trim().length < 12) {
      showError('Data Tidak Lengkap', 'Pilih siswa dan isi password baru minimal 12 karakter.');
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      showError('Password Kurang Kuat', 'Password wajib mengandung huruf besar, huruf kecil, dan angka.');
      return;
    }
    setResetLoading(true);
    try {
      const res = await api.supportResetPassword({
        userId: selectedUserId,
        newPassword: newPassword.trim(),
        note: resetNote.trim() || 'Reset password dibantu tim Support TAMVESTA',
      });
      showSuccess('Reset Password Berhasil', res.message);
      setNewPassword('');
      setResetNote('');
      await loadData();
    } catch (err: any) {
      showError('Gagal Reset Password', err?.message || 'Terjadi kesalahan saat memperbarui sandi.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyQuery.trim()) return;
    try {
      const res = await api.supportVerifyIdentity({
        query: verifyQuery.trim(),
        tsidNumber: verifyTsid.trim() || undefined,
        kelas: verifyKelas.trim() || undefined,
        emailOrPhone: verifyContact.trim() || undefined,
      });
      setVerifyResult(res);
      await loadData();
    } catch (err: any) {
      showError('Verifikasi Gagal', err?.message || 'Gagal memeriksa identitas pengguna.');
    }
  };

  const handleSendSecurityAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertTitle.trim() || !alertMessage.trim()) return;
    setSendingAlert(true);
    try {
      await api.supportSendSecurityAlert({
        targetUserId: alertTargetId || undefined,
        title: alertTitle.trim(),
        message: alertMessage.trim(),
      });
      showSuccess('Pemberitahuan Keamanan Terkirim', 'Notifikasi keamanan telah dikirim ke pengguna.');
      setAlertMessage('');
    } catch (err: any) {
      showError('Gagal Mengirim', err?.message || 'Gagal mengirim pemberitahuan keamanan.');
    } finally {
      setSendingAlert(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0B1F3A] via-[#0F2E57] to-sky-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-sky-400/20 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-sky-500/25 border border-sky-400/40 flex items-center justify-center shrink-0">
            <LifeBuoy className="w-6 h-6 text-sky-300" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black">Portal Support & Keamanan Akun TAMVESTA</h1>
              <UserBadges user={user} size="sm" />
            </div>
            <p className="text-xs text-sky-100/85 mt-0.5">
              Layanan verifikasi identitas, buka kunci, reset sandi siswa terenkripsi (bcrypt cost-12), bantuan tiket, & audit keamanan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Segarkan
          </button>
          {onOpenFeed && (
            <button
              type="button"
              onClick={onOpenFeed}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black"
            >
              Buka Feed Siswa
            </button>
          )}
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="bg-white rounded-2xl p-1.5 border border-slate-200 flex gap-1 overflow-x-auto">
        {[
          { id: 'reset', label: 'Reset & Buka Kunci Siswa', icon: KeyRound },
          { id: 'verify', label: 'Verifikasi Identitas', icon: UserCheck },
          { id: 'logs', label: `Riwayat Password (${passwordLogs.length})`, icon: History },
          { id: 'tickets', label: `Bantuan Akun (${tickets.length})`, icon: LifeBuoy },
          { id: 'security', label: 'Pemberitahuan Keamanan', icon: BellRing },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as SupportSubTab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap transition ${
                tab === item.id ? 'bg-[#0B1F3A] text-white shadow-sm' : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${tab === item.id ? 'text-sky-300' : 'text-sky-600'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: RESET PASSWORD SISWA */}
      {tab === 'reset' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleResetPassword} className="lg:col-span-5 bg-white rounded-3xl p-5 border border-slate-200 space-y-3.5 h-fit">
            <h3 className="font-black text-sm text-[#0B1F3A] flex items-center gap-2">
              <Lock className="w-4 h-4 text-sky-600" /> Reset Password Akun Siswa
            </h3>
            <p className="text-[11px] text-slate-500">
              Password disimpan dengan hashing aman (bcrypt cost-12), minimal 12 karakter, dan hanya berlaku untuk akun siswa. Akun Administrator/Staf dilindungi penuh di server.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Pilih Akun Siswa</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                required
              >
                <option value="">-- Pilih Siswa --</option>
                {studentsOnly.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (@{s.username}) • {s.kelas || '-'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Password Baru (Min. 12 Karakter: Huruf Besar, Kecil & Angka)</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 12 karakter..."
                minLength={12}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Audit (Opsional)</label>
              <input
                type="text"
                value={resetNote}
                onChange={(e) => setResetNote(e.target.value)}
                placeholder="Contoh: Lupa sandi terverifikasi via TSID"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={resetLoading}
              className="w-full py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-sky-900 text-white text-xs font-black flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-sky-300" />
              <span>{resetLoading ? 'Menyimpan Hash bcrypt...' : 'Reset Password & Kirim Notif Keamanan'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-black text-sm text-[#0B1F3A]">Cari & Buka Kunci Akun Siswa</h3>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Cari nama, @username, TSID..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {studentsOnly.slice(0, 30).map((stu) => (
                <div key={stu.id} className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="font-black text-[#0B1F3A]">{stu.name}</p>
                      {stu.isLocked && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Terkunci
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      @{stu.username} • {stu.kelas || '-'} • {stu.tsidNumber || 'Tanpa TSID'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {stu.isLocked && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.supportUnlockStudent(stu.id, 'Dibuka kunci oleh Support setelah verifikasi siswa');
                            showSuccess('Kunci Akun Dibuka', res.message);
                            loadData();
                          } catch (err: any) {
                            showError('Gagal Membuka Kunci', err?.message || 'Tidak memiliki izin unlock.');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px]"
                      >
                        Buka Kunci
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(stu.id)}
                      className="px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-sky-800 font-bold text-[11px]"
                    >
                      Pilih
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: VERIFIKASI IDENTITAS */}
      {tab === 'verify' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-4">
          <h3 className="font-black text-sm text-slate-900">Verifikasi Identitas Pengguna Sebelum Bantuan Akun</h3>
          <form onSubmit={handleVerifyIdentity} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={verifyQuery}
              onChange={(e) => setVerifyQuery(e.target.value)}
              placeholder="Username / Nama Lengkap *"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              required
            />
            <input
              type="text"
              value={verifyTsid}
              onChange={(e) => setVerifyTsid(e.target.value)}
              placeholder="Cocokkan Nomor TSID"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
            />
            <input
              type="text"
              value={verifyKelas}
              onChange={(e) => setVerifyKelas(e.target.value)}
              placeholder="Cocokkan Kelas"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={verifyContact}
              onChange={(e) => setVerifyContact(e.target.value)}
              placeholder="Cocokkan Email / No. HP"
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="sm:col-span-2 lg:col-span-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
            >
              Periksa & Verifikasi Identitas
            </button>
          </form>

          {verifyResult && (
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 text-xs ${
                verifyResult.verified ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {verifyResult.verified ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
              <div>
                <p className="font-black">{verifyResult.message}</p>
                {verifyResult.user && (
                  <p className="text-[11px] mt-1">
                    Akun: {verifyResult.user.name} (@{verifyResult.user.username}) • Role: {verifyResult.user.role} • Status:{' '}
                    {verifyResult.user.isActive ? 'Aktif' : 'Nonaktif'}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RIWAYAT PERUBAHAN PASSWORD */}
      {tab === 'logs' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-3">
          <h3 className="font-black text-sm text-slate-900">Riwayat Audit Perubahan Password (Tanpa Plaintext)</h3>
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 font-black uppercase text-[10px] text-slate-600">
                <tr>
                  <th className="p-3">Waktu</th>
                  <th className="p-3">Pengguna Target</th>
                  <th className="p-3">Aksi Keamanan</th>
                  <th className="p-3">Eksekutor</th>
                  <th className="p-3">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {passwordLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-400">
                      Belum ada catatan perubahan password.
                    </td>
                  </tr>
                ) : (
                  passwordLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="p-3 text-slate-500">{new Date(l.timestamp).toLocaleString('id-ID')}</td>
                      <td className="p-3 font-bold text-slate-900">
                        {l.targetName} (@{l.targetUsername})
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black">{l.action}</span>
                      </td>
                      <td className="p-3 text-slate-600">
                        {l.actorName} ({l.actorRole})
                      </td>
                      <td className="p-3 text-slate-500">{l.note || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Scope & Subtabs */}
      <SupportScopeBanner />

      {/* TAB 4: BANTUAN AKUN / TIKET */}
      {tab === 'tickets' && (
        <div className="space-y-4">
          <SupportResetTicketsSection onAssisted={loadData} />
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-3">
            <h3 className="font-black text-sm text-[#0B1F3A]">Tiket Bantuan & Laporan Kendala Pengguna ({tickets.length})</h3>
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
              {tickets.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">Belum ada laporan bantuan akun.</p>
              ) : (
                tickets.map((t) => (
                  <div key={t.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-[#0B1F3A]">{t.title || t.reportType || 'Laporan Akun'}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">{t.status}</span>
                    </div>
                    <p className="text-slate-600">{t.description}</p>
                    <p className="text-[10px] text-slate-400">
                      Pelapor: {t.reporterName} (@{t.reporterUsername}) • {new Date(t.createdAt).toLocaleString('id-ID')}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PEMBERITAHUAN KEAMANAN */}
      {tab === 'security' && (
        <form onSubmit={handleSendSecurityAlert} className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-3.5 max-w-2xl">
          <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
            <BellRing className="w-4 h-4 text-rose-600" /> Kirim Pemberitahuan Keamanan Akun (Push & Native Notification)
          </h3>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Target Akun (Kosongkan untuk siaran umum)</label>
            <select
              value={alertTargetId}
              onChange={(e) => setAlertTargetId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
            >
              <option value="">Semua Pengguna</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} (@{u.username} • {u.role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Judul Peringatan Keamanan</label>
            <input
              type="text"
              value={alertTitle}
              onChange={(e) => setAlertTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Isi Pesan Keamanan</label>
            <textarea
              rows={4}
              value={alertMessage}
              onChange={(e) => setAlertMessage(e.target.value)}
              placeholder="Contoh: Terdeteksi permintaan pemulihan akun. Jangan bagikan kata sandi Anda kepada siapapun."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              required
            />
          </div>
          <button
            type="submit"
            disabled={sendingAlert}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" /> {sendingAlert ? 'Mengirim...' : 'Kirim Pemberitahuan Keamanan'}
          </button>
        </form>
      )}
    </div>
  );
};
