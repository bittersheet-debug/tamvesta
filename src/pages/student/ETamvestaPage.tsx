import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  BookOpen,
  Calendar,
  Gamepad2,
  Music,
  FileText,
  ClipboardList,
  Archive,
  Bell,
  QrCode,
  MessageCircle,
  HelpCircle,
  RefreshCw,
  ChevronRight,
  CreditCard,
  ShieldCheck,
  Sparkles,
  ScanLine,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { api } from '../../lib/api.ts';
import { UserBadges } from '../../components/VerifiedBadge.tsx';
import { StudentScheduleModal } from '../../components/StudentScheduleModal.tsx';
import { NotificationsModal } from '../../components/NotificationsModal.tsx';

interface ETamvestaPageProps {
  onOpenAnnouncements: () => void;
  onOpenSubjects: () => void;
  onOpenGames: () => void;
  onOpenMusic: () => void;
  onOpenArticles: () => void;
  onOpenReports: () => void;
  onOpenArchive: () => void;
  onOpenQuiz: () => void;
  onOpenDm: () => void;
  onOpenQr: () => void;
  onOpenTsidCard?: () => void;
  onOpenProfile: () => void;
  onExitETamvesta?: () => void;
  onOpenRolePortal?: () => void;
  onOpenScanner?: () => void;
  rolePortalLabel?: string;
}

