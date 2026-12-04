import React, { useEffect, useMemo, useState, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  UserCog,
  CreditCard,
  Layers,
  Bell,
  FileText,
  Settings,
  LogOut,
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Check,
  Sparkles,
  Printer,
  Download,
  RefreshCw,
  CheckCircle2,
  XCircle,
  KeyRound,
  Menu,
  X,
  AlertCircle,
  Clock,
  ShieldCheck,
  DollarSign,
  UserCheck,
  UserX,
  Calendar,
  Lock,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { api } from '../../lib/api.ts';
import type {
  Announcement,
  AppNotification,
  SchoolActivityLog,
  SchoolClass,
  User,
  UserRole,
} from '../../types/index.ts';
import { UserBadges } from '../../components/VerifiedBadge.tsx';
import { TsidCard } from '../../components/TsidCard.tsx';
import { StudentProfileModal } from '../../components/StudentProfileModal.tsx';
import { ClassManagementTab } from '../admin/ClassManagementTab.tsx';
import { ProfilePage } from '../profile/ProfilePage.tsx';
import { TuDashboard } from '../tu/TuDashboard.tsx';
import { ConfirmDeleteModal } from '../../components/ConfirmDeleteModal.tsx';
import { PasswordField } from '../../components/PasswordField.tsx';
import {
  generateStrongClientPassword,
  isSpecialPasswordCategoryRole,
} from '../../lib/passwordGenerator.ts';

interface GeneratedPasswordBoxProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  onManualGenerate?: () => void;
  onCopySuccess?: () => void;
  required?: boolean;
  placeholder?: string;
  minLength?: number;
  isSpecialCategory?: boolean;
  helperText?: string;
}

const GeneratedPasswordBox: React.FC<GeneratedPasswordBoxProps> = ({
  label,
  value,
  onChange,
  onManualGenerate,
  onCopySuccess,
  required = true,
  placeholder = 'Min. 6 karakter',
  minLength = 6,
  isSpecialCategory = false,
  helperText,
}) => {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopySuccess?.();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <label className="block font-bold text-[#082B55]">{label}</label>
        {!isSpecialCategory && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[10px] font-extrabold">
            <Sparkles className="w-3 h-3" /> Generator Aktif
          </span>
        )}
      </div>
      <PasswordField
        required={required}
        minLength={minLength}
        value={value}
        visible={visible}
        onVisibleChange={setVisible}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-mono"
      />
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          className="px-2.5 py-1 rounded-lg bg-[#F4F8FF] hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#90CAF9]/70 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{visible ? 'Sembunyikan Password' : 'Lihat Password'}</span>
        </button>
        <button
          type="button"
          disabled={!value}
          onClick={handleCopy}
          className="px-2.5 py-1 rounded-lg bg-[#F4F8FF] hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#90CAF9]/70 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Tersalin' : 'Salin Password'}</span>
        </button>
        {!isSpecialCategory && onManualGenerate && (
          <button
            type="button"
            onClick={() => {
              onManualGenerate();
            }}
            className="px-2.5 py-1 rounded-lg bg-[#2196F3] hover:bg-[#0D47A1] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate Password</span>
          </button>
        )}
      </div>
      {isSpecialCategory && (
        <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
          <strong>Pengecualian Kategori Khusus (OSIS / Support / Administrasi):</strong> Akun kategori ini dikecualikan dari perubahan otomatis Password Generator reguler. Masukkan password secara manual sesuai ketentuan Administrasi.
        </div>
      )}
      {helperText && (
        <p className="text-[11px] text-slate-500 leading-relaxed">{helperText}</p>
      )}
    </div>
  );
};

type AdminisMenuId =
  | 'beranda'
  | 'students'
  | 'teachers'
  | 'accounts'
  | 'tsid'
  | 'classes'
  | 'announcements'
  | 'reports'
  | 'profile';

const MENU_ITEMS: { id: AdminisMenuId; label: string; shortLabel: string; icon: React.ComponentType<any> }[] = [
  { id: 'beranda', label: 'Beranda', shortLabel: 'Beranda', icon: LayoutDashboard },
  { id: 'students', label: 'Data Siswa', shortLabel: 'Siswa', icon: Users },
  { id: 'teachers', label: 'Data Guru', shortLabel: 'Guru', icon: GraduationCap },
  { id: 'accounts', label: 'Manajemen Akun', shortLabel: 'Akun', icon: UserCog },
  { id: 'tsid', label: 'TAMANSISWA STUDENT ID', shortLabel: 'TSID', icon: CreditCard },
  { id: 'classes', label: 'Manajemen Kelas', shortLabel: 'Kelas', icon: Layers },
  { id: 'announcements', label: 'Pengumuman', shortLabel: 'Info', icon: Bell },
  { id: 'reports', label: 'Laporan', shortLabel: 'Laporan', icon: FileText },
  { id: 'profile', label: 'Pengaturan Profil', shortLabel: 'Profil', icon: Settings },
];

const ROLE_LABEL: Record<string, string> = {
  admin: 'Admin Sekolah',
  administrasi: 'Administrasi',
  tata_usaha: 'Administrasi / TU',
  guru: 'Guru',
  siswa: 'Siswa',
  kepala_sekolah: 'Kepala Sekolah',
  osis: 'OSIS',
  support: 'Support',
  satpam: 'Satpam',
  panitia: 'Panitia',
};

const ROLE_ACCESS_INFO: Record<
  string,
  {
    title: string;
    scope: string;
    permissions: string[];
    adminManagementNote: string;
  }
> = {
  guru: {
    title: 'Hak Akses Portal Guru',
    scope: 'Pengajaran, Materi, Quiz, Absensi Kelas & Artikel Guru',
    permissions: [
      'Akses Portal Guru & jadwal mengajar',
      'Buat materi pelajaran, bank soal, dan quiz siswa',
      'Kelola absensi QR dan rekap kehadiran kelas',
      'Publikasi artikel pendidikan & komunikasi Pesan DM',
    ],
    adminManagementNote:
      'Administrasi dapat mengelola data guru, mengatur username, me-reset password baru, serta mengaktifkan/menonaktifkan status login guru.',
  },
  siswa: {
    title: 'Hak Akses Portal Siswa',
    scope: 'Beranda, E-TAMVESTA, Kartu TSID Digital, Profil & Laporan',
    permissions: [
      'Akses pembelajaran, jadwal, pengumuman, dan kuis',
      'Kartu TSID Digital & QR Code absensi event/sekolah',
      'Feed sosial TAMVESTA, musik edukasi, game siswa, dan DM',
      'Tidak dapat mengakses menu pengelolaan akun Administrasi',
    ],
    adminManagementNote:
      'Administrasi mengelola pendaftaran siswa, penempatan kelas, kartu TSID, pengaturan username, status aktif/alumni, dan reset password.',
  },
  administrasi: {
    title: 'Hak Akses Administrasi',
    scope: 'Operasional Sekolah, Data Siswa, Guru, Akun & Laporan',
    permissions: [
      'Kelola data siswa, guru, rombel kelas, TSID, dan pengumuman',
      'Kelola akun non-Admin Sekolah (username, reset password, status)',
      'Akses laporan sekolah Excel/CSV/Print dan layanan TU',
      'Akun Admin Sekolah tetap terproteksi dan tidak dapat diubah',
    ],
    adminManagementNote: 'Dikelola langsung bersama Administrator Utama Perguruan Tamansiswa Batam.',
  },
  tata_usaha: {
    title: 'Hak Akses Administrasi / Tata Usaha',
    scope: 'Layanan TU, Administrasi Keuangan & Operasional Sekolah',
    permissions: [
      'Kelola data siswa, guru, rombel kelas, dan layanan TU/tagihan',
      'Pengaturan username, reset password, dan status akun non-Admin',
      'Ekspor dan cetak laporan resmi TAMVESTA',
    ],
    adminManagementNote: 'Setara Administrasi Sekolah untuk pengelolaan operasional non-Admin Sekolah.',
  },
  osis: {
    title: 'Hak Akses Pengurus OSIS',
    scope: 'Portal OSIS & Scanner Event Sekolah',
    permissions: [
      'Kelola kegiatan, informasi, dan absensi event OSIS',
      'Scan QR Code TSID siswa pada event sekolah',
      'Akses terbatas hanya pada fitur OSIS sesuai izin sekolah',
    ],
    adminManagementNote: 'Akun OSIS dan reset akses dikelola resmi oleh Administrasi Perguruan Tamansiswa Batam.',
  },
  kepala_sekolah: {
    title: 'Hak Akses Kepala Sekolah',
    scope: 'Monitoring Akademik & Ringkasan Sekolah',
    permissions: [
      'Pantau ringkasan sekolah, statistik siswa, dan aktivitas guru',
      'Lihat laporan kehadiran, pengumuman, dan capaian sekolah',
    ],
    adminManagementNote: 'Dikelola oleh Administrator / Administrasi Sekolah.',
  },
  support: {
    title: 'Hak Akses Support Bantuan',
    scope: 'Tiket Kendala & Verifikasi Identitas Siswa',
    permissions: [
      'Pantau laporan kendala teknis dan tiket bantuan pengguna',
      'Bantu pemulihan akun siswa sesuai batasan izin sistem',
    ],
    adminManagementNote: 'Tidak memiliki akses mengubah konfigurasi Administrator Utama.',
  },
  satpam: {
    title: 'Hak Akses Keamanan / Satpam',
    scope: 'Absensi Gerbang & Monitoring Masuk Sekolah',
    permissions: [
      'Scan kartu TSID siswa di pos gerbang masuk/keluar',
      'Catat log kehadiran harian gerbang sekolah',
    ],
    adminManagementNote: 'Pengaturan username, reset password, dan status aktif dikelola Administrasi.',
  },
  panitia: {
    title: 'Hak Akses Panitia',
    scope: 'Scanner Absensi Kegiatan Khusus',
    permissions: [
      'Akses pemindai QR kehadiran acara/kegiatan sekolah',
    ],
    adminManagementNote: 'Status dan akses kegiatan diatur oleh Administrasi.',
  },
  admin: {
    title: 'Hak Akses Admin Sekolah (Terproteksi)',
    scope: 'Kendali Penuh Sistem, Security Center & Infrastruktur',
    permissions: [
      'Akses penuh Security Center, Audit Log, Cloud Sync, dan Role Manager',
      'Dilindungi di tingkat backend agar tidak dapat diubah/dihapus Administrasi',
    ],
    adminManagementNote: 'Terproteksi penuh — hanya dapat diubah oleh akun Admin Sekolah sendiri.',
  },
};

