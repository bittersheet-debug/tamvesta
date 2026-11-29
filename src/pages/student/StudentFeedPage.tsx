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
}

export const StudentFeedPage: React.FC<StudentFeedPageProps> = ({
  onOpenAnnouncements,
  onOpenSubjects,
  onOpenLibrary,
  onOpenQuiz,
  onOpenQr,
  onOpenProfile,
  onOpenArticles,
  onOpenGames,
  onOpenMusic,
  onOpenDm,
  onOpenReports,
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

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-4 sm:py-5 space-y-4 sm:space-y-5 pb-32 sm:pb-36">
      {/* ------------------------------------------------------------- */}
      {/* 1. HEADER UTAMA: SELAMAT DATANG TAMVESTA & HELLO NAMA */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-cyan-900 rounded-3xl p-4 sm:p-6 text-white shadow-xl relative overflow-hidden w-full">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {/* Mascot Avatar */}
            <div
              onClick={() => onOpenProfile && onOpenProfile()}
              className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border-2 border-emerald-400/40 shadow-md shrink-0 bg-slate-900 cursor-pointer hover:scale-105 transition"
            >
              <img
                src={user?.avatarUrl || '/assets/tamvesta_mascot.jpg'}
                alt="Logo Tamvesta"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-0.5 min-w-0">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/10 backdrop-blur-sm text-xs font-semibold text-emerald-200 border border-white/15">
                Selamat Datang di TAMVESTA
              </span>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight truncate flex items-center gap-1.5 flex-wrap">
                <span className="truncate">Hello!, {user?.name || 'Siswa'}</span>
                {user?.isVerified && (
                  <VerifiedBadge
                    size="sm"
                    isDeveloper={user?.role === 'support' || user?.isDeveloper || user?.username?.toLowerCase() === 'tamvesta'}
                  />
                )}
              </h1>
              <p className="text-xs sm:text-sm text-teal-100 flex items-center gap-1.5 truncate">
                <span className="truncate">@{user?.username}</span>
                <span>•</span>
                <span className="font-semibold text-amber-300 truncate">{user?.kelas || 'Tamansiswa Batam'}</span>
              </p>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* TOMBOL PUSAT KONTROL & MENU GARIS TIGA */}
          {/* ------------------------------------------------------------- */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Tombol Cepat Lonceng Pusat Kontrol Notifikasi Siswa */}
            <button
              type="button"
              onClick={() => setIsNotificationsOpen(true)}
              className="relative p-2.5 sm:p-3 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 text-white border border-white/25 backdrop-blur-md shadow-lg transition flex items-center justify-center group cursor-pointer"
              title="Pusat Kontrol & Notifikasi Siswa"
            >
              <Bell className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 group-hover:scale-110 transition shrink-0" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-500 text-white text-[9px] font-black shadow-md animate-pulse">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            {/* TOMBOL GARIS TIGA UTAMA (MENU KEBAWAH: Notifikasi, Refresh, Akun, Keluar) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsMenuDropdownOpen(!isMenuDropdownOpen)}
                className="relative p-2.5 sm:p-3 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 text-white border border-white/25 backdrop-blur-md shadow-lg transition flex items-center justify-center group cursor-pointer"
                title="Menu Garis Tiga Siswa (Notifikasi, Refresh, Akun, Keluar)"
              >
                <Menu className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 group-hover:scale-110 transition shrink-0" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-500 text-white text-[9px] font-black shadow-md animate-pulse">
                    {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                  </span>
                )}
              </button>

            {/* DROPDOWN MENU KEBAWAH */}
            {isMenuDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs"
                  onClick={() => setIsMenuDropdownOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-64 sm:w-72 bg-white text-slate-800 rounded-3xl shadow-2xl border border-slate-200/90 z-50 p-2.5 space-y-1.5 animate-in fade-in slide-in-from-top-3 duration-150">
                  <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-900">Menu TAMVESTA</p>
                      <p className="text-[11px] text-slate-400">@{user?.username} • {user?.kelas || 'Siswa'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsMenuDropdownOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 1. NOTIFIKASI SEKOLAH */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuDropdownOpen(false);
                      setIsNotificationsOpen(true);
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-amber-50 text-slate-700 hover:text-amber-900 transition group text-left border border-transparent hover:border-amber-200"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-amber-100 text-amber-700 rounded-xl group-hover:scale-105 transition relative">
                        <Bell className="w-4 h-4" />
                        {unreadNotifCount > 0 && (
                          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full" />
                        )}
                      </div>
                      <div>
                        <span className="text-sm font-bold block">Notifikasi Sekolah</span>
                        <span className="text-[11px] text-slate-400 block">
                          {unreadNotifCount > 0 ? `${unreadNotifCount} belum dibaca` : 'Lihat semua notifikasi'}
                        </span>
                      </div>
                    </div>
                    {unreadNotifCount > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-500 text-white shadow-xs">
                        {unreadNotifCount}
                      </span>
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                    )}
                  </button>

                  {/* 2. REFRESH DATA & SINYAL ADMIN */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuDropdownOpen(false);
                      handleRefresh();
                    }}
                    disabled={refreshing}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-emerald-50 text-slate-700 hover:text-emerald-900 transition group text-left border border-transparent hover:border-emerald-200 disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl group-hover:scale-105 transition">
                        <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
                      </div>
                      <div>
                        <span className="text-sm font-bold block">Refresh Data</span>
                        <span className="text-[11px] text-slate-400 block">
                          {refreshing ? 'Menyinkronkan data...' : 'Muat ulang & sinyal ke Admin'}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                  </button>

                  {/* 3. AKUN & PROFIL SISWA */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuDropdownOpen(false);
                      onOpenProfile?.();
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-sky-50 text-slate-700 hover:text-sky-900 transition group text-left border border-transparent hover:border-sky-200"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-sky-100 text-sky-700 rounded-xl group-hover:scale-105 transition">
                        <User className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-sm font-bold block">Akun & Profil</span>
                        <span className="text-[11px] text-slate-400 block">Biodata, foto & kelas siswa</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                  </button>

                  {/* 4. JADWAL MATA PELAJARAN */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuDropdownOpen(false);
                      setIsScheduleModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-emerald-50 text-slate-700 hover:text-emerald-900 transition group text-left border border-transparent hover:border-emerald-200"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl group-hover:scale-105 transition">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-sm font-bold block">Jadwal Pelajaran</span>
                        <span className="text-[11px] text-slate-400 block">Foto jadwal resmi & zoom in/out</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                  </button>

                  {/* 5. INFORMASI PERANGKAT */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMenuDropdownOpen(false);
                      setIsDeviceModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-indigo-50 text-slate-700 hover:text-indigo-900 transition group text-left border border-transparent hover:border-indigo-200"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl group-hover:scale-105 transition">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-sm font-bold block">Informasi Perangkat</span>
                        <span className="text-[11px] text-slate-400 block">Sesi login & status device aktif</span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                  </button>

                  {/* 4. FITUR KELUAR */}
                  <div className="pt-1.5 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuDropdownOpen(false);
                        handleConfirmLogout();
                      }}
                      className="w-full flex items-center justify-between p-2.5 rounded-2xl hover:bg-rose-50 text-rose-600 transition group text-left border border-transparent hover:border-rose-200"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-rose-100 text-rose-600 rounded-xl group-hover:scale-105 transition">
                          <LogOut className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-sm font-bold block text-rose-600">Keluar</span>
                          <span className="text-[11px] text-rose-400 block">Keluar dari akun siswa</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-rose-400 group-hover:translate-x-0.5 transition" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          </div>
        </div>

        {/* QUICK SHORTCUT ROW DI BAWAH SAMBUTAN */}
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-white/15 w-full">
          {/* Quick Refresh */}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-sm border border-white/15 transition active:scale-95 disabled:opacity-60 text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-300 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Menyinkron...' : 'Refresh'}</span>
          </button>

          {/* Quick Garis Tiga Menu Trigger */}
          <button
            type="button"
            onClick={() => setIsMenuDropdownOpen(true)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-amber-200 backdrop-blur-sm border border-white/20 transition active:scale-95 text-xs font-bold relative"
          >
            <Menu className="w-3.5 h-3.5 text-amber-300" />
            <span>Menu Garis Tiga</span>
            {unreadNotifCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-500 text-white">
                {unreadNotifCount}
              </span>
            )}
          </button>
        </div>

        {/* Status Sinyal Refresh Terhubung ke Admin */}
        {refreshStatus && (
          <div
            className={`mt-3 p-3 rounded-2xl text-xs font-bold flex items-center justify-between border backdrop-blur-md animate-in fade-in transition ${
              refreshStatus.type === 'pending'
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-100'
                : refreshStatus.type === 'success'
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-100'
                : 'bg-rose-500/25 border-rose-400/50 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {refreshStatus.type === 'pending' ? (
                <RefreshCw className="w-4 h-4 text-amber-300 animate-spin shrink-0" />
              ) : refreshStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              )}
              <span className="leading-snug">{refreshStatus.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setRefreshStatus(null)}
              className="p-1 text-white/80 hover:text-white shrink-0 ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* Quick Hub Navigation: Pengumuman, Mapel, Jadwal, Permainan, Artikel, DM, Laporan */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-1.5 sm:gap-2 mt-4 pt-3 border-t border-white/10 text-white text-xs font-bold">
          <button
            onClick={onOpenAnnouncements}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-white/10 hover:bg-white/20 rounded-xl transition"
          >
            <Megaphone className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">Pengumuman</span>
          </button>
          <button
            onClick={onOpenSubjects}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-white/10 hover:bg-white/20 rounded-xl transition"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span className="truncate">Mata Pelajaran</span>
          </button>
          <button
            onClick={() => setIsScheduleModalOpen(true)}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-white/10 hover:bg-white/20 rounded-xl transition"
          >
            <Calendar className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span className="truncate">Jadwal</span>
          </button>
          <button
            onClick={onOpenGames}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-purple-500/30 hover:bg-purple-500/40 text-purple-200 border border-purple-400/40 rounded-xl transition font-black shadow-sm"
          >
            <Gamepad2 className="w-3.5 h-3.5 text-purple-300 shrink-0" />
            <span className="truncate">Permainan</span>
          </button>
          <button
            onClick={onOpenMusic}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-violet-500/30 hover:bg-violet-500/40 text-violet-100 border border-violet-400/40 rounded-xl transition font-black shadow-sm"
          >
            <Music className="w-3.5 h-3.5 text-violet-200 shrink-0" />
            <span className="truncate">TAMVESTA MUSIC</span>
          </button>
          <button
            onClick={onOpenArticles}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-300/30 rounded-xl transition font-semibold"
          >
            <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">Artikel Guru</span>
          </button>
          {/* DM / Pesan */}
          <button
            onClick={onOpenDm}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-emerald-500/30 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/30 rounded-xl transition font-bold relative"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span className="truncate">Pesan DM</span>
            {unreadDmCount > 0 && (
              <span className="w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-black flex items-center justify-center shadow-xs">
                {unreadDmCount}
              </span>
            )}
          </button>
          {/* Laporan Sekolah */}
          <button
            onClick={onOpenReports}
            className="flex items-center justify-center gap-1.5 py-2 px-1.5 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 rounded-xl transition font-bold"
          >
            <Shield className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
            <span className="truncate">Laporan</span>
          </button>
        </div>
      </div>

      {/* Featured Banner: Permainan Siswa (Who's the Spy & Mafia) */}
      <div
        onClick={onOpenGames}
        className="cursor-pointer group relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 border border-indigo-800/40 hover:border-indigo-500/60 transition shadow-lg text-white"
      >
        <div className="flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform">
              <Gamepad2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-white group-hover:text-indigo-300 transition-colors">
                  Permainan Siswa: Who's the Spy & Mafia
                </span>
                <span className="text-[10px] bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 px-2 py-0.2 rounded-full font-bold">
                  Multiplayer
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Mainkan bersama teman saat jam istirahat atau jam kosong!
              </p>
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenGames && onOpenGames();
            }}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow whitespace-nowrap"
          >
            Mainkan
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 1B. SEARCH ACCOUNT DI ATAS STORY (Real-Time) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl p-3 sm:p-4 border border-slate-200/90 shadow-xs space-y-2 relative">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={accountSearchQuery}
            onChange={(e) => setAccountSearchQuery(e.target.value)}
            placeholder="Cari akun berdasarkan nama lengkap, @username, atau Student ID (TSID)..."
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 text-xs sm:text-sm font-medium text-slate-800"
          />
          {accountSearchQuery && (
            <button
              type="button"
              onClick={() => {
                setAccountSearchQuery('');
                setAccountSearchResults([]);
              }}
              className="absolute right-3 top-2.5 p-0.5 rounded-full text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {accountSearchQuery.trim() && (
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 max-h-64 overflow-y-auto shadow-md">
            {searchingAccounts ? (
              <p className="p-3 text-xs text-slate-500 text-center">Mencari akun...</p>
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
                  className="w-full flex items-center justify-between gap-3 p-2.5 hover:bg-emerald-50/70 transition text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={
                        acc.avatarUrl ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(acc.name || 'U')}&backgroundColor=0284c7`
                      }
                      alt={acc.name}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 flex items-center gap-1 truncate">
                        <span className="truncate">{acc.name}</span>
                        <UserBadges user={acc} size="xs" />
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        @{acc.username}
                        {acc.tsidNumber ? ` • ${acc.tsidNumber}` : ''}
                        {acc.kelas ? ` • ${acc.kelas}` : ''}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 2. STORY BAR (Dengan Indikator Hijau Untuk Story Aktif) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl p-3 sm:p-4 border border-slate-200/90 shadow-xs">
        <div className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-none">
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
                  ? 'bg-gradient-to-tr from-emerald-500 via-green-500 to-teal-400 ring-2 ring-emerald-400/30'
                  : 'bg-slate-200'
              }`}
            >
              <div className="w-full h-full rounded-full overflow-hidden bg-white p-0.5">
                <img
                  src={
                    user?.avatarUrl ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                      user?.name || 'Siswa'
                    )}&backgroundColor=0284c7`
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
                className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center border-2 border-white shadow-xs hover:scale-110 transition"
                title="Tambah Story Baru"
              >
                <Plus className="w-3 h-3 stroke-[3]" />
              </button>
            </div>
            <span className="text-[10px] font-bold text-slate-700 truncate max-w-[64px]">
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
                <div className="w-15 h-15 rounded-full p-0.5 bg-gradient-to-tr from-emerald-500 via-teal-500 to-cyan-500 animate-in fade-in shadow-xs">
                  <div className="w-full h-full rounded-full overflow-hidden bg-white p-0.5">
                    <img
                      src={
                        story.authorAvatar ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                          story.authorName
                        )}&backgroundColor=0284c7`
                      }
                      alt={story.authorName}
                      className="w-full h-full rounded-full object-cover group-hover:scale-105 transition"
                    />
                  </div>
                </div>
                <span className="text-[10px] font-semibold text-slate-700 truncate max-w-[64px]">
                  {story.authorName.split(' ')[0]}
                </span>
              </div>
            ));
          })()}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 3. QUICK CREATE POST PROMPT (Disesuaikan untuk Akun Support) */}
      {/* ------------------------------------------------------------- */}
      {isSupportUser ? (
        <div className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-500 text-slate-900 shadow-xl border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900/10 border border-slate-900/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-slate-900 fill-slate-900" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black">Panel Siaran Developer & Support TAMVESTA</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-900 text-amber-300 font-black uppercase">
                  Akun Developer Resmi
                </span>
              </div>
              <p className="text-xs text-slate-900/80 font-semibold mt-0.5">
                Posting pesan atau pengumuman yang akan langsung masuk ke feed seluruh siswa Tamansiswa Batam.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCreatePostOpen(true)}
            className="px-4.5 py-2.5 bg-slate-900 hover:bg-slate-800 active:scale-95 text-amber-300 rounded-2xl text-xs font-black shadow-lg flex items-center justify-center gap-2 transition shrink-0"
          >
            <Plus className="w-4 h-4 text-amber-300 stroke-[3]" />
            <span>Siarkan Pesan Support</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs flex items-center gap-3">
          <img
            src={
              user?.avatarUrl ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                user?.name || 'Siswa'
              )}&backgroundColor=0284c7`
            }
            alt={user?.name}
            className="w-10 h-10 rounded-2xl object-cover border border-slate-200"
          />
          <button
            onClick={() => setIsCreatePostOpen(true)}
            className="flex-1 text-left px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs sm:text-sm text-slate-500 transition font-medium truncate"
          >
            Bagikan cerita atau kegiatan belajarmu hari ini...
          </button>
          <button
            onClick={() => setIsCreatePostOpen(true)}
            className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
            title="Tambah Foto atau Video"
          >
            <ImageIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 4. FEED HEADER & REFRESH */}
      {/* ------------------------------------------------------------- */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-700">
            Feed Siswa Tamansiswa
          </h2>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-emerald-700 font-bold transition disabled:opacity-50 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl border border-slate-200 shadow-xs"
          title="Segarkan sinyal dari admin dashboard dan muat feed terbaru"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
          <span>{refreshing ? 'Menyinkronkan...' : 'Segarkan Feed & Sinyal Admin'}</span>
        </button>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 5. POST LIST */}
      {/* ------------------------------------------------------------- */}
      {loading ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-100 shadow-sm space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Memuat postingan siswa Tamvesta...</p>
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-dashed border-slate-200 space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7 text-emerald-600" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Belum Ada Postingan Siswa</h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto mt-1">
              Jadilah yang pertama membagikan cerita belajar atau karya seni di TAMVESTA!
            </p>
          </div>
          <button
            onClick={() => setIsCreatePostOpen(true)}
            className="inline-flex items-center gap-1.5 px-4.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold shadow-md transition active:scale-95"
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
                    ? 'bg-gradient-to-b from-amber-50/70 via-white to-white border-2 border-amber-400 shadow-xl shadow-amber-500/10 ring-1 ring-amber-400/30'
                    : 'bg-white border border-slate-200/90 shadow-xs'
                }`}
              >
                {/* Official Support Post Top Banner */}
                {isSupportPost && (
                  <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-yellow-500 text-slate-900 px-4 py-2 flex items-center justify-between text-xs font-black shadow-inner">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-slate-900/15 flex items-center justify-center">
                        <Sparkles className="w-3.5 h-3.5 text-slate-900 fill-slate-900" />
                      </div>
                      <span className="tracking-wide">PESAN & PENGUMUMAN RESMI SUPPORT TAMVESTA</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {post.isPinned && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-900 text-amber-300 text-[10px] font-black flex items-center gap-1">
                          <Pin className="w-2.5 h-2.5 fill-amber-300" /> DIPIN
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-white/70 text-slate-900 text-[10px] font-extrabold uppercase">
                        Info Resmi
                      </span>
                    </div>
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
                          className="font-bold text-sm sm:text-base text-slate-900 hover:text-emerald-700 transition flex items-center gap-1"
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
                          <span className="px-1.5 py-0.2 rounded text-[11px] bg-purple-50 text-purple-700 font-bold border border-purple-200">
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
                            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                              <MapPin className="w-3 h-3" /> {post.location}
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
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                          isFollowing
                            ? 'bg-slate-100 text-slate-600 hover:text-rose-600'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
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
                          className="px-3.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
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
                  <div className="mx-4 mb-3 rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 border border-violet-200/80 overflow-hidden">
                    <div className="p-2.5 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={post.music.coverUrl || '/assets/tamvesta_mascot.jpg'}
                          alt={post.music.title}
                          className="w-9 h-9 rounded-xl object-cover shrink-0 border border-violet-200"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-violet-950 truncate flex items-center gap-1">
                            <Music className="w-3 h-3 text-violet-600 shrink-0" />
                            <span className="truncate">{post.music.title}</span>
                          </p>
                          <p className="text-[10px] text-violet-700 truncate">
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
                        className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-black flex items-center gap-1 shrink-0 transition"
                      >
                        {playingPostMusicId === post.id ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{playingPostMusicId === post.id ? 'Pause' : 'Putar'}</span>
                      </button>
                    </div>
                    {playingPostMusicId === post.id && post.music.youtubeVideoId && (
                      <div className="bg-black border-t border-violet-200/60">
                        <iframe
                          src={`https://www.youtube.com/embed/${encodeURIComponent(post.music.youtubeVideoId)}?autoplay=1&playsinline=1&rel=0&start=${Math.max(0, Math.floor(post.music.startSec || 0))}${post.music.endSec && post.music.endSec > (post.music.startSec || 0) ? `&end=${Math.floor(post.music.endSec)}` : (post.music.clipDurationSec ? `&end=${Math.floor((post.music.startSec || 0) + post.music.clipDurationSec)}` : '')}`}
                          className="w-full h-44 sm:h-52"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          title={post.music.title}
                        />
                      </div>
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

                {/* Action Bar (Like, Comment, Count) */}
                <div className="p-3 sm:px-4 flex items-center justify-between border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleLike(post.id)}
                      className={`flex items-center gap-1.5 font-bold transition active:scale-125 ${
                        isLiked ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`w-5 h-5 ${isLiked ? 'fill-rose-600 stroke-none' : ''}`} />
                      <span>{post.likes.length} Suka</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleComments(post.id)}
                      className="flex items-center gap-1.5 font-bold text-slate-600 hover:text-emerald-700 transition"
                    >
                      <MessageCircle className="w-5 h-5" />
                      <span>{post.comments?.length || 0} Komentar</span>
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
                                  className="font-bold text-[11px] text-slate-900 hover:text-emerald-700 flex items-center gap-1"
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
                                <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md mt-1 border border-emerald-100">
                                  <Reply className="w-3 h-3 text-emerald-600 shrink-0" />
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
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 px-2 py-0.5 rounded-lg transition active:scale-95"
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
                      <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 animate-in fade-in">
                        <div className="flex items-center gap-1.5 truncate">
                          <Reply className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="text-[11px] truncate">
                            Membalas <strong className="font-bold text-emerald-950">@{replyingTo[post.id]!.authorUsername}</strong> ({replyingTo[post.id]!.authorName})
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
                        className="flex-1 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendComment(post.id)}
                        disabled={submittingComment[post.id] || !commentInputs[post.id]?.trim()}
                        className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition disabled:opacity-50"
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

      {/* ------------------------------------------------------------- */}
      {/* 7. DRAWER MENU (GARIS TIGA) SISWA DARI BANNER SELAMAT DATANG */}
      {/* ------------------------------------------------------------- */}
      {isSideMenuOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
          {/* Backdrop Blur */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity animate-in fade-in"
            onClick={() => setIsSideMenuOpen(false)}
          />

          {/* Drawer Panel */}
          <div className="relative w-full max-w-xs sm:max-w-sm bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="p-4 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-white/10 rounded-xl backdrop-blur-sm">
                  <Menu className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm leading-tight text-white">Menu Tamvesta</h3>
                  <p className="text-[10px] text-emerald-200">Navigasi Siswa Tamansiswa</p>
                </div>
              </div>
              <button
                onClick={() => setIsSideMenuOpen(false)}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition"
                title="Tutup Menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Info Card in Drawer */}
            <div className="p-4 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <img
                  src={user?.avatarUrl || '/assets/tamvesta_mascot.jpg'}
                  alt={user?.name}
                  className="w-12 h-12 rounded-xl object-cover border-2 border-emerald-500 shadow-sm"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-black text-xs text-slate-800 truncate flex items-center gap-1">
                    <span>{user?.name}</span>
                    {user?.isVerified && <VerifiedBadge size="xs" />}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono truncate">@{user?.username}</p>
                  <span className="inline-block mt-0.5 text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {user?.kelas || 'Siswa Tamvesta'}
                  </span>
                </div>
              </div>

              {/* Segarkan Sinyal Button */}
              <button
                onClick={() => {
                  handleRefresh();
                  setIsSideMenuOpen(false);
                }}
                disabled={refreshing}
                className="w-full mt-3 flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold transition disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>{refreshing ? 'Menyinkron Sinyal...' : 'Segarkan Sinyal & Centang Biru'}</span>
              </button>
            </div>

            {/* Navigation Menu List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 pb-1">
                Navigasi Pembelajaran
              </p>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenSubjects?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-emerald-50/70 text-slate-700 hover:text-emerald-800 transition group text-left border border-transparent hover:border-emerald-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl group-hover:scale-105 transition">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Mata Pelajaran</span>
                    <span className="text-[10px] text-slate-400 block">Materi & tugas sekolah</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  setIsScheduleModalOpen(true);
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-emerald-50/70 text-slate-700 hover:text-emerald-800 transition group text-left border border-transparent hover:border-emerald-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl group-hover:scale-105 transition">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Jadwal Mata Pelajaran</span>
                    <span className="text-[10px] text-slate-400 block">Jadwal resmi & zoom foto</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenAnnouncements?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-amber-50/70 text-slate-700 hover:text-amber-800 transition group text-left border border-transparent hover:border-amber-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-100 text-amber-700 rounded-xl group-hover:scale-105 transition">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Pengumuman Sekolah</span>
                    <span className="text-[10px] text-slate-400 block">Kabar resmi dari guru</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenQuiz?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-blue-50/70 text-slate-700 hover:text-blue-800 transition group text-left border border-transparent hover:border-blue-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 text-blue-700 rounded-xl group-hover:scale-105 transition">
                    <HelpCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Quiz & Ujian Online</span>
                    <span className="text-[10px] text-slate-400 block">Token ujian & CBT</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenGames?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-purple-50/70 text-slate-700 hover:text-purple-800 transition group text-left border border-transparent hover:border-purple-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-purple-100 text-purple-700 rounded-xl group-hover:scale-105 transition">
                    <Gamepad2 className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Permainan Edukasi</span>
                    <span className="text-[10px] text-slate-400 block">Who's the Spy & Mafia</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenMusic?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-violet-50/70 text-slate-700 hover:text-violet-800 transition group text-left border border-transparent hover:border-violet-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-violet-100 text-violet-700 rounded-xl group-hover:scale-105 transition">
                    <Music className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">TAMVESTA MUSIC</span>
                    <span className="text-[10px] text-slate-400 block">Streaming musik & playlist</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenArticles?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-orange-50/70 text-slate-700 hover:text-orange-800 transition group text-left border border-transparent hover:border-orange-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-orange-100 text-orange-700 rounded-xl group-hover:scale-105 transition">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Artikel Sekolah</span>
                    <span className="text-[10px] text-slate-400 block">Karya tulis & berita</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              {/* Menu Pesan & DM tepat di samping / bawah Artikel */}
              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenDm?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-emerald-50/70 text-slate-700 hover:text-emerald-800 transition group text-left border border-transparent hover:border-emerald-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl group-hover:scale-105 transition relative">
                    <MessageCircle className="w-4 h-4" />
                    {unreadDmCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] font-black flex items-center justify-center">
                        {unreadDmCount}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Pesan & DM</span>
                    <span className="text-[10px] text-slate-400 block">Percakapan, Catatan & Voice Note</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              {/* Menu Layanan Laporan & Lost and Found */}
              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenReports?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-indigo-50/70 text-slate-700 hover:text-indigo-800 transition group text-left border border-transparent hover:border-indigo-100"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl group-hover:scale-105 transition">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Laporan & Lost/Found</span>
                    <span className="text-[10px] text-slate-400 block">Barang hilang, izin tempat & bantuan</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2 pt-3 pb-1">
                Akun & Notifikasi
              </p>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenProfile?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-100 text-slate-700 transition group text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 text-slate-700 rounded-xl group-hover:scale-105 transition">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Profil Saya</span>
                    <span className="text-[10px] text-slate-400 block">Biodata & foto akun</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  setIsDeviceModalOpen(true);
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-100 text-slate-700 transition group text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl group-hover:scale-105 transition">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Informasi Perangkat</span>
                    <span className="text-[10px] text-slate-400 block">Sesi login & status device</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  onOpenQr?.();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-100 text-slate-700 transition group text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 text-slate-700 rounded-xl group-hover:scale-105 transition">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Kartu Pelajar & QR</span>
                    <span className="text-[10px] text-slate-400 block">Presensi & identitas</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>

              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  setIsNotificationsOpen(true);
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-100 text-slate-700 transition group text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-100 text-amber-700 rounded-xl group-hover:scale-105 transition relative">
                    <Bell className="w-4 h-4" />
                    {unreadNotifCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full" />
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-bold block">Notifikasi</span>
                    <span className="text-[10px] text-slate-400 block">{unreadNotifCount} pesan belum dibaca</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </button>
            </div>

            {/* Logout Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50">
              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold text-xs transition active:scale-98 shadow-sm"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar dari Akun Siswa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. MODAL INFORMASI & SESI PERANGKAT */}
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
