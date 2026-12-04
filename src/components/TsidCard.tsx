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
import { triggerPdfDownload } from '../lib/pdfExport.ts';

interface TsidCardProps {
  student: Partial<User>;
  compact?: boolean;
}

export const TsidCard: React.FC<TsidCardProps> = ({ student, compact = false }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [logoSrc, setLogoSrc] = useState('/assets/aistudio/tamvesta_apk_12aad39c.jpeg');

  const tsidNumber =
    student.tsidNumber ||
    (student.id ? `TSID-2026-${student.id.slice(-6).toUpperCase()}` : 'BELUM TERBIT');
  const qrPayload = student.qrToken || `tamvesta://profile/${student.username || ''}`;
  const isStudent = !student.role || student.role === 'siswa';
  const activeStatusLabel = !student.isActive
    ? 'Nonaktif'
    : student.tsidStatus === 'revoked'
      ? 'Dicabut'
      : student.isAlumni
        ? 'Alumni'
        : isStudent
          ? 'Siswa Aktif'
          : (student.role || 'Aktif').toUpperCase();
  const isCardValid = Boolean(student.isActive !== false && student.tsidStatus !== 'revoked');

  useEffect(() => {
    if (!qrPayload) return;
    QRCode.toDataURL(qrPayload, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#082B55', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(console.error);
  }, [qrPayload]);

  const handleDownloadTsid = async (format: 'pdf' | 'png' = 'pdf') => {
    await ensurePermissionForFeature('files', 'Download Kartu Digital TSID');
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1520;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#E3F2FD';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const loadImage = (src: string) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      const [officialLogoImg, mascotImg, qrImg, avatarImg] = await Promise.all([
        loadImage('/assets/aistudio/tamvesta_apk_12aad39c.jpeg'),
        loadImage('/assets/tamvesta_mascot.jpg'),
        qrDataUrl ? loadImage(qrDataUrl) : Promise.resolve(null),
        student.avatarUrl ? loadImage(student.avatarUrl) : Promise.resolve(null),
      ]);
      const brandImg = officialLogoImg || mascotImg;

      const drawCardFrame = (y: number, gradStart: string, gradEnd: string) => {
        const x = 60;
        const w = 960;
        const h = 650;
        const r = 36;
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
        ctx.strokeStyle = '#64B5F6';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.clip();
        return () => ctx.restore();
      };

      // --- FRONT SIDE (Nama panjang di atas ID TSID, QR Code di bagian bawah) ---
      const restoreFront = drawCardFrame(45, '#082B55', '#0D47A1');
      ctx.fillStyle = 'rgba(100,181,246,0.16)';
      ctx.beginPath();
      ctx.arc(920, 120, 220, 0, Math.PI * 2);
      ctx.fill();

      if (brandImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(140, 122, 40, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(brandImg, 100, 82, 80, 80);
        ctx.restore();
      }
      ctx.fillStyle = '#64B5F6';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('PERGURUAN TAMANSISWA BATAM', 200, 112);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 30px sans-serif';
      ctx.fillText('TAMANSISWA STUDENT ID (TSID)', 200, 148);

      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(96, 182);
      ctx.lineTo(984, 182);
      ctx.stroke();

      // Avatar Photo on Left
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(102, 206, 175, 210);
      if (avatarImg) {
        ctx.drawImage(avatarImg, 108, 212, 163, 198);
      } else {
        ctx.fillStyle = '#0D47A1';
        ctx.font = 'bold 72px sans-serif';
        ctx.fillText((student.name || 'S')[0].toUpperCase(), 165, 336);
      }

      // Details: Nama Panjang ABOVE ID TSID
      ctx.fillStyle = '#E3F2FD';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('NAMA LENGKAP', 310, 232);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 32px sans-serif';
      ctx.fillText((student.name || 'Siswa Tamansiswa').slice(0, 26), 310, 268);

      ctx.fillStyle = '#64B5F6';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('NOMOR ID TSID OTOMATIS', 310, 314);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(tsidNumber, 310, 350);

      ctx.fillStyle = '#E3F2FD';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(`@${student.username || '-'}  •  ${student.kelas || student.jabatan || 'Siswa'}`, 310, 396);

      // QR Code anchored at the BOTTOM of the front card
      if (qrImg) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(450, 444, 180, 180);
        ctx.drawImage(qrImg, 460, 454, 160, 160);
      }
      ctx.fillStyle = '#E3F2FD';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('SCAN QR ABSENSI RESMI', 102, 540);
      ctx.fillStyle = '#64B5F6';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(activeStatusLabel.toUpperCase(), 102, 575);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '15px sans-serif';
      ctx.fillText(`Terbit: ${student.tsidIssuedBy || 'TAMVESTA'}`, 670, 560);
      restoreFront();

      ctx.fillStyle = '#082B55';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('TAMPILAN BELAKANG KARTU IDENTITAS', 330, 745);

      // --- BACK SIDE ---
      const restoreBack = drawCardFrame(775, '#0D47A1', '#082B55');
      if (brandImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(146, 870, 40, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(brandImg, 106, 830, 80, 80);
        ctx.restore();
      }
      ctx.fillStyle = '#64B5F6';
      ctx.font = '900 28px sans-serif';
      ctx.fillText('TAMVESTA DIGITAL CAMPUS', 208, 868);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('PERGURUAN TAMANSISWA BATAM', 208, 900);

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(96, 945, 888, 285);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('KETENTUAN PENGGUNAAN KARTU (TSID):', 124, 990);
      ctx.fillStyle = '#E3F2FD';
      ctx.font = '20px sans-serif';
      ctx.fillText('1. Kartu ini adalah identitas resmi siswa Perguruan Tamansiswa Batam.', 124, 1040);
      ctx.fillText('2. Digunakan untuk identifikasi siswa dan absensi kegiatan sekolah.', 124, 1080);
      ctx.fillText('3. Tunjukkan QR Code di bagian bawah depan kartu saat pemindaian.', 124, 1120);
      ctx.fillText('4. Kartu bersifat pribadi dan terenkripsi dalam sistem TAMVESTA.', 124, 1160);

      ctx.fillStyle = '#64B5F6';
      ctx.font = '18px monospace';
      ctx.fillText(`ID: ${tsidNumber} • @${student.username || ''}`, 102, 1340);
      restoreBack();

      if (format === 'pdf') {
        triggerPdfDownload(canvas, `TSID-${tsidNumber}.pdf`);
      } else {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `TSID-${tsidNumber}.png`;
        link.href = dataUrl;
        link.click();
      }
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintTsid = () => {
    window.print();
  };

  const FrontCardFace = ({ className = '' }: { className?: string }) => (
    <div
      className={`relative overflow-hidden rounded-3xl text-white border border-[#64B5F6]/60 shadow-[0_18px_42px_-12px_rgba(8,43,85,0.6)] ${className}`}
      style={{
        background: 'linear-gradient(145deg, #082B55 0%, #0D47A1 55%, #2196F3 100%)',
      }}
    >
      {/* Metallic Banking Card Accent Orbs */}
      <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-[#64B5F6]/20 blur-xl pointer-events-none" />
      <div className="absolute -left-10 -bottom-12 w-40 h-40 rounded-full bg-white/10 blur-xl pointer-events-none" />

      <div className="h-full flex flex-col justify-between p-4 sm:p-5 gap-3 relative z-10">
        {/* Top Identity Header: TAMVESTA Logo + School Identity + Status */}
        <div className="flex items-center justify-between gap-2 border-b border-white/20 pb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoSrc}
              alt="Logo TAMVESTA"
              onError={() => {
                if (logoSrc !== '/assets/tamvesta_mascot.jpg') setLogoSrc('/assets/tamvesta_mascot.jpg');
              }}
              className="w-9 h-9 rounded-xl object-cover border border-white/70 shadow-sm shrink-0 bg-white"
            />
            <div className="min-w-0">
              <p className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-widest text-[#E3F2FD]/85 truncate">
                PERGURUAN TAMANSISWA BATAM
              </p>
              <h3 className="text-xs sm:text-sm font-black tracking-tight text-white truncate">
                TAMANSISWA STUDENT ID (TSID)
              </h3>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black uppercase shrink-0 ${
              isCardValid
                ? 'bg-white/20 text-white border border-white/40'
                : 'bg-rose-500/35 text-rose-100 border border-rose-300/40'
            }`}
          >
            {activeStatusLabel}
          </span>
        </div>

        {/* Center Info: Portrait + Nama Panjang ABOVE ID TSID + Username */}
        <div className="flex items-center gap-3.5">
          <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-2xl overflow-hidden bg-white border-2 border-[#E3F2FD]/80 shadow-md shrink-0">
            {student.avatarUrl ? (
              <img src={student.avatarUrl} alt={student.name || 'Siswa'} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#E3F2FD] text-[#0D47A1] font-black text-2xl">
                {(student.name || 'S')[0].toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            {/* Nama Panjang (Di Atas ID TSID) */}
            <div>
              <p className="text-[9px] uppercase tracking-wider text-[#64B5F6] font-bold">
                Nama Lengkap
              </p>
              <div className="flex items-center gap-1 min-w-0">
                <p className="font-black text-sm sm:text-base leading-tight text-white truncate">
                  {student.name || 'Siswa Tamansiswa'}
                </p>
                <UserBadges user={student} size="xs" />
              </div>
            </div>

            {/* ID TSID Otomatis (Tepat di Bawah Nama Panjang) */}
            <div>
              <p className="text-[9px] uppercase tracking-wider text-[#64B5F6] font-bold">
                Nomor ID TSID
              </p>
              <p className="font-mono font-black text-xs sm:text-sm text-[#E3F2FD] tracking-wider truncate">
                {tsidNumber}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#E3F2FD]">
              <span className="font-bold">@{student.username || '-'}</span>
              {(student.kelas || student.jabatan) && (
                <span>• {student.kelas || student.jabatan}</span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Section of Front Card: QR Code + Verification Seal */}
        <div className="pt-2.5 border-t border-white/20 flex items-center justify-between gap-3">
          <div className="space-y-0.5 text-[10px] text-[#E3F2FD]/90">
            <p className="flex items-center gap-1 font-bold text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-[#64B5F6]" />
              <span>Terhubung Sistem Absensi QR</span>
            </p>
            <p className="text-[9px] text-[#E3F2FD]/75">
              Scan kode QR untuk presensi resmi TAMVESTA
            </p>
          </div>

          <div className="p-1.5 bg-white rounded-2xl shadow-lg border-2 border-[#E3F2FD] shrink-0">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR TSID"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#E3F2FD] animate-pulse rounded-xl" />
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const BackCardFace = ({ className = '' }: { className?: string }) => (
    <div
      className={`relative overflow-hidden rounded-3xl text-white border border-[#64B5F6]/50 shadow-xl ${className}`}
      style={{
        background: 'linear-gradient(155deg, #0D47A1 0%, #082B55 100%)',
      }}
    >
      <div className="h-full flex flex-col justify-between p-4 sm:p-5 gap-3 relative z-10">
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src={logoSrc}
              alt="Logo TAMVESTA"
              className="w-9 h-9 rounded-xl object-cover border border-white/70 bg-white"
            />
            <div>
              <p className="text-[10px] font-black text-[#64B5F6] tracking-wide uppercase">
                TAMVESTA OFFICIAL
              </p>
              <p className="text-xs font-bold text-white">Perguruan Tamansiswa Batam</p>
            </div>
          </div>
          <span className="font-mono text-[10px] text-[#E3F2FD]">{tsidNumber}</span>
        </div>

        <div className="my-auto space-y-1.5 text-[10px] sm:text-[11px] text-[#E3F2FD] leading-relaxed bg-white/10 rounded-2xl p-3 border border-white/15">
          <p className="font-black text-white uppercase tracking-wider text-[10px]">
            Ketentuan & Petunjuk Penggunaan QR Code
          </p>
          <p>• Kartu ini adalah identitas digital resmi Perguruan Tamansiswa Batam.</p>
          <p>• Tunjukkan QR Code di bagian bawah sisi depan ke kamera Scanner OSIS/Guru.</p>
          <p>• QR Code terhubung unik dengan identitas pemilik dan diverifikasi server.</p>
        </div>

        <div className="flex items-center justify-between text-[9px] sm:text-[10px] text-[#E3F2FD]/75 border-t border-white/15 pt-2">
          <span>Penerbit: {student.tsidIssuedBy || 'Administrasi TAMVESTA'}</span>
          <span className="font-mono">@{student.username || '-'}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={compact ? 'max-w-md mx-auto' : 'max-w-lg mx-auto'}>
        <div className="flex items-center justify-between mb-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#082B55] uppercase tracking-wider">
            <CreditCard className="w-4 h-4 text-[#0D47A1]" />
            TSID CARD ({side === 'front' ? 'Sisi Depan' : 'Sisi Belakang'})
          </span>
          <button
            type="button"
            onClick={() => setSide((prev) => (prev === 'front' ? 'back' : 'front'))}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E3F2FD] hover:bg-[#64B5F6]/30 text-[#0D47A1] text-xs font-bold border border-[#64B5F6]/50 transition cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Putar Kartu ({side === 'front' ? 'Belakang' : 'Depan'})
          </button>
        </div>

        {side === 'front' ? <FrontCardFace /> : <BackCardFace />}

        {!isCardValid && (
          <div className="mt-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Status TSID saat ini {activeStatusLabel.toUpperCase()}. Hubungi Admin Administrasi untuk aktivasi ulang.
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3.5 print:hidden">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#0D47A1] hover:bg-[#082B55] text-white font-bold text-xs shadow-sm transition cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Lihat Kartu</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadTsid('pdf')}
            disabled={downloading}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#082B55] hover:bg-[#0D47A1] text-white font-bold text-xs shadow-sm transition disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Memproses...' : 'Unduh PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadTsid('png')}
            disabled={downloading}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#E3F2FD] hover:bg-blue-100 text-[#0D47A1] border border-[#90CAF9] font-bold text-xs shadow-xs transition disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Unduh PNG</span>
          </button>
          <button
            type="button"
            onClick={handlePrintTsid}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#2196F3] hover:bg-[#1976D2] text-white font-bold text-xs shadow-sm transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Kartu</span>
          </button>
        </div>
      </div>

      {/* Printable Double-Sided Standard Sheet */}
      <div className="hidden print:flex tsid-print-sheet">
        <div className="text-center mb-2">
          <p className="font-black text-sm text-[#082B55]">
            KARTU TANDA SISWA DIGITAL (TSID) — PERGURUAN TAMANSISWA BATAM
          </p>
          <p className="text-xs text-slate-600">
            Kartu Identitas Digital Resmi — Sisi Depan & Belakang
          </p>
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
        <div className="fixed inset-0 z-[80] bg-[#082B55]/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-[#0D47A1] bg-[#E3F2FD] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Terintegrasi Database TAMVESTA
                </span>
                <h3 className="text-lg font-black text-[#082B55] mt-1">
                  TAMANSISWA STUDENT ID (TSID) — {student.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full hover:bg-[#E3F2FD] text-[#0D47A1]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-black text-[#0D47A1]/70 uppercase tracking-wider mb-1.5">
                  Sisi Depan Kartu
                </p>
                <FrontCardFace />
              </div>
              <div>
                <p className="text-xs font-black text-[#0D47A1]/70 uppercase tracking-wider mb-1.5">
                  Sisi Belakang Kartu
                </p>
                <BackCardFace />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E3F2FD]">
              <button
                type="button"
                onClick={() => handleDownloadTsid('pdf')}
                disabled={downloading}
                className="px-4 py-2 rounded-xl bg-[#082B55] hover:bg-[#0D47A1] text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-4 h-4" /> Unduh TSID (PDF)
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTsid('png')}
                disabled={downloading}
                className="px-4 py-2 rounded-xl bg-[#E3F2FD] hover:bg-blue-100 text-[#0D47A1] border border-[#90CAF9] font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Download className="w-4 h-4" /> Unduh PNG
              </button>
              <button
                type="button"
                onClick={handlePrintTsid}
                className="px-4 py-2 rounded-xl bg-[#2196F3] hover:bg-[#1976D2] text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak Dua Sisi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
