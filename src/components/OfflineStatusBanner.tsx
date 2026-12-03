import React, { useEffect, useState } from 'react';
import { WifiOff, Wifi, X } from 'lucide-react';
import { useOnlineStatus } from '../lib/onlineStatus.ts';

export const OfflineStatusBanner: React.FC = () => {
  const online = useOnlineStatus();
  const [wasOffline, setWasOffline] = useState(false);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    if (!online) {
      setWasOffline(true);
      setShowReconnected(false);
    } else if (wasOffline) {
      setShowReconnected(true);
      const timer = setTimeout(() => {
        setShowReconnected(false);
        setWasOffline(false);
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [online, wasOffline]);

  if (online && !showReconnected) return null;

  if (!online) {
    return (
      <div className="bg-amber-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-md relative z-50">
        <WifiOff className="w-4 h-4 shrink-0" />
        <span className="text-center leading-snug">
          Mode Offline Aktif — Data tersimpan tetap dapat dibuka. Posting, upload foto/video, dan absensi QR memerlukan koneksi internet.
        </span>
      </div>
    );
  }

  return (
    <div className="bg-[#0D47A1] text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-md relative z-50">
      <Wifi className="w-4 h-4 shrink-0 text-[#64B5F6]" />
      <span>Koneksi internet kembali terhubung. Sinkronisasi data siap dijalankan.</span>
      <button
        type="button"
        onClick={() => setShowReconnected(false)}
        className="ml-2 p-0.5 rounded hover:bg-white/20"
        title="Tutup"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
