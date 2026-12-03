import React, { useState, useEffect, useRef } from 'react';
import {
  QrCode,
  Camera,
  Copy,
  Check,
  School,
  Sparkles,
  User,
  ShieldCheck,
  Search,
  Upload,
  ArrowLeft,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { useAuth } from '../../context/AuthContext.tsx';
import { UserProfileModal } from '../../components/UserProfileModal.tsx';
import { UserBadges } from '../../components/VerifiedBadge.tsx';
import { TsidCard } from '../../components/TsidCard.tsx';
import { ensurePermissionForFeature } from '../../lib/permissionService.ts';

export const StudentQrPage: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'my_qr' | 'scanner'>('my_qr');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Scanner state
  const [scannedUsername, setScannedUsername] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  // Safe QR payload without password or secrets
  const qrContent = user ? `tamvesta://profile/${user.username}` : '';

  useEffect(() => {
    if (qrContent) {
      QRCode.toDataURL(qrContent, {
        width: 320,
        margin: 2,
        color: {
          dark: '#082B55',
          light: '#ffffff',
        },
      })
        .then(setQrDataUrl)
        .catch(console.error);
    }
  }, [qrContent]);

  // Setup html5-qrcode scanner when scanner tab is opened (Just-in-Time Camera permission)
  useEffect(() => {
    if (activeTab === 'scanner') {
      const scannerId = 'tamvesta-qr-reader';
      let cancelled = false;
      const timer = setTimeout(async () => {
        const granted = await ensurePermissionForFeature('camera', 'Pindai QR Kartu Siswa');
        if (cancelled || !granted) {
          if (!granted) setScannerError('Izin kamera diperlukan untuk memindai QR Code.');
          return;
        }
        try {
          const scanner = new Html5QrcodeScanner(
            scannerId,
            {
              fps: 10,
              qrbox: { width: 250, height: 250 },
              rememberLastUsedCamera: true,
            },
            false
          );

          scanner.render(
            (decodedText) => {
              handleProcessScannedText(decodedText);
            },
            () => {}
          );

          scannerRef.current = scanner;
        } catch (err: any) {
          console.warn('Scanner init error:', err);
          setScannerError('Kamera tidak dapat diakses atau izin belum diberikan.');
        }
      }, 200);

      return () => {
        cancelled = true;
        clearTimeout(timer);
        if (scannerRef.current) {
          scannerRef.current.clear().catch(console.error);
        }
      };
    }
  }, [activeTab]);

  const handleProcessScannedText = (text: string) => {
    let username = '';
    if (text.startsWith('tamvesta://profile/')) {
      username = text.replace('tamvesta://profile/', '').trim();
    } else if (text.startsWith('tamvesta://student/')) {
      username = text.replace('tamvesta://student/', '').trim();
    } else if (text.startsWith('TAMVESTA:TSID:') || text.startsWith('TAMVESTA:STUDENT:')) {
      const parts = text.split(':');
      username = parts[2] || '';
    } else {
      username = text.trim();
    }

    if (username) {
      setScannedUsername(username);
    }
  };

  const handleCopyQrLink = () => {
    if (qrContent) {
      navigator.clipboard.writeText(qrContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-5 pb-24 page-transition-enter">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#E3F2FD] text-xs font-extrabold shadow-xs transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
          <span>Kembali ke E-TAMVESTA</span>
        </button>
      )}
      {/* Top Tabs */}
      <div className="flex bg-[#E3F2FD]/75 p-1.5 rounded-2xl border border-[#E3F2FD]">
        <button
          onClick={() => setActiveTab('my_qr')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
            activeTab === 'my_qr'
              ? 'bg-white text-[#0D47A1] shadow-sm'
              : 'text-[#082B55]/70 hover:text-[#082B55]'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>TSID & QR Saya</span>
        </button>

        <button
          onClick={() => setActiveTab('scanner')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition ${
            activeTab === 'scanner'
              ? 'bg-white text-[#0D47A1] shadow-sm'
              : 'text-[#082B55]/70 hover:text-[#082B55]'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>Pindai QR Teman</span>
        </button>
      </div>

      {activeTab === 'my_qr' ? (
        /* ---------------- OFFICIAL TSID + MY QR STUDENT CARD ---------------- */
        <div className="space-y-6">
          {user && (
            <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xl">
              <TsidCard student={user} />
            </div>
          )}

          <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200 shadow-sm relative overflow-hidden flex flex-col items-center text-center">
            {/* Header Sekolah */}
            <div className="w-full pb-4 border-b border-slate-100 flex items-center justify-between text-left">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl overflow-hidden border border-blue-500/20 shadow-xs">
                  <img
                    src="/assets/tamvesta_mascot.jpg"
                    alt="Logo"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h3 className="font-black text-xs sm:text-sm text-slate-900">
                    TAUTAN PROFIL QR SOSIAL
                  </h3>
                  <p className="text-[10px] text-blue-700 font-bold uppercase tracking-wider">
                    Perguruan Tamansiswa Batam
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold border border-blue-200">
                Sosial
              </span>
            </div>

            {/* Student Info */}
            <div className="my-4 flex flex-col items-center">
              <h2 className="text-base font-black text-slate-900 flex items-center justify-center gap-1.5 flex-wrap">
                <span>{user?.name}</span>
                <UserBadges user={user} size="md" />
              </h2>
              <p className="text-xs text-slate-500 font-mono mt-0.5">@{user?.username}</p>
            </div>

            {/* QR Code Graphic */}
            <div className="p-3 bg-white rounded-2xl border-2 border-blue-500/20 shadow-inner">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Student Profile QR Code"
                  className="w-40 h-40 object-contain mx-auto"
                />
              ) : (
                <div className="w-40 h-40 bg-slate-100 animate-pulse rounded-xl" />
              )}
            </div>

            <div className="flex justify-center mt-4">
              <button
                onClick={handleCopyQrLink}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 transition"
              >
                {copied ? <Check className="w-4 h-4 text-blue-600" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Tautan QR Disalin!' : 'Salin Tautan Profil QR'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ---------------- SCANNER TAB ---------------- */
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="text-center">
              <h3 className="font-black text-sm text-slate-900">
                Pindai QR Code Siswa atau Guru
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Arahkan kamera ke kartu QR teman Anda untuk langsung melihat profilnya
              </p>
            </div>

            {/* html5-qrcode scanner viewport */}
            <div
              id="tamvesta-qr-reader"
              className="rounded-2xl overflow-hidden border border-slate-200"
            />

            {scannerError && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
                {scannerError}
              </div>
            )}

            {/* Manual Username Search as Fallback */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <span className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider text-center">
                Atau Cari Berdasarkan Username:
              </span>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Ketik username siswa (misal: bintang.siswa)"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
                <button
                  onClick={() => {
                    if (manualInput.trim()) {
                      setScannedUsername(manualInput.trim());
                    }
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition"
                >
                  Buka
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profile Modal when scanned */}
      {scannedUsername && (
        <UserProfileModal
          isOpen={true}
          username={scannedUsername}
          currentUserId={user?.id}
          onClose={() => setScannedUsername(null)}
        />
      )}
    </div>
  );
};
