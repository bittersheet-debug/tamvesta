import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  QrCode,
  FileSpreadsheet,
  History,
  Users,
  Megaphone,
  Bell,
  User as UserIcon,
  Settings,
  Download,
  CheckCircle2,
  XCircle,
  Search,
  Eye,
  Plus,
  Send,
  ShieldCheck,
  Calendar,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { api } from '../../lib/api.ts';
import { openPermissionManager } from '../../lib/permissionService.ts';
import { ScannerPage } from '../attendance/ScannerPage.tsx';
import { ProfilePage } from '../profile/ProfilePage.tsx';
import { NotificationsModal } from '../../components/NotificationsModal.tsx';
import { UserBadges } from '../../components/VerifiedBadge.tsx';
import { TsidCard } from '../../components/TsidCard.tsx';
import type {
  Announcement,
  AttendanceEvent,
  AttendanceRecord,
  AttendanceScanLog,
  SchoolActivityLog,
  User,
} from '../../types/index.ts';

type OsisTab =
  | 'dashboard'
  | 'absensi'
  | 'laporan'
  | 'riwayat'
  | 'siswa'
  | 'pengumuman'
  | 'notifikasi'
  | 'profil'
  | 'pengaturan';

export const OsisDashboard: React.FC = () => {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [activeTab, setActiveTab] = useState<OsisTab>('dashboard');
  const [students, setStudents] = useState<Partial<User>[]>([]);
  const [events, setEvents] = useState<(AttendanceEvent & { totalAttendees?: number })[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [reportData, setReportData] = useState<{
    event?: AttendanceEvent;
    records: AttendanceRecord[];
    presentStudents: Partial<User>[];
    absentStudents: Partial<User>[];
    totalStudents: number;
    presentCount: number;
    absentCount: number;
  } | null>(null);
  const [scanLogs, setScanLogs] = useState<AttendanceScanLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<SchoolActivityLog[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const [studentSearch, setStudentSearch] = useState('');
  const [previewTsidStudent, setPreviewTsidStudent] = useState<Partial<User> | null>(null);
  const [reportSubTab, setReportSubTab] = useState<'hadir' | 'belum' | 'scan_logs'>('hadir');
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);

  // OSIS Announcement composer
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annLoading, setAnnLoading] = useState(false);

  const loadOsisData = async () => {
    try {
      const [stuRes, evRes, logsRes, annRes, scanRes] = await Promise.all([
        api.getOsisStudents(),
        api.getAttendanceEvents(),
        api.getActivityLogs(),
        api.getAnnouncements(),
        api.getAttendanceScanLogs(),
      ]);
      setStudents(Array.isArray(stuRes) ? stuRes : []);
      setEvents(Array.isArray(evRes) ? evRes : []);
      setActivityLogs(Array.isArray(logsRes) ? logsRes : []);
      setAnnouncements(Array.isArray(annRes) ? annRes : []);
      setScanLogs(Array.isArray(scanRes) ? scanRes : []);
      if (Array.isArray(evRes) && evRes.length > 0 && !selectedEventId) {
        const openEv = evRes.find((e) => e.isOpen) || evRes[0];
        setSelectedEventId(openEv.id);
      }
    } catch (err) {
      console.error('Failed to load OSIS dashboard data:', err);
    }
  };

  useEffect(() => {
    loadOsisData();
  }, []);

  useEffect(() => {
    if (!selectedEventId) {
      setReportData(null);
      return;
    }
    api
      .getAttendanceEventReport(selectedEventId)
      .then(setReportData)
      .catch(() => setReportData(null));
  }, [selectedEventId, activeTab]);

  const handlePublishOsisAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;
    setAnnLoading(true);
    try {
      const created = await api.createAnnouncement({
        title: annTitle.trim(),
        content: annContent.trim(),
        category: 'Kegiatan',
      });
      setAnnouncements((prev) => [created, ...prev]);
      setAnnTitle('');
      setAnnContent('');
      showSuccess('Pengumuman OSIS Diterbitkan', 'Pengumuman kegiatan OSIS kini tampil di Portal Siswa.');
    } catch (err: any) {
      showError('Gagal Menerbitkan', err?.message || 'Gagal menerbitkan pengumuman.');
    } finally {
      setAnnLoading(false);
    }
  };

  const [osisPerms, setOsisPerms] = useState({
    manageEvents: true,
    scanAttendance: true,
    publishAnnouncements: true,
    viewStudentDirectory: true,
    exportReports: true,
  });

  useEffect(() => {
    api.getOsisPermissions().then((p) => {
      if (p) setOsisPerms(p);
    }).catch(() => {});
  }, []);

  const filteredStudents = students.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.username || '').toLowerCase().includes(q) ||
      (s.kelas || '').toLowerCase().includes(q) ||
      (s.tsidNumber || '').toLowerCase().includes(q)
    );
  });

  const navItems: { id: OsisTab; label: string; icon: any }[] = [
    { id: 'dashboard', label: 'Dashboard OSIS', icon: LayoutDashboard },
    ...(osisPerms.manageEvents || osisPerms.scanAttendance ? [{ id: 'absensi' as OsisTab, label: 'Scan QR Absensi', icon: QrCode }] : []),
    ...(osisPerms.exportReports ? [{ id: 'laporan' as OsisTab, label: 'Laporan Absensi', icon: FileSpreadsheet }] : []),
    { id: 'riwayat', label: 'Riwayat Kegiatan', icon: History },
    ...(osisPerms.viewStudentDirectory ? [{ id: 'siswa' as OsisTab, label: 'Data Siswa', icon: Users }] : []),
    ...(osisPerms.publishAnnouncements ? [{ id: 'pengumuman' as OsisTab, label: 'Pengumuman', icon: Megaphone }] : []),
    { id: 'notifikasi', label: 'Notifikasi', icon: Bell },
    { id: 'profil', label: 'Profil OSIS', icon: UserIcon },
    { id: 'pengaturan', label: 'Pengaturan Akun', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 space-y-5">
      {/* Verified OSIS Header Banner */}
      <div className="bg-gradient-to-r from-[#0B1F3A] via-[#0F2E57] to-sky-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-sky-400/20 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src={user?.avatarUrl || '/assets/tamvesta_mascot.jpg'}
            alt="OSIS Tamansiswa Batam"
            className="w-14 h-14 rounded-2xl object-cover border-2 border-sky-300 shadow-lg bg-white shrink-0"
          />
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black tracking-tight">{user?.name || 'OSIS Perguruan Tamansiswa Batam'}</h1>
              <UserBadges user={user} size="md" />
            </div>
            <p className="text-xs text-sky-200 font-semibold">
              @{user?.username} • Portal Resmi OSIS Tamansiswa Batam
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Izin Aktif Administrator:{' '}
              {[
                osisPerms.manageEvents && 'Acara OSIS',
                osisPerms.scanAttendance && 'Scan QR',
                osisPerms.publishAnnouncements && 'Pengumuman',
                osisPerms.viewStudentDirectory && 'Direktori Siswa',
                osisPerms.exportReports && 'Laporan CSV',
              ]
                .filter(Boolean)
                .join(' • ') || 'Akses Dasar Saja'}
            </p>
          </div>
        </div>

        {(osisPerms.manageEvents || osisPerms.scanAttendance) && (
          <button
            type="button"
            onClick={() => setActiveTab('absensi')}
            className="px-4 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-black text-xs flex items-center gap-2 shadow-lg transition cursor-pointer"
          >
            <QrCode className="w-4 h-4" /> Scan QR Absensi
          </button>
        )}
      </div>

      {/* Horizontal Scrollable Menu Navigation */}
      <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-xs flex items-center gap-1 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap transition ${
                active ? 'bg-[#0B1F3A] text-white shadow-sm' : 'text-slate-600 hover:bg-sky-50 hover:text-sky-700'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-300' : 'text-sky-600'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. DASHBOARD OSIS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Siswa Aktif Terdaftar</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{students.filter((s) => s.isActive && !s.isAlumni).length}</p>
            </div>
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Total Event OSIS & Sekolah</p>
              <p className="text-2xl font-black text-blue-700 mt-1">{events.length}</p>
            </div>
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Sesi Event Terbuka</p>
              <p className="text-2xl font-black text-amber-600 mt-1">{events.filter((e) => e.isOpen).length}</p>
            </div>
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Total Scan QR Tercatat</p>
              <p className="text-2xl font-black text-indigo-700 mt-1">{scanLogs.filter((l) => l.resultStatus === 'SUCCESS').length}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
              <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" /> Event Terbaru
              </h3>
              {events.slice(0, 5).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <div>
                    <p className="text-xs font-black text-slate-900">{ev.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {ev.eventDate} • {ev.startTime || '08:00'} • {ev.totalAttendees || 0} Hadir
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEventId(ev.id);
                      setActiveTab('absensi');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-[11px] font-bold"
                  >
                    Kelola
                  </button>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
              <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" /> Aktivitas Pemindaian Terakhir
              </h3>
              {scanLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{log.studentName || 'QR Tidak Dikenal'}</p>
                    <p className="text-[10px] text-slate-500 truncate">{log.reason}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                      log.resultStatus === 'SUCCESS' ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {log.resultStatus}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. SCAN QR ABSENSI OSIS (Scanner Otomatis + Riwayat Pemindaian) */}
      {activeTab === 'absensi' && (
        osisPerms.manageEvents || osisPerms.scanAttendance ? (
          <ScannerPage
            autoStartCamera={true}
            onBackToDashboard={() => {
              loadOsisData();
              setActiveTab('dashboard');
            }}
          />
        ) : (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center text-xs text-slate-600">
            Akses Scanner & Acara OSIS saat ini dinonaktifkan oleh Administrator.
          </div>
        )
      )}

      {/* 3. LAPORAN ABSENSI */}
      {activeTab === 'laporan' && osisPerms.exportReports && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-black text-base text-slate-900">Laporan Absensi Kegiatan OSIS</h2>
              <p className="text-xs text-slate-500">Daftar siswa hadir, siswa belum hadir, dan log validasi QR Code.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.eventDate})
                  </option>
                ))}
              </select>
              {selectedEventId && (
                <a
                  href={`/api/attendance/export/${encodeURIComponent(selectedEventId)}?token=${encodeURIComponent(localStorage.getItem('tamvesta_auth_token') || '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> Unduh CSV
                </a>
              )}
            </div>
          </div>

          {reportData && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200 text-center">
                  <p className="text-[11px] font-bold text-blue-700">HADIR</p>
                  <p className="text-xl font-black text-blue-900">{reportData.presentCount}</p>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                  <p className="text-[11px] font-bold text-amber-700">BELUM HADIR</p>
                  <p className="text-xl font-black text-amber-900">{reportData.absentCount}</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                  <p className="text-[11px] font-bold text-slate-500">TOTAL SISWA AKTIF</p>
                  <p className="text-xl font-black text-slate-900">{reportData.totalStudents}</p>
                </div>
              </div>

              <div className="flex gap-2">
                {[
                  { id: 'hadir', label: `Siswa Hadir (${reportData.presentCount})` },
                  { id: 'belum', label: `Belum Hadir (${reportData.absentCount})` },
                  { id: 'scan_logs', label: `Log Validasi QR (${scanLogs.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setReportSubTab(t.id as any)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black ${
                      reportSubTab === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {reportSubTab === 'hadir' && (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Nama Siswa</th>
                        <th className="p-3">TSID / Username</th>
                        <th className="p-3">Kelas</th>
                        <th className="p-3">Waktu Scan</th>
                        <th className="p-3">Pemindai</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportData.records.map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50">
                          <td className="p-3 font-bold text-slate-900">{rec.studentName}</td>
                          <td className="p-3 font-mono text-slate-600">{rec.tsidNumber || `@${rec.username}`}</td>
                          <td className="p-3">{rec.kelas || '-'}</td>
                          <td className="p-3 text-slate-500">{new Date(rec.verifiedAt).toLocaleString('id-ID')}</td>
                          <td className="p-3 text-slate-600">{rec.verifiedBy}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[10px] inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> {rec.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reportSubTab === 'belum' && (
                <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Nama Siswa</th>
                        <th className="p-3">Username</th>
                        <th className="p-3">No. TSID</th>
                        <th className="p-3">Kelas</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportData.absentStudents.map((stu) => (
                        <tr key={stu.id} className="hover:bg-slate-50">
                          <td className="p-3 font-bold text-slate-900">{stu.name}</td>
                          <td className="p-3 font-mono">@{stu.username}</td>
                          <td className="p-3 font-mono text-slate-600">{stu.tsidNumber || '-'}</td>
                          <td className="p-3">{stu.kelas || '-'}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-black text-[10px] inline-flex items-center gap-1">
                              <XCircle className="w-3 h-3" /> Belum Hadir
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reportSubTab === 'scan_logs' && (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {scanLogs.map((log) => (
                    <div key={log.id} className="p-3 rounded-2xl border border-slate-200 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900">
                          {log.studentName || 'QR Invalid'} • {log.eventName || log.eventId}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {log.reason} • Pemindai: {log.scannerName} ({log.scannerRole}) •{' '}
                          {new Date(log.timestamp).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          log.resultStatus === 'SUCCESS' ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {log.resultStatus}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 4. RIWAYAT KEGIATAN */}
      {activeTab === 'riwayat' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-3">
          <h2 className="font-black text-base text-slate-900">Riwayat Kegiatan & Audit Absensi</h2>
          <div className="space-y-2">
            {activityLogs.slice(0, 40).map((log) => (
              <div key={log.id} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-slate-900">{log.title}</span>
                  <span className="text-[10px] text-slate-400">{new Date(log.timestamp).toLocaleString('id-ID')}</span>
                </div>
                <p className="text-slate-600 mt-0.5">{log.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. DATA SISWA (READ-ONLY — Tanpa Hak Ubah/Hapus Data Admin) */}
      {activeTab === 'siswa' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-black text-base text-slate-900">Direktori Data Siswa (Read-Only OSIS)</h2>
              <p className="text-xs text-slate-500">Hanya dapat melihat data siswa dan kartu TSID untuk verifikasi kegiatan.</p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Cari nama, username, kelas, TSID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 font-black uppercase text-[10px] text-slate-600">
                <tr>
                  <th className="p-3">Nama Siswa</th>
                  <th className="p-3">Username</th>
                  <th className="p-3">Nomor TSID</th>
                  <th className="p-3">Kelas</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">TSID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{stu.name}</span>
                      <UserBadges user={stu} size="xs" />
                    </td>
                    <td className="p-3 font-mono text-slate-600">@{stu.username}</td>
                    <td className="p-3 font-mono text-blue-700 font-bold">{stu.tsidNumber || '-'}</td>
                    <td className="p-3">{stu.kelas || '-'}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          stu.isActive ? 'bg-blue-100 text-blue-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {stu.isAlumni ? 'Alumni' : stu.isActive ? 'Siswa Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewTsidStudent(stu)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-800 font-bold text-[11px] inline-flex items-center gap-1"
                      >
                        <CreditCard className="w-3.5 h-3.5" /> Lihat TSID
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. PENGUMUMAN OSIS */}
      {activeTab === 'pengumuman' && osisPerms.publishAnnouncements && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handlePublishOsisAnnouncement} className="lg:col-span-5 bg-white rounded-3xl p-5 border border-slate-200 space-y-3 h-fit">
            <h3 className="font-black text-sm text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-blue-600" /> Buat Pengumuman Kegiatan OSIS
            </h3>
            <input
              type="text"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Judul pengumuman kegiatan OSIS..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
              required
            />
            <textarea
              rows={4}
              value={annContent}
              onChange={(e) => setAnnContent(e.target.value)}
              placeholder="Tulis informasi detail lomba, rapat, atau kegiatan siswa..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              required
            />
            <button
              type="submit"
              disabled={annLoading}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> {annLoading ? 'Mengirim...' : 'Publikasikan Pengumuman'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-3xl p-5 border border-slate-200 space-y-3">
            <h3 className="font-black text-sm text-slate-900">Daftar Pengumuman ({announcements.length})</h3>
            <div className="space-y-2.5 max-h-[480px] overflow-y-auto">
              {announcements.map((ann) => (
                <div key={ann.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1">
                  <div className="flex items-center justify-between">
                    <h4 className="font-black text-xs sm:text-sm text-slate-900">{ann.title}</h4>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">{ann.category}</span>
                  </div>
                  <p className="text-xs text-slate-600 whitespace-pre-line">{ann.content}</p>
                  <p className="text-[10px] text-slate-400">
                    {ann.authorName} • {new Date(ann.createdAt).toLocaleString('id-ID')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 7. NOTIFIKASI */}
      {activeTab === 'notifikasi' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 text-center space-y-3">
          <Bell className="w-10 h-10 text-blue-600 mx-auto" />
          <h3 className="font-black text-base text-slate-900">Pusat Notifikasi OSIS</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Lihat seluruh notifikasi terbaru dari sistem, pengumuman sekolah, serta konfirmasi absensi event.
          </p>
          <button
            type="button"
            onClick={() => setIsNotifModalOpen(true)}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-2"
          >
            <Eye className="w-4 h-4" /> Buka Kotak Notifikasi
          </button>
        </div>
      )}

      {/* 8. PROFIL OSIS */}
      {activeTab === 'profil' && <ProfilePage onBack={() => setActiveTab('dashboard')} />}

      {/* 9. PENGATURAN AKUN */}
      {activeTab === 'pengaturan' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-4">
          <h3 className="font-black text-base text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" /> Pengaturan Akun & Izin Perangkat OSIS
          </h3>
          <p className="text-xs text-slate-600">
            Kelola izin kamera QR Scanner, notifikasi event real-time, akses file laporan CSV, dan profil akun OSIS Terverifikasi.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => openPermissionManager('camera', 'Scanner QR Absensi OSIS')}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black"
            >
              Kelola Izin Perangkat (Kamera, Notifikasi & File)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profil')}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black"
            >
              Ubah Password / Profil OSIS
            </button>
          </div>
        </div>
      )}

      {previewTsidStudent && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-5 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="font-black text-sm text-slate-900">Preview TSID Siswa (Read-Only)</h4>
              <button
                type="button"
                onClick={() => setPreviewTsidStudent(null)}
                className="px-3 py-1 rounded-xl bg-slate-100 text-xs font-bold text-slate-600"
              >
                Tutup
              </button>
            </div>
            <TsidCard student={previewTsidStudent} compact />
          </div>
        </div>
      )}

      <NotificationsModal isOpen={isNotifModalOpen} onClose={() => setIsNotifModalOpen(false)} />
    </div>
  );
};
