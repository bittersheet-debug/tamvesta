import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Download,
  Users,
  Search,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  Calendar,
  MapPin,
  ChevronRight,
  UserCheck,
  Laptop,
  Lock,
  Unlock,
  ArrowLeft,
  Plus,
  X,
  SwitchCamera,
  WifiOff,
  QrCode,
  History,
  CreditCard,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import QRCode from 'qrcode';
import confetti from 'canvas-confetti';
import { api } from '../../lib/api.ts';
import { isAppOnline } from '../../lib/onlineStatus.ts';
import { ensurePermissionForFeature, openPermissionManager } from '../../lib/permissionService.ts';
import type { AttendanceEvent, AttendanceRecord, AttendanceScanLog, ScanResultPayload, User } from '../../types/index.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';

// Simple synthesized beep sound using Web Audio API
function playScanSound(isSuccess: boolean) {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (isSuccess) {
      osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.15); // E6 note
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      osc.frequency.setValueAtTime(200, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch (e) {
    // Audio might be blocked by browser autoplay policy until user gesture
  }
}

export const ScannerPage: React.FC<{ onBackToDashboard?: () => void; autoStartCamera?: boolean }> = ({
  onBackToDashboard,
  autoStartCamera = false,
}) => {
  const { user } = useAuth();
  const [events, setEvents] = useState<(AttendanceEvent & { totalAttendees?: number })[]>([]);
  const { showSuccess, showError } = useToast();
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [scanLogs, setScanLogs] = useState<AttendanceScanLog[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  // Scanner states
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [lastScanResult, setLastScanResult] = useState<ScanResultPayload | null>(null);
  const [lastScannedRaw, setLastScannedRaw] = useState<string>('');
  const [manualCode, setManualCode] = useState('');
  const [processingScan, setProcessingScan] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [presentCount, setPresentCount] = useState(0);
  const [absentCount, setAbsentCount] = useState(0);
  const [absentStudents, setAbsentStudents] = useState<Partial<User>[]>([]);
  const [rightListTab, setRightListTab] = useState<'hadir' | 'belum' | 'riwayat_scan'>('hadir');
  const [showEventQrModal, setShowEventQrModal] = useState(false);
  const [eventQrDataUrl, setEventQrDataUrl] = useState('');

  // Quick Event Creator Modal State
  const [showNewEventModal, setShowNewEventModal] = useState(false);
  const [newEventName, setNewEventName] = useState('');
  const [newEventDate, setNewEventDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [newEventStart, setNewEventStart] = useState('08:00');
  const [newEventEnd, setNewEventEnd] = useState('15:00');
  const [newEventLocation, setNewEventLocation] = useState('Perguruan Tamansiswa Batam');
  const [creatingEvent, setCreatingEvent] = useState(false);

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const scanCooldownRef = useRef<{ qr: string; at: number }>({ qr: '', at: 0 });
  const autoStartAttemptedRef = useRef(false);
  const scannerContainerId = 'tamvesta-qr-reader-laptop';

  // Load events
  const loadEvents = async () => {
    try {
      const data = await api.getAttendanceEvents();
      setEvents(data);
      if (data.length > 0 && !selectedEventId) {
        const active = data.find((e) => e.isOpen) || data[0];
        setSelectedEventId(active.id);
      }
    } catch (err) {
      console.error('Failed to load attendance events:', err);
    } finally {
      setLoadingEvents(false);
    }
  };

  // Load records + full absent vs present counts + scan logs for selected event
  const loadRecords = async (eventId: string) => {
    if (!eventId) return;
    try {
      const [report, logs] = await Promise.all([
        api.getAttendanceEventReport(eventId),
        api.getAttendanceScanLogs(eventId).catch(() => [] as AttendanceScanLog[]),
      ]);
      setRecords(report.records || []);
      setPresentCount(report.presentCount ?? (report.records || []).length);
      setAbsentCount(report.absentCount ?? 0);
      setAbsentStudents(report.absentStudents || []);
      setScanLogs(Array.isArray(logs) ? logs : []);
    } catch {
      try {
        const data = await api.getAttendanceRecords(eventId);
        setRecords(data);
        setPresentCount(data.length);
      } catch (err) {
        console.error('Failed to load attendance records:', err);
      }
    }
  };

  useEffect(() => {
    loadEvents();
    const onSync = (e: any) => {
      const entity = e?.detail?.entity;
      if (!entity || entity === 'events' || entity === 'attendance' || entity === 'system') {
        loadEvents();
        if (selectedEventId) loadRecords(selectedEventId);
      }
    };
    window.addEventListener('tamvesta_realtime_sync', onSync);
    return () => window.removeEventListener('tamvesta_realtime_sync', onSync);
  }, [selectedEventId]);

  useEffect(() => {
    if (selectedEventId) {
      loadRecords(selectedEventId);
    }
  }, [selectedEventId]);

  const selectedEvent = events.find((e) => e.id === selectedEventId);

  useEffect(() => {
    if (!showEventQrModal || !selectedEvent) return;
    const token = selectedEvent.eventQrToken || selectedEvent.id;
    QRCode.toDataURL(token, {
      width: 300,
      margin: 2,
      color: { dark: '#082B55', light: '#ffffff' },
    })
      .then(setEventQrDataUrl)
      .catch(() => {});
  }, [showEventQrModal, selectedEvent?.id, selectedEvent?.eventQrToken]);

  useEffect(() => {
    if (autoStartCamera && !autoStartAttemptedRef.current && selectedEvent?.isOpen && !isScanning) {
      autoStartAttemptedRef.current = true;
      const t = setTimeout(() => {
        startCameraScanner().catch(() => {});
      }, 300);
      return () => clearTimeout(t);
    }
  }, [autoStartCamera, selectedEvent?.id, selectedEvent?.isOpen]);

  // Toggle Session Buka / Tutup
  const handleToggleSession = async () => {
    if (!selectedEventId) return;
    try {
      const res = await api.toggleEventSession(selectedEventId);
      setEvents((prev) =>
        prev.map((e) => (e.id === selectedEventId ? { ...e, isOpen: res.isOpen } : e))
      );
      showSuccess('Status Sesi Diperbarui', `Sesi absensi kini ${res.isOpen ? 'Dibuka' : 'Ditutup'}.`);
    } catch (err: any) {
      showError('Gagal Mengubah Sesi', err.message || 'Gagal mengubah status sesi.');
    }
  };

  // Process QR Data strictly validated by backend server (never stale closure)
  const handleProcessQr = async (
    qrString: string,
    opts?: { isManualEntry?: boolean; allowCorrection?: boolean; correctionReason?: string }
  ) => {
    const cleanQr = (qrString || '').trim();
    if (!cleanQr || processingRef.current || !selectedEventId) return;
    const now = Date.now();
    if (!opts?.isManualEntry && !opts?.allowCorrection && scanCooldownRef.current.qr === cleanQr && now - scanCooldownRef.current.at < 2600) {
      return;
    }
    if (!isAppOnline()) {
      playScanSound(false);
      setLastScanResult({
        status: 'SERVER_ERROR',
        reasonCode: 'OFFLINE',
        message: 'Koneksi internet bermasalah. Sambungkan ke internet untuk memvalidasi absensi QR.',
        scanTime: new Date().toISOString(),
      });
      return;
    }

    processingRef.current = true;
    scanCooldownRef.current = { qr: cleanQr, at: now };
    setProcessingScan(true);
    setLastScannedRaw(cleanQr);

    try {
      const result = await api.scanQr({
        qrData: cleanQr,
        eventId: selectedEventId,
        isManualEntry: opts?.isManualEntry,
        allowCorrection: opts?.allowCorrection,
        correctionReason: opts?.correctionReason,
      });

      setLastScanResult(result);

      if (result.status === 'SUCCESS') {
        playScanSound(true);
        confetti({
          particleCount: 50,
          spread: 60,
          origin: { y: 0.7 },
        });
      } else {
        playScanSound(false);
      }
      await loadRecords(selectedEventId);
      await loadEvents();
    } catch (err: any) {
      playScanSound(false);
      setLastScanResult({
        status: 'SERVER_ERROR',
        message: err.message || 'Koneksi internet / server bermasalah — Silakan coba lagi.',
        scanTime: new Date().toISOString(),
      });
    } finally {
      setTimeout(() => {
        processingRef.current = false;
        setProcessingScan(false);
      }, 1100);
    }
  };

  const latestProcessQrRef = useRef(handleProcessQr);
  useEffect(() => {
    latestProcessQrRef.current = handleProcessQr;
  });

  // Start Camera only after explicit user action & native permission check
  const startCameraScanner = async (overrideCameraId?: string) => {
    setCameraError(null);
    const hasCameraPerm = await ensurePermissionForFeature('camera', 'Scanner QR Absensi Event');
    if (!hasCameraPerm) {
      setCameraError(
        'Izin kamera ditolak. Ketuk Pengaturan Aplikasi atau izinkan kamera browser, lalu coba lagi.'
      );
      setIsScanning(false);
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

      // Enumerate available cameras & select rear camera on Android/iOS or webcam on laptop
      let chosenCameraId = overrideCameraId || selectedCameraId;
      try {
        const list = await Html5Qrcode.getCameras();
        if (Array.isArray(list) && list.length > 0) {
          setCameras(list.map((c) => ({ id: c.id, label: c.label || 'Kamera' })));
          if (!chosenCameraId) {
            const backCam = list.find((c) => /back|rear|environment|belakang/i.test(c.label || ''));
            chosenCameraId = (backCam || list[0]).id;
            setSelectedCameraId(chosenCameraId);
          }
        }
      } catch {
        // fallback to facingMode constraints below
      }

      const scanConfig = {
        fps: 15,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const edge = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.floor(edge * 0.75);
          return {
            width: Math.max(size, 210),
            height: Math.max(size, 210),
          };
        },
        aspectRatio: 1.0,
      };

      if (chosenCameraId) {
        await html5QrCodeRef.current.start(
          chosenCameraId,
          scanConfig,
          (decodedText) => latestProcessQrRef.current(decodedText),
          () => {}
        );
      } else {
        try {
          await html5QrCodeRef.current.start(
            { facingMode: 'environment' },
            scanConfig,
            (decodedText) => latestProcessQrRef.current(decodedText),
            () => {}
          );
        } catch {
          await html5QrCodeRef.current.start(
            { facingMode: 'user' },
            scanConfig,
            (decodedText) => latestProcessQrRef.current(decodedText),
            () => {}
          );
        }
      }

      setIsScanning(true);
    } catch (err: any) {
      console.error('Camera start error:', err);
      setCameraError(
        'Kamera tidak dapat diakses. Pastikan izin kamera diizinkan pada perangkat Anda atau gunakan pergantian kamera.'
      );
      setIsScanning(false);
    }
  };

  // Stop Camera
  const stopCameraScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
      } catch (err) {
        console.warn('Error stopping camera:', err);
      }
    }
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCameraScanner();
    };
  }, []);

  const handleManualCheckin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleProcessQr(manualCode.trim(), { isManualEntry: true });
    setManualCode('');
  };

  const handleCreateQuickEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventName.trim() || !newEventDate) return;
    setCreatingEvent(true);
    try {
      const created = await api.createAttendanceEvent({
        name: newEventName.trim(),
        category: user?.role === 'osis' ? 'Kegiatan OSIS' : 'Event Sekolah',
        location: newEventLocation.trim() || 'Perguruan Tamansiswa Batam',
        eventDate: newEventDate,
        startTime: newEventStart,
        endTime: newEventEnd,
      });
      await loadEvents();
      setSelectedEventId(created.id);
      setNewEventName('');
      setShowNewEventModal(false);
      showSuccess('Kegiatan Dibuat', `Kegiatan "${created.name}" siap menerima absensi QR.`);
    } catch (err: any) {
      showError('Gagal Membuat Kegiatan', err?.message || 'Gagal membuat kegiatan.');
    } finally {
      setCreatingEvent(false);
    }
  };

  const filteredRecords = records.filter(
    (r) =>
      r.studentName.toLowerCase().includes(tableSearch.toLowerCase()) ||
      r.username.toLowerCase().includes(tableSearch.toLowerCase()) ||
      (r.kelas && r.kelas.toLowerCase().includes(tableSearch.toLowerCase()))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Station Header */}
      <div className="bg-slate-900 rounded-3xl p-6 sm:p-7 text-white shadow-xl flex flex-col xl:flex-row xl:items-center justify-between gap-5 border border-slate-800 overflow-hidden">
        <div>
          {onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-blue-400 hover:text-blue-300 border border-slate-700 rounded-xl text-xs font-bold transition mb-2.5 active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Balik ke Halaman Dashboard</span>
            </button>
          )}
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-bold tracking-wide flex items-center gap-1.5">
              <Laptop className="w-3.5 h-3.5" /> STASIUN PEMINDAI LAPTOP PANITIA
            </span>
            <span className="text-xs text-slate-400">Waktu Server (WIB)</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black mt-1 tracking-tight text-white">
            Absensi QR Code Siswa
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
            Event Sekolah & Kegiatan OSIS Perguruan Tamansiswa Batam
          </p>
        </div>

        {/* Event Selector & Session Control */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 min-w-0">
          <div className="bg-slate-800/80 p-2 rounded-2xl border border-slate-700 max-w-full">
            <label className="block text-[10px] text-slate-400 uppercase font-bold px-2 mb-1">
              Pilih Kegiatan / Event:
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full max-w-xs bg-slate-900 text-white font-bold text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.isOpen ? '🟢 [AKTIF] ' : '🔴 [TUTUP] '} {e.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewEventModal(true)}
              className="flex items-center justify-center gap-1.5 px-4 py-3 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-2xl text-xs font-black shadow-md transition active:scale-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Kegiatan</span>
            </button>
            {selectedEvent && (
              <>
                <button
                  onClick={handleToggleSession}
                  className={`flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl text-xs font-black shadow-md transition active:scale-95 whitespace-nowrap ${
                    selectedEvent.isOpen
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {selectedEvent.isOpen ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Tutup Sesi</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-4 h-4" />
                      <span>Buka Sesi</span>
                    </>
                  )}
                </button>

                <a
                  href={`${api.getExportUrl(selectedEvent.id)}?token=${encodeURIComponent(localStorage.getItem('tamvesta_auth_token') || '')}`}
                  download
                  className="flex items-center justify-center gap-1.5 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white border border-slate-600 rounded-2xl text-xs font-bold shadow-md transition whitespace-nowrap"
                  title="Ekspor CSV Laporan Absensi"
                >
                  <Download className="w-4 h-4 text-blue-400" />
                  <span className="hidden sm:inline">Ekspor CSV</span>
                </a>

                <button
                  type="button"
                  onClick={() => setShowEventQrModal(true)}
                  className="flex items-center justify-center gap-1.5 px-4 py-3 bg-[#2196F3] hover:bg-[#1976D2] text-white rounded-2xl text-xs font-black shadow-md transition cursor-pointer whitespace-nowrap"
                  title="Tampilkan QR Check-In Kegiatan"
                >
                  <QrCode className="w-4 h-4" />
                  <span className="hidden sm:inline">QR Kegiatan</span>
                </button>
              </>
            )}

            {onBackToDashboard && (
              <button
                onClick={onBackToDashboard}
                className="flex items-center justify-center gap-1.5 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl text-xs font-black shadow-md transition active:scale-95 whitespace-nowrap"
                title="Balik ke Halaman"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Balik ke Halaman</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {!isAppOnline() && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Koneksi internet terputus. Absensi QR membutuhkan koneksi internet aktif untuk validasi server secara real-time.</span>
        </div>
      )}

      {/* Main Grid: Left = Scanner & Live Verification Card, Right = Live Attendance List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: CAMERA & RESULT DISPLAY (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Active Event Status Bar */}
          {selectedEvent && (
            <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-3.5 h-3.5 rounded-full animate-pulse ${
                      selectedEvent.isOpen ? 'bg-blue-500 ring-4 ring-blue-100' : 'bg-rose-500'
                    }`}
                  />
                  <div>
                    <h3 className="font-black text-sm sm:text-base text-slate-900">{selectedEvent.name}</h3>
                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" /> {selectedEvent.eventDate || '-'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-600" /> {selectedEvent.startTime || '08:00'} - {selectedEvent.endTime || '15:00'} WIB
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-rose-500" /> {selectedEvent.location || 'Tamansiswa Batam'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                      selectedEvent.isOpen
                        ? 'bg-blue-100 text-blue-800 border border-blue-200'
                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {selectedEvent.isOpen ? 'BERLANGSUNG / DIBUKA' : 'DITUTUP / SELESAI'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                <div className="p-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-center">
                  <span className="text-[10px] font-bold text-blue-700 uppercase block">Hadir</span>
                  <span className="text-base sm:text-lg font-black text-blue-900">{presentCount} Siswa</span>
                </div>
                <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                  <span className="text-[10px] font-bold text-amber-700 uppercase block">Belum Hadir</span>
                  <span className="text-base sm:text-lg font-black text-amber-900">{absentCount} Siswa</span>
                </div>
                <button
                  type="button"
                  onClick={() => (isScanning ? stopCameraScanner() : startCameraScanner())}
                  disabled={!selectedEvent.isOpen && !isScanning}
                  className={`p-2.5 rounded-2xl font-black text-xs shadow-sm transition flex items-center justify-center gap-1.5 ${
                    isScanning
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white'
                  }`}
                >
                  {isScanning ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                  <span>{isScanning ? 'Stop Scanner' : 'Mulai Absensi'}</span>
                </button>
              </div>
            </div>
          )}

          {/* LARGE & CLEAR VERIFICATION RESULT DISPLAY (Critical Requirement 9.C & 9.D) */}
          <div className="bg-white rounded-3xl border-2 border-slate-200 p-6 shadow-md overflow-hidden relative">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-600" />
                <h3 className="font-black text-sm uppercase tracking-wider text-slate-800">
                  Panel Hasil Pemindaian & Verifikasi
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                {processingScan ? 'Memproses Verifikasi...' : 'Siap Memindai'}
              </span>
            </div>

            {lastScanResult ? (
              <div
                className={`rounded-2xl p-6 border-2 transition-all animate-in zoom-in-95 ${
                  lastScanResult.status === 'SUCCESS'
                    ? 'bg-blue-500/10 border-blue-500 text-blue-950'
                    : lastScanResult.status === 'ALREADY_SCANNED'
                    ? 'bg-amber-500/10 border-amber-500 text-amber-950'
                    : 'bg-rose-500/10 border-rose-500 text-rose-950'
                }`}
              >
                {/* Status Big Badge */}
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    {lastScanResult.status === 'SUCCESS' && (
                      <div className="p-3 bg-blue-600 text-white rounded-2xl shadow-lg shadow-blue-600/30">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                    )}
                    {lastScanResult.status === 'ALREADY_SCANNED' && (
                      <div className="p-3 bg-amber-500 text-white rounded-2xl shadow-lg shadow-amber-500/30">
                        <AlertTriangle className="w-8 h-8" />
                      </div>
                    )}
                    {(lastScanResult.status === 'INVALID_QR' ||
                      lastScanResult.status === 'IDENTITY_MISMATCH' ||
                      lastScanResult.status === 'EXPIRED_QR' ||
                      lastScanResult.status === 'ACCOUNT_INACTIVE' ||
                      lastScanResult.status === 'SESSION_CLOSED' ||
                      lastScanResult.status === 'EVENT_ENDED' ||
                      lastScanResult.status === 'SERVER_ERROR') && (
                      <div className="p-3 bg-rose-600 text-white rounded-2xl shadow-lg shadow-rose-600/30">
                        <XCircle className="w-8 h-8" />
                      </div>
                    )}
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                        STATUS VALIDASI SERVER
                      </span>
                      <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-tight">
                        {lastScanResult.status === 'SUCCESS' && 'ABSENSI BERHASIL — HADIR TERCATAT'}
                        {lastScanResult.status === 'ALREADY_SCANNED' && 'SISWA SUDAH ABSEN'}
                        {lastScanResult.status === 'INVALID_QR' && 'QR CODE TIDAK VALID'}
                        {lastScanResult.status === 'IDENTITY_MISMATCH' && 'IDENTITAS TIDAK COCOK'}
                        {lastScanResult.status === 'EXPIRED_QR' && 'QR KEDALUWARSA / DICABUT'}
                        {lastScanResult.status === 'ACCOUNT_INACTIVE' && 'AKUN / TSID NONAKTIF'}
                        {lastScanResult.status === 'SESSION_CLOSED' && 'SESI ABSENSI DITUTUP'}
                        {lastScanResult.status === 'EVENT_ENDED' && 'KEGIATAN SUDAH BERAKHIR'}
                        {lastScanResult.status === 'SERVER_ERROR' && 'KONEKSI / VALIDASI GAGAL'}
                      </h2>
                    </div>
                  </div>
                </div>

                {/* Verification Fields Grid (Easy to read from a distance) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-white/90 backdrop-blur-xs p-4 rounded-xl border border-slate-200/80 shadow-xs text-xs sm:text-sm">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Nama Siswa</span>
                    <strong className="text-base sm:text-lg font-black text-slate-900 block truncate">
                      {lastScanResult.student?.name || '-'}
                    </strong>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Kode TSID & Username</span>
                    <strong className="font-mono text-sm sm:text-base font-black text-[#0D47A1] block truncate">
                      {lastScanResult.student?.tsidNumber || '-'}{' '}
                      {lastScanResult.student?.username ? `(@${lastScanResult.student.username})` : ''}
                    </strong>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Status Absensi</span>
                    <span className="inline-block mt-0.5 px-2.5 py-0.5 bg-blue-100 text-blue-800 font-black rounded-md text-xs">
                      {lastScanResult.status === 'SUCCESS' ? 'HADIR' : lastScanResult.status}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Hasil Validasi</span>
                    <span className="inline-block mt-0.5 px-2.5 py-0.5 bg-sky-100 text-sky-800 font-black rounded-md text-xs">
                      {lastScanResult.status === 'SUCCESS' ? 'VALID & TERSIMPAN' : 'DITOLAK / PERINGATAN'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Kegiatan</span>
                    <strong className="text-slate-800 block truncate">
                      {lastScanResult.event?.name || selectedEvent?.name || '-'}
                    </strong>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Waktu Masuk</span>
                    <span className="font-mono font-bold text-slate-700 block">
                      {new Date(lastScanResult.scanTime || Date.now()).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}{' '}
                      WIB
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-700">
                    Pesan: <strong>{lastScanResult.message}</strong>
                  </p>
                  {lastScanResult.status === 'ALREADY_SCANNED' && lastScanResult.canCorrect && lastScannedRaw && (
                    <button
                      type="button"
                      onClick={() =>
                        handleProcessQr(lastScannedRaw, {
                          isManualEntry: !lastScannedRaw.startsWith('TAMVESTA:'),
                          allowCorrection: true,
                          correctionReason: 'Koreksi absensi resmi petugas OSIS/Sekolah',
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black shadow"
                    >
                      Koreksi Absensi Petugas
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-12 px-4 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <Users className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                <h4 className="font-bold text-sm text-slate-700">Belum Ada QR Code yang Dipindai</h4>
                <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                  Arahkan kamera HP/Laptop ke QR Code pada Kartu TSID siswa atau masukkan username/TSID di bawah.
                </p>
              </div>
            )}
          </div>

          {/* CAMERA VIEWPORT CONTAINER */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Kamera Scanner QR (HP / Tablet / Laptop)</h3>
                <p className="text-xs text-slate-500">Prioritas kamera belakang di HP Android/iOS, otomatis webcam di Laptop</p>
              </div>

              <div className="flex items-center gap-2">
                {cameras.length > 1 && (
                  <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1.5 rounded-xl border border-slate-200">
                    <SwitchCamera className="w-4 h-4 text-slate-600" />
                    <select
                      value={selectedCameraId}
                      onChange={(e) => {
                        setSelectedCameraId(e.target.value);
                        if (isScanning) {
                          startCameraScanner(e.target.value);
                        }
                      }}
                      className="bg-transparent text-xs font-bold text-slate-800 max-w-[140px] focus:outline-none"
                      title="Pilih Kamera"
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
                  onClick={() => (isScanning ? stopCameraScanner() : startCameraScanner())}
                  disabled={!selectedEvent?.isOpen && !isScanning}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition active:scale-95 ${
                    isScanning
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white'
                  }`}
                >
                  {isScanning ? (
                    <>
                      <CameraOff className="w-4 h-4" />
                      <span>Matikan Kamera</span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>Mulai Absensi</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {cameraError && (
              <div className="p-3.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>{cameraError}</span>
                <button
                  type="button"
                  onClick={() => openPermissionManager('camera', 'Scanner QR Absensi')}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold text-[11px]"
                >
                  Buka Izin Kamera
                </button>
              </div>
            )}

            {/* Video Viewport */}
            <div className="relative bg-slate-900 rounded-2xl overflow-hidden min-h-[280px] flex items-center justify-center border border-slate-800">
              <div id={scannerContainerId} className="w-full h-full max-w-md mx-auto" />
              {!isScanning && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 text-white space-y-3">
                  <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center text-blue-400">
                    <Camera className="w-8 h-8" />
                  </div>
                  <div>
                    <p className="font-bold text-sm">Kamera Scanner Siap</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Tekan tombol Mulai Absensi untuk meminta izin kamera & memindai Kartu TSID siswa
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startCameraScanner()}
                    disabled={!selectedEvent?.isOpen}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow active:scale-95 flex items-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Mulai Absensi Sekarang</span>
                  </button>
                </div>
              )}
            </div>

            {/* Manual Check-in Fallback Input */}
            <form onSubmit={handleManualCheckin} className="pt-2 flex items-center gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Verifikasi manual (masukkan Nomor TSID atau @username siswa)..."
                className="flex-1 px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-medium"
              />
              <button
                type="submit"
                disabled={processingScan || !manualCode.trim()}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition"
              >
                Verifikasi Manual
              </button>
            </form>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE ATTENDANCE TABLE & STATS (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4 flex flex-col h-full min-h-[600px]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  <span>Laporan Kehadiran Langsung</span>
                </h3>
                <p className="text-[11px] text-slate-500">Hadir vs Belum Hadir real-time</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => selectedEventId && loadRecords(selectedEventId)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
                  title="Segarkan data"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-800">
                  {presentCount} Hadir
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setRightListTab('hadir')}
                className={`py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                  rightListTab === 'hadir' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Hadir ({presentCount})
              </button>
              <button
                type="button"
                onClick={() => setRightListTab('belum')}
                className={`py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                  rightListTab === 'belum' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Belum ({absentCount})
              </button>
              <button
                type="button"
                onClick={() => setRightListTab('riwayat_scan')}
                className={`py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer inline-flex items-center justify-center gap-1 ${
                  rightListTab === 'riwayat_scan' ? 'bg-white text-[#0D47A1] shadow-xs' : 'text-slate-600'
                }`}
              >
                <History className="w-3 h-3" /> Riwayat ({scanLogs.length})
              </button>
            </div>

            {/* Search Attendee */}
            <div className="relative">
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Cari nama, username, TSID, atau kelas..."
                className="w-full pl-9 pr-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>

            {/* Attendees List / Absent List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[520px]">
              {rightListTab === 'hadir' ? (
                filteredRecords.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs italic">
                    {records.length === 0
                      ? 'Belum ada siswa yang hadir pada kegiatan ini.'
                      : 'Tidak ada siswa yang cocok dengan pencarian.'}
                  </div>
                ) : (
                  filteredRecords.map((rec, i) => (
                    <div
                      key={rec.id}
                      className="p-3 bg-slate-50/80 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 transition flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{rec.studentName}</p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            @{rec.username} {rec.tsidNumber ? `• ${rec.tsidNumber}` : ''} {rec.kelas ? `• ${rec.kelas}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 bg-blue-50 text-blue-700 font-bold rounded text-[10px] border border-blue-200">
                          HADIR
                        </span>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {new Date(rec.verifiedAt).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          WIB
                        </p>
                      </div>
                    </div>
                  ))
                )
              ) : rightListTab === 'riwayat_scan' ? (
                scanLogs.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs italic">
                    Belum ada riwayat pemindaian QR pada kegiatan ini.
                  </div>
                ) : (
                  scanLogs
                    .filter(
                      (l) =>
                        !tableSearch.trim() ||
                        (l.studentName || '').toLowerCase().includes(tableSearch.toLowerCase()) ||
                        (l.tsidNumber || '').toLowerCase().includes(tableSearch.toLowerCase()) ||
                        (l.reason || '').toLowerCase().includes(tableSearch.toLowerCase())
                    )
                    .map((log) => (
                      <div
                        key={log.id}
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          log.resultStatus === 'SUCCESS'
                            ? 'bg-emerald-50/70 border-emerald-200'
                            : 'bg-rose-50/60 border-rose-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-slate-900 truncate">
                            {log.studentName || 'QR Tidak Dikenal'}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                              log.resultStatus === 'SUCCESS'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {log.resultStatus}
                          </span>
                        </div>
                        <p className="text-[10px] font-mono text-[#0D47A1] flex items-center gap-1">
                          <CreditCard className="w-3 h-3" /> {log.tsidNumber || '-'} •{' '}
                          {new Date(log.timestamp).toLocaleTimeString('id-ID')} WIB
                        </p>
                        <p className="text-[10px] text-slate-600">{log.reason}</p>
                      </div>
                    ))
                )
              ) : (
                absentStudents
                  .filter(
                    (s) =>
                      !tableSearch.trim() ||
                      (s.name || '').toLowerCase().includes(tableSearch.toLowerCase()) ||
                      (s.username || '').toLowerCase().includes(tableSearch.toLowerCase()) ||
                      (s.kelas || '').toLowerCase().includes(tableSearch.toLowerCase())
                  )
                  .map((stu, i) => (
                    <div
                      key={stu.id}
                      className="p-3 bg-amber-50/50 rounded-xl border border-amber-200/70 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{stu.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            @{stu.username} {stu.kelas ? `• ${stu.kelas}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">Belum Hadir</span>
                    </div>
                  ))
              )}
            </div>

            {/* Bottom Actions */}
            {selectedEvent && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400">Petugas: <strong>{user?.username}</strong></span>
                <a
                  href={`${api.getExportUrl(selectedEvent.id)}?token=${encodeURIComponent(localStorage.getItem('tamvesta_auth_token') || '')}`}
                  download
                  className="font-bold text-blue-700 hover:text-blue-800 flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Unduh Laporan CSV
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Event Check-In QR Display Modal */}
      {showEventQrModal && selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowEventQrModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-black text-sm text-[#082B55]">QR Absensi Kegiatan</h3>
              <button
                type="button"
                onClick={() => setShowEventQrModal(false)}
                className="p-1 rounded-full hover:bg-slate-100"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div>
              <p className="font-black text-sm text-[#0D47A1]">{selectedEvent.name}</p>
              <p className="text-[11px] text-slate-500">
                {selectedEvent.eventDate} • {selectedEvent.location || 'Perguruan Tamansiswa Batam'}
              </p>
            </div>
            <div className="p-3 bg-[#F4F8FF] rounded-2xl border border-[#90CAF9]/70 inline-block">
              {eventQrDataUrl ? (
                <img src={eventQrDataUrl} alt="QR Kegiatan" className="w-48 h-48 mx-auto rounded-xl bg-white" />
              ) : (
                <div className="w-48 h-48 bg-slate-100 animate-pulse rounded-xl" />
              )}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Siswa dapat memindai QR Kegiatan ini lewat menu <strong>QR Absen E-TAMVESTA</strong> atau langsung menunjukkan Kartu TSID ke kamera Scanner OSIS.
            </p>
          </div>
        </div>
      )}

      {/* Quick Create Event Modal */}
      {showNewEventModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateQuickEvent} className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="font-black text-sm text-slate-900">Buat Kegiatan Absensi Baru</h3>
              <button type="button" onClick={() => setShowNewEventModal(false)} className="p-1 rounded-full hover:bg-slate-100">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nama Kegiatan</label>
              <input
                type="text"
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                placeholder="Contoh: Class Meeting / Upacara Bendera / LDKS"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                required
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Jam Mulai</label>
                <input
                  type="time"
                  value={newEventStart}
                  onChange={(e) => setNewEventStart(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Jam Selesai</label>
                <input
                  type="time"
                  value={newEventEnd}
                  onChange={(e) => setNewEventEnd(e.target.value)}
                  className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Lokasi Kegiatan</label>
              <input
                type="text"
                value={newEventLocation}
                onChange={(e) => setNewEventLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowNewEventModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={creatingEvent}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black"
              >
                {creatingEvent ? 'Menyimpan...' : 'Simpan & Buka Absensi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};