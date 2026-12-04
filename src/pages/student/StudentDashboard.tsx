import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, CreditCard } from 'lucide-react';
import {
  StudentBottomNav,
  DesktopSidebarNav,
  ETamvestaBottomNav,
  type MainNavTab,
  type ETamvestaBottomTab,
} from '../../components/StudentBottomNav.tsx';
import { StudentFeedPage } from './StudentFeedPage.tsx';
import { ETamvestaPage } from './ETamvestaPage.tsx';
import { ETamvestaLearningPage } from './ETamvestaLearningPage.tsx';
import { ETamvestaReportsPage } from './ETamvestaReportsPage.tsx';
import { StudentArticlesPage } from './StudentArticlesPage.tsx';
import { QuizPage } from './QuizPage.tsx';
import { ArchiveNotesPage } from './ArchiveNotesPage.tsx';
import { StudentQrPage } from './StudentQrPage.tsx';
import { ProfilePage } from '../profile/ProfilePage.tsx';
import { PresencePage } from '../presence/PresencePage.tsx';
import { AnnouncementsPage } from './AnnouncementsPage.tsx';
import { SubjectsPage } from './SubjectsPage.tsx';
import { GamesPage } from '../games/GamesPage.tsx';
import { TamvestaMusicPage } from '../music/TamvestaMusicPage.tsx';
import { MiniMusicPlayerBar } from '../../components/MiniMusicPlayerBar.tsx';
import { DirectMessagesPage } from '../dm/DirectMessagesPage.tsx';
import { ReportsHubPage } from '../reports/ReportsHubPage.tsx';
import { StudentContactModal } from '../../components/StudentContactModal.tsx';
import { TsidCard } from '../../components/TsidCard.tsx';
import { playQuizExitAlertSound } from '../../lib/audio.ts';
import { useAuth } from '../../context/AuthContext.tsx';

export type StudentViewTab =
  | MainNavTab
  | 'e_learning'
  | 'e_laporan'
  | 'tsid_card'
  | 'articles'
  | 'announcements'
  | 'subjects'
  | 'games'
  | 'music'
  | 'dm'
  | 'quiz'
  | 'archive'
  | 'qr'
  | 'role_portal'
  | 'scanner';

const E_TAMVESTA_TABS = new Set<StudentViewTab>([
  'e_tamvesta',
  'e_learning',
  'e_laporan',
  'tsid_card',
  'subjects',
  'articles',
  'quiz',
  'archive',
  'announcements',
  'music',
  'qr',
]);

