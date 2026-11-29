import React, { useEffect, useMemo, useState } from 'react';
import {
  Music,
  Search,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Repeat,
  Shuffle,
  Volume2,
  Heart,
  ListMusic,
  Plus,
  Trash2,
  Download,
  Bluetooth,
  Headphones,
  Speaker,
  ArrowLeft,
  Disc,
  Mic2,
  Clock,
  Sparkles,
  RefreshCw,
  Edit2,
  Check,
  X,
  ExternalLink,
  WifiOff,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { useMusicPlayer } from '../../context/MusicPlayerContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { useOnlineStatus } from '../../lib/onlineStatus.ts';
import {
  downloadAndSaveTrackOffline,
  getOfflineAudioBlob,
  getOfflineMusicList,
  removeOfflineTrack,
  triggerDeviceFileExport,
  type OfflineMusicEntry,
} from '../../lib/offlineMusicStorage.ts';
import type { MusicPlaylist, MusicTrack } from '../../types/index.ts';

type MusicSectionTab = 'home' | 'offline' | 'playlists' | 'favorites' | 'recent' | 'artists' | 'albums' | 'queue';

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const TamvestaMusicPage: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { showSuccess, showError } = useToast();
  const {
    currentTrack,
    queue,
    isPlaying,
    currentTime,
    duration,
    volume,
    shuffle,
    repeatMode,
    library,
    outputs,
    activeDevice,
    selectedDeviceId,
    supportsSinkId,
    deviceStatusMsg,
    playbackError,
    clearPlaybackError,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    addToQueue,
    removeFromQueue,
    toggleFavorite,
    savePlaylist,
    deletePlaylist,
    selectOutputDevice,
    refreshAudioDevices,
  } = useMusicPlayer();

  const isOnline = useOnlineStatus();
  const [section, setSection] = useState<MusicSectionTab>(() => (isOnline ? 'home' : 'offline'));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('Semua');
  const [catalog, setCatalog] = useState<MusicTrack[]>([]);
  const [spotifyConfigured, setSpotifyConfigured] = useState(false);
  const [youtubeConfigured, setYoutubeConfigured] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [offlineEntries, setOfflineEntries] = useState<OfflineMusicEntry[]>(() => getOfflineMusicList());
  const [downloadingTrackId, setDownloadingTrackId] = useState<string | null>(null);

  // Playlist UI State
  const [showNewPlaylistForm, setShowNewPlaylistForm] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editingPlaylistName, setEditingPlaylistName] = useState('');
  const [addToPlTrack, setAddToPlTrack] = useState<MusicTrack | null>(null);

  useEffect(() => {
    if (!isOnline) {
      setLoadingCatalog(false);
      return;
    }
    let cancelled = false;
    setLoadingCatalog(true);
    const timer = setTimeout(() => {
      api
        .searchMusicCatalog(searchQuery, selectedGenre === 'Semua' ? '' : selectedGenre)
        .then((res) => {
          if (!cancelled) {
            setCatalog(res.tracks || []);
            setSpotifyConfigured(Boolean(res.spotifyConfigured));
            setYoutubeConfigured(Boolean(res.youtubeConfigured));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingCatalog(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedGenre, isOnline]);

  const recommendedTracks = useMemo(
    () => catalog.filter((t) => t.isRecommended || t.sourceProvider === 'youtube_music' || t.sourceProvider === 'audius_full').slice(0, 16),
    [catalog]
  );
  const popularTracks = useMemo(
    () => catalog.filter((t) => t.isPopular).slice(0, 16),
    [catalog]
  );
  const newReleaseTracks = useMemo(() => {
    const newer = catalog.filter((t) => t.isNewRelease);
    return (newer.length >= 4 ? newer : catalog).slice(0, 16);
  }, [catalog]);

  const artistGroups = useMemo(() => {
    const map = new Map<string, MusicTrack[]>();
    for (const t of catalog) {
      const list = map.get(t.artist) || [];
      list.push(t);
      map.set(t.artist, list);
    }
    return Array.from(map.entries());
  }, [catalog]);

  const albumGroups = useMemo(() => {
    const map = new Map<string, { cover?: string; artist: string; tracks: MusicTrack[] }>();
    for (const t of catalog) {
      const key = `${t.album} — ${t.artist}`;
      const existing = map.get(key) || { cover: t.coverUrl, artist: t.artist, tracks: [] };
      existing.tracks.push(t);
      map.set(key, existing);
    }
    return Array.from(map.entries());
  }, [catalog]);

  const DeviceIcon =
    activeDevice.category === 'bluetooth'
      ? Bluetooth
      : activeDevice.category === 'wired'
        ? Headphones
        : activeDevice.category === 'speaker'
          ? Speaker
          : Volume2;

  const offlineTrackIdSet = useMemo(() => new Set(offlineEntries.map((e) => e.track.id)), [offlineEntries]);
  const totalOfflineMb = useMemo(
    () => (offlineEntries.reduce((sum, e) => sum + (e.sizeBytes || 0), 0) / (1024 * 1024)).toFixed(1),
    [offlineEntries]
  );

  const handleDownloadTrack = async (track: MusicTrack) => {
    if (!track.downloadAllowed) {
      showError(
        'Hanya Streaming Online',
        track.youtubeVideoId
          ? 'Lagu YouTube Music hanya mendukung pemutaran streaming online sesuai kebijakan resmi YouTube. Gunakan tab filter "Gratis Unduh" untuk mengunduh & dengar offline.'
          : 'Artis lagu ini hanya mengizinkan streaming online. Pilih lagu berlabel "Gratis Unduh" untuk disimpan offline.'
      );
      return;
    }
    if (!isOnline) {
      showError('Butuh Internet', 'Sambungkan internet untuk mengunduh lagu baru ke penyimpanan offline.');
      return;
    }
    try {
      setDownloadingTrackId(track.id);
      await downloadAndSaveTrackOffline(track);
      setOfflineEntries(getOfflineMusicList());
      showSuccess('Tersimpan Offline', `"${track.title}" berhasil diunduh ke aplikasi & bisa didengarkan tanpa internet di tab Offline.`);
    } catch (err: any) {
      showError('Gagal Mengunduh', err?.message || 'Tidak dapat mengunduh audio lagu ini.');
    } finally {
      setDownloadingTrackId(null);
    }
  };

  const handleExportDeviceFile = async (entry: OfflineMusicEntry) => {
    const blob = await getOfflineAudioBlob(entry.track.id);
    if (!blob) {
      showError('File Tidak Ditemukan', 'Silakan unduh ulang lagu ini.');
      return;
    }
    triggerDeviceFileExport(entry.track, blob, entry.mimeType);
    showSuccess('Menyimpan ke Perangkat', `Mengunduh "${entry.track.title}" ke folder Unduhan perangkat.`);
  };

  const renderTrackRow = (track: MusicTrack, listContext: MusicTrack[]) => {
    const active = currentTrack?.id === track.id;
    const isFav = library?.favoriteIds?.includes(track.id) ?? false;
    const savedOffline = offlineTrackIdSet.has(track.id);
    const isDownloading = downloadingTrackId === track.id;
    return (
      <div
        key={track.id}
        className={`flex items-center justify-between gap-3 p-2.5 sm:p-3 rounded-2xl border transition ${
          active
            ? 'bg-violet-50 border-violet-300 shadow-xs'
            : 'bg-white border-slate-200/80 hover:border-violet-200'
        }`}
      >
        <div
          onClick={() => playTrack(track, listContext)}
          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
        >
          <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-900">
            <img
              src={track.coverUrl || '/assets/tamvesta_mascot.jpg'}
              alt={track.title}
              className="w-full h-full object-cover"
            />
            <div
              className={`absolute inset-0 bg-black/45 flex items-center justify-center transition ${
                active ? 'opacity-100' : 'opacity-0 hover:opacity-100'
              }`}
            >
              {active && isPlaying ? (
                <Pause className="w-5 h-5 text-white" />
              ) : (
                <Play className="w-5 h-5 text-white ml-0.5" />
              )}
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-xs sm:text-sm font-black truncate ${active ? 'text-violet-900' : 'text-slate-900'}`}>
              {track.title}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {track.artist} • {track.album} ({track.genre})
            </p>
            <span className="inline-flex items-center gap-1.5 mt-0.5 text-[9px] font-bold text-slate-400">
              <span>
                {track.licenseLabel} •{' '}
                {track.fullDurationSec && track.fullDurationSec > track.durationSec + 5
                  ? `Durasi asli ${formatSec(track.fullDurationSec)} (Putar ${formatSec(track.durationSec)})`
                  : formatSec(track.durationSec)}
              </span>
              {savedOffline && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-black">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Offline
                </span>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleFavorite(track)}
            className="p-2 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
            title={isFav ? 'Hapus dari Favorit' : 'Tambahkan ke Favorit'}
          >
            <Heart className={`w-4 h-4 ${isFav ? 'text-rose-500 fill-rose-500' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setAddToPlTrack(track)}
            className="p-2 rounded-xl hover:bg-violet-50 text-slate-500 hover:text-violet-700 transition"
            title="Tambahkan ke Playlist"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              addToQueue(track);
              showSuccess('Masuk Antrean', `"${track.title}" ditambahkan ke antrean putar.`);
            }}
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 transition"
            title="Tambahkan ke Antrean"
          >
            <ListMusic className="w-4 h-4" />
          </button>
          {track.externalUrl && (
            <a
              href={track.externalUrl}
              target="_blank"
              rel="noreferrer"
              className="p-2 rounded-xl hover:bg-violet-50 text-violet-600 transition"
              title="Buka di Halaman Resmi Penyedia Musik"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          {track.downloadAllowed && (
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => handleDownloadTrack(track)}
              className={`p-2 rounded-xl transition ${
                savedOffline
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'hover:bg-emerald-50 text-emerald-700'
              }`}
              title={savedOffline ? 'Tersimpan Offline (Unduh ulang)' : 'Download & Dengarkan Offline'}
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : savedOffline ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-5 pb-36">
      {/* Header + Audio Output Indicator */}
      <div className="bg-gradient-to-br from-slate-900 via-violet-950 to-indigo-950 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-violet-500/30 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
                title="Kembali"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="w-11 h-11 rounded-2xl bg-violet-500/30 border border-violet-400/50 flex items-center justify-center">
              <Music className="w-6 h-6 text-violet-200" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight">TAMVESTA MUSIC</h1>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                  {youtubeConfigured
                    ? 'YouTube Music Resmi (Full Song)'
                    : spotifyConfigured
                      ? 'Spotify + Full Song Resmi'
                      : 'Full Song Streaming Resmi'}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Pemutar musik modern Perguruan Tamansiswa Batam — Belajar & Berkreasi dengan Musik Legal
              </p>
            </div>
          </div>

          {/* Live Audio Device Detection Widget */}
          <div className="flex items-center gap-2 bg-white/10 border border-white/15 rounded-2xl px-3 py-2">
            <DeviceIcon className="w-4 h-4 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] text-slate-300 uppercase font-bold">Output Audio Aktif</p>
              {supportsSinkId && outputs.length > 1 ? (
                <select
                  value={selectedDeviceId}
                  onChange={(e) => selectOutputDevice(e.target.value)}
                  className="bg-transparent text-xs font-black text-white focus:outline-none max-w-[180px]"
                >
                  {outputs.map((d) => (
                    <option key={d.deviceId} value={d.deviceId} className="text-slate-900">
                      {d.label}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs font-black text-white truncate max-w-[180px]">{activeDevice.label}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => refreshAudioDevices()}
              className="p-1.5 rounded-lg hover:bg-white/15 text-slate-200"
              title="Deteksi ulang perangkat audio"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {deviceStatusMsg && (
          <div className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 text-xs font-bold">
            {deviceStatusMsg}
          </div>
        )}

        {!isOnline && (
          <div className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 text-xs font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <WifiOff className="w-4 h-4 shrink-0" /> Mode Offline Aktif — Putar lagu yang sudah diunduh di tab Offline ({offlineEntries.length}).
            </span>
            {section !== 'offline' && (
              <button
                type="button"
                onClick={() => setSection('offline')}
                className="px-2.5 py-1 rounded-lg bg-white text-slate-900 text-[10px] font-black shrink-0"
              >
                Buka Offline
              </button>
            )}
          </div>
        )}

        {playbackError && (
          <div className="px-3 py-2 rounded-xl bg-rose-500/25 border border-rose-400/40 text-rose-100 text-xs font-bold flex items-center justify-between gap-2">
            <span>{playbackError}</span>
            <button type="button" onClick={clearPlaybackError} className="text-[10px] font-black underline shrink-0">
              Tutup
            </button>
          </div>
        )}

        {/* Active Full Player Deck */}
        {currentTrack && (
          <div className="bg-black/30 rounded-2xl p-4 border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5 flex items-center gap-3 min-w-0">
              <img
                src={currentTrack.coverUrl || '/assets/tamvesta_mascot.jpg'}
                alt={currentTrack.title}
                className="w-16 h-16 rounded-2xl object-cover border border-white/20 shadow-lg shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-black text-white truncate">{currentTrack.title}</p>
                <p className="text-xs text-violet-200 truncate">{currentTrack.artist} • {currentTrack.album}</p>
                <p className="text-[10px] text-emerald-300 font-bold mt-0.5 truncate">{currentTrack.licenseLabel}</p>
              </div>
            </div>

            <div className="md:col-span-5 space-y-2">
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`p-2 rounded-xl transition ${shuffle ? 'bg-violet-500 text-white' : 'text-slate-300 hover:bg-white/10'}`}
                  title="Shuffle"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={prevTrack}
                  className="p-2 rounded-xl hover:bg-white/10 text-white transition"
                  title="Lagu Sebelumnya"
                >
                  <SkipBack className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-11 h-11 rounded-full bg-white text-slate-900 hover:scale-105 transition flex items-center justify-center shadow-lg"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={nextTrack}
                  className="p-2 rounded-xl hover:bg-white/10 text-white transition"
                  title="Lagu Berikutnya"
                >
                  <SkipForward className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  className={`p-2 rounded-xl transition relative ${
                    repeatMode !== 'off' ? 'bg-violet-500 text-white' : 'text-slate-300 hover:bg-white/10'
                  }`}
                  title={`Repeat: ${repeatMode}`}
                >
                  <Repeat className="w-4 h-4" />
                  {repeatMode === 'one' && (
                    <span className="absolute -top-1 -right-1 text-[8px] font-black bg-amber-400 text-slate-950 rounded-full w-3.5 h-3.5 flex items-center justify-center">
                      1
                    </span>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-300">
                <span>{formatSec(currentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(duration || currentTrack.durationSec || 0))}
                  value={Math.floor(currentTime)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="flex-1 h-1.5 accent-violet-400 cursor-pointer"
                />
                <span>{formatSec(duration || currentTrack.durationSec || 0)}</span>
              </div>
            </div>

            <div className="md:col-span-2 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-slate-300 shrink-0" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-full h-1.5 accent-emerald-400 cursor-pointer"
                title={`Volume ${Math.round(volume * 100)}%`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Search & Genre Filters */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari lagu berdasarkan judul, penyanyi, album, atau genre..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/25 text-xs sm:text-sm font-medium"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {['Semua', 'Gratis Unduh', 'Indonesia', 'Pop', 'K-Pop', 'Rock', 'Hip-Hop', 'R&B', 'Jazz', 'Lo-Fi', 'Electronic', 'Acoustic', 'Religi'].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGenre(g)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition ${
                selectedGenre === g
                  ? g === 'Gratis Unduh'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-violet-600 text-white shadow-sm'
                  : g === 'Gratis Unduh'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {g === 'Gratis Unduh' ? '⬇ Gratis Unduh (Offline)' : g}
            </button>
          ))}
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'home', label: 'Beranda & Rilis', icon: Sparkles },
          { id: 'offline', label: `Offline (${offlineEntries.length})`, icon: WifiOff },
          { id: 'playlists', label: `Playlist (${library?.playlists?.length || 0})`, icon: ListMusic },
          { id: 'favorites', label: `Favorit (${library?.favoriteTracks?.length || 0})`, icon: Heart },
          { id: 'recent', label: 'Baru Diputar', icon: Clock },
          { id: 'artists', label: 'Artis', icon: Mic2 },
          { id: 'albums', label: 'Album', icon: Disc },
          { id: 'queue', label: `Antrean (${queue.length}) & Audio`, icon: Headphones },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as MusicSectionTab)}
              className={`px-4 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap border transition ${
                section === tab.id
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section Body */}
      {section === 'offline' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-emerald-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <WifiOff className="w-4 h-4 text-emerald-600" /> Lagu Tersimpan Offline ({offlineEntries.length})
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Total penyimpanan lokal: {totalOfflineMb} MB • Dapat diputar tanpa koneksi internet kapan saja.
              </p>
            </div>
            {offlineEntries.length > 0 && (
              <button
                type="button"
                onClick={() => playTrack(offlineEntries[0].track, offlineEntries.map((e) => e.track))}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" /> Putar Semua Offline
              </button>
            )}
          </div>

          {offlineEntries.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-3">
              <p className="text-xs font-bold text-slate-600">
                Belum ada lagu yang diunduh untuk diputar offline.
              </p>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                Klik tombol filter <strong>⬇ Gratis Unduh (Offline)</strong> lalu tekan ikon unduh pada lagu yang Anda suka untuk menyimpannya di sini (termasuk opsi ekspor file ke HP/laptop).
              </p>
              {isOnline && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGenre('Gratis Unduh');
                    setSection('home');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black"
                >
                  Cari Lagu Gratis Unduh
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {offlineEntries.map((entry) => {
                const track = entry.track;
                const active = currentTrack?.id === track.id;
                const sizeMb = (entry.sizeBytes / (1024 * 1024)).toFixed(1);
                return (
                  <div
                    key={track.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition ${
                      active ? 'bg-emerald-50 border-emerald-400 shadow-xs' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div
                      onClick={() => playTrack(track, offlineEntries.map((e) => e.track))}
                      className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-xl bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                        <Music className="w-5 h-5 text-emerald-300" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-black text-slate-900 truncate">{track.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{track.artist}</p>
                        <p className="text-[10px] font-bold text-emerald-700">
                          Tersimpan Offline • {sizeMb} MB • {formatSec(track.durationSec)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => playTrack(track, offlineEntries.map((e) => e.track))}
                        className="p-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                        title={active && isPlaying ? 'Sedang diputar' : 'Putar Offline'}
                      >
                        {active && isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExportDeviceFile(entry)}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                        title="Simpan File Audio ke Perangkat"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = await removeOfflineTrack(track.id);
                          setOfflineEntries(updated);
                          showSuccess('Dihapus', `"${track.title}" dihapus dari penyimpanan offline.`);
                        }}
                        className="p-2 rounded-xl hover:bg-rose-50 text-rose-500"
                        title="Hapus dari Offline"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'home' && (
        <div className="space-y-6">
          {loadingCatalog ? (
            <div className="p-8 bg-white rounded-3xl border border-slate-200 text-center text-xs font-bold text-slate-500">
              Memuat katalog musik resmi TAMVESTA...
            </div>
          ) : (
            <>
              {searchQuery.trim() && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-black text-slate-900">Hasil Pencarian "{searchQuery}" ({catalog.length})</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {catalog.map((t) => renderTrackRow(t, catalog))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-violet-600" /> Rekomendasi Untukmu (Recommended)
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {recommendedTracks.map((t) => renderTrackRow(t, recommendedTracks))}
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-sm font-black text-slate-900">Musik Populer (Popular Music)</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {popularTracks.map((t) => renderTrackRow(t, popularTracks))}
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-sm font-black text-slate-900">Rilis Terbaru (New Releases)</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {newReleaseTracks.map((t) => renderTrackRow(t, newReleaseTracks))}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {section === 'playlists' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900">Playlist Saya</h2>
            <button
              type="button"
              onClick={() => setShowNewPlaylistForm((s) => !s)}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Buat Playlist Baru
            </button>
          </div>

          {showNewPlaylistForm && (
            <div className="bg-white rounded-2xl p-4 border border-violet-200 space-y-3">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Nama playlist (misal: Fokus Belajar Ujian)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              />
              <input
                type="text"
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder="Deskripsi singkat (opsional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewPlaylistForm(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!newPlaylistName.trim()) return;
                    await savePlaylist({ name: newPlaylistName.trim(), description: newPlaylistDesc.trim(), tracks: [] });
                    setNewPlaylistName('');
                    setNewPlaylistDesc('');
                    setShowNewPlaylistForm(false);
                    showSuccess('Playlist Dibuat', 'Playlist baru berhasil disimpan.');
                  }}
                  className="px-4 py-1.5 rounded-xl bg-violet-600 text-white text-xs font-black"
                >
                  Simpan Playlist
                </button>
              </div>
            </div>
          )}

          {(library?.playlists || []).length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 text-xs text-slate-500">
              Belum ada playlist. Buat playlist sendiri dan tambahkan lagu favoritmu!
            </div>
          ) : (
            <div className="space-y-4">
              {library!.playlists.map((pl: MusicPlaylist) => (
                <div key={pl.id} className="bg-white rounded-3xl p-4 border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={pl.coverUrl || '/assets/tamvesta_mascot.jpg'}
                        alt={pl.name}
                        className="w-12 h-12 rounded-2xl object-cover border border-slate-200"
                      />
                      <div>
                        {editingPlaylistId === pl.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editingPlaylistName}
                              onChange={(e) => setEditingPlaylistName(e.target.value)}
                              className="px-2 py-1 rounded-lg border border-violet-300 text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await savePlaylist({ id: pl.id, name: editingPlaylistName.trim() || pl.name, tracks: pl.tracks });
                                setEditingPlaylistId(null);
                              }}
                              className="p-1.5 bg-emerald-600 text-white rounded-lg"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPlaylistId(null)}
                              className="p-1.5 bg-slate-200 text-slate-700 rounded-lg"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <h3 className="font-black text-sm text-slate-900">{pl.name}</h3>
                        )}
                        <p className="text-[11px] text-slate-500">
                          {pl.tracks.length} Lagu {pl.description ? `• ${pl.description}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {pl.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => playTrack(pl.tracks[0], pl.tracks)}
                          className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5" /> Putar Semua
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlaylistId(pl.id);
                          setEditingPlaylistName(pl.name);
                        }}
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
                        title="Edit Nama Playlist"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePlaylist(pl.id)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600"
                        title="Hapus Playlist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {pl.tracks.length === 0 ? (
                    <p className="text-xs text-slate-400">Playlist kosong. Tekan ikon (+) pada lagu mana pun untuk menambahkannya ke sini.</p>
                  ) : (
                    <div className="space-y-2">
                      {pl.tracks.map((t) => (
                        <div key={t.id} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
                          <button
                            type="button"
                            onClick={() => playTrack(t, pl.tracks)}
                            className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                          >
                            <Play className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">{t.title}</p>
                              <p className="text-[10px] text-slate-500 truncate">{t.artist}</p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await savePlaylist({
                                id: pl.id,
                                name: pl.name,
                                tracks: pl.tracks.filter((x) => x.id !== t.id),
                              });
                            }}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                            title="Hapus lagu dari playlist"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'favorites' && (
        <div className="space-y-2.5">
          <h2 className="text-sm font-black text-slate-900">Lagu Favorit ({library?.favoriteTracks?.length || 0})</h2>
          {(library?.favoriteTracks || []).length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 text-xs text-slate-500">
              Belum ada lagu favorit. Ketuk ikon hati pada lagu mana pun untuk menyimpannya di sini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {library!.favoriteTracks.map((t) => renderTrackRow(t, library!.favoriteTracks))}
            </div>
          )}
        </div>
      )}

      {section === 'recent' && (
        <div className="space-y-2.5">
          <h2 className="text-sm font-black text-slate-900">Baru Saja Diputar</h2>
          {(library?.recentlyPlayed || []).length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 text-xs text-slate-500">
              Riwayat putar Anda masih kosong.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {library!.recentlyPlayed.map((item) =>
                renderTrackRow(
                  item.track,
                  library!.recentlyPlayed.map((r) => r.track)
                )
              )}
            </div>
          )}
        </div>
      )}

      {section === 'artists' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {artistGroups.map(([artist, tracks]) => (
            <div key={artist} className="bg-white rounded-3xl p-4 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                    <Mic2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate">{artist}</h3>
                    <p className="text-[11px] text-slate-500">{tracks.length} Lagu tersedia</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => playTrack(tracks[0], tracks)}
                  className="px-3 py-1.5 rounded-xl bg-violet-600 text-white text-[11px] font-black shrink-0"
                >
                  Putar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'albums' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {albumGroups.map(([albumKey, info]) => (
            <div key={albumKey} className="bg-white rounded-3xl p-4 border border-slate-200 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src={info.cover || '/assets/tamvesta_mascot.jpg'}
                  alt={albumKey}
                  className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate">{albumKey}</h3>
                  <p className="text-[11px] text-slate-500">{info.tracks.length} Track</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => playTrack(info.tracks[0], info.tracks)}
                className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" /> Putar Album
              </button>
            </div>
          ))}
        </div>
      )}

      {section === 'queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-3xl p-4 border border-slate-200 space-y-3">
            <h2 className="text-sm font-black text-slate-900">Antrean Putar ({queue.length})</h2>
            {queue.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Antrean lagu masih kosong.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {queue.map((t, idx) => (
                  <div key={`${t.id}_${idx}`} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100">
                    <button
                      type="button"
                      onClick={() => playTrack(t)}
                      className="flex items-center gap-2 min-w-0 text-left flex-1"
                    >
                      <span className="text-[10px] font-mono text-slate-400 w-5">{idx + 1}.</span>
                      <div className="min-w-0">
                        <p className={`text-xs font-bold truncate ${currentTrack?.id === t.id ? 'text-violet-700' : 'text-slate-900'}`}>
                          {t.title}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">{t.artist}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromQueue(idx)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                      title="Hapus dari antrean"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl p-4 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900">Deteksi Perangkat Audio Terhubung</h2>
              <button
                type="button"
                onClick={() => refreshAudioDevices()}
                className="px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Segarkan
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Sistem mendeteksi perangkat audio output aktif (Bluetooth Headset/TWS, Headphone Kabel, Speaker) secara otomatis tanpa izin tambahan yang tidak diperlukan.
            </p>
            <div className="space-y-2">
              {outputs.map((dev) => {
                const isSelected = dev.deviceId === activeDevice.deviceId;
                const Icon =
                  dev.category === 'bluetooth'
                    ? Bluetooth
                    : dev.category === 'wired'
                      ? Headphones
                      : dev.category === 'speaker'
                        ? Speaker
                        : Volume2;
                return (
                  <button
                    key={dev.deviceId}
                    type="button"
                    onClick={() => selectOutputDevice(dev.deviceId)}
                    className={`w-full flex items-center justify-between gap-2 p-3 rounded-2xl border text-left transition ${
                      isSelected ? 'bg-emerald-50 border-emerald-500 text-emerald-950' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-black truncate">{dev.label}</p>
                        <p className="text-[10px] text-slate-500 uppercase">{dev.category}</p>
                      </div>
                    </div>
                    {isSelected && <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Aktif</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Lagu ke Playlist */}
      {addToPlTrack && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h4 className="font-black text-sm text-slate-900">Tambahkan ke Playlist</h4>
              <button type="button" onClick={() => setAddToPlTrack(null)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-xs font-bold text-violet-800 truncate">{addToPlTrack.title} — {addToPlTrack.artist}</p>
            {(library?.playlists || []).length === 0 ? (
              <button
                type="button"
                onClick={async () => {
                  await savePlaylist({ name: 'Playlist Favorit', tracks: [addToPlTrack] });
                  setAddToPlTrack(null);
                  showSuccess('Ditambahkan', 'Lagu ditambahkan ke Playlist Favorit baru.');
                }}
                className="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-black"
              >
                + Buat "Playlist Favorit" & Tambahkan
              </button>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {library!.playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={async () => {
                      const merged = pl.tracks.some((t) => t.id === addToPlTrack.id) ? pl.tracks : [...pl.tracks, addToPlTrack];
                      await savePlaylist({ id: pl.id, name: pl.name, tracks: merged });
                      setAddToPlTrack(null);
                      showSuccess('Tersimpan', `Lagu ditambahkan ke "${pl.name}".`);
                    }}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:bg-violet-50 text-left"
                  >
                    <span className="text-xs font-bold text-slate-900">{pl.name}</span>
                    <span className="text-[10px] text-slate-500">{pl.tracks.length} Lagu</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