export const ETamvestaPage: React.FC<ETamvestaPageProps> = ({
  onOpenAnnouncements,
  onOpenSubjects,
  onOpenGames,
  onOpenMusic,
  onOpenArticles,
  onOpenReports,
  onOpenArchive,
  onOpenQuiz,
  onOpenDm,
  onOpenQr,
  onOpenTsidCard,
  onOpenProfile,
  onExitETamvesta,
  onOpenRolePortal,
  onOpenScanner,
  rolePortalLabel,
}) => {
  const { user, refreshUser } = useAuth();
  const { showSuccess, showError } = useToast();
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadDmCount, setUnreadDmCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  const loadBadges = async () => {
    try {
      const [notifs, convs] = await Promise.all([
        api.getNotifications().catch(() => []),
        api.getDMConversations().catch(() => []),
      ]);
      if (Array.isArray(notifs)) {
        setUnreadNotifCount(notifs.filter((n) => !n.isRead).length);
      }
      if (Array.isArray(convs)) {
        setUnreadDmCount(convs.reduce((sum, c) => sum + (c.unreadCount || 0), 0));
      }
    } catch (_) {}
  };

  useEffect(() => {
    loadBadges();
    const onSync = () => loadBadges();
    window.addEventListener('tamvesta_realtime_sync', onSync);
    window.addEventListener('tamvesta_refresh_notifications', onSync);
    return () => {
      window.removeEventListener('tamvesta_realtime_sync', onSync);
      window.removeEventListener('tamvesta_refresh_notifications', onSync);
    };
  }, []);

  const handleRefreshSync = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        api.sendRefreshSignal({ userName: user?.name, userKelas: user?.kelas }).catch(() => null),
        refreshUser(),
        loadBadges(),
      ]);
      showSuccess('Data Tersinkron', 'Data E-TAMVESTA & status akun berhasil diperbarui.');
    } catch (err: any) {
      showError('Gagal Sinkron', err?.message || 'Coba muat ulang kembali.');
    } finally {
      setRefreshing(false);
    }
  };

  const userRole = (user?.role || 'siswa').toLowerCase();
  const displayId = user?.tsidNumber || `@${user?.username || 'tamvesta'}`;

  const mainMenus = [
    {
      id: 'pengumuman',
      label: 'Pengumuman',
      sub: 'Info & edaran sekolah',
      icon: Megaphone,
      onClick: onOpenAnnouncements,
    },
    {
      id: 'mapel',
      label: 'Mata Pelajaran',
      sub: 'Materi & kurikulum',
      icon: BookOpen,
      onClick: onOpenSubjects,
    },
    {
      id: 'jadwal',
      label: 'Jadwal',
      sub: 'Jadwal pelajaran resmi',
      icon: Calendar,
      onClick: () => setIsScheduleOpen(true),
    },
    {
      id: 'permainan',
      label: 'Permainan',
      sub: 'Edugame & multiplayer',
      icon: Gamepad2,
      onClick: onOpenGames,
    },
    {
      id: 'musik',
      label: 'TAMVESTA Musik',
      sub: 'Audio & playlist offline',
      icon: Music,
      onClick: onOpenMusic,
    },
    {
      id: 'artikel',
      label: 'Artikel Guru',
      sub: 'Bacaan & referensi',
      icon: FileText,
      onClick: onOpenArticles,
    },
    {
      id: 'laporan',
      label: 'Laporan',
      sub: 'Layanan & pelaporan',
      icon: ClipboardList,
      onClick: onOpenReports,
    },
    {
      id: 'arsip',
      label: 'Arsip',
      sub: 'Catatan & dokumen',
      icon: Archive,
      onClick: onOpenArchive,
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-5 py-4 space-y-4 pb-28 sm:pb-32 page-transition-enter">
      {onExitETamvesta && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExitETamvesta}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#E3F2FD] text-xs font-extrabold shadow-xs transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
            <span>Keluar ke Beranda TAMVESTA</span>
          </button>
          <span className="px-3 py-1 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[10px] font-black uppercase tracking-wider">
            Mode E-TAMVESTA
          </span>
        </div>
      )}

      {/* TOP MODERN BANKING STYLE HERO CARD */}
      <div
        className="rounded-3xl p-4 sm:p-6 text-white shadow-[0_18px_40px_-12px_rgba(8,43,85,0.55)] relative overflow-hidden"
        style={{
          background: 'linear-gradient(155deg, #082B55 0%, #0D47A1 62%, #2196F3 100%)',
        }}
      >
        <div className="absolute -right-14 -top-14 w-56 h-56 rounded-full bg-[#64B5F6]/15 blur-2xl pointer-events-none" />
        <div className="absolute -left-10 bottom-0 w-40 h-40 rounded-full bg-white/5 blur-2xl pointer-events-none" />

        <div className="relative z-10 space-y-4">
          {/* Top Bar: Greeting + Action Pills */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onOpenProfile}
                className="w-11 h-11 rounded-2xl overflow-hidden border-2 border-white/70 bg-white/15 shrink-0 hover:scale-105 transition cursor-pointer"
              >
                <img
                  src={
                    user?.avatarUrl ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'U')}&backgroundColor=0D47A1`
                  }
                  alt={user?.name}
                  className="w-full h-full object-cover"
                />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#E3F2FD]/80">
                  E-TAMVESTA Dashboard
                </p>
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white flex items-center gap-1.5 truncate">
                  <span className="truncate">HALO, {(user?.name || 'PENGGUNA').toUpperCase()}</span>
                  <UserBadges user={user} size="xs" />
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsNotifOpen(true)}
                className="relative p-2.5 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white transition cursor-pointer"
                title="Notifikasi Sekolah"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#2196F3] border border-white text-white text-[9px] font-black flex items-center justify-center">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleRefreshSync}
                disabled={refreshing}
                className="p-2.5 rounded-xl bg-white/12 hover:bg-white/22 border border-white/20 text-white transition disabled:opacity-60 cursor-pointer"
                title="Segarkan & Sinkronkan Data"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Inner Glass Banking-Style Summary Card */}
          <div className="rounded-2xl bg-white/12 backdrop-blur-md border border-white/20 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#64B5F6]">
                  ID Digital • Perguruan Tamansiswa Batam
                </p>
                <p className="font-mono text-sm sm:text-base font-black text-white truncate mt-0.5">
                  {displayId}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenQr}
                  className="p-2 rounded-xl bg-white text-[#0D47A1] hover:bg-[#E3F2FD] shadow-sm transition active:scale-95 cursor-pointer"
                  title="Tampilkan Kartu TSID & QR Code"
                >
                  <QrCode className="w-4.5 h-4.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-center sm:text-left">
              <div className="bg-white/8 rounded-xl p-2">
                <p className="text-[10px] text-[#E3F2FD]/75">Kelas / Unit</p>
                <p className="text-xs font-extrabold text-white truncate">
                  {user?.kelas || user?.jabatan || userRole.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenDm}
                className="bg-white/8 hover:bg-white/16 rounded-xl p-2 text-left transition cursor-pointer"
              >
                <p className="text-[10px] text-[#E3F2FD]/75 flex items-center justify-between">
                  <span>Pesan DM</span>
                  {unreadDmCount > 0 && (
                    <span className="px-1.5 rounded-full bg-[#2196F3] text-white text-[9px] font-black">
                      {unreadDmCount}
                    </span>
                  )}
                </p>
                <p className="text-xs font-extrabold text-white truncate">Buka Obrolan</p>
              </button>
              <button
                type="button"
                onClick={onOpenQuiz}
                className="bg-white/8 hover:bg-white/16 rounded-xl p-2 text-left transition cursor-pointer"
              >
                <p className="text-[10px] text-[#E3F2FD]/75">Evaluasi CBT</p>
                <p className="text-xs font-extrabold text-white truncate">Kuis & Token</p>
              </button>
            </div>
          </div>

          {/* Info Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#2196F3]/35 border border-[#64B5F6]/45 text-xs">
            <span className="font-semibold text-[#E3F2FD] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-white shrink-0" />
              <span>Terintegrasi TSID, Absensi QR & Database Real-Time</span>
            </span>
            <button
              type="button"
              onClick={onOpenTsidCard || onOpenQr}
              className="px-3 py-1 rounded-full bg-white text-[#0D47A1] hover:bg-[#E3F2FD] text-[11px] font-extrabold shadow-xs transition cursor-pointer flex items-center gap-1"
            >
              <CreditCard className="w-3 h-3" />
              <span>Kartu TSID Digital</span>
            </button>
          </div>
        </div>
      </div>

      {/* Role Portal Card (If Non-Student Role: Admin / Guru / OSIS / Support / Kepsek / TU / Satpam) */}
      {userRole !== 'siswa' && (onOpenRolePortal || onOpenScanner) && (
        <div className="bg-white rounded-3xl p-4 border border-[#64B5F6]/45 shadow-[0_6px_22px_rgba(13,71,161,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[10px] font-extrabold uppercase tracking-wider">
              Akses Khusus {userRole.toUpperCase()}
            </span>
            <h2 className="text-sm font-black text-[#082B55] mt-1">
              {rolePortalLabel || 'Pusat Kontrol & Manajemen Sistem'}
            </h2>
            <p className="text-xs text-slate-500">
              Kelola data sekolah, pengguna, atau pemindaian QR absensi sesuai hak akses Anda.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {onOpenRolePortal && (
              <button
                type="button"
                onClick={onOpenRolePortal}
                className="px-4 py-2.5 rounded-2xl bg-[#0D47A1] hover:bg-[#082B55] text-white text-xs font-extrabold shadow-sm transition active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4 text-[#64B5F6]" />
                <span>Buka {rolePortalLabel || 'Portal'}</span>
              </button>
            )}
            {onOpenScanner && ['admin', 'guru', 'osis', 'kepala_sekolah', 'panitia'].includes(userRole) && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="px-4 py-2.5 rounded-2xl bg-[#E3F2FD] hover:bg-[#64B5F6]/30 text-[#0D47A1] text-xs font-extrabold border border-[#64B5F6]/50 transition active:scale-95 cursor-pointer flex items-center gap-1.5"
              >
                <ScanLine className="w-4 h-4" />
                <span>Scanner QR</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* MAIN MENU CARD GRID (2 Columns on Mobile, 4 Columns on Desktop) */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3F2FD] shadow-[0_8px_28px_rgba(13,71,161,0.05)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#082B55]">Menu Utama E-TAMVESTA</h2>
            <p className="text-xs text-[#0D47A1]/70">Pilih layanan pendidikan dan fitur akademik</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[10px] font-extrabold">
            8 Layanan Utama
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {mainMenus.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className="group flex flex-col items-center text-center p-4 rounded-2xl bg-[#F8FBFF] hover:bg-[#E3F2FD]/80 border border-[#E3F2FD] hover:border-[#64B5F6] shadow-xs hover:shadow-md active:scale-95 transition-all duration-200 cursor-pointer"
              >
                <div className="w-13 h-13 rounded-2xl bg-[#E3F2FD] group-hover:bg-[#0D47A1] text-[#0D47A1] group-hover:text-white flex items-center justify-center shadow-xs transition-all duration-200 group-hover:scale-105 mb-2.5">
                  <Icon className="w-6 h-6" />
                </div>
                <span className="text-xs sm:text-sm font-extrabold text-[#082B55] leading-snug">
                  {item.label}
                </span>
                <span className="text-[10px] text-[#0D47A1]/70 mt-0.5 line-clamp-1">
                  {item.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* QUICK EXTRA TOOLS SECTION (Matching Secondary Section on Image 2) */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E3F2FD] shadow-[0_6px_22px_rgba(13,71,161,0.04)] space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-[#082B55] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#2196F3]" />
            <span>Akses Cepat Lainnya</span>
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={onOpenQuiz}
            className="flex items-center justify-between p-3.5 rounded-2xl bg-[#E3F2FD]/55 hover:bg-[#E3F2FD] border border-[#E3F2FD] transition text-left cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white text-[#0D47A1] flex items-center justify-center shadow-xs shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#082B55] truncate">Kuis & Ujian Online</p>
                <p className="text-[11px] text-[#0D47A1]/75 truncate">Masuk dengan token ujian</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#2196F3] shrink-0 group-hover:translate-x-0.5 transition" />
          </button>

          <button
            type="button"
            onClick={onOpenDm}
            className="flex items-center justify-between p-3.5 rounded-2xl bg-[#E3F2FD]/55 hover:bg-[#E3F2FD] border border-[#E3F2FD] transition text-left cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white text-[#0D47A1] flex items-center justify-center shadow-xs shrink-0 relative">
                <MessageCircle className="w-5 h-5" />
                {unreadDmCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#2196F3] text-white text-[9px] font-black flex items-center justify-center">
                    {unreadDmCount}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#082B55] truncate">Pesan Langsung (DM)</p>
                <p className="text-[11px] text-[#0D47A1]/75 truncate">Chat teman & diskusi kelas</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#2196F3] shrink-0 group-hover:translate-x-0.5 transition" />
          </button>

          <button
            type="button"
            onClick={onOpenGames}
            className="flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-[#0D47A1] to-[#2196F3] text-white transition text-left cursor-pointer group shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold truncate">Who's the Spy & Mafia</p>
                <p className="text-[11px] text-[#E3F2FD] truncate">Mainkan bersama teman</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-white shrink-0 group-hover:translate-x-0.5 transition" />
          </button>
        </div>
      </div>

      {/* Modals integrated into E-TAMVESTA */}
      <StudentScheduleModal isOpen={isScheduleOpen} onClose={() => setIsScheduleOpen(false)} />
      <NotificationsModal
        isOpen={isNotifOpen}
        onClose={() => setIsNotifOpen(false)}
        onNavigateToAnnouncement={onOpenAnnouncements}
        onNavigateToSubjects={onOpenSubjects}
        onNavigateToQuiz={onOpenQuiz}
        onRefreshUnreadCount={loadBadges}
      />
    </div>
  );
};
