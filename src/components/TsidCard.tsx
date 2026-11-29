import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CreditCard,
  Download,
  Eye,
  Printer,
  RotateCw,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { User } from '../types/index.ts';
import { UserBadges } from './VerifiedBadge.tsx';
import { ensurePermissionForFeature } from '../lib/permissionService.ts';

interface TsidCardProps {
  student: Partial<User>;
  compact?: boolean;
}

export const TsidCard: React.FC<TsidCardProps> = ({ student, compact = false }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const tsidNumber = student.tsidNumber || (student.id ? `TSID-2026-${student.id.slice(-6).toUpperCase()}` : 'BELUM TERBIT');
  const qrPayload = student.qrToken || `tamvesta://profile/${student.username || ''}`;
  const activeStatusLabel = !student.isActive
    ? 'Nonaktif'
    : student.tsidStatus === 'revoked'
      ? 'Dicabut'
      : student.isAlumni
        ? 'Alumni'
        : 'Siswa Aktif';
  const isCardValid = Boolean(student.isActive && student.tsidStatus !== 'revoked');

  useEffect(() => {
    if (!qrPayload) return;
    QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(console.error);
  }, [qrPayload]);

  const handleDownloadTsid = async () => {
    await ensurePermissionForFeature('files', 'Download Kartu Digital TSID');
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1440;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const loadImage = (src: string) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      const [mascotImg, appIconImg, qrImg, avatarImg] = await Promise.all([
        loadImage('/assets/tamvesta_mascot.jpg'),
        loadImage('/assets/tamvesta_app_icon.jpg'),
        qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
        student.avatarUrl ? loadImage(student.avatarUrl) : Promise.resolve(null),
      ]);

      const drawCardFrame = (y: number, gradStart: string, gradEnd: string) => {
        const x = 60;
        const w = 960;
        const h = 605;
        const r = 34;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, gradStart);
        grad.addColorStop(1, gradEnd);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.clip();
        return () => ctx.restore();
      };

      // --- FRONT SIDE ---
      const restoreFront = drawCardFrame(50, '#022c22', '#065f46');
      ctx.fillStyle = 'rgba(251,191,36,0.16)';
      ctx.beginPath();
      ctx.arc(920, 120, 210, 0, Math.PI * 2);
      ctx.fill();

      // Header bar
      if (mascotImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(140, 130, 42, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(mascotImg, 98, 88, 84, 84);
        ctx.restore();
      }
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('PERGURUAN TAMANSISWA BATAM', 202, 118);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 30px sans-serif';
      ctx.fillText('TAMANSISWA STUDENT ID (TSID)', 202, 155);

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(96, 195);
      ctx.lineTo(984, 195);
      ctx.stroke();

      // Student Photo
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(102, 225, 190, 230);
      if (avatarImg) {
        ctx.drawImage(avatarImg, 108, 231, 178, 218);
      } else {
        ctx.fillStyle = '#065f46';
        ctx.font = 'bold 72px sans-serif';
        ctx.fillText((student.name || 'S')[0].toUpperCase(), 170, 365);
      }

      // Details
      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('NAMA LENGKAP', 326, 250);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 32px sans-serif';
      ctx.fillText((student.name || 'Siswa Tamansiswa').slice(0, 26), 326, 288);

      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('USERNAME & KELAS', 326, 336);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(`@${student.username || '-'} • ${student.kelas || 'Siswa'}`, 326, 370);

      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('NOMOR ID SISWA (TSID)', 326, 420);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(tsidNumber, 326, 456);

      // Status Pill
      ctx.fillStyle = isCardValid ? '#10b981' : '#f43f5e';
      ctx.fillRect(102, 480, 190, 42);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(activeStatusLabel.toUpperCase(), 132, 508);

      // QR Code on Right
      if (qrImg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(725, 225, 250, 250);
        ctx.drawImage(qrImg, 737, 237, 226, 226);
      }
      ctx.fillStyle = '#d1fae5';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('KODE QR ABSENSI RESMI', 750, 504);

      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '16px sans-serif';
      ctx.fillText(`Diterbitkan oleh: ${student.tsidIssuedBy || 'Administrasi TAMVESTA'}`, 102, 608);
      restoreFront();

      // Label separator
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('TAMPILAN BELAKANG KARTU IDENTITAS', 330, 706);

      // --- BACK SIDE ---
      const restoreBack = drawCardFrame(740, '#0f172a', '#064e3b');
      if (appIconImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(150, 845, 44, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(appIconImg, 106, 801, 88, 88);
        ctx.restore();
      }
      ctx.fillStyle = '#fde68a';
      ctx.font = '900 28px sans-serif';
      ctx.fillText('TAMVESTA DIGITAL CAMPUS', 216, 842);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('PERGURUAN TAMANSISWA BATAM', 216, 876);

      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(96, 920, 888, 280);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('KETENTUAN PENGGUNAAN KARTU (TSID):', 124, 965);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '20px sans-serif';
      ctx.fillText('1. Kartu ini adalah identitas resmi siswa Perguruan Tamansiswa Batam.', 124, 1015);
      ctx.fillText('2. Digunakan khusus untuk keperluan identifikasi dan absensi event QR.', 124, 1055);
      ctx.fillText('3. Petunjuk QR Code: Tunjukkan sisi depan kartu ke kamera Scanner OSIS/Sekolah.', 124, 1095);
      ctx.fillText('4. Kartu bersifat pribadi & tidak boleh digunakan untuk mengabsen siswa lain.', 124, 1135);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px monospace';
      ctx.fillText(`ID: ${tsidNumber} • @${student.username || ''}`, 102, 1280);
      restoreBack();

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `TSID-${tsidNumber}.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintTsid = () => {
    window.print();
  };

  const FrontCardFace = ({ className = '' }: { className?: string }) => (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 text-white border-2 border-amber-400/70 shadow-xl ${className}`}
      style={{ aspectRatio: '85.6 / 53.98' }}
    >
      <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-amber-400/15 blur-xl pointer-events-none" />
      <div className="absolute -left-8 -bottom-10 w-36 h-36 rounded-full bg-emerald-400/10 blur-xl pointer-events-none" />

      <div className="h-full flex flex-col justify-between p-3.5 sm:p-5 relative z-10">
        {/* Top Identity Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/assets/tamvesta_mascot.jpg"
              alt="Logo Tamansiswa"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover border border-amber-300 shadow shrink-0 bg-white"
            />
            <div className="min-w-0">
              <p className="text-[8px] sm:text-[10px] font-black uppercase tracking-widest text-amber-300 truncate">
                PERGURUAN TAMANSISWA BATAM
              </p>
              <h3 className="text-xs sm:text-sm font-black tracking-tight text-white truncate">
                TAMANSISWA STUDENT ID (TSID)
              </h3>
            </div>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase shrink-0 ${
              isCardValid
                ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/40'
                : 'bg-rose-500/30 text-rose-100 border border-rose-300/40'
            }`}
          >
            {activeStatusLabel}
          </span>
        </div>

        {/* Center Info + Photo + QR */}
        <div className="flex items-center gap-3 sm:gap-4 my-auto py-1">
          <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl overflow-hidden bg-white/95 border-2 border-amber-300/70 shadow shrink-0">
            {student.avatarUrl ? (
              <img src={student.avatarUrl} alt={student.name || 'Siswa'} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-emerald-100 text-emerald-900 font-black text-2xl">
                {(student.name || 'S')[0].toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1">
            <div>
              <p className="text-[8px] sm:text-[9px] uppercase tracking-wider text-emerald-200/80 font-bold">Nama Lengkap</p>
              <div className="flex items-center gap-1 min-w-0">
                <p className="font-black text-xs sm:text-base leading-tight text-white truncate">
                  {student.name || 'Siswa Tamansiswa'}
                </p>
                <UserBadges user={student} size="xs" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] sm:text-xs">
              <span className="font-bold text-amber-200">@{student.username || '-'}</span>
              {student.kelas && <span className="text-emerald-100/90 font-semibold">{student.kelas}</span>}
            </div>
            <div>
              <p className="text-[8px] sm:text-[9px] uppercase tracking-wider text-emerald-200/80 font-bold">ID Siswa Otomatis</p>
              <p className="font-mono font-black text-[11px] sm:text-sm text-amber-300 tracking-wide truncate">
                {tsidNumber}
              </p>
            </div>
          </div>

          <div className="p-1.5 bg-white rounded-xl shadow border border-amber-200 shrink-0">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR TSID" className="w-16 h-16 sm:w-20 sm:h-20 object-contain" />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-slate-100 animate-pulse rounded" />
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between text-[8px] sm:text-[10px] text-emerald-100/80 border-t border-white/15 pt-1.5">
          <span className="flex items-center gap-1 font-semibold">
            <ShieldCheck className="w-3 h-3 text-amber-300" /> Identitas Digital Terverifikasi
          </span>
          <span className="font-mono">TAMVESTA BATAM</span>
        </div>
      </div>
    </div>
  );

  const BackCardFace = ({ className = '' }: { className?: string }) => (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white border-2 border-amber-400/60 shadow-xl ${className}`}
      style={{ aspectRatio: '85.6 / 53.98' }}
    >
      <div className="h-full flex flex-col justify-between p-3.5 sm:p-5 relative z-10">
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/tamvesta_app_icon.jpg"
              alt="Ikon TAMVESTA"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-amber-300/70 bg-white"
            />
            <div>
              <p className="text-[9px] sm:text-[11px] font-black text-amber-300 tracking-wide uppercase">TAMVESTA OFFICIAL</p>
              <p className="text-[10px] sm:text-xs font-bold text-slate-200">Perguruan Tamansiswa Batam</p>
            </div>
          </div>
          <span className="font-mono text-[9px] sm:text-[10px] text-slate-300">{tsidNumber}</span>
        </div>

        <div className="my-auto py-1 space-y-1.5 text-[9px] sm:text-[11px] text-slate-200 leading-snug bg-white/5 rounded-xl p-2.5 sm:p-3 border border-white/10">
          <p className="font-black text-amber-300 text-[9px] sm:text-[11px] uppercase tracking-wider">
            Keterangan & Petunjuk Penggunaan QR Code
          </p>
          <p>• Kartu ini adalah Kartu Tanda Siswa digital resmi untuk keperluan identifikasi siswa dan absensi kegiatan sekolah.</p>
          <p>• Tunjukkan QR Code pada sisi depan kartu ke kamera Scanner OSIS/Sekolah saat proses absensi berlangsung.</p>
          <p>• QR Code terhubung unik dengan identitas pemilik kartu dan tidak dapat digunakan untuk mengabsen siswa lain.</p>
        </div>

        <div className="flex items-center justify-between text-[8px] sm:text-[10px] text-slate-400 border-t border-white/10 pt-1.5">
          <span>Penerbit: {student.tsidIssuedBy || 'Administrasi TAMVESTA'}</span>
          <span>@{student.username || '-'}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Screen View */}
      <div className={compact ? 'max-w-md mx-auto' : 'max-w-lg mx-auto'}>
        <div className="flex items-center justify-between mb-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-800 uppercase tracking-wider">
            <CreditCard className="w-4 h-4 text-emerald-600" />
            TAMANSISWA STUDENT ID ({side === 'front' ? 'Sisi Depan' : 'Sisi Belakang'})
          </span>
          <button
            type="button"
            onClick={() => setSide((prev) => (prev === 'front' ? 'back' : 'front'))}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200 transition"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Putar Kartu ({side === 'front' ? 'Lihat Belakang' : 'Lihat Depan'})
          </button>
        </div>

        {side === 'front' ? <FrontCardFace /> : <BackCardFace />}

        {!isCardValid && (
          <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Status TSID saat ini {activeStatusLabel.toUpperCase()}. Hubungi Admin Administrasi untuk aktivasi ulang.</span>
          </div>
        )}

        {/* Action Buttons: Lihat TSID, Download TSID, Print TSID */}
        <div className="grid grid-cols-3 gap-2.5 mt-3 print:hidden">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition"
          >
            <Eye className="w-4 h-4" />
            <span>Lihat TSID</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadTsid}
            disabled={downloading}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm transition disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Mengunduh...' : 'Download TSID'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintTsid}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition"
          >
            <Printer className="w-4 h-4" />
            <span>Print TSID</span>
          </button>
        </div>
      </div>

      {/* Hidden Printable Double-Sided Standard ID-1 Sheet (85.6mm x 53.98mm) */}
      <div className="hidden print:flex tsid-print-sheet">
        <div className="text-center mb-2">
          <p className="font-black text-sm text-slate-900">KARTU TANDA SISWA DIGITAL (TSID) — PERGURUAN TAMANSISWA BATAM</p>
          <p className="text-xs text-slate-600">Ukuran Kartu Identitas Standar (85.6mm × 53.98mm) — Sisi Depan & Belakang</p>
        </div>
        <div className="tsid-print-card">
          <FrontCardFace className="h-full w-full" />
        </div>
        <div className="tsid-print-card">
          <BackCardFace className="h-full w-full" />
        </div>
      </div>

      {/* Full Dual-Side Viewer Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Resmi Diterbitkan Administrasi
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1">
                  TAMANSISWA STUDENT ID (TSID) — {student.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">Sisi Depan Kartu</p>
                <FrontCardFace />
              </div>
              <div>
                <p className="text-xs font-black text-slate-500 uppercase tracking-wider mb-1.5">Sisi Belakang Kartu</p>
                <BackCardFace />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleDownloadTsid}
                disabled={downloading}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" /> Download TSID (PNG)
              </button>
              <button
                type="button"
                onClick={handlePrintTsid}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1.5 transition"
              >
                <Printer className="w-4 h-4" /> Print Dua Sisi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
