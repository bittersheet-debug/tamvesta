import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  QrCode,
  Camera,
  CameraOff,
  Copy,
  Check,
  ShieldCheck,
  Search,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  CreditCard,
  SwitchCamera,
  RefreshCw,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../lib/api.ts';
import { UserProfileModal } from '../../components/UserProfileModal.tsx';
import { UserBadges } from '../../components/VerifiedBadge.tsx';
import { TsidCard } from '../../components/TsidCard.tsx';
import { ensurePermissionForFeature, openPermissionManager } from '../../lib/permissionService.ts';
import type { AttendanceEvent, ScanResultPayload } from '../../types/index.ts';

interface QrVerificationBanner {
  status: 'SUCCESS' | 'ALREADY_SCANNED' | 'FAILED';
  title: string;
  message: string;
  studentName?: string;
  tsidNumber?: string;
  eventName?: string;
  timeText?: string;
  profileUsername?: string;
}

export const StudentQrPage: React.FC<{
  onBack?: () => void;
  onOpenTsidCard?: () => void;
}> = ({ onBack, onOpenTsidCard }) => {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'my_qr' | 'scanner'>('my_qr');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Server validation & officer optional event check-in state
  const [dbCheckStatus, setDbCheckStatus] = useState<{
    checking: boolean;
    valid?: boolean;
    message?: string;
  }>({ checking: false });
  const [events, setEvents] = useState<AttendanceEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');

  // Camera scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [processingScan, setProcessingScan] = useState(false);
  const [scanResultBanner, setScanResultBanner] = useState<QrVerificationBanner | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scannedUsername, setScannedUsername] = useState<string | null>(null);

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const cooldownRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const scannerContainerId = 'tamvesta-qr-absen-reader';

  // Connected directly to database qrToken & TSID identity
  const qrContent =
    user?.qrToken ||
    (user?.id && user?.username ? `TAMVESTA:STUDENT:${user.id}:${user.username}` : '');
  const isOfficer = ['admin', 'osis', 'panitia', 'guru'].includes((user?.role || '').toLowerCase());

  useEffect(() => {
    refreshUser().catch(() => {});
    api
      .getAttendanceEvents()
      .then((evList) => {
        if (Array.isArray(evList)) {
          const openList = evList.filter((e) => e.isOpen);
          setEvents(openList.length ? openList : evList);
          if (openList[0]?.id) setSelectedEventId(openList[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!qrContent) return;
    QRCode.toDataURL(qrContent, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#082B55', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(console.error);
  }, [qrContent]);

  const stopCamera = useCallback(async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
      } catch (_) {}
    }
    setIsScanning(false);
  }, []);

  useEffect(() => {
    if (activeTab !== 'scanner') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab, stopCamera]);

  const handleValidateOwnQr = async () => {
    if (!qrContent) return;
    setDbCheckStatus({ checking: true });
    try {
      const res = await api.validateQrIdentity(qrContent);
      setDbCheckStatus({
        checking: false,
        valid: res.valid,
        message: res.message,
      });
    } catch (err: any) {
      setDbCheckStatus({
        checking: false,
        valid: false,
        message: err?.message || 'Gagal menghubungi database.',
      });
    }
  };

  const processDecodedQr = useCallback(
    async (rawText: string) => {
      const decoded = (rawText || '').trim();
      if (!decoded) return;
      const now = Date.now();
      if (processingRef.current) return;
      if (cooldownRef.current.code === decoded && now - cooldownRef.current.at < 2600) return;

      processingRef.current = true;
      setProcessingScan(true);
      cooldownRef.current = { code: decoded, at: now };

      try {
        // 1. If scanning an Event Check-in QR Code -> self check-in directly via DB
        if (decoded.startsWith('TAMVESTA:EVENT:')) {
          const res: ScanResultPayload = await api.selfCheckinAttendance({ qrData: decoded });
          if (res.status === 'SUCCESS') {
            setScanResultBanner({
              status: 'SUCCESS',
              title: 'BERHASIL ABSEN!',
              message: res.message,
              studentName: res.student?.name || user?.name,
              tsidNumber: res.student?.tsidNumber || user?.tsidNumber,
              eventName: res.event?.name,
              timeText: new Date(res.scanTime || Date.now()).toLocaleString('id-ID'),
            });
          } else if (res.status === 'ALREADY_SCANNED') {
            setScanResultBanner({
              status: 'ALREADY_SCANNED',
              title: 'ABSENSI GANDA DICEGAH',
              message: res.message,
              studentName: res.student?.name || user?.name,
              tsidNumber: res.student?.tsidNumber || user?.tsidNumber,
              eventName: res.event?.name,
            });
          } else {
            setScanResultBanner({
              status: 'FAILED',
              title: 'ABSENSI GAGAL',
              message: res.message || 'QR Kegiatan tidak valid atau sesi ditutup.',
            });
          }
          return;
        }

        // 2. If logged-in user is officer with an open event selected and scans TSID QR -> record attendance
        if (isOfficer && selectedEventId) {
          const scanRes = await api.scanQr({
            qrData: decoded,
            eventId: selectedEventId,
            isManualEntry: !decoded.startsWith('TAMVESTA:'),
          });
          if (scanRes.status === 'SUCCESS') {
            setScanResultBanner({
              status: 'SUCCESS',
              title: 'ABSENSI TERCATAT!',
              message: scanRes.message,
              studentName: scanRes.student?.name,
              tsidNumber: scanRes.student?.tsidNumber || scanRes.student?.username,
              eventName: scanRes.event?.name,
              timeText: new Date(scanRes.scanTime || Date.now()).toLocaleString('id-ID'),
            });
          } else if (scanRes.status === 'ALREADY_SCANNED') {
            setScanResultBanner({
              status: 'ALREADY_SCANNED',
              title: 'SISWA SUDAH ABSEN',
              message: scanRes.message,
              studentName: scanRes.student?.name,
              tsidNumber: scanRes.student?.tsidNumber,
              eventName: scanRes.event?.name,
            });
          } else {
            setScanResultBanner({
              status: 'FAILED',
              title: 'PEMINDAIAN DITOLAK',
              message: scanRes.message || 'QR Code TSID tidak valid.',
            });
          }
          return;
        }

        // 3. Otherwise validate TSID/Identity QR strictly against database
        const check = await api.validateQrIdentity(decoded);
        if (check.valid && check.user) {
          setScanResultBanner({
            status: 'SUCCESS',
            title: 'QR TSID VALID & TERDAFTAR',
            message: check.message,
            studentName: check.user.name,
            tsidNumber: check.user.tsidNumber || `@${check.user.username}`,
            profileUsername: check.user.username,
          });
        } else if (decoded.startsWith('tamvesta://profile/')) {
          const uname = decoded.replace('tamvesta://profile/', '').trim();
          setScannedUsername(uname);
        } else {
          setScanResultBanner({
            status: 'FAILED',
            title: 'QR TIDAK VALID',
            message: check.message || 'QR Code tidak terdaftar di database TAMVESTA.',
          });
        }
      } catch (err: any) {
        setScanResultBanner({
          status: 'FAILED',
          title: 'VALIDASI GAGAL',
          message: err?.message || 'Koneksi ke database gagal saat memvalidasi QR.',
        });
      } finally {
        setTimeout(() => {
          processingRef.current = false;
          setProcessingScan(false);
        }, 900);
      }
    },
    [isOfficer, selectedEventId, user]
  );

  const latestProcessRef = useRef(processDecodedQr);
  useEffect(() => {
    latestProcessRef.current = processDecodedQr;
  }, [processDecodedQr]);

  const startCamera = async (overrideCameraId?: string) => {
    setScannerError(null);
    const granted = await ensurePermissionForFeature('camera', 'Pemindai Kamera QR Absen E-TAMVESTA');
    if (!granted) {
      setScannerError('Izin kamera diperlukan untuk memindai QR Code. Izinkan akses kamera lalu coba lagi.');
      return;
    }

    try {
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode(scannerContainerId);
      }
      if (html5QrCodeRef.current.isScanning) {
        if (!overrideCameraId) {
          setIsScanning(true);
          return;
        }
        await html5QrCodeRef.current.stop();
      }

      let chosenId = overrideCameraId || selectedCameraId;
      try {
        const list = await Html5Qrcode.getCameras();
        if (Array.isArray(list) && list.length > 0) {
          setCameras(list.map((c) => ({ id: c.id, label: c.label || 'Kamera' })));
          if (!chosenId) {
            const backCam = list.find((c) => /back|rear|environment|belakang/i.test(c.label || ''));
            chosenId = (backCam || list[0]).id;
            setSelectedCameraId(chosenId);
          }
        }
      } catch (_) {}

      const config = {
        fps: 12,
        qrbox: { width: 220, height: 220 },
        aspectRatio: 1.0,
      };

      if (chosenId) {
        await html5QrCodeRef.current.start(
          chosenId,
          config,
          (text) => latestProcessRef.current(text),
          () => {}
        );
      } else {
        try {
          await html5QrCodeRef.current.start(
            { facingMode: 'environment' },
            config,
            (text) => latestProcessRef.current(text),
            () => {}
          );
        } catch {
          await html5QrCodeRef.current.start(
            { facingMode: 'user' },
            config,
            (text) => latestProcessRef.current(text),
            () => {}
          );
        }
      }
      setIsScanning(true);
    } catch {
      setScannerError('Kamera tidak dapat diakses. Pastikan izin kamera aktif di perangkat ini.');
      setIsScanning(false);
    }
  };

  const handleCopyQrToken = () => {
    if (!qrContent) return;
    navigator.clipboard.writeText(qrContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-5 py-4 space-y-5 pb-28 sm:pb-32 page-transition-enter">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#E3F2FD] text-xs font-extrabold shadow-xs transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
            <span>Beranda E-TAMVESTA</span>
          </button>
        )}

        {onOpenTsidCard && (
          <button
            type="button"
            onClick={onOpenTsidCard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#0D47A1] hover:bg-[#082B55] text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
          >
            <CreditCard className="w-4 h-4 text-[#64B5F6]" />
            <span>Kartu TSID Digital</span>
          </button>
        )}
      </div>

      {/* Mode Switcher: Identitas QR TSID vs Kamera Scanner */}
      <div className="flex bg-[#E3F2FD]/85 p-1.5 rounded-2xl border border-[#90CAF9]/60">
        <button
          type="button"
          onClick={() => setActiveTab('my_qr')}
          className={`flex-1 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'my_qr'
              ? 'bg-white text-[#0D47A1] shadow-sm'
              : 'text-[#082B55]/70 hover:text-[#082B55]'
          }`}
        >
          <QrCode className="w-4 h-4" />
          <span>QR Absen TSID Saya</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('scanner')}
          className={`flex-1 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'scanner'
              ? 'bg-white text-[#0D47A1] shadow-sm'
              : 'text-[#082B55]/70 hover:text-[#082B55]'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>Pindai Kamera QR</span>
        </button>
      </div>

      {activeTab === 'my_qr' ? (
        <div className="space-y-5">
          {/* Official Server-Bound QR Absen Panel */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#E3F2FD] shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[10px] font-black uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 text-[#2196F3]" /> Terverifikasi Database
                </span>
                <h2 className="text-base font-black text-[#082B55] mt-1">
                  Identitas QR Absensi Resmi
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                  user?.isActive !== false && user?.tsidStatus !== 'revoked'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {user?.isActive !== false && user?.tsidStatus !== 'revoked' ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5">
              <div className="p-3 bg-[#F4F8FF] rounded-3xl border-2 border-[#90CAF9]/70 shadow-inner shrink-0">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code TSID TAMVESTA"
                    className="w-44 h-44 object-contain rounded-xl bg-white p-1"
                  />
                ) : (
                  <div className="w-44 h-44 bg-slate-100 animate-pulse rounded-xl" />
                )}
              </div>

              <div className="flex-1 text-center sm:text-left space-y-2 min-w-0">
                <h3 className="text-base sm:text-lg font-black text-[#082B55] flex items-center justify-center sm:justify-start gap-1.5 flex-wrap">
                  <span>{user?.name}</span>
                  <UserBadges user={user} size="sm" />
                </h3>
                <p className="text-xs font-mono font-bold text-[#0D47A1]">
                  @{user?.username} {user?.kelas ? `• ${user.kelas}` : user?.jabatan ? `• ${user.jabatan}` : ''}
                </p>
                <div className="inline-block px-3 py-1.5 rounded-xl bg-[#E3F2FD] border border-[#90CAF9]/60">
                  <span className="text-[10px] font-bold uppercase text-[#0D47A1]/75 block">
                    Kode Identitas TSID
                  </span>
                  <span className="font-mono text-xs sm:text-sm font-black text-[#082B55]">
                    {user?.tsidNumber || `TSID-2026-${(user?.id || '').slice(-6).toUpperCase()}`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Tunjukkan QR Code ini ke Scanner OSIS/Sekolah saat absensi. Kode QR unik bertanda tangan kriptografi & divalidasi langsung oleh server.
                </p>

                <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleValidateOwnQr}
                    disabled={dbCheckStatus.checking}
                    className="px-3.5 py-2 rounded-xl bg-[#0D47A1] hover:bg-[#082B55] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${dbCheckStatus.checking ? 'animate-spin' : ''}`} />
                    <span>Validasi Database</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyQrToken}
                    className="px-3.5 py-2 rounded-xl bg-[#E3F2FD] hover:bg-blue-100 text-[#0D47A1] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Kode Disalin!' : 'Salin Token QR'}</span>
                  </button>
                </div>

                {dbCheckStatus.message && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                      dbCheckStatus.valid
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {dbCheckStatus.valid ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{dbCheckStatus.message}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {user && (
            <div className="bg-white rounded-3xl p-4 sm:p-6 border border-[#E3F2FD] shadow-sm">
              <TsidCard student={user} />
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Result Status Banner */}
          {scanResultBanner && (
            <div
              className={`rounded-3xl p-4 sm:p-5 border-2 shadow-sm space-y-2 animate-in zoom-in-95 ${
                scanResultBanner.status === 'SUCCESS'
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                  : scanResultBanner.status === 'ALREADY_SCANNED'
                  ? 'bg-amber-50 border-amber-400 text-amber-950'
                  : 'bg-rose-50 border-rose-400 text-rose-950'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {scanResultBanner.status === 'SUCCESS' ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  ) : scanResultBanner.status === 'ALREADY_SCANNED' ? (
                    <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
                  ) : (
                    <XCircle className="w-6 h-6 text-rose-600 shrink-0" />
                  )}
                  <div>
                    <h3 className="text-sm font-black">{scanResultBanner.title}</h3>
                    <p className="text-xs font-medium mt-0.5">{scanResultBanner.message}</p>
                  </div>
                </div>
                {scanResultBanner.profileUsername && (
                  <button
                    type="button"
                    onClick={() => setScannedUsername(scanResultBanner.profileUsername!)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-extrabold shrink-0 cursor-pointer"
                  >
                    Lihat Profil
                  </button>
                )}
              </div>
              {(scanResultBanner.studentName || scanResultBanner.eventName) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-black/10 text-xs">
                  {scanResultBanner.studentName && (
                    <p>
                      <strong>Nama:</strong> {scanResultBanner.studentName}
                    </p>
                  )}
                  {scanResultBanner.tsidNumber && (
                    <p className="font-mono">
                      <strong>TSID:</strong> {scanResultBanner.tsidNumber}
                    </p>
                  )}
                  {scanResultBanner.eventName && (
                    <p>
                      <strong>Kegiatan:</strong> {scanResultBanner.eventName}
                    </p>
                  )}
                  {scanResultBanner.timeText && (
                    <p>
                      <strong>Waktu:</strong> {scanResultBanner.timeText}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Camera Viewport Card */}
          <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-black text-sm text-[#082B55]">
                  Pemindai Kamera QR Absen (Android / Tablet / Desktop)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pindai QR Kegiatan untuk absen mandiri atau pindai Kartu TSID untuk validasi database.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {cameras.length > 1 && (
                  <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]">
                    <SwitchCamera className="w-3.5 h-3.5 text-[#0D47A1]" />
                    <select
                      value={selectedCameraId}
                      onChange={(e) => {
                        setSelectedCameraId(e.target.value);
                        if (isScanning) startCamera(e.target.value);
                      }}
                      className="bg-transparent text-xs font-bold text-[#082B55] max-w-[110px]"
                    >
                      {cameras.map((cam, idx) => (
                        <option key={cam.id} value={cam.id}>
                          {cam.label || `Kamera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => (isScanning ? stopCamera() : startCamera())}
                  className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs ${
                    isScanning
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#0D47A1] hover:bg-[#082B55] text-white'
                  }`}
                >
                  {isScanning ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                  <span>{isScanning ? 'Matikan Kamera' : 'Aktifkan Kamera'}</span>
                </button>
              </div>
            </div>

            {isOfficer && events.length > 0 && (
              <div className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD] space-y-1">
                <label className="block text-[11px] font-bold text-[#0D47A1]">
                  Mode Petugas ({user?.role.toUpperCase()}): Catat Absensi ke Kegiatan:
                </label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#90CAF9]/70 text-xs font-bold text-[#082B55]"
                >
                  <option value="">-- Hanya Validasi Identitas --</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.isOpen ? '🟢 ' : '🔴 '}
                      {ev.name} ({ev.eventDate})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scannerError && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>{scannerError}</span>
                <button
                  type="button"
                  onClick={() => openPermissionManager('camera', 'Kamera QR Absen')}
                  className="px-3 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] cursor-pointer"
                >
                  Pengaturan Izin Kamera
                </button>
              </div>
            )}

            <div className="relative bg-slate-900 rounded-2xl overflow-hidden min-h-[250px] flex items-center justify-center border border-slate-800">
              <div id={scannerContainerId} className="w-full max-w-sm mx-auto" />
              {!isScanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white bg-slate-900/90 space-y-3">
                  <Camera className="w-10 h-10 text-[#64B5F6]" />
                  <div>
                    <p className="text-sm font-black">Kamera Scanner Siap Digunakan</p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Tekan tombol di bawah untuk mengaktifkan kamera perangkat
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="px-4 py-2.5 rounded-xl bg-[#2196F3] hover:bg-[#1976D2] text-white text-xs font-black inline-flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Aktifkan Kamera QR</span>
                  </button>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualInput.trim()) {
                  processDecodedQr(manualInput.trim());
                }
              }}
              className="pt-2 border-t border-slate-100 space-y-2"
            >
              <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center">
                Atau Validasi Kode QR / Token Secara Manual:
              </span>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Tempel token TAMVESTA:TSID:... atau TAMVESTA:EVENT:..."
                    className="w-full pl-9 pr-3 py-2 bg-[#F4F8FF] border border-[#E3F2FD] rounded-xl text-xs font-medium text-[#082B55]"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
                <button
                  type="submit"
                  disabled={processingScan || !manualInput.trim()}
                  className="px-4 py-2 bg-[#0D47A1] hover:bg-[#082B55] disabled:opacity-40 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  {processingScan ? 'Validasi...' : 'Validasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
