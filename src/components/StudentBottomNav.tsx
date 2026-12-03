import React from 'react';
import { Home, LayoutGrid, User as UserIcon, FileText, Lock } from 'lucide-react';
import type { User } from '../types/index.ts';
import { UserBadges } from './VerifiedBadge.tsx';

export type MainNavTab = 'beranda' | 'e_tamvesta' | 'profil' | 'laporan';

// Kept for backwards compatibility where imported
export type StudentNavTab = MainNavTab | string;

export const MAIN_NAV_ITEMS: {
  id: MainNavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'e_tamvesta', label: 'E-TAMVESTA', icon: LayoutGrid },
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
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E3F2FD] shadow-[0_-6px_24px_rgba(13,71,161,0.08)] pt-2 pb-4 px-3 min-h-[68px]"
      style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom, 16px))' }}
    >
      <div className="max-w-lg mx-auto flex items-center justify-around gap-1">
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
                <span className="absolute -top-2 w-10 h-1 bg-gradient-to-r from-[#2196F3] to-[#0D47A1] rounded-full shadow-xs" />
              )}

              <div
                className={`w-12 h-8 flex items-center justify-center rounded-2xl transition-all relative ${
                  isActive
                    ? 'bg-[#E3F2FD] text-[#0D47A1] scale-105 shadow-xs'
                    : 'text-[#0D47A1]/75 group-hover:bg-[#E3F2FD]/60 group-hover:text-[#0D47A1]'
                }`}
              >
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'stroke-[2.5]' : 'stroke-[2]'}`} />
                {isQuizActive && !isActive && (
                  <span className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 shadow-xs">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>

              <span
                className={`text-[11px] tracking-tight mt-1 truncate ${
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
