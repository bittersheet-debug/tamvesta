import { compressImage } from '../lib/imageCompressor.ts';
import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Image as ImageIcon,
  Video,
  Send,
  Eye,
  Trash2,
  AlertCircle,
  Sparkles,
  Heart,
  MessageCircle,
  Share2,
  Pin,
  MapPin,
  Lock,
  Globe,
  Users,
  Music,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Search,
  WifiOff,
  Check,
} from 'lucide-react';
import { UserBadges, VerifiedBadge } from './VerifiedBadge.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { ensurePermissionForFeature } from '../lib/permissionService.ts';
import { useOnlineStatus } from '../lib/onlineStatus.ts';
import type { MusicTrack, PostMediaItem, PostMusicAttachment, StudentPost } from '../types/index.ts';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (newPost: StudentPost) => void;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
}) => {
  const { user } = useAuth();
  const isOnline = useOnlineStatus();
  const isSupport =
    user?.role === 'support' ||
    user?.isDeveloper ||
    user?.username?.toLowerCase() === 'tamvesta' ||
    user?.id === 'user_support_tamvesta';

  const [caption, setCaption] = useState('');
  const [mediaType, setMediaType] = useState<'photo' | 'video' | 'none'>('none');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaName, setMediaName] = useState<string>('');
  const [mediaItems, setMediaItems] = useState<PostMediaItem[]>([]);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);

  const [location, setLocation] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'followers' | 'class'>('public');

  // Songs attachment state
  const [showSongPicker, setShowSongPicker] = useState(false);
  const [songQuery, setSongQuery] = useState('');
  const [songCatalog, setSongCatalog] = useState<MusicTrack[]>([]);
  const [loadingSongs, setLoadingSongs] = useState(false);
  const [selectedSong, setSelectedSong] = useState<PostMusicAttachment | null>(null);
  const [previewPlayingTrackId, setPreviewPlayingTrackId] = useState<string | null>(null);
  const [previewYoutubeEmbed, setPreviewYoutubeEmbed] = useState<{ videoId: string; start?: number; end?: number; key: string } | null>(null);
  const [isTrimPreviewPlaying, setIsTrimPreviewPlaying] = useState(false);
  const [trimPreviewPos, setTrimPreviewPos] = useState(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isPinned, setIsPinned] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      previewAudioRef.current?.pause();
      setPreviewPlayingTrackId(null);
      setIsTrimPreviewPlaying(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!showSongPicker) return;
    let cancelled = false;
    setLoadingSongs(true);
    api
      .searchMusicCatalog(songQuery)
      .then((res) => {
        if (!cancelled) setSongCatalog(res.tracks || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSongs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showSongPicker, songQuery]);

  if (!isOpen) return null;

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    setPreviewPlayingTrackId(null);
    setPreviewYoutubeEmbed(null);
    setIsTrimPreviewPlaying(false);
  };

  const toggleSongPreview = (track: MusicTrack) => {
    if (previewPlayingTrackId === track.id) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    if (track.youtubeVideoId) {
      setPreviewPlayingTrackId(track.id);
      setPreviewYoutubeEmbed({ videoId: track.youtubeVideoId, start: 0, key: `${track.id}_${Date.now()}` });
      return;
    }
    const audio = new Audio(track.audioUrl || track.previewUrl);
    previewAudioRef.current = audio;
    setPreviewPlayingTrackId(track.id);
    audio.onended = () => setPreviewPlayingTrackId(null);
    audio.play().catch(() => setPreviewPlayingTrackId(null));
  };

  const toggleTrimPreview = () => {
    if (!selectedSong?.audioUrl) return;
    if (isTrimPreviewPlaying) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    const startSec = Math.max(0, Number(selectedSong.startSec || 0));
    const totalDur = Math.max(30, Number(selectedSong.trackDurationSec || selectedSong.clipDurationSec || 180));
    const clipDur = Math.max(Math.min(30, totalDur), Number(selectedSong.clipDurationSec || 30));
    const endSec = Math.min(totalDur, startSec + clipDur);

    if (selectedSong.youtubeVideoId) {
      setIsTrimPreviewPlaying(true);
      setPreviewYoutubeEmbed({
        videoId: selectedSong.youtubeVideoId,
        start: Math.floor(startSec),
        end: Math.floor(endSec),
        key: `trim_${selectedSong.youtubeVideoId}_${Date.now()}`,
      });
      return;
    }

    const audio = new Audio(selectedSong.audioUrl);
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
    audio.addEventListener('timeupdate', () => {
      setTrimPreviewPos(audio.currentTime || startSec);
      if (audio.currentTime >= endSec) {
        stopPreviewAudio();
      }
    });
    audio.onended = () => stopPreviewAudio();
    previewAudioRef.current = audio;
    setTrimPreviewPos(startSec);
    setIsTrimPreviewPlaying(true);
    audio.play().catch(() => setIsTrimPreviewPlaying(false));
  };

  const updateSelectedSongTrim = (nextStart: number, nextClipDur: number) => {
    if (!selectedSong) return;
    const totalDur = Math.max(30, Math.floor(selectedSong.trackDurationSec || selectedSong.clipDurationSec || 180));
    const minDur = Math.min(30, totalDur);
    const clampedDur = Math.max(minDur, Math.min(totalDur, Math.floor(nextClipDur)));
    const maxStart = Math.max(0, totalDur - clampedDur);
    const clampedStart = Math.max(0, Math.min(maxStart, Math.floor(nextStart)));
    stopPreviewAudio();
    setSelectedSong({
      ...selectedSong,
      trackDurationSec: totalDur,
      startSec: clampedStart,
      clipDurationSec: clampedDur,
      endSec: clampedStart + clampedDur,
    });
  };

  const formatMmSs = (sec?: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  };

  const handleResetMedia = () => {
    setMediaType('none');
    setMediaUrl(null);
    setMediaName('');
    setMediaItems([]);
    setPreviewSlideIdx(0);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setErrorMessage(null);
    const nextPhotos: PostMediaItem[] = mediaType === 'photo' ? [...mediaItems] : [];

    for (const file of files) {
      if (nextPhotos.length >= 10) break;
      if (!file.type.startsWith('image/')) {
        setErrorMessage('File harus berformat foto/gambar valid (JPG, PNG, WEBP).');
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        setErrorMessage(`Ukuran foto "${file.name}" melebihi 10MB.`);
        continue;
      }
      try {
        const compressed = await compressImage(file);
        nextPhotos.push({ type: 'photo', url: compressed, name: file.name });
      } catch {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        if (dataUrl) nextPhotos.push({ type: 'photo', url: dataUrl, name: file.name });
      }
    }

    if (nextPhotos.length > 0) {
      setMediaType('photo');
      setMediaItems(nextPhotos);
      setMediaUrl(nextPhotos[0].url);
      setMediaName(nextPhotos[0].name || '');
      setPreviewSlideIdx(0);
    }
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const handleRemovePhotoAt = (idx: number) => {
    const updated = mediaItems.filter((_, i) => i !== idx);
    if (updated.length === 0) {
      handleResetMedia();
      return;
    }
    setMediaItems(updated);
    setMediaUrl(updated[0].url);
    setMediaName(updated[0].name || '');
    setPreviewSlideIdx((prev) => Math.min(prev, updated.length - 1));
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    if (!file.type.startsWith('video/')) {
      setErrorMessage('File yang dipilih bukan merupakan format video yang valid (MP4, WEBM).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('Ukuran file video maksimal 25MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      setMediaType('video');
      setMediaUrl(url);
      setMediaName(file.name);
      setMediaItems([{ type: 'video', url, name: file.name }]);
      setPreviewSlideIdx(0);
    };
    reader.readAsDataURL(file);
  };

  const handlePublish = async () => {
    if (!isOnline) {
      setErrorMessage('Koneksi internet diperlukan untuk memposting atau mengunggah foto/video.');
      return;
    }
    if (!caption.trim() && !mediaUrl && mediaItems.length === 0) {
      setErrorMessage('Silakan tulis keterangan (caption) atau tambahkan foto/video sebelum memposting.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    stopPreviewAudio();

    try {
      const created = await api.createPost({
        caption: caption.trim(),
        mediaType: mediaType === 'none' ? undefined : mediaType,
        mediaUrl: mediaUrl || mediaItems[0]?.url || undefined,
        mediaName: mediaName || mediaItems[0]?.name || undefined,
        mediaUrls: mediaItems.length > 0 ? mediaItems : undefined,
        location: location.trim() || undefined,
        privacy,
        music: selectedSong || undefined,
        isPinned: isSupport ? isPinned : undefined,
      });

      onPostCreated(created);
      setCaption('');
      setLocation('');
      setPrivacy('public');
      setSelectedSong(null);
      setShowSongPicker(false);
      handleResetMedia();
      setIsPreviewMode(false);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menerbitkan postingan ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-900/75 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-100 overflow-hidden my-auto max-h-[94vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${
            isSupport
              ? 'bg-gradient-to-r from-amber-500/20 via-amber-400/10 to-transparent border-amber-200'
              : 'bg-slate-50/70 border-slate-100'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center font-black ${
                isSupport
                  ? 'bg-amber-500 text-slate-900 shadow-sm'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isSupport ? <Sparkles className="w-4 h-4 fill-slate-900" /> : '+'}
            </span>
            <div>
              <h3 className="text-base font-black text-slate-900">
                {isSupport ? 'Siarkan Pesan Resmi Support' : 'Buat Postingan Siswa'}
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                {isSupport
                  ? 'Disiarkan ke feed beranda seluruh siswa dengan lencana resmi Developer'
                  : 'Bagikan momen & kegiatan Tamansiswa Batam'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {!isOnline && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2.5">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600" />
              <span>Koneksi internet diperlukan untuk memposting atau mengunggah foto/video.</span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Author Badge */}
          <div className="flex items-center gap-3">
            <img
              src={
                user?.avatarUrl ||
                (isSupport
                  ? '/assets/tamvesta_mascot.jpg'
                  : `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'Siswa')}&backgroundColor=0284c7`)
              }
              alt={user?.name}
              className={`w-11 h-11 rounded-2xl object-cover border shadow-sm ${
                isSupport ? 'border-amber-400 ring-2 ring-amber-400/30' : 'border-slate-200'
              }`}
            />
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-sm font-black text-slate-900 leading-tight">{user?.name}</p>
                <UserBadges user={user} size="xs" isDeveloper={isSupport} />
              </div>
              <p className="text-xs text-slate-500">
                @{user?.username} •{' '}
                <span className={isSupport ? 'text-amber-800 font-bold' : 'text-emerald-700 font-bold'}>
                  {isSupport ? 'Developer & Support Resmi TAMVESTA' : (user?.kelas || 'Siswa Tamvesta')}
                </span>
              </p>
            </div>
          </div>

          {/* Opsi Sematkan di Paling Atas (Khusus Akun Support) */}
          {isSupport && (
            <div className="p-3 bg-amber-50/80 border border-amber-300 rounded-2xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/20 text-amber-800 rounded-xl">
                  <Pin className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">Sematkan Postingan (Pinned Post)</p>
                  <p className="text-[11px] text-slate-500">Tampilkan di posisi teratas feed beranda siswa</p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
              </label>
            </div>
          )}

          {/* Switch Tab: Edit vs Preview */}
          <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setIsPreviewMode(false)}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                !isPreviewMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Tulis & Lampirkan
            </button>
            <button
              type="button"
              onClick={() => setIsPreviewMode(true)}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                isPreviewMode ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Tampilan</span>
            </button>
          </div>

          {!isPreviewMode ? (
            <div className="space-y-4">
              {/* Caption Textarea */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Keterangan (Caption):
                </label>
                <textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={
                    isSupport
                      ? 'Tulis pengumuman resmi, rilis fitur baru, update aplikasi, atau pesan penting untuk seluruh siswa Tamansiswa Batam...'
                      : 'Apa kabar hari ini di Tamansiswa? Bagikan kegiatan belajar, tugas kelompok, pesan motivasi, atau karya terbarumu...'
                  }
                  rows={4}
                  className="w-full p-3.5 rounded-2xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm text-slate-800 placeholder-slate-400 resize-none bg-slate-50/50"
                  maxLength={1000}
                />
                <div className="flex justify-end text-[10px] text-slate-400 mt-1">
                  {caption.length} / 1000 karakter
                </div>
              </div>

              {/* Media & Songs Attachments Action Buttons */}
              <div className="space-y-2.5">
                <span className="block text-xs font-bold text-slate-700">Lampirkan Media & Musik:</span>
                <div className="grid grid-cols-3 gap-2.5">
                  {/* Multi-Photo Button */}
                  <button
                    type="button"
                    onClick={async () => {
                      const allowed = await ensurePermissionForFeature('media', 'Unggah Foto Postingan');
                      if (allowed) photoInputRef.current?.click();
                    }}
                    className={`flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl border text-xs font-bold transition ${
                      mediaType === 'photo'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-400/30'
                        : 'border-slate-200 hover:border-emerald-300 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{mediaItems.length > 0 && mediaType === 'photo' ? `Foto (${mediaItems.length}/10)` : 'Foto / Carousel'}</span>
                  </button>

                  {/* Video Button */}
                  <button
                    type="button"
                    onClick={async () => {
                      const allowed = await ensurePermissionForFeature('media', 'Unggah Video Postingan');
                      if (allowed) videoInputRef.current?.click();
                    }}
                    className={`flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl border text-xs font-bold transition ${
                      mediaType === 'video'
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-700 ring-2 ring-cyan-400/30'
                        : 'border-slate-200 hover:border-cyan-300 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Video className="w-4 h-4 text-cyan-600 shrink-0" />
                    <span>Video</span>
                  </button>

                  {/* Songs Button */}
                  <button
                    type="button"
                    onClick={() => setShowSongPicker((prev) => !prev)}
                    className={`flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl border text-xs font-bold transition ${
                      selectedSong || showSongPicker
                        ? 'border-violet-500 bg-violet-50 text-violet-700 ring-2 ring-violet-400/30'
                        : 'border-slate-200 hover:border-violet-300 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <Music className="w-4 h-4 text-violet-600 shrink-0" />
                    <span>Songs</span>
                  </button>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/*"
                    onChange={handleVideoUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Songs Picker Drawer */}
              {showSongPicker && (
                <div className="p-3.5 rounded-2xl border border-violet-200 bg-violet-50/60 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-violet-900 flex items-center gap-1.5">
                      <Music className="w-4 h-4 text-violet-600" /> Pilih Musik Resmi TAMVESTA
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        stopPreviewAudio();
                        setShowSongPicker(false);
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={songQuery}
                      onChange={(e) => setSongQuery(e.target.value)}
                      placeholder="Cari judul lagu, penyanyi, atau genre..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-violet-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {loadingSongs ? (
                      <p className="text-xs text-slate-500 py-3 text-center">Memuat katalog lagu berlisensi...</p>
                    ) : songCatalog.length === 0 ? (
                      <p className="text-xs text-slate-500 py-3 text-center">Lagu tidak ditemukan.</p>
                    ) : (
                      songCatalog.slice(0, 25).map((track) => {
                        const isSelected = selectedSong?.trackId === track.id;
                        const isPlaying = previewPlayingTrackId === track.id;
                        return (
                          <div
                            key={track.id}
                            className={`flex items-center justify-between gap-2 p-2 rounded-xl border bg-white ${
                              isSelected ? 'border-violet-500 ring-1 ring-violet-400' : 'border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <img
                                src={track.coverUrl || '/assets/tamvesta_mascot.jpg'}
                                alt={track.title}
                                className="w-9 h-9 rounded-lg object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">{track.title}</p>
                                <p className="text-[10px] text-slate-500 truncate">
                                  {track.artist} •{' '}
                                  {track.fullDurationSec && track.fullDurationSec > track.durationSec + 5
                                    ? `${formatMmSs(track.durationSec)} (Asli ${formatMmSs(track.fullDurationSec)})`
                                    : formatMmSs(track.durationSec)}{' '}
                                  • {track.licenseLabel}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleSongPreview(track)}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                                title={isPlaying ? 'Pause' : 'Putar Lagu'}
                              >
                                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const totalDur = Math.max(30, Math.round(track.durationSec || 30));
                                  const defaultClip = Math.min(30, totalDur);
                                  stopPreviewAudio();
                                  setSelectedSong({
                                    trackId: track.id,
                                    title: track.title,
                                    artist: track.artist,
                                    album: track.album,
                                    coverUrl: track.coverUrl,
                                    audioUrl: track.audioUrl || track.previewUrl || '',
                                    startSec: 0,
                                    clipDurationSec: defaultClip,
                                    endSec: defaultClip,
                                    trackDurationSec: totalDur,
                                    youtubeVideoId: track.youtubeVideoId,
                                    sourceProvider: track.sourceProvider,
                                    licenseLabel: track.licenseLabel,
                                  });
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition ${
                                  isSelected
                                    ? 'bg-violet-600 text-white'
                                    : 'bg-violet-100 text-violet-800 hover:bg-violet-200'
                                }`}
                              >
                                {isSelected ? <Check className="w-3.5 h-3.5" /> : 'Pilih'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Selected Song Card + Audio Cutter (>= 30s) */}
              {selectedSong && (() => {
                const totalDur = Math.max(30, Math.floor(selectedSong.trackDurationSec || selectedSong.clipDurationSec || 180));
                const minClip = Math.min(30, totalDur);
                const clipDur = Math.max(minClip, Math.min(totalDur, Math.floor(selectedSong.clipDurationSec || minClip)));
                const startSec = Math.max(0, Math.min(Math.max(0, totalDur - clipDur), Math.floor(selectedSong.startSec || 0)));
                const endSec = startSec + clipDur;
                const presets = [30, 45, 60, 90].filter((d) => d < totalDur);

                return (
                  <div className="p-3.5 rounded-2xl bg-violet-50 border border-violet-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={toggleTrimPreview}
                          className="w-8 h-8 rounded-xl bg-violet-600 hover:bg-violet-700 text-white flex items-center justify-center shrink-0 shadow-xs transition"
                          title={isTrimPreviewPlaying ? 'Hentikan potongan' : 'Dengarkan bagian yang dipotong'}
                        >
                          {isTrimPreviewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                        </button>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-violet-950 truncate">
                            {selectedSong.title} — {selectedSong.artist}
                          </p>
                          <p className="text-[10px] text-violet-700 font-semibold">
                            Potongan: {formatMmSs(startSec)} – {formatMmSs(endSec)} ({formatMmSs(clipDur)}) dari total {formatMmSs(totalDur)}
                            {isTrimPreviewPlaying ? ` • Memutar ${formatMmSs(trimPreviewPos)}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          stopPreviewAudio();
                          setSelectedSong(null);
                        }}
                        className="text-xs font-bold text-rose-600 hover:underline shrink-0"
                      >
                        Hapus Lagu
                      </button>
                    </div>

                    {/* Durasi Potongan Presets (Minimal 30 detik) */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-violet-900 mr-1">Durasi Potongan (min. 30s):</span>
                      {presets.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => updateSelectedSongTrim(startSec, sec)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black border transition ${
                            clipDur === sec
                              ? 'bg-violet-600 text-white border-violet-600'
                              : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-100'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => updateSelectedSongTrim(0, totalDur)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black border transition ${
                          clipDur >= totalDur
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-100'
                        }`}
                      >
                        Penuh ({formatMmSs(totalDur)})
                      </button>
                    </div>

                    {/* Slider Titik Mulai Potongan */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-violet-800 shrink-0 w-20">Bagian Mulai:</span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, totalDur - clipDur)}
                        value={startSec}
                        disabled={totalDur <= clipDur}
                        onChange={(e) => updateSelectedSongTrim(Number(e.target.value), clipDur)}
                        className="flex-1 accent-violet-600 disabled:opacity-50"
                      />
                      <span className="text-[10px] font-mono font-bold text-violet-900 w-10 text-right">
                        {formatMmSs(startSec)}
                      </span>
                    </div>

                    {/* Slider Panjang Potongan (30s s.d. Durasi Penuh) */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-violet-800 shrink-0 w-20">Panjang Klip:</span>
                      <input
                        type="range"
                        min={minClip}
                        max={totalDur}
                        value={clipDur}
                        onChange={(e) => updateSelectedSongTrim(startSec, Number(e.target.value))}
                        className="flex-1 accent-indigo-600"
                      />
                      <span className="text-[10px] font-mono font-bold text-indigo-900 w-10 text-right">
                        {formatMmSs(clipDur)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Official YouTube Preview IFrame (when previewing YouTube Music in picker or trimmer) */}
              {previewYoutubeEmbed && (
                <div className="rounded-2xl overflow-hidden border border-violet-300 bg-black shadow-md space-y-0">
                  <div className="px-3 py-1.5 bg-slate-900 text-white text-[10px] font-bold flex items-center justify-between">
                    <span>Preview YouTube Music ({formatMmSs(previewYoutubeEmbed.start || 0)}{previewYoutubeEmbed.end ? ` – ${formatMmSs(previewYoutubeEmbed.end)}` : ''})</span>
                    <button
                      type="button"
                      onClick={stopPreviewAudio}
                      className="text-rose-300 hover:text-white font-black"
                    >
                      Tutup Player
                    </button>
                  </div>
                  <iframe
                    key={previewYoutubeEmbed.key}
                    src={`https://www.youtube.com/embed/${encodeURIComponent(previewYoutubeEmbed.videoId)}?autoplay=1&playsinline=1&rel=0&start=${Math.floor(previewYoutubeEmbed.start || 0)}${previewYoutubeEmbed.end ? `&end=${Math.floor(previewYoutubeEmbed.end)}` : ''}`}
                    className="w-full h-44 sm:h-48"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    title="YouTube Music Preview"
                  />
                </div>
              )}

              {/* Location & Privacy Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Lokasi (Opsional):
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Contoh: Perguruan Tamansiswa Batam"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    maxLength={80}
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" /> Privasi Postingan:
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'public', label: 'Publik', icon: Globe },
                      { id: 'followers', label: 'Pengikut', icon: Users },
                      { id: 'class', label: 'Kelas', icon: Lock },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPrivacy(opt.id as any)}
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                            privacy === opt.id
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Uploaded Multi-Photo Carousel or Video Preview */}
              {(mediaItems.length > 0 || mediaUrl) && (
                <div className="space-y-2">
                  <div className="relative rounded-2xl border border-slate-200 overflow-hidden bg-slate-900">
                    {mediaType === 'photo' ? (
                      <div className="relative">
                        <img
                          src={mediaItems[previewSlideIdx]?.url || mediaUrl || ''}
                          alt={`Preview ${previewSlideIdx + 1}`}
                          className="w-full max-h-72 object-contain bg-slate-950"
                        />
                        {mediaItems.length > 1 && (
                          <>
                            <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-black">
                              {previewSlideIdx + 1}/{mediaItems.length}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewSlideIdx((i) => (i > 0 ? i - 1 : mediaItems.length - 1))
                              }
                              className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewSlideIdx((i) => (i < mediaItems.length - 1 ? i + 1 : 0))
                              }
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      <video
                        src={mediaUrl || ''}
                        controls
                        className="w-full max-h-72 object-contain bg-slate-950"
                      />
                    )}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleResetMedia}
                        className="p-1.5 rounded-full bg-rose-600/90 text-white hover:bg-rose-700 transition shadow-md"
                        title="Hapus semua media"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Multi-Photo Strip */}
                  {mediaType === 'photo' && mediaItems.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {mediaItems.map((m, idx) => (
                        <div key={idx} className="relative shrink-0">
                          <img
                            src={m.url}
                            onClick={() => setPreviewSlideIdx(idx)}
                            alt={`Slide ${idx + 1}`}
                            className={`w-14 h-14 rounded-xl object-cover cursor-pointer border-2 ${
                              previewSlideIdx === idx ? 'border-emerald-500' : 'border-slate-200 opacity-75'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => handleRemovePhotoAt(idx)}
                            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center font-bold"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Live Preview Card */
            <div className="border border-slate-200 rounded-3xl p-4 bg-white shadow-sm space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src={
                    user?.avatarUrl ||
                    `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'Siswa')}&backgroundColor=0284c7`
                  }
                  alt={user?.name}
                  className="w-10 h-10 rounded-2xl object-cover border"
                />
                <div>
                  <h4 className="text-sm font-black text-slate-900 leading-tight flex items-center gap-1">
                    <span>{user?.name}</span>
                    <UserBadges user={user} size="xs" isDeveloper={isSupport} />
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    @{user?.username} • Baru saja {location ? `• 📍 ${location}` : ''}
                  </p>
                </div>
              </div>

              {selectedSong && (
                <div className="px-3 py-1.5 rounded-xl bg-violet-50 border border-violet-200 text-violet-800 text-xs font-bold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Music className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{selectedSong.title} — {selectedSong.artist}</span>
                  </div>
                  <span className="text-[10px] font-mono shrink-0">
                    {formatMmSs(selectedSong.startSec || 0)}–{formatMmSs(selectedSong.endSec || (selectedSong.startSec || 0) + (selectedSong.clipDurationSec || 30))}
                  </span>
                </div>
              )}

              {caption && (
                <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                  {caption}
                </p>
              )}

              {(mediaItems.length > 0 || mediaUrl) && (
                <div className="relative rounded-2xl overflow-hidden border border-slate-100 bg-slate-950">
                  {mediaType === 'photo' ? (
                    <img
                      src={mediaItems[previewSlideIdx]?.url || mediaUrl || ''}
                      alt="Preview"
                      className="w-full max-h-72 object-cover"
                    />
                  ) : (
                    <video
                      src={mediaUrl || ''}
                      controls
                      className="w-full max-h-72 object-cover"
                    />
                  )}
                  {mediaItems.length > 1 && (
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-black/70 text-white text-[11px] font-bold">
                      {previewSlideIdx + 1}/{mediaItems.length}
                    </span>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-slate-400 text-xs">
                <span className="flex items-center gap-1.5 font-bold">
                  <Heart className="w-4 h-4 text-rose-500" /> 0 Suka
                </span>
                <span className="flex items-center gap-1.5 font-bold">
                  <MessageCircle className="w-4 h-4 text-emerald-500" /> 0 Komentar
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={loading || !isOnline}
            className={`px-6 py-2.5 rounded-xl text-xs font-black shadow-lg transition flex items-center gap-2 active:scale-95 disabled:opacity-50 ${
              isSupport
                ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-900 shadow-amber-500/25'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
            }`}
          >
            {loading ? (
              <span>Menerbitkan...</span>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>{isSupport ? 'Siarkan Pesan Support' : 'Posting'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
