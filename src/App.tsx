import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { MusicPlayerProvider } from './context/MusicPlayerContext.tsx';
import { Login } from './pages/Login.tsx';
import { Navbar } from './components/Navbar.tsx';
import { OfflineStatusBanner } from './components/OfflineStatusBanner.tsx';
import { StudentDashboard } from './pages/student/StudentDashboard.tsx';
import { AdminDashboard } from './pages/admin/AdminDashboard.tsx';
import { TeacherDashboard } from './pages/teacher/TeacherDashboard.tsx';
import { PrincipalDashboard } from './pages/principal/PrincipalDashboard.tsx';
import { TuDashboard } from './pages/tu/TuDashboard.tsx';
import { SatpamDashboard } from './pages/satpam/SatpamDashboard.tsx';
import { OsisDashboard } from './pages/osis/OsisDashboard.tsx';
import { SupportHelpdeskPanel } from './pages/support/SupportHelpdeskPanel.tsx';
import { ScannerPage } from './pages/attendance/ScannerPage.tsx';
import { PasswordChangeModal } from './components/PasswordChangeModal.tsx';
import { WelcomeAnimation } from './components/WelcomeAnimation.tsx';
import { AppPermissionModal } from './components/AppPermissionModal.tsx';
import { InAppNotificationBanner } from './components/InAppNotificationBanner.tsx';
import { startNotificationSync } from './lib/notificationService.ts';
import { School } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Unhandled UI Exception caught by ErrorBoundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#082B55] flex flex-col items-center justify-center p-6 text-center text-white">
          <div className="w-16 h-16 rounded-2xl bg-[#2196F3]/20 text-[#64B5F6] flex items-center justify-center mb-4 border border-[#64B5F6]/35">
            <School className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-white">Terjadi Kendala Memuat Tampilan</h2>
          <p className="text-xs text-[#E3F2FD]/80 mt-2 max-w-sm">
            {this.state.error?.message || 'Sistem mendeteksi kendala pada antarmuka pengguna.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => {
                try {
                  sessionStorage.clear();
                } catch (_) {}
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-[#2196F3] hover:bg-[#1976D2] text-white rounded-xl text-xs font-bold shadow-lg"
            >
              Muat Ulang Halaman
            </button>
            <button
              onClick={() => {
                try {
                  localStorage.removeItem('tamvesta_auth_token');
                  sessionStorage.clear();
                } catch (_) {}
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs font-bold"
            >
              Kembali ke Login
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const {
    user,
    loading,
    mustChangePassword,
    justLoggedIn,
    acknowledgeLoginAnimation,
    idleWarningSeconds,
    extendSession,
    logout,
  } = useAuth();
  const [loginPrefillUsername] = useState<string>('');

  React.useEffect(() => {
    const stopSync = startNotificationSync();
    return () => stopSync();
  }, []);

  if (loading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-4 text-white"
        style={{
          background: 'linear-gradient(155deg, #082B55 0%, #0D47A1 55%, #2196F3 100%)',
        }}
      >
        <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/30 flex items-center justify-center text-white shadow-xl animate-bounce">
          <School className="w-8 h-8 text-[#E3F2FD]" />
        </div>
        <h2 className="text-xl font-black text-white mt-4 tracking-tight">TAMVESTA</h2>
        <p className="text-xs text-[#E3F2FD] font-semibold">Perguruan Tamansiswa Batam</p>
        <p className="text-xs text-[#64B5F6] mt-2">Memuat sistem TAMVESTA...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Login initialUsername={loginPrefillUsername} />
        <AppPermissionModal />
        <InAppNotificationBanner />
      </>
    );
  }

  // ScratchBook Style Login Success Transition (runs strictly on successful authentication)
  if (justLoggedIn) {
    return (
      <WelcomeAnimation
        name={user.name || 'Pengguna TAMVESTA'}
        username={user.username}
        onFinish={() => {
          acknowledgeLoginAnimation();
          try {
            window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: 'beranda' }));
          } catch (_) {}
        }}
      />
    );
  }

  const userRole = (user.role || 'siswa').toLowerCase();

  const rolePortalLabelMap: Record<string, string> = {
    admin: 'Admin & Security Center',
    guru: 'Portal Guru Pengampu',
    osis: 'Portal OSIS',
    support: 'Portal Support & Helpdesk',
    kepala_sekolah: 'Dashboard Kepala Sekolah',
    tata_usaha: 'Portal Tata Usaha',
    satpam: 'Pos Satpam Sekolah',
    panitia: 'Scanner Panitia OSIS',
  };

  const renderRolePortal =
    userRole === 'siswa'
      ? undefined
      : ({ onOpenScanner, onBackHome }: { onOpenScanner: () => void; onBackHome: () => void }) => {
          if (userRole === 'admin') return <AdminDashboard onOpenScanner={onOpenScanner} />;
          if (userRole === 'guru') return <TeacherDashboard onOpenScanner={onOpenScanner} />;
          if (userRole === 'osis') return <OsisDashboard />;
          if (userRole === 'support') return <SupportHelpdeskPanel onOpenFeed={onBackHome} />;
          if (userRole === 'tata_usaha') return <TuDashboard />;
          if (userRole === 'kepala_sekolah') return <PrincipalDashboard onOpenScanner={onOpenScanner} />;
          if (userRole === 'satpam') return <SatpamDashboard />;
          if (userRole === 'panitia') return <ScannerPage onBackToDashboard={onBackHome} />;
          return null;
        };

  return (
    <div className="min-h-screen bg-[#F4F8FF] text-[#082B55] flex flex-col">
      {/* Minimalist Top Brand Header (Logo + TAMVESTA + Perguruan Tamansiswa Batam only) */}
      <Navbar
        onNavigate={(tab) => {
          try {
            window.dispatchEvent(new CustomEvent('tamvesta_navigate', { detail: tab }));
          } catch (_) {}
        }}
      />

      {/* Offline / Reconnect Status Strip */}
      <OfflineStatusBanner />

      {/* Idle Session Auto-Logout Warning */}
      {idleWarningSeconds !== null && idleWarningSeconds > 0 && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-[90] max-w-sm bg-[#082B55] text-white border border-[#64B5F6]/50 rounded-2xl p-4 shadow-2xl flex items-center justify-between gap-3 animate-in fade-in duration-200">
          <div className="text-xs leading-snug">
            <p className="font-black text-[#64B5F6]">Peringatan Logout Otomatis</p>
            <p className="text-[#E3F2FD] mt-0.5">
              Tidak ada aktivitas. Sesi berakhir dalam{' '}
              <span className="font-mono font-bold text-white">{idleWarningSeconds}d</span>.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={extendSession}
              className="px-3 py-1.5 rounded-xl bg-[#2196F3] hover:bg-[#64B5F6] text-white font-black text-xs transition cursor-pointer"
            >
              Tetap Masuk
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      )}

      {/* Mandatory Password Change Gate for First Login */}
      {mustChangePassword && <PasswordChangeModal isOpen={true} isMandatory={true} />}

      {/* Unified 4-Menu Platform Shell */}
      <main className="flex-1">
        <ErrorBoundary>
          <StudentDashboard
            rolePortalLabel={rolePortalLabelMap[userRole]}
            renderRolePortal={renderRolePortal}
            renderScanner={({ onBack }) => <ScannerPage onBackToDashboard={onBack} />}
          />
        </ErrorBoundary>
      </main>

      <AppPermissionModal />
      <InAppNotificationBanner />
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <MusicPlayerProvider>
          <AppContent />
        </MusicPlayerProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
