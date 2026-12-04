import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Search,
  Calendar,
  Filter,
  RefreshCw,
  Bell,
  Clock,
  MapPin,
  ShieldCheck,
  QrCode,
  User as UserIcon,
  Eye,
  X,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../lib/api.ts';
import type { AppNotification, PresenceHistoryEntry } from '../../types/index.ts';
import { NotificationsModal } from '../../components/NotificationsModal.tsx';
import { UserBadges } from '../../components/VerifiedBadge.tsx';

export const PresencePage: React.FC = () => {
  const { user } = useAuth();
  const [history, setHistory] = useState<PresenceHistoryEntry[]>([]);
  const [attendanceNotifs, setAttendanceNotifs] = useState<(AppNotification & { isRead?: boolean })[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState('all');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'BERHASIL' | 'DITOLAK'>('all');

  // Detail modal & Notification modal
  const [selectedEntry, setSelectedEntry] = useState<PresenceHistoryEntry | null>(null);
  const [selectedNotif, setSelectedNotif] = useState<(AppNotification & { isRead?: boolean }) | null>(null);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);

  const loadPresenceData = async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const [histRes, notifRes] = await Promise.all([
        api.getMyPresenceHistory().catch(() => [] as PresenceHistoryEntry[]),
        api.getNotifications().catch(() => [] as AppNotification[]),
      ]);
      setHistory(Array.isArray(histRes) ? histRes : []);
      const attNotifs = (Array.isArray(notifRes) ? notifRes : []).filter(
        (n) => n.type === 'attendance' || n.title?.toUpperCase().includes('BERHASIL ABSEN')
      );
      setAttendanceNotifs(attNotifs);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPresenceData(false);
    const onSync = () => loadPresenceData(false);
    window.addEventListener('tamvesta_realtime_sync', onSync);
    window.addEventListener('tamvesta_refresh_notifications', onSync);
    return () => {
      window.removeEventListener('tamvesta_realtime_sync', onSync);
      window.removeEventListener('tamvesta_refresh_notifications', onSync);
    };
  }, []);

  const uniqueActivities = useMemo(() => {
    const names = new Set<string>();
    history.forEach((h) => {
      if (h.eventName) names.add(h.eventName);
    });
    return Array.from(names).sort();
  }, [history]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      const matchOutcome = outcomeFilter === 'all' || item.verificationOutcome === outcomeFilter;
      const matchActivity = activityFilter === 'all' || item.eventName === activityFilter;
      const itemDate = (item.eventDate || item.timestamp.slice(0, 10)).slice(0, 10);
      const matchDate = !dateFilter || itemDate === dateFilter;
      const matchQ =
        !q ||
        (item.eventName || '').toLowerCase().includes(q) ||
        (item.studentName || '').toLowerCase().includes(q) ||
        (item.tsidNumber || '').toLowerCase().includes(q) ||
        (item.reason || '').toLowerCase().includes(q) ||
        (item.verifiedBy || '').toLowerCase().includes(q);
      return matchOutcome && matchActivity && matchDate && matchQ;
    });
  }, [history, searchQuery, dateFilter, activityFilter, outcomeFilter]);

  const successCount = useMemo(
    () => history.filter((h) => h.verificationOutcome === 'BERHASIL').length,
    [history]
  );
  const rejectedCount = useMemo(
    () => history.filter((h) => h.verificationOutcome === 'DITOLAK').length,
    [history]
  );
  const unreadAttCount = useMemo(
    () => attendanceNotifs.filter((n) => !n.isRead).length,
    [attendanceNotifs]
  );

  const handleOpenNotifDetail = async (notif: AppNotification & { isRead?: boolean }) => {
    setSelectedNotif(notif);
    if (!notif.isRead) {
      setAttendanceNotifs((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
      try {
        await api.markNotificationRead(notif.id);
      } catch (_) {}
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-5 py-4 space-y-5 pb-28 sm:pb-32 page-transition-enter">
      {/* Blue Modern PRESENCE Header Card */}
      <div
        className="rounded-3xl p-5 sm:p-6 text-white shadow-[0_16px_38px_-12px_rgba(8,43,85,0.55)] relative overflow-hidden"
        style={{
          background: 'linear-gradient(150deg, #082B55 0%, #0D47A1 62%, #2196F3 100%)',
        }}
      >
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#64B5F6]/20 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black uppercase tracking-widest text-[#E3F2FD]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#64B5F6]" />
              <span>TAMVESTA Presence • Pusat Kehadiran</span>
            </div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-1.5 flex-wrap">
              <span>{user?.name || 'Pengguna TAMVESTA'}</span>
              <UserBadges user={user} size="sm" />
            </h1>
            <p className="text-xs text-[#E3F2FD]/90 font-mono">
              @{user?.username} {user?.tsidNumber ? `• ${user.tsidNumber}` : ''} {user?.kelas ? `• ${user.kelas}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsNotifModalOpen(true)}
              className="relative px-3.5 py-2 rounded-2xl bg-white text-[#0D47A1] hover:bg-[#E3F2FD] text-xs font-extrabold shadow flex items-center gap-1.5 transition cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#2196F3]" />
              <span>Notifikasi</span>
              {unreadAttCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#0D47A1] text-white text-[10px] font-black">
                  {unreadAttCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => loadPresenceData(true)}
              disabled={refreshing}
              className="px-3.5 py-2 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Presence Summary KPIs */}
        <div className="relative z-10 grid grid-cols-3 gap-2.5 mt-4 pt-4 border-t border-white/15">
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#E3F2FD]/75 font-bold">Total Hadir</p>
            <p className="text-lg sm:text-xl font-black text-white mt-0.5">{successCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#E3F2FD]/75 font-bold">Ditolak / Info</p>
            <p className="text-lg sm:text-xl font-black text-white mt-0.5">{rejectedCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3">
            <p className="text-[10px] uppercase tracking-wider text-[#E3F2FD]/75 font-bold">Notif Absen</p>
            <p className="text-lg sm:text-xl font-black text-white mt-0.5">{attendanceNotifs.length}</p>
          </div>
        </div>
      </div>

      {/* Latest Saved BERHASIL ABSEN! Notifications Panel */}
      {attendanceNotifs.length > 0 && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#082B55] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#2196F3]" />
              <span>Notifikasi Kehadiran Tersimpan</span>
            </h2>
            <button
              type="button"
              onClick={() => setIsNotifModalOpen(true)}
              className="text-xs font-extrabold text-[#1677db] hover:underline cursor-pointer"
            >
              Buka Pusat Notifikasi
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {attendanceNotifs.slice(0, 4).map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => handleOpenNotifDetail(notif)}
                className="text-left p-3.5 rounded-2xl bg-gradient-to-br from-[#F4F9FF] to-[#E3F2FD]/70 hover:to-[#E3F2FD] border border-[#90CAF9]/70 transition space-y-1.5 cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> {notif.title}
                  </span>
                  {!notif.isRead && <span className="w-2 h-2 rounded-full bg-[#2196F3]" />}
                </div>
                <p className="text-[11px] text-[#082B55] whitespace-pre-line leading-relaxed line-clamp-4">
                  {notif.message}
                </p>
                <p className="text-[10px] font-bold text-[#1677db] group-hover:underline">
                  Ketuk untuk membuka detail notifikasi →
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* RIWAYAT MELAKUKAN ABSEN SECTION */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3F2FD] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E3F2FD] pb-3.5">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-[#2196F3]">
              Rekam Kehadiran Pribadi
            </span>
            <h2 className="text-base sm:text-lg font-black text-[#082B55]">
              RIWAYAT MELAKUKAN ABSEN
            </h2>
            <p className="text-xs text-slate-500">
              Data kehadiran resmi milik akun Anda ({history.length} catatan tersimpan permanen, urutan terbaru).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'BERHASIL', 'DITOLAK'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setOutcomeFilter(status)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  outcomeFilter === status
                    ? 'bg-[#0D47A1] text-white shadow-xs'
                    : 'bg-[#F4F8FF] text-[#082B55]/75 border border-[#E3F2FD] hover:bg-[#E3F2FD]'
                }`}
              >
                {status === 'all' ? 'Semua' : status === 'BERHASIL' ? 'Berhasil' : 'Ditolak'}
              </button>
            ))}
          </div>
        </div>

        {/* Search + Date + Activity Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kegiatan, TSID, keterangan..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-medium text-[#082B55] focus:outline-none focus:ring-2 focus:ring-[#2196F3]/30"
            />
          </div>

          <div className="relative flex items-center gap-1.5">
            <div className="relative flex-1">
              <Calendar className="w-4 h-4 text-[#2196F3] absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter tanggal kegiatan"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-bold text-[#082B55]"
              />
            </div>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-600 cursor-pointer"
                title="Reset filter tanggal"
              >
                Reset
              </button>
            )}
          </div>

          <div className="relative">
            <Filter className="w-4 h-4 text-[#2196F3] absolute left-3 top-2.5 pointer-events-none" />
            <select
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              aria-label="Filter berdasarkan kegiatan"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-bold text-[#082B55]"
            >
              <option value="all">Semua Kegiatan ({uniqueActivities.length})</option>
              {uniqueActivities.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* History List */}
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">
            <div className="w-7 h-7 rounded-full border-2 border-[#2196F3] border-t-transparent animate-spin mx-auto mb-2" />
            Memuat riwayat kehadiran dari database...
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="py-12 text-center border-2 border-dashed border-[#E3F2FD] rounded-2xl bg-[#F8FBFF] space-y-2 px-4">
            <QrCode className="w-10 h-10 text-[#64B5F6] mx-auto" />
            <p className="text-sm font-extrabold text-[#082B55]">
              {history.length === 0
                ? 'Belum Ada Riwayat Absensi'
                : 'Tidak Ada Riwayat yang Cocok dengan Filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Setelah Kartu TSID / QR Anda berhasil dipindai pada Scanner OSIS atau absensi kegiatan, catatan kehadiran akan langsung tersimpan di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredHistory.map((item) => {
              const isSuccess = item.verificationOutcome === 'BERHASIL';
              const dt = new Date(item.timestamp);
              const waktuLabel = Number.isNaN(dt.getTime())
                ? item.timestamp
                : `${dt.toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })} WIB`;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedEntry(item)}
                  className={`p-4 rounded-2xl border transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isSuccess
                      ? 'bg-[#F8FBFF] hover:bg-[#E3F2FD]/60 border-[#90CAF9]/70'
                      : 'bg-rose-50/50 hover:bg-rose-50 border-rose-200'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isSuccess
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {isSuccess ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {item.status} • {item.verificationOutcome}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-[#0D47A1] bg-[#E3F2FD] px-2 py-0.5 rounded-lg">
                        {item.tsidNumber || `@${item.username}`}
                      </span>
                    </div>

                    <h3 className="text-sm font-black text-[#082B55] truncate">
                      {item.eventName}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <UserIcon className="w-3.5 h-3.5 text-[#2196F3]" />
                        {item.studentName}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#2196F3]" />
                        {item.eventDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#2196F3]" />
                        {waktuLabel}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 line-clamp-1">
                      Keterangan: <span className="font-semibold text-slate-700">{item.reason}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E3F2FD] text-[#0D47A1] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-2xs">
                      <Eye className="w-3.5 h-3.5 text-[#2196F3]" /> Detail
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* DETAIL MODAL RIWAYAT ABSEN */}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-[90] bg-[#082B55]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedEntry(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E3F2FD] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    selectedEntry.verificationOutcome === 'BERHASIL'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {selectedEntry.verificationOutcome === 'BERHASIL' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <XCircle className="w-3 h-3" />
                  )}
                  {selectedEntry.status} ({selectedEntry.verificationOutcome})
                </span>
                <h3 className="text-base font-black text-[#082B55] mt-1">
                  Detail Riwayat Kehadiran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="p-1.5 rounded-full hover:bg-[#E3F2FD] text-[#0D47A1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs bg-[#F8FBFF] p-4 rounded-2xl border border-[#E3F2FD]">
              <p>
                <strong className="text-[#0D47A1] block text-[10px] uppercase">Nama Kegiatan</strong>
                <span className="font-bold text-[#082B55] text-sm">{selectedEntry.eventName}</span>
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <p>
                  <strong className="text-[#0D47A1] block text-[10px] uppercase">Tanggal Kegiatan</strong>
                  <span className="font-semibold text-slate-700">{selectedEntry.eventDate}</span>
                </p>
                <p>
                  <strong className="text-[#0D47A1] block text-[10px] uppercase">Waktu Absensi</strong>
                  <span className="font-mono font-bold text-slate-700">
                    {new Date(selectedEntry.timestamp).toLocaleString('id-ID')}
                  </span>
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <p>
                  <strong className="text-[#0D47A1] block text-[10px] uppercase">Nama Lengkap Pengguna</strong>
                  <span className="font-bold text-slate-800">{selectedEntry.studentName}</span>
                </p>
                <p>
                  <strong className="text-[#0D47A1] block text-[10px] uppercase">Kode TSID</strong>
                  <span className="font-mono font-extrabold text-[#0D47A1] inline-flex items-center gap-1">
                    <CreditCard className="w-3 h-3" /> {selectedEntry.tsidNumber || `@${selectedEntry.username}`}
                  </span>
                </p>
              </div>
              {selectedEntry.eventLocation && (
                <p>
                  <strong className="text-[#0D47A1] block text-[10px] uppercase">Lokasi</strong>
                  <span className="font-medium text-slate-700 inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#2196F3]" /> {selectedEntry.eventLocation}
                  </span>
                </p>
              )}
              <p>
                <strong className="text-[#0D47A1] block text-[10px] uppercase">Diverifikasi Oleh</strong>
                <span className="font-semibold text-slate-700">{selectedEntry.verifiedBy}</span>
              </p>
              <p className="pt-1 border-t border-[#E3F2FD]">
                <strong className="text-[#0D47A1] block text-[10px] uppercase">Keterangan Berhasil / Ditolak</strong>
                <span className="font-semibold text-slate-800">{selectedEntry.reason}</span>
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="px-5 py-2 rounded-xl bg-[#0D47A1] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL NOTIFIKASI ABSENSI */}
      {selectedNotif && (
        <div
          className="fixed inset-0 z-[90] bg-[#082B55]/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedNotif(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E3F2FD] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#082B55]">{selectedNotif.title}</h3>
                  <p className="text-[11px] text-slate-500">
                    {new Date(selectedNotif.createdAt).toLocaleString('id-ID')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="p-1.5 rounded-full hover:bg-[#E3F2FD] text-[#0D47A1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-2xl bg-gradient-to-br from-[#F4F9FF] to-[#E3F2FD]/60 border border-[#90CAF9]/70 text-xs text-[#082B55] whitespace-pre-line leading-relaxed font-semibold">
              {selectedNotif.message}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="px-5 py-2 rounded-xl bg-[#0D47A1] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      <NotificationsModal
        isOpen={isNotifModalOpen}
        onClose={() => setIsNotifModalOpen(false)}
        onRefreshUnreadCount={() => loadPresenceData(false)}
      />
    </div>
  );
};
