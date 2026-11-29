import React, { useState, useEffect } from 'react';
import {
  Home,
  LogOut,
  Key,
  QrCode,
  ScanLine,
  User as UserIcon,
  Shield,
  ShieldCheck,
  School,
  Menu,
  X,
  BookOpen,
  Bell,
  HelpCircle,
  UserCheck,
  Gamepad2,
  Music,
  RefreshCw,
  MessageCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { StudentProfileModal } from './StudentProfileModal.tsx';
import { NotificationsModal } from './NotificationsModal.tsx';
import { UserBadges } from './VerifiedBadge.tsx';
import {
  isNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission,
  isNotificationPromptDismissed,
  dismissNotificationPrompt,
  type NotificationPermissionState,
} from '../lib/notificationService.ts';
import { openPermissionManager } from '../lib/permissionService.ts';

interface Props {
  currentTab?: string;
  onNavigate?: (tab: string) => void;
}

export const Navbar: React.FC<Props> = ({ currentTab = 'mapel', onNavigate }) => {
  const { user, logout, refreshUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() => getNotificationPermission());
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => isNotificationPromptDismissed());

  const fetchUnreadCount = async () => {
    try {
      const list = await api.getNotifications();
      if (Array.isArray(list)) {
        const unread = list.filter((n) => !n.isRead).length;
        setUnreadNotifCount(unread);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 20000);
    const handleRefresh = () => fetchUnreadCount();
    const handlePermChange = (e: any) => {
      setNotifPerm(e.detail || getNotificationPermission());
    };
    window.addEventListener('tamvesta_refresh_notifications', handleRefresh);
    window.addEventListener('tamvesta_admin_notification', handleRefresh);
    window.addEventListener('tamvesta_realtime_sync', handleRefresh);
    window.addEventListener('tamvesta_notification_permission_changed', handlePermChange);
    return () => {
      clearInterval(interval);
      window.removeEventListener('tamvesta_refresh_notifications', handleRefresh);
      window.removeEventListener('tamvesta_admin_notification', handleRefresh);
      window.removeEventListener('tamvesta_realtime_sync', handleRefresh);
      window.removeEventListener('tamvesta_notification_permission_changed', handlePermChange);
    };
  }, []);

  const handleQuickRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshUser();
      try {
        const channel = new BroadcastChannel('tamvesta_admin_sync');
        channel.postMessage({ type: 'REFRESH_ALL', timestamp: Date.now() });
        channel.close();
      } catch (_) {}
    } finally {
      setTimeout(() => setIsRefreshing(false), 600);
    }
  };

  const handleRequestNotif = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
  };

  const handleDismissNotifBanner = () => {
    dismissNotificationPrompt(24);
    setBannerDismissed(true);
  };

  if (!user) return null;

  const userRole = (user.role || 'siswa').toLowerCase();

  const roleLabels: Record<string, { label: string; color: string }> = {
    admin: { label: 'ADMINISTRATOR', color: 'bg-rose-100 text-rose-800 border-rose-200' },
    guru: { label: 'GURU PENGAMPU', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
    siswa: { label: 'SISWA', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    osis: { label: 'PORTAL OSIS TERVERIFIKASI', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    kepala_sekolah: { label: 'KEPALA SEKOLAH', color: 'bg-purple-100 text-purple-800 border-purple-200' },
    panitia: { label: 'PANITIA OSIS', color: 'bg-amber-100 text-amber-800 border-amber-200' },
    tata_usaha: { label: 'TATA USAHA', color: 'bg-teal-100 text-teal-800 border-teal-200' },
    satpam: { label: 'SATPAM SEKOLAH', color: 'bg-amber-100 text-amber-900 border-amber-300' },
    support: { label: 'SUPPORT TAMVESTA', color: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  };

  const badge = roleLabels[userRole] || {
    label: (userRole || 'PENGGUNA').toUpperCase(),
    color: 'bg-slate-100 text-slate-800 border-slate-200',
  };

  const handleNav = (tab: string) => {
    if (tab === 'profil') {
      setIsProfileModalOpen(true);
      setMobileMenuOpen(false);
      return;
    }
    try {
      window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: tab }));
    } catch (_) {}
    if (onNavigate) onNavigate(tab);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      {/* Banner Izin Notifikasi Perangkat (Android, iOS & Web) */}
      {notifPerm !== 'granted' && !bannerDismissed && (
        <div className="bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 text-slate-950 px-3.5 py-2 text-xs font-bold flex flex-col sm:flex-row items-center justify-between gap-2 shadow-xs border-b border-amber-400">
          <div className="flex items-center gap-2 text-center sm:text-left">
            <span className="p-1 rounded-full bg-white/30 text-slate-950 animate-bounce shrink-0">
              <Bell className="w-3.5 h-3.5" />
            </span>
            <span>
              Aktifkan izin notifikasi perangkat (Android / iOS / Web) agar pengumuman, kuis, dan pesan pusat kontrol sekolah masuk seketika!
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleRequestNotif}
              className="px-3 py-1 bg-slate-950 hover:bg-slate-800 text-white font-black rounded-lg text-[11px] shadow-sm transition active:scale-95 cursor-pointer"
            >
              Izinkan Notifikasi
            </button>
            <button
              onClick={handleDismissNotifBanner}
              className="px-2 py-1 bg-white/30 hover:bg-white/50 text-slate-900 font-bold rounded-lg text-[11px] transition cursor-pointer"
              title="Tunda 24 jam"
            >
              Nanti
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & School Name */}
          <div
            onClick={() => handleNav((userRole === 'siswa' || userRole === 'support') ? 'home' : 'dashboard')}
            className="flex items-center gap-3 cursor-pointer group shrink-0"
          >
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-md shadow-emerald-700/20 group-hover:scale-105 transition-transform border border-emerald-600/30 bg-emerald-700 flex items-center justify-center">
              <img
                src="/assets/aistudio/tamvesta_apk_12aad39c.jpeg"
                alt="Logo TAMVESTA"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-lg tracking-tight text-slate-900 group-hover:text-emerald-700 transition">
                  TAMVESTA
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-emerald-50 text-emerald-700 border border-emerald-200 hidden xs:inline-block">
                  BATAM
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-medium -mt-0.5 hidden sm:block">
                Perguruan Tamansiswa
              </p>
            </div>
          </div>

          {/* Desktop Center Navigation Links */}
          <div className="hidden lg:flex items-center gap-1.5">
            {(userRole === 'siswa' || userRole === 'support') && (
              <>
                <button
                  onClick={() => handleNav('home')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'home'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>Beranda</span>
                </button>

                <button
                  onClick={() => handleNav('mapel')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'mapel'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Mata Pelajaran</span>
                </button>

                <button
                  onClick={() => handleNav('pengumuman')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'pengumuman'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span>Pengumuman</span>
                </button>

                <button
                  onClick={() => handleNav('quiz')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'quiz'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>Kuis & Ujian (Token)</span>
                </button>

                <button
                  onClick={() => handleNav('permainan')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'permainan'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span>Permainan</span>
                </button>

                <button
                  onClick={() => handleNav('music')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'music'
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-violet-700 hover:bg-violet-50'
                  }`}
                >
                  <Music className="w-4 h-4" />
                  <span>TAMVESTA MUSIC</span>
                </button>

                <button
                  onClick={() => handleNav('dm')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'dm'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Pesan DM</span>
                </button>

                <button
                  onClick={() => handleNav('reports')}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'reports'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Shield className="w-4 h-4" />
                  <span>Laporan</span>
                </button>
              </>
            )}

            {userRole === 'satpam' && (
              <button
                onClick={() => handleNav('dashboard')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  currentTab === 'dashboard'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>Pos Satpam Sekolah</span>
              </button>
            )}

            {(userRole === 'admin' || userRole === 'kepala_sekolah') && (
              <>
                <button
                  onClick={() => handleNav('dashboard')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'dashboard'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Shield className="w-4 h-4" />
                  <span>{userRole === 'kepala_sekolah' ? 'Dashboard Kepsek' : 'Dashboard Admin'}</span>
                </button>

                <button
                  onClick={() => handleNav('scanner')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'scanner'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <ScanLine className="w-4 h-4" />
                  <span>Scanner QR Absensi</span>
                </button>
              </>
            )}

            {userRole === 'guru' && (
              <>
                <button
                  onClick={() => handleNav('dashboard')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'dashboard'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>Dashboard Guru</span>
                </button>

                <button
                  onClick={() => handleNav('scanner')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    currentTab === 'scanner'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <ScanLine className="w-4 h-4" />
                  <span>Scanner QR Absensi</span>
                </button>
              </>
            )}

            {userRole === 'tata_usaha' && (
              <button
                onClick={() => handleNav('dashboard')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  currentTab === 'dashboard'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>Dashboard Tata Usaha</span>
              </button>
            )}

            {userRole === 'panitia' && (
              <button
                onClick={() => handleNav('scanner')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  currentTab === 'scanner'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <ScanLine className="w-4 h-4" />
                <span>Scanner Absensi Laptop</span>
              </button>
            )}
          </div>

          {/* Right User Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Tombol Segarkan Sinyal Admin & Centang Biru (Hanya desktop / staff) */}
            {userRole !== 'siswa' && (
              <button
                onClick={handleQuickRefresh}
                disabled={isRefreshing}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition border bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border-slate-200 hover:border-blue-300 shadow-xs"
                title="Segarkan sinyal status akun & centang biru dari Admin Dashboard"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-blue-600 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Menyinkron...' : 'Segarkan Sinyal'}</span>
              </button>
            )}

            {/* Tombol Izin Perangkat (Notifikasi, Kamera, Foto & Media) */}
            <button
              type="button"
              onClick={() => openPermissionManager()}
              className="relative p-2 rounded-xl text-slate-700 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 transition active:scale-95 shadow-xs cursor-pointer"
              title="Pengaturan Izin Perangkat (Notifikasi, Kamera & Media)"
            >
              <ShieldCheck className="w-4 h-4 text-teal-700" />
            </button>

            {/* Tombol Lonceng Notifikasi & Pusat Kontrol (Untuk Siswa, Guru, Admin, TU, Kepsek) */}
            <button
              type="button"
              onClick={() => setIsNotifModalOpen(true)}
              className="relative p-2 rounded-xl text-slate-700 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-200 transition active:scale-95 shadow-xs cursor-pointer"
              title="Pusat Kontrol & Notifikasi Sekolah"
            >
              <Bell className="w-4 h-4 text-emerald-700" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white rounded-full text-[10px] font-black flex items-center justify-center shadow-xs animate-pulse">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            {/* Profil Saya Button (Hanya Desktop) */}
            {userRole !== 'siswa' && (
              <button
                onClick={() => handleNav('profil')}
                className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                  currentTab === 'profil'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <UserIcon className="w-4 h-4 text-emerald-600" />
                <span>Profil & QR</span>
              </button>
            )}

            {/* Role badge (Desktop only) */}
            <div className="hidden md:flex flex-col items-end text-right">
              <span className="text-[11px] font-bold text-slate-800 truncate max-w-[150px] flex items-center justify-end gap-1">
                <span className="truncate">{user.name}</span>
                <UserBadges user={user} size="xs" />
              </span>
              <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${badge.color}`}>
                {badge.label}
              </span>
            </div>

            {/* Logout button (Hanya Desktop) */}
            <button
              onClick={logout}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 rounded-xl text-xs font-bold transition"
              title="Keluar dari Aplikasi"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>

            {/* Mobile menu toggle (Garis Tiga) */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl relative transition"
              title="Menu Garis Tiga"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              {unreadNotifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white animate-pulse" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2 animate-in slide-in-from-top-2">
          <div className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between mb-3 border border-slate-100">
            <div>
              <p className="font-bold text-xs text-slate-900 flex items-center gap-1">
                <span>{user.name}</span>
                <UserBadges user={user} size="xs" />
              </p>
              <p className="text-[11px] text-slate-500 font-mono">@{user.username}</p>
            </div>
            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}>
              {badge.label}
            </span>
          </div>

          {/* Tombol Segarkan Sinyal Admin Mobile */}
          <button
            onClick={handleQuickRefresh}
            disabled={isRefreshing}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition mb-2"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            <span>{isRefreshing ? 'Menyinkronkan Sinyal Admin...' : 'Segarkan Sinyal Admin & Centang Biru'}</span>
          </button>

          {(userRole === 'siswa' || userRole === 'support') && (
            <>
              <button
                onClick={() => handleNav('home')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  currentTab === 'home' || currentTab === 'dashboard' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>Beranda (Dashboard Siswa)</span>
              </button>

              <button
                onClick={() => handleNav('mapel')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  currentTab === 'mapel' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>1. Halaman Mata Pelajaran</span>
              </button>

              <button
                onClick={() => handleNav('pengumuman')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  currentTab === 'pengumuman' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>2. Halaman Pengumuman</span>
              </button>

              <button
                onClick={() => handleNav('quiz')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  currentTab === 'quiz' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <HelpCircle className="w-4 h-4" />
                <span>3. Halaman Quiz (Dengan Token)</span>
              </button>

              <button
                onClick={() => handleNav('permainan')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  currentTab === 'permainan' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
                <span>4. Halaman Permainan (Spy & Mafia)</span>
              </button>

              <button
                onClick={() => handleNav('music')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                  currentTab === 'music' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Music className="w-4 h-4" />
                <span>5. TAMVESTA MUSIC</span>
              </button>
            </>
          )}

          {(userRole === 'admin' || userRole === 'kepala_sekolah') && (
            <>
              <button
                onClick={() => handleNav('dashboard')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                  currentTab === 'dashboard' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>{userRole === 'kepala_sekolah' ? 'Dashboard Kepala Sekolah' : 'Dashboard Admin'}</span>
              </button>

              <button
                onClick={() => handleNav('scanner')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                  currentTab === 'scanner' ? 'bg-emerald-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ScanLine className="w-4 h-4" />
                <span>Scanner QR Absensi</span>
              </button>
            </>
          )}

          {userRole === 'guru' && (
            <>
              <button
                onClick={() => handleNav('dashboard')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                  currentTab === 'dashboard' ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <HelpCircle className="w-4 h-4" />
                <span>Dashboard Guru</span>
              </button>

              <button
                onClick={() => handleNav('scanner')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                  currentTab === 'scanner' ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ScanLine className="w-4 h-4" />
                <span>Scanner QR Absensi</span>
              </button>
            </>
          )}

          {userRole === 'tata_usaha' && (
            <button
              onClick={() => handleNav('dashboard')}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                currentTab === 'dashboard' ? 'bg-teal-600 text-white' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Dashboard Tata Usaha</span>
            </button>
          )}

          {userRole === 'osis' && (
            <>
              <button
                onClick={() => handleNav('dashboard')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                  currentTab === 'dashboard' ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>Portal OSIS Tamansiswa</span>
              </button>

              <button
                onClick={() => handleNav('scanner')}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
                  currentTab === 'scanner' ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ScanLine className="w-4 h-4" />
                <span>Absensi Event (QR Scanner)</span>
              </button>
            </>
          )}

          <button
            onClick={() => {
              setIsNotifModalOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-2.5">
              <Bell className="w-4 h-4 text-emerald-600" />
              <span>Notifikasi Sekolah</span>
            </div>
            {unreadNotifCount > 0 && (
              <span className="px-2 py-0.5 bg-rose-500 text-white rounded-full text-[10px] font-black">
                {unreadNotifCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              openPermissionManager();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>Izin Perangkat (Notifikasi, Kamera & Media)</span>
          </button>

          <button
            onClick={() => handleNav('profil')}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
              currentTab === 'profil' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <UserIcon className="w-4 h-4 text-emerald-600" />
            <span>Halaman Profil Saya & QR</span>
          </button>

          {/* Logout Mobile */}
          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari Akun</span>
            </button>
          </div>
        </div>
      )}

      {/* Global Student Profile & QR Modal */}
      <StudentProfileModal
        user={user}
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* Global Notifications Modal */}
      <NotificationsModal
        isOpen={isNotifModalOpen}
        onClose={() => setIsNotifModalOpen(false)}
        onRefreshUnreadCount={fetchUnreadCount}
      />
    </header>
  );
};
