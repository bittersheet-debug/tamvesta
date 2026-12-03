import React, { useState, useEffect } from 'react';
import {
  Heart,
  MessageCircle,
  Share2,
  Plus,
  RefreshCw,
  QrCode,
  UserPlus,
  UserCheck,
  Sparkles,
  School,
  Clock,
  Send,
  MoreVertical,
  Trash2,
  Edit2,
  Image as ImageIcon,
  Video,
  Award,
  Bell,
  Megaphone,
  BookOpen,
  Calendar,
  Smartphone,
  Camera,
  CheckCircle2,
  GraduationCap,
  Maximize2,
  Gamepad2,
  Reply,
  X,
  Menu,
  LogOut,
  HelpCircle,
  ChevronRight,
  User,
  Pin,
  AlertCircle,
  ShieldAlert,
  Shield,
  FileText,
  Search,
  ChevronLeft,
  Music,
  Play,
  Pause,
  MapPin,
  Globe,
  Users,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal.tsx';
import { api } from '../../lib/api.ts';
import type { StudentPost, PostComment, Story, User as TamvestaUser } from '../../types/index.ts';
import { CreatePostModal } from '../../components/CreatePostModal.tsx';
import { UserProfileModal } from '../../components/UserProfileModal.tsx';
import { CreateStoryModal } from '../../components/CreateStoryModal.tsx';
import { StoryViewerModal } from '../../components/StoryViewerModal.tsx';
import { NotificationsModal } from '../../components/NotificationsModal.tsx';
import { ImageLightboxModal } from '../../components/ImageLightboxModal.tsx';
import { UserBadges, VerifiedBadge } from '../../components/VerifiedBadge.tsx';
import { DeviceSessionsModal } from '../../components/DeviceSessionsModal.tsx';
import { StudentScheduleModal } from '../../components/StudentScheduleModal.tsx';

interface StudentFeedPageProps {
  onOpenAnnouncements?: () => void;
  onOpenSubjects?: () => void;
  onOpenLibrary?: () => void;
  onOpenQuiz?: () => void;
  onOpenQr?: () => void;
  onOpenProfile?: () => void;
  onOpenArticles?: () => void;
  onOpenGames?: () => void;
  onOpenMusic?: () => void;
  onOpenDm?: () => void;
  onOpenReports?: () => void;
  onOpenETamvesta?: () => void;
  onOpenRolePortal?: () => void;
  onOpenScanner?: () => void;
  rolePortalLabel?: string;
}

export const StudentFeedPage: React.FC<StudentFeedPageProps> = ({
  onOpenAnnouncements,
  onOpenSubjects,
  onOpenQuiz,
  onOpenProfile,
  onOpenRolePortal,
  onOpenScanner,
  rolePortalLabel,
}) => {
  const { user, refreshUser, logout } = useAuth();
  const { showSuccess, showError } = useToast();
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [deletingPostLoading, setDeletingPostLoading] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const isSupportUser =
    user?.role === 'support' ||
    user?.isDeveloper ||
    user?.username?.toLowerCase() === 'tamvesta' ||
    user?.id === 'user_support_tamvesta';
  const [posts, setPosts] = useState<StudentPost[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [accountSearchResults, setAccountSearchResults] = useState<Partial<TamvestaUser>[]>([]);
  const [searchingAccounts, setSearchingAccounts] = useState(false);
  const [carouselIndices, setCarouselIndices] = useState<Record<string, number>>({});
  const [playingPostMusicId, setPlayingPostMusicId] = useState<string | null>(null);
  const postAudioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const q = accountSearchQuery.trim();
    if (!q) {
      setAccountSearchResults([]);
      return;
    }
    let cancelled = false;
    setSearchingAccounts(true);
    const timer = setTimeout(() => {
      api
        .searchUsers(q, 12)
        .then((res) => {
          if (!cancelled) setAccountSearchResults(res || []);
        })
        .catch(() => {
          if (!cancelled) setAccountSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingAccounts(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [accountSearchQuery]);

  useEffect(() => {
    return () => {
      postAudioRef.current?.pause();
    };
  }, []);

  const togglePostMusic = (post: StudentPost) => {
    if (!post.music?.audioUrl && !post.music?.youtubeVideoId) return;
    if (playingPostMusicId === post.id) {
      postAudioRef.current?.pause();
      setPlayingPostMusicId(null);
      return;
    }
    postAudioRef.current?.pause();
    if (post.music.youtubeVideoId) {
      setPlayingPostMusicId(post.id);
      return;
    }
    const audio = new Audio(post.music.audioUrl);
    const startSec = Math.max(0, Number(post.music.startSec || 0));
    const clipDur = Number(post.music.clipDurationSec || 0);
    const computedEnd = post.music.endSec && post.music.endSec > startSec
      ? Number(post.music.endSec)
      : (clipDur > 0 ? startSec + clipDur : 0);
    const totalDur = Number(post.music.trackDurationSec || 0);
    const hasTrimStop = computedEnd > startSec && (totalDur <= 0 || computedEnd < totalDur - 0.5);

    const applyStartSeek = () => {
      try {
        if (startSec > 0 && Number.isFinite(audio.duration) && startSec < audio.duration) {
          audio.currentTime = startSec;
        }
      } catch {}
    };

    if (audio.readyState >= 1) {
      applyStartSeek();
    } else if (startSec > 0) {
      audio.addEventListener('loadedmetadata', applyStartSeek, { once: true });
    }

    if (hasTrimStop) {
      audio.addEventListener('timeupdate', () => {
        if (audio.currentTime >= computedEnd) {
          audio.pause();
          setPlayingPostMusicId(null);
        }
      });
    }

    postAudioRef.current = audio;
    setPlayingPostMusicId(post.id);
    audio.onended = () => setPlayingPostMusicId(null);
    audio.play().catch(() => setPlayingPostMusicId(null));
  };
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<{
    type: 'pending' | 'success' | 'error';
    message: string;
  } | null>(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [unreadDmCount, setUnreadDmCount] = useState(0);

  // Moderasi Foto Profil Siswa State (Support / Admin)
  const [moderatingUser, setModeratingUser] = useState<{ id: string; name: string; username: string } | null>(null);
  const [moderationReason, setModerationReason] = useState('');
  const [isModerating, setIsModerating] = useState(false);

  // Modals & Menu
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);
  const [isMenuDropdownOpen, setIsMenuDropdownOpen] = useState(false);
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [isCreateStoryOpen, setIsCreateStoryOpen] = useState(false);
  const [isStoryViewerOpen, setIsStoryViewerOpen] = useState(false);
  const [selectedStoryIndex, setSelectedStoryIndex] = useState(0);
  const [selectedProfileUsername, setSelectedProfileUsername] = useState<string | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Post Editing state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState('');

  // Comment state
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [submittingComment, setSubmittingComment] = useState<Record<string, boolean>>({});
  const [replyingTo, setReplyingTo] = useState<
    Record<string, { commentId: string; authorName: string; authorUsername: string; authorId: string } | null>
  >({});

  // Lightbox Zoom Image state
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title?: string } | null>(null);

  const loadFeedData = async (silent = false) => {
    if (!silent && posts.length === 0) setLoading(true);
    try {
      const [fetchedPosts, fetchedStories, notifs, convs] = await Promise.all([
        api.getPosts(),
        api.getStories().catch(() => []),
        api.getNotifications().catch(() => []),
        api.getDMConversations().catch(() => []),
      ]);
      setPosts(fetchedPosts || []);
      setStories(fetchedStories || []);
      setUnreadNotifCount(notifs.filter((n: { isRead: boolean }) => !n.isRead).length);
      if (Array.isArray(convs)) {
        const totalUnread = convs.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        setUnreadDmCount(totalUnread);
      }
    } catch (err) {
      console.error('Failed to load feed data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFeedData();

    // Auto-refresh feed dan story periodik
    const interval = setInterval(() => {
      loadFeedData(true);
    }, 15000);

    const onFocus = () => loadFeedData(true);
    const onRealtimeSync = (e: any) => {
      const entity = e?.detail?.entity;
      if (!entity || ['posts', 'stories', 'notifications', 'dm', 'users', 'system'].includes(entity)) {
        if (entity === 'users' || entity === 'system') refreshUser();
        loadFeedData(true);
      }
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('tamvesta_realtime_sync', onRealtimeSync);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('tamvesta_admin_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'REFRESH_ALL' || event.data?.userId === user?.id) {
          refreshUser();
          loadFeedData(true);
        }
      };
    } catch (_) {}

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('tamvesta_realtime_sync', onRealtimeSync);
      try { channel?.close(); } catch (_) {}
    };
  }, [user?.id]);

  // 1. Refresh Terhubung ke Admin Dashboard via Backend
  const handleRefresh = async () => {
    if (refreshing) return; // Mencegah pencatatan berulang
    setRefreshing(true);
    setRefreshStatus({
      type: 'pending',
      message: 'Menghubungkan sinyal ke Admin Dashboard...',
    });

    try {
      const [signalRes] = await Promise.all([
        api.sendRefreshSignal({
          userName: user?.name,
          userKelas: user?.kelas,
        }),
        refreshUser(),
        loadFeedData(false),
      ]);

      // Tampilkan status berhasil hanya setelah backend mengonfirmasi penerimaan sinyal
      setRefreshStatus({
        type: 'success',
        message: signalRes?.message || 'Permintaan Refresh Berhasil Diterima Admin!',
      });

      // Siarkan ke channel admin untuk pembaruan instan jika di browser yang sama
      try {
        const syncChannel = new BroadcastChannel('tamvesta_admin_sync');
        syncChannel.postMessage({ type: 'REFRESH_SIGNAL_SENT', user: user?.username });
        syncChannel.close();
      } catch (_) {}

      setTimeout(() => {
        setRefreshStatus(null);
      }, 4000);
    } catch (err: any) {
      setRefreshStatus({
        type: 'error',
        message: err.message || 'Gagal mengirim sinyal ke Admin Dashboard. Coba lagi.',
      });
      setTimeout(() => {
        setRefreshStatus(null);
      }, 4000);
    } finally {
      setRefreshing(false);
    }
  };

  // 2. Konfirmasi Keluar Akun Siswa (Tanpa menghapus data)
  const handleConfirmLogout = () => {
    setShowLogoutConfirm(true);
  };

  // 3. Sematkan ke Profil / Lepas Sematan (Pinned Post)
  const handleTogglePinPost = async (postId: string) => {
    try {
      const res = await api.togglePinPost(postId);
      const isPinned = res?.post?.isPinned ?? (res as any)?.isPinned;
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, isPinned } : p))
      );
      await loadFeedData(true);
    } catch (err: any) {
      showError('Gagal Semat Postingan', err.message || 'Gagal mengubah status sematan postingan.');
    }
  };

  // 4. Moderasi Foto Profil Siswa oleh Akun Support / Admin
  const handleExecuteAvatarModeration = async () => {
    if (!moderatingUser) return;
    if (!moderationReason.trim()) {
      showError('Validasi Gagal', 'Mohon masukkan alasan moderasi foto profil.');
      return;
    }
    setIsModerating(true);
    try {
      await api.resetStudentAvatar(moderatingUser.id, moderationReason.trim());
      showSuccess('Foto Direset', `Foto profil ${moderatingUser.name} berhasil di-reset ke default TAMVESTA.`);
      setModeratingUser(null);
      setModerationReason('');
      await loadFeedData(true);
    } catch (err: any) {
      showError('Gagal Moderasi Foto', err.message || 'Gagal melakukan moderasi foto profil.');
    } finally {
      setIsModerating(false);
    }
  };

  const handleLike = async (postId: string) => {
    if (!user) return;
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id !== postId) return post;
        const alreadyLiked = post.likes.includes(user.id);
        const updatedLikes = alreadyLiked
          ? post.likes.filter((id) => id !== user.id)
          : [...post.likes, user.id];
        return { ...post, likes: updatedLikes };
      })
    );

    try {
      await api.toggleLikePost(postId);
    } catch (err) {
      console.error('Like action failed:', err);
      loadFeedData();
    }
  };

  const handleToggleFollow = async (authorId: string) => {
    if (!user || authorId === user.id) return;
    const isCurrentlyFollowing = followingIds.includes(authorId);
    setFollowingIds((prev) =>
      isCurrentlyFollowing ? prev.filter((id) => id !== authorId) : [...prev, authorId]
    );

    try {
      await api.toggleFollow(authorId);
    } catch (err) {
      console.error('Follow action failed:', err);
      setFollowingIds((prev) =>
        isCurrentlyFollowing ? [...prev, authorId] : prev.filter((id) => id !== authorId)
      );
    }
  };

  const handleToggleComments = (postId: string) => {
    setExpandedComments((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const handleSharePost = async (post: StudentPost) => {
    const shareText = `${post.authorName} (@${post.authorUsername}) di TAMVESTA:\n"${(post.caption || '').slice(0, 140)}"`;
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : 'https://tamvesta.vercel.app';
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: `Postingan ${post.authorName} • TAMVESTA`, text: shareText, url: shareUrl });
        showSuccess('Berhasil Dibagikan', 'Postingan telah dibagikan.');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showSuccess('Disalin ke Clipboard', 'Info postingan siap dibagikan.');
      }
    } catch (_) {}
  };

  const handleSendComment = async (postId: string) => {
    const text = commentInputs[postId]?.trim();
    if (!text || !user) return;

    const currentReply = replyingTo[postId];
    const replyData = currentReply
      ? {
          replyToCommentId: currentReply.commentId,
          replyToUsername: currentReply.authorUsername,
          replyToAuthorName: currentReply.authorName,
          replyToAuthorId: currentReply.authorId,
        }
      : undefined;

    setSubmittingComment((prev) => ({ ...prev, [postId]: true }));
    try {
      const newComment = await api.addComment(postId, text, replyData);
      setPosts((prev) =>
        prev.map((post) => {
          if (post.id !== postId) return post;
          return {
            ...post,
            comments: [...(post.comments || []), newComment],
          };
        })
      );
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setReplyingTo((prev) => ({ ...prev, [postId]: null }));
      setExpandedComments((prev) => ({ ...prev, [postId]: true }));
      try {
        window.dispatchEvent(new CustomEvent('tamvesta_refresh_notifications'));
      } catch (_) {}
    } catch (err: any) {
      showError('Gagal Komentar', err.message || 'Gagal mengirimkan komentar.');
    } finally {
      setSubmittingComment((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const handleDeletePost = (postId: string) => {
    setDeletingPostId(postId);
  };

  const confirmDeletePost = async () => {
    if (!deletingPostId) return;
    setDeletingPostLoading(true);
    try {
      await api.deletePost(deletingPostId);
      setPosts((prev) => prev.filter((p) => p.id !== deletingPostId));
      showSuccess('Postingan Dihapus', 'Postingan berhasil dihapus secara permanen.');
      setDeletingPostId(null);
    } catch (err: any) {
      showError('Gagal Menghapus', err.message || 'Gagal menghapus postingan.');
    } finally {
      setDeletingPostLoading(false);
    }
  };

  const handleStartEditPost = (post: StudentPost) => {
    setEditingPostId(post.id);
    setEditingCaption(post.caption);
  };

  const handleSaveEditPost = async (postId: string) => {
    if (!editingCaption.trim()) return;
    try {
      const updated = await api.updatePost(postId, editingCaption);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      setEditingPostId(null);
      showSuccess('Postingan Diperbarui', 'Caption berhasil disimpan.');
    } catch (err: any) {
      showError('Gagal Mengubah', err.message || 'Gagal mengubah postingan.');
    }
  };

  const handleDeleteStory = async (storyId: string) => {
    try {
      await api.deleteStory(storyId);
      setStories((prev) => prev.filter((s) => s.id !== storyId));
      showSuccess('Story Dihapus', 'Story berhasil dihapus permanen.');
    } catch (err: any) {
      showError('Gagal Menghapus Story', err.message || 'Gagal menghapus Story.');
    }
  };

  const formatRelativeTime = (isoString: string) => {
    try {
      const diffSecs = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
      if (diffSecs < 60) return 'Baru saja';
      const diffMins = Math.floor(diffSecs / 60);
      if (diffMins < 60) return `${diffMins}m lalu`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}j lalu`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}h lalu`;
    } catch {
      return 'Baru saja';
    }
  };

  // Group stories by author
  const myStories = stories.filter((s) => s.authorId === user?.id);

  const userRole = (user?.role || 'siswa').toLowerCase();
  const isStaffRole = userRole !== 'siswa';

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-5 space-y-4 pb-28 sm:pb-32 page-transition-enter">
      {/* ------------------------------------------------------------- */}
      {/* A. PENCARIAN AKUN (Paling Atas Konten Beranda) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl p-3 sm:p-3.5 border border-[#E3F2FD] shadow-[0_6px_22px_rgba(13,71,161,0.06)] space-y-2 relative">
        <div className="relative">
          <Search className="w-4.5 h-4.5 text-[#0D47A1]/70 absolute left-3.5 top-3" />
          <input
            type="text"
            value={accountSearchQuery}
            onChange={(e) => setAccountSearchQuery(e.target.value)}
            placeholder="Cari akun siswa atau guru..."
            className="w-full pl-11 pr-9 py-2.5 rounded-2xl border border-[#E3F2FD] bg-[#E3F2FD]/35 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2196F3]/30 focus:border-[#2196F3] text-xs sm:text-sm font-medium text-[#082B55] placeholder:text-[#0D47A1]/50 transition"
          />
          {accountSearchQuery && (
            <button
              type="button"
              onClick={() => {
                setAccountSearchQuery('');
                setAccountSearchResults([]);
              }}
              className="absolute right-3 top-2.5 p-0.5 rounded-full text-[#0D47A1]/60 hover:text-[#082B55]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {accountSearchQuery.trim() && (
          <div className="bg-white rounded-2xl border border-[#E3F2FD] divide-y divide-[#E3F2FD] max-h-68 overflow-y-auto shadow-lg">
            {searchingAccounts ? (
              <p className="p-3 text-xs text-[#0D47A1]/70 text-center font-medium">Mencari akun siswa & guru...</p>
            ) : accountSearchResults.length === 0 ? (
              <p className="p-3 text-xs text-slate-500 text-center">Akun tidak ditemukan.</p>
            ) : (
              accountSearchResults.map((acc) => (
                <button
                  key={acc.id || acc.username}
                  type="button"
                  onClick={() => {
                    if (acc.username) {
                      setSelectedProfileUsername(acc.username);
                      setAccountSearchQuery('');
                    }
                  }}
                  className="w-full flex items-center justify-between gap-3 p-2.5 hover:bg-[#E3F2FD]/60 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={
                        acc.avatarUrl ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(acc.name || 'U')}&backgroundColor=0D47A1`
                      }
                      alt={acc.name}
                      className="w-10 h-10 rounded-full object-cover border border-[#64B5F6]/50 shrink-0 bg-[#E3F2FD]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-[#082B55] flex items-center gap-1 truncate">
                        <span className="truncate">{acc.name}</span>
                        <UserBadges user={acc} size="xs" />
                      </p>
                      <p className="text-[11px] text-[#0D47A1]/75 truncate">
                        @{acc.username}
                        {acc.role ? ` • ${acc.role === 'guru' ? 'Guru' : acc.role === 'siswa' ? 'Siswa' : acc.role.toUpperCase()}` : ''}
                        {acc.kelas ? ` • ${acc.kelas}` : acc.jabatan ? ` • ${acc.jabatan}` : ''}
                        {acc.tsidNumber ? ` • ${acc.tsidNumber}` : ''}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#2196F3] shrink-0" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* B. WELCOME SECTION (Light Blue -> Deep Blue Gradient) */}
      {/* ------------------------------------------------------------- */}
      <div
        className="rounded-3xl p-4 sm:p-5 text-white shadow-[0_14px_34px_-10px_rgba(13,71,161,0.45)] relative overflow-hidden w-full"
        style={{
          background: 'linear-gradient(135deg, #2196F3 0%, #0D47A1 58%, #082B55 100%)',
        }}
      >
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#64B5F6]/20 blur-2xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-12 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onOpenProfile && onOpenProfile()}
              className="w-13 h-13 sm:w-15 sm:h-15 rounded-2xl overflow-hidden border-2 border-white/75 shadow-md shrink-0 bg-white/20 hover:scale-105 transition cursor-pointer"
              title="Buka Profil"
            >
              <img
                src={
                  user?.avatarUrl ||
                  `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'U')}&backgroundColor=0D47A1`
                }
                alt={user?.name || 'Pengguna TAMVESTA'}
                className="w-full h-full object-cover"
              />
            </button>

            <div className="space-y-0.5 min-w-0">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-sm text-[11px] font-bold text-[#E3F2FD] border border-white/20">
                Selamat Datang di TAMVESTA
              </span>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight truncate flex items-center gap-1.5">
                <span className="truncate">Hello!, {user?.name || 'Pengguna'}</span>
                <UserBadges user={user} size="sm" />
              </h1>
              <p className="text-xs text-[#E3F2FD]/90 flex items-center gap-1.5 truncate font-medium">
                <span className="truncate">@{user?.username}</span>
                <span>•</span>
                <span className="font-bold text-white truncate">
                  {user?.kelas || user?.jabatan || 'Perguruan Tamansiswa Batam'}
                </span>
              </p>
            </div>
          </div>

          {isStaffRole && onOpenRolePortal && (
            <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenRolePortal}
                className="px-3 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] text-[11px] font-extrabold shadow-md transition active:scale-95 cursor-pointer whitespace-nowrap"
              >
                {rolePortalLabel || 'Portal Manajemen'}
              </button>
              {['admin', 'guru', 'osis', 'kepala_sekolah', 'panitia'].includes(userRole) && onOpenScanner && (
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="px-3 py-2 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/30 text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Scanner</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* C. STORY BAR TAMVESTA (Horizontal Instagram Style) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl p-3 sm:p-4 border border-[#E3F2FD] shadow-[0_4px_20px_rgba(13,71,161,0.05)]">
        <div className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar">
          {/* Add Story Button / My Story */}
          <div className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group">
            <div
              onClick={() => {
                if (myStories.length > 0) {
                  setSelectedStoryIndex(stories.findIndex((s) => s.authorId === user?.id));
                  setIsStoryViewerOpen(true);
                } else {
                  setIsCreateStoryOpen(true);
                }
              }}
              className={`relative w-15 h-15 rounded-full p-0.5 ${
                myStories.length > 0
                  ? 'bg-gradient-to-tr from-[#64B5F6] via-[#2196F3] to-[#0D47A1] ring-2 ring-[#2196F3]/25'
                  : 'bg-[#E3F2FD]'
              }`}
            >
              <div className="w-full h-full rounded-full overflow-hidden bg-white p-0.5">
                <img
                  src={
                    user?.avatarUrl ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                      user?.name || 'Pengguna'
                    )}&backgroundColor=0D47A1`
                  }
                  alt={user?.name}
                  className="w-full h-full rounded-full object-cover group-hover:scale-105 transition"
                />
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsCreateStoryOpen(true);
                }}
                className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-[#2196F3] text-white flex items-center justify-center border-2 border-white shadow-xs hover:scale-110 transition"
                title="Tambah Story Baru"
              >
                <Plus className="w-3 h-3 stroke-[3]" />
              </button>
            </div>
            <span className="text-[10px] font-bold text-[#082B55] truncate max-w-[64px]">
              {myStories.length > 0 ? 'Story Anda' : 'Tambah Story'}
            </span>
          </div>

          {/* Friends' Stories */}
          {(() => {
            const seen = new Set<string>();
            const uniqueStories: Story[] = [];
            stories
              .filter((s) => s.authorId !== user?.id)
              .forEach((s) => {
                if (!seen.has(s.authorId)) {
                  seen.add(s.authorId);
                  uniqueStories.push(s);
                }
              });

            return uniqueStories.map((story) => (
              <div
                key={story.id}
                onClick={() => {
                  const actualIdx = stories.findIndex((s) => s.id === story.id);
                  setSelectedStoryIndex(actualIdx);
                  setIsStoryViewerOpen(true);
                }}
                className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
              >
                <div className="w-15 h-15 rounded-full p-0.5 bg-gradient-to-tr from-[#64B5F6] via-[#2196F3] to-[#0D47A1] shadow-xs">
                  <div className="w-full h-full rounded-full overflow-hidden bg-white p-0.5">
                    <img
                      src={
                        story.authorAvatar ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                          story.authorName
                        )}&backgroundColor=0D47A1`
                      }
                      alt={story.authorName}
                      className="w-full h-full rounded-full object-cover group-hover:scale-105 transition"
                    />
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-[#082B55]/85 truncate max-w-[64px]">
                  {story.authorName.split(' ')[0]}
                </span>
              </div>
            ));
          })()}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* D. CREATE POST COMPOSER + TWITTER/X FEED TIMELINE */}
      {/* ------------------------------------------------------------- */}
      {isSupportUser ? (
        <div className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-[#082B55] via-[#0D47A1] to-[#2196F3] text-white shadow-lg border border-[#64B5F6]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#E3F2FD]" />
            </div>
            <div>
              <h3 className="text-sm font-black">Siaran Resmi Support TAMVESTA</h3>
              <p className="text-xs text-[#E3F2FD]/85 mt-0.5">
                Publikasikan pengumuman keamanan & informasi ke timeline TAMVESTA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCreatePostOpen(true)}
            className="px-4 py-2.5 bg-white hover:bg-[#E3F2FD] text-[#0D47A1] rounded-2xl text-xs font-extrabold shadow flex items-center justify-center gap-1.5 transition shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Buat Postingan</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-3.5 border border-[#E3F2FD] shadow-[0_4px_18px_rgba(13,71,161,0.04)] flex items-center gap-3">
          <img
            src={
              user?.avatarUrl ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                user?.name || 'Pengguna'
              )}&backgroundColor=0D47A1`
            }
            alt={user?.name}
            className="w-10 h-10 rounded-full object-cover border border-[#64B5F6]/40 bg-[#E3F2FD]"
          />
          <button
            type="button"
            onClick={() => setIsCreatePostOpen(true)}
            className="flex-1 text-left px-4 py-2.5 rounded-2xl bg-[#E3F2FD]/45 hover:bg-[#E3F2FD] border border-[#E3F2FD] text-xs sm:text-sm text-[#0D47A1]/80 transition font-medium truncate cursor-pointer"
          >
            Apa yang ingin kamu bagikan di TAMVESTA hari ini?
          </button>
          <button
            type="button"
            onClick={() => setIsCreatePostOpen(true)}
            className="p-2.5 rounded-2xl bg-[#E3F2FD] text-[#0D47A1] hover:bg-[#64B5F6]/30 transition cursor-pointer"
            title="Tambah Foto atau Video"
          >
            <ImageIcon className="w-4.5 h-4.5" />
          </button>
        </div>
      )}

      {/* Feed Timeline Header & Refresh */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#2196F3] animate-pulse" />
          <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#082B55]">
            Linimasa TAMVESTA
          </h2>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 text-xs text-[#0D47A1] hover:bg-[#E3F2FD] font-bold transition disabled:opacity-50 bg-white px-3 py-1.5 rounded-xl border border-[#E3F2FD] shadow-xs cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#2196F3] ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Menyinkronkan...' : 'Segarkan'}</span>
        </button>
      </div>

      {/* Floating Twitter/X Style Compose Button */}
      <button
        type="button"
        onClick={() => setIsCreatePostOpen(true)}
        aria-label="Buat Postingan Baru"
        title="Buat Postingan Baru"
        className="fixed bottom-24 lg:bottom-8 right-4 sm:right-8 z-30 w-13 h-13 rounded-full bg-gradient-to-br from-[#2196F3] to-[#0D47A1] hover:from-[#1976D2] hover:to-[#082B55] text-white shadow-[0_12px_28px_rgba(13,71,161,0.4)] flex items-center justify-center active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* POST LIST */}
      {loading ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-[#E3F2FD] shadow-xs space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#2196F3] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-[#0D47A1]/70 font-medium">Memuat linimasa TAMVESTA...</p>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-dashed border-[#64B5F6]/60 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#E3F2FD] text-[#0D47A1] flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7 text-[#2196F3]" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#082B55]">Belum Ada Postingan</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              Jadilah yang pertama membagikan cerita belajar atau aktivitas sekolah di TAMVESTA!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsCreatePostOpen(true)}
            className="inline-flex items-center gap-1.5 px-4.5 py-2.5 bg-[#0D47A1] hover:bg-[#082B55] text-white rounded-xl text-sm font-semibold shadow-md transition active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Buat Postingan Pertama</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isAuthor = user?.id === post.authorId;
            const isLiked = user ? post.likes.includes(user.id) : false;
            const isFollowing = followingIds.includes(post.authorId);
            const isCommentsOpen = !!expandedComments[post.id];
            const isSupportPost =
              post.authorIsDeveloper ||
              (post as any).authorBadgeType === 'developer' ||
              post.authorUsername?.toLowerCase() === 'tamvesta' ||
              post.authorId === 'user_support_tamvesta';

            return (
              <article
                key={post.id}
                className={`rounded-3xl overflow-hidden transition-all duration-200 ${
                  isSupportPost
                    ? 'bg-gradient-to-b from-[#E3F2FD]/65 via-white to-white border-2 border-[#2196F3] shadow-md'
                    : 'bg-white border border-[#E3F2FD] shadow-[0_4px_20px_rgba(13,71,161,0.04)] hover:border-[#64B5F6]/70'
                }`}
              >
                {/* Official Support Post Top Banner */}
                {isSupportPost && (
                  <div className="bg-gradient-to-r from-[#082B55] via-[#0D47A1] to-[#2196F3] text-white px-4 py-2 flex items-center justify-between text-xs font-black">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#E3F2FD]" />
                      <span className="tracking-wide">PENGUMUMAN RESMI SUPPORT TAMVESTA</span>
                    </div>
                    {post.isPinned && (
                      <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-black flex items-center gap-1">
                        <Pin className="w-2.5 h-2.5" /> DIPIN
                      </span>
                    )}
                  </div>
                )}
                {/* Post Author Header */}
                <div className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedProfileUsername(post.authorUsername)}
                      className="w-10 h-10 rounded-2xl overflow-hidden border border-slate-200 shrink-0 hover:scale-105 transition"
                    >
                      <img
                        src={
                          post.authorAvatar ||
                          `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                            post.authorName
                          )}&backgroundColor=0284c7`
                        }
                        alt={post.authorName}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setSelectedProfileUsername(post.authorUsername)}
                          className="font-bold text-sm sm:text-base text-[#082B55] hover:text-[#0D47A1] transition flex items-center gap-1"
                        >
                          <span>{post.authorName}</span>
                          <UserBadges
                            badges={post.authorBadges}
                            isVerified={post.authorIsVerified}
                            isDeveloper={
                              post.authorIsDeveloper ||
                              (post as any).authorBadgeType === 'developer' ||
                              post.authorUsername?.toLowerCase() === 'tamvesta'
                            }
                            badgeType={(post as any).authorBadgeType}
                            size="xs"
                          />
                        </button>
                        {post.authorIsDeveloper ||
                        (post as any).authorBadgeType === 'developer' ||
                        post.authorUsername?.toLowerCase() === 'tamvesta' ? (
                          <span className="px-1.5 py-0.2 rounded text-[11px] bg-amber-500/15 text-amber-800 font-bold border border-amber-300">
                            Developer Resmi
                          </span>
                        ) : (post as any).authorIsAlumni ? (
                          <span className="px-1.5 py-0.2 rounded text-[11px] bg-sky-50 text-sky-700 font-bold border border-sky-200">
                            Alumni
                          </span>
                        ) : (
                          post.authorKelas && (
                            <span className="px-1.5 py-0.2 rounded text-[11px] bg-slate-100 text-slate-600 font-semibold">
                              {post.authorKelas}
                            </span>
                          )
                        )}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                        <span>@{post.authorUsername}</span>
                        <span>•</span>
                        <span>{formatRelativeTime(post.createdAt)}</span>
                        {post.location && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-0.5 text-[#0D47A1] font-semibold">
                              <MapPin className="w-3 h-3 text-[#2196F3]" /> {post.location}
                            </span>
                          </>
                        )}
                        {post.privacy && post.privacy !== 'public' && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold"
                            title={`Privasi: ${post.privacy}`}
                          >
                            {post.privacy === 'followers' ? <Users className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                            <span>{post.privacy === 'followers' ? 'Pengikut' : 'Kelas'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions: Follow / Pin / Edit / Delete / Moderasi */}
                  <div className="flex items-center gap-1">
                    {/* Sematkan Postingan (📌) KHUSUS Akun Support TAMVESTA */}
                    {(user?.role === 'support' || user?.username?.toLowerCase() === 'tamvesta' || user?.isDeveloper) && (
                      <button
                        type="button"
                        onClick={() => handleTogglePinPost(post.id)}
                        className={`p-1.5 rounded-xl transition ${
                          post.isPinned
                            ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                            : 'hover:bg-slate-100 text-slate-400 hover:text-amber-600'
                        }`}
                        title={post.isPinned ? 'Lepas Sematan Postingan' : 'Sematkan Postingan (Khusus Support)'}
                      >
                        <Pin className={`w-3.5 h-3.5 ${post.isPinned ? 'fill-amber-600 text-amber-600' : ''}`} />
                      </button>
                    )}

                    {/* Moderasi Foto Profil oleh Support TAMVESTA / Admin */}
                    {!isAuthor &&
                      (user?.role === 'support' || user?.role === 'admin' || user?.isDeveloper) &&
                      post.authorUsername?.toLowerCase() !== 'tamvesta' && (
                        <button
                          type="button"
                          onClick={() =>
                            setModeratingUser({
                              id: post.authorId,
                              name: post.authorName,
                              username: post.authorUsername,
                            })
                          }
                          className="p-1.5 rounded-xl hover:bg-amber-50 text-slate-400 hover:text-amber-700 transition"
                          title={`Moderasi Foto Profil @${post.authorUsername}`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                        </button>
                      )}

                    {!isAuthor && user && (
                      <button
                        type="button"
                        onClick={() => handleToggleFollow(post.authorId)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                          isFollowing
                            ? 'bg-slate-100 text-slate-600 hover:text-rose-600'
                            : 'bg-[#E3F2FD] text-[#0D47A1] hover:bg-[#64B5F6]/30'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Mengikuti</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Ikuti</span>
                          </>
                        )}
                      </button>
                    )}

                    {isAuthor && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEditPost(post)}
                          className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
                          title="Edit Caption"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
                          title="Hapus Postingan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Indikator Postingan Disematkan (📌 Pinned) */}
                {post.isPinned && (
                  <div className="px-4 pb-2">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-800 text-[10px] font-black">
                      <Pin className="w-3 h-3 fill-amber-600 text-amber-600" />
                      <span>Disematkan ke Profil</span>
                    </div>
                  </div>
                )}

                {/* Caption (or edit input) */}
                <div className="px-4 pb-3">
                  {editingPostId === post.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editingCaption}
                        onChange={(e) => setEditingCaption(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPostId(null)}
                          className="px-3 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditPost(post.id)}
                          className="px-3.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm sm:text-base text-slate-800 whitespace-pre-line leading-relaxed">
                      {post.caption}
                    </p>
                  )}
                </div>

                {/* Embedded Music Clip Banner */}
                {post.music && (
                  <div className="mx-4 mb-3 rounded-2xl bg-[#E3F2FD]/65 border border-[#64B5F6]/40 overflow-hidden">
                    <div className="p-2.5 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={post.music.coverUrl || '/assets/tamvesta_mascot.jpg'}
                          alt={post.music.title}
                          className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[#64B5F6]/50"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-[#082B55] truncate flex items-center gap-1">
                            <Music className="w-3 h-3 text-[#2196F3] shrink-0" />
                            <span className="truncate">{post.music.title}</span>
                          </p>
                          <p className="text-[10px] text-[#0D47A1] truncate">
                            {post.music.artist}
                            {(() => {
                              const start = Math.max(0, Math.floor(post.music.startSec || 0));
                              const clip = Math.floor(post.music.clipDurationSec || 0);
                              const end = post.music.endSec ? Math.floor(post.music.endSec) : (clip > 0 ? start + clip : 0);
                              const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
                              if (clip > 0 && end > start) {
                                return ` • Potongan ${fmt(start)}–${fmt(end)} (${fmt(end - start)})`;
                              }
                              return '';
                            })()}
                            {post.music.licenseLabel ? ` • ${post.music.licenseLabel}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePostMusic(post)}
                        className="px-3 py-1.5 rounded-xl bg-[#0D47A1] hover:bg-[#082B55] text-white text-[11px] font-black flex items-center gap-1 shrink-0 transition cursor-pointer"
                      >
                        {playingPostMusicId === post.id ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{playingPostMusicId === post.id ? 'Pause' : 'Putar'}</span>
                      </button>
                    </div>
                    {playingPostMusicId === post.id && post.music.youtubeVideoId && (
                      <iframe
                        aria-hidden="true"
                        src={`https://www.youtube.com/embed/${encodeURIComponent(post.music.youtubeVideoId)}?autoplay=1&playsinline=1&rel=0&start=${Math.max(0, Math.floor(post.music.startSec || 0))}${post.music.endSec && post.music.endSec > (post.music.startSec || 0) ? `&end=${Math.floor(post.music.endSec)}` : (post.music.clipDurationSec ? `&end=${Math.floor((post.music.startSec || 0) + post.music.clipDurationSec)}` : '')}`}
                        className="fixed bottom-0 right-0 w-[200px] h-[200px] opacity-[0.001] pointer-events-none -z-50"
                        allow="autoplay; encrypted-media"
                        title={post.music.title}
                      />
                    )}
                  </div>
                )}

                {/* Media (Multi-Photo Carousel or Single Photo / Video) */}
                {(() => {
                  const mediaList =
                    Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0
                      ? post.mediaUrls
                      : post.mediaUrl && post.mediaType !== 'none'
                        ? [{ type: post.mediaType, url: post.mediaUrl }]
                        : [];
                  if (mediaList.length === 0) return null;
                  const activeIdx = Math.min(carouselIndices[post.id] || 0, mediaList.length - 1);
                  const activeItem = mediaList[activeIdx];
                  const hasCarousel = mediaList.length > 1;

                  return (
                    <div className="relative bg-black/5 border-y border-slate-100 flex items-center justify-center max-h-[500px] overflow-hidden select-none">
                      {activeItem.type === 'video' ? (
                        <video src={activeItem.url} controls className="w-full max-h-[480px] object-contain" />
                      ) : (
                        <div
                          onClick={() => setLightboxImage({ url: activeItem.url, title: `Foto oleh ${post.authorName} (${activeIdx + 1}/${mediaList.length})` })}
                          className="relative group cursor-zoom-in w-full flex items-center justify-center"
                          title="Klik untuk memperbesar foto"
                        >
                          <img
                            src={activeItem.url}
                            alt={`Post media ${activeIdx + 1}`}
                            className="w-full max-h-[480px] object-cover sm:object-contain group-hover:brightness-95 transition"
                          />
                          <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-black/70 hover:bg-black/90 text-white rounded-xl text-[10px] font-bold flex items-center gap-1.5 opacity-90 sm:opacity-0 group-hover:opacity-100 transition shadow-lg backdrop-blur-xs">
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Perbesar Foto</span>
                          </div>
                        </div>
                      )}

                      {hasCarousel && (
                        <>
                          {/* Indikator Slide e.g. 1/5 */}
                          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-[11px] font-black backdrop-blur-xs z-10">
                            {activeIdx + 1}/{mediaList.length}
                          </span>
                          {/* Panah Kiri */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCarouselIndices((prev) => ({
                                ...prev,
                                [post.id]: activeIdx > 0 ? activeIdx - 1 : mediaList.length - 1,
                              }));
                            }}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center shadow z-10"
                            title="Foto sebelumnya"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          {/* Panah Kanan */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCarouselIndices((prev) => ({
                                ...prev,
                                [post.id]: activeIdx < mediaList.length - 1 ? activeIdx + 1 : 0,
                              }));
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center shadow z-10"
                            title="Foto berikutnya"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          {/* Indikator Dots */}
                          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/40 px-2.5 py-1 rounded-full z-10">
                            {mediaList.map((_, dIdx) => (
                              <button
                                key={dIdx}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCarouselIndices((prev) => ({ ...prev, [post.id]: dIdx }));
                                }}
                                className={`h-1.5 rounded-full transition-all ${
                                  dIdx === activeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/50'
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Action Bar (Like, Comment, Bagikan) */}
                <div className="p-3 sm:px-4 flex items-center justify-between border-t border-[#E3F2FD] text-xs">
                  <div className="flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => handleLike(post.id)}
                      className={`flex items-center gap-1.5 font-bold transition active:scale-125 cursor-pointer ${
                        isLiked ? 'text-rose-600' : 'text-[#082B55]/70 hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`w-4.5 h-4.5 ${isLiked ? 'fill-rose-600 stroke-none' : ''}`} />
                      <span>{post.likes.length} Suka</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleComments(post.id)}
                      className="flex items-center gap-1.5 font-bold text-[#082B55]/70 hover:text-[#0D47A1] transition cursor-pointer"
                    >
                      <MessageCircle className="w-4.5 h-4.5" />
                      <span>{post.comments?.length || 0} Komentar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSharePost(post)}
                      className="flex items-center gap-1.5 font-bold text-[#082B55]/70 hover:text-[#2196F3] transition cursor-pointer"
                    >
                      <Share2 className="w-4.5 h-4.5" />
                      <span>Bagikan</span>
                    </button>
                  </div>
                </div>

                {/* Comments Section */}
                {isCommentsOpen && (
                  <div className="p-4 bg-slate-50/80 border-t border-slate-100 space-y-3">
                    {/* List of comments */}
                    <div className="space-y-2.5 max-h-60 overflow-y-auto">
                      {(post.comments || []).length === 0 ? (
                        <p className="text-[11px] text-slate-400 text-center py-2">
                          Belum ada komentar. Berikan apresiasi atau tanggapan pertama!
                        </p>
                      ) : (
                        post.comments.map((comment) => (
                          <div key={comment.id} className="flex items-start gap-2.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setSelectedProfileUsername(comment.authorUsername)}
                              className="w-7 h-7 rounded-full overflow-hidden shrink-0 mt-0.5"
                            >
                              <img
                                src={
                                  comment.authorAvatar ||
                                  `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                                    comment.authorName
                                  )}&backgroundColor=0284c7`
                                }
                                alt={comment.authorName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                            <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-xs flex-1">
                              <div className="flex items-center justify-between">
                                <button
                                  type="button"
                                  onClick={() => setSelectedProfileUsername(comment.authorUsername)}
                                  className="font-bold text-[11px] text-[#082B55] hover:text-[#0D47A1] flex items-center gap-1"
                                >
                                  <span>{comment.authorName}</span>
                                  <UserBadges
                                    badges={comment.authorBadges}
                                    isVerified={(comment as any).authorIsVerified}
                                    isDeveloper={
                                      comment.authorUsername?.toLowerCase() === 'tamvesta' ||
                                      (comment as any).authorIsDeveloper ||
                                      (comment as any).authorBadgeType === 'developer'
                                    }
                                    badgeType={(comment as any).authorBadgeType}
                                    size="xs"
                                  />
                                </button>
                                <span className="text-[10px] text-slate-400">
                                  {formatRelativeTime(comment.createdAt)}
                                </span>
                              </div>
                              {/* Indikator Balasan */}
                              {comment.replyToUsername && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0D47A1] bg-[#E3F2FD] px-2 py-0.5 rounded-md mt-1 border border-[#64B5F6]/35">
                                  <Reply className="w-3 h-3 text-[#2196F3] shrink-0" />
                                  <span>Membalas @{comment.replyToUsername}</span>
                                </div>
                              )}

                              <p className="text-slate-700 mt-1 leading-relaxed text-[11px]">
                                {comment.content}
                              </p>

                              {/* Tombol Balas */}
                              <div className="mt-1 flex items-center justify-end">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo((prev) => ({
                                      ...prev,
                                      [post.id]: {
                                        commentId: comment.id,
                                        authorName: comment.authorName,
                                        authorUsername: comment.authorUsername,
                                        authorId: comment.authorId,
                                      },
                                    }));
                                  }}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-[#0D47A1] hover:bg-[#E3F2FD] px-2 py-0.5 rounded-lg transition active:scale-95"
                                  title={`Balas komentar ${comment.authorName}`}
                                >
                                  <Reply className="w-3 h-3" />
                                  <span>Balas</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Reply Banner */}
                    {replyingTo[post.id] && (
                      <div className="flex items-center justify-between px-3 py-1.5 bg-[#E3F2FD] border border-[#64B5F6]/40 rounded-xl text-xs text-[#082B55] animate-in fade-in">
                        <div className="flex items-center gap-1.5 truncate">
                          <Reply className="w-3.5 h-3.5 text-[#0D47A1] shrink-0" />
                          <span className="text-[11px] truncate">
                            Membalas <strong className="font-bold text-[#0D47A1]">@{replyingTo[post.id]!.authorUsername}</strong> ({replyingTo[post.id]!.authorName})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingTo((prev) => ({ ...prev, [post.id]: null }))}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition"
                          title="Batalkan balasan"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Comment Input Box */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={commentInputs[post.id] || ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSendComment(post.id);
                        }}
                        placeholder="Tulis komentar positif..."
                        className="flex-1 px-3.5 py-2 bg-white border border-[#E3F2FD] rounded-xl text-xs text-[#082B55] focus:outline-none focus:ring-2 focus:ring-[#2196F3]/25"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendComment(post.id)}
                        disabled={submittingComment[post.id] || !commentInputs[post.id]?.trim()}
                        className="p-2.5 rounded-xl bg-[#0D47A1] hover:bg-[#082B55] text-white transition disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* ---------------- MODALS ---------------- */}
      {/* 1. Create Post Modal */}
      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        onPostCreated={(newPost) => setPosts((prev) => [newPost, ...prev])}
      />

      {/* 2. Create Story Modal */}
      <CreateStoryModal
        isOpen={isCreateStoryOpen}
        onClose={() => setIsCreateStoryOpen(false)}
        onStoryCreated={(newStory) => setStories((prev) => [newStory, ...prev])}
      />

      {/* 3. Story Viewer Modal */}
      <StoryViewerModal
        isOpen={isStoryViewerOpen}
        stories={stories}
        initialIndex={selectedStoryIndex}
        currentUserId={user?.id}
        onClose={() => setIsStoryViewerOpen(false)}
        onDeleteStory={handleDeleteStory}
      />

      {/* 4. User Profile Modal */}
      {selectedProfileUsername && (
        <UserProfileModal
          isOpen={true}
          username={selectedProfileUsername}
          currentUserId={user?.id}
          onClose={() => setSelectedProfileUsername(null)}
          onEditProfile={onOpenProfile}
        />
      )}

      {/* 5. Notifications Modal */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        onNavigateToAnnouncement={onOpenAnnouncements}
        onNavigateToSubjects={onOpenSubjects}
        onNavigateToQuiz={onOpenQuiz}
        onRefreshUnreadCount={loadFeedData}
      />

      {/* 6. Lightbox Zoom Image Modal */}
      <ImageLightboxModal
        imageUrl={lightboxImage ? lightboxImage.url : null}
        title={lightboxImage ? lightboxImage.title : undefined}
        onClose={() => setLightboxImage(null)}
      />

      {/* 6b. Modal Moderasi Foto Profil Siswa oleh Support / Admin */}
      {moderatingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-700">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">Moderasi Foto Profil</h3>
                <p className="text-[11px] text-slate-500">Akun Siswa: @{moderatingUser.username}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Tindakan ini akan me-reset foto profil <strong>{moderatingUser.name}</strong> kembali ke foto default maskot TAMVESTA dan mencatatnya ke log moderasi admin.
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700">Alasan Moderasi:</label>
              <textarea
                rows={3}
                value={moderationReason}
                onChange={(e) => setModerationReason(e.target.value)}
                placeholder="Contoh: Foto profil tidak pantas / melanggar norma tata tertib sekolah..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setModeratingUser(null);
                  setModerationReason('');
                }}
                disabled={isModerating}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteAvatarModeration}
                disabled={isModerating}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black transition active:scale-95 disabled:opacity-50 shadow-md shadow-amber-600/20"
              >
                {isModerating ? 'Memproses...' : 'Reset Foto Profil'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL INFORMASI & SESI PERANGKAT */}
      <DeviceSessionsModal
        isOpen={isDeviceModalOpen}
        onClose={() => setIsDeviceModalOpen(false)}
      />

      {/* 9. MODAL JADWAL MATA PELAJARAN (ZOOM IN/OUT) */}
      <StudentScheduleModal
        isOpen={isScheduleModalOpen}
        onClose={() => setIsScheduleModalOpen(false)}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deletingPostId)}
        title="Hapus Postingan Permanen"
        message="Apakah Anda yakin ingin menghapus data ini secara permanen?"
        loading={deletingPostLoading}
        onCancel={() => setDeletingPostId(null)}
        onConfirm={confirmDeletePost}
      />

      <ConfirmDeleteModal
        isOpen={showLogoutConfirm}
        title="Keluar dari Akun"
        message="Apakah Anda yakin ingin keluar dari akun TAMVESTA? Data akun Anda tetap aman tersimpan."
        confirmLabel="Keluar Sekarang"
        cancelLabel="Batal"
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => {
          setShowLogoutConfirm(false);
          logout();
        }}
      />
    </div>
  );
};
