import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import {
  applyAudioOutputSink,
  useAudioOutputDevices,
  type DetectedAudioDevice,
} from '../lib/audioDeviceService.ts';
import { useAuth } from './AuthContext.tsx';
import type { MusicPlaylist, MusicTrack, MusicUserLibrary } from '../types/index.ts';

export type RepeatMode = 'off' | 'all' | 'one';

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

  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [queue, setQueue] = useState<MusicTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [library, setLibrary] = useState<MusicUserLibrary | null>(null);

  const handleExternalDisconnect = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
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

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('durationchange', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('durationchange', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
    };
  }, []);

  const playTrack = useCallback(
    (track: MusicTrack, list?: MusicTrack[]) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (Array.isArray(list) && list.length > 0) {
        setQueue(list);
      } else if (!queue.some((q) => q.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSec || 0);

      const src = track.audioUrl || track.previewUrl || '';
      if (src && audio.src !== src) {
        audio.src = src;
      }
      if (selectedDeviceId && selectedDeviceId !== 'default') {
        applyAudioOutputSink(audio, selectedDeviceId).catch(() => {});
      }
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      if (user) {
        api.recordRecentlyPlayedMusic(track).then(setLibrary).catch(() => {});
      }
    },
    [queue, selectedDeviceId, user]
  );

  const nextTrack = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (repeatMode === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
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
        setIsPlaying(false);
        return;
      }
    }
    playTrack(queue[nextIdx]);
  }, [currentTrack, queue, repeatMode, shuffle, playTrack]);

  // Attach ended handler synced with nextTrack
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => nextTrack();
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [nextTrack]);

  const prevTrack = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
    playTrack(queue[prevIdx]);
  }, [currentTrack, queue, playTrack]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const seekTo = useCallback((sec: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, sec);
    setCurrentTime(audioRef.current.currentTime);
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.min(1, Math.max(0, vol));
    setVolumeState(clamped);
    if (audioRef.current) audioRef.current.volume = clamped;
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
    </MusicPlayerContext.Provider>
  );
};

export function useMusicPlayer() {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) throw new Error('useMusicPlayer must be used inside MusicPlayerProvider');
  return ctx;
}
