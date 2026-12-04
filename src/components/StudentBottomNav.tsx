import React from 'react';
import {
  Home,
  LayoutGrid,
  User as UserIcon,
  FileText,
  Lock,
  ClipboardCheck,
  QrCode,
  BookOpen,
} from 'lucide-react';
import type { User } from '../types/index.ts';
import { UserBadges } from './VerifiedBadge.tsx';

export type MainNavTab = 'beranda' | 'e_tamvesta' | 'presence' | 'profil' | 'laporan';
export type ETamvestaBottomTab = 'beranda' | 'pembelajaran' | 'qr_absen' | 'laporan';

// Kept for backwards compatibility where imported
export type StudentNavTab = MainNavTab | string;

export const MAIN_NAV_ITEMS: {
  id: MainNavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'e_tamvesta', label: 'E-TAMVESTA', icon: LayoutGrid },
  { id: 'presence', label: 'Presence', icon: ClipboardCheck },
  { id: 'profil', label: 'Profil', icon: UserIcon },
  { id: 'laporan', label: 'Laporan', icon: FileText },
];

interface NavProps {
  activeTab: MainNavTab;
  onTabChange: (tab: MainNavTab) => void;
  isQuizActive?: boolean;
  user?: User | null;
}

export const StudentBottomNav: React.FC<NavProps> = ({
  activeTab,
  onTabChange,
  isQuizActive = false,
}) => {
  return (
    <nav
      aria-label="Navigasi Utama TAMVESTA"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E3F2FD] shadow-[0_-6px_24px_rgba(13,71,161,0.08)] pt-2 pb-3 px-2 min-h-[68px]"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 14px))' }}
    >
      <div className="max-w-lg mx-auto flex items-center justify-around gap-0.5">
        {MAIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl transition-all duration-200 select-none relative group cursor-pointer ${
                isActive ? 'text-[#0D47A1] font-bold' : 'text-[#082B55]/65 hover:text-[#0D47A1] font-medium'
              }`}
            >
              {isActive && (
                <span className="absolute -top-2 w-8 h-1 bg-gradient-to-r from-[#2196F3] to-[#0D47A1] rounded-full shadow-xs" />
              )}

              <div
                className={`w-10 h-8 flex items-center justify-center rounded-2xl transition-all relative ${
                  isActive
                    ? 'bg-[#E3F2FD] text-[#0D47A1] scale-105 shadow-xs'
                    : 'text-[#0D47A1]/75 group-hover:bg-[#E3F2FD]/60 group-hover:text-[#0D47A1]'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 transition-transform ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                {isQuizActive && !isActive && (
                  <span className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 shadow-xs">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>

              <span
                className={`text-[10px] sm:text-[11px] tracking-tight mt-1 truncate ${
                  isActive ? 'text-[#0D47A1] font-extrabold' : 'text-[#082B55]/75 font-semibold'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

interface ETamvestaBottomNavProps {
  activeTab: ETamvestaBottomTab;
  onSelect: (tab: ETamvestaBottomTab) => void;
  isQuizActive?: boolean;
}

/** Dedicated 4-button Bottom Navigation Bar displayed ONLY while inside E-TAMVESTA. */
export const ETamvestaBottomNav: React.FC<ETamvestaBottomNavProps> = ({
  activeTab,
  onSelect,
  isQuizActive = false,
}) => {
  const renderStdBtn = (id: ETamvestaBottomTab, label: string, Icon: React.FC<{ className?: string }>) => {
    const isActive = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelect(id)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-2xl transition-all duration-200 select-none relative group cursor-pointer ${
          isActive ? 'text-[#0D47A1] font-extrabold' : 'text-[#082B55]/65 hover:text-[#0D47A1] font-semibold'
        }`}
      >
        {isActive && (
          <span className="absolute -top-2 w-8 h-1 bg-gradient-to-r from-[#2196F3] to-[#0D47A1] rounded-full shadow-xs" />
        )}
        <div
          className={`w-10 h-8 flex items-center justify-center rounded-2xl transition-all relative ${
            isActive
              ? 'bg-[#E3F2FD] text-[#0D47A1] scale-105 shadow-xs'
              : 'text-[#0D47A1]/75 group-hover:bg-[#E3F2FD]/60 group-hover:text-[#0D47A1]'
          }`}
        >
          <Icon className={`w-4.5 h-4.5 ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
          {isQuizActive && !isActive && (
            <span className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 shadow-xs">
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </div>
        <span className="text-[10px] sm:text-[11px] tracking-tight mt-0.5 whitespace-nowrap">
          {label}
        </span>
      </button>
    );
  };

  const isQrActive = activeTab === 'qr_absen';

  return (
    <nav
      aria-label="Navigasi Khusus E-TAMVESTA"
      className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none flex justify-center px-0 sm:px-4 sm:pb-3"
    >
      <div
        className="pointer-events-auto w-full sm:max-w-xl bg-white/95 backdrop-blur-md border-t sm:border border-[#90CAF9]/70 sm:rounded-3xl shadow-[0_-6px_28px_rgba(13,71,161,0.14)] pt-2 pb-3 px-2 sm:px-5"
        style={{ paddingBottom: 'max(0.7rem, env(safe-area-inset-bottom, 12px))' }}
      >
        <div className="flex items-end justify-between gap-1">
          {/* Left half: 1. Beranda & 2. E-TAMVESTA */}
          <div className="flex-1 grid grid-cols-2 gap-1">
            {renderStdBtn('beranda', 'Beranda', Home)}
            {renderStdBtn('pembelajaran', 'E-TAMVESTA', BookOpen)}
          </div>

          {/* Dead-Center circular hero button: 3. QR Absen */}
          <div className="shrink-0 flex flex-col items-center justify-end px-2 -mt-6">
            <button
              type="button"
              onClick={() => onSelect('qr_absen')}
              aria-current={isQrActive ? 'page' : undefined}
              aria-label="QR Absen E-TAMVESTA"
              className={`w-14 h-14 sm:w-15 sm:h-15 rounded-full flex items-center justify-center ring-4 ring-white transition-all duration-200 active:scale-95 cursor-pointer relative ${
                isQrActive
                  ? 'bg-gradient-to-tr from-[#082B55] via-[#0D47A1] to-[#2196F3] text-white shadow-[0_10px_24px_rgba(13,71,161,0.45)] scale-105'
                  : 'bg-gradient-to-tr from-[#0D47A1] to-[#2196F3] hover:from-[#082B55] hover:to-[#1976D2] text-white shadow-[0_8px_20px_rgba(33,150,243,0.4)] hover:scale-105'
              }`}
            >
              <QrCode className="w-6 h-6 sm:w-7 sm:h-7" />
              {isQuizActive && !isQrActive && (
                <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white rounded-full p-0.5 shadow-xs">
                  <Lock className="w-2.5 h-2.5" />
                </span>
              )}
            </button>
            <span
              className={`text-[10px] sm:text-[11px] tracking-tight mt-1 whitespace-nowrap ${
                isQrActive ? 'text-[#0D47A1] font-extrabold' : 'text-[#082B55] font-bold'
              }`}
            >
              QR Absen
            </span>
          </div>

          {/* Right half: 4. Laporan */}
          <div className="flex-1 flex justify-center">
            <div className="w-full max-w-[110px]">
              {renderStdBtn('laporan', 'Laporan', FileText)}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
};

export const DesktopSidebarNav: React.FC<NavProps> = ({
  activeTab,
  onTabChange,
  isQuizActive = false,
  user,
}) => {
  return (
    <aside
      aria-label="Navigasi Desktop TAMVESTA"
      className="hidden lg:flex flex-col justify-between w-64 shrink-0 bg-white rounded-3xl border border-[#E3F2FD] shadow-[0_8px_28px_rgba(13,71,161,0.06)] p-4 sticky top-20 h-[calc(100vh-6.25rem)]"
    >
      <div className="space-y-4">
        <div className="px-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#2196F3]">
            Menu Utama
          </p>
        </div>

        <nav className="space-y-1.5">
          {MAIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-sm transition-all cursor-pointer group ${
                  isActive
                    ? 'bg-[#E3F2FD] text-[#0D47A1] font-extrabold shadow-xs border border-[#64B5F6]/50'
                    : 'text-[#082B55]/80 hover:bg-[#E3F2FD]/50 hover:text-[#0D47A1] font-semibold border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                      isActive ? 'bg-[#0D47A1] text-white shadow-sm' : 'bg-[#E3F2FD]/70 text-[#0D47A1] group-hover:bg-[#E3F2FD]'
                    }`}
                  >
                    <Icon className="w-4.5 h-4.5" />
                  </span>
                  <span>{item.label}</span>
                </span>
                {isQuizActive && !isActive && <Lock className="w-3.5 h-3.5 text-rose-500" />}
              </button>
            );
          })}
        </nav>
      </div>

      {user && (
        <button
          type="button"
          onClick={() => onTabChange('profil')}
          className="w-full p-3 rounded-2xl bg-[#E3F2FD]/55 hover:bg-[#E3F2FD] border border-[#64B5F6]/30 flex items-center gap-3 text-left transition cursor-pointer"
        >
          <img
            src={
              user.avatarUrl ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name || 'U')}&backgroundColor=0D47A1`
            }
            alt={user.name}
            className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-xs shrink-0 bg-white"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-extrabold text-[#082B55] flex items-center gap-1 truncate">
              <span className="truncate">{user.name}</span>
              <UserBadges user={user} size="xs" />
            </p>
            <p className="text-[11px] font-medium text-[#0D47A1]/80 truncate">
              @{user.username} • {user.kelas || user.jabatan || user.role.toUpperCase()}
            </p>
          </div>
        </button>
      )}
    </aside>
  );
};

export const MainBottomNav = StudentBottomNav;
