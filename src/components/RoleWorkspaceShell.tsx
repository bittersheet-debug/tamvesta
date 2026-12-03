import React, { useState } from 'react';
import { LogOut, User as UserIcon, X, QrCode, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { ProfilePage } from '../pages/profile/ProfilePage.tsx';
import { UserBadges } from './VerifiedBadge.tsx';

interface RoleWorkspaceShellProps {
  roleBadge: string;
  roleTitle: string;
  showScannerButton?: boolean;
  onOpenScanner?: () => void;
  children: React.ReactNode;
}

export const RoleWorkspaceShell: React.FC<RoleWorkspaceShellProps> = ({
  roleBadge,
  roleTitle,
  showScannerButton = false,
  onOpenScanner,
  children,
}) => {
  const { user, logout } = useAuth();
  const [showProfileModal, setShowProfileModal] = useState(false);

  return (
    <div className="min-h-screen bg-[#F4F8FF] text-[#082B55]">
      {/* Role Quick Action Bar (konsisten dengan tema Biru Muda & Putih TAMVESTA) */}
      <div className="bg-white border-b border-[#E3F2FD] px-4 sm:px-6 py-2.5 shadow-[0_2px_10px_rgba(13,71,161,0.04)]">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-full bg-[#E3F2FD] text-[#0D47A1] border border-[#64B5F6]/50 text-[10px] font-black uppercase tracking-wider shrink-0">
              {roleBadge}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <p className="text-xs sm:text-sm font-black text-[#082B55] truncate">
                  {user?.name || roleTitle}
                </p>
                <UserBadges user={user} size="xs" />
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                @{user?.username} • {user?.jabatan || roleTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {showScannerButton && onOpenScanner && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="px-3 py-1.5 rounded-xl bg-[#2196F3] hover:bg-[#1976D2] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Scanner QR</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="px-3 py-1.5 rounded-xl bg-[#E3F2FD] hover:bg-[#64B5F6]/30 text-[#0D47A1] text-xs font-bold flex items-center gap-1.5 border border-[#64B5F6]/40 transition cursor-pointer"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>Profil & Akun</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 border border-rose-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Role Utama */}
      <div className="page-transition-enter">{children}</div>

      {/* Modal Pengaturan Profil & Akun untuk Role Khusus */}
      {showProfileModal && (
        <div className="fixed inset-0 z-[95] bg-[#082B55]/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex justify-center items-start">
          <div className="bg-[#F4F8FF] rounded-3xl max-w-4xl w-full shadow-2xl border border-[#E3F2FD] overflow-hidden my-4">
            <div className="bg-white border-b border-[#E3F2FD] px-5 py-3.5 flex items-center justify-between sticky top-0 z-10">
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D47A1] hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Kembali ke Dashboard
              </button>
              <span className="text-xs font-black text-[#082B55]">Pengaturan Profil & Keamanan</span>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="p-1.5 rounded-full hover:bg-[#E3F2FD] text-[#0D47A1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <ProfilePage defaultTab="settings" onBack={() => setShowProfileModal(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
