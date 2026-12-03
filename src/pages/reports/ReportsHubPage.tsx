import React, { useEffect, useState } from 'react';
import {
  FileText,
  ShieldCheck,
  Download,
  AlertTriangle,
  ClipboardCheck,
  LifeBuoy,
  RefreshCw,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../lib/api.ts';
import { SchoolReportsPage } from './SchoolReportsPage.tsx';
import type {
  ActivityPermission,
  AppReport,
  AttendanceEvent,
  LostFoundItem,
  OsisPermissionsConfig,
  PasswordResetRequest,
} from '../../types/index.ts';

interface ReportsHubPageProps {
  onOpenRolePortal?: () => void;
  onBack?: () => void;
}

export const ReportsHubPage: React.FC<ReportsHubPageProps> = ({ onOpenRolePortal, onBack }) => {
  const { user } = useAuth();
  const userRole = (user?.role || 'siswa').toLowerCase();

  const [loadingStats, setLoadingStats] = useState(true);
  const [appReports, setAppReports] = useState<AppReport[]>([]);
  const [lfItems, setLfItems] = useState<LostFoundItem[]>([]);
  const [activityPerms, setActivityPerms] = useState<ActivityPermission[]>([]);
  const [resetTickets, setResetTickets] = useState<PasswordResetRequest[]>([]);
  const [suspiciousOpenCount, setSuspiciousOpenCount] = useState<number | null>(null);
  const [osisEvents, setOsisEvents] = useState<AttendanceEvent[]>([]);
  const [osisPerms, setOsisPerms] = useState<OsisPermissionsConfig | null>(null);

  const loadRoleReportData = async () => {
    setLoadingStats(true);
    try {
      const [reportsRes, lfRes, permsRes] = await Promise.all([
        api.getAppReports().catch(() => [] as AppReport[]),
        api.getLostFoundItems().catch(() => [] as LostFoundItem[]),
        api.getActivityPermissions().catch(() => [] as ActivityPermission[]),
      ]);
      setAppReports(Array.isArray(reportsRes) ? reportsRes : []);
      setLfItems(Array.isArray(lfRes) ? lfRes : []);
      setActivityPerms(Array.isArray(permsRes) ? permsRes : []);

      if (userRole === 'admin') {
        const [secOv, adminTickets] = await Promise.all([
          api.getSecurityOverview().catch(() => null),
          api.getPasswordResetRequests().catch(() => [] as PasswordResetRequest[]),
        ]);
        if (secOv) setSuspiciousOpenCount(secOv.counts.suspiciousOpenCount);
        setResetTickets(Array.isArray(adminTickets) ? adminTickets : []);
      } else if (userRole === 'support') {
        const supTickets = await api.supportGetResetTickets().catch(() => [] as PasswordResetRequest[]);
        setResetTickets(Array.isArray(supTickets) ? supTickets : []);
      } else if (userRole === 'osis') {
        const [op, evs] = await Promise.all([
          api.getOsisPermissions().catch(() => null),
          api.getAttendanceEvents().catch(() => [] as AttendanceEvent[]),
        ]);
        if (op) setOsisPerms(op);
        setOsisEvents(Array.isArray(evs) ? evs : []);
      }
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    loadRoleReportData();
  }, [userRole]);

  const roleSubtitleMap: Record<string, string> = {
    siswa: 'Laporan Lost & Found, pengajuan izin kegiatan, dan kendala layanan sekolah.',
    admin: 'Ringkasan laporan sistem, tiket keamanan, perizinan kegiatan & Lost and Found.',
    support: 'Antrean tiket kendala pengguna, reset sandi siswa & laporan bantuan akun.',
    osis: 'Ekspor laporan kehadiran event OSIS, izin kegiatan & layanan siswa.',
    guru: 'Laporan kendala kelas, izin kegiatan & pengawasan Lost and Found.',
    kepala_sekolah: 'Rekapitulasi laporan sekolah, perizinan kegiatan & monitoring.',
    tata_usaha: 'Laporan administrasi layanan siswa, izin tempat & inventaris Lost and Found.',
    satpam: 'Laporan barang ditemukan/hilang & pemeriksaan izin kegiatan sekolah.',
  };

  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('tamvesta_auth_token') || '' : '';

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-5 py-4 space-y-5 pb-28 sm:pb-32 page-transition-enter">
      {/* Blue Modern Role-Aware Reports Header */}
      <div
        className="rounded-3xl p-5 sm:p-6 text-white shadow-[0_14px_34px_-10px_rgba(13,71,161,0.45)] relative overflow-hidden"
        style={{
          background: 'linear-gradient(145deg, #082B55 0%, #0D47A1 60%, #2196F3 100%)',
        }}
      >
        <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-[#64B5F6]/20 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-extrabold uppercase tracking-wider text-[#E3F2FD]">
              <FileText className="w-3.5 h-3.5" />
              <span>Pusat Laporan • Role {userRole.toUpperCase()}</span>
            </div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight">
              Laporan & Layanan Terpadu TAMVESTA
            </h1>
            <p className="text-xs sm:text-sm text-[#E3F2FD]/90 max-w-2xl">
              {roleSubtitleMap[userRole] || roleSubtitleMap.siswa}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadRoleReportData}
              disabled={loadingStats}
              className="px-3.5 py-2 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            {userRole !== 'siswa' && onOpenRolePortal && (
              <button
                type="button"
                onClick={onOpenRolePortal}
                className="px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] text-xs font-extrabold shadow flex items-center gap-1.5 transition cursor-pointer"
              >
                <span>Buka Portal {userRole.toUpperCase()}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Database Summary Cards (Strictly Real DB Metrics by Permission) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] shadow-xs">
          <p className="text-[11px] font-bold text-[#0D47A1]/70 uppercase">Lost & Found</p>
          <p className="text-2xl font-black text-[#082B55] mt-1">{lfItems.length}</p>
          <p className="text-[11px] text-slate-500">
            {lfItems.filter((i) => i.status !== 'laporan_selesai' && i.status !== 'barang_telah_dikembalikan').length} status aktif
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] shadow-xs">
          <p className="text-[11px] font-bold text-[#0D47A1]/70 uppercase">Izin Kegiatan</p>
          <p className="text-2xl font-black text-[#082B55] mt-1">{activityPerms.length}</p>
          <p className="text-[11px] text-slate-500">
            {activityPerms.filter((p) => p.status === 'menunggu_satpam' || p.status === 'menunggu_kepsek' || p.status === 'perlu_revisi').length} menunggu proses
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] shadow-xs">
          <p className="text-[11px] font-bold text-[#0D47A1]/70 uppercase">Laporan Kendala</p>
          <p className="text-2xl font-black text-[#082B55] mt-1">{appReports.length}</p>
          <p className="text-[11px] text-slate-500">
            {appReports.filter((r) => r.status !== 'selesai' && r.status !== 'ditolak').length} terbuka
          </p>
        </div>

        {userRole === 'admin' && (
          <div className="bg-white rounded-2xl p-4 border border-[#64B5F6]/50 shadow-xs">
            <p className="text-[11px] font-bold text-[#2196F3] uppercase flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Tiket & Alert
            </p>
            <p className="text-2xl font-black text-[#082B55] mt-1">
              {resetTickets.filter((t) => t.status === 'pending').length}
            </p>
            <p className="text-[11px] text-slate-500">
              {suspiciousOpenCount ?? 0} alert keamanan
            </p>
          </div>
        )}

        {userRole === 'support' && (
          <div className="bg-white rounded-2xl p-4 border border-[#64B5F6]/50 shadow-xs">
            <p className="text-[11px] font-bold text-[#2196F3] uppercase flex items-center gap-1">
              <LifeBuoy className="w-3.5 h-3.5" /> Tiket Reset Siswa
            </p>
            <p className="text-2xl font-black text-[#082B55] mt-1">
              {resetTickets.filter((t) => t.status === 'pending').length}
            </p>
            <p className="text-[11px] text-slate-500">dari {resetTickets.length} total pengajuan</p>
          </div>
        )}

        {userRole === 'osis' && (
          <div className="bg-white rounded-2xl p-4 border border-[#64B5F6]/50 shadow-xs">
            <p className="text-[11px] font-bold text-[#2196F3] uppercase flex items-center gap-1">
              <ClipboardCheck className="w-3.5 h-3.5" /> Event Absensi
            </p>
            <p className="text-2xl font-black text-[#082B55] mt-1">{osisEvents.length}</p>
            <p className="text-[11px] text-slate-500">
              {osisEvents.filter((e) => e.isOpen).length} sesi sedang dibuka
            </p>
          </div>
        )}

        {['siswa', 'guru', 'kepala_sekolah', 'tata_usaha', 'satpam', 'panitia'].includes(userRole) && (
          <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] shadow-xs">
            <p className="text-[11px] font-bold text-[#0D47A1]/70 uppercase">Status Akses</p>
            <p className="text-sm font-black text-[#0D47A1] mt-2 uppercase">{userRole}</p>
            <p className="text-[11px] text-slate-500">Terkoneksi ke Database</p>
          </div>
        )}
      </div>

      {/* Role-Specific Report Export Box for OSIS (Respecting Admin Permission) */}
      {userRole === 'osis' && (
        <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#082B55] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#2196F3]" />
              <span>Laporan Kehadiran Event OSIS</span>
            </h2>
            {!osisPerms?.exportReports && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
                <Lock className="w-3 h-3" /> Ekspor dibatasi Admin
              </span>
            )}
          </div>
          {osisEvents.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada event absensi OSIS tercatat.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {osisEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#E3F2FD] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#082B55]">{ev.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {ev.eventDate || '-'} • {ev.location || ev.status || 'Aktif'}
                    </p>
                  </div>
                  {osisPerms?.exportReports ? (
                    <a
                      href={`/api/attendance/export/${encodeURIComponent(ev.id)}?token=${encodeURIComponent(token)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl bg-[#0D47A1] hover:bg-[#082B55] text-white font-bold text-[11px] inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> Unduh CSV
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu izin ekspor Admin</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin Quick Alert Strip */}
      {userRole === 'admin' && (suspiciousOpenCount ?? 0) > 0 && (
        <div className="rounded-2xl bg-[#E3F2FD] border border-[#2196F3]/40 p-4 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#082B55]">
            <AlertTriangle className="w-5 h-5 text-[#0D47A1] shrink-0" />
            <span>
              Terdapat <strong>{suspiciousOpenCount}</strong> peringatan aktivitas mencurigakan &{' '}
              <strong>{resetTickets.filter((t) => t.status === 'pending').length}</strong> tiket sandi menunggu tinjauan Administrator.
            </span>
          </div>
          {onOpenRolePortal && (
            <button
              type="button"
              onClick={onOpenRolePortal}
              className="px-3 py-1.5 rounded-xl bg-[#0D47A1] text-white font-bold shrink-0 cursor-pointer"
            >
              Tinjau Sekarang
            </button>
          )}
        </div>
      )}

      {/* Existing Full Interactive Reports System (Lost & Found, Izin Kegiatan, Laporan Aplikasi) */}
      <SchoolReportsPage onBack={onBack} />
    </div>
  );
};