interface StudentDashboardProps {
  renderRolePortal?: (opts: { onOpenScanner: () => void; onBackHome: () => void }) => React.ReactNode;
  renderScanner?: (opts: { onBack: () => void }) => React.ReactNode;
  rolePortalLabel?: string;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  renderRolePortal,
  renderScanner,
  rolePortalLabel,
}) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<StudentViewTab>('beranda');
  const [profileDefaultTab, setProfileDefaultTab] = useState<'feed' | 'tsid' | 'settings'>('feed');
  const [isQuizActive, setIsQuizActive] = useState<boolean>(false);
  const [quizWarningNotice, setQuizWarningNotice] = useState<string | null>(null);

  const [showContactModal, setShowContactModal] = useState<boolean>(() => {
    if (user?.role === 'siswa') {
      const hasPhone = Boolean(user.phone && user.phone.trim().length >= 9);
      const hasEmail = Boolean(user.email && user.email.includes('@'));
      return !hasPhone || !hasEmail;
    }
    return false;
  });

  const isInsideETamvesta = E_TAMVESTA_TABS.has(activeTab);

  const activeMainNav: MainNavTab = (() => {
    if (activeTab === 'beranda') return 'beranda';
    if (activeTab === 'presence') return 'presence';
    if (activeTab === 'profil') return 'profil';
    if (activeTab === 'laporan') return 'laporan';
    return 'e_tamvesta';
  })();

  const activeETamvestaNav: ETamvestaBottomTab = (() => {
    if (activeTab === 'qr') return 'qr_absen';
    if (activeTab === 'e_laporan') return 'laporan';
    if (
      activeTab === 'e_learning' ||
      activeTab === 'subjects' ||
      activeTab === 'articles' ||
      activeTab === 'quiz' ||
      activeTab === 'archive' ||
      activeTab === 'announcements' ||
      activeTab === 'music'
    ) {
      return 'pembelajaran';
    }
    return 'beranda';
  })();

  const blockIfQuizLocked = () => {
    if (!isQuizActive) return false;
    playQuizExitAlertSound();
    setQuizWarningNotice(
      'PERINGATAN UJIAN: Anda sedang mengerjakan kuis aktif! Dilarang keluar atau berpindah halaman sebelum kuis selesai dikerjakan.'
    );
    setTimeout(() => setQuizWarningNotice(null), 4500);
    return true;
  };

  React.useEffect(() => {
    const handleNavEvent = (e: any) => {
      const tab = e.detail;
      if (tab === 'home' || tab === 'beranda') {
        setActiveTab('beranda');
      } else if (tab === 'e_tamvesta' || tab === 'dashboard') {
        setActiveTab('e_tamvesta');
      } else if (tab === 'presence') {
        setActiveTab('presence');
      } else if (tab === 'profil' || tab === 'profile') {
        setProfileDefaultTab('feed');
        setActiveTab('profil');
      } else if (tab === 'laporan' || tab === 'reports' || tab === 'lost_found') {
        setActiveTab('laporan');
      } else if (tab === 'e_laporan') {
        setActiveTab('e_laporan');
      } else if (tab === 'permainan' || tab === 'games') {
        setActiveTab('games');
      } else if (tab === 'music' || tab === 'musik') {
        setActiveTab('music');
      } else if (tab === 'qr') {
        setActiveTab('qr');
      } else if (tab === 'tsid' || tab === 'tsid_card') {
        setActiveTab('tsid_card');
      } else if (tab === 'mapel' || tab === 'subjects' || tab === 'e_learning') {
        setActiveTab(tab === 'e_learning' ? 'e_learning' : 'subjects');
      } else if (tab === 'pengumuman' || tab === 'announcements') {
        setActiveTab('announcements');
      } else if (tab === 'quiz') {
        setActiveTab('quiz');
      } else if (tab === 'archive' || tab === 'arsip') {
        setActiveTab('archive');
      } else if (tab === 'dm' || tab === 'pesan') {
        setActiveTab('dm');
      } else if (tab === 'articles' || tab === 'artikel') {
        setActiveTab('articles');
      } else if (tab === 'scanner') {
        setActiveTab('scanner');
      } else if (tab === 'role_portal') {
        setActiveTab('role_portal');
      }
    };
    window.addEventListener('tamvesta_navigate', handleNavEvent);
    return () => window.removeEventListener('tamvesta_navigate', handleNavEvent);
  }, []);

  const handleMainTabChange = (tab: MainNavTab) => {
    if (blockIfQuizLocked()) return;
    if (tab === 'profil') {
      setProfileDefaultTab('feed');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleETamvestaNavChange = (tab: ETamvestaBottomTab) => {
    if (blockIfQuizLocked()) return;
    if (tab === 'beranda') setActiveTab('e_tamvesta');
    else if (tab === 'pembelajaran') setActiveTab('e_learning');
    else if (tab === 'qr_absen') setActiveTab('qr');
    else if (tab === 'laporan') setActiveTab('e_laporan');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const userRole = (user?.role || 'siswa').toLowerCase();
  const hasRolePortal = Boolean(renderRolePortal && userRole !== 'siswa');
  const openRolePortal = hasRolePortal ? () => setActiveTab('role_portal') : undefined;
  const openScanner = renderScanner ? () => setActiveTab('scanner') : undefined;

  const isFullscreenInteractive = activeTab === 'games' || activeTab === 'dm';

  return (
    <div className={`min-h-[calc(100vh-4rem)] bg-[#F4F8FF] text-[#082B55] flex flex-col relative ${activeTab === 'dm' ? 'h-[calc(100dvh-4rem)] overflow-hidden' : ''}`}>
      {/* Quiz Exit Attempt Alert Banner */}
      {quizWarningNotice && (
        <div className="fixed top-4 left-4 right-4 z-50 p-4 bg-rose-600 text-white rounded-2xl shadow-2xl flex items-center gap-3 border-2 border-rose-300 animate-bounce">
          <AlertTriangle className="w-6 h-6 shrink-0 text-amber-300" />
          <span className="text-xs sm:text-sm font-black leading-snug">{quizWarningNotice}</span>
        </div>
      )}

      {/* Modal Kontak Informasi Siswa (Nomor HP & Gmail saat pertama login) */}
      <StudentContactModal
        isOpen={showContactModal}
        onClose={() => setShowContactModal(false)}
      />

      {/* Unified Layout: Main Desktop Sidebar only shown OUTSIDE E-TAMVESTA (no double navigation) */}
      <div className="flex-1 w-full max-w-7xl mx-auto flex gap-6 lg:px-6 lg:pt-4 min-h-0">
        {!isFullscreenInteractive && !isInsideETamvesta && (
          <DesktopSidebarNav
            activeTab={activeMainNav}
            onTabChange={handleMainTabChange}
            isQuizActive={isQuizActive}
            user={user}
          />
        )}

        <div className={`flex-1 min-w-0 ${isFullscreenInteractive ? 'flex flex-col overflow-hidden min-h-0' : 'pb-24 lg:pb-24'}`}>
          {activeTab === 'beranda' && (
            <StudentFeedPage
              onOpenAnnouncements={() => setActiveTab('announcements')}
              onOpenSubjects={() => setActiveTab('subjects')}
              onOpenQuiz={() => setActiveTab('quiz')}
              onOpenQr={() => setActiveTab('qr')}
              onOpenProfile={() => {
                setProfileDefaultTab('feed');
                setActiveTab('profil');
              }}
              onOpenArticles={() => setActiveTab('articles')}
              onOpenGames={() => setActiveTab('games')}
              onOpenMusic={() => setActiveTab('music')}
              onOpenDm={() => setActiveTab('dm')}
              onOpenReports={() => setActiveTab('laporan')}
              onOpenETamvesta={() => setActiveTab('e_tamvesta')}
              onOpenRolePortal={openRolePortal}
              onOpenScanner={openScanner}
              rolePortalLabel={rolePortalLabel}
            />
          )}

          {activeTab === 'presence' && <PresencePage />}

          {activeTab === 'e_tamvesta' && (
            <ETamvestaPage
              onExitETamvesta={() => {
                if (blockIfQuizLocked()) return;
                setActiveTab('beranda');
              }}
              onOpenAnnouncements={() => setActiveTab('announcements')}
              onOpenSubjects={() => setActiveTab('subjects')}
              onOpenGames={() => setActiveTab('games')}
              onOpenMusic={() => setActiveTab('music')}
              onOpenArticles={() => setActiveTab('articles')}
              onOpenReports={() => setActiveTab('e_laporan')}
              onOpenArchive={() => setActiveTab('archive')}
              onOpenQuiz={() => setActiveTab('quiz')}
              onOpenDm={() => setActiveTab('dm')}
              onOpenQr={() => setActiveTab('qr')}
              onOpenTsidCard={() => setActiveTab('tsid_card')}
              onOpenProfile={() => {
                setProfileDefaultTab('tsid');
                setActiveTab('profil');
              }}
              onOpenRolePortal={openRolePortal}
              onOpenScanner={openScanner}
              rolePortalLabel={rolePortalLabel}
            />
          )}

          {activeTab === 'e_learning' && (
            <ETamvestaLearningPage
              onBackHome={() => setActiveTab('e_tamvesta')}
              onOpenSubjects={() => setActiveTab('subjects')}
              onOpenQuiz={() => setActiveTab('quiz')}
              onOpenArticles={() => setActiveTab('articles')}
              onOpenArchive={() => setActiveTab('archive')}
              onOpenAnnouncements={() => setActiveTab('announcements')}
              onOpenMusic={() => setActiveTab('music')}
              onOpenGames={() => setActiveTab('games')}
            />
          )}

          {activeTab === 'e_laporan' && (
            <ETamvestaReportsPage onBackHome={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'tsid_card' && user && (
            <div className="max-w-2xl mx-auto px-3 sm:px-5 py-4 space-y-4 pb-28 sm:pb-32 page-transition-enter">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('e_tamvesta')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#E3F2FD] text-xs font-extrabold shadow-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
                  <span>Beranda E-TAMVESTA</span>
                </button>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[11px] font-extrabold">
                  <CreditCard className="w-3.5 h-3.5 text-[#2196F3]" /> Kartu Identitas TSID
                </span>
              </div>
              <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3F2FD] shadow-sm">
                <TsidCard student={user} />
              </div>
            </div>
          )}

          {activeTab === 'profil' && (
            <ProfilePage key={profileDefaultTab} defaultTab={profileDefaultTab} />
          )}

          {activeTab === 'laporan' && (
            <ReportsHubPage onOpenRolePortal={openRolePortal} />
          )}

          {activeTab === 'dm' && (
            <DirectMessagesPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'games' && (
            <GamesPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'music' && (
            <TamvestaMusicPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'articles' && (
            <StudentArticlesPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'quiz' && (
            <QuizPage
              onBackToDashboard={() => {
                setIsQuizActive(false);
                setActiveTab('e_tamvesta');
              }}
              onQuizActiveChange={(active) => setIsQuizActive(active)}
            />
          )}

          {activeTab === 'archive' && (
            <ArchiveNotesPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'qr' && (
            <StudentQrPage
              onBack={() => setActiveTab('e_tamvesta')}
              onOpenTsidCard={() => setActiveTab('tsid_card')}
            />
          )}

          {activeTab === 'announcements' && (
            <AnnouncementsPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'subjects' && (
            <SubjectsPage onBack={() => setActiveTab('e_tamvesta')} />
          )}

          {activeTab === 'scanner' && renderScanner && renderScanner({
            onBack: () => setActiveTab('beranda'),
          })}

          {activeTab === 'role_portal' && renderRolePortal && (
            <div className="space-y-3 page-transition-enter">
              <div className="px-3 sm:px-4 pt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('beranda')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#E3F2FD] text-xs font-extrabold shadow-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
                  <span>Kembali ke Beranda</span>
                </button>
              </div>
              {renderRolePortal({
                onOpenScanner: () => setActiveTab('scanner'),
                onBackHome: () => setActiveTab('beranda'),
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Navigation Switcher: Dedicated E-TAMVESTA Bottom Nav INSIDE E-TAMVESTA, Main Nav OUTSIDE E-TAMVESTA (Zero double bars) */}
      {!isFullscreenInteractive && (
        <>
          {activeTab !== 'music' && (
            <MiniMusicPlayerBar onOpenMusicPage={() => setActiveTab('music')} />
          )}
          {isInsideETamvesta ? (
            <ETamvestaBottomNav
              activeTab={activeETamvestaNav}
              onSelect={handleETamvestaNavChange}
              isQuizActive={isQuizActive}
            />
          ) : (
            <StudentBottomNav
              activeTab={activeMainNav}
              onTabChange={handleMainTabChange}
              isQuizActive={isQuizActive}
              user={user}
            />
          )}
        </>
      )}
    </div>
  );
};
