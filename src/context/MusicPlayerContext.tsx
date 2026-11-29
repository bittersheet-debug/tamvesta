import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import {
  applyAudioOutputSink,
  useAudioOutputDevices,
  type DetectedAudioDevice,
} from '../lib/audioDeviceService.ts';
import { getOfflineAudioBlob } from '../lib/offlineMusicStorage.ts';
import { isAppOnline } from '../lib/onlineStatus.ts';
import { useAuth } from './AuthContext.tsx';
import type { MusicPlaylist, MusicTrack, MusicUserLibrary } from '../types/index.ts';

export type RepeatMode = 'off' | 'all' | 'one';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<any> | null = null;
function loadYouTubeIframeApi(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {}
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

interface MusicPlayerContextValue {
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  library: MusicUserLibrary | null;
  outputs: DetectedAudioDevice[];
  activeDevice: DetectedAudioDevice;
  selectedDeviceId: string;
  supportsSinkId: boolean;
  deviceStatusMsg: string | null;
  playbackError: string | null;
  clearPlaybackError: () => void;
  playTrack: (track: MusicTrack, list?: MusicTrack[]) => void;
  togglePlay: () => void;
  pause: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (track: MusicTrack) => void;
  removeFromQueue: (index: number) => void;
  toggleFavorite: (track: MusicTrack) => Promise<void>;
  savePlaylist: (payload: { id?: string; name: string; description?: string; tracks?: MusicTrack[] }) => Promise<MusicPlaylist>;
  deletePlaylist: (id: string) => Promise<void>;
  refreshLibrary: () => Promise<void>;
  selectOutputDevice: (deviceId: string) => Promise<void>;
  refreshAudioDevices: () => Promise<void>;
}

const MusicPlayerContext = createContext<MusicPlayerContextValue | null>(null);

export const MusicPlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const pendingYtVideoIdRef = useRef<string | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [library, setLibrary] = useState<MusicUserLibrary | null>(null);
  const [ytMinimized, setYtMinimized] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const currentTrackRef = useRef<MusicTrack | null>(null);
  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  const volumeRef = useRef(volume);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const handleExternalDisconnect = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    try {
      ytPlayerRef.current?.pauseVideo?.();
    } catch {}
    setIsPlaying(false);
  }, []);

  const {
    outputs,
    selectedDeviceId,
    setSelectedDeviceId,
    activeDevice,
    supportsSinkId,
    statusMessage,
    refreshDevices,
  } = useAudioOutputDevices(handleExternalDisconnect);

  const refreshLibrary = useCallback(async () => {
    if (!user) return;
    try {
      const lib = await api.getMusicLibrary();
      setLibrary(lib);
    } catch {
      // ignore offline
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshLibrary();
    } else {
      audioRef.current?.pause();
      try {
        ytPlayerRef.current?.stopVideo?.();
      } catch {}
      setIsPlaying(false);
      setCurrentTrack(null);
      setLibrary(null);
    }
  }, [user, refreshLibrary]);

  // Initialize persistent HTMLAudioElement once
  useEffect(() => {
    const audio = new Audio();
    audio.volume = volume;
    audioRef.current = audio;

    const onTime = () => {
      if (!currentTrackRef.current?.youtubeVideoId) {
        setCurrentTime(audio.currentTime || 0);
      }
    };
    const onMeta = () => {
      if (!currentTrackRef.current?.youtubeVideoId && Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => {
      if (!currentTrackRef.current?.youtubeVideoId) setIsPlaying(true);
    };
    const onPause = () => {
      if (!currentTrackRef.current?.youtubeVideoId) setIsPlaying(false);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.pause();
      if (activeBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        } catch {}
        activeBlobUrlRef.current = null;
      }
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, []);

  const nextTrackRef = useRef<() => void>(() => {});

  const startOrLoadYouTube = useCallback(async (videoId: string) => {
    pendingYtVideoIdRef.current = videoId;
    const YT = await loadYouTubeIframeApi().catch(() => null);
    if (!YT?.Player || !ytContainerRef.current) return;

    if (ytPlayerRef.current?.loadVideoById) {
      try {
        ytPlayerRef.current.setVolume?.(Math.round(volumeRef.current * 100));
        ytPlayerRef.current.loadVideoById(videoId);
        return;
      } catch {}
    }

    ytPlayerRef.current = new YT.Player(ytContainerRef.current, {
      height: '100%',
      width: '100%',
      videoId,
      playerVars: {
        autoplay: 1,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
      },
      events: {
        onReady: (ev: any) => {
          try {
            ev.target.setVolume(Math.round(volumeRef.current * 100));
            const targetId = pendingYtVideoIdRef.current || videoId;
            if (targetId && targetId !== videoId) {
              ev.target.loadVideoById(targetId);
            } else {
              ev.target.playVideo();
            }
          } catch {}
        },
        onStateChange: (ev: any) => {
          if (!currentTrackRef.current?.youtubeVideoId) return;
          if (ev.data === 1) {
            setIsPlaying(true);
            try {
              const d = ev.target.getDuration?.();
              if (d > 0) setDuration(d);
            } catch {}
          } else if (ev.data === 2) {
            setIsPlaying(false);
          } else if (ev.data === 0) {
            nextTrackRef.current();
          }
        },
      },
    });
  }, []);

  // Poll live YouTube progress while playing a YouTube Music track
  useEffect(() => {
    if (!currentTrack?.youtubeVideoId || !isPlaying) return;
    const timer = setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const cur = p.getCurrentTime?.();
        const dur = p.getDuration?.();
        if (typeof cur === 'number' && !Number.isNaN(cur)) setCurrentTime(cur);
        if (typeof dur === 'number' && dur > 0) setDuration(dur);
      } catch {}
    }, 300);
    return () => clearInterval(timer);
  }, [currentTrack?.youtubeVideoId, isPlaying]);

  const playTrack = useCallback(
    async (track: MusicTrack, list?: MusicTrack[]) => {
      const audio = audioRef.current;
      setPlaybackError(null);

      // Check local IndexedDB offline cache first so downloaded songs always play even offline
      const offlineBlob = await getOfflineAudioBlob(track.id);
      if (!offlineBlob && !isAppOnline()) {
        setPlaybackError(
          `Sedang offline. "${track.title}" belum tersimpan offline — buka tab Offline untuk memutar lagu yang sudah diunduh.`
        );
        return;
      }

      if (Array.isArray(list) && list.length > 0) {
        setQueue(list);
      } else if (!queue.some((q) => q.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }

      // Clean up any previous local blob URL
      if (activeBlobUrlRef.current) {
        try {
          URL.revokeObjectURL(activeBlobUrlRef.current);
        } catch {}
        activeBlobUrlRef.current = null;
      }

      if (offlineBlob && audio) {
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
        const localUrl = URL.createObjectURL(offlineBlob);
        activeBlobUrlRef.current = localUrl;
        const offlineTrack: MusicTrack = { ...track, youtubeVideoId: undefined };
        setCurrentTrack(offlineTrack);
        setCurrentTime(0);
        setDuration(track.durationSec || 0);
        audio.src = localUrl;
        if (selectedDeviceId && selectedDeviceId !== 'default') {
          applyAudioOutputSink(audio, selectedDeviceId).catch(() => {});
        }
        audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        return;
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSec || 0);

      if (track.youtubeVideoId) {
        audio?.pause();
        setIsPlaying(true);
        startOrLoadYouTube(track.youtubeVideoId);
      } else {
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
        if (!audio) return;
        const src = track.audioUrl || track.previewUrl || '';
        if (src && audio.src !== src) {
          audio.src = src;
        }
        if (selectedDeviceId && selectedDeviceId !== 'default') {
          applyAudioOutputSink(audio, selectedDeviceId).catch(() => {});
        }
        audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }

      if (user && isAppOnline()) {
        api.recordRecentlyPlayedMusic(track).then(setLibrary).catch(() => {});
      }
    },
    [queue, selectedDeviceId, startOrLoadYouTube, user]
  );

  const nextTrack = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (repeatMode === 'one') {
      if (currentTrack.youtubeVideoId) {
        try {
          ytPlayerRef.current?.seekTo?.(0, true);
          ytPlayerRef.current?.playVideo?.();
        } catch {}
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    let nextIdx = idx + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === idx);
    } else if (nextIdx >= queue.length) {
      if (repeatMode === 'all') nextIdx = 0;
      else {
        audioRef.current?.pause();
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
        setIsPlaying(false);
        return;
      }
    }
    playTrack(queue[nextIdx]);
  }, [currentTrack, queue, repeatMode, shuffle, playTrack]);

  useEffect(() => {
    nextTrackRef.current = nextTrack;
  }, [nextTrack]);

  // Attach ended handler synced with nextTrack for HTML5 audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (!currentTrackRef.current?.youtubeVideoId) nextTrack();
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (currentTime > 3) {
      if (currentTrack.youtubeVideoId) {
        try {
          ytPlayerRef.current?.seekTo?.(0, true);
        } catch {}
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
    playTrack(queue[prevIdx]);
  }, [currentTrack, currentTime, queue, playTrack]);

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (currentTrack.youtubeVideoId) {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        if (isPlaying) {
          p.pauseVideo?.();
          setIsPlaying(false);
        } else {
          p.playVideo?.();
          setIsPlaying(true);
        }
      } catch {}
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack, isPlaying]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    try {
      ytPlayerRef.current?.pauseVideo?.();
    } catch {}
    setIsPlaying(false);
  }, []);

  const seekTo = useCallback((sec: number) => {
    const target = Math.max(0, sec);
    if (currentTrackRef.current?.youtubeVideoId) {
      try {
        ytPlayerRef.current?.seekTo?.(target, true);
        setCurrentTime(target);
      } catch {}
      return;
    }
    if (!audioRef.current) return;
    audioRef.current.currentTime = target;
    setCurrentTime(audioRef.current.currentTime);
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.min(1, Math.max(0, vol));
    setVolumeState(clamped);
    if (audioRef.current) audioRef.current.volume = clamped;
    try {
      ytPlayerRef.current?.setVolume?.(Math.round(clamped * 100));
    } catch {}
  }, []);

  const selectOutputDevice = useCallback(
    async (deviceId: string) => {
      setSelectedDeviceId(deviceId);
      await applyAudioOutputSink(audioRef.current, deviceId);
    },
    [setSelectedDeviceId]
  );

  const toggleFavorite = useCallback(async (track: MusicTrack) => {
    const updated = await api.toggleFavoriteMusic(track);
    setLibrary(updated);
  }, []);

  const savePlaylist = useCallback(
    async (payload: { id?: string; name: string; description?: string; tracks?: MusicTrack[] }) => {
      const pl = await api.saveMusicPlaylist(payload);
      await refreshLibrary();
      return pl;
    },
    [refreshLibrary]
  );

  const deletePlaylist = useCallback(
    async (id: string) => {
      await api.deleteMusicPlaylist(id);
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const hasYoutubeActive = Boolean(currentTrack?.youtubeVideoId);

  return (
    <MusicPlayerContext.Provider
      value={{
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
        deviceStatusMsg: statusMessage,
        playbackError,
        clearPlaybackError: () => setPlaybackError(null),
        playTrack,
        togglePlay,
        pause,
        nextTrack,
        prevTrack,
        seekTo,
        setVolume,
        toggleShuffle: () => setShuffle((s) => !s),
        cycleRepeat: () => setRepeatMode((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
        addToQueue: (track) => setQueue((prev) => (prev.some((q) => q.id === track.id) ? prev : [...prev, track])),
        removeFromQueue: (idx) => setQueue((prev) => prev.filter((_, i) => i !== idx)),
        toggleFavorite,
        savePlaylist,
        deletePlaylist,
        refreshLibrary,
        selectOutputDevice,
        refreshAudioDevices: async () => {
          await refreshDevices();
        },
      }}
    >
      {children}
      {/* Docked official YouTube IFrame host (required visible per YouTube Player guidelines & mobile WebView audio continuity) */}
      <div
        className={`fixed right-2.5 sm:right-5 z-30 transition-all duration-200 rounded-2xl overflow-hidden shadow-2xl border border-violet-500/40 bg-black ${
          hasYoutubeActive
            ? ytMinimized
              ? 'bottom-[138px] w-28 h-16 opacity-95'
              : 'bottom-[138px] w-44 sm:w-56 h-26 sm:h-32 opacity-100'
            : 'pointer-events-none opacity-0 w-1 h-1 -left-full bottom-0'
        }`}
      >
        {hasYoutubeActive && (
          <button
            type="button"
            onClick={() => setYtMinimized((m) => !m)}
            className="absolute top-1 right-1 z-10 px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[9px] font-bold hover:bg-violet-600 transition"
            title={ytMinimized ? 'Perbesar player YouTube' : 'Perkecil player YouTube'}
          >
            {ytMinimized ? 'Perbesar' : 'Perkecil'}
          </button>
        )}
        <div ref={ytContainerRef} className="w-full h-full" />
      </div>
    </MusicPlayerContext.Provider>
  );
};

export function useMusicPlayer() {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) throw new Error('useMusicPlayer must be used inside MusicPlayerProvider');
  return ctx;
}
