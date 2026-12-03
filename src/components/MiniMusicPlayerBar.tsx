import React from 'react';
import { Play, Pause, SkipForward, SkipBack, Heart, Music, Bluetooth, Headphones, Speaker, Volume2 } from 'lucide-react';
import { useMusicPlayer } from '../context/MusicPlayerContext.tsx';

export const MiniMusicPlayerBar: React.FC<{ onOpenMusicPage?: () => void }> = ({ onOpenMusicPage }) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    library,
    activeDevice,
    togglePlay,
    nextTrack,
    prevTrack,
    seekTo,
    toggleFavorite,
  } = useMusicPlayer();

  if (!currentTrack) return null;

  const isFav = library?.favoriteIds?.includes(currentTrack.id) ?? false;
  const DeviceIcon =
    activeDevice.category === 'bluetooth'
      ? Bluetooth
      : activeDevice.category === 'wired'
        ? Headphones
        : activeDevice.category === 'speaker'
          ? Speaker
          : Volume2;

  return (
    <div className="fixed bottom-[72px] lg:bottom-4 left-2 right-2 lg:left-auto lg:right-6 lg:w-[440px] z-35 bg-[#082B55]/95 backdrop-blur-md text-white rounded-2xl border border-[#64B5F6]/40 shadow-2xl px-3 py-2">
      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onOpenMusicPage}
          className="flex items-center gap-2.5 min-w-0 text-left flex-1"
        >
          <img
            src={currentTrack.coverUrl || '/assets/tamvesta_mascot.jpg'}
            alt={currentTrack.title}
            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-white/20"
          />
          <div className="min-w-0">
            <p className="text-xs font-black truncate flex items-center gap-1">
              <Music className="w-3 h-3 text-[#64B5F6] shrink-0" />
              <span className="truncate">{currentTrack.title}</span>
            </p>
            <p className="text-[10px] text-[#E3F2FD]/80 truncate flex items-center gap-1.5">
              <span>{currentTrack.artist}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-0.5 text-[#64B5F6] font-semibold">
                <DeviceIcon className="w-2.5 h-2.5" />
                <span className="truncate max-w-[110px]">{activeDevice.label}</span>
              </span>
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleFavorite(currentTrack)}
            className="p-1.5 rounded-xl hover:bg-white/10 transition"
            title="Favorit"
          >
            <Heart className={`w-4 h-4 ${isFav ? 'text-rose-500 fill-rose-500' : 'text-slate-300'}`} />
          </button>
          <button type="button" onClick={prevTrack} className="p-1.5 rounded-xl hover:bg-white/10 transition" title="Sebelumnya">
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className="w-9 h-9 rounded-xl bg-[#2196F3] hover:bg-[#1976D2] text-white flex items-center justify-center shadow transition"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button type="button" onClick={nextTrack} className="p-1.5 rounded-xl hover:bg-white/10 transition" title="Berikutnya">
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Thin Seek Progress Bar */}
      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.floor(duration || currentTrack.durationSec || 180))}
          value={Math.floor(currentTime)}
          onChange={(e) => seekTo(Number(e.target.value))}
          className="w-full h-1 accent-[#64B5F6] cursor-pointer"
        />
      </div>
    </div>
  );
};
