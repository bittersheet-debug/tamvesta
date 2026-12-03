import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { MusicPlayerProvider } from './context/MusicPlayerContext.tsx';
import { Login } from './pages/Login.tsx';
import { Navbar } from './components/Navbar.tsx';
import { OfflineStatusBanner } from './components/OfflineStatusBanner.tsx';
import { RoleWorkspaceShell } from './components/RoleWorkspaceShell.tsx';
import { StudentDashboard } from './pages/student/StudentDashboard.tsx';
import { AdminDashboard } from './pages/admin/AdminDashboard.tsx';
import { AdministrasiDashboard } from './pages/administrasi/AdministrasiDashboard.tsx';
import { TeacherDashboard } from './pages/teacher/TeacherDashboard.tsx';
import { PrincipalDashboard } from './pages/principal/PrincipalDashboard.tsx';
import { SatpamDashboard } from './pages/satpam/SatpamDashboard.tsx';
import { OsisDashboard } from './pages/osis/OsisDashboard.tsx';
import { SupportHelpdeskPanel } from './pages/support/SupportHelpdeskPanel.tsx';
import { ScannerPage } from './pages/attendance/ScannerPage.tsx';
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
                  localStorage.removeItem('tamvesta_refresh_token');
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
    justLoggedIn,
    acknowledgeLoginAnimation,
  } = useAuth();
  const [loginPrefillUsername] = useState<string>('');
  const [showRoleScanner, setShowRoleScanner] = useState(false);

  React.useEffect(() => {
    const stopSync = startNotificationSync();
    return () => stopSync();
  }, []);

  React.useEffect(() => {
    setShowRoleScanner(false);
  }, [user?.id]);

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
        <p className="text-xs text-[#64B5F6] mt-2">Memuat sesi TAMVESTA...</p>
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

  // ScratchBook Style Login Success Transition (hanya berjalan pada login baru yang valid)
  if (justLoggedIn) {
    return (
      <WelcomeAnimation
        name={user.name || 'Pengguna TAMVESTA'}
        username={user.username}
        onFinish={() => {
          acknowledgeLoginAnimation();
        }}
      />
    );
  }

  const userRole = (user.role || 'siswa').toLowerCase();

  const renderRoleContent = () => {
    if (showRoleScanner) {
      return <ScannerPage onBackToDashboard={() => setShowRoleScanner(false)} />;
    }

    // 1. Role Admin Sekolah -> Dashboard Admin Sekolah (+ Security Center)
    if (userRole === 'admin') {
      return (
        <RoleWorkspaceShell
          roleBadge="ADMIN SEKOLAH"
          roleTitle="Administrator Sekolah TAMVESTA"
          showScannerButton={true}
          onOpenScanner={() => setShowRoleScanner(true)}
        >
          <AdminDashboard onOpenScanner={() => setShowRoleScanner(true)} />
        </RoleWorkspaceShell>
      );
    }

    // 2. Role Administrasi / Tata Usaha -> Langsung ke Dashboard Administrasi lengkap (10 menu)
    if (userRole === 'administrasi' || userRole === 'tata_usaha') {
      return <AdministrasiDashboard />;
    }

    // 3. Role Guru -> Langsung ke Dashboard Guru
    if (userRole === 'guru') {
      return (
        <RoleWorkspaceShell
          roleBadge="GURU PENGAJAR"
          roleTitle="Dashboard Guru TAMVESTA"
          showScannerButton={true}
          onOpenScanner={() => setShowRoleScanner(true)}
        >
          <div className="max-w-7xl mx-auto p-3 sm:p-6">
            <TeacherDashboard onOpenScanner={() => setShowRoleScanner(true)} />
          </div>
        </RoleWorkspaceShell>
      );
    }

    // 4. Role Khusus Tambahan (Kepala Sekolah, OSIS, Support, Satpam, Panitia)
    if (userRole === 'kepala_sekolah') {
      return (
        <RoleWorkspaceShell
          roleBadge="KEPALA SEKOLAH"
          roleTitle="Dashboard Pimpinan Sekolah"
          showScannerButton={true}
          onOpenScanner={() => setShowRoleScanner(true)}
        >
          <div className="max-w-7xl mx-auto p-3 sm:p-6">
            <PrincipalDashboard onOpenScanner={() => setShowRoleScanner(true)} />
          </div>
        </RoleWorkspaceShell>
      );
    }

    if (userRole === 'osis') {
      return (
        <RoleWorkspaceShell
          roleBadge="OSIS TAMANSISWA"
          roleTitle="Portal OSIS TAMVESTA"
          showScannerButton={true}
          onOpenScanner={() => setShowRoleScanner(true)}
        >
          <div className="max-w-7xl mx-auto p-3 sm:p-6">
            <OsisDashboard />
          </div>
        </RoleWorkspaceShell>
      );
    }

    if (userRole === 'support') {
      return (
        <RoleWorkspaceShell roleBadge="SUPPORT HELPDESK" roleTitle="Support Bantuan Akun">
          <div className="max-w-7xl mx-auto p-3 sm:p-6">
            <SupportHelpdeskPanel onOpenFeed={() => {}} />
          </div>
        </RoleWorkspaceShell>
      );
    }

    if (userRole === 'satpam') {
      return (
        <RoleWorkspaceShell roleBadge="SATPAM SEKOLAH" roleTitle="Portal Keamanan Sekolah">
          <div className="max-w-7xl mx-auto p-3 sm:p-6">
            <SatpamDashboard />
          </div>
        </RoleWorkspaceShell>
      );
    }

    if (userRole === 'panitia') {
      return (
        <RoleWorkspaceShell roleBadge="PANITIA QR" roleTitle="Scanner Absensi Sekolah">
          <ScannerPage onBackToDashboard={() => setShowRoleScanner(false)} />
        </RoleWorkspaceShell>
      );
    }

    // 5. Role Siswa -> Dashboard Siswa (Beranda Sosial, E-TAMVESTA, Profil/TSID, Laporan)
    return <StudentDashboard renderScanner={({ onBack }) => <ScannerPage onBackToDashboard={onBack} />} />;
  };

  return (
    <div className="min-h-screen bg-[#F4F8FF] text-[#082B55] flex flex-col">
      {/* Minimalist Top Brand Header (Logo + TAMVESTA + Perguruan Tamansiswa Batam) */}
      <Navbar />

      {/* Offline / Reconnect Status Strip */}
      <OfflineStatusBanner />

      {/* Role-Separated Dashboard Workspace */}
      <main className="flex-1">
        <ErrorBoundary>{renderRoleContent()}</ErrorBoundary>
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