function getRoleAccessInfo(role: string) {
  return (
    ROLE_ACCESS_INFO[role] || {
      title: `Hak Akses ${ROLE_LABEL[role] || role}`,
      scope: 'Akses standar aplikasi TAMVESTA',
      permissions: ['Login menggunakan kredensial resmi sekolah'],
      adminManagementNote: 'Dikelola melalui Dashboard Administrasi.',
    }
  );
}

export const AdministrasiDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const { showSuccess, showError } = useToast();

  const [activeMenu, setActiveMenu] = useState<AdminisMenuId>('beranda');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Real database datasets
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [schoolClasses, setSchoolClasses] = useState<SchoolClass[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activityLogs, setActivityLogs] = useState<SchoolActivityLog[]>([]);

  // Student filters & modals
  const [stuSearch, setStuSearch] = useState('');
  const [stuClassFilter, setStuClassFilter] = useState('all');
  const [stuStatusFilter, setStuStatusFilter] = useState<'all' | 'active' | 'inactive' | 'alumni' | 'pending'>('all');
  const [stuModalOpen, setStuModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<User | null>(null);
  const [stuForm, setStuForm] = useState({
    name: '',
    username: '',
    password: '',
    kelas: 'Kelas 7',
    gender: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    nisn: '',
    phone: '',
    email: '',
    isActive: true,
  });
  const [savingStu, setSavingStu] = useState(false);
  const [detailUser, setDetailUser] = useState<User | null>(null);

  // Teacher filters & modals
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherStatusFilter, setTeacherStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<User | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    username: '',
    password: '',
    jabatan: 'Guru Mata Pelajaran',
    phone: '',
    email: '',
    isActive: true,
  });
  const [savingTeacher, setSavingTeacher] = useState(false);
  const [detailTeacher, setDetailTeacher] = useState<User | null>(null);

  // Account management state
  const [accSearch, setAccSearch] = useState('');
  const [accRoleFilter, setAccRoleFilter] = useState<string>('all');
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [accForm, setAccForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'siswa' as UserRole,
    kelas: 'Kelas 7',
    jabatan: '',
    gender: 'Laki-laki' as 'Laki-laki' | 'Perempuan',
    phone: '',
    email: '',
    isActive: true,
  });
  const [savingAcc, setSavingAcc] = useState(false);
  const [accAutoGenerated, setAccAutoGenerated] = useState(false);
  const [issuedCredential, setIssuedCredential] = useState<{
    name: string;
    username: string;
    roleLabel: string;
    password: string;
    createdAt: string;
  } | null>(null);
  const [issuedPwVisible, setIssuedPwVisible] = useState(false);
  const [issuedPwCopied, setIssuedPwCopied] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resettingPw, setResettingPw] = useState(false);
  const [editAccTarget, setEditAccTarget] = useState<User | null>(null);
  const [editAccForm, setEditAccForm] = useState({
    name: '',
    username: '',
    role: 'guru' as UserRole,
    kelas: '',
    jabatan: '',
    email: '',
    phone: '',
    isActive: true,
  });
  const [savingEditAcc, setSavingEditAcc] = useState(false);
  const [accountInfoTarget, setAccountInfoTarget] = useState<User | null>(null);

  // TSID Generator & Printer state
  const [tsidSearch, setTsidSearch] = useState('');
  const [selectedTsidStudentId, setSelectedTsidStudentId] = useState<string>('');
  const [tsidBusy, setTsidBusy] = useState(false);

  // Announcements state
  const [annCategoryFilter, setAnnCategoryFilter] = useState<string>('all');
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [annForm, setAnnForm] = useState({
    title: '',
    category: 'Penting' as 'Penting' | 'Akademik' | 'Kegiatan' | 'Umum',
    publishedAt: new Date().toISOString().slice(0, 10),
    content: '',
  });
  const [savingAnn, setSavingAnn] = useState(false);

  // Reports sub-tab state
  const [reportTab, setReportTab] = useState<'students' | 'teachers' | 'accounts' | 'classes' | 'tu'>('students');

  // Confirm delete modal
  const [deleteConfirm, setDeleteConfirm] = useState<{
    title: string;
    itemName: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadAllData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [usersRes, classesRes, annsRes, logsRes, notifRes] = await Promise.all([
        api.getAllUsersAdmin().catch(() => [] as User[]),
        api.getSchoolClasses().catch(() => [] as SchoolClass[]),
        api.getAnnouncements().catch(() => [] as Announcement[]),
        api.getActivityLogs().catch(() => [] as SchoolActivityLog[]),
        api.getNotifications().catch(() => [] as AppNotification[]),
      ]);
      const cleanUsers = Array.isArray(usersRes) ? usersRes : [];
      setAllUsers(cleanUsers);
      setSchoolClasses(Array.isArray(classesRes) ? classesRes : []);
      setAnnouncements(Array.isArray(annsRes) ? annsRes : []);
      setActivityLogs(Array.isArray(logsRes) ? logsRes : []);
      setNotifications(Array.isArray(notifRes) ? notifRes : []);

      const stuList = cleanUsers.filter((u) => u.role === 'siswa');
      if (stuList.length > 0) {
        setSelectedTsidStudentId((prev) => (prev && stuList.some((s) => s.id === prev) ? prev : stuList[0].id));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAllData(false);
    const onSync = () => loadAllData(false);
    window.addEventListener('tamvesta_realtime_sync', onSync);
    return () => window.removeEventListener('tamvesta_realtime_sync', onSync);
  }, [loadAllData]);

  // Derived data from real DB
  const students = useMemo(() => allUsers.filter((u) => u.role === 'siswa'), [allUsers]);
  const activeStudents = useMemo(() => students.filter((s) => s.isActive && !s.isAlumni), [students]);
  const teachers = useMemo(() => allUsers.filter((u) => u.role === 'guru'), [allUsers]);
  const pendingRegistrations = useMemo(
    () => students.filter((s) => s.registrationStatus === 'pending' && !s.isActive),
    [students]
  );

  const uniqueClassesForFilter = useMemo(() => {
    const names = new Set<string>();
    schoolClasses.forEach((c) => names.add(c.name));
    students.forEach((s) => {
      if (s.kelas) names.add(s.kelas);
    });
    return Array.from(names).sort();
  }, [schoolClasses, students]);

  const filteredStudents = useMemo(() => {
    const q = stuSearch.trim().toLowerCase();
    return students.filter((s) => {
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.kelas || '').toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q) ||
        (s.tsidNumber || '').toLowerCase().includes(q);
      const matchClass =
        stuClassFilter === 'all' || (s.kelas || '').toLowerCase() === stuClassFilter.toLowerCase();
      const matchStatus =
        stuStatusFilter === 'all'
          ? true
          : stuStatusFilter === 'active'
          ? s.isActive && !s.isAlumni
          : stuStatusFilter === 'inactive'
          ? !s.isActive && s.registrationStatus !== 'pending'
          : stuStatusFilter === 'alumni'
          ? Boolean(s.isAlumni)
          : s.registrationStatus === 'pending';
      return matchSearch && matchClass && matchStatus;
    });
  }, [students, stuSearch, stuClassFilter, stuStatusFilter]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    return teachers.filter((t) => {
      const matchSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        (t.jabatan || '').toLowerCase().includes(q);
      const matchStatus =
        teacherStatusFilter === 'all'
          ? true
          : teacherStatusFilter === 'active'
          ? t.isActive
          : !t.isActive;
      return matchSearch && matchStatus;
    });
  }, [teachers, teacherSearch, teacherStatusFilter]);

  const filteredAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return allUsers.filter((u) => {
      const matchRole = accRoleFilter === 'all' || u.role === accRoleFilter;
      const matchQ =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.tsidNumber || '').toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [allUsers, accSearch, accRoleFilter]);

  const tsidStudents = useMemo(() => {
    const q = tsidSearch.trim().toLowerCase();
    return students.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.tsidNumber || '').toLowerCase().includes(q) ||
        (s.kelas || '').toLowerCase().includes(q)
    );
  }, [students, tsidSearch]);

  const selectedTsidStudent = useMemo(
    () => students.find((s) => s.id === selectedTsidStudentId) || tsidStudents[0] || null,
    [students, tsidStudents, selectedTsidStudentId]
  );

  // --- Handlers ---
  const openAddStudent = () => {
    setEditingStudent(null);
    setStuForm({
      name: '',
      username: '',
      password: generateStrongClientPassword(12),
      kelas: uniqueClassesForFilter[0] || 'Kelas 7',
      gender: 'Laki-laki',
      nisn: '',
      phone: '',
      email: '',
      isActive: true,
    });
    setStuModalOpen(true);
  };

  const openEditStudent = (s: User) => {
    setEditingStudent(s);
    setStuForm({
      name: s.name || '',
      username: s.username || '',
      password: '',
      kelas: s.kelas || 'Kelas 7',
      gender: s.gender || 'Laki-laki',
      nisn: s.nisn || '',
      phone: s.phone || '',
      email: s.email || '',
      isActive: s.isActive,
    });
    setStuModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStu(true);
    try {
      if (editingStudent) {
        await api.updateStudent(editingStudent.id, {
          name: stuForm.name,
          username: stuForm.username,
          kelas: stuForm.kelas,
          gender: stuForm.gender,
          nisn: stuForm.nisn,
          phone: stuForm.phone,
          email: stuForm.email,
          isActive: stuForm.isActive,
          ...(stuForm.password.trim() ? { password: stuForm.password.trim() } : {}),
        });
        showSuccess('Data Siswa Diperbarui', `Perubahan data ${stuForm.name} telah disimpan permanen ke database.`);
      } else {
        await api.createStudent({
          name: stuForm.name,
          username: stuForm.username,
          password: stuForm.password,
          kelas: stuForm.kelas,
          gender: stuForm.gender,
          nisn: stuForm.nisn,
          phone: stuForm.phone,
          email: stuForm.email,
          isActive: stuForm.isActive,
        });
        setIssuedCredential({
          name: stuForm.name,
          username: stuForm.username,
          roleLabel: 'Siswa',
          password: stuForm.password,
          createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        });
        setIssuedPwVisible(false);
        showSuccess('Siswa Berhasil Ditambahkan', `Akun @${stuForm.username} beserta TSID aktif tersimpan permanen & langsung aktif untuk login.`);
      }
      setStuModalOpen(false);
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Menyimpan Siswa', err?.message || 'Periksa kembali formulir siswa.');
    } finally {
      setSavingStu(false);
    }
  };

  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTeacherForm({
      name: '',
      username: '',
      password: generateStrongClientPassword(12),
      jabatan: 'Guru Mata Pelajaran',
      phone: '',
      email: '',
      isActive: true,
    });
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: User) => {
    setEditingTeacher(t);
    setTeacherForm({
      name: t.name || '',
      username: t.username || '',
      password: '',
      jabatan: t.jabatan || 'Guru Mata Pelajaran',
      phone: t.phone || '',
      email: t.email || '',
      isActive: t.isActive,
    });
    setTeacherModalOpen(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTeacher(true);
    try {
      if (editingTeacher) {
        await api.updateTeacher(editingTeacher.id, {
          name: teacherForm.name,
          username: teacherForm.username,
          jabatan: teacherForm.jabatan,
          phone: teacherForm.phone,
          email: teacherForm.email,
          isActive: teacherForm.isActive,
          ...(teacherForm.password.trim() ? { password: teacherForm.password.trim() } : {}),
        });
        showSuccess('Data Guru Diperbarui', `Data ${teacherForm.name} tersimpan ke database.`);
      } else {
        await api.createTeacher({
          name: teacherForm.name,
          username: teacherForm.username,
          password: teacherForm.password,
          jabatan: teacherForm.jabatan,
          phone: teacherForm.phone,
          email: teacherForm.email,
        });
        setIssuedCredential({
          name: teacherForm.name,
          username: teacherForm.username,
          roleLabel: 'Guru',
          password: teacherForm.password,
          createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        });
        setIssuedPwVisible(false);
        showSuccess('Guru Ditambahkan', `Akun guru @${teacherForm.username} langsung aktif & siap digunakan untuk login.`);
      }
      setTeacherModalOpen(false);
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Menyimpan Data Guru', err?.message || 'Periksa data guru.');
    } finally {
      setSavingTeacher(false);
    }
  };

  const openAddAccountModal = () => {
    setAccForm({
      name: '',
      username: '',
      password: generateStrongClientPassword(12),
      role: 'siswa',
      kelas: uniqueClassesForFilter[0] || 'Kelas 7',
      jabatan: '',
      gender: 'Laki-laki',
      phone: '',
      email: '',
      isActive: true,
    });
    setAccAutoGenerated(true);
    setAccModalOpen(true);
  };

  const openResetPasswordModal = (target: User) => {
    setResetTarget(target);
    if (isSpecialPasswordCategoryRole(target.role)) {
      setResetPasswordVal('');
    } else {
      setResetPasswordVal(generateStrongClientPassword(12));
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcc(true);
    try {
      await api.createUserByAdmin({
        name: accForm.name,
        username: accForm.username,
        password: accForm.password,
        role: accForm.role,
        kelas: accForm.role === 'siswa' ? accForm.kelas : undefined,
        jabatan: accForm.role !== 'siswa' ? (accForm.jabatan || ROLE_LABEL[accForm.role]) : undefined,
        gender: accForm.gender,
        phone: accForm.phone,
        email: accForm.email,
        isActive: accForm.isActive,
      });
      setIssuedCredential({
        name: accForm.name,
        username: accForm.username,
        roleLabel: ROLE_LABEL[accForm.role] || accForm.role,
        password: accForm.password,
        createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      });
      setIssuedPwVisible(false);
      showSuccess('Akun Terdaftar Permanen', `Akun @${accForm.username} (${ROLE_LABEL[accForm.role]}) telah tersimpan dan langsung aktif untuk login.`);
      setAccModalOpen(false);
      setAccAutoGenerated(false);
      setAccForm({
        name: '',
        username: '',
        password: '',
        role: 'siswa',
        kelas: uniqueClassesForFilter[0] || 'Kelas 7',
        jabatan: '',
        gender: 'Laki-laki',
        phone: '',
        email: '',
        isActive: true,
      });
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Membuat Akun', err?.message || 'Username atau data akun belum valid.');
    } finally {
      setSavingAcc(false);
    }
  };

  const handleManualResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || resetPasswordVal.trim().length < 6) {
      showError('Password Terlalu Pendek', 'Masukkan password baru minimal 6 karakter.');
      return;
    }
    setResettingPw(true);
    try {
      const nextPassword = resetPasswordVal.trim();
      await api.resetStudentPassword(resetTarget.id, nextPassword);
      setIssuedCredential({
        name: resetTarget.name,
        username: resetTarget.username,
        roleLabel: ROLE_LABEL[resetTarget.role] || resetTarget.role,
        password: nextPassword,
        createdAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      });
      setIssuedPwVisible(false);
      showSuccess('Password Direset', `Password akun @${resetTarget.username} berhasil diperbarui dan langsung aktif untuk login.`);
      setResetTarget(null);
      setResetPasswordVal('');
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Reset Password', err?.message || 'Tidak memiliki izin.');
    } finally {
      setResettingPw(false);
    }
  };

  const openEditAccount = (acc: User) => {
    setEditAccTarget(acc);
    setEditAccForm({
      name: acc.name || '',
      username: acc.username || '',
      role: acc.role,
      kelas: acc.kelas || '',
      jabatan: acc.jabatan || '',
      email: acc.email || '',
      phone: acc.phone || '',
      isActive: acc.isActive,
    });
  };

  const handleSaveEditAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccTarget) return;
    setSavingEditAcc(true);
    try {
      await api.updateUserByAdmin(editAccTarget.id, {
        name: editAccForm.name.trim(),
        username: editAccForm.username.trim().toLowerCase().replace(/^@+/, ''),
        role: editAccForm.role,
        kelas: editAccForm.role === 'siswa' ? editAccForm.kelas.trim() : undefined,
        jabatan: editAccForm.role !== 'siswa' ? editAccForm.jabatan.trim() : undefined,
        email: editAccForm.email.trim() || undefined,
        phone: editAccForm.phone.trim() || undefined,
        isActive: editAccForm.isActive,
      });
      showSuccess(
        'Akun Diperbarui',
        `Username (@${editAccForm.username.trim().toLowerCase()}) dan status akun tersimpan permanen.`
      );
      setEditAccTarget(null);
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Memperbarui Akun', err?.message || 'Periksa kembali username dan data akun.');
    } finally {
      setSavingEditAcc(false);
    }
  };

  const handleToggleAccountStatus = async (target: User) => {
    try {
      const res = await api.toggleUserActiveByAdmin(target.id);
      const nextActive = res?.isActive ?? !target.isActive;
      showSuccess(
        'Status Akun Diperbarui',
        `Akun @${target.username} sekarang berstatus ${nextActive ? 'Aktif' : 'Nonaktif'}.`
      );
      if (detailTeacher?.id === target.id && res?.user) {
        setDetailTeacher(res.user);
      }
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Mengubah Status Akun', err?.message || 'Tidak memiliki izin.');
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnn(true);
    try {
      const isoPubDate = annForm.publishedAt
        ? new Date(`${annForm.publishedAt}T08:00:00`).toISOString()
        : new Date().toISOString();
      if (editingAnn) {
        await api.updateAnnouncement(editingAnn.id, {
          title: annForm.title,
          category: annForm.category,
          content: annForm.content,
          publishedAt: isoPubDate,
          createdAt: isoPubDate,
        });
        showSuccess('Pengumuman Diperbarui', 'Perubahan pengumuman sekolah berhasil disimpan.');
      } else {
        await api.createAnnouncement({
          title: annForm.title,
          category: annForm.category,
          content: annForm.content,
          publishedAt: isoPubDate,
        } as any);
        showSuccess('Pengumuman Diterbitkan', 'Pengumuman tampil pada dashboard seluruh pengguna.');
      }
      setAnnModalOpen(false);
      await loadAllData(false);
    } catch (err: any) {
      showError('Gagal Menyimpan Pengumuman', err?.message || 'Periksa kembali formulir.');
    } finally {
      setSavingAnn(false);
    }
  };

  const exportCurrentReport = (format: 'xlsx' | 'csv') => {
    let rows: Record<string, any>[] = [];
    let filename = 'laporan-tamvesta';
    if (reportTab === 'students') {
      filename = 'laporan-data-siswa-tamvesta';
      rows = students.map((s, idx) => ({
        No: idx + 1,
        TSID: s.tsidNumber || '-',
        Nama: s.name,
        Username: `@${s.username}`,
        Kelas: s.kelas || '-',
        Jenis_Kelamin: s.gender || '-',
        NISN: s.nisn || '-',
        Status: s.isAlumni ? 'Alumni' : s.isActive ? 'Aktif' : 'Nonaktif',
      }));
    } else if (reportTab === 'teachers') {
      filename = 'laporan-data-guru-tamvesta';
      rows = teachers.map((t, idx) => ({
        No: idx + 1,
        Nama: t.name,
        Username: `@${t.username}`,
        Jabatan: t.jabatan || 'Guru',
        Email: t.email || '-',
        Telepon: t.phone || '-',
        Status: t.isActive ? 'Aktif' : 'Nonaktif',
      }));
    } else if (reportTab === 'accounts') {
      filename = 'laporan-akun-tamvesta';
      rows = allUsers.map((u, idx) => ({
        No: idx + 1,
        Nama: u.name,
        Username: `@${u.username}`,
        Role: ROLE_LABEL[u.role] || u.role,
        Kelas_Jabatan: u.kelas || u.jabatan || '-',
        Terverifikasi: u.isVerified ? 'Ya' : 'Tidak',
        Status: u.isActive ? 'Aktif' : 'Nonaktif',
      }));
    } else {
      filename = 'laporan-kelas-tamvesta';
      rows = schoolClasses.map((c, idx) => ({
        No: idx + 1,
        Nama_Kelas: c.name,
        Tingkat: `Kelas ${c.grade}`,
        Tahun_Ajaran: c.academicYear || '2026/2027',
        Wali_Kelas: c.homeroomTeacherName || '-',
        Jumlah_Siswa: students.filter((s) => (s.kelas || '').toLowerCase() === c.name.toLowerCase()).length,
      }));
    }

    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Tidak ada data' }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Laporan');
    if (format === 'xlsx') {
      XLSX.writeFile(wb, `${filename}.xlsx`);
    } else {
      XLSX.writeFile(wb, `${filename}.csv`, { bookType: 'csv' });
    }
    showSuccess('Laporan Diekspor', `Berkas ${filename}.${format} berhasil diunduh.`);
  };

  return (
    <div className="min-h-screen bg-[#F4F8FF] text-[#082B55] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Khusus Administrasi (10 Menu Wajib) */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-white border-r border-[#E3F2FD] min-h-[calc(100vh-64px)] sticky top-16 p-3 shadow-xs print:hidden">
        <div className="px-3 py-3 mb-2 rounded-2xl bg-gradient-to-br from-[#082B55] to-[#0D47A1] text-white">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#64B5F6]">
            Portal Resmi
          </p>
          <p className="text-sm font-black mt-0.5 truncate">{user?.name || 'Administrasi'}</p>
          <p className="text-[11px] text-[#E3F2FD] truncate">@{user?.username} • Administrasi</p>
        </div>

        <nav className="flex-1 space-y-1">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveMenu(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[#E3F2FD] text-[#0D47A1] border border-[#64B5F6]/60 shadow-xs'
                    : 'text-slate-600 hover:bg-[#F4F8FF] hover:text-[#082B55]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#2196F3]' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-3 border-t border-[#E3F2FD] mt-3">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer untuk Semua 10 Menu */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-[95] lg:hidden bg-[#082B55]/60 backdrop-blur-xs flex print:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3F2FD]">
              <div>
                <p className="text-xs font-black text-[#082B55]">Dashboard Administrasi</p>
                <p className="text-[11px] text-[#0D47A1]">@{user?.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-xl bg-[#E3F2FD] text-[#0D47A1]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-1">
              {MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveMenu(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                      active
                        ? 'bg-[#E3F2FD] text-[#0D47A1] border border-[#64B5F6]/60'
                        : 'text-slate-600 hover:bg-[#F4F8FF]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8 max-w-6xl w-full mx-auto space-y-5">
        {/* Top Mobile Action Header */}
        <div className="flex items-center justify-between gap-2 lg:hidden print:hidden">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E3F2FD] text-[#082B55] text-xs font-bold shadow-xs"
          >
            <Menu className="w-4 h-4 text-[#2196F3]" />
            <span>Menu Administrasi</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadAllData(true)}
              className="p-2 rounded-xl bg-white border border-[#E3F2FD] text-[#0D47A1]"
              title="Sinkronkan Data"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* VOLATILE GENERATED PASSWORD RESULT CARD (ONLY SHOWN IMMEDIATELY AFTER CREATION/RESET) */}
        {issuedCredential && (
          <div className="mb-4 rounded-3xl bg-gradient-to-r from-[#082B55] via-[#0D47A1] to-[#1565C0] text-white p-4 sm:p-5 border border-sky-300/40 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-[10px] font-black uppercase tracking-wider">
                    <CheckCircle2 className="w-3 h-3" /> Password Langsung Aktif (Tanpa Wajib Ganti Login)
                  </span>
                  <span className="text-[11px] text-sky-200 font-semibold">
                    Pukul {issuedCredential.createdAt} • {issuedCredential.roleLabel}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-black">
                  {issuedCredential.name} (@{issuedCredential.username})
                </h3>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-sky-100/90 font-semibold">Password Aktif:</span>
                  <code className="px-3 py-1 rounded-xl bg-white/15 border border-white/25 font-mono text-xs sm:text-sm font-black tracking-wider text-white">
                    {issuedPwVisible ? issuedCredential.password : '••••••••••••'}
                  </code>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIssuedPwVisible((prev) => !prev)}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {issuedPwVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{issuedPwVisible ? 'Sembunyikan Password' : 'Lihat Password'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(issuedCredential.password);
                      setIssuedPwCopied(true);
                      showSuccess('Tersalin', 'Password akun berhasil disalin ke clipboard.');
                      setTimeout(() => setIssuedPwCopied(false), 1800);
                    } catch {
                      showError('Gagal Salin', 'Browser membatasi clipboard.');
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-[#2196F3] hover:bg-sky-400 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {issuedPwCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{issuedPwCopied ? 'Tersalin' : 'Salin Password'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIssuedCredential(null)}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 1. BERANDA */}
        {activeMenu === 'beranda' && (
          <div className="space-y-5 page-transition-enter">
            {/* Hero Welcome */}
            <div
              className="rounded-3xl p-6 text-white shadow-lg relative overflow-hidden"
              style={{ background: 'linear-gradient(135deg, #082B55 0%, #0D47A1 60%, #2196F3 100%)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="inline-block px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[10px] font-black uppercase tracking-wider text-[#E3F2FD]">
                    Dashboard Administrasi Sekolah
                  </span>
                  <h1 className="text-xl sm:text-2xl font-black mt-2">
                    Selamat Datang, {user?.name || 'Staf Administrasi'}
                  </h1>
                  <p className="text-xs text-[#E3F2FD]/90 mt-1">
                    @{user?.username} • {user?.jabatan || 'Administrasi TAMVESTA'} • Data tersinkron langsung ke database utama.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadAllData(true)}
                  disabled={refreshing}
                  className="self-start sm:self-auto px-4 py-2.5 rounded-2xl bg-white text-[#0D47A1] hover:bg-[#E3F2FD] font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'Menyinkronkan...' : 'Sinkronkan Database'}</span>
                </button>
              </div>
            </div>

            {/* 4 Main Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={() => setActiveMenu('students')}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs text-left hover:border-[#2196F3] transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Total Siswa Aktif</span>
                  <Users className="w-5 h-5 text-[#2196F3]" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-[#082B55] mt-2">{activeStudents.length}</p>
                <p className="text-[11px] text-[#0D47A1] mt-1 font-semibold">Dari total {students.length} data siswa</p>
              </button>

              <button
                type="button"
                onClick={() => setActiveMenu('teachers')}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs text-left hover:border-[#2196F3] transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Total Guru</span>
                  <GraduationCap className="w-5 h-5 text-[#0D47A1]" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-[#082B55] mt-2">{teachers.length}</p>
                <p className="text-[11px] text-[#0D47A1] mt-1 font-semibold">
                  {teachers.filter((t) => t.isActive).length} guru aktif mengajar
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveMenu('classes')}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs text-left hover:border-[#2196F3] transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Total Kelas</span>
                  <Layers className="w-5 h-5 text-[#2196F3]" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-[#082B55] mt-2">{schoolClasses.length}</p>
                <p className="text-[11px] text-[#0D47A1] mt-1 font-semibold">Rombel terdaftar di DB</p>
              </button>

              <button
                type="button"
                onClick={() => setActiveMenu('accounts')}
                className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs text-left hover:border-[#2196F3] transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Total Akun</span>
                  <UserCog className="w-5 h-5 text-[#082B55]" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-[#082B55] mt-2">{allUsers.length}</p>
                <p className="text-[11px] text-[#0D47A1] mt-1 font-semibold">
                  {allUsers.filter((u) => u.isActive).length} akun aktif login
                </p>
              </button>
            </div>

            {/* Ringkasan Statistik Sekolah */}
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs space-y-3">
              <h2 className="text-sm font-black text-[#082B55]">Ringkasan Statistik Sekolah</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD]">
                  <p className="text-slate-500 font-bold">TSID Diterbitkan</p>
                  <p className="text-xl font-black text-[#0D47A1] mt-1">
                    {students.filter((s) => Boolean(s.tsidNumber)).length}
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD]">
                  <p className="text-slate-500 font-bold">Pengumuman Aktif</p>
                  <p className="text-xl font-black text-[#0D47A1] mt-1">{announcements.length}</p>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD]">
                  <p className="text-slate-500 font-bold">Pendaftar Menunggu ACC</p>
                  <p className="text-xl font-black text-[#2196F3] mt-1">{pendingRegistrations.length}</p>
                </div>
                <div className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD]">
                  <p className="text-slate-500 font-bold">Akun Nonaktif / Alumni</p>
                  <p className="text-xl font-black text-slate-700 mt-1">
                    {students.filter((s) => !s.isActive || s.isAlumni).length}
                  </p>
                </div>
              </div>
            </div>

            {/* Notifikasi Terbaru & Aktivitas Administrasi Terbaru */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#082B55] flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#2196F3]" /> Notifikasi Terbaru
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400">{notifications.length} item</span>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">Belum ada notifikasi terbaru.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {notifications.slice(0, 6).map((n) => (
                      <div key={n.id} className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs">
                        <p className="font-bold text-[#082B55]">{n.title}</p>
                        <p className="text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#082B55] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#0D47A1]" /> Aktivitas Administrasi Terbaru
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400">{activityLogs.length} catatan</span>
                </div>
                {activityLogs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">Belum ada aktivitas tercatat.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {activityLogs.slice(0, 6).map((log) => (
                      <div key={log.id} className="p-3 rounded-2xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#0D47A1]">{log.title}</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(log.timestamp).toLocaleDateString('id-ID')}
                          </span>
                        </div>
                        <p className="text-slate-600 mt-0.5">{log.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. DATA SISWA */}
        {activeMenu === 'students' && (
          <div className="space-y-4 page-transition-enter">
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#082B55]">Manajemen Data Siswa</h2>
                <p className="text-xs text-slate-500">Tambah, ubah, kelola status aktif, detail TSID, dan pengelompokan kelas siswa.</p>
              </div>
              <button
                type="button"
                onClick={openAddStudent}
                className="px-4 py-2.5 rounded-2xl bg-[#2196F3] hover:bg-[#0D47A1] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Tambah Siswa
              </button>
            </div>

            {pendingRegistrations.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-3xl p-4 space-y-2">
                <p className="text-xs font-black text-amber-900">
                  {pendingRegistrations.length} Pendaftaran Calon Siswa Menunggu Persetujuan (ACC)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {pendingRegistrations.map((p) => (
                    <div key={p.id} className="bg-white rounded-2xl p-3 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-bold text-[#082B55]">{p.name} (@{p.username})</p>
                        <p className="text-[11px] text-slate-500">{p.kelas} • Reg: {p.registrationNumber}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.approveStudentRegistration(p.id);
                              showSuccess('Disetujui (ACC)', `${p.name} telah aktif.`);
                              await loadAllData(false);
                            } catch (err: any) {
                              showError('Gagal ACC', err?.message || 'Terjadi kesalahan.');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-600 text-white font-bold"
                        >
                          ACC
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.rejectStudentRegistration(p.id);
                              showSuccess('Ditolak', `${p.name} ditolak.`);
                              await loadAllData(false);
                            } catch (err: any) {
                              showError('Gagal Menolak', err?.message || 'Terjadi kesalahan.');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-700 font-bold"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filter & Search Bar */}
            <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={stuSearch}
                  onChange={(e) => setStuSearch(e.target.value)}
                  placeholder="Cari nama, username, NISN, TSID..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs"
                />
              </div>
              <select
                value={stuClassFilter}
                onChange={(e) => setStuClassFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-bold"
              >
                <option value="all">Semua Kelas ({students.length})</option>
                {uniqueClassesForFilter.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls} ({students.filter((s) => (s.kelas || '').toLowerCase() === cls.toLowerCase()).length})
                  </option>
                ))}
              </select>
              <select
                value={stuStatusFilter}
                onChange={(e) => setStuStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-bold"
              >
                <option value="all">Semua Status</option>
                <option value="active">Siswa Aktif</option>
                <option value="inactive">Tidak Aktif</option>
                <option value="alumni">Alumni</option>
                <option value="pending">Menunggu ACC</option>
              </select>
            </div>

            {/* Students Table / Cards */}
            <div className="bg-white rounded-3xl border border-[#E3F2FD] shadow-xs overflow-hidden">
              {loading ? (
                <p className="p-8 text-center text-xs text-slate-400">Memuat data siswa dari database...</p>
              ) : filteredStudents.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">Tidak ada data siswa yang sesuai filter.</p>
              ) : (
                <div className="divide-y divide-[#E3F2FD]">
                  {filteredStudents.map((stu) => (
                    <div key={stu.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8FBFF]">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={stu.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(stu.name)}&backgroundColor=0D47A1`}
                          alt={stu.name}
                          className="w-11 h-11 rounded-2xl object-cover border border-[#E3F2FD] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-black text-[#082B55] truncate">{stu.name}</p>
                            <UserBadges user={stu} size="xs" />
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                stu.isActive ? 'bg-[#E3F2FD] text-[#0D47A1]' : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {stu.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            @{stu.username} • {stu.kelas || 'Belum ada kelas'} •{' '}
                            <span className="font-mono text-[#0D47A1]">{stu.tsidNumber || 'TSID belum terbit'}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailUser(stu)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#E3F2FD] text-[#0D47A1] text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditStudent(stu)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.toggleUserActiveByAdmin(stu.id);
                              showSuccess('Status Diperbarui', `Status ${stu.name} diperbarui.`);
                              await loadAllData(false);
                            } catch (err: any) {
                              showError('Gagal Ubah Status', err?.message || 'Error');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-800 text-xs font-bold cursor-pointer"
                        >
                          {stu.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              title: 'Hapus Data Siswa',
                              itemName: `${stu.name} (@${stu.username})`,
                              message: 'Akun siswa akan dinonaktifkan/dihapus dari daftar aktif sesuai sistem keamanan database.',
                              onConfirm: async () => {
                                await api.deleteUserByAdmin(stu.id);
                                showSuccess('Siswa Dihapus', `${stu.name} telah dihapus dari daftar aktif.`);
                                await loadAllData(false);
                              },
                            })
                          }
                          className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="Hapus Siswa"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. DATA GURU */}
        {activeMenu === 'teachers' && (
          <div className="space-y-4 page-transition-enter">
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#082B55]">Manajemen Data & Akun Guru</h2>
                <p className="text-xs text-slate-500">
                  Kelola akun guru, pengaturan username, reset password terenkripsi, status aktif/nonaktif, dan hak akses guru.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddTeacher}
                className="px-4 py-2.5 rounded-2xl bg-[#0D47A1] hover:bg-[#082B55] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" /> Tambah Data Guru
              </button>
            </div>

            <div className="rounded-2xl bg-gradient-to-r from-[#F4F9FF] to-[#E3F2FD]/70 border border-[#90CAF9]/70 p-3.5 flex items-start gap-2.5 text-xs">
              <Shield className="w-4 h-4 text-[#1677db] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-[#082B55]">
                <p className="font-extrabold">Informasi Hak Akses & Keamanan Password Guru</p>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {ROLE_ACCESS_INFO.guru.scope}. Password guru tersimpan aman dalam bentuk hash terenkripsi dan tidak pernah ditampilkan sebagai teks asli — gunakan tombol <strong>Reset Sandi</strong> bila guru lupa password.
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative sm:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  placeholder="Cari nama guru, username, atau jabatan..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs"
                />
              </div>
              <select
                value={teacherStatusFilter}
                onChange={(e) => setTeacherStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-bold text-[#082B55]"
              >
                <option value="all">Semua Status ({teachers.length})</option>
                <option value="active">Aktif ({teachers.filter((t) => t.isActive).length})</option>
                <option value="inactive">Nonaktif ({teachers.filter((t) => !t.isActive).length})</option>
              </select>
            </div>

            {filteredTeachers.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 border border-[#E3F2FD] text-center text-xs text-slate-400">
                Tidak ada akun guru yang cocok dengan filter pencarian.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredTeachers.map((t) => (
                  <div key={t.id} className="bg-white rounded-3xl p-4 border border-[#E3F2FD] shadow-xs flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <img
                        src={t.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(t.name)}&backgroundColor=0D47A1`}
                        alt={t.name}
                        className="w-12 h-12 rounded-2xl object-cover border border-[#E3F2FD] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-black text-[#082B55] truncate">{t.name}</p>
                          <UserBadges user={t} size="xs" />
                        </div>
                        <p className="text-xs text-[#0D47A1] font-bold font-mono">@{t.username}</p>
                        <p className="text-[11px] text-slate-500">{t.jabatan || 'Guru Mata Pelajaran'}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {t.email || 'Belum ada email'} • {t.phone || 'Belum ada no HP'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E3F2FD]">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            t.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {t.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E3F2FD] text-[#0D47A1]">
                          Portal Guru
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailTeacher(t)}
                          className="px-2.5 py-1.5 rounded-xl bg-[#E3F2FD] hover:bg-blue-100 text-[#0D47A1] text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Lihat detail & informasi hak akses guru"
                        >
                          <Eye className="w-3.5 h-3.5" /> Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditTeacher(t)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Edit data, status & username guru"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetPasswordModal(t)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Reset password guru"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Reset Sandi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleAccountStatus(t)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                            t.isActive
                              ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                          }`}
                          title={t.isActive ? 'Nonaktifkan akun guru' : 'Aktifkan kembali akun guru'}
                        >
                          {t.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              title: 'Hapus Data Guru',
                              itemName: `${t.name} (@${t.username})`,
                              message: 'Akun guru akan dihapus/dinonaktifkan dari database.',
                              onConfirm: async () => {
                                await api.deleteTeacher(t.id);
                                showSuccess('Data Guru Dihapus', `${t.name} telah dihapus.`);
                                await loadAllData(false);
                              },
                            })
                          }
                          className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="Hapus akun guru"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. MANAJEMEN AKUN */}
        {activeMenu === 'accounts' && (
          <div className="space-y-4 page-transition-enter">
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#082B55]">Manajemen Akun Pengguna</h2>
                <p className="text-xs text-slate-500">
                  Kelola akun siswa, guru, OSIS & staf: pengaturan username, reset password, status aktif/nonaktif, dan rincian hak akses.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddAccountModal}
                className="px-4 py-2.5 rounded-2xl bg-[#2196F3] hover:bg-[#0D47A1] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" /> Buat Akun Baru
              </button>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-[#E3F2FD] grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={accSearch}
                  onChange={(e) => setAccSearch(e.target.value)}
                  placeholder="Cari nama atau username..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs"
                />
              </div>
              <select
                value={accRoleFilter}
                onChange={(e) => setAccRoleFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs font-bold"
              >
                <option value="all">Semua Role ({allUsers.length})</option>
                <option value="guru">Guru ({teachers.length})</option>
                <option value="siswa">Siswa ({students.length})</option>
                <option value="administrasi">Administrasi</option>
                <option value="tata_usaha">Administrasi / Tata Usaha</option>
                <option value="osis">OSIS</option>
                <option value="kepala_sekolah">Kepala Sekolah</option>
                <option value="support">Support</option>
                <option value="satpam">Satpam</option>
                <option value="admin">Admin Sekolah (Terproteksi)</option>
              </select>
            </div>

            {/* Panel Ringkasan Informasi Akun Berdasarkan Hak Akses */}
            <div className="rounded-2xl bg-gradient-to-br from-[#F4F9FF] via-[#E3F2FD]/65 to-white border border-[#90CAF9]/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#1677db] shrink-0" />
                  <span className="text-xs font-extrabold text-[#0D47A1]">
                    {accRoleFilter === 'all'
                      ? 'Informasi Akun Berdasarkan Hak Akses & Keamanan Password'
                      : getRoleAccessInfo(accRoleFilter).title}
                  </span>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-[#90CAF9]/70 text-[#0D47A1]">
                  {filteredAccounts.length} akun ditampilkan
                </span>
              </div>
              {accRoleFilter === 'all' ? (
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Administrasi berwenang mengelola akun <strong>Guru, Siswa, OSIS, dan Staf</strong> (ubah username, aktif/nonaktifkan status, serta reset password). Akun <strong>Admin Sekolah</strong> tetap terproteksi. Seluruh password tersimpan dalam hash terenkripsi dan tidak ditampilkan sebagai password asli.
                </p>
              ) : (
                <div className="space-y-1.5 text-[11px] text-slate-600">
                  <p className="font-semibold text-[#082B55]">{getRoleAccessInfo(accRoleFilter).scope}</p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 list-disc list-inside">
                    {getRoleAccessInfo(accRoleFilter).permissions.map((perm) => (
                      <li key={perm}>{perm}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-[#E3F2FD] shadow-xs divide-y divide-[#E3F2FD]">
              {filteredAccounts.map((acc) => {
                const isProtectedAdmin = acc.role === 'admin' && user?.role !== 'admin';
                return (
                  <div key={acc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-black text-[#082B55]">{acc.name}</span>
                        <UserBadges user={acc} size="xs" />
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E3F2FD] text-[#0D47A1]">
                          {ROLE_LABEL[acc.role] || acc.role}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            acc.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {acc.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        @{acc.username} {acc.kelas ? `• ${acc.kelas}` : acc.jabatan ? `• ${acc.jabatan}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAccountInfoTarget(acc)}
                        className="px-2.5 py-1.5 rounded-xl bg-[#F4F8FF] hover:bg-[#E3F2FD] border border-[#90CAF9]/60 text-[#0D47A1] text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Lihat informasi hak akses & keamanan password akun"
                      >
                        <Shield className="w-3.5 h-3.5" /> Hak Akses
                      </button>

                      {isProtectedAdmin ? (
                        <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-[11px] font-bold text-slate-500 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Terproteksi Admin Sekolah
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditAccount(acc)}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            title="Atur username & informasi akun"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Edit / Username
                          </button>
                          <button
                            type="button"
                            onClick={() => openResetPasswordModal(acc)}
                            className="px-2.5 py-1.5 rounded-xl bg-[#E3F2FD] hover:bg-blue-100 text-[#0D47A1] text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Reset Sandi
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleAccountStatus(acc)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                              acc.isActive
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {acc.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. TAMANSISWA STUDENT ID (TSID) */}
        {activeMenu === 'tsid' && (
          <div className="space-y-4 page-transition-enter">
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs print:hidden">
              <h2 className="text-lg font-black text-[#082B55]">TAMANSISWA STUDENT ID (TSID)</h2>
              <p className="text-xs text-slate-500">
                Kelola kartu identitas resmi siswa beserta generator ID TSID otomatis, QR Code absensi unik, dan pencetakan kartu depan-belakang.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Student Selector */}
              <div className="lg:col-span-5 bg-white rounded-3xl p-4 border border-[#E3F2FD] shadow-xs space-y-3 print:hidden">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={tsidSearch}
                    onChange={(e) => setTsidSearch(e.target.value)}
                    placeholder="Cari siswa atau nomor TSID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] text-xs"
                  />
                </div>
                <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
                  {tsidStudents.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">Belum ada siswa terdaftar.</p>
                  ) : (
                    tsidStudents.map((stu) => {
                      const selected = selectedTsidStudent?.id === stu.id;
                      return (
                        <button
                          key={stu.id}
                          type="button"
                          onClick={() => setSelectedTsidStudentId(stu.id)}
                          className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer ${
                            selected
                              ? 'bg-[#E3F2FD] border-[#2196F3] shadow-xs'
                              : 'bg-[#F8FBFF] border-[#E3F2FD] hover:border-[#64B5F6]'
                          }`}
                        >
                          <p className="text-xs font-black text-[#082B55]">{stu.name}</p>
                          <p className="text-[11px] text-[#0D47A1] font-mono mt-0.5">
                            {stu.tsidNumber || 'BELUM TERBIT'} • @{stu.username}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Card Viewer & Generator Controls */}
              <div className="lg:col-span-7 bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs space-y-4">
                {selectedTsidStudent ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E3F2FD] print:hidden">
                      <div>
                        <p className="text-xs font-black text-[#082B55]">{selectedTsidStudent.name}</p>
                        <p className="text-[11px] text-slate-500">
                          ID TSID: <span className="font-mono font-bold text-[#0D47A1]">{selectedTsidStudent.tsidNumber || '-'}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={tsidBusy}
                        onClick={async () => {
                          setTsidBusy(true);
                          try {
                            await api.regenerateStudentTsid(selectedTsidStudent.id);
                            showSuccess('ID TSID & QR Diperbarui', `ID & QR baru berhasil digenerate untuk ${selectedTsidStudent.name}.`);
                            await loadAllData(false);
                          } catch (err: any) {
                            showError('Gagal Generate TSID', err?.message || 'Error');
                          } finally {
                            setTsidBusy(false);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#0D47A1] hover:bg-[#082B55] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${tsidBusy ? 'animate-spin' : ''}`} />
                        <span>Generate ID & QR Baru</span>
                      </button>
                    </div>
                    <TsidCard student={selectedTsidStudent} />
                  </>
                ) : (
                  <p className="text-xs text-slate-400 py-10 text-center">Pilih siswa untuk menampilkan dan mencetak kartu TSID.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. MANAJEMEN KELAS */}
        {activeMenu === 'classes' && (
          <div className="page-transition-enter">
            <ClassManagementTab
              classes={schoolClasses}
              teachers={teachers}
              students={students}
              onSaveClass={async (data) => {
                await api.saveSchoolClass(data);
                showSuccess('Kelas Disimpan', `Kelas ${data.name} berhasil disimpan ke database.`);
                await loadAllData(false);
              }}
              onDeleteClass={async (id) => {
                await api.deleteSchoolClass(id);
                showSuccess('Kelas Dihapus', 'Data kelas berhasil dihapus permanen.');
                await loadAllData(false);
              }}
              onAssignStudents={async (classId, studentIds) => {
                const res = await api.assignStudentsToClass(classId, studentIds);
                showSuccess('Siswa Dimasukkan ke Kelas', res.message || 'Berhasil menempatkan siswa ke kelas.');
                await loadAllData(false);
              }}
              onRefresh={() => loadAllData(true)}
            />
          </div>
        )}

        {/* 7. PENGUMUMAN */}
        {activeMenu === 'announcements' && (
          <div className="space-y-4 page-transition-enter">
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#082B55]">Pengumuman Sekolah</h2>
                <p className="text-xs text-slate-500">Publikasikan pengumuman berdasarkan kategori dan tanggal publikasi ke seluruh dashboard.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingAnn(null);
                  setAnnForm({
                    title: '',
                    category: 'Penting',
                    publishedAt: new Date().toISOString().slice(0, 10),
                    content: '',
                  });
                  setAnnModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-2xl bg-[#2196F3] hover:bg-[#0D47A1] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Buat Pengumuman
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {['all', 'Penting', 'Akademik', 'Kegiatan', 'Umum'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAnnCategoryFilter(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                    annCategoryFilter === cat
                      ? 'bg-[#0D47A1] text-white'
                      : 'bg-white text-slate-600 border border-[#E3F2FD]'
                  }`}
                >
                  {cat === 'all' ? 'Semua Kategori' : cat}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              {announcements
                .filter((a) => annCategoryFilter === 'all' || a.category === annCategoryFilter)
                .map((ann) => (
                  <div key={ann.id} className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E3F2FD] text-[#0D47A1]">
                          {ann.category}
                        </span>
                        <h3 className="text-base font-black text-[#082B55] mt-1">{ann.title}</h3>
                        <p className="text-[11px] text-slate-500">
                          Tanggal Publikasi: {new Date(ann.publishedAt || ann.createdAt).toLocaleDateString('id-ID', { dateStyle: 'long' })} • Oleh {ann.authorName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAnn(ann);
                            setAnnForm({
                              title: ann.title,
                              category: ann.category,
                              publishedAt: new Date(ann.publishedAt || ann.createdAt).toISOString().slice(0, 10),
                              content: ann.content,
                            });
                            setAnnModalOpen(true);
                          }}
                          className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({
                              title: 'Hapus Pengumuman',
                              itemName: ann.title,
                              message: 'Pengumuman akan dihapus permanen dari dashboard seluruh pengguna.',
                              onConfirm: async () => {
                                await api.deleteAnnouncement(ann.id);
                                showSuccess('Pengumuman Dihapus', 'Pengumuman berhasil dihapus.');
                                await loadAllData(false);
                              },
                            })
                          }
                          className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{ann.content}</p>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* 8. LAPORAN ADMINISTRASI + LAYANAN TU LAMA */}
        {activeMenu === 'reports' && (
          <div className="space-y-4 page-transition-enter">
            <div className="bg-white rounded-3xl p-5 border border-[#E3F2FD] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
              <div>
                <h2 className="text-lg font-black text-[#082B55]">Laporan Administrasi Sekolah</h2>
                <p className="text-xs text-slate-500">Ekspor (.xlsx / .csv) dan cetak laporan langsung dari data utama TAMVESTA.</p>
              </div>
              {reportTab !== 'tu' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => exportCurrentReport('xlsx')}
                    className="px-3.5 py-2 rounded-xl bg-[#0D47A1] hover:bg-[#082B55] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCurrentReport('csv')}
                    className="px-3.5 py-2 rounded-xl bg-[#E3F2FD] text-[#0D47A1] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3.5 py-2 rounded-xl bg-[#2196F3] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print Laporan
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 print:hidden">
              {[
                { id: 'students' as const, label: `Laporan Siswa (${students.length})` },
                { id: 'teachers' as const, label: `Laporan Guru (${teachers.length})` },
                { id: 'accounts' as const, label: `Laporan Akun (${allUsers.length})` },
                { id: 'classes' as const, label: `Laporan Kelas (${schoolClasses.length})` },
                { id: 'tu' as const, label: 'Layanan TU & Keuangan' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    reportTab === t.id
                      ? 'bg-[#0D47A1] text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-[#E3F2FD]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {reportTab === 'tu' ? (
              <div className="bg-white rounded-3xl border border-[#E3F2FD] p-2 sm:p-4">
                <TuDashboard />
              </div>
            ) : (
              <div className="bg-white rounded-3xl border border-[#E3F2FD] p-5 shadow-xs report-print-area overflow-x-auto">
                <div className="mb-4 pb-3 border-b border-[#E3F2FD]">
                  <h3 className="text-base font-black text-[#082B55]">
                    PERGURUAN TAMANSISWA BATAM — LAPORAN{' '}
                    {reportTab === 'students'
                      ? 'DATA SISWA'
                      : reportTab === 'teachers'
                      ? 'DATA GURU'
                      : reportTab === 'accounts'
                      ? 'AKUN PENGGUNA'
                      : 'DATA KELAS'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dicetak pada: {new Date().toLocaleString('id-ID')}
                  </p>
                </div>

                {reportTab === 'students' && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E3F2FD] text-[#0D47A1]">
                        <th className="py-2 pr-3">No</th>
                        <th className="py-2 pr-3">TSID</th>
                        <th className="py-2 pr-3">Nama Lengkap</th>
                        <th className="py-2 pr-3">Username</th>
                        <th className="py-2 pr-3">Kelas</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((s, idx) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-3">{idx + 1}</td>
                          <td className="py-2 pr-3 font-mono">{s.tsidNumber || '-'}</td>
                          <td className="py-2 pr-3 font-bold">{s.name}</td>
                          <td className="py-2 pr-3">@{s.username}</td>
                          <td className="py-2 pr-3">{s.kelas || '-'}</td>
                          <td className="py-2">{s.isActive ? 'Aktif' : 'Nonaktif'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reportTab === 'teachers' && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E3F2FD] text-[#0D47A1]">
                        <th className="py-2 pr-3">No</th>
                        <th className="py-2 pr-3">Nama Guru</th>
                        <th className="py-2 pr-3">Username</th>
                        <th className="py-2 pr-3">Jabatan</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teachers.map((t, idx) => (
                        <tr key={t.id}>
                          <td className="py-2 pr-3">{idx + 1}</td>
                          <td className="py-2 pr-3 font-bold">{t.name}</td>
                          <td className="py-2 pr-3">@{t.username}</td>
                          <td className="py-2 pr-3">{t.jabatan || 'Guru'}</td>
                          <td className="py-2">{t.isActive ? 'Aktif' : 'Nonaktif'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reportTab === 'accounts' && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E3F2FD] text-[#0D47A1]">
                        <th className="py-2 pr-3">No</th>
                        <th className="py-2 pr-3">Nama</th>
                        <th className="py-2 pr-3">Username</th>
                        <th className="py-2 pr-3">Role</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allUsers.map((u, idx) => (
                        <tr key={u.id}>
                          <td className="py-2 pr-3">{idx + 1}</td>
                          <td className="py-2 pr-3 font-bold">{u.name}</td>
                          <td className="py-2 pr-3">@{u.username}</td>
                          <td className="py-2 pr-3">{ROLE_LABEL[u.role] || u.role}</td>
                          <td className="py-2">{u.isActive ? 'Aktif' : 'Nonaktif'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                {reportTab === 'classes' && (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E3F2FD] text-[#0D47A1]">
                        <th className="py-2 pr-3">No</th>
                        <th className="py-2 pr-3">Nama Kelas</th>
                        <th className="py-2 pr-3">Tingkat</th>
                        <th className="py-2 pr-3">Wali Kelas</th>
                        <th className="py-2">Jumlah Siswa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {schoolClasses.map((c, idx) => (
                        <tr key={c.id}>
                          <td className="py-2 pr-3">{idx + 1}</td>
                          <td className="py-2 pr-3 font-bold">{c.name}</td>
                          <td className="py-2 pr-3">Kelas {c.grade}</td>
                          <td className="py-2 pr-3">{c.homeroomTeacherName || '-'}</td>
                          <td className="py-2">
                            {students.filter((s) => (s.kelas || '').toLowerCase() === c.name.toLowerCase()).length}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        )}

        {/* 9. PENGATURAN PROFIL */}
        {activeMenu === 'profile' && (
          <div className="page-transition-enter">
            <ProfilePage defaultTab="settings" />
          </div>
        )}
      </div>

      {/* Mobile Fixed Bottom Nav (4 Shortcut Utama + Menu Lainnya) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E3F2FD] grid grid-cols-5 py-1.5 px-1 shadow-lg print:hidden">
        {(['beranda', 'students', 'tsid', 'classes'] as AdminisMenuId[]).map((id) => {
          const item = MENU_ITEMS.find((m) => m.id === id)!;
          const Icon = item.icon;
          const active = activeMenu === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveMenu(id)}
              className="flex flex-col items-center justify-center py-1 gap-0.5 text-[10px] font-bold"
            >
              <span className={`p-1.5 rounded-full ${active ? 'bg-[#E3F2FD] text-[#0D47A1]' : 'text-slate-500'}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span className={active ? 'text-[#0D47A1] font-black' : 'text-slate-500'}>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center justify-center py-1 gap-0.5 text-[10px] font-bold text-[#0D47A1]"
        >
          <span className="p-1.5 rounded-full bg-[#F4F8FF]">
            <Menu className="w-4 h-4" />
          </span>
          <span>Menu</span>
        </button>
      </nav>

      {/* MODAL: TAMBAH / EDIT SISWA */}
      {stuModalOpen && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <h3 className="font-black text-[#082B55] text-base">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button type="button" onClick={() => setStuModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={stuForm.name}
                  onChange={(e) => setStuForm({ ...stuForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block font-bold mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={stuForm.username}
                    onChange={(e) => setStuForm({ ...stuForm, username: e.target.value.toLowerCase() })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-mono"
                  />
                </div>
                <GeneratedPasswordBox
                  label={editingStudent ? 'Password Baru (Opsional)' : 'Password Aktif (Auto Generator) *'}
                  required={!editingStudent}
                  value={stuForm.password}
                  onChange={(val) => setStuForm({ ...stuForm, password: val })}
                  onManualGenerate={() => setStuForm({ ...stuForm, password: generateStrongClientPassword(12) })}
                  onCopySuccess={() => showSuccess('Tersalin', 'Password siswa berhasil disalin.')}
                  placeholder={editingStudent ? 'Kosongkan jika tetap' : 'Min. 6 karakter'}
                  helperText={!editingStudent ? 'Password otomatis langsung aktif untuk login siswa tanpa kewajiban ganti password pertama.' : undefined}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Kelas *</label>
                  <input
                    type="text"
                    required
                    list="administrasi-class-list"
                    value={stuForm.kelas}
                    onChange={(e) => setStuForm({ ...stuForm, kelas: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                  <datalist id="administrasi-class-list">
                    {uniqueClassesForFilter.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-bold mb-1">Jenis Kelamin</label>
                  <select
                    value={stuForm.gender}
                    onChange={(e) => setStuForm({ ...stuForm, gender: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">NISN (Opsional)</label>
                  <input
                    type="text"
                    value={stuForm.nisn}
                    onChange={(e) => setStuForm({ ...stuForm, nisn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Status Siswa</label>
                  <select
                    value={stuForm.isActive ? 'true' : 'false'}
                    onChange={(e) => setStuForm({ ...stuForm, isActive: e.target.value === 'true' })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  >
                    <option value="true">Aktif</option>
                    <option value="false">Tidak Aktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E3F2FD]">
                <button
                  type="button"
                  onClick={() => setStuModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingStu}
                  className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white font-bold disabled:opacity-50"
                >
                  {savingStu ? 'Menyimpan...' : 'Simpan Permanen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TAMBAH / EDIT GURU */}
      {teacherModalOpen && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <h3 className="font-black text-[#082B55] text-base">
                {editingTeacher ? 'Edit Data, Username & Akun Guru' : 'Tambah Data Guru Baru'}
              </h3>
              <button type="button" onClick={() => setTeacherModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTeacher} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nama Lengkap & Gelar *</label>
                <input
                  type="text"
                  required
                  value={teacherForm.name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Jabatan / Mata Pelajaran</label>
                <input
                  type="text"
                  value={teacherForm.jabatan}
                  onChange={(e) => setTeacherForm({ ...teacherForm, jabatan: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block font-bold mb-1">Pengaturan Username *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={teacherForm.username}
                    onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-mono"
                  />
                </div>
                <GeneratedPasswordBox
                  label={editingTeacher ? 'Reset Password (Opsional)' : 'Password Aktif (Auto Generator) *'}
                  required={!editingTeacher}
                  value={teacherForm.password}
                  onChange={(val) => setTeacherForm({ ...teacherForm, password: val })}
                  onManualGenerate={() => setTeacherForm({ ...teacherForm, password: generateStrongClientPassword(12) })}
                  onCopySuccess={() => showSuccess('Tersalin', 'Password guru berhasil disalin.')}
                  placeholder={editingTeacher ? 'Kosongkan jika tetap' : 'Min. 6 karakter'}
                  helperText={!editingTeacher ? 'Password guru yang digenerate langsung aktif dipakai login tanpa wajib ganti sandi sementara.' : undefined}
                />
              </div>
              {editingTeacher && (
                <p className="text-[11px] text-slate-500 bg-[#F4F8FF] border border-[#E3F2FD] rounded-xl px-3 py-2 leading-relaxed">
                  Password lama guru tersimpan aman dalam bentuk hash terenkripsi dan tidak dapat ditampilkan. Isi kolom di atas hanya bila ingin mengganti dengan password baru.
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Email</label>
                  <input
                    type="email"
                    value={teacherForm.email}
                    onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">No. Telepon</label>
                  <input
                    type="text"
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Status Akun Guru</label>
                <select
                  value={teacherForm.isActive ? 'true' : 'false'}
                  onChange={(e) => setTeacherForm({ ...teacherForm, isActive: e.target.value === 'true' })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-bold"
                >
                  <option value="true">Aktif (Dapat Login)</option>
                  <option value="false">Nonaktif (Akses Ditangguhkan)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E3F2FD]">
                <button
                  type="button"
                  onClick={() => setTeacherModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTeacher}
                  className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white font-bold disabled:opacity-50"
                >
                  {savingTeacher ? 'Menyimpan...' : 'Simpan Data Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DETAIL & HAK AKSES GURU */}
      {detailTeacher && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <h3 className="font-black text-[#082B55] text-base">Detail Akun & Hak Akses Guru</h3>
                <p className="text-[11px] text-slate-500">@{detailTeacher.username}</p>
              </div>
              <button type="button" onClick={() => setDetailTeacher(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs bg-[#F4F8FF] rounded-2xl p-3.5 border border-[#E3F2FD]">
              <p><strong className="text-[#0D47A1]">Nama:</strong> {detailTeacher.name}</p>
              <p><strong className="text-[#0D47A1]">Username:</strong> @{detailTeacher.username}</p>
              <p><strong className="text-[#0D47A1]">Role / Hak Akses:</strong> {ROLE_LABEL[detailTeacher.role] || 'Guru'}</p>
              <p><strong className="text-[#0D47A1]">Jabatan:</strong> {detailTeacher.jabatan || 'Guru Mata Pelajaran'}</p>
              <p><strong className="text-[#0D47A1]">Email:</strong> {detailTeacher.email || '-'}</p>
              <p><strong className="text-[#0D47A1]">Telepon:</strong> {detailTeacher.phone || '-'}</p>
              <p><strong className="text-[#0D47A1]">Status Akun:</strong> {detailTeacher.isActive ? 'Aktif (Dapat Login)' : 'Nonaktif'}</p>
              <p><strong className="text-[#0D47A1]">Status Verifikasi:</strong> {detailTeacher.isVerified ? 'Terverifikasi Resmi' : 'Standar'}</p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#F4F9FF] via-[#E3F2FD]/70 to-white border border-[#90CAF9]/70 p-3.5 space-y-2 text-xs">
              <p className="font-extrabold text-[#0D47A1] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#1677db]" />
                <span>{getRoleAccessInfo(detailTeacher.role).title}</span>
              </p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-600">
                {getRoleAccessInfo(detailTeacher.role).permissions.map((perm) => (
                  <li key={perm}>{perm}</li>
                ))}
              </ul>
              <div className="pt-2 border-t border-[#90CAF9]/45 text-[11px] text-amber-800 bg-amber-50/70 rounded-xl p-2.5 border border-amber-200/80">
                <strong>Keamanan Password:</strong> Password tersimpan menggunakan hash terenkripsi dan tidak dapat ditampilkan sebagai password asli. Gunakan tombol <strong>Reset Password</strong> apabila guru lupa password lama.
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[#E3F2FD]">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailTeacher;
                    setDetailTeacher(null);
                    openEditTeacher(target);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Edit / Username
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = detailTeacher;
                    setDetailTeacher(null);
                    openResetPasswordModal(target);
                  }}
                  className="px-3 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer"
                >
                  Reset Password
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAccountStatus(detailTeacher)}
                  className="px-3 py-2 rounded-xl bg-[#E3F2FD] text-[#0D47A1] text-xs font-bold cursor-pointer"
                >
                  {detailTeacher.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDetailTeacher(null)}
                className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BUAT AKUN BARU */}
      {accModalOpen && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <h3 className="font-black text-[#082B55] text-base">Buat Akun Pengguna Baru</h3>
              <button type="button" onClick={() => setAccModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAccount} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Role Pengguna *</label>
                <select
                  value={accForm.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    const special = isSpecialPasswordCategoryRole(nextRole);
                    if (special) {
                      setAccForm({
                        ...accForm,
                        role: nextRole,
                        password: accAutoGenerated ? '' : accForm.password,
                      });
                      setAccAutoGenerated(false);
                    } else {
                      const nextPw = !accForm.password.trim()
                        ? generateStrongClientPassword(12)
                        : accForm.password;
                      setAccForm({ ...accForm, role: nextRole, password: nextPw });
                      if (!accForm.password.trim()) setAccAutoGenerated(true);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-bold"
                >
                  <option value="siswa">Siswa</option>
                  <option value="guru">Guru</option>
                  <option value="administrasi">Administrasi (Kategori Khusus)</option>
                  <option value="tata_usaha">Tata Usaha / Administrasi (Kategori Khusus)</option>
                  <option value="osis">OSIS (Kategori Khusus)</option>
                  <option value="kepala_sekolah">Kepala Sekolah</option>
                  <option value="support">Support (Kategori Khusus)</option>
                  <option value="satpam">Satpam</option>
                </select>
                <p className="text-[11px] text-[#0D47A1] mt-1 font-medium">
                  Hak Akses: {getRoleAccessInfo(accForm.role).scope}
                </p>
              </div>
              <div>
                <label className="block font-bold mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={accForm.name}
                  onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block font-bold mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={accForm.username}
                    onChange={(e) => setAccForm({ ...accForm, username: e.target.value.toLowerCase() })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-mono"
                  />
                </div>
                <GeneratedPasswordBox
                  label={
                    isSpecialPasswordCategoryRole(accForm.role)
                      ? 'Password Manual (Kategori Khusus) *'
                      : 'Password Aktif (Auto Generator) *'
                  }
                  isSpecialCategory={isSpecialPasswordCategoryRole(accForm.role)}
                  value={accForm.password}
                  onChange={(val) => {
                    setAccAutoGenerated(false);
                    setAccForm({ ...accForm, password: val });
                  }}
                  onManualGenerate={() => {
                    setAccAutoGenerated(true);
                    setAccForm({ ...accForm, password: generateStrongClientPassword(12) });
                  }}
                  onCopySuccess={() => showSuccess('Tersalin', 'Password akun berhasil disalin.')}
                  placeholder={
                    isSpecialPasswordCategoryRole(accForm.role)
                      ? 'Masukkan password manual (min. 6 kar)'
                      : 'Min. 6 karakter kuat'
                  }
                  helperText={
                    isSpecialPasswordCategoryRole(accForm.role)
                      ? undefined
                      : 'Password digenerate kuat & langsung aktif untuk login tanpa wajib ganti password pertama.'
                  }
                />
              </div>
              {accForm.role === 'siswa' ? (
                <div>
                  <label className="block font-bold mb-1">Kelas</label>
                  <input
                    type="text"
                    value={accForm.kelas}
                    onChange={(e) => setAccForm({ ...accForm, kelas: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={accForm.jabatan}
                    onChange={(e) => setAccForm({ ...accForm, jabatan: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E3F2FD]">
                <button
                  type="button"
                  onClick={() => setAccModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAcc}
                  className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white font-bold disabled:opacity-50"
                >
                  {savingAcc ? 'Menyimpan...' : 'Buat Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RESET PASSWORD AKUN */}
      {resetTarget && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <h3 className="font-black text-[#082B55] text-base">
                  Reset Password {ROLE_LABEL[resetTarget.role] || 'Akun'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {resetTarget.name} • @{resetTarget.username}
                </p>
              </div>
              <button type="button" onClick={() => setResetTarget(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F8FF] border border-[#90CAF9]/70 text-[11px] text-slate-600 leading-relaxed">
              Password yang tersimpan menggunakan hash terenkripsi tidak dapat ditampilkan sebagai password asli. Masukkan password baru untuk memperbarui akses login akun ini.
            </div>
            <form onSubmit={handleManualResetPassword} className="space-y-3 text-xs">
              <GeneratedPasswordBox
                label="Password Baru (Min. 6 Karakter)"
                isSpecialCategory={isSpecialPasswordCategoryRole(resetTarget.role)}
                value={resetPasswordVal}
                onChange={(val) => setResetPasswordVal(val)}
                onManualGenerate={() => setResetPasswordVal(generateStrongClientPassword(12))}
                onCopySuccess={() => showSuccess('Tersalin', 'Password baru berhasil disalin.')}
                placeholder="Min. 6 karakter"
                helperText={
                  isSpecialPasswordCategoryRole(resetTarget.role)
                    ? undefined
                    : 'Password baru langsung aktif digunakan login tanpa paksaan ganti password sementara.'
                }
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resettingPw}
                  className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white font-bold disabled:opacity-50"
                >
                  {resettingPw ? 'Menyimpan...' : 'Simpan Password Baru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT AKUN & PENGATURAN USERNAME */}
      {editAccTarget && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <h3 className="font-black text-[#082B55] text-base">Edit Akun & Pengaturan Username</h3>
                <p className="text-[11px] text-slate-500">@{editAccTarget.username}</p>
              </div>
              <button type="button" onClick={() => setEditAccTarget(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditAccount} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={editAccForm.name}
                  onChange={(e) => setEditAccForm({ ...editAccForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Username Akun *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={editAccForm.username}
                    onChange={(e) =>
                      setEditAccForm({ ...editAccForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Role / Hak Akses</label>
                  <select
                    value={editAccForm.role}
                    onChange={(e) => setEditAccForm({ ...editAccForm, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-bold"
                  >
                    <option value="guru">Guru</option>
                    <option value="siswa">Siswa</option>
                    <option value="administrasi">Administrasi</option>
                    <option value="tata_usaha">Tata Usaha</option>
                    <option value="osis">OSIS</option>
                    <option value="kepala_sekolah">Kepala Sekolah</option>
                    <option value="support">Support</option>
                    <option value="satpam">Satpam</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">
                    {editAccForm.role === 'siswa' ? 'Kelas' : 'Jabatan'}
                  </label>
                  <input
                    type="text"
                    value={editAccForm.role === 'siswa' ? editAccForm.kelas : editAccForm.jabatan}
                    onChange={(e) =>
                      editAccForm.role === 'siswa'
                        ? setEditAccForm({ ...editAccForm, kelas: e.target.value })
                        : setEditAccForm({ ...editAccForm, jabatan: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Status Akun</label>
                  <select
                    value={editAccForm.isActive ? 'true' : 'false'}
                    onChange={(e) => setEditAccForm({ ...editAccForm, isActive: e.target.value === 'true' })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD] font-bold"
                  >
                    <option value="true">Aktif (Dapat Login)</option>
                    <option value="false">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E3F2FD]">
                <button
                  type="button"
                  onClick={() => setEditAccTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEditAcc}
                  className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white font-bold disabled:opacity-50"
                >
                  {savingEditAcc ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INFORMASI AKUN BERDASARKAN HAK AKSES */}
      {accountInfoTarget && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <div>
                <h3 className="font-black text-[#082B55] text-base">Informasi Akun & Hak Akses</h3>
                <p className="text-[11px] text-slate-500">
                  {accountInfoTarget.name} (@{accountInfoTarget.username})
                </p>
              </div>
              <button type="button" onClick={() => setAccountInfoTarget(null)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs bg-[#F4F8FF] rounded-2xl p-3.5 border border-[#E3F2FD]">
              <p><strong className="text-[#0D47A1]">Role Akun:</strong> {ROLE_LABEL[accountInfoTarget.role] || accountInfoTarget.role}</p>
              <p><strong className="text-[#0D47A1]">Status Login:</strong> {accountInfoTarget.isActive ? 'Aktif' : 'Nonaktif'}</p>
              <p><strong className="text-[#0D47A1]">Verifikasi:</strong> {accountInfoTarget.isVerified ? 'Terverifikasi (Centang Biru/Resmi)' : 'Standar'}</p>
              <p><strong className="text-[#0D47A1]">Keamanan Password:</strong> Tersimpan aman dalam hash terenkripsi (tidak ditampilkan sebagai teks asli)</p>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-[#F4F9FF] via-[#E3F2FD]/70 to-white border border-[#90CAF9]/70 p-3.5 space-y-2 text-xs">
              <p className="font-extrabold text-[#0D47A1]">
                {getRoleAccessInfo(accountInfoTarget.role).title}
              </p>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-600">
                {getRoleAccessInfo(accountInfoTarget.role).permissions.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <p className="text-[11px] text-slate-500 pt-1">
                {getRoleAccessInfo(accountInfoTarget.role).adminManagementNote}
              </p>
            </div>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setAccountInfoTarget(null)}
                className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: BUAT / EDIT PENGUMUMAN */}
      {annModalOpen && (
        <div className="fixed inset-0 z-[90] bg-[#082B55]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3F2FD] pb-3">
              <h3 className="font-black text-[#082B55] text-base">
                {editingAnn ? 'Edit Pengumuman Sekolah' : 'Buat Pengumuman Baru'}
              </h3>
              <button type="button" onClick={() => setAnnModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAnnouncement} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Judul Pengumuman *</label>
                <input
                  type="text"
                  required
                  value={annForm.title}
                  onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">Kategori</label>
                  <select
                    value={annForm.category}
                    onChange={(e) => setAnnForm({ ...annForm, category: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  >
                    <option value="Penting">Penting</option>
                    <option value="Akademik">Akademik</option>
                    <option value="Kegiatan">Kegiatan</option>
                    <option value="Umum">Umum</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Tanggal Publikasi</label>
                  <input
                    type="date"
                    required
                    value={annForm.publishedAt}
                    onChange={(e) => setAnnForm({ ...annForm, publishedAt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Isi Pengumuman *</label>
                <textarea
                  rows={4}
                  required
                  value={annForm.content}
                  onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F8FF] border border-[#E3F2FD]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAnnModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAnn}
                  className="px-4 py-2 rounded-xl bg-[#0D47A1] text-white font-bold"
                >
                  {savingAnn ? 'Menyimpan...' : 'Publikasikan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAIL MODAL SISWA & TSID */}
      {detailUser && (
        <StudentProfileModal user={detailUser} isOpen={true} onClose={() => setDetailUser(null)} />
      )}

      {/* CONFIRM DELETE MODAL */}
      {deleteConfirm && (
        <ConfirmDeleteModal
          isOpen={true}
          title={deleteConfirm.title}
          itemName={deleteConfirm.itemName}
          message={deleteConfirm.message}
          loading={deleteBusy}
          onCancel={() => setDeleteConfirm(null)}
          onConfirm={async () => {
            setDeleteBusy(true);
            try {
              await deleteConfirm.onConfirm();
              setDeleteConfirm(null);
            } catch (err: any) {
              showError('Gagal Menghapus Data', err?.message || 'Error');
            } finally {
              setDeleteBusy(false);
            }
          }}
        />
      )}
    </div>
  );
};
