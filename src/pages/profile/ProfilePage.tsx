import React, { useState, useEffect } from 'react';
import {
  Camera,
  User as UserIcon,
  Shield,
  Lock,
  Edit3,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  School,
  Grid,
  Heart,
  MessageCircle,
  Check,
  X,
  ShieldCheck,
  RefreshCw,
  ArrowLeft,
  CreditCard,
  Plus,
  Layers,
  Music,
  Trash2,
  LogOut,
  Smartphone,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { api } from '../../lib/api.ts';
import { ensurePermissionForFeature, openPermissionManager } from '../../lib/permissionService.ts';
import { PhotoCropModal } from '../../components/PhotoCropModal.tsx';
import { PRESET_AVATARS } from '../../constants/presetAvatars.ts';
import { Smile } from 'lucide-react';
import { UserBadges, VerifiedBadge } from '../../components/VerifiedBadge.tsx';
import { ImageLightboxModal } from '../../components/ImageLightboxModal.tsx';
import { StoryViewerModal } from '../../components/StoryViewerModal.tsx';
import { TsidCard } from '../../components/TsidCard.tsx';
import { PasswordChangeModal } from '../../components/PasswordChangeModal.tsx';
import { PasswordField } from '../../components/PasswordField.tsx';
import { DeviceSessionsModal } from '../../components/DeviceSessionsModal.tsx';
import type { Story, StoryHighlight, StudentPost } from '../../types/index.ts';

interface ProfilePageProps {
  onBack?: () => void;
  defaultTab?: 'feed' | 'tsid' | 'settings';
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ onBack, defaultTab = 'feed' }) => {
  const { user, refreshUser, logout } = useAuth();
  const { showSuccess, showError } = useToast();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);

  // Photo Cropping States
  const [tempImageForCrop, setTempImageForCrop] = useState<string | null>(null);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [updatingPhoto, setUpdatingPhoto] = useState(false);

  // Bio States
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioText, setBioText] = useState(user?.bio || '');
  const [bioLoading, setBioLoading] = useState(false);

  // Username edit states
  const [isEditingUsername, setIsEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  // Contact Info states (Phone & Gmail)
  const [phoneNumber, setPhoneNumber] = useState(user?.phone || '');
  const [emailAddress, setEmailAddress] = useState(user?.email || '');
  const [contactLoading, setContactLoading] = useState(false);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  // User posts & stats
  const [myPosts, setMyPosts] = useState<StudentPost[]>([]);
  const [myStories, setMyStories] = useState<Story[]>([]);
  const [highlights, setHighlights] = useState<StoryHighlight[]>([]);
  const [activeViewerStories, setActiveViewerStories] = useState<Story[] | null>(null);
  const [profileTab, setProfileTab] = useState<'feed' | 'tsid' | 'settings'>(defaultTab);
  const [showHighlightModal, setShowHighlightModal] = useState(false);
  const [editingHighlight, setEditingHighlight] = useState<StoryHighlight | null>(null);
  const [highlightTitleInput, setHighlightTitleInput] = useState('');
  const [highlightCoverInput, setHighlightCoverInput] = useState('');
  const [highlightSelectedStoryIds, setHighlightSelectedStoryIds] = useState<string[]>([]);
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);

  // Password reset request ticket states
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetConfirmPass, setResetConfirmPass] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [myTickets, setMyTickets] = useState<any[]>([]);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [syncingStatus, setSyncingStatus] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);

  const handleSyncStatus = async () => {
    setSyncingStatus(true);
    setSyncSuccessMsg(null);
    try {
      await refreshUser();
      setSyncSuccessMsg('Sinyal Admin Terhubung! Status akun berhasil diperbarui.');
      setTimeout(() => setSyncSuccessMsg(null), 3500);
    } catch (_) {
    } finally {
      setSyncingStatus(false);
    }
  };

  useEffect(() => {
    refreshUser();

    const onRealtimeSync = (e: any) => {
      const entity = e?.detail?.entity;
      if (!entity || ['users', 'posts', 'system'].includes(entity)) {
        refreshUser();
        loadMyTickets();
      }
    };
    window.addEventListener('tamvesta_realtime_sync', onRealtimeSync);

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('tamvesta_admin_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'REFRESH_ALL' || event.data?.userId === user?.id) {
          refreshUser();
        }
      };
    } catch (_) {}

    return () => {
      window.removeEventListener('tamvesta_realtime_sync', onRealtimeSync);
      try { channel?.close(); } catch (_) {}
    };
  }, [user?.id]);

  const loadMyTickets = async () => {
    try {
      const res = await api.getStudentTickets();
      if (Array.isArray(res)) setMyTickets(res);
    } catch (_) {}
  };

  useEffect(() => {
    if (!user) return;
    setBioText(user.bio || '');
    setNewUsername(user.username);
    setPhoneNumber(user.phone || '');
    setEmailAddress(user.email || '');

    // Load user's posts & public stats
    loadMyTickets();
    api
      .getPublicProfile(user.username)
      .then((res: any) => {
        if (res) {
          setMyPosts(res.posts || []);
          setMyStories(res.stories || []);
          setHighlights(res.highlights || []);
          setFollowersCount(res.followersCount || 0);
          setFollowingCount(res.followingCount || 0);
        }
      })
      .catch((err: any) => console.error('Failed to load profile details:', err));
  }, [user]);

  if (!user) return null;

  // -------------------------------------------------------------
  // USERNAME 30-DAY COOLDOWN LOGIC
  // -------------------------------------------------------------
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  let canChangeUsername = true;
  let daysRemaining = 0;
  let nextAllowedDate: Date | null = null;

  if (user.lastUsernameChange) {
    const lastChangeTime = new Date(user.lastUsernameChange).getTime();
    const elapsed = Date.now() - lastChangeTime;
    if (elapsed < THIRTY_DAYS_MS) {
      canChangeUsername = false;
      daysRemaining = Math.ceil((THIRTY_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000));
      nextAllowedDate = new Date(lastChangeTime + THIRTY_DAYS_MS);
    }
  }

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetSuccess(null);
    setResetError(null);

    if (!resetNewPass || resetNewPass.length < 6) {
      setResetError('Password baru minimal 6 karakter.');
      return;
    }
    if (resetNewPass !== resetConfirmPass) {
      setResetError('Password baru dan konfirmasi password tidak cocok.');
      return;
    }

    setResetLoading(true);
    try {
      const res = await api.requestPasswordReset({
        newPassword: resetNewPass,
        confirmPassword: resetConfirmPass,
        reason: resetReason.trim() || 'Pengajuan ganti sandi berkala',
      });
      setResetSuccess(res.message || 'Pengajuan ganti sandi berhasil dikirim! Menunggu persetujuan Admin.');
      setResetNewPass('');
      setResetConfirmPass('');
      setResetReason('');
      loadMyTickets();
    } catch (err: any) {
      setResetError(err.message || 'Gagal mengajukan perubahan kata sandi.');
    } finally {
      setResetLoading(false);
    }
  };

  // File selection for photo profile
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      showError('File Terlalu Besar', 'Ukuran file maksimal 15MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setTempImageForCrop(reader.result as string);
      setIsCropModalOpen(true);
    };
    reader.readAsDataURL(file);

    // Reset input value so same file can be selected again
    e.target.value = '';
  };

  // Crop saved -> Send to server
  const handleCropSave = async (croppedDataUrl: string) => {
    setIsCropModalOpen(false);
    setUpdatingPhoto(true);
    try {
      await api.updateProfile({ avatarUrl: croppedDataUrl });
      await refreshUser();
      showSuccess('Foto Diperbarui', 'Foto profil berhasil diperbarui dan tersinkronisasi!');
    } catch (err: any) {
      showError('Gagal Simpan Foto', err.message || 'Gagal menyimpan foto profil.');
    } finally {
      setUpdatingPhoto(false);
      setTempImageForCrop(null);
    }
  };

  // Save Bio
  const handleSaveBio = async () => {
    setBioLoading(true);
    try {
      await api.updateProfile({ bio: bioText });
      await refreshUser();
      setIsEditingBio(false);
      showSuccess('Bio Diperbarui', 'Bio profil berhasil diperbarui.');
    } catch (err: any) {
      showError('Gagal Update Bio', err.message || 'Gagal memperbarui bio.');
    } finally {
      setBioLoading(false);
    }
  };

  // Save Contact Info (Phone & Gmail)
  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactLoading(true);
    setContactSuccess(null);
    setContactError(null);
    try {
      await api.updateProfile({ phone: phoneNumber, email: emailAddress });
      await refreshUser();
      setContactSuccess('Nomor Telepon & Gmail berhasil diperbarui!');
      setTimeout(() => setContactSuccess(null), 3000);
    } catch (err: any) {
      setContactError(err.message || 'Gagal menyimpan data kontak.');
    } finally {
      setContactLoading(false);
    }
  };

  // Update Username
  const handleUpdateUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError(null);
    setUsernameSuccess(null);

    const trimmed = newUsername.trim().toLowerCase();
    if (!trimmed) {
      setUsernameError('Username baru wajib diisi.');
      return;
    }

    if (trimmed === user.username.toLowerCase()) {
      setIsEditingUsername(false);
      return;
    }

    setUsernameLoading(true);
    try {
      const res = await api.updateUsername(trimmed);
      setUsernameSuccess(res.message);
      await refreshUser();
      setIsEditingUsername(false);
    } catch (err: any) {
      setUsernameError(err.message || 'Gagal mengubah username.');
    } finally {
      setUsernameLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-5 space-y-5 pb-28 page-transition-enter">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] text-xs font-bold transition border border-[#E3F2FD] shadow-xs cursor-pointer mb-1"
        >
          <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
          <span>Kembali ke Beranda</span>
        </button>
      )}

      {/* Photo Crop Modal */}
      {isCropModalOpen && tempImageForCrop && (
        <PhotoCropModal
          isOpen={isCropModalOpen}
          imageSrc={tempImageForCrop}
          onCropSave={handleCropSave}
          onCancel={() => {
            setIsCropModalOpen(false);
            setTempImageForCrop(null);
          }}
        />
      )}

      {/* Main Profile Header Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#E3F2FD] shadow-[0_8px_28px_rgba(13,71,161,0.06)] relative overflow-hidden space-y-5">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          {/* Avatar with Blue Story Ring + Camera Overlay */}
          <div className="relative group shrink-0">
            <div
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl overflow-hidden shadow-xl bg-[#E3F2FD] flex items-center justify-center ${
                myStories.length > 0
                  ? 'p-1 bg-gradient-to-tr from-[#64B5F6] via-[#2196F3] to-[#0D47A1] cursor-pointer ring-2 ring-[#2196F3]/30'
                  : 'border-3 border-[#64B5F6]/50 cursor-zoom-in'
              }`}
              onClick={() => {
                if (myStories.length > 0) {
                  setActiveViewerStories(myStories);
                } else {
                  setLightboxImage(
                    user.avatarUrl ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                        user.name || 'User'
                      )}&backgroundColor=0D47A1`
                  );
                }
              }}
              title={myStories.length > 0 ? 'Klik untuk melihat Story Anda' : 'Klik foto untuk memperbesar'}
            >
              <div className="w-full h-full rounded-[20px] overflow-hidden bg-white">
                {updatingPhoto ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-8 h-8 rounded-full border-2 border-[#2196F3] border-t-transparent animate-spin" />
                  </div>
                ) : (
                  <img
                    src={
                      user.avatarUrl ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(
                        user.name || 'User'
                      )}&backgroundColor=0D47A1`
                    }
                    alt={user.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition"
                  />
                )}
              </div>
            </div>
            {myStories.length > 0 && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#0D47A1] text-white text-[9px] font-black uppercase tracking-wider shadow">
                Story Aktif
              </span>
            )}

            {/* Ganti Foto Profil Button */}
            <label
              className="absolute -bottom-2 -right-2 p-2.5 rounded-2xl bg-gradient-to-r from-[#2196F3] to-[#0D47A1] hover:from-[#1976D2] hover:to-[#082B55] text-white shadow-lg shadow-blue-900/25 cursor-pointer transition active:scale-90 flex items-center justify-center"
              title="Ganti Foto Profil (Potong & Sesuaikan)"
            >
              <Camera className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onClick={async (e) => {
                  const input = e.currentTarget;
                  if (input.dataset.permChecked === '1') {
                    delete input.dataset.permChecked;
                    return;
                  }
                  e.preventDefault();
                  const allowed = await ensurePermissionForFeature('media', 'Ganti Foto Profil');
                  if (allowed) {
                    input.dataset.permChecked = '1';
                    input.click();
                  }
                }}
                onChange={handlePhotoSelect}
                className="hidden"
              />
            </label>
          </div>

          {/* User Details */}
          <div className="flex-1 text-center sm:text-left space-y-2">
            <div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mb-1">
                {user.username?.toLowerCase() === 'tamvesta' || user.isDeveloper || user.role === 'support' ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-500/15 border border-amber-300 text-amber-800 text-[10px] font-black uppercase tracking-wider shadow-xs">
                    <span>⭐</span>
                    <span>Developer Resmi TAMVESTA</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E3F2FD] border border-[#64B5F6]/50 text-[#0D47A1] text-[10px] font-black uppercase tracking-wider">
                    <School className="w-3 h-3 text-[#2196F3]" />
                    <span>
                      {user.role === 'siswa'
                        ? (user.isAlumni ? 'Alumni Perguruan Tamansiswa' : 'Akun Siswa Resmi')
                        : `${user.jabatan || user.role.toUpperCase()} TAMVESTA`}
                    </span>
                  </div>
                )}
                {user.isVerified && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0D47A1] text-[10px] font-bold shadow-xs">
                    <VerifiedBadge
                      size="xs"
                      isDeveloper={user.username?.toLowerCase() === 'tamvesta' || user.isDeveloper || user.role === 'support'}
                    />
                    <span>
                      {user.username?.toLowerCase() === 'tamvesta' || user.isDeveloper || user.role === 'support'
                        ? 'Support Resmi Terverifikasi'
                        : 'Terverifikasi Centang Biru'}
                    </span>
                  </div>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-[#082B55] mt-1 flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <span>{user.name}</span>
                <UserBadges
                  user={user}
                  size="lg"
                  isDeveloper={user.username?.toLowerCase() === 'tamvesta' || user.isDeveloper || user.role === 'support'}
                />
              </h1>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-500 mt-0.5">
                <span className="font-mono font-semibold text-[#0D47A1]">@{user.username}</span>
                {(user.kelas || user.jabatan) && (
                  <span>• {user.kelas || user.jabatan}</span>
                )}
                {user.tsidNumber && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#E3F2FD] text-[#0D47A1] font-mono font-bold text-[11px] border border-[#64B5F6]/40">
                    {user.tsidNumber}
                  </span>
                )}
              </div>
            </div>

            {/* Preset Avatars for Instant Switch */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#082B55] flex items-center gap-1.5">
                  <Smile className="w-3.5 h-3.5 text-[#2196F3]" />
                  <span>Bosan dengan foto saat ini? Pilih Avatar Keren Instan:</span>
                </span>
                <span className="text-[10px] text-[#0D47A1] font-bold bg-[#E3F2FD] px-2 py-0.5 rounded-full border border-[#64B5F6]/40">
                  ✓ Tersimpan Selamanya
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {PRESET_AVATARS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    onClick={async () => {
                      setUpdatingPhoto(true);
                      try {
                        await api.updateProfile({ avatarUrl: av.url });
                        await refreshUser();
                        showSuccess('Avatar Diubah', `Avatar berhasil diganti ke ${av.name}.`);
                      } catch (err: any) {
                        showError('Gagal Ganti Avatar', err.message || 'Gagal mengubah foto profil.');
                      } finally {
                        setUpdatingPhoto(false);
                      }
                    }}
                    disabled={updatingPhoto}
                    className="group relative flex flex-col items-center p-1.5 rounded-xl bg-slate-50 hover:bg-[#E3F2FD] border border-slate-200 hover:border-[#2196F3] transition active:scale-95 text-center"
                    title={`Ganti ke avatar ${av.name}`}
                  >
                    <img
                      src={av.url}
                      alt={av.name}
                      className="w-11 h-11 rounded-lg object-cover mb-1 border border-slate-100 group-hover:scale-105 transition"
                    />
                    <span className="text-[9px] font-bold text-slate-600 group-hover:text-[#0D47A1] truncate w-full block">
                      {av.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Bio Section */}
            {isEditingBio ? (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={3}
                  value={bioText}
                  onChange={(e) => setBioText(e.target.value)}
                  placeholder="Tuliskan bio singkat tentang dirimu (hobi, motto belajar)..."
                  maxLength={160}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{bioText.length}/160 karakter</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingBio(false)}
                      className="px-3 py-1 rounded-lg text-slate-600 hover:bg-slate-100 font-semibold"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveBio}
                      disabled={bioLoading}
                      className="px-3.5 py-1 rounded-lg bg-[#0D47A1] text-white font-bold hover:bg-[#082B55] disabled:opacity-50"
                    >
                      {bioLoading ? 'Menyimpan...' : 'Simpan Bio'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-600 leading-relaxed italic">
                  "{user.bio || 'Belum ada bio. Tambahkan bio singkat tentang dirimu!'}"
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingBio(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D47A1] hover:text-[#2196F3] bg-[#E3F2FD]/60 px-2.5 py-1 rounded-lg border border-[#E3F2FD]"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{user.bio ? 'Ubah Bio' : 'Tulis Bio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPermissionManager()}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D47A1] bg-[#E3F2FD] hover:bg-[#64B5F6]/30 px-2.5 py-1 rounded-lg border border-[#64B5F6]/40 transition"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>Izin Perangkat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTab('tsid')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-[#0D47A1] hover:bg-[#082B55] px-2.5 py-1 rounded-lg shadow-xs transition"
                  >
                    <CreditCard className="w-3 h-3" />
                    <span>Kartu TSID</span>
                  </button>
                </div>
              </div>
            )}

            {/* Stats Counter */}
            <div className="flex items-center justify-center sm:justify-start gap-5 pt-2 text-xs border-t border-slate-100">
              <div>
                <span className="font-black text-slate-900">{myPosts.length}</span>{' '}
                <span className="text-slate-500">Postingan</span>
              </div>
              <div>
                <span className="font-black text-slate-900">
                  {user.followersCountDisplay
                    ? user.followersCountDisplay
                    : user.username?.toLowerCase() === 'tamvesta' || user.isDeveloper || user.role === 'support'
                      ? '1,1M'
                      : followersCount}
                </span>{' '}
                <span className="text-slate-500">Pengikut</span>
              </div>
              <div>
                <span className="font-black text-slate-900">{followingCount}</span>{' '}
                <span className="text-slate-500">Mengikuti</span>
              </div>
            </div>

            {/* Sorotan / Highlights Instagram Shelf */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Sorotan Profil</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingHighlight(null);
                    setHighlightTitleInput('');
                    setHighlightCoverInput(myStories[0]?.mediaUrl || user.avatarUrl || '');
                    setHighlightSelectedStoryIds(myStories[0]?.id ? [myStories[0].id] : []);
                    setShowHighlightModal(true);
                  }}
                  className="text-[11px] font-bold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Buat Sorotan
                </button>
              </div>
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingHighlight(null);
                    setHighlightTitleInput('');
                    setHighlightCoverInput(myStories[0]?.mediaUrl || user.avatarUrl || '');
                    setHighlightSelectedStoryIds(myStories[0]?.id ? [myStories[0].id] : []);
                    setShowHighlightModal(true);
                  }}
                  className="flex flex-col items-center gap-1 shrink-0"
                >
                  <div className="w-14 h-14 rounded-full border-2 border-dashed border-blue-400 bg-blue-50 flex items-center justify-center text-blue-700 hover:bg-blue-100 transition">
                    <Plus className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold text-slate-600">Baru</span>
                </button>

                {highlights.map((hl) => (
                  <div key={hl.id} className="flex flex-col items-center gap-1 shrink-0 group relative">
                    <button
                      type="button"
                      onClick={() => {
                        const snaps: Story[] = (hl.storiesSnapshot || []).map((sn) => ({
                          id: sn.id,
                          authorId: user.id,
                          authorName: user.name,
                          authorUsername: user.username,
                          authorAvatar: user.avatarUrl,
                          authorIsVerified: user.isVerified,
                          authorBadges: user.badges,
                          mediaType: sn.mediaType,
                          mediaUrl: sn.mediaUrl,
                          caption: sn.caption,
                          createdAt: sn.createdAt,
                          durationSeconds: sn.durationSeconds,
                        }));
                        if (snaps.length > 0) setActiveViewerStories(snaps);
                      }}
                      className="w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-blue-500 to-amber-400"
                    >
                      <img
                        src={hl.coverUrl || '/assets/tamvesta_mascot.jpg'}
                        alt={hl.title}
                        className="w-full h-full rounded-full object-cover border-2 border-white group-hover:scale-105 transition"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHighlight(hl);
                        setHighlightTitleInput(hl.title);
                        setHighlightCoverInput(hl.coverUrl);
                        setHighlightSelectedStoryIds(hl.storyIds || []);
                        setShowHighlightModal(true);
                      }}
                      className="text-[10px] font-bold text-slate-700 max-w-[66px] truncate hover:text-blue-700"
                      title="Klik untuk ubah nama / cover Sorotan"
                    >
                      {hl.title}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Modern Blue: Postingan | Kartu TSID | Pengaturan & Akun */}
      <div className="bg-white rounded-2xl p-1.5 border border-[#E3F2FD] flex gap-1 shadow-xs">
        {[
          { id: 'feed', label: `Postingan (${myPosts.length})`, icon: Grid },
          { id: 'tsid', label: 'Kartu TSID', icon: CreditCard },
          { id: 'settings', label: 'Pengaturan Akun', icon: UserIcon },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setProfileTab(tab.id as any)}
              className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                profileTab === tab.id
                  ? 'bg-[#0D47A1] text-white shadow-sm'
                  : 'text-[#082B55]/75 hover:bg-[#E3F2FD]/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {profileTab === 'tsid' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-sm">
          <TsidCard student={user} />
        </div>
      )}

      {/* Account Details & Settings Form */}
      {profileTab === 'settings' && (
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-sm space-y-5">
        <h3 className="font-black text-sm uppercase tracking-wider text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
          <UserIcon className="w-4 h-4 text-blue-600" />
          <span>{user.role === 'siswa' ? 'Informasi Akun Siswa' : 'Informasi Akun Pengguna'}</span>
        </h3>

        {/* 1. Nama Lengkap (Admin Assigned - Read Only) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <span>{user.role === 'siswa' ? 'Nama Lengkap Siswa' : 'Nama Lengkap Akun'}</span>
              {user.isVerified && <VerifiedBadge size="sm" />}
            </label>
            <span className="text-[10px] text-slate-400 font-semibold bg-slate-100 px-2 py-0.5 rounded-full">
              Ditetapkan Sekolah (Tidak dapat diubah)
            </span>
          </div>
          <div className="relative flex items-center">
            <input
              type="text"
              value={user.name}
              disabled
              className="w-full pl-3.5 pr-10 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 cursor-not-allowed"
            />
            {user.isVerified && (
              <span className="absolute right-3">
                <VerifiedBadge size="sm" />
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            Nama resmi sesuai buku induk dapodik sekolah. Jika ada kekeliruan, hubungi bagian tata usaha.
          </p>
        </div>

        {/* 2. Kelas / Jabatan & Jenis Kelamin */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">
              {user.role === 'siswa' ? 'Kelas' : 'Jabatan / Unit'}
            </label>
            <input
              type="text"
              value={user.role === 'siswa' ? (user.kelas || 'Tamansiswa Batam') : (user.jabatan || user.role.toUpperCase())}
              disabled
              className="w-full px-3.5 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 cursor-not-allowed"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1.5">Jenis Kelamin</label>
            <input
              type="text"
              value={user.gender || 'Laki-laki'}
              disabled
              className="w-full px-3.5 py-2.5 bg-slate-100/80 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 cursor-not-allowed"
            />
          </div>
        </div>

        {/* Status Kategori & Verifikasi Akun */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              {user.role === 'siswa' ? 'Kategori Akun Siswa' : 'Role & Status Akun'}
            </label>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border ${
              user.isAlumni
                ? 'bg-sky-50 text-sky-800 border-sky-200'
                : 'bg-blue-50 text-blue-800 border-blue-200'
            }`}>
              <School className="w-3.5 h-3.5" />
              <span>
                {user.role === 'siswa'
                  ? user.isAlumni
                    ? 'Alumni Tamansiswa Batam'
                    : 'Siswa Aktif Tamansiswa'
                  : user.role === 'administrasi' || user.role === 'tata_usaha'
                  ? 'Administrasi Sekolah'
                  : user.role === 'admin'
                  ? 'Admin Sekolah'
                  : user.role === 'guru'
                  ? 'Guru / Pendidik'
                  : (user.jabatan || user.role.toUpperCase())}
              </span>
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-700 block">Status Verifikasi Resmi</label>
              <button
                type="button"
                onClick={handleSyncStatus}
                disabled={syncingStatus}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold transition shadow-xs disabled:opacity-50"
                title="Segarkan sinyal verifikasi centang biru dari Admin Dashboard"
              >
                <RefreshCw className={`w-3 h-3 ${syncingStatus ? 'animate-spin text-blue-600' : ''}`} />
                <span>{syncingStatus ? 'Menyinkron...' : 'Segarkan Sinyal Admin'}</span>
              </button>
            </div>
            {syncSuccessMsg && (
              <p className="text-[11px] text-blue-600 font-bold mb-1.5 animate-in fade-in flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{syncSuccessMsg}</span>
              </p>
            )}
            {user.isVerified ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold">
                <VerifiedBadge size="sm" />
                <span>{user.role === 'guru' ? 'Guru Sudah Terverifikasi (Centang Biru Aktif)' : 'Siswa Sudah Terverifikasi (Centang Biru Aktif)'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 border border-slate-200 text-xs font-semibold">
                <span>Belum Terverifikasi (Klik Segarkan Sinyal jika Admin telah mendaftarkan)</span>
              </span>
            )}
          </div>
        </div>

        {/* 3. Kontak Siswa: Nomor Telepon & Gmail */}
        <form onSubmit={handleSaveContact} className="p-4 bg-slate-50/80 border border-slate-200/90 rounded-2xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <div>
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <span>Kontak Siswa (WhatsApp & Gmail)</span>
                <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded-full font-bold">
                  Bisa Diperbarui
                </span>
              </h4>
              <p className="text-[11px] text-slate-500">Digunakan untuk informasi akademik dan konfirmasi administrasi sekolah</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Nomor Telepon / WhatsApp</label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Gmail / Alamat Email</label>
              <input
                type="email"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                placeholder="nama.siswa@gmail.com"
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          {contactSuccess && (
            <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{contactSuccess}</span>
            </div>
          )}

          {contactError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{contactError}</span>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={contactLoading}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs transition-all disabled:opacity-50 flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{contactLoading ? 'Menyimpan...' : 'Simpan Kontak'}</span>
            </button>
          </div>
        </form>

        {/* 3. Username (1x per 30 Days Cooldown) */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700">Username Akun</label>
            {canChangeUsername ? (
              <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                Tersedia untuk diubah
              </span>
            ) : (
              <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                Terkunci {daysRemaining} hari lagi
              </span>
            )}
          </div>

          {usernameSuccess && (
            <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{usernameSuccess}</span>
            </div>
          )}

          {usernameError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{usernameError}</span>
            </div>
          )}

          {isEditingUsername ? (
            <form onSubmit={handleUpdateUsername} className="space-y-3">
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                placeholder="Masukkan username baru (huruf, angka, titik)"
                required
                pattern="^[a-zA-Z0-9._]+$"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingUsername(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={usernameLoading}
                  className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {usernameLoading ? 'Memeriksa...' : 'Simpan Username'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="font-mono text-xs sm:text-sm font-bold text-slate-800">
                @{user.username}
              </span>
              {canChangeUsername ? (
                <button
                  type="button"
                  onClick={() => setIsEditingUsername(true)}
                  className="px-3 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-blue-700 transition"
                >
                  Ubah Username
                </button>
              ) : (
                <span className="text-[11px] text-slate-400 font-medium">
                  {nextAllowedDate
                    ? `Dapat diubah pada ${nextAllowedDate.toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}`
                    : 'Maks 1x per 30 hari'}
                </span>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-400">
            Username dapat diubah maksimal <strong>1 kali dalam 30 hari</strong> dan harus unik di seluruh sekolah.
          </p>
        </div>

        {/* 4. Fitur Pengajuan Ganti Sandi Siswa */}
        <div className="space-y-4 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-blue-600" />
              <span>Pengajuan Ganti Sandi Akun</span>
            </label>
            <span className="text-[10px] font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
              Persetujuan Administrator
            </span>
          </div>

          <form onSubmit={handleRequestPasswordReset} className="p-4 bg-slate-50 border border-slate-200/90 rounded-2xl space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  {user.role === 'guru' ? 'Nama Guru' : user.role === 'siswa' ? 'Nama Siswa' : 'Nama Lengkap'}
                </label>
                <input
                  type="text"
                  value={user.name}
                  disabled
                  className="w-full px-3 py-2 bg-slate-200/70 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">
                  {user.role === 'guru' ? 'Username Guru' : user.role === 'siswa' ? 'Username Siswa' : 'Username Akun'}
                </label>
                <input
                  type="text"
                  value={`@${user.username}`}
                  disabled
                  className="w-full px-3 py-2 bg-slate-200/70 border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-600 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Password Baru (Min. 6 Karakter) *</label>
                <PasswordField
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                  placeholder="Min. 6 karakter"
                  required
                  minLength={6}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2196F3]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Konfirmasi Password Baru *</label>
                <PasswordField
                  value={resetConfirmPass}
                  onChange={(e) => setResetConfirmPass(e.target.value)}
                  placeholder="Ketik ulang password baru"
                  required
                  minLength={6}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2196F3]"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Alasan Pengajuan (Opsional)</label>
              <textarea
                rows={2}
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                placeholder="Contoh: Mengganti sandi berkala untuk keamanan akun..."
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {resetSuccess && (
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>{resetSuccess}</span>
              </div>
            )}
            {resetError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{resetError}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={resetLoading}
                className="px-5 py-2.5 bg-[#0D47A1] hover:bg-[#082B55] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <span>{resetLoading ? 'Mengirim Tiket...' : 'Kirim Pengajuan Ganti Sandi'}</span>
              </button>
            </div>
          </form>

          {/* Status & Riwayat Tiket Ganti Sandi */}
          {myTickets.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-xs font-bold text-slate-700">Status & Riwayat Tiket Pengajuan Sandi</h4>
              <div className="space-y-2">
                {myTickets.map((tkt) => (
                  <div key={tkt.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800 flex items-center gap-2">
                        <span>{tkt.ticketNumber || tkt.id}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          tkt.status === 'approved' || tkt.status === 'acc' ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                          tkt.status === 'rejected' ? 'bg-rose-100 text-rose-800' :
                          'bg-amber-100 text-amber-800'
                        }`}>
                          {tkt.status === 'approved' || tkt.status === 'acc' ? 'Telah Disetujui' : tkt.status === 'rejected' ? 'Ditolak' : 'Menunggu Persetujuan'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Diajukan: {new Date(tkt.createdAt).toLocaleString('id-ID')}
                        {tkt.adminNote && <span> • Catatan: {tkt.adminNote}</span>}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 5. Keamanan Akun, Perangkat & Keluar (Logout) */}
        <div className="space-y-3 pt-4 border-t border-[#E3F2FD]">
          <h4 className="text-xs font-black uppercase tracking-wider text-[#082B55]">
            Keamanan, Sesi Perangkat & Keluar
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-[#E3F2FD] hover:bg-[#64B5F6]/30 text-[#0D47A1] border border-[#64B5F6]/45 text-xs font-extrabold transition cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>Ganti Password Sekarang</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDeviceModalOpen(true)}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-[#E3F2FD] hover:bg-[#64B5F6]/30 text-[#0D47A1] border border-[#64B5F6]/45 text-xs font-extrabold transition cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              <span>Informasi Sesi Perangkat</span>
            </button>
            <button
              type="button"
              onClick={() => openPermissionManager()}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-slate-50 hover:bg-[#E3F2FD]/60 text-[#082B55] border border-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#2196F3]" />
              <span>Izin Kamera, Notifikasi & Media</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Keluar dari akun TAMVESTA sekarang? Data akun Anda tetap tersimpan aman.')) {
                  logout();
                }
              }}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari Akun</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Grid Postingan Siswa Milik Sendiri */}
      {profileTab === 'feed' && (
      <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Grid className="w-4 h-4 text-blue-600" />
          <h3 className="font-black text-sm uppercase tracking-wider text-slate-800">
            Postingan Saya ({myPosts.length})
          </h3>
        </div>

        {myPosts.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl">
            Anda belum pernah membuat postingan. Bagikan cerita belajarmu di Beranda!
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {myPosts.map((post) => (
              <div
                key={post.id}
                className="group relative aspect-square bg-slate-100 rounded-2xl overflow-hidden border border-slate-200 hover:shadow-md transition"
              >
                {post.isPinned && (
                  <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-black text-[9px] shadow-sm flex items-center gap-1">
                    <span>📌</span>
                    <span>Disematkan</span>
                  </div>
                )}
                {Array.isArray(post.mediaUrls) && post.mediaUrls.length > 1 && (
                  <div className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded-md bg-black/70 text-white font-bold text-[10px] flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    <span>{post.mediaUrls.length}</span>
                  </div>
                )}
                {post.music && (
                  <div className="absolute bottom-2 left-2 z-10 px-1.5 py-0.5 rounded-md bg-blue-600/85 text-white font-bold text-[9px] flex items-center gap-1">
                    <Music className="w-2.5 h-2.5" />
                    <span className="truncate max-w-[70px]">{post.music.title}</span>
                  </div>
                )}
                {post.mediaUrl ? (
                  post.mediaType === 'video' ? (
                    <video src={post.mediaUrl} className="w-full h-full object-cover" />
                  ) : (
                    <img
                      src={post.mediaUrl}
                      alt={post.caption}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )
                ) : (
                  <div className="w-full h-full p-3 bg-gradient-to-br from-blue-50 to-sky-50 flex items-center justify-center text-center">
                    <p className="text-[11px] text-slate-700 font-medium line-clamp-4">
                      {post.caption}
                    </p>
                  </div>
                )}

                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 text-white text-xs font-bold">
                  <span className="flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 fill-white" />
                    {post.likes?.length || 0}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle className="w-3.5 h-3.5 fill-white" />
                    {post.comments?.length || 0}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Modal Kelola Sorotan / Highlights (Create / Rename / Edit Cover / Delete) */}
      {showHighlightModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-sm text-slate-900">
                {editingHighlight ? 'Edit Sorotan Profil' : 'Buat Sorotan Baru'}
              </h3>
              <button type="button" onClick={() => setShowHighlightModal(false)} className="p-1.5 rounded-full hover:bg-slate-100">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama Sorotan</label>
                <input
                  type="text"
                  value={highlightTitleInput}
                  onChange={(e) => setHighlightTitleInput(e.target.value)}
                  placeholder="Contoh: Prestasi, Lomba, OSIS"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  maxLength={32}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">URL Cover Sorotan (atau pilih dari Story)</label>
                <input
                  type="text"
                  value={highlightCoverInput}
                  onChange={(e) => setHighlightCoverInput(e.target.value)}
                  placeholder="Cover otomatis diambil dari Story pertama"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              {myStories.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Pilih Story untuk Disimpan:</label>
                  <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto">
                    {myStories.map((st) => {
                      const selected = highlightSelectedStoryIds.includes(st.id);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setHighlightSelectedStoryIds((prev) =>
                              prev.includes(st.id) ? prev.filter((id) => id !== st.id) : [...prev, st.id]
                            );
                            if (!highlightCoverInput) setHighlightCoverInput(st.mediaUrl);
                          }}
                          className={`relative aspect-square rounded-xl overflow-hidden border-2 ${
                            selected ? 'border-blue-500 ring-2 ring-blue-400/40' : 'border-slate-200'
                          }`}
                        >
                          <img src={st.mediaUrl} alt="Story" className="w-full h-full object-cover" />
                          {selected && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              {editingHighlight ? (
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteHighlight(editingHighlight.id);
                    setHighlights((prev) => prev.filter((h) => h.id !== editingHighlight.id));
                    setShowHighlightModal(false);
                    showSuccess('Sorotan Dihapus', 'Sorotan telah dihapus dari profil.');
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHighlightModal(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingHighlight || !highlightTitleInput.trim()}
                  onClick={async () => {
                    setSavingHighlight(true);
                    try {
                      const saved = await api.saveHighlight({
                        id: editingHighlight?.id,
                        title: highlightTitleInput.trim(),
                        coverUrl: highlightCoverInput.trim() || undefined,
                        storyIds: highlightSelectedStoryIds,
                      });
                      setHighlights((prev) => {
                        const rest = prev.filter((h) => h.id !== saved.id);
                        return [saved, ...rest];
                      });
                      setShowHighlightModal(false);
                      showSuccess('Sorotan Disimpan', `Sorotan "${saved.title}" berhasil diperbarui.`);
                    } catch (err: any) {
                      showError('Gagal Menyimpan', err?.message || 'Gagal menyimpan Sorotan.');
                    } finally {
                      setSavingHighlight(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black disabled:opacity-50"
                >
                  {savingHighlight ? 'Menyimpan...' : 'Simpan Sorotan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pembesar Foto Profil */}
      <ImageLightboxModal
        imageUrl={lightboxImage}
        title={`Foto Profil • ${user.name}`}
        onClose={() => setLightboxImage(null)}
      />

      {/* Fullscreen Story / Sorotan Viewer */}
      {activeViewerStories && (
        <StoryViewerModal
          isOpen={true}
          stories={activeViewerStories}
          initialIndex={0}
          currentUserId={user.id}
          onClose={() => setActiveViewerStories(null)}
        />
      )}

      <PasswordChangeModal
        isOpen={isPasswordModalOpen}
        isMandatory={false}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      <DeviceSessionsModal
        isOpen={isDeviceModalOpen}
        onClose={() => setIsDeviceModalOpen(false)}
      />
    </div>
  );
};
