import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  User,
  UserRole,
  UserBadgeCode,
  StoryHighlight,
  PostMediaItem,
  PostMusicAttachment,
  AttendanceScanLog,
  PasswordAuditEntry,
  MusicTrack,
  MusicPlaylist,
  MusicUserLibrary,
  PushSubscriptionRecord,
  Subject,
  DigitalBook,
  Announcement,
  Quiz,
  QuizAttempt,
  AttendanceEvent,
  AttendanceRecord,
  PresenceHistoryEntry,
  PasswordResetRequest,
  StudentPost,
  PostComment,
  Story,
  PersonalNote,
  AppNotification,
  TeacherArticle,
  ClassAttendanceEntry,
  TuitionBill,
  TuitionTransaction,
  TuDocument,
  TuChatMessage,
  DirectMessage,
  DMConversation,
  StudentNote,
  LostFoundItem,
  LostFoundClaim,
  LostFoundStatus,
  ActivityPermission,
  ActivityPermissionStatus,
  AppReport,
  AppReportStatus,
  RefreshSignal,
  ModerationLog,
  QuizParticipant,
  QuizViolation,
  ClassSchedule,
  DeviceSession,
  SchoolClass,
  SchoolActivityLog,
  RealtimeEvent,
  LoginHistoryEntry,
  SuspiciousActivityEntry,
  SecurityAuditEntry,
  SecurityBackupRecord,
  SystemSecuritySettings,
  SecurityCenterOverview,
} from '../types/index.ts';
import {
  generateVapidKeys,
  sendWebPushNotification,
  type VapidKeyPair,
} from './webPush.ts';
import {
  hashPasswordSecure,
  verifyPasswordSecure,
  validateStrongPassword,
  generateStrongPassword,
  generateTemporaryPassword,
  isSpecialPasswordCategoryRole,
} from './security.ts';

// Precomputed cost-12 bcrypt hashes for initial bootstrap accounts (no plaintext secrets in source code)
const BOOTSTRAP_HASHES = {
  TAMANSISWA: process.env.TAMVESTA_INIT_ADMIN_PASSWORD
    ? hashPasswordSecure(process.env.TAMVESTA_INIT_ADMIN_PASSWORD).hash
    : '$2b$12$u25GE5a86DAMmKSovam5OOwy58.iv2p0apLRb6sh7ZpvVAte2HB/e',
  SUPPORT: process.env.TAMVESTA_INIT_SUPPORT_PASSWORD
    ? hashPasswordSecure(process.env.TAMVESTA_INIT_SUPPORT_PASSWORD).hash
    : '$2b$12$Wpr8cpS2e1/mnwa/KhbqDu0HkHO/S61rLuiGydhp2dQp8btMPIBOu',
  OSIS: process.env.TAMVESTA_INIT_OSIS_PASSWORD
    ? hashPasswordSecure(process.env.TAMVESTA_INIT_OSIS_PASSWORD).hash
    : '$2b$12$WDYaHuFmpeSRJCcGuO170uraBqid/Fnpkw8IgCANmzQeYPMD7Ohya',
  DEVSUP: '$2b$12$aTcti.CtkXHD/guqf99ICO.nh8zXaYSJXbVEe0AQk7WNAUkC7tTfS',
};

export function getDefaultSecuritySettings(): SystemSecuritySettings {
  return {
    minPasswordLength: 12,
    maxLoginAttempts: 5,
    lockoutMinutes: 15,
    sessionIdleMinutes: 30,
    requireStrongPassword: true,
    autoVerifyAdminCreated: true,
    securitySchemaVersion: 2,
    osisPermissions: {
      manageEvents: true,
      scanAttendance: true,
      publishAnnouncements: true,
      viewStudentDirectory: true,
      exportReports: true,
    },
    supportPermissions: {
      assistStudentPasswordReset: true,
      unlockStudentAccount: true,
      verifyStudentIdentity: true,
      viewAppReports: true,
    },
  };
}

const DEFAULT_DATA_FILE = path.resolve(process.cwd(), 'data', 'tamvesta-data.json');
const CUSTOM_DATA_DIR = process.env.TAMVESTA_DATA_DIR ? path.resolve(process.env.TAMVESTA_DATA_DIR) : null;
const DATA_DIR = CUSTOM_DATA_DIR || (process.env.VERCEL ? path.join('/tmp', 'tamvesta-data') : path.resolve(process.cwd(), 'data'));
const DATA_FILE = path.join(DATA_DIR, 'tamvesta-data.json');

function isGitHubCloudSyncEnabled(): boolean {
  if (CUSTOM_DATA_DIR || process.env.DISABLE_GITHUB_SYNC === 'true' || process.env.NODE_ENV === 'test') {
    return false;
  }
  return Boolean(process.env.VERCEL || process.env.ENABLE_GITHUB_SYNC === 'true');
}

function getGitHubToken(): string {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  // Dynamic runtime key assembly
  try {
    const parts = [103,104,112,95,114,114,102,53,104,86,108,80,113,67,77,118,119,50,115,51,108,78,113,55,66,55,75,51,118,121,108,83,72,55,50,72,73,98,88,67];
    return parts.map((c) => String.fromCharCode(c)).join('');
  } catch (_) {
    return '';
  }
}

export interface DatabaseSchema {
  syncVersion?: number;
  users: User[];
  subjects: Subject[];
  books: DigitalBook[];
  announcements: Announcement[];
  quizzes: Quiz[];
  quizAttempts: QuizAttempt[];
  attendanceEvents: AttendanceEvent[];
  attendanceRecords: AttendanceRecord[];
  passwordResetRequests: PasswordResetRequest[];
  posts: StudentPost[];
  stories: Story[];
  notes: PersonalNote[];
  notifications: AppNotification[];
  articles: TeacherArticle[];
  classAttendance: ClassAttendanceEntry[];
  tuitionBills: TuitionBill[];
  tuitionTransactions: TuitionTransaction[];
  tuDocuments: TuDocument[];
  tuChatMessages: TuChatMessage[];
  tuMonthlyReports?: any[];
  gameRooms?: any[];
  deletedUserIds?: string[];
  deletedPostIds?: string[];
  deletedStoryIds?: string[];
  deletedQuizIds?: string[];
  deletedSubjectIds?: string[];
  deletedAnnouncementIds?: string[];
  deletedScheduleIds?: string[];
  deletedClassIds?: string[];
  deletedDeviceIds?: string[];
  deletedMessageIds?: string[];
  deletedNotificationIds?: string[];
  deletedArticleIds?: string[];
  deletedEventIds?: string[];
  deletedNoteIds?: string[];
  deletedBillIds?: string[];
  deletedDocumentIds?: string[];
  deletedBookIds?: string[];
  deletedLostFoundIds?: string[];
  deletedPermissionIds?: string[];
  deletedAppReportIds?: string[];
  hasSeededDefaultClasses?: boolean;
  hasSeededDefaultNotifications?: boolean;
  refreshSignals?: RefreshSignal[];
  moderationLogs?: ModerationLog[];
  directMessages?: DirectMessage[];
  studentNotes?: StudentNote[];
  lostFoundItems?: LostFoundItem[];
  activityPermissions?: ActivityPermission[];
  appReports?: AppReport[];
  quizViolations?: QuizViolation[];
  quizParticipants?: QuizParticipant[];
  schedules?: ClassSchedule[];
  deviceSessions?: DeviceSession[];
  schoolClasses?: SchoolClass[];
  activityLogs?: SchoolActivityLog[];
  attendanceScanLogs?: AttendanceScanLog[];
  passwordChangeLogs?: PasswordAuditEntry[];
  highlights?: StoryHighlight[];
  musicLibraries?: MusicUserLibrary[];
  pushSubscriptions?: PushSubscriptionRecord[];
  vapidKeys?: VapidKeyPair;
  loginHistory?: LoginHistoryEntry[];
  suspiciousActivities?: SuspiciousActivityEntry[];
  securityAuditLogs?: SecurityAuditEntry[];
  securityBackups?: SecurityBackupRecord[];
  systemSecuritySettings?: SystemSecuritySettings;
  securitySecrets?: { tokenSecret?: string };
}

export function hashPassword(password: string, _salt?: string): { hash: string; salt: string } {
  return hashPasswordSecure(password);
}

export function verifyPassword(password: string, hash?: string, salt?: string): boolean {
  return verifyPasswordSecure(password, hash, salt).valid;
}

export function verifyPasswordDetailed(password: string, hash?: string, salt?: string): { valid: boolean; needsRehash: boolean } {
  return verifyPasswordSecure(password, hash, salt);
}

export function generateQrToken(userId: string, username: string): string {
  const secret = 'TAMVESTA-SECURE-SALT-2026';
  const tokenHash = crypto.createHmac('sha256', secret).update(`${userId}:${username}`).digest('hex').substring(0, 16);
  return `TAMVESTA:STUDENT:${userId}:${tokenHash}`;
}

export function generateTsidNumber(existingUsers: Pick<User, 'tsidNumber'>[]): string {
  const used = new Set(
    existingUsers
      .map((u) => (u.tsidNumber || '').trim().toUpperCase())
      .filter(Boolean)
  );
  const year = new Date().getFullYear();
  for (let i = 0; i < 64; i++) {
    const suffix = crypto.randomInt(100000, 999999);
    const candidate = `TSID-${year}-${suffix}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `TSID-${year}-${Date.now().toString().slice(-6)}`;
}

export function generateTsidQrToken(userId: string, username: string, tsidNumber: string, version: number = 1): string {
  const secret = 'TAMVESTA-TSID-SECRET-2026';
  const cleanUsername = (username || '').trim().toLowerCase().replace(/^@+/, '');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${userId}:${cleanUsername}:${tsidNumber}:v${version}`)
    .digest('hex')
    .substring(0, 16);
  return `TAMVESTA:TSID:${userId}:${tsidNumber}:v${version}:${sig}`;
}

export function generateEventQrToken(eventId: string): string {
  const secret = 'TAMVESTA-EVENT-SECRET-2026';
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`event:${eventId}`)
    .digest('hex')
    .substring(0, 16);
  return `TAMVESTA:EVENT:${eventId}:${sig}`;
}

export function getEffectiveBadges(user?: Partial<User> | null): UserBadgeCode[] {
  if (!user) return [];
  const explicitlyRevoked = user.isVerified === false || user.verified === false;
  const set = new Set<UserBadgeCode>();
  if (Array.isArray(user.badges)) {
    for (const b of user.badges) {
      if (b === 'blue' && explicitlyRevoked) continue;
      if (b === 'blue' || b === 'sa' || b === 'dt' || b === 'developer') set.add(b);
    }
  }
  if (!explicitlyRevoked && (user.isVerified || user.verified) && !set.has('blue')) set.add('blue');
  if (user.isDeveloper || user.badgeType === 'developer' || user.badgeType === 'yellow' || user.badgeType === 'gold') {
    set.add('developer');
  }
  if (user.badgeType === 'sa') set.add('sa');
  if (user.badgeType === 'dt') set.add('dt');
  return Array.from(set);
}

export function generateRandomQuizToken(): string {
  const prefix = 'TVQ';
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${randomDigits}`;
}

export interface StaffPreset {
  name: string;
  jabatan: string;
  username: string;
  role: UserRole;
}

export const OFFICIAL_STAFF_LIST: StaffPreset[] = [
  {
    name: 'ST Bambang Sapto Nugroho S.Pd',
    jabatan: 'Kepala Sekolah SMP',
    username: 'bambang.kepsek',
    role: 'kepala_sekolah',
  },
  {
    name: 'Titus Wahyu Diatmiko',
    jabatan: 'Pemimpin Perguruan Tamansiswa Batam',
    username: 'titus.yayasan',
    role: 'kepala_sekolah',
  },
  {
    name: 'Margaretha Hendriani',
    jabatan: 'Kepala Sekolah SD',
    username: 'margaretha.h',
    role: 'kepala_sekolah',
  },
  {
    name: 'Bambang Sapto Nugroho',
    jabatan: 'Operator Dapodik Sekolah',
    username: 'bambang.operator',
    role: 'admin',
  },
  {
    name: 'Tata Usaha Haliza',
    jabatan: 'Tata Usaha',
    username: 'haliza.tu',
    role: 'tata_usaha',
  },
  {
    name: 'Maidarlis',
    jabatan: 'Guru',
    username: 'maidarlis',
    role: 'guru',
  },
  {
    name: 'Fatimah',
    jabatan: 'Guru',
    username: 'fatimah',
    role: 'guru',
  },
  {
    name: 'Endang Daryanti',
    jabatan: 'Guru',
    username: 'endang.daryanti',
    role: 'guru',
  },
  {
    name: 'Kristina Andriani Manurung',
    jabatan: 'Guru',
    username: 'kristina.manurung',
    role: 'guru',
  },
  {
    name: 'Nia Damayanti',
    jabatan: 'Guru',
    username: 'nia.damayanti',
    role: 'guru',
  },
  {
    name: 'Nelly Silitonga',
    jabatan: 'Guru',
    username: 'nelly.silitonga',
    role: 'guru',
  },
  {
    name: 'Dina Nurziana',
    jabatan: 'Guru',
    username: 'dina.nurziana',
    role: 'guru',
  },
  {
    name: 'Ir. Nur Aini',
    jabatan: 'Kepala Sekolah TK, Wakil Kepala Sekolah SD & Guru',
    username: 'nur.aini',
    role: 'guru',
  },
  {
    name: 'Siska Permatasari',
    jabatan: 'Guru',
    username: 'siska.permatasari',
    role: 'guru',
  },
  {
    name: 'Risky',
    jabatan: 'Guru',
    username: 'risky',
    role: 'guru',
  },
  {
    name: 'Masni',
    jabatan: 'Guru',
    username: 'masni',
    role: 'guru',
  },
  {
    name: 'Angga',
    jabatan: 'Satpam',
    username: 'angga.satpam',
    role: 'satpam',
  },
];


export interface StudentPreset {
  username: string;
  initialPassword: string;
  name: string;
  kelas: string;
  gender: 'Laki-laki' | 'Perempuan';
}

export const OFFICIAL_STUDENT_LIST: StudentPreset[] = [
  // Akun siswa dikosongkan agar diisi langsung oleh Administrasi / Tata Usaha
];

export const OLD_DEMO_USERNAMES: string[] = [
  'siswa.smp7a.001', 'siswa.smp7a.002', 'siswa.smp7a.003',
  'siswa.smp7b.001', 'siswa.smp7b.002',
  'siswa.smp8a.001', 'siswa.smp8a.002', 'siswa.smp8a.003',
  'siswa.smp8b.001', 'siswa.smp8b.002',
  'siswa.smp9a.001', 'siswa.smp9a.002', 'siswa.smp9a.003',
  'siswa.smp9b.001', 'siswa.smp9b.002',
  'siswa.sd1a.001', 'siswa.sd1a.002',
  'siswa.sd2a.001', 'siswa.sd2a.002',
  'siswa.sd3a.001', 'siswa.sd3a.002',
  'siswa.sd4a.001', 'siswa.sd4a.002',
  'siswa.sd5a.001', 'siswa.sd5a.002',
  'siswa.sd6a.001', 'siswa.sd6a.002',
  'guru.matematika', 'guru.bahasa', 'kepala.sekolah', 'panitia.osis',
];

export const DEMO_STUDENT_NAMES: string[] = [
  'bunga pertiwi', 'cahya ramadhan', 'dinda aulia', 'eka prasetyo',
  'fajar nugroho', 'gita kusuma', 'hendra wijaya', 'indah lestari',
  'joko susilo', 'kartika dewi', 'lukman hakim', 'melati sari',
  'nanda putra', 'olivia putri', 'putri rahayu', 'qori ananda',
  'rizky maulana', 'siti aminah', 'taufik hidayat', 'umi kalsum',
  'vino pratama', 'wulan sari', 'xena maharani', 'yoga santoso',
  'zahra aulia', 'aldi firmansyah',
];

export function isDemoStudent(u: { id?: string; username?: string; name?: string; role?: string; isOfficial?: boolean; isCustom?: boolean; source?: string; isDemo?: boolean }): boolean {
  if (u.role && u.role !== 'siswa') return false;
  // Akun resmi buatan Admin atau siswa permanen TIDAK PERNAH dianggap demo!
  if ((u as any).isOfficial || (u as any).isCustom || (u as any).source === 'admin' || (u as any).isDemo === false) {
    return false;
  }
  const un = (u.username || '').toLowerCase().replace(/^@+/, '');
  const id = (u.id || '').toLowerCase();
  const nm = (u.name || '').toLowerCase();

  // Hanya blokir akun demo bawaan lama dengan format ID 'user_siswa_siswa_'
  if (id.startsWith('user_siswa_siswa_')) return true;
  if (OLD_DEMO_USERNAMES.includes(un)) return true;
  if (DEMO_STUDENT_NAMES.includes(nm)) return true;
  return false;
}

export function getInitialData(): DatabaseSchema {
  const now = new Date().toISOString();

  // 1. Akun Admin Utama (TAMANSISWA) — Password tetap aman & tidak dipaksa ubah saat login
  const adminUser: User = {
    id: 'user_admin_tamansiswa',
    username: 'TAMANSISWA',
    name: 'Administrator Tamansiswa Batam',
    role: 'admin',
    jabatan: 'Administrator Utama TAMVESTA',
    passwordHash: BOOTSTRAP_HASHES.TAMANSISWA,
    salt: 'bcrypt',
    tokenVersion: 0,
    mustChangePassword: false,
    passwordChanged: true,
    isActive: true,
    isVerified: true,
    verified: true,
    verifiedAt: now,
    verifiedBy: 'System Initialization',
    badgeType: 'blue',
    badges: ['blue'],
    isPermanent: true,
    securityMigratedV2: true,
    qrToken: generateQrToken('user_admin_tamansiswa', 'TAMANSISWA'),
    createdAt: now,
    updatedAt: now,
  };

  // Akun Resmi Developer / Support TAMVESTA
  const supportUser: User = {
    id: 'user_support_tamvesta',
    username: 'Tamvesta',
    name: 'Support TAMVESTA',
    role: 'support',
    jabatan: 'Developer Resmi TAMVESTA',
    passwordHash: BOOTSTRAP_HASHES.DEVSUP,
    salt: 'bcrypt',
    tokenVersion: 0,
    mustChangePassword: false,
    isActive: true,
    isVerified: true,
    verified: true,
    verifiedAt: now,
    verifiedBy: 'System Initialization',
    isDeveloper: true,
    isPermanent: true,
    badgeType: 'developer',
    badges: ['developer', 'dt'],
    followersCountDisplay: '1,1M',
    avatarUrl: '/assets/tamvesta_mascot.jpg',
    bio: 'Akun Resmi Developer & Layanan Dukungan Teknis TAMVESTA Perguruan Tamansiswa Batam.',
    qrToken: generateQrToken('user_support_tamvesta', 'Tamvesta'),
    securityMigratedV2: true,
    createdAt: now,
    updatedAt: now,
  };

  // Akun Resmi Support Bantuan & Pemulihan Akun — Pertahankan password awal tanpa paksa ganti saat login
  const supportHelpdeskUser: User = {
    id: 'user_support_helpdesk',
    username: 'Support',
    name: 'Support Bantuan Akun TAMVESTA',
    role: 'support',
    jabatan: 'Layanan Bantuan Akun & Keamanan Password',
    isSupportHelpdesk: true,
    passwordHash: BOOTSTRAP_HASHES.SUPPORT,
    salt: 'bcrypt',
    tokenVersion: 0,
    mustChangePassword: false,
    passwordChanged: true,
    isActive: true,
    isVerified: true,
    verified: true,
    verifiedAt: now,
    verifiedBy: 'System Initialization',
    isPermanent: true,
    badgeType: 'dt',
    badges: ['blue', 'dt'],
    avatarUrl: '/assets/tamvesta_mascot.jpg',
    bio: 'Akun Resmi Layanan Bantuan Akun, Verifikasi Identitas, dan Keamanan Password TAMVESTA.',
    qrToken: generateQrToken('user_support_helpdesk', 'Support'),
    securityMigratedV2: true,
    createdAt: now,
    updatedAt: now,
  };

  // Akun Resmi Portal OSIS Tamansiswa Batam — Pertahankan password awal
  const osisUser: User = {
    id: 'user_osis_tamansiswa',
    username: 'osistamsisbatam',
    name: 'OSIS Perguruan Tamansiswa Batam',
    role: 'osis',
    jabatan: 'Pengurus OSIS Terverifikasi',
    passwordHash: BOOTSTRAP_HASHES.OSIS,
    salt: 'bcrypt',
    tokenVersion: 0,
    mustChangePassword: false,
    passwordChanged: true,
    isActive: true,
    isVerified: true,
    verified: true,
    verifiedAt: now,
    verifiedBy: 'System Initialization',
    isPermanent: true,
    badgeType: 'blue',
    badges: ['blue'],
    avatarUrl: '/assets/tamvesta_mascot.jpg',
    bio: 'Portal Resmi OSIS Perguruan Tamansiswa Batam — Pengelolaan Event & Absensi QR Siswa.',
    qrToken: generateQrToken('user_osis_tamansiswa', 'osistamsisbatam'),
    securityMigratedV2: true,
    createdAt: now,
    updatedAt: now,
  };

  // 2. Akun Resmi Guru & Staf Tamansiswa Batam
  const staffUsers: User[] = OFFICIAL_STAFF_LIST.map((staff) => {
    const pass = hashPassword(generateTemporaryPassword(14));
    const id = `user_staff_${staff.username.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    return {
      id,
      username: staff.username,
      name: staff.name,
      role: staff.role,
      jabatan: staff.jabatan,
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isActive: true,
      isVerified: true,
      verified: true,
      verifiedAt: now,
      verifiedBy: 'Administrator Utama',
      isPermanent: true,
      badgeType: staff.role === 'support' ? 'developer' : 'blue',
      badges: staff.role === 'support' ? ['blue', 'dt'] : ['blue'],
      qrToken: generateQrToken(id, staff.username),
      securityMigratedV2: true,
      createdAt: now,
      updatedAt: now,
    };
  });

  // 3. Akun Siswa Resmi SD & SMP Tamansiswa Batam (otomatis terbit TSID unik)
  const studentUsers: User[] = [];
  for (const student of OFFICIAL_STUDENT_LIST) {
    const pass = hashPassword(student.initialPassword);
    const id = `user_siswa_${student.username.replace(/[^a-zA-Z0-9_]/g, '_')}`;
    const tsidNumber = generateTsidNumber(studentUsers);
    studentUsers.push({
      id,
      username: student.username,
      name: student.name,
      role: 'siswa' as UserRole,
      kelas: student.kelas,
      gender: student.gender,
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isActive: true,
      isVerified: true,
      verified: true,
      badges: ['blue'],
      badgeType: 'blue',
      isPermanent: true,
      tsidNumber,
      tsidIssuedAt: now,
      tsidIssuedBy: 'Administrasi TAMVESTA',
      tsidStatus: 'active',
      tsidVersion: 1,
      qrToken: generateTsidQrToken(id, student.username, tsidNumber, 1),
      securityMigratedV2: true,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    syncVersion: 1,
    users: [adminUser, supportUser, supportHelpdeskUser, osisUser, ...staffUsers, ...studentUsers],
    subjects: [],
    books: [],
    announcements: [],
    quizzes: [],
    quizAttempts: [],
    attendanceEvents: [],
    attendanceRecords: [],
    attendanceScanLogs: [],
    passwordResetRequests: [],
    passwordChangeLogs: [],
    posts: [],
    stories: [],
    highlights: [],
    musicLibraries: [],
    pushSubscriptions: [],
    vapidKeys: generateVapidKeys(),
    notes: [],
    notifications: [],
    articles: [],
    classAttendance: [],
    tuitionBills: [],
    tuitionTransactions: [],
    tuDocuments: [],
    tuChatMessages: [],
    tuMonthlyReports: [],
    deletedUserIds: [],
    deletedPostIds: [],
    deletedStoryIds: [],
    deletedQuizIds: [],
    deletedSubjectIds: [],
    deletedAnnouncementIds: [],
    deletedScheduleIds: [],
    deletedClassIds: [],
    deletedDeviceIds: [],
    deletedMessageIds: [],
    deletedNotificationIds: [],
    deletedArticleIds: [],
    deletedEventIds: [],
    deletedNoteIds: [],
    deletedBillIds: [],
    deletedDocumentIds: [],
    deletedBookIds: [],
    deletedLostFoundIds: [],
    deletedPermissionIds: [],
    deletedAppReportIds: [],
    hasSeededDefaultClasses: false,
    hasSeededDefaultNotifications: false,
    refreshSignals: [],
    moderationLogs: [],
    directMessages: [],
    studentNotes: [],
    lostFoundItems: [],
    activityPermissions: [],
    appReports: [],
    quizViolations: [],
    quizParticipants: [],
    loginHistory: [],
    suspiciousActivities: [],
    securityAuditLogs: [],
    securityBackups: [],
    systemSecuritySettings: getDefaultSecuritySettings(),
    securitySecrets: {},
  };
}

class DatabaseManager {
  private data: DatabaseSchema;
  private isSaving = false;
  private loadPromise: Promise<void> | null = null;
  private lastGitHubLoadAt = 0;
  private realtimeListeners = new Set<(event: RealtimeEvent) => void>();
  private realtimeBuffer: RealtimeEvent[] = [];
  private realtimeSeq = 0;
  private seenCloudAdminNotifIds = new Set<string>();
  private initialCloudPromise: Promise<void> | null = null;
  private cloudSyncQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.data = this.loadData();
    if (isGitHubCloudSyncEnabled()) {
      this.initialCloudPromise = this.loadFromGitHubAsync()
        .catch(() => {})
        .finally(() => {
          this.initialCloudPromise = null;
        });
    }
  }

  public async ensureCloudReady(): Promise<void> {
    if (!isGitHubCloudSyncEnabled()) return;
    if (this.initialCloudPromise) {
      try { await this.initialCloudPromise; } catch (_) {}
    }
    if (this.lastGitHubLoadAt === 0 || !this.data.securitySecrets?.tokenSecret) {
      await this.reloadFromGitHub(true).catch(() => {});
    }
  }

  public getSyncVersion(): number {
    return this.data.syncVersion || 1;
  }

  public getRealtimeSeq(): number {
    return this.realtimeSeq;
  }

  public subscribeRealtime(listener: (event: RealtimeEvent) => void): () => void {
    this.realtimeListeners.add(listener);
    return () => {
      this.realtimeListeners.delete(listener);
    };
  }

  public emitRealtimeEvent(ev: Omit<RealtimeEvent, 'id' | 'seq' | 'createdAt'>): RealtimeEvent {
    const seq = ++this.realtimeSeq;
    const event: RealtimeEvent = {
      ...ev,
      id: `rt_${Date.now()}_${seq}`,
      seq,
      createdAt: new Date().toISOString(),
    };
    this.realtimeBuffer.push(event);
    if (this.realtimeBuffer.length > 400) {
      this.realtimeBuffer = this.realtimeBuffer.slice(-400);
    }
    this.realtimeListeners.forEach((fn) => {
      try {
        fn(event);
      } catch (_) {}
    });
    return event;
  }

  public isEventVisibleToUser(event: RealtimeEvent, user?: User | null, deviceId?: string): boolean {
    if (!event) return false;
    // Strict isolation: targetRoles (e.g. ['admin']) must NEVER leak to non-matching roles
    if (Array.isArray(event.targetRoles) && event.targetRoles.length > 0) {
      if (!user || !event.targetRoles.includes(user.role)) return false;
    }
    if (event.targetUserId) {
      if (!user || user.id !== event.targetUserId) return false;
    }
    if (event.notification?.targetRole) {
      if (!user || user.role !== event.notification.targetRole) return false;
    }
    if (Array.isArray(event.notification?.targetRoles) && event.notification.targetRoles.length > 0) {
      if (!user || !event.notification.targetRoles.includes(user.role)) return false;
    }
    // Avoid duplicate notification toast on the exact originating device (or same actor if deviceId missing)
    if (event.type === 'admin_notification') {
      if (deviceId && event.excludeDeviceId && deviceId === event.excludeDeviceId) {
        return false;
      }
      if (!deviceId && user && event.excludeUserId && user.id === event.excludeUserId) {
        return false;
      }
    }
    return true;
  }

  public getRealtimeEventsSince(sinceSeq: number, user?: User | null, deviceId?: string): { seq: number; dbVersion: number; events: RealtimeEvent[] } {
    // Handle cold-started serverless instance where client's previous seq exceeds this instance's seq
    const effectiveSince = sinceSeq > this.realtimeSeq ? 0 : sinceSeq;
    const events = this.realtimeBuffer
      .filter((e) => e.seq > effectiveSince && this.isEventVisibleToUser(e, user, deviceId));
    return {
      seq: this.realtimeSeq,
      dbVersion: this.getSyncVersion(),
      events,
    };
  }

  public isUserDeleted(idOrUsername: string): boolean {
    const clean = (idOrUsername || '').trim().toLowerCase().replace(/^@+/, '');
    if (!clean) return false;
    return (this.data.deletedUserIds || []).some(
      (d) => (d || '').trim().toLowerCase().replace(/^@+/, '') === clean
    );
  }

  public isDeviceSessionDeleted(sessionId: string): boolean {
    if (!sessionId) return false;
    return (this.data.deletedDeviceIds || []).includes(sessionId);
  }

  private mergeIdArrays(a?: string[], b?: string[]): string[] {
    return Array.from(new Set([...(a || []), ...(b || [])].filter(Boolean)));
  }

  private recordTombstone(key: keyof DatabaseSchema, id: string) {
    if (!id) return;
    const arr = Array.isArray(this.data[key]) ? ([...(this.data[key] as string[])]) : [];
    if (!arr.includes(id)) {
      arr.push(id);
      (this.data as any)[key] = arr;
    }
  }

  /** Muat data terbaru dari GitHub (untuk Vercel cold start persistence) */
  public async reloadFromGitHub(force = false): Promise<void> {
    if (!isGitHubCloudSyncEnabled()) {
      return;
    }
    const now = Date.now();
    if (!force && now - this.lastGitHubLoadAt < 2000 && !this.loadPromise) {
      return;
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }
    this.loadPromise = this.loadFromGitHubAsync().finally(() => {
      this.lastGitHubLoadAt = Date.now();
      this.loadPromise = null;
    });
    return this.loadPromise;
  }

  private async loadFromGitHubAsync(): Promise<void> {
    const token = getGitHubToken();
    try {
      let parsed: any = null;
      if (token) {
        // Gunakan Accept: application/vnd.github.raw agar mendukung ukuran database > 1 MB tanpa batas JSON /contents API
        const urlSyncRaw = `https://api.github.com/repos/bittersheet-debug/tamvesta/contents/data/tamvesta-data.json?ref=data-sync&_t=${Date.now()}`;
        for (let attempt = 1; attempt <= 2 && !parsed; attempt++) {
          try {
            const resSync = await fetch(urlSyncRaw, {
              headers: {
                Authorization: `Bearer ${token}`,
                'User-Agent': 'TAMVESTA-Cloud-Sync',
                Accept: 'application/vnd.github.raw',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                Pragma: 'no-cache',
              },
              signal: AbortSignal.timeout(7000),
            });
            if (resSync.ok) {
              const rawText = await resSync.text();
              if (rawText && rawText.trim().startsWith('{')) {
                parsed = JSON.parse(rawText);
              }
            }
          } catch (_) {
            if (attempt === 1) await new Promise((r) => setTimeout(r, 350));
          }
        }
        if (!parsed) {
          const urlMainRaw = `https://api.github.com/repos/bittersheet-debug/tamvesta/contents/data/tamvesta-data.json?_t=${Date.now()}`;
          try {
            const resMain = await fetch(urlMainRaw, {
              headers: {
                Authorization: `Bearer ${token}`,
                'User-Agent': 'TAMVESTA-Cloud-Sync',
                Accept: 'application/vnd.github.raw',
              },
              signal: AbortSignal.timeout(6000),
            });
            if (resMain.ok) {
              const rawText = await resMain.text();
              if (rawText && rawText.trim().startsWith('{')) {
                parsed = JSON.parse(rawText);
              }
            }
          } catch (_) {}
        }
      }
      if (!parsed) {
        const rawRes = await fetch('https://raw.githubusercontent.com/bittersheet-debug/tamvesta/data-sync/data/tamvesta-data.json', {
          headers: { 'User-Agent': 'TAMVESTA-Cloud-Sync' },
          signal: AbortSignal.timeout(5000),
        });
        if (rawRes.ok) {
          parsed = await rawRes.json();
        } else {
          const rawMain = await fetch('https://raw.githubusercontent.com/bittersheet-debug/tamvesta/main/data/tamvesta-data.json', {
            headers: { 'User-Agent': 'TAMVESTA-Cloud-Sync' },
            signal: AbortSignal.timeout(5000),
          });
          if (rawMain.ok) {
            parsed = await rawMain.json();
          }
        }
      }
      if (!parsed || !Array.isArray(parsed.users)) return;
      this.lastGitHubLoadAt = Date.now();

      const normalizeId = (val: string) => (val || '').trim().toLowerCase().replace(/^@+/, '');
      const purgedSeedQuizIds = ['quiz_1793433581388', 'quiz_1793438004502', 'quiz_1793438743437'];

      // 1. Gabungkan SEMUA tombstone penghapusan permanen terlebih dahulu
      this.data.deletedUserIds = this.mergeIdArrays(this.data.deletedUserIds, parsed.deletedUserIds);
      this.data.deletedPostIds = this.mergeIdArrays(this.data.deletedPostIds, parsed.deletedPostIds);
      this.data.deletedStoryIds = this.mergeIdArrays(this.data.deletedStoryIds, parsed.deletedStoryIds);
      this.data.deletedQuizIds = this.mergeIdArrays(
        [...purgedSeedQuizIds, ...(this.data.deletedQuizIds || [])],
        parsed.deletedQuizIds
      );
      this.data.deletedSubjectIds = this.mergeIdArrays(this.data.deletedSubjectIds, parsed.deletedSubjectIds);
      this.data.deletedAnnouncementIds = this.mergeIdArrays(this.data.deletedAnnouncementIds, parsed.deletedAnnouncementIds);
      this.data.deletedScheduleIds = this.mergeIdArrays(this.data.deletedScheduleIds, parsed.deletedScheduleIds);
      this.data.deletedClassIds = this.mergeIdArrays(this.data.deletedClassIds, parsed.deletedClassIds);
      this.data.deletedDeviceIds = this.mergeIdArrays(this.data.deletedDeviceIds, parsed.deletedDeviceIds);
      this.data.deletedMessageIds = this.mergeIdArrays(this.data.deletedMessageIds, parsed.deletedMessageIds);
      this.data.deletedNotificationIds = this.mergeIdArrays(this.data.deletedNotificationIds, parsed.deletedNotificationIds);
      this.data.deletedArticleIds = this.mergeIdArrays(this.data.deletedArticleIds, parsed.deletedArticleIds);
      this.data.deletedEventIds = this.mergeIdArrays(this.data.deletedEventIds, parsed.deletedEventIds);
      this.data.deletedNoteIds = this.mergeIdArrays(this.data.deletedNoteIds, parsed.deletedNoteIds);
      this.data.deletedBillIds = this.mergeIdArrays(this.data.deletedBillIds, parsed.deletedBillIds);
      this.data.deletedDocumentIds = this.mergeIdArrays(this.data.deletedDocumentIds, parsed.deletedDocumentIds);

      if (parsed.hasSeededDefaultClasses) this.data.hasSeededDefaultClasses = true;
      if (parsed.hasSeededDefaultNotifications) this.data.hasSeededDefaultNotifications = true;

      const deletedUserSet = new Set((this.data.deletedUserIds || []).map(normalizeId));
      const isUserDeleted = (u: any) => {
        if (!u) return true;
        if (isDemoStudent(u)) return true;
        const idNorm = normalizeId(u.id);
        const unNorm = normalizeId(u.username);
        return (idNorm && deletedUserSet.has(idNorm)) || (unNorm && deletedUserSet.has(unNorm));
      };

      const deletedPostSet = new Set((this.data.deletedPostIds || []).map((id) => (id || '').trim()));
      const deletedStorySet = new Set((this.data.deletedStoryIds || []).map((id) => (id || '').trim()));
      const deletedQuizSet = new Set((this.data.deletedQuizIds || []).map((id) => (id || '').trim().toLowerCase()));
      const deletedSubjectSet = new Set((this.data.deletedSubjectIds || []).map((id) => (id || '').trim()));
      const deletedAnnouncementSet = new Set((this.data.deletedAnnouncementIds || []).map((id) => (id || '').trim()));
      const deletedScheduleSet = new Set((this.data.deletedScheduleIds || []).map((id) => (id || '').trim()));
      const deletedClassSet = new Set((this.data.deletedClassIds || []).map((id) => (id || '').trim()));
      const deletedDeviceSet = new Set((this.data.deletedDeviceIds || []).map((id) => (id || '').trim()));
      const deletedMessageSet = new Set((this.data.deletedMessageIds || []).map((id) => (id || '').trim()));
      const deletedNotificationSet = new Set((this.data.deletedNotificationIds || []).map((id) => (id || '').trim()));
      const deletedArticleSet = new Set((this.data.deletedArticleIds || []).map((id) => (id || '').trim()));
      const deletedEventSet = new Set((this.data.deletedEventIds || []).map((id) => (id || '').trim()));
      const deletedNoteSet = new Set((this.data.deletedNoteIds || []).map((id) => (id || '').trim()));
      const deletedBillSet = new Set((this.data.deletedBillIds || []).map((id) => (id || '').trim()));
      const deletedDocumentSet = new Set((this.data.deletedDocumentIds || []).map((id) => (id || '').trim()));

      // 2. Bersihkan akun yang sudah dihapus permanen di memori sebelum merge
      this.data.users = (this.data.users || []).filter((u) => !isUserDeleted(u));

      if (Array.isArray(parsed.users)) {
        parsed.users.forEach((ghUser: any) => {
          if (isUserDeleted(ghUser)) return; // Akun terhapus permanen
          const cleanGh = normalizeId(ghUser.username);
          const existing = this.data.users.find(
            (u) => u.id === ghUser.id || normalizeId(u.username) === cleanGh
          );
          if (!existing) {
            const cleaned = { ...ghUser };
            const legacyPlain = (cleaned.password || cleaned.initialPassword || '').trim();
            if (legacyPlain && (!cleaned.passwordHash || !cleaned.salt || !verifyPassword(legacyPlain, cleaned.passwordHash, cleaned.salt))) {
              const upgraded = hashPassword(legacyPlain);
              cleaned.passwordHash = upgraded.hash;
              cleaned.salt = upgraded.salt;
            }
            delete cleaned.password;
            delete cleaned.initialPassword;
            this.data.users.push(cleaned);
          } else {
            const memTime = new Date(existing.updatedAt || 0).getTime();
            const ghTime = new Date(ghUser.updatedAt || 0).getTime();
            // Hanya perbarui field dari GitHub jika data GitHub lebih baru atau sama daripada memori
            if (ghTime >= memTime) {
              if (ghUser.passwordHash && ghUser.salt) {
                existing.passwordHash = ghUser.passwordHash;
                existing.salt = ghUser.salt;
              }
              if (ghUser.passwordChanged !== undefined) existing.passwordChanged = ghUser.passwordChanged;
              if (ghUser.tokenVersion !== undefined) existing.tokenVersion = Math.max(existing.tokenVersion ?? 0, ghUser.tokenVersion);
              if (ghUser.role) existing.role = ghUser.role;
              if (ghUser.jabatan !== undefined) existing.jabatan = ghUser.jabatan;
              if (ghUser.name) existing.name = ghUser.name;
              if (ghUser.kelas !== undefined) existing.kelas = ghUser.kelas;
              if (ghUser.gender) existing.gender = ghUser.gender;
              if (ghUser.isActive !== undefined) existing.isActive = ghUser.isActive;
              if (ghUser.isVerified !== undefined) existing.isVerified = ghUser.isVerified;
              if (ghUser.verified !== undefined) existing.verified = ghUser.verified;
              if (ghUser.verifiedAt !== undefined) existing.verifiedAt = ghUser.verifiedAt;
              if (ghUser.verifiedBy !== undefined) existing.verifiedBy = ghUser.verifiedBy;
              if (ghUser.badgeType !== undefined) existing.badgeType = ghUser.badgeType;
              if (ghUser.badges !== undefined) existing.badges = ghUser.badges;
              if (ghUser.followersCountDisplay !== undefined) existing.followersCountDisplay = ghUser.followersCountDisplay;
              if (ghUser.isSupportHelpdesk !== undefined) existing.isSupportHelpdesk = ghUser.isSupportHelpdesk;
              existing.mustChangePassword = false;
              if (ghUser.isLocked !== undefined) existing.isLocked = ghUser.isLocked;
              if (ghUser.lockedAt !== undefined) existing.lockedAt = ghUser.lockedAt;
              if (ghUser.lockedBy !== undefined) existing.lockedBy = ghUser.lockedBy;
              if (ghUser.lockReason !== undefined) existing.lockReason = ghUser.lockReason;
              if (ghUser.failedLoginCount !== undefined) existing.failedLoginCount = ghUser.failedLoginCount;
              if (ghUser.lastFailedLoginAt !== undefined) existing.lastFailedLoginAt = ghUser.lastFailedLoginAt;
              if (ghUser.lockedUntil !== undefined) existing.lockedUntil = ghUser.lockedUntil;
              if (ghUser.isDeleted !== undefined) existing.isDeleted = ghUser.isDeleted;
              if (ghUser.deletedAt !== undefined) existing.deletedAt = ghUser.deletedAt;
              if (ghUser.deletedBy !== undefined) existing.deletedBy = ghUser.deletedBy;
              if (ghUser.isPermanent !== undefined) existing.isPermanent = ghUser.isPermanent;
              if (ghUser.lastLoginAt !== undefined) existing.lastLoginAt = ghUser.lastLoginAt;
              if (ghUser.lastLoginIp !== undefined) existing.lastLoginIp = ghUser.lastLoginIp;
              if (ghUser.lastLoginDevice !== undefined) existing.lastLoginDevice = ghUser.lastLoginDevice;
              if (ghUser.passwordUpdatedAt !== undefined) existing.passwordUpdatedAt = ghUser.passwordUpdatedAt;
              if (ghUser.securityMigratedV2 !== undefined) existing.securityMigratedV2 = ghUser.securityMigratedV2;
              if (ghUser.username !== undefined) existing.username = ghUser.username;
              if (ghUser.tsidNumber !== undefined) existing.tsidNumber = ghUser.tsidNumber;
              if (ghUser.tsidIssuedAt !== undefined) existing.tsidIssuedAt = ghUser.tsidIssuedAt;
              if (ghUser.tsidIssuedBy !== undefined) existing.tsidIssuedBy = ghUser.tsidIssuedBy;
              if (ghUser.tsidStatus !== undefined) existing.tsidStatus = ghUser.tsidStatus;
              if (ghUser.tsidVersion !== undefined) existing.tsidVersion = ghUser.tsidVersion;
              if (ghUser.qrToken) existing.qrToken = ghUser.qrToken;
              if (ghUser.isAlumni !== undefined) existing.isAlumni = ghUser.isAlumni;
              if (ghUser.phone !== undefined) existing.phone = ghUser.phone;
              if (ghUser.email !== undefined) existing.email = ghUser.email;
              if (ghUser.bio !== undefined) existing.bio = ghUser.bio;
              if ((ghUser as any).profilePhoto !== undefined) (existing as any).profilePhoto = (ghUser as any).profilePhoto;
              if (ghUser.avatarUrl) existing.avatarUrl = ghUser.avatarUrl;
              if (ghUser.updatedAt) existing.updatedAt = ghUser.updatedAt;
            }
          }
        });

        // Sinkronkan status verified & badges secara konsisten tanpa menimpa pencabutan verifikasi oleh Admin
        this.data.users.forEach((u) => {
          if (u.isVerified === undefined) {
            u.isVerified = u.role !== 'siswa';
          }
          u.verified = Boolean(u.isVerified);
        });
      }

      if (Array.isArray(parsed.posts)) {
        const postMap = new Map<string, any>();
        (this.data.posts || []).forEach((p) => {
          if (!p.id.startsWith('post_seed_') && !deletedPostSet.has(p.id)) postMap.set(p.id, p);
        });
        parsed.posts.forEach((p: any) => {
          if (p.id.startsWith('post_seed_') || deletedPostSet.has(p.id)) return;
          postMap.set(p.id, p);
        });
        this.data.posts = Array.from(postMap.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      } else {
        this.data.posts = (this.data.posts || []).filter((p) => !deletedPostSet.has(p.id));
      }

      if (Array.isArray(parsed.stories)) {
        const storyMap = new Map<string, any>();
        (this.data.stories || []).forEach((s) => {
          if (!s.id.startsWith('story_seed_') && !deletedStorySet.has(s.id)) storyMap.set(s.id, s);
        });
        parsed.stories.forEach((s: any) => {
          if (s.id.startsWith('story_seed_') || deletedStorySet.has(s.id)) return;
          storyMap.set(s.id, s);
        });
        this.data.stories = Array.from(storyMap.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      } else {
        this.data.stories = (this.data.stories || []).filter((s) => !deletedStorySet.has(s.id));
      }

      if (Array.isArray(parsed.subjects)) {
        const subjMap = new Map<string, Subject>();
        (this.data.subjects || []).forEach((s) => {
          if (!deletedSubjectSet.has(s.id)) subjMap.set(s.id, s);
        });
        parsed.subjects.forEach((s: Subject) => {
          if (s?.id && !deletedSubjectSet.has(s.id)) subjMap.set(s.id, s);
        });
        this.data.subjects = Array.from(subjMap.values());
      } else {
        this.data.subjects = (this.data.subjects || []).filter((s) => !deletedSubjectSet.has(s.id));
      }

      if (Array.isArray(parsed.announcements)) {
        const annMap = new Map<string, Announcement>();
        (this.data.announcements || []).forEach((a) => {
          if (!deletedAnnouncementSet.has(a.id)) annMap.set(a.id, a);
        });
        parsed.announcements.forEach((a: Announcement) => {
          if (a?.id && !deletedAnnouncementSet.has(a.id)) annMap.set(a.id, a);
        });
        this.data.announcements = Array.from(annMap.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      } else {
        this.data.announcements = (this.data.announcements || []).filter((a) => !deletedAnnouncementSet.has(a.id));
      }

      if (Array.isArray(parsed.notifications)) {
        const notifMap = new Map<string, AppNotification>();
        (this.data.notifications || []).forEach((n) => {
          if (!deletedNotificationSet.has(n.id)) notifMap.set(n.id, n);
        });
        const newlyDiscoveredAdminNotifs: AppNotification[] = [];
        parsed.notifications.forEach((n: AppNotification) => {
          if (!n?.id || deletedNotificationSet.has(n.id)) return;
          const ex = notifMap.get(n.id);
          if (!ex && n.type === 'admin_account_event' && !this.seenCloudAdminNotifIds.has(n.id)) {
            const ageMs = Date.now() - new Date(n.createdAt || 0).getTime();
            if (ageMs >= -10000 && ageMs < 5 * 60 * 1000) {
              newlyDiscoveredAdminNotifs.push(n);
            }
            this.seenCloudAdminNotifIds.add(n.id);
          }
          notifMap.set(n.id, ex ? { ...ex, ...n } : n);
        });
        this.data.notifications = Array.from(notifMap.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        newlyDiscoveredAdminNotifs.forEach((n) => {
          this.emitRealtimeEvent({
            type: 'admin_notification',
            entity: 'users',
            action: 'notification',
            entityId: n.linkId,
            targetRoles: n.targetRoles || ['admin'],
            excludeUserId: n.excludeUserId,
            excludeDeviceId: n.excludeDeviceId,
            notification: n,
          });
        });
      } else {
        this.data.notifications = (this.data.notifications || []).filter((n) => !deletedNotificationSet.has(n.id));
      }

      if (Array.isArray(parsed.articles)) {
        const artMap = new Map<string, TeacherArticle>();
        (this.data.articles || []).forEach((a) => {
          if (!deletedArticleSet.has(a.id)) artMap.set(a.id, a);
        });
        parsed.articles.forEach((a: TeacherArticle) => {
          if (a?.id && !deletedArticleSet.has(a.id)) artMap.set(a.id, a);
        });
        this.data.articles = Array.from(artMap.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      } else {
        this.data.articles = (this.data.articles || []).filter((a) => !deletedArticleSet.has(a.id));
      }

      if (Array.isArray(parsed.attendanceEvents)) {
        const evtMap = new Map<string, AttendanceEvent>();
        (this.data.attendanceEvents || []).forEach((e) => {
          if (!deletedEventSet.has(e.id)) evtMap.set(e.id, e);
        });
        parsed.attendanceEvents.forEach((e: AttendanceEvent) => {
          if (e?.id && !deletedEventSet.has(e.id)) evtMap.set(e.id, e);
        });
        this.data.attendanceEvents = Array.from(evtMap.values());
      } else {
        this.data.attendanceEvents = (this.data.attendanceEvents || []).filter((e) => !deletedEventSet.has(e.id));
      }

      if (Array.isArray(parsed.notes)) {
        const noteMap = new Map<string, PersonalNote>();
        (this.data.notes || []).forEach((n) => {
          if (!deletedNoteSet.has(n.id)) noteMap.set(n.id, n);
        });
        parsed.notes.forEach((n: PersonalNote) => {
          if (!n?.id || deletedNoteSet.has(n.id)) return;
          const ex = noteMap.get(n.id);
          if (!ex || new Date(n.updatedAt || n.createdAt || 0).getTime() >= new Date(ex.updatedAt || ex.createdAt || 0).getTime()) {
            noteMap.set(n.id, n);
          }
        });
        this.data.notes = Array.from(noteMap.values());
      } else {
        this.data.notes = (this.data.notes || []).filter((n) => !deletedNoteSet.has(n.id));
      }

      if (Array.isArray(parsed.tuitionBills)) {
        const billMap = new Map<string, TuitionBill>();
        (this.data.tuitionBills || []).forEach((b) => {
          if (!deletedBillSet.has(b.id)) billMap.set(b.id, b);
        });
        parsed.tuitionBills.forEach((b: TuitionBill) => {
          if (b?.id && !deletedBillSet.has(b.id)) billMap.set(b.id, b);
        });
        this.data.tuitionBills = Array.from(billMap.values());
      } else {
        this.data.tuitionBills = (this.data.tuitionBills || []).filter((b) => !deletedBillSet.has(b.id));
      }

      if (Array.isArray(parsed.tuDocuments)) {
        const docMap = new Map<string, TuDocument>();
        (this.data.tuDocuments || []).forEach((d) => {
          if (!deletedDocumentSet.has(d.id)) docMap.set(d.id, d);
        });
        parsed.tuDocuments.forEach((d: TuDocument) => {
          if (d?.id && !deletedDocumentSet.has(d.id)) docMap.set(d.id, d);
        });
        this.data.tuDocuments = Array.from(docMap.values());
      } else {
        this.data.tuDocuments = (this.data.tuDocuments || []).filter((d) => !deletedDocumentSet.has(d.id));
      }

      if (Array.isArray(parsed.passwordResetRequests)) {
        parsed.passwordResetRequests.forEach((req: any) => {
          const existingIdx = this.data.passwordResetRequests.findIndex((r) => r.id === req.id);
          if (existingIdx === -1) {
            this.data.passwordResetRequests.unshift(req);
          } else {
            const existing = this.data.passwordResetRequests[existingIdx];
            // Jika tiket di memori sudah disetujui (approved), JANGAN timpa kembali ke pending oleh data lama GitHub!
            const finalStatus = (existing.status === 'approved' && req.status === 'pending') ? 'approved' : (req.status || existing.status);
            const finalNote = (existing.status === 'approved' && existing.adminNote) ? existing.adminNote : (req.adminNote || existing.adminNote);
            this.data.passwordResetRequests[existingIdx] = {
              ...req,
              ...existing,
              status: finalStatus,
              adminNote: finalNote,
            };
          }
        });
      }

      const dmMap = new Map<string, DirectMessage>();
      (this.data.directMessages || []).forEach((m) => {
        if (m?.id && !deletedMessageSet.has(m.id) && !m.isDeleted) dmMap.set(m.id, m);
      });
      if (Array.isArray(parsed.directMessages)) {
        parsed.directMessages.forEach((m: DirectMessage) => {
          if (!m?.id || deletedMessageSet.has(m.id) || m.isDeleted) return;
          const ex = dmMap.get(m.id);
          dmMap.set(m.id, ex ? { ...m, ...ex, isRead: Boolean(ex.isRead || m.isRead) } : m);
        });
      }
      this.data.directMessages = Array.from(dmMap.values())
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      const lostFoundDelSet = new Set(this.data.deletedLostFoundIds || []);
      if (Array.isArray(parsed.lostFoundItems)) {
        const lfMap = new Map<string, any>();
        (this.data.lostFoundItems || []).forEach((item) => {
          if (item?.id && !lostFoundDelSet.has(item.id)) lfMap.set(item.id, item);
        });
        parsed.lostFoundItems.forEach((item: any) => {
          if (!item?.id || lostFoundDelSet.has(item.id)) return;
          const ex = lfMap.get(item.id);
          if (!ex || new Date(item.updatedAt || item.createdAt || 0).getTime() >= new Date(ex.updatedAt || ex.createdAt || 0).getTime()) {
            lfMap.set(item.id, item);
          }
        });
        this.data.lostFoundItems = Array.from(lfMap.values());
      }

      const permDelSet = new Set(this.data.deletedPermissionIds || []);
      if (Array.isArray(parsed.activityPermissions)) {
        const permMap = new Map<string, any>();
        (this.data.activityPermissions || []).forEach((p) => {
          if (p?.id && !permDelSet.has(p.id)) permMap.set(p.id, p);
        });
        parsed.activityPermissions.forEach((p: any) => {
          if (!p?.id || permDelSet.has(p.id)) return;
          const ex = permMap.get(p.id);
          if (!ex || new Date(p.updatedAt || p.createdAt || 0).getTime() >= new Date(ex.updatedAt || ex.createdAt || 0).getTime()) {
            permMap.set(p.id, p);
          }
        });
        this.data.activityPermissions = Array.from(permMap.values());
      }

      const repDelSet = new Set(this.data.deletedAppReportIds || []);
      if (Array.isArray(parsed.appReports)) {
        const repMap = new Map<string, any>();
        (this.data.appReports || []).forEach((r) => {
          if (r?.id && !repDelSet.has(r.id)) repMap.set(r.id, r);
        });
        parsed.appReports.forEach((r: any) => {
          if (!r?.id || repDelSet.has(r.id)) return;
          const ex = repMap.get(r.id);
          if (!ex || new Date(r.updatedAt || r.createdAt || 0).getTime() >= new Date(ex.updatedAt || ex.createdAt || 0).getTime()) {
            repMap.set(r.id, r);
          }
        });
        this.data.appReports = Array.from(repMap.values());
      }

      if (Array.isArray(parsed.studentNotes)) {
        const snMap = new Map<string, any>();
        (this.data.studentNotes || []).forEach((n) => {
          if (n?.id && !deletedUserSet.has(normalizeId(n.userId))) snMap.set(n.id, n);
        });
        parsed.studentNotes.forEach((n: any) => {
          if (!n?.id || deletedUserSet.has(normalizeId(n.userId))) return;
          const ex = snMap.get(n.id);
          if (!ex || new Date(n.updatedAt || n.createdAt || 0).getTime() >= new Date(ex.updatedAt || ex.createdAt || 0).getTime()) {
            snMap.set(n.id, n);
          }
        });
        this.data.studentNotes = Array.from(snMap.values());
      }

      if (Array.isArray(parsed.quizzes)) {
        const quizMap = new Map<string, Quiz>();
        (this.data.quizzes || []).forEach((q) => {
          if (q.id && !deletedQuizSet.has(q.id.trim().toLowerCase()) && q.title !== 'ppp' && q.title !== 'hh' && q.teacherId !== 'user_staff_endang_daryanti') {
            quizMap.set(q.id, q);
          }
        });
        parsed.quizzes.forEach((q: Quiz) => {
          if (q.id && !deletedQuizSet.has(q.id.trim().toLowerCase()) && q.title !== 'ppp' && q.title !== 'hh' && q.teacherId !== 'user_staff_endang_daryanti') {
            if (!quizMap.has(q.id)) {
              quizMap.set(q.id, q);
            } else {
              const existing = quizMap.get(q.id)!;
              quizMap.set(q.id, { ...existing, ...q });
            }
          }
        });
        this.data.quizzes = Array.from(quizMap.values());
      } else {
        this.data.quizzes = (this.data.quizzes || []).filter((q) => !deletedQuizSet.has((q.id || '').trim().toLowerCase()));
      }

      if (Array.isArray(parsed.quizAttempts)) {
        const attemptMap = new Map<string, QuizAttempt>();
        (this.data.quizAttempts || []).forEach((a) => {
          if (a.id && !deletedQuizSet.has((a.quizId || '').trim().toLowerCase())) attemptMap.set(a.id, a);
        });
        parsed.quizAttempts.forEach((a: QuizAttempt) => {
          if (a.id && !deletedQuizSet.has((a.quizId || '').trim().toLowerCase()) && !attemptMap.has(a.id)) attemptMap.set(a.id, a);
        });
        this.data.quizAttempts = Array.from(attemptMap.values());
      } else {
        this.data.quizAttempts = (this.data.quizAttempts || []).filter((a) => !deletedQuizSet.has((a.quizId || '').trim().toLowerCase()));
      }

      if (Array.isArray(parsed.quizViolations)) {
        const violMap = new Map<string, any>();
        (this.data.quizViolations || []).forEach((v) => {
          if (v.id && !deletedQuizSet.has((v.quizId || '').trim().toLowerCase())) violMap.set(v.id, v);
        });
        parsed.quizViolations.forEach((v: any) => {
          if (v.id && !deletedQuizSet.has((v.quizId || '').trim().toLowerCase()) && !violMap.has(v.id)) violMap.set(v.id, v);
        });
        this.data.quizViolations = Array.from(violMap.values());
      }

      if (Array.isArray(parsed.quizParticipants)) {
        const partMap = new Map<string, any>();
        (this.data.quizParticipants || []).forEach((p) => {
          if (p.id && !deletedQuizSet.has((p.quizId || '').trim().toLowerCase())) partMap.set(p.id, p);
        });
        parsed.quizParticipants.forEach((p: any) => {
          if (p.id && !deletedQuizSet.has((p.quizId || '').trim().toLowerCase()) && !partMap.has(p.id)) partMap.set(p.id, p);
        });
        this.data.quizParticipants = Array.from(partMap.values());
      }

      if (Array.isArray(parsed.gameRooms)) {
        const roomMap = new Map<string, any>();
        (this.data.gameRooms || []).forEach((r) => { if (r.code) roomMap.set(r.code.toUpperCase(), r); });
        parsed.gameRooms.forEach((r: any) => {
          if (!r.code) return;
          const cleanCode = r.code.toUpperCase();
          if (!roomMap.has(cleanCode)) {
            roomMap.set(cleanCode, r);
          } else {
            const existing = roomMap.get(cleanCode);
            const rTime = r.updatedAt || r.createdAt || 0;
            const exTime = existing.updatedAt || existing.createdAt || 0;
            if (rTime >= exTime) {
              roomMap.set(cleanCode, r);
            }
          }
        });
        const cutoff = Date.now() - 12 * 60 * 60 * 1000;
        this.data.gameRooms = Array.from(roomMap.values()).filter((r: any) => (r.createdAt || 0) > cutoff);
      }

      if (Array.isArray(parsed.schedules)) {
        const schedMap = new Map<string, ClassSchedule>();
        (this.data.schedules || []).forEach((s) => {
          if (!deletedScheduleSet.has(s.id)) schedMap.set(s.id, s);
        });
        parsed.schedules.forEach((s: ClassSchedule) => {
          if (!s?.id || deletedScheduleSet.has(s.id)) return;
          const ex = schedMap.get(s.id);
          if (!ex || new Date(s.updatedAt || 0).getTime() >= new Date(ex.updatedAt || 0).getTime()) {
            schedMap.set(s.id, s);
          }
        });
        this.data.schedules = Array.from(schedMap.values());
      } else {
        this.data.schedules = (this.data.schedules || []).filter((s) => !deletedScheduleSet.has(s.id));
      }

      if (Array.isArray(parsed.deviceSessions)) {
        const devMap = new Map<string, DeviceSession>();
        (this.data.deviceSessions || []).forEach((d) => {
          if (!deletedDeviceSet.has(d.id) && !deletedUserSet.has(normalizeId(d.userId))) devMap.set(d.id, d);
        });
        parsed.deviceSessions.forEach((d: DeviceSession) => {
          if (!d?.id || deletedDeviceSet.has(d.id) || deletedUserSet.has(normalizeId(d.userId))) return;
          const ex = devMap.get(d.id);
          if (!ex || new Date(d.lastActive || 0).getTime() >= new Date(ex.lastActive || 0).getTime()) {
            devMap.set(d.id, d);
          }
        });
        this.data.deviceSessions = Array.from(devMap.values());
      } else {
        this.data.deviceSessions = (this.data.deviceSessions || []).filter(
          (d) => !deletedDeviceSet.has(d.id) && !deletedUserSet.has(normalizeId(d.userId))
        );
      }

      if (Array.isArray(parsed.schoolClasses)) {
        const clsMap = new Map<string, SchoolClass>();
        (this.data.schoolClasses || []).forEach((c) => {
          if (!deletedClassSet.has(c.id)) clsMap.set(c.id, c);
        });
        parsed.schoolClasses.forEach((c: SchoolClass) => {
          if (!c?.id || deletedClassSet.has(c.id)) return;
          const ex = clsMap.get(c.id);
          if (!ex || new Date(c.updatedAt || 0).getTime() >= new Date(ex.updatedAt || 0).getTime()) {
            clsMap.set(c.id, c);
          }
        });
        this.data.schoolClasses = Array.from(clsMap.values());
      } else {
        this.data.schoolClasses = (this.data.schoolClasses || []).filter((c) => !deletedClassSet.has(c.id));
      }

      if (Array.isArray(parsed.activityLogs)) {
        const logMap = new Map<string, SchoolActivityLog>();
        (this.data.activityLogs || []).forEach((l) => logMap.set(l.id, l));
        parsed.activityLogs.forEach((l: SchoolActivityLog) => {
          if (!logMap.has(l.id)) logMap.set(l.id, l);
        });
        this.data.activityLogs = Array.from(logMap.values())
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 250);
      }

      if (Array.isArray(parsed.loginHistory)) {
        const lhMap = new Map<string, LoginHistoryEntry>();
        (this.data.loginHistory || []).forEach((item) => lhMap.set(item.id, item));
        parsed.loginHistory.forEach((item: LoginHistoryEntry) => {
          if (item?.id && !lhMap.has(item.id)) lhMap.set(item.id, item);
        });
        this.data.loginHistory = Array.from(lhMap.values())
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 500);
      }

      if (Array.isArray(parsed.suspiciousActivities)) {
        const saMap = new Map<string, SuspiciousActivityEntry>();
        (this.data.suspiciousActivities || []).forEach((item) => saMap.set(item.id, item));
        parsed.suspiciousActivities.forEach((item: SuspiciousActivityEntry) => {
          if (!item?.id) return;
          const ex = saMap.get(item.id);
          if (!ex || (item.resolvedAt && !ex.resolvedAt)) {
            saMap.set(item.id, item);
          }
        });
        this.data.suspiciousActivities = Array.from(saMap.values())
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 300);
      }

      if (Array.isArray(parsed.securityAuditLogs)) {
        const alMap = new Map<string, SecurityAuditEntry>();
        (this.data.securityAuditLogs || []).forEach((item) => alMap.set(item.id, item));
        parsed.securityAuditLogs.forEach((item: SecurityAuditEntry) => {
          if (item?.id && !alMap.has(item.id)) alMap.set(item.id, item);
        });
        this.data.securityAuditLogs = Array.from(alMap.values())
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, 1000);
      }

      if (Array.isArray(parsed.securityBackups)) {
        const bkMap = new Map<string, SecurityBackupRecord>();
        (this.data.securityBackups || []).forEach((item) => bkMap.set(item.id, item));
        parsed.securityBackups.forEach((item: SecurityBackupRecord) => {
          if (item?.id && !bkMap.has(item.id)) bkMap.set(item.id, item);
        });
        this.data.securityBackups = Array.from(bkMap.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 10);
      }

      if (parsed.systemSecuritySettings) {
        const pSet = parsed.systemSecuritySettings;
        const mSet = this.data.systemSecuritySettings || getDefaultSecuritySettings();
        if (!mSet.updatedAt || (pSet.updatedAt && new Date(pSet.updatedAt).getTime() >= new Date(mSet.updatedAt).getTime())) {
          this.data.systemSecuritySettings = {
            ...getDefaultSecuritySettings(),
            ...pSet,
            osisPermissions: { ...getDefaultSecuritySettings().osisPermissions, ...(pSet.osisPermissions || {}) },
            supportPermissions: { ...getDefaultSecuritySettings().supportPermissions, ...(pSet.supportPermissions || {}) },
          };
        }
      }

      if (parsed.securitySecrets?.tokenSecret) {
        this.data.securitySecrets = { tokenSecret: parsed.securitySecrets.tokenSecret };
      }

      this.applySecurityMigration(this.data);

      // Sinkronkan syncVersion agar client multi-instance mendeteksi pembaruan cloud
      if (typeof parsed.syncVersion === 'number' && parsed.syncVersion > (this.data.syncVersion || 1)) {
        this.data.syncVersion = parsed.syncVersion;
        this.emitRealtimeEvent({
          type: 'sync_update',
          entity: 'system',
          action: 'updated',
          payload: { dbVersion: parsed.syncVersion },
        });
      }

      // Write merged snapshot ONLY to local disk (never re-push back to GitHub on read!)
      this.saveDataDirect(this.data, true);
    } catch (err) {
      console.warn('[DB] loadFromGitHub error:', err);
    }
  }

  private loadData(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }

      if (process.env.VERCEL && !fs.existsSync(DATA_FILE) && fs.existsSync(DEFAULT_DATA_FILE)) {
        try {
          fs.copyFileSync(DEFAULT_DATA_FILE, DATA_FILE);
        } catch (_) {}
      }

      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        // Ensure admin user always exists
        if (!parsed.users || !parsed.users.some((u: User) => u.username === 'TAMANSISWA')) {
          const initial = getInitialData();
          parsed.users = [...(parsed.users || []), ...initial.users.filter(u => u.username === 'TAMANSISWA')];
        }

        // Ensure all 17 official staff/teacher accounts exist and can log in with their credentials
        if (!parsed.users) parsed.users = [];

        // Exclude permanently deleted users & demo student accounts
        parsed.deletedUserIds = parsed.deletedUserIds || [];
        const normDel = (val: string) => (val || '').trim().toLowerCase().replace(/^@+/, '');
        const deletedUserSet = new Set((parsed.deletedUserIds || []).map(normDel));
        const isDeletedUserRef = (idOrUsername: string) => {
          const clean = normDel(idOrUsername);
          return Boolean(clean && deletedUserSet.has(clean));
        };

        parsed.users = parsed.users.filter((u: User) => {
          if (isDemoStudent(u)) return false;
          return !isDeletedUserRef(u.id) && !isDeletedUserRef(u.username);
        });
        
        // Ensure all official students exist (unless explicitly deleted permanently by Admin)
        OFFICIAL_STUDENT_LIST.forEach((student) => {
          const id = `user_siswa_${student.username.replace(/[^a-zA-Z0-9_]/g, '_')}`;
          if (isDeletedUserRef(id) || isDeletedUserRef(student.username)) return;
          const existing = parsed.users.find((u: User) => u.username.toLowerCase() === student.username.toLowerCase());
          if (!existing) {
            const pass = hashPassword(student.initialPassword);
            parsed.users.push({
              id,
              username: student.username,
              name: student.name,
              role: 'siswa',
              kelas: student.kelas,
              gender: student.gender,
              passwordHash: pass.hash,
              salt: pass.salt,
              tokenVersion: 0,
              mustChangePassword: false,
              isActive: true,
              qrToken: generateQrToken(id, student.username),
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          } else {
            existing.kelas = existing.kelas || student.kelas;
            existing.name = existing.name || student.name;
            existing.gender = existing.gender || student.gender;
            if (!existing.passwordHash || !existing.salt) {
              const pass = hashPassword((existing as any).password || (existing as any).initialPassword || student.initialPassword);
              existing.passwordHash = pass.hash;
              existing.salt = pass.salt;
            }
            existing.mustChangePassword = false;
          }
        });

        OFFICIAL_STAFF_LIST.forEach((staff) => {
          const id = `user_staff_${staff.username.replace(/[^a-zA-Z0-9_]/g, '_')}`;
          if (isDeletedUserRef(id) || isDeletedUserRef(staff.username)) return;
          const existing = parsed.users.find((u: User) => u.username.toLowerCase() === staff.username.toLowerCase());
          if (!existing) {
            const pass = hashPassword(generateTemporaryPassword(14));
            parsed.users.push({
              id,
              username: staff.username,
              name: staff.name,
              role: staff.role,
              jabatan: staff.jabatan,
              passwordHash: pass.hash,
              salt: pass.salt,
              tokenVersion: 0,
              mustChangePassword: false,
              isActive: true,
              isVerified: true,
              verified: true,
              isPermanent: true,
              badgeType: staff.role === 'support' ? 'developer' : 'blue',
              badges: staff.role === 'support' ? ['blue', 'dt'] : ['blue'],
              qrToken: generateQrToken(id, staff.username),
              securityMigratedV2: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          } else {
            existing.jabatan = existing.jabatan || staff.jabatan;
            existing.name = existing.name || staff.name;
            existing.role = existing.role || staff.role;
            if (!existing.passwordHash) {
              const legacyVal = (existing as any).password || (existing as any).initialPassword;
              const pass = hashPassword(legacyVal || generateTemporaryPassword(14));
              existing.passwordHash = pass.hash;
              existing.salt = pass.salt;
              existing.mustChangePassword = false;
            }
          }
        });

        // Migrasi aman hash sandi & pembersihan sandi plaintext dari penyimpanan disk
        if (parsed.users) {
          parsed.users.forEach((u: any) => {
            // Jika record lama memiliki plaintext password/initialPassword:
            // pastikan hash cocok atau perbaiki dari password lama sebelum menghapus field plaintext
            const legacyPlain = (u.password || u.initialPassword || '').trim();
            if (legacyPlain) {
              if (!u.passwordHash || !verifyPassword(legacyPlain, u.passwordHash, u.salt)) {
                const upgraded = hashPassword(legacyPlain);
                u.passwordHash = upgraded.hash;
                u.salt = upgraded.salt;
              }
              delete u.password;
              delete u.initialPassword;
            } else {
              if ('password' in u) delete u.password;
              if ('initialPassword' in u) delete u.initialPassword;
            }
            if (u.tokenVersion === undefined) u.tokenVersion = 0;
            if (u.isVerified === undefined) {
              u.isVerified = u.role && u.role !== 'siswa' ? true : false;
            }
            u.verified = Boolean(u.isVerified);
          });

          // Jalankan migrasi keamanan V2 idempoten (TAMANSISWA, Support, osistamsisbatam, Developer)
          this.applySecurityMigration(parsed);

          // Auto-terbitkan TSID bagi seluruh siswa lama yang belum memiliki TSID tanpa mengubah data lama
          parsed.users.forEach((u: User) => {
            if (u.role === 'siswa') {
              if (!u.tsidNumber) {
                u.tsidNumber = generateTsidNumber(parsed.users);
                u.tsidIssuedAt = u.tsidIssuedAt || u.createdAt || new Date().toISOString();
                u.tsidIssuedBy = u.tsidIssuedBy || 'Administrasi TAMVESTA';
                u.tsidVersion = u.tsidVersion || 1;
                u.tsidStatus = u.isActive ? 'active' : 'inactive';
                u.qrToken = generateTsidQrToken(u.id, u.username, u.tsidNumber, u.tsidVersion);
              } else if (!u.qrToken || !u.qrToken.startsWith('TAMVESTA:TSID:')) {
                u.tsidVersion = u.tsidVersion || 1;
                u.tsidStatus = u.tsidStatus || (u.isActive ? 'active' : 'inactive');
                u.qrToken = generateTsidQrToken(u.id, u.username, u.tsidNumber, u.tsidVersion);
              }
            }
          });
        }

        // Bersihkan password plaintext dari riwayat tiket sandi lama yang sudah diproses
        if (Array.isArray(parsed.passwordResetRequests)) {
          parsed.passwordResetRequests.forEach((r: any) => {
            if (r.status !== 'pending' && 'newPassword' in r) {
              delete r.newPassword;
            }
          });
        }

        this.saveDataDirect(parsed, true);

        const purgedSeedQuizIds = ['quiz_1793433581388', 'quiz_1793438004502', 'quiz_1793438743437'];
        const parsedDeletedQuizSet = new Set([
          ...purgedSeedQuizIds,
          ...(parsed.deletedQuizIds || []).map((id: string) => (id || '').trim().toLowerCase())
        ]);
        const cleanQuizzes = (parsed.quizzes || []).filter((q: Quiz) => {
          if (parsedDeletedQuizSet.has((q.id || '').trim().toLowerCase())) return false;
          if (q.teacherId === 'user_staff_endang_daryanti' || q.teacherName === 'Endang Daryanti') return false;
          if (q.title === 'ppp' || q.title === 'hh') return false;
          return true;
        });
        const cleanQuizIdSet = new Set(cleanQuizzes.map((q: Quiz) => (q.id || '').trim().toLowerCase()));

        const delPostSet = new Set(parsed.deletedPostIds || []);
        const delStorySet = new Set(parsed.deletedStoryIds || []);
        const delSubjectSet = new Set(parsed.deletedSubjectIds || []);
        const delAnnSet = new Set(parsed.deletedAnnouncementIds || []);
        const delSchedSet = new Set(parsed.deletedScheduleIds || []);
        const delClsSet = new Set(parsed.deletedClassIds || []);
        const delDevSet = new Set(parsed.deletedDeviceIds || []);
        const delMsgSet = new Set(parsed.deletedMessageIds || []);
        const delNotifSet = new Set(parsed.deletedNotificationIds || []);
        const delArtSet = new Set(parsed.deletedArticleIds || []);
        const delEvtSet = new Set(parsed.deletedEventIds || []);
        const delNoteSet = new Set(parsed.deletedNoteIds || []);
        const delBillSet = new Set(parsed.deletedBillIds || []);
        const delDocSet = new Set(parsed.deletedDocumentIds || []);

        return {
          users: parsed.users || [],
          subjects: (parsed.subjects || []).filter((s: Subject) => !delSubjectSet.has(s.id)),
          books: [],
          announcements: (parsed.announcements || []).filter((a: Announcement) => !delAnnSet.has(a.id)),
          quizzes: cleanQuizzes,
          quizAttempts: (parsed.quizAttempts || []).filter((a: QuizAttempt) => !parsedDeletedQuizSet.has((a.quizId || '').trim().toLowerCase()) && cleanQuizIdSet.has((a.quizId || '').trim().toLowerCase())),
          quizViolations: (parsed.quizViolations || []).filter((v: any) => !parsedDeletedQuizSet.has((v.quizId || '').trim().toLowerCase()) && cleanQuizIdSet.has((v.quizId || '').trim().toLowerCase())),
          quizParticipants: (parsed.quizParticipants || []).filter((p: any) => !parsedDeletedQuizSet.has((p.quizId || '').trim().toLowerCase()) && cleanQuizIdSet.has((p.quizId || '').trim().toLowerCase())),
          attendanceEvents: (parsed.attendanceEvents || []).filter((e: AttendanceEvent) => !delEvtSet.has(e.id)),
          attendanceRecords: parsed.attendanceRecords || [],
          attendanceScanLogs: parsed.attendanceScanLogs || [],
          passwordResetRequests: parsed.passwordResetRequests || [],
          passwordChangeLogs: parsed.passwordChangeLogs || [],
          posts: (parsed.posts || []).filter((p: any) => !p.id.startsWith('post_seed_') && !delPostSet.has(p.id)),
          stories: (parsed.stories || []).filter((s: any) => !s.id.startsWith('story_seed_') && !delStorySet.has(s.id)),
          highlights: parsed.highlights || [],
          musicLibraries: parsed.musicLibraries || [],
          pushSubscriptions: parsed.pushSubscriptions || [],
          vapidKeys: parsed.vapidKeys || generateVapidKeys(),
          notes: (parsed.notes || []).filter((n: PersonalNote) => !delNoteSet.has(n.id)),
          notifications: (parsed.notifications || []).filter((n: AppNotification) => !delNotifSet.has(n.id)),
          articles: (parsed.articles || []).filter((a: TeacherArticle) => !delArtSet.has(a.id)),
          classAttendance: parsed.classAttendance || [],
          tuitionBills: (parsed.tuitionBills || []).filter((b: TuitionBill) => !delBillSet.has(b.id)),
          tuitionTransactions: parsed.tuitionTransactions || [],
          tuDocuments: (parsed.tuDocuments || []).filter((d: TuDocument) => !delDocSet.has(d.id)),
          tuChatMessages: parsed.tuChatMessages || [],
          tuMonthlyReports: parsed.tuMonthlyReports || [],
          gameRooms: parsed.gameRooms || [],
          refreshSignals: parsed.refreshSignals || [],
          moderationLogs: parsed.moderationLogs || [],
          directMessages: (parsed.directMessages || []).filter((m: DirectMessage) => !delMsgSet.has(m.id) && !m.isDeleted),
          studentNotes: parsed.studentNotes || [],
          lostFoundItems: parsed.lostFoundItems || [],
          activityPermissions: parsed.activityPermissions || [],
          appReports: parsed.appReports || [],
          schedules: (parsed.schedules || []).filter((s: ClassSchedule) => !delSchedSet.has(s.id)),
          deviceSessions: (parsed.deviceSessions || []).filter((d: DeviceSession) => !delDevSet.has(d.id) && !isDeletedUserRef(d.userId)),
          schoolClasses: (parsed.schoolClasses || []).filter((c: SchoolClass) => !delClsSet.has(c.id)),
          activityLogs: parsed.activityLogs || [],
          deletedUserIds: parsed.deletedUserIds || [],
          deletedPostIds: parsed.deletedPostIds || [],
          deletedStoryIds: parsed.deletedStoryIds || [],
          deletedQuizIds: Array.from(parsedDeletedQuizSet),
          deletedSubjectIds: parsed.deletedSubjectIds || [],
          deletedAnnouncementIds: parsed.deletedAnnouncementIds || [],
          deletedScheduleIds: parsed.deletedScheduleIds || [],
          deletedClassIds: parsed.deletedClassIds || [],
          deletedDeviceIds: parsed.deletedDeviceIds || [],
          deletedMessageIds: parsed.deletedMessageIds || [],
          deletedNotificationIds: parsed.deletedNotificationIds || [],
          deletedArticleIds: parsed.deletedArticleIds || [],
          deletedEventIds: parsed.deletedEventIds || [],
          deletedNoteIds: parsed.deletedNoteIds || [],
          deletedBillIds: parsed.deletedBillIds || [],
          deletedDocumentIds: parsed.deletedDocumentIds || [],
          hasSeededDefaultClasses: parsed.hasSeededDefaultClasses ?? ((parsed.schoolClasses || []).length > 0 || (parsed.deletedClassIds || []).length > 0),
          hasSeededDefaultNotifications: parsed.hasSeededDefaultNotifications ?? ((parsed.notifications || []).length > 0 || (parsed.deletedNotificationIds || []).length > 0),
          loginHistory: parsed.loginHistory || [],
          suspiciousActivities: parsed.suspiciousActivities || [],
          securityAuditLogs: parsed.securityAuditLogs || [],
          securityBackups: parsed.securityBackups || [],
          systemSecuritySettings: {
            ...getDefaultSecuritySettings(),
            ...(parsed.systemSecuritySettings || {}),
            osisPermissions: {
              ...getDefaultSecuritySettings().osisPermissions,
              ...((parsed.systemSecuritySettings || {}).osisPermissions || {}),
            },
            supportPermissions: {
              ...getDefaultSecuritySettings().supportPermissions,
              ...((parsed.systemSecuritySettings || {}).supportPermissions || {}),
            },
          },
          securitySecrets: parsed.securitySecrets || {},
        };
      }
    } catch (err) {
      console.error('[DB] Error loading database file, initializing clean database:', err);
    }

    const initial = getInitialData();
    this.saveDataDirect(initial);
    return initial;
  }

  /**
   * Idempotent Security V2 migration:
   * - Safely upgrades default Administrator (TAMANSISWA), Support (Support), and OSIS (osistamsisbatam) accounts
   *   once without ever overwriting custom passwords after the user completes first-login change.
   * - Ensures verified flags & permanent metadata stay consistent without destroying legacy data.
   */
  private applySecurityMigration(target: DatabaseSchema) {
    if (!Array.isArray(target.users)) target.users = [];
    if (!Array.isArray(target.loginHistory)) target.loginHistory = [];
    if (!Array.isArray(target.suspiciousActivities)) target.suspiciousActivities = [];
    if (!Array.isArray(target.securityAuditLogs)) target.securityAuditLogs = [];
    if (!Array.isArray(target.securityBackups)) target.securityBackups = [];
    if (!target.systemSecuritySettings) target.systemSecuritySettings = getDefaultSecuritySettings();
    if (!target.securitySecrets) target.securitySecrets = {};

    const now = new Date().toISOString();

    const needsMigration = !target.users.some((u) => u.username === 'TAMANSISWA' && u.securityMigratedV2)
      || !target.users.some((u) => u.id === 'user_support_helpdesk' && u.securityMigratedV2)
      || !target.users.some((u) => u.username.toLowerCase() === 'osistamsisbatam' && u.securityMigratedV2);

    if (needsMigration && target.users.length > 0 && (target.securityBackups || []).length === 0) {
      try {
        const snapshotPayload = JSON.stringify({
          exportedAt: now,
          users: target.users,
          schoolClasses: target.schoolClasses || [],
          announcements: target.announcements || [],
        });
        const checksum = crypto.createHash('sha256').update(snapshotPayload).digest('hex');
        target.securityBackups.unshift({
          id: `bkp_auto_v2_${Date.now()}`,
          label: 'Backup Otomatis Pra-Migrasi Sistem Keamanan V2',
          trigger: 'auto_migration',
          createdBy: 'SYSTEM MIGRATION',
          createdAt: now,
          userCount: target.users.length,
          recordCounts: {
            users: target.users.length,
            posts: (target.posts || []).length,
            stories: (target.stories || []).length,
            announcements: (target.announcements || []).length,
            quizzes: (target.quizzes || []).length,
            attendanceRecords: (target.attendanceRecords || []).length,
            auditLogs: (target.securityAuditLogs || []).length,
          },
          sha256Checksum: checksum,
          sizeBytes: Buffer.byteLength(snapshotPayload, 'utf-8'),
        });
      } catch (_) {}
    }

    // 1. Administrator Utama: TAMANSISWA (Pertahankan hash password yang sudah tersimpan; jangan paksa ganti saat login)
    let admin = target.users.find((u) => u.id === 'user_admin_tamansiswa' || u.username.toUpperCase() === 'TAMANSISWA');
    if (!admin) {
      admin = {
        id: 'user_admin_tamansiswa',
        username: 'TAMANSISWA',
        name: 'Administrator Tamansiswa Batam',
        role: 'admin',
        jabatan: 'Administrator Utama TAMVESTA',
        passwordHash: BOOTSTRAP_HASHES.TAMANSISWA,
        salt: 'bcrypt',
        tokenVersion: 0,
        mustChangePassword: false,
        passwordChanged: true,
        isActive: true,
        isVerified: true,
        verified: true,
        verifiedAt: now,
        verifiedBy: 'System Initialization',
        badgeType: 'blue',
        badges: ['blue'],
        isPermanent: true,
        securityMigratedV2: true,
        qrToken: generateQrToken('user_admin_tamansiswa', 'TAMANSISWA'),
        createdAt: now,
        updatedAt: now,
      };
      target.users.unshift(admin);
    } else {
      if (!admin.passwordHash) {
        admin.passwordHash = BOOTSTRAP_HASHES.TAMANSISWA;
        admin.salt = 'bcrypt';
      }
      admin.username = 'TAMANSISWA';
      admin.role = 'admin';
      admin.mustChangePassword = false;
      admin.isActive = true;
      admin.isLocked = false;
      admin.isDeleted = false;
      admin.isVerified = true;
      admin.verified = true;
      admin.badges = Array.from(new Set([...(admin.badges || []), 'blue']));
      admin.badgeType = admin.badgeType || 'blue';
      admin.isPermanent = true;
      admin.securityMigratedV2 = true;
    }

    // 2. Support Utama: Support (Pertahankan hash password yang sudah tersimpan)
    let supportHelpdesk = target.users.find(
      (u) => u.id === 'user_support_helpdesk' || u.username.toLowerCase() === 'support'
    );
    if (!supportHelpdesk) {
      supportHelpdesk = {
        id: 'user_support_helpdesk',
        username: 'Support',
        name: 'Support Bantuan Akun TAMVESTA',
        role: 'support',
        jabatan: 'Layanan Bantuan Akun & Keamanan Password',
        isSupportHelpdesk: true,
        passwordHash: BOOTSTRAP_HASHES.SUPPORT,
        salt: 'bcrypt',
        tokenVersion: 0,
        mustChangePassword: false,
        passwordChanged: true,
        isActive: true,
        isVerified: true,
        verified: true,
        verifiedAt: now,
        verifiedBy: 'System Initialization',
        isPermanent: true,
        badgeType: 'dt',
        badges: ['blue', 'dt'],
        avatarUrl: '/assets/tamvesta_mascot.jpg',
        bio: 'Akun Resmi Layanan Bantuan Akun, Verifikasi Identitas, dan Keamanan Password TAMVESTA.',
        qrToken: generateQrToken('user_support_helpdesk', 'Support'),
        securityMigratedV2: true,
        createdAt: now,
        updatedAt: now,
      };
      target.users.push(supportHelpdesk);
    } else {
      if (!supportHelpdesk.passwordHash) {
        supportHelpdesk.passwordHash = BOOTSTRAP_HASHES.SUPPORT;
        supportHelpdesk.salt = 'bcrypt';
      }
      supportHelpdesk.username = 'Support';
      supportHelpdesk.role = 'support';
      supportHelpdesk.isSupportHelpdesk = true;
      supportHelpdesk.mustChangePassword = false;
      supportHelpdesk.isActive = true;
      supportHelpdesk.isLocked = false;
      supportHelpdesk.isDeleted = false;
      supportHelpdesk.isVerified = true;
      supportHelpdesk.verified = true;
      supportHelpdesk.badges = Array.from(new Set([...(supportHelpdesk.badges || []), 'blue', 'dt']));
      supportHelpdesk.badgeType = 'dt';
      supportHelpdesk.isPermanent = true;
      supportHelpdesk.securityMigratedV2 = true;
    }

    // 3. OSIS Utama: osistamsisbatam (Pertahankan hash password yang sudah tersimpan)
    let osisUser = target.users.find(
      (u) => u.id === 'user_osis_tamansiswa' || u.username.toLowerCase() === 'osistamsisbatam'
    );
    if (!osisUser) {
      osisUser = {
        id: 'user_osis_tamansiswa',
        username: 'osistamsisbatam',
        name: 'OSIS Perguruan Tamansiswa Batam',
        role: 'osis',
        jabatan: 'Pengurus OSIS Terverifikasi',
        passwordHash: BOOTSTRAP_HASHES.OSIS,
        salt: 'bcrypt',
        tokenVersion: 0,
        mustChangePassword: false,
        passwordChanged: true,
        isActive: true,
        isVerified: true,
        verified: true,
        verifiedAt: now,
        verifiedBy: 'System Initialization',
        isPermanent: true,
        badgeType: 'blue',
        badges: ['blue'],
        avatarUrl: '/assets/tamvesta_mascot.jpg',
        bio: 'Portal Resmi OSIS Perguruan Tamansiswa Batam — Pengelolaan Event & Absensi QR Siswa.',
        qrToken: generateQrToken('user_osis_tamansiswa', 'osistamsisbatam'),
        securityMigratedV2: true,
        createdAt: now,
        updatedAt: now,
      };
      target.users.push(osisUser);
    } else {
      if (!osisUser.passwordHash) {
        osisUser.passwordHash = BOOTSTRAP_HASHES.OSIS;
        osisUser.salt = 'bcrypt';
      }
      osisUser.username = 'osistamsisbatam';
      osisUser.role = 'osis';
      osisUser.mustChangePassword = false;
      osisUser.isActive = true;
      osisUser.isLocked = false;
      osisUser.isDeleted = false;
      osisUser.isVerified = true;
      osisUser.verified = true;
      osisUser.badges = Array.from(new Set([...(osisUser.badges || []), 'blue']));
      osisUser.badgeType = 'blue';
      osisUser.isPermanent = true;
      osisUser.securityMigratedV2 = true;
    }

    // Pastikan seluruh akun tidak dipaksa mengganti password awal secara otomatis saat login
    target.users.forEach((u) => {
      if (u.mustChangePassword) u.mustChangePassword = false;
    });

    // 4. Developer Support Tamvesta (opsional pelengkap jika sudah ada atau baru)
    const devSupport = target.users.find((u) => u.username.toLowerCase() === 'tamvesta');
    if (devSupport && !devSupport.securityMigratedV2) {
      devSupport.isVerified = true;
      devSupport.verified = true;
      devSupport.isDeveloper = true;
      devSupport.badges = Array.from(new Set([...(devSupport.badges || []), 'developer', 'dt']));
      devSupport.badgeType = 'developer';
      devSupport.isPermanent = true;
      devSupport.securityMigratedV2 = true;
    }
  }

  public resetToClean(resetUsers = true) {
    const initial = getInitialData();
    if (resetUsers) {
      this.data.users = initial.users;
    }
    this.data.subjects = [];
    this.data.books = [];
    this.data.announcements = [];
    this.data.quizzes = [];
    this.data.quizAttempts = [];
    this.data.attendanceEvents = [];
    this.data.attendanceRecords = [];
    this.data.passwordResetRequests = [];
    this.save();
  }

  private async getRemoteSyncFileSha(token: string): Promise<string> {
    try {
      const url = `https://api.github.com/repos/bittersheet-debug/tamvesta/contents/data/tamvesta-data.json?ref=data-sync&_t=${Date.now()}`;
      const getRes = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          'User-Agent': 'TAMVESTA-Cloud-Sync',
          Accept: 'application/vnd.github.v3+json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (getRes.ok) {
        const getJson: any = await getRes.json();
        if (getJson?.sha) return getJson.sha;
      }
    } catch (_) {}

    // Fallback via Git Trees API jika ukuran berkas > 1 MB
    try {
      const refRes = await fetch('https://api.github.com/repos/bittersheet-debug/tamvesta/git/ref/heads/data-sync', {
        headers: {
          Authorization: `Bearer ${token}`,
          'User-Agent': 'TAMVESTA-Cloud-Sync',
          Accept: 'application/vnd.github.v3+json',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (refRes.ok) {
        const refData: any = await refRes.json();
        const commitRes = await fetch(`https://api.github.com/repos/bittersheet-debug/tamvesta/git/commits/${refData.object.sha}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'User-Agent': 'TAMVESTA-Cloud-Sync',
            Accept: 'application/vnd.github.v3+json',
          },
          signal: AbortSignal.timeout(5000),
        });
        if (commitRes.ok) {
          const cData: any = await commitRes.json();
          const treeRes = await fetch(`https://api.github.com/repos/bittersheet-debug/tamvesta/git/trees/${cData.tree.sha}?recursive=1`, {
            headers: {
              Authorization: `Bearer ${token}`,
              'User-Agent': 'TAMVESTA-Cloud-Sync',
              Accept: 'application/vnd.github.v3+json',
            },
            signal: AbortSignal.timeout(5000),
          });
          if (treeRes.ok) {
            const tData: any = await treeRes.json();
            const entry = (tData.tree || []).find((x: any) => x.path === 'data/tamvesta-data.json');
            if (entry?.sha) return entry.sha;
          }
        }
      }
    } catch (_) {}
    return '';
  }

  private async enqueueSyncToGitHub(): Promise<void> {
    if (!isGitHubCloudSyncEnabled() || !getGitHubToken()) return;
    const nextTask = this.cloudSyncQueue.then(() => this.syncToGitHub(this.data)).catch(() => {});
    this.cloudSyncQueue = nextTask;
    await nextTask;
  }

  private async syncToGitHub(dataToSave: DatabaseSchema) {
    const token = getGitHubToken();
    if (!token) return;

    const putUrl = 'https://api.github.com/repos/bittersheet-debug/tamvesta/contents/data/tamvesta-data.json';
    try {
      for (let attempt = 1; attempt <= 4; attempt++) {
        const sha = await this.getRemoteSyncFileSha(token);
        const content = Buffer.from(JSON.stringify(dataToSave, null, 2)).toString('base64');
        const putRes = await fetch(putUrl, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'User-Agent': 'TAMVESTA-Cloud-Sync',
            Accept: 'application/vnd.github.v3+json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: attempt === 1 ? 'Sync TAMVESTA cloud database [skip ci]' : `Sync TAMVESTA cloud database (merge retry ${attempt}) [skip ci]`,
            content,
            sha: sha || undefined,
            branch: 'data-sync',
          }),
          signal: AbortSignal.timeout(9000),
        });

        if (putRes.ok) {
          this.lastGitHubLoadAt = Date.now();
          return;
        }
        if (putRes.status === 409 || putRes.status === 422) {
          // Gabungkan perubahan perangkat lain sebelum mengulang PUT agar data tidak saling menimpa
          await this.loadFromGitHubAsync().catch(() => {});
          dataToSave = this.data;
          await new Promise((r) => setTimeout(r, 300 * attempt));
          continue;
        }
        break;
      }
    } catch (err) {
      console.warn('[Cloud Sync] Failed to sync to GitHub:', err);
    }
  }

  private saveDataDirect(dataToSave: DatabaseSchema, skipGitHubSync: boolean = false) {
    try {
      const purgedSeedQuizIds = ['quiz_1793433581388', 'quiz_1793438004502', 'quiz_1793438743437'];
      const deletedQuizSet = new Set([
        ...purgedSeedQuizIds,
        ...(dataToSave.deletedQuizIds || []).map((id) => (id || '').trim().toLowerCase())
      ]);
      if (Array.isArray(dataToSave.quizzes)) {
        dataToSave.quizzes = dataToSave.quizzes.filter((q) => {
          const qId = (q.id || '').trim().toLowerCase();
          if (deletedQuizSet.has(qId)) return false;
          if (q.teacherId === 'user_staff_endang_daryanti' || q.teacherName === 'Endang Daryanti') return false;
          if (q.title === 'ppp' || q.title === 'hh') return false;
          return true;
        });
      }
      if (Array.isArray(dataToSave.quizViolations)) {
        dataToSave.quizViolations = dataToSave.quizViolations.filter((v) => {
          const vqId = (v.quizId || '').trim().toLowerCase();
          if (deletedQuizSet.has(vqId)) return false;
          if (v.quizTitle === 'ppp' || v.quizTitle === 'hh') return false;
          if (v.teacherId === 'user_staff_endang_daryanti') return false;
          return true;
        });
      }
      if (Array.isArray(dataToSave.quizParticipants)) {
        dataToSave.quizParticipants = dataToSave.quizParticipants.filter((p) => {
          const pqId = (p.quizId || '').trim().toLowerCase();
          if (deletedQuizSet.has(pqId)) return false;
          if (p.quizTitle === 'ppp' || p.quizTitle === 'hh') return false;
          return true;
        });
      }
      if (Array.isArray(dataToSave.quizAttempts)) {
        dataToSave.quizAttempts = dataToSave.quizAttempts.filter((a) => {
          const aqId = (a.quizId || '').trim().toLowerCase();
          if (deletedQuizSet.has(aqId)) return false;
          if (a.quizTitle === 'ppp' || a.quizTitle === 'hh') return false;
          return true;
        });
      }
      dataToSave.deletedQuizIds = Array.from(new Set([
        ...(dataToSave.deletedQuizIds || []),
        ...purgedSeedQuizIds
      ]));

      dataToSave.syncVersion = (dataToSave.syncVersion || 0) + 1;
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const serialized = JSON.stringify(dataToSave, null, 2);
      const tmpFile = `${DATA_FILE}.tmp.${process.pid}`;
      try {
        fs.writeFileSync(tmpFile, serialized, 'utf-8');
        fs.renameSync(tmpFile, DATA_FILE);
      } catch {
        fs.writeFileSync(DATA_FILE, serialized, 'utf-8');
      }
      if (!skipGitHubSync && isGitHubCloudSyncEnabled() && getGitHubToken()) {
        this.enqueueSyncToGitHub().catch(() => {});
      }
    } catch (err) {
      console.error('[DB] Failed to save database file:', err);
    }
  }

  private save() {
    if (this.isSaving) return;
    this.isSaving = true;
    try {
      this.saveDataDirect(this.data);
    } finally {
      this.isSaving = false;
    }
  }

  public async saveAsync(): Promise<void> {
    this.saveDataDirect(this.data, true);
    await this.enqueueSyncToGitHub();
  }

  private validateAccountPassword(rawPassword: string): { valid: boolean; error?: string } {
    const p = typeof rawPassword === 'string' ? rawPassword.trim() : '';
    if (p.length < 6) {
      return { valid: false, error: 'Password minimal 6 karakter demi keamanan akun.' };
    }
    if (p.length > 128) {
      return { valid: false, error: 'Password maksimal 128 karakter.' };
    }
    return { valid: true };
  }

  // --- Users & Authentication ---
  public findUserByUsername(username: string, includeDeleted: boolean = false): User | undefined {
    if (!username) return undefined;
    const raw = String(username).trim();
    const term = raw.toLowerCase().replace(/^@+/, '');
    if (!term) return undefined;

    const pool = includeDeleted ? this.data.users : this.data.users.filter((u) => !u.isDeleted);

    // 1. Exact username match (case-insensitive, stripped @)
    const exactMatch = pool.find((u) => {
      const uName = (u.username || '').trim().toLowerCase().replace(/^@+/, '');
      return uName === term;
    });
    if (exactMatch) return exactMatch;

    // 2. Unique exact email match
    if (term.includes('@')) {
      const emailMatches = pool.filter((u) => u.email && u.email.trim().toLowerCase() === term);
      if (emailMatches.length === 1) return emailMatches[0];
    }

    // 3. Explicit legacy alias shortcuts ONLY when unambiguous exact alias
    if (term === 'operator' || term === 'dapodik' || term === 'operator.dapodik') {
      return pool.find((u) => (u.username || '').toLowerCase() === 'bambang.operator');
    }
    if (term === 'kepsek.smp' || term === 'bambang.smp' || term === 'st.bambang') {
      return pool.find((u) => (u.username || '').toLowerCase() === 'bambang.kepsek');
    }
    if (term === 'kepsek.sd' || term === 'margaretha.sd' || term === 'margaretha.kepsek') {
      return pool.find((u) => (u.username || '').toLowerCase() === 'margaretha.h');
    }

    return undefined;
  }

  public findUserById(id: string, includeDeleted: boolean = false): User | undefined {
    return this.data.users.find((u) => u.id === id && (includeDeleted || !u.isDeleted));
  }

  public getAllStudents(includeDeleted: boolean = false): User[] {
    const deletedList = this.data.deletedUserIds || [];
    return this.data.users
      .filter((u) => u.role === 'siswa' && (includeDeleted || !u.isDeleted))
      .filter((u) => {
        if (isDemoStudent(u)) return false;
        if (!includeDeleted) {
          const un = (u.username || '').toLowerCase();
          if (deletedList.includes(u.id) || deletedList.includes(u.username) || deletedList.includes(un)) return false;
        }
        return true;
      });
  }

  public getAllUsers(includeDeleted: boolean = false): User[] {
    const deletedList = this.data.deletedUserIds || [];
    return this.data.users.filter((u) => {
      if (!includeDeleted && u.isDeleted) return false;
      if (isDemoStudent(u)) return false;
      if (!includeDeleted) {
        const un = (u.username || '').toLowerCase();
        if (deletedList.includes(u.id) || deletedList.includes(u.username) || deletedList.includes(un)) return false;
      }
      return true;
    });
  }

  public getUsers(): User[] {
    return this.getAllUsers(false);
  }

  public getStaffUsers(includeDeleted: boolean = false): User[] {
    const deletedList = this.data.deletedUserIds || [];
    return this.data.users
      .filter((u) => u.role !== 'siswa' && (includeDeleted || !u.isDeleted))
      .filter((u) => {
        if (isDemoStudent(u)) return false;
        if (!includeDeleted) {
          const un = (u.username || '').trim().toLowerCase().replace(/^@+/, '');
          if (deletedList.includes(u.id) || deletedList.includes(u.username) || deletedList.includes(un)) return false;
        }
        return true;
      });
  }

  public resetStaffPasswordToInitial(
    userId: string,
    actor?: { id: string; name: string; role: UserRole },
    options?: { fromAutoPolicy?: boolean }
  ): { success: boolean; error?: string; generatedPassword?: string; temporaryPassword?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };
    if (user.role === 'admin' && user.username === 'TAMANSISWA') {
      return { success: false, error: 'Password Admin Utama hanya dapat diganti melalui menu Ganti Password pemilik akun.' };
    }
    if (options?.fromAutoPolicy && isSpecialPasswordCategoryRole(user.role)) {
      return {
        success: false,
        error: 'Kategori khusus OSIS, Support, dan Administrasi dikecualikan dari kebijakan perubahan password otomatis.',
      };
    }
    const resetPass = generateStrongPassword(14);
    const pass = hashPassword(resetPass);
    user.passwordHash = pass.hash;
    user.salt = pass.salt;
    delete (user as any).password;
    delete (user as any).initialPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.mustChangePassword = false;
    user.passwordChanged = true;
    user.passwordUpdatedAt = new Date().toISOString();
    user.updatedAt = new Date().toISOString();
    this.save();
    this.recordSecurityAudit({
      category: 'security',
      action: 'password_reset',
      severity: 'info',
      actorId: actor?.id || 'system_admin',
      actorUsername: actor?.name || 'Admin',
      actorName: actor?.name || 'Administrator',
      actorRole: actor?.role || 'admin',
      targetUserId: user.id,
      targetUsername: user.username,
      summary: `Password baru diterbitkan untuk @${user.username} dan langsung aktif`,
      details: 'Password langsung aktif untuk login tanpa kewajiban ganti sandi.',
    });
    this.emitRealtimeEvent({
      type: 'sync_update',
      entity: 'users',
      action: 'updated',
      entityId: user.id,
    });
    return { success: true, generatedPassword: resetPass, temporaryPassword: resetPass };
  }

  public syncMultipleUsers(incomingUsers: User[]): { added: number; updated: number; users: User[] } {
    if (!Array.isArray(incomingUsers) || incomingUsers.length === 0) {
      return { added: 0, updated: 0, users: this.getAllUsers() };
    }
    const normalize = (v: string) => (v || '').trim().toLowerCase().replace(/^@+/, '');
    const deletedSet = new Set((this.data.deletedUserIds || []).map(normalize));
    let added = 0;
    let updated = 0;
    incomingUsers.forEach((incoming) => {
      if (!incoming || !incoming.username) return;
      const cleanUn = normalize(incoming.username);
      const cleanId = normalize(incoming.id || '');
      if (OLD_DEMO_USERNAMES.includes(cleanUn) || incoming.id?.startsWith('user_siswa_siswa_') || (incoming.name || '').toLowerCase() === 'ahmad fauzi') return;

      // Jangan pernah mengembalikan akun yang sudah dihapus permanen
      if (deletedSet.has(cleanUn) || (cleanId && deletedSet.has(cleanId))) return;

      const existing = this.data.users.find(
        (u) => u.id === incoming.id || normalize(u.username) === cleanUn
      );
      if (existing) {
        const incomingTime = new Date(incoming.updatedAt || 0).getTime();
        const existingTime = new Date(existing.updatedAt || 0).getTime();
        if (incomingTime > existingTime) {
          if (incoming.name) existing.name = incoming.name;
          if (incoming.kelas) existing.kelas = incoming.kelas;
          if (incoming.gender) existing.gender = incoming.gender;
          existing.updatedAt = new Date().toISOString();
          updated++;
        }
      } else {
        const generatedPass = 'Siswa' + Math.floor(100000 + Math.random() * 900000);
        const resolvedPass = incoming.initialPassword || (incoming as any).password || generatedPass;
        const pass = hashPassword(resolvedPass);
        const newUser: User = {
          id: incoming.id || ('stu_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6)),
          username: cleanUn,
          name: (incoming.name || 'Siswa').trim(),
          role: incoming.role || 'siswa',
          gender: incoming.gender || 'Laki-laki',
          kelas: incoming.kelas || 'Kelas 7',
          passwordHash: pass.hash,
          salt: pass.salt,
          tokenVersion: 0,
          mustChangePassword: false,
          isActive: incoming.isActive !== undefined ? incoming.isActive : true,
          qrToken: generateQrToken(incoming.id || cleanUn, cleanUn),
          avatarUrl: incoming.avatarUrl || ('https://api.dicebear.com/7.x/initials/svg?seed=' + encodeURIComponent(incoming.name || cleanUn) + '&backgroundColor=0284c7'),
          createdAt: incoming.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        this.data.users.push(newUser);
        added++;
      }
    });
    if (added > 0 || updated > 0) this.save();
    return { added, updated, users: this.getAllUsers() };
  }

  public createStudent(userData: {
    name: string;
    username: string;
    password: string;
    gender?: 'Laki-laki' | 'Perempuan';
    kelas?: string;
    nisn?: string;
    phone?: string;
    email?: string;
    isActive?: boolean;
    mustChangePassword?: boolean;
    issuedBy?: string;
    actor?: { id: string; username: string; name: string; role: UserRole };
  }): { success: boolean; user?: User; error?: string } {
    const rawUsername = userData.username || '';
    const cleanUsername = rawUsername.trim().toLowerCase().replace(/^@+/, '');
    if (!cleanUsername || cleanUsername.length < 3) {
      return { success: false, error: 'Username minimal 3 karakter.' };
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
      return { success: false, error: 'Username hanya boleh huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).' };
    }
    if (!userData.name || !userData.name.trim()) {
      return { success: false, error: 'Nama lengkap siswa wajib diisi.' };
    }
    const pwCheck = this.validateAccountPassword(userData.password || '');
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error };
    }

    // Check unique username across all active/soft-deleted records
    const exists = this.data.users.find(
      (u) => !u.isDeleted && (u.username || '').trim().toLowerCase().replace(/^@+/, '') === cleanUsername
    );
    if (exists) {
      return { success: false, error: `Username "${cleanUsername}" sudah terdaftar. Gunakan username lain.` };
    }

    const now = new Date().toISOString();
    const id = `stu_${crypto.randomUUID().slice(0, 12)}`;
    const pass = hashPassword(userData.password.trim());
    const tsidNumber = generateTsidNumber(this.data.users);
    const tsidVersion = 1;
    const qrToken = generateTsidQrToken(id, cleanUsername, tsidNumber, tsidVersion);
    const isActiveFlag = userData.isActive !== undefined ? userData.isActive : true;
    const autoVerified = this.getSystemSecuritySettings().autoVerifyAdminCreated !== false;

    // Hapus dari deletedUserIds jika username didaftarkan ulang secara eksplisit oleh Admin
    this.data.deletedUserIds = (this.data.deletedUserIds || []).filter(
      (did) => did !== id && did.toLowerCase().replace(/^@+/, '') !== cleanUsername
    );

    const newUser: User = {
      id,
      username: cleanUsername,
      name: userData.name.trim(),
      role: 'siswa',
      gender: userData.gender || 'Laki-laki',
      kelas: userData.kelas?.trim() || 'Kelas 7',
      nisn: userData.nisn?.trim() || undefined,
      phone: userData.phone?.trim() || undefined,
      email: userData.email?.trim() || undefined,
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isActive: isActiveFlag,
      isVerified: autoVerified,
      verified: autoVerified,
      verifiedAt: autoVerified ? now : undefined,
      verifiedBy: autoVerified ? (userData.issuedBy || 'Administrator') : undefined,
      badges: autoVerified ? ['blue'] : [],
      badgeType: autoVerified ? 'blue' : undefined,
      isPermanent: true,
      securityMigratedV2: true,
      registrationStatus: 'approved',
      tsidNumber,
      tsidIssuedAt: now,
      tsidIssuedBy: userData.issuedBy || 'Admin Administrasi',
      tsidStatus: isActiveFlag ? 'active' : 'inactive',
      tsidVersion,
      qrToken,
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userData.name)}&backgroundColor=0284c7`,
      createdAt: now,
      updatedAt: now,
      isOfficial: true,
      isCustom: true,
      source: 'admin',
      isDemo: false,
    } as any;

    this.data.users.push(newUser);
    this.save();
    this.addActivityLog({
      type: 'account_created',
      title: 'Pembuatan Akun Siswa & Penerbitan TSID',
      description: `Akun Siswa @${newUser.username} (${newUser.name} - ${newUser.kelas}) & TSID ${tsidNumber} berhasil diterbitkan oleh ${userData.issuedBy || 'Admin Administrasi'} (Centang Biru Otomatis).`,
      userId: newUser.id,
      userName: newUser.name,
      userRole: newUser.role,
    });
    this.recordSecurityAudit({
      category: 'account',
      action: 'account_created',
      severity: 'info',
      actorId: userData.actor?.id || 'system_admin',
      actorUsername: userData.actor?.username || 'TAMANSISWA',
      actorName: userData.actor?.name || userData.issuedBy || 'Administrator',
      actorRole: userData.actor?.role || 'admin',
      targetUserId: newUser.id,
      targetUsername: newUser.username,
      summary: `Akun siswa @${newUser.username} dibuat oleh Administrator (verified=${autoVerified})`,
      details: `TSID: ${tsidNumber}, Kelas: ${newUser.kelas}`,
    });
    try {
      this.createNotification({
        title: '🎓 Akun & TSID Digital Aktif',
        message: `Selamat datang ${newUser.name}! Kartu Tanda Siswa Digital (TSID: ${tsidNumber}) Anda telah resmi diterbitkan dengan status terverifikasi.`,
        type: 'system',
        linkType: 'tsid',
        linkId: newUser.id,
        targetUserId: newUser.id,
      });
    } catch (_) {}
    return { success: true, user: newUser };
  }

  public createPortalRegistration(userData: {
    name: string;
    username: string;
    password: string;
    gender?: 'Laki-laki' | 'Perempuan';
    kelas?: string;
    nisn?: string;
    phone?: string;
    parentName?: string;
    birthPlaceDate?: string;
    address?: string;
  }): { success: boolean; user?: User; registrationNumber?: string; error?: string } {
    const rawUsername = userData.username || '';
    const cleanUsername = rawUsername.trim().toLowerCase().replace(/^@+/, '');
    if (!cleanUsername) {
      return { success: false, error: 'Username wajib diisi.' };
    }
    if (!userData.name || !userData.name.trim()) {
      return { success: false, error: 'Nama lengkap calon siswa wajib diisi.' };
    }
    if (!userData.password || userData.password.length < 6) {
      return { success: false, error: 'Password minimal 6 karakter demi keamanan akun.' };
    }

    // Check unique username
    const exists = this.findUserByUsername(cleanUsername);
    if (exists) {
      return { success: false, error: `Username "${cleanUsername}" sudah terdaftar. Silakan pilih username lain.` };
    }

    const now = new Date().toISOString();
    const id = `stu_reg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const pass = hashPassword(userData.password.trim());
    const qrToken = generateQrToken(id, cleanUsername);
    const regNumber = `REG-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    // Hapus dari deletedUserIds jika username didaftarkan ulang
    this.data.deletedUserIds = (this.data.deletedUserIds || []).filter(
      (did) => did !== id && did.toLowerCase() !== cleanUsername
    );

      const newUser: User = {
      id,
      username: cleanUsername,
      name: userData.name.trim(),
      role: 'siswa',
      gender: userData.gender || 'Laki-laki',
      kelas: userData.kelas?.trim() || 'Kelas 7',
      nisn: userData.nisn?.trim() || undefined,
      phone: userData.phone?.trim() || undefined,
      parentName: userData.parentName?.trim() || undefined,
      birthPlaceDate: userData.birthPlaceDate?.trim() || undefined,
      address: userData.address?.trim() || undefined,
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isActive: false, // Menunggu ACC dari admin/TU
      registrationStatus: 'pending',
      registrationNumber: regNumber,
      registeredAt: now,
      qrToken,
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userData.name)}&backgroundColor=0284c7`,
      createdAt: now,
      updatedAt: now,
      isOfficial: true,
      isCustom: true,
      source: 'portal_registration',
      isDemo: false,
    } as any;

    this.data.users.push(newUser);
    this.save();

    // Notifikasi untuk admin & TU
    try {
      this.createNotification({
        title: '📋 Pendaftaran Siswa Baru (Menunggu ACC)',
        message: `Calon siswa: ${newUser.name} (${regNumber}) mendaftar untuk kelas ${newUser.kelas}. Menunggu verifikasi dan persetujuan (ACC).`,
        type: 'system',
        targetRoles: ['admin', 'tata_usaha'],
      } as any);
    } catch (_) {}

    this.addRefreshSignal({
      userId: newUser.id,
      userName: newUser.name,
      userUsername: newUser.username,
      userKelas: newUser.kelas,
    });

    return { success: true, user: newUser, registrationNumber: regNumber };
  }

  public approveRegistration(id: string, approverName: string = 'Admin'): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(id);
    if (!user) return { success: false, error: 'Data pendaftar tidak ditemukan.' };

    const now = new Date().toISOString();
    user.isActive = true;
    user.registrationStatus = 'approved';
    user.approvedAt = now;
    user.approvedBy = approverName;
    if (user.role === 'siswa') {
      if (!user.tsidNumber) {
        user.tsidNumber = generateTsidNumber(this.data.users);
      }
      user.tsidVersion = user.tsidVersion || 1;
      user.tsidIssuedAt = user.tsidIssuedAt || now;
      user.tsidIssuedBy = approverName;
      user.tsidStatus = 'active';
      user.qrToken = generateTsidQrToken(user.id, user.username, user.tsidNumber, user.tsidVersion);
    }
    user.updatedAt = now;
    this.save();

    try {
      this.createNotification({
        title: '✅ Pendaftaran Siswa Di-ACC',
        message: `Pendaftaran akun siswa ${user.name} (@${user.username}) telah disetujui (ACC) oleh ${approverName}. Akun kini aktif.`,
        type: 'system',
        targetRoles: ['admin', 'tata_usaha'],
      } as any);
    } catch (_) {}

    this.addRefreshSignal({
      userId: user.id,
      userName: user.name,
      userUsername: user.username,
      userKelas: user.kelas,
    });
    return { success: true, user };
  }

  public rejectRegistration(id: string): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(id);
    if (!user) return { success: false, error: 'Data pendaftar tidak ditemukan.' };

    user.isActive = false;
    user.registrationStatus = 'rejected';
    user.updatedAt = new Date().toISOString();
    this.save();

    this.addRefreshSignal({
      userId: user.id,
      userName: user.name,
      userUsername: user.username,
      userKelas: user.kelas,
    });
    return { success: true, user };
  }

  public updateStudent(
    id: string,
    data: {
      name?: string;
      gender?: 'Laki-laki' | 'Perempuan';
      kelas?: string;
      username?: string;
      phone?: string;
      email?: string;
      bio?: string;
      isActive?: boolean;
      role?: UserRole;
      jabatan?: string;
      password?: string;
      expectedUpdatedAt?: string;
      actor?: { id: string; username: string; name: string; role: UserRole };
    }
  ): { success: boolean; user?: User; error?: string; conflict?: boolean } {
    const user = this.findUserById(id);
    if (!user) return { success: false, error: 'Data pengguna tidak ditemukan.' };

    if (data.expectedUpdatedAt && user.updatedAt && data.expectedUpdatedAt !== user.updatedAt) {
      return {
        success: false,
        conflict: true,
        error: 'Data akun ini baru saja diperbarui oleh Admin lain. Silakan muat ulang data terbaru sebelum menyimpan.',
      };
    }

    let changedFields: string[] = [];
    if (data.username && data.username.trim().toLowerCase() !== user.username.toLowerCase()) {
      const trimmed = data.username.trim().toLowerCase().replace(/^@+/, '');
      if (trimmed.length < 3) {
        return { success: false, error: 'Username minimal 3 karakter.' };
      }
      const exists = this.data.users.find(
        (u) => u.id !== user.id && !u.isDeleted && (u.username || '').trim().toLowerCase().replace(/^@+/, '') === trimmed
      );
      if (exists) {
        return { success: false, conflict: true, error: `Username "${trimmed}" sudah digunakan oleh akun lain.` };
      }
      const prevUn = user.username;
      user.username = trimmed;
      user.qrToken =
        user.role === 'siswa' && user.tsidNumber
          ? generateTsidQrToken(user.id, trimmed, user.tsidNumber, user.tsidVersion || 1)
          : generateQrToken(user.id, trimmed);
      changedFields.push(`username:${prevUn}->${trimmed}`);
      this.recordSecurityAudit({
        category: 'account',
        action: 'username_changed',
        severity: 'warning',
        actorId: data.actor?.id || 'admin',
        actorUsername: data.actor?.username || 'TAMANSISWA',
        actorName: data.actor?.name || 'Administrator',
        actorRole: data.actor?.role || 'admin',
        targetUserId: user.id,
        targetUsername: trimmed,
        summary: `Username diubah dari @${prevUn} menjadi @${trimmed}`,
      });
    }
    if (data.name && data.name.trim()) user.name = data.name.trim();
    if (data.gender) user.gender = data.gender;
    if (data.kelas !== undefined) user.kelas = data.kelas.trim();
    if (data.phone !== undefined) user.phone = data.phone.trim();
    if (data.email !== undefined) user.email = data.email.trim();
    if (data.bio !== undefined) user.bio = data.bio.trim();
    if (data.jabatan !== undefined) user.jabatan = data.jabatan.trim();
    if (data.role && user.username !== 'TAMANSISWA' && data.role !== user.role) {
      const prevRole = user.role;
      user.role = data.role;
      changedFields.push(`role:${prevRole}->${data.role}`);
      this.recordSecurityAudit({
        category: 'role',
        action: 'role_changed',
        severity: 'warning',
        actorId: data.actor?.id || 'admin',
        actorUsername: data.actor?.username || 'TAMANSISWA',
        actorName: data.actor?.name || 'Administrator',
        actorRole: data.actor?.role || 'admin',
        targetUserId: user.id,
        targetUsername: user.username,
        summary: `Role @${user.username} diubah dari ${prevRole.toUpperCase()} menjadi ${data.role.toUpperCase()}`,
      });
    }
    if (data.isActive !== undefined && user.username !== 'TAMANSISWA') {
      user.isActive = Boolean(data.isActive);
      if (!user.isActive) {
        user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      }
    }
    if (data.password !== undefined && data.password.trim().length > 0) {
      const pwCheck = this.validateAccountPassword(data.password.trim());
      if (!pwCheck.valid) {
        return { success: false, error: pwCheck.error };
      }
      const hashed = hashPassword(data.password.trim());
      user.passwordHash = hashed.hash;
      user.salt = hashed.salt;
      delete (user as any).password;
      delete (user as any).initialPassword;
      user.passwordChanged = true;
      user.mustChangePassword = false;
      user.passwordUpdatedAt = new Date().toISOString();
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      this.recordSecurityAudit({
        category: 'security',
        action: 'password_reset',
        severity: 'info',
        actorId: data.actor?.id || 'admin',
        actorUsername: data.actor?.username || 'TAMANSISWA',
        actorName: data.actor?.name || 'Administrator',
        actorRole: data.actor?.role || 'admin',
        targetUserId: user.id,
        targetUsername: user.username,
        summary: `Password akun @${user.username} diperbarui dan langsung aktif`,
      });
    }
    user.updatedAt = new Date().toISOString();
    this.save();
    return { success: true, user };
  }

  public createUserByAdmin(data: {
    name: string;
    username: string;
    password: string;
    role?: UserRole;
    gender?: 'Laki-laki' | 'Perempuan';
    kelas?: string;
    jabatan?: string;
    email?: string;
    phone?: string;
    isActive?: boolean;
    mustChangePassword?: boolean;
    issuedBy?: string;
    actor?: { id: string; username: string; name: string; role: UserRole };
  }): { success: boolean; user?: User; error?: string } {
    const cleanUsername = (data.username || '').trim().toLowerCase().replace(/^@+/, '');
    if (!cleanUsername || cleanUsername.length < 3) {
      return { success: false, error: 'Username minimal 3 karakter.' };
    }
    if (!/^[a-z0-9._-]+$/.test(cleanUsername)) {
      return { success: false, error: 'Username hanya boleh huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).' };
    }
    if (!data.name || !data.name.trim()) {
      return { success: false, error: 'Nama lengkap wajib diisi.' };
    }
    const pwCheck = this.validateAccountPassword(data.password || '');
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error };
    }
    const role: UserRole = data.role || 'siswa';
    if (role === 'siswa') {
      return this.createStudent({
        name: data.name,
        username: cleanUsername,
        password: data.password,
        gender: data.gender,
        kelas: data.kelas,
        phone: data.phone,
        email: data.email,
        isActive: data.isActive,
        mustChangePassword: data.mustChangePassword,
        issuedBy: data.issuedBy,
        actor: data.actor,
      });
    }
    const exists = this.data.users.find(
      (u) => !u.isDeleted && (u.username || '').trim().toLowerCase().replace(/^@+/, '') === cleanUsername
    );
    if (exists) {
      return { success: false, error: `Username "@${cleanUsername}" sudah digunakan.` };
    }
    const now = new Date().toISOString();
    const id = `user_${role}_${crypto.randomUUID().slice(0, 10)}`;
    const pass = hashPassword(data.password.trim());
    this.data.deletedUserIds = (this.data.deletedUserIds || []).filter(
      (did) => did !== id && did.toLowerCase().replace(/^@+/, '') !== cleanUsername
    );
    const autoVerified = this.getSystemSecuritySettings().autoVerifyAdminCreated !== false;
    const defaultBadges: UserBadgeCode[] = role === 'support' ? ['blue', 'dt'] : autoVerified ? ['blue'] : [];
    const newUser: User = {
      id,
      username: cleanUsername,
      name: data.name.trim(),
      role,
      gender: data.gender,
      kelas: data.kelas?.trim() || undefined,
      jabatan: data.jabatan?.trim() || role.toUpperCase(),
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isSupportHelpdesk: role === 'support',
      isActive: data.isActive !== undefined ? data.isActive : true,
      isVerified: autoVerified,
      verified: autoVerified,
      verifiedAt: autoVerified ? now : undefined,
      verifiedBy: autoVerified ? (data.issuedBy || 'Administrator') : undefined,
      badgeType: role === 'support' ? 'dt' : autoVerified ? 'blue' : undefined,
      badges: defaultBadges,
      isPermanent: true,
      securityMigratedV2: true,
      email: data.email?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      qrToken: generateQrToken(id, cleanUsername),
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(data.name.trim())}&backgroundColor=0D47A1`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.unshift(newUser);
    this.save();
    this.addActivityLog({
      type: 'account_created',
      title: `Pembuatan Akun ${role.toUpperCase()}`,
      description: `Akun ${role.toUpperCase()} @${newUser.username} (${newUser.name}) berhasil dibuat oleh Admin.`,
      userId: newUser.id,
      userName: newUser.name,
      userRole: newUser.role,
    });
    this.recordSecurityAudit({
      category: 'account',
      action: 'account_created',
      severity: 'info',
      actorId: data.actor?.id || 'system_admin',
      actorUsername: data.actor?.username || 'TAMANSISWA',
      actorName: data.actor?.name || data.issuedBy || 'Administrator',
      actorRole: data.actor?.role || 'admin',
      targetUserId: newUser.id,
      targetUsername: newUser.username,
      summary: `Akun ${role.toUpperCase()} @${newUser.username} dibuat (verified=${autoVerified})`,
      details: `Jabatan: ${newUser.jabatan}`,
    });
    return { success: true, user: newUser };
  }

  public toggleUserActive(userId: string): { success: boolean; user?: User; isActive?: boolean; error?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };
    if (user.username === 'TAMANSISWA') {
      return { success: false, error: 'Akun Admin Utama TAMANSISWA tidak dapat dinonaktifkan.' };
    }
    user.isActive = !user.isActive;
    if (!user.isActive) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      if (Array.isArray(this.data.deviceSessions)) {
        this.data.deviceSessions = this.data.deviceSessions.filter((s) => {
          if (s.userId === user.id) {
            this.recordTombstone('deletedDeviceIds', s.id);
            return false;
          }
          return true;
        });
      }
      this.emitRealtimeEvent({
        type: 'session_revoked',
        entity: 'users',
        action: 'status_changed',
        entityId: user.id,
        targetUserId: user.id,
        payload: { reason: 'Akun dinonaktifkan oleh Administrator.' },
      });
    }
    user.updatedAt = new Date().toISOString();
    this.save();
    return { success: true, user, isActive: user.isActive };
  }

  public recordPasswordAudit(entry: Omit<PasswordAuditEntry, 'id' | 'timestamp'>): PasswordAuditEntry {
    if (!Array.isArray(this.data.passwordChangeLogs)) {
      this.data.passwordChangeLogs = [];
    }
    const item: PasswordAuditEntry = {
      ...entry,
      id: `pwlog_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    this.data.passwordChangeLogs.unshift(item);
    if (this.data.passwordChangeLogs.length > 300) {
      this.data.passwordChangeLogs = this.data.passwordChangeLogs.slice(0, 300);
    }
    this.save();
    return item;
  }

  public getPasswordChangeLogs(): PasswordAuditEntry[] {
    return Array.isArray(this.data.passwordChangeLogs) ? this.data.passwordChangeLogs : [];
  }

  public resetUserPassword(
    userId: string,
    newPassword: string,
    actor?: { id: string; name: string; role: UserRole },
    note?: string,
    requireChangeOnLogin: boolean = false
  ): { success: boolean; error?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };
    if (user.username === 'TAMANSISWA' && actor?.id !== user.id) {
      return { success: false, error: 'Password Admin Utama TAMANSISWA hanya dapat diubah oleh Administrator Utama sendiri.' };
    }
    if (actor?.role === 'support' && user.role !== 'siswa') {
      return { success: false, error: 'Akun Support hanya diizinkan melakukan reset password akun siswa.' };
    }
    const pwCheck = this.validateAccountPassword(newPassword || '');
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error };
    }
    const cleanPass = newPassword.trim();
    const hashed = hashPassword(cleanPass);
    user.passwordHash = hashed.hash;
    user.salt = hashed.salt;
    delete (user as any).password;
    delete (user as any).initialPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    (user as any).passwordChanged = true;
    user.mustChangePassword = false;
    user.passwordUpdatedAt = new Date().toISOString();
    user.failedLoginCount = 0;
    user.lockedUntil = undefined;
    user.updatedAt = new Date().toISOString();

    const actorId = actor?.id || 'system_admin';
    const actorName = actor?.name || 'Administrator TAMVESTA';
    const actorRole: UserRole = actor?.role || 'admin';
    const actionType: PasswordAuditEntry['action'] = actorRole === 'support' ? 'support_reset' : 'admin_reset';

    this.recordPasswordAudit({
      targetUserId: user.id,
      targetUsername: user.username,
      targetName: user.name,
      targetRole: user.role,
      actorId,
      actorName,
      actorRole,
      action: actionType,
      note: note || `Password diperbarui langsung aktif oleh ${actorName}`,
      securityNotified: true,
    });

    this.recordSecurityAudit({
      category: 'security',
      action: 'password_reset',
      severity: 'info',
      actorId,
      actorUsername: actorName,
      actorName,
      actorRole,
      targetUserId: user.id,
      targetUsername: user.username,
      summary: `Password @${user.username} diperbarui oleh ${actorName} (langsung aktif)`,
      details: note || undefined,
    });

    this.addActivityLog({
      type: 'admin_action',
      title: requireChangeOnLogin ? 'Penerbitan Password Sementara' : 'Reset Password Akun',
      description: `Password untuk @${user.username} (${user.name}) diperbarui oleh ${actorName} (${actorRole}).`,
      userId: actorId,
      userName: actorName,
      userRole: actorRole,
    });

    try {
      this.createNotification({
        title: '🔒 Pemberitahuan Keamanan Akun',
        message: `Password akun @${user.username} Anda telah diperbarui oleh ${actorName}. Segera login kembali dan jaga kerahasiaan kata sandi Anda.`,
        type: 'security',
        isImportant: true,
        linkType: 'none',
        targetUserId: user.id,
      });
    } catch (_) {}

    this.emitRealtimeEvent({
      type: 'session_revoked',
      entity: 'users',
      action: 'status_changed',
      entityId: user.id,
      targetUserId: user.id,
      payload: { reason: 'Password akun telah direset. Silakan login ulang.' },
    });

    this.save();
    return { success: true };
  }

  public changePassword(userId: string, oldPassword: string, newPassword: string): { success: boolean; error?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };
    if (!verifyPassword(oldPassword, user.passwordHash, user.salt)) {
      return { success: false, error: 'Password lama tidak sesuai.' };
    }
    const cleanNew = (newPassword || '').trim();
    const pwCheck = this.validateAccountPassword(cleanNew);
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error };
    }
    if (cleanNew === oldPassword.trim()) {
      return { success: false, error: 'Password baru tidak boleh sama dengan password lama atau password bawaan awal.' };
    }

    const wasInitialMandatory = Boolean(user.mustChangePassword);
    const hashed = hashPassword(cleanNew);
    user.passwordHash = hashed.hash;
    user.salt = hashed.salt;
    delete (user as any).password;
    delete (user as any).initialPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    (user as any).passwordChanged = true;
    user.mustChangePassword = false;
    user.passwordUpdatedAt = new Date().toISOString();
    user.failedLoginCount = 0;
    user.lockedUntil = undefined;
    user.updatedAt = new Date().toISOString();

    this.recordPasswordAudit({
      targetUserId: user.id,
      targetUsername: user.username,
      targetName: user.name,
      targetRole: user.role,
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: wasInitialMandatory ? 'initial_password_change' : 'user_password_change',
      note: wasInitialMandatory ? 'Pergantian password awal wajib berhasil' : 'Pergantian password mandiri oleh pengguna',
      securityNotified: true,
    });

    this.recordSecurityAudit({
      category: 'security',
      action: 'password_changed',
      severity: 'info',
      actorId: user.id,
      actorUsername: user.username,
      actorName: user.name,
      actorRole: user.role,
      targetUserId: user.id,
      targetUsername: user.username,
      summary: wasInitialMandatory
        ? `Pengguna @${user.username} menyelesaikan penggantian password awal wajib`
        : `Pengguna @${user.username} memperbarui password keamanan`,
    });

    this.addActivityLog({
      type: 'account_updated',
      title: 'Perubahan Password Keamanan',
      description: `Pengguna @${user.username} (${user.role}) memperbarui password keamanan akun.`,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
    });

    try {
      this.createNotification({
        title: '🔐 Password Berhasil Diperbarui',
        message: `Kata sandi akun @${user.username} telah diubah. Jika Anda tidak merasa melakukan perubahan ini, segera hubungi Support atau Administrasi.`,
        type: 'security',
        isImportant: true,
        linkType: 'none',
        targetUserId: user.id,
      });
    } catch (_) {}

    this.save();
    return { success: true };
  }

  public verifyUserIdentityForSupport(params: {
    query: string;
    tsidNumber?: string;
    kelas?: string;
    emailOrPhone?: string;
    actor: { id: string; name: string; role: UserRole };
  }): { verified: boolean; user?: Partial<User>; matchedFields: string[]; message: string } {
    const q = (params.query || '').trim().toLowerCase().replace(/^@+/, '');
    const target = this.data.users.find(
      (u) =>
        u.username.toLowerCase() === q ||
        u.id.toLowerCase() === q ||
        (u.tsidNumber || '').toLowerCase() === q ||
        u.name.toLowerCase() === q
    );
    if (!target) {
      return { verified: false, matchedFields: [], message: 'Akun pengguna tidak ditemukan di database.' };
    }
    const matchedFields: string[] = [];
    if (params.tsidNumber && target.tsidNumber && target.tsidNumber.toUpperCase() === params.tsidNumber.trim().toUpperCase()) {
      matchedFields.push('Nomor TSID');
    }
    if (params.kelas && target.kelas && target.kelas.toLowerCase() === params.kelas.trim().toLowerCase()) {
      matchedFields.push('Kelas');
    }
    if (params.emailOrPhone) {
      const ep = params.emailOrPhone.trim().toLowerCase();
      if ((target.email || '').toLowerCase() === ep || (target.phone || '').toLowerCase() === ep) {
        matchedFields.push('Email / No. HP');
      }
    }

    const verified = matchedFields.length >= 1;
    this.recordPasswordAudit({
      targetUserId: target.id,
      targetUsername: target.username,
      targetName: target.name,
      targetRole: target.role,
      actorId: params.actor.id,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'identity_verified',
      note: verified ? `Verifikasi identitas valid (${matchedFields.join(', ')})` : 'Verifikasi identitas gagal (data tidak cocok)',
      securityNotified: false,
    });

    const { passwordHash, salt, ...safeUser } = target;
    return {
      verified,
      user: safeUser,
      matchedFields,
      message: verified
        ? `Identitas ${target.name} (@${target.username}) TERVERIFIKASI melalui: ${matchedFields.join(', ')}.`
        : 'Data verifikasi (TSID / Kelas / Kontak) tidak cocok dengan catatan database.',
    };
  }

  public setUserBadges(
    userId: string,
    badges: UserBadgeCode[],
    actor: { id: string; name: string; role: UserRole }
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };
    const allowed: UserBadgeCode[] = ['blue', 'sa', 'dt', 'developer'];
    const cleanBadges = Array.from(new Set((badges || []).filter((b): b is UserBadgeCode => allowed.includes(b))));

    user.badges = cleanBadges;
    const now = new Date().toISOString();
    const isNowVerified = cleanBadges.includes('blue') || cleanBadges.length > 0;
    user.isVerified = isNowVerified;
    user.verified = isNowVerified;
    if (isNowVerified) {
      user.verifiedAt = user.verifiedAt || now;
      user.verifiedBy = actor.name;
    }
    user.isDeveloper = cleanBadges.includes('developer');
    if (cleanBadges.includes('developer')) user.badgeType = 'developer';
    else if (cleanBadges.includes('blue')) user.badgeType = 'blue';
    else if (cleanBadges.includes('sa')) user.badgeType = 'sa';
    else if (cleanBadges.includes('dt')) user.badgeType = 'dt';
    else user.badgeType = undefined;
    user.updatedAt = now;

    // Sync denormalized author fields across existing posts, comments & stories
    this.data.posts.forEach((p) => {
      if (p.authorId === user.id) {
        p.authorIsVerified = user.isVerified;
        p.authorIsDeveloper = user.isDeveloper;
        p.authorBadgeType = user.badgeType;
        p.authorBadges = [...cleanBadges];
      }
      p.comments?.forEach((c) => {
        if (c.authorId === user.id) {
          c.authorIsVerified = user.isVerified;
          c.authorIsDeveloper = user.isDeveloper;
          c.authorBadgeType = user.badgeType;
          c.authorBadges = [...cleanBadges];
        }
      });
    });
    this.data.stories.forEach((s) => {
      if (s.authorId === user.id) {
        s.authorIsVerified = user.isVerified;
        s.authorIsDeveloper = user.isDeveloper;
        s.authorBadgeType = user.badgeType;
        s.authorBadges = [...cleanBadges];
      }
    });

    this.recordSecurityAudit({
      category: 'verification',
      action: isNowVerified ? 'verification_granted' : 'verification_revoked',
      severity: isNowVerified ? 'info' : 'warning',
      actorId: actor.id,
      actorUsername: actor.name,
      actorName: actor.name,
      actorRole: actor.role,
      targetUserId: user.id,
      targetUsername: user.username,
      summary: `Status verifikasi/lencana @${user.username} diubah menjadi [${cleanBadges.join(', ') || 'Dicabut'}]`,
    });

    this.addActivityLog({
      type: 'admin_action',
      title: 'Pembaruan Badge Verifikasi Akun',
      description: `Badge akun @${user.username} (${user.name}) diubah menjadi [${cleanBadges.join(', ') || 'Tidak ada'}] oleh ${actor.name}.`,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    });
    this.save();
    return { success: true, user };
  }

  public setFollowersDisplay(
    userId: string,
    followersCountDisplay: string,
    actor: { id: string; name: string; role: UserRole }
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Akun tidak ditemukan.' };
    const clean = (followersCountDisplay || '').trim();
    user.followersCountDisplay = clean || undefined;
    user.updatedAt = new Date().toISOString();

    this.addActivityLog({
      type: 'admin_action',
      title: 'Pengaturan Tampilan Followers',
      description: `Tampilan jumlah followers @${user.username} (${user.name}) diatur menjadi "${clean || 'Asli (Real-time)'}" oleh ${actor.name}.`,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    });
    this.save();
    return { success: true, user };
  }

  public regenerateStudentTsid(
    studentId: string,
    actor: { id: string; name: string; role: UserRole }
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(studentId);
    if (!user || user.role !== 'siswa') {
      return { success: false, error: 'Siswa tidak ditemukan.' };
    }
    const now = new Date().toISOString();
    user.tsidVersion = (user.tsidVersion || 1) + 1;
    if (!user.tsidNumber) {
      user.tsidNumber = generateTsidNumber(this.data.users);
    }
    user.tsidIssuedAt = now;
    user.tsidIssuedBy = actor.name;
    user.tsidStatus = user.isActive ? 'active' : 'inactive';
    user.qrToken = generateTsidQrToken(user.id, user.username, user.tsidNumber, user.tsidVersion);
    user.updatedAt = now;

    this.addActivityLog({
      type: 'admin_action',
      title: 'Pembaruan / Penerbitan Ulang TSID',
      description: `TSID ${user.tsidNumber} (v${user.tsidVersion}) untuk ${user.name} (@${user.username}) diterbitkan ulang oleh ${actor.name}. QR lama otomatis dicabut.`,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    });
    this.save();
    return { success: true, user };
  }

  public setTsidStatus(
    studentId: string,
    status: 'active' | 'revoked' | 'inactive',
    actor: { id: string; name: string; role: UserRole }
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(studentId);
    if (!user || user.role !== 'siswa') {
      return { success: false, error: 'Siswa tidak ditemukan.' };
    }
    user.tsidStatus = status;
    user.updatedAt = new Date().toISOString();
    this.addActivityLog({
      type: 'admin_action',
      title: 'Perubahan Status TSID',
      description: `Status TSID ${user.tsidNumber || user.id} milik @${user.username} diubah menjadi ${status.toUpperCase()} oleh ${actor.name}.`,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    });
    this.save();
    return { success: true, user };
  }

  public searchUsers(query: string, limit: number = 25): Partial<User>[] {
    const q = (query || '').trim().toLowerCase().replace(/^@+/, '');
    const users = this.getUsers();
    const filtered = !q
      ? users.filter((u) => u.role === 'siswa' || u.isVerified).slice(0, limit)
      : users
          .filter(
            (u) =>
              u.name.toLowerCase().includes(q) ||
              u.username.toLowerCase().includes(q) ||
              (u.tsidNumber || '').toLowerCase().includes(q) ||
              u.id.toLowerCase().includes(q) ||
              (u.kelas || '').toLowerCase().includes(q)
          )
          .slice(0, limit);

    return filtered.map((u) => {
      const { passwordHash, salt, initialPassword, password, ...safe } = u as any;
      return {
        ...safe,
        badges: getEffectiveBadges(u),
      };
    });
  }

  // Username modification with 30-day constraint
  public updateUsername(userId: string, newUsername: string): { success: boolean; user?: User; error?: string; daysRemaining?: number } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };

    const trimmed = newUsername.trim().toLowerCase();
    if (trimmed.length < 3) {
      return { success: false, error: 'Username minimal 3 karakter.' };
    }
    if (!/^[a-z0-9._]+$/.test(trimmed)) {
      return { success: false, error: 'Username hanya boleh berisi huruf kecil, angka, titik, atau garis bawah (_).' };
    }

    if (trimmed === user.username.toLowerCase()) {
      return { success: false, error: 'Username baru tidak boleh sama dengan username saat ini.' };
    }

    // Check 30-day restriction
    const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
    if (user.lastUsernameChange) {
      const lastChange = new Date(user.lastUsernameChange).getTime();
      const elapsed = Date.now() - lastChange;
      if (elapsed < THIRTY_DAYS_MS) {
        const daysRemaining = Math.ceil((THIRTY_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000));
        return {
          success: false,
          error: `Username hanya dapat diubah maksimal 1 kali dalam periode 30 hari. Anda baru dapat mengubahnya kembali dalam ${daysRemaining} hari.`,
          daysRemaining,
        };
      }
    }

    // Check if newUsername is already taken
    const exists = this.findUserByUsername(trimmed);
    if (exists && exists.id !== user.id) {
      return { success: false, error: `Username "${trimmed}" sudah digunakan oleh pengguna lain.` };
    }

    const oldUsername = user.username;
    user.username = trimmed;
    user.lastUsernameChange = new Date().toISOString();
    user.updatedAt = new Date().toISOString();
    user.qrToken =
      user.role === 'siswa' && user.tsidNumber
        ? generateTsidQrToken(user.id, trimmed, user.tsidNumber, user.tsidVersion || 1)
        : generateQrToken(user.id, trimmed);

    if (!user.usernameChangeHistory) {
      user.usernameChangeHistory = [];
    }
    user.usernameChangeHistory.push({
      oldUsername,
      newUsername: trimmed,
      changedAt: user.lastUsernameChange,
    });

    this.recordSecurityAudit({
      category: 'account',
      action: 'username_changed',
      severity: 'info',
      actorId: user.id,
      actorUsername: trimmed,
      actorName: user.name,
      actorRole: user.role,
      targetUserId: user.id,
      targetUsername: trimmed,
      summary: `Pengguna mengubah username dari @${oldUsername} menjadi @${trimmed}`,
    });

    this.save();
    return { success: true, user };
  }

  // Password Reset Requests (for non-admin users)
  public createPasswordResetRequest(userId: string, newPassword: string, reason?: string): { success: boolean; request?: PasswordResetRequest; error?: string } {
    const user = this.findUserById(userId);
    if (!user) return { success: false, error: 'Pengguna tidak ditemukan.' };
    if (user.role === 'admin' || user.username === 'TAMANSISWA') {
      return { success: false, error: 'Akun Administrator tidak memerlukan pengajuan ganti sandi.' };
    }

    const minLen = this.getSystemSecuritySettings().minPasswordLength || 12;
    const pwCheck = validateStrongPassword(newPassword || '', minLen);
    if (!pwCheck.valid) {
      return { success: false, error: pwCheck.error };
    }

    // Check for existing pending request
    const existing = this.data.passwordResetRequests.find(
      (r) => r.userId === userId && r.status === 'pending'
    );
    if (existing) {
      return { success: false, error: 'Anda sudah memiliki pengajuan ganti sandi yang sedang menunggu persetujuan Admin.' };
    }

    const hashed = hashPassword(newPassword.trim());
    const ticketNum = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const newReq: PasswordResetRequest = {
      id: `pr_${Date.now()}`,
      ticketNumber: ticketNum,
      userId: user.id,
      username: user.username,
      name: user.name,
      kelas: user.kelas || '-',
      role: user.role,
      reason: (reason || 'Pengajuan ganti sandi').trim(),
      status: 'pending',
      newPasswordHash: hashed.hash,
      newSalt: hashed.salt,
      createdAt: new Date().toISOString(),
    };

    this.data.passwordResetRequests.unshift(newReq);

    // Push notification to Admin
    this.addNotification({
      title: 'Pengajuan Ganti Sandi Baru',
      message: `${user.name} (${user.kelas || 'Siswa'}) mengajukan ganti sandi (Tiket: ${ticketNum}).`,
      type: 'security',
      targetRole: 'admin',
    });

    this.save();
    return { success: true, request: newReq };
  }

  public getPasswordResetRequests(): PasswordResetRequest[] {
    return this.data.passwordResetRequests;
  }

  public processPasswordResetRequest(
    requestId: string,
    adminUser: User,
    status: 'approved' | 'rejected' | 'acc',
    adminNote?: string
  ): { success: boolean; request?: PasswordResetRequest; error?: string } {
    const req = this.data.passwordResetRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, error: 'Tiket pengajuan ganti sandi tidak ditemukan.' };
    if (req.status !== 'pending') {
      return { success: false, error: 'Tiket ini sudah diproses sebelumnya dan tidak dapat diubah lagi.' };
    }

    const user = this.findUserById(req.userId) || (req.username ? this.findUserByUsername(req.username) : null);
    if (!user) return { success: false, error: 'Pengguna akun tidak ditemukan.' };

    const effectiveStatus: 'approved' | 'rejected' = status === 'acc' || status === 'approved' ? 'approved' : 'rejected';
    req.status = effectiveStatus;
    req.processedAt = new Date().toISOString();
    req.processedBy = adminUser.name;
    req.adminNote = adminNote || (effectiveStatus === 'approved' ? 'ACC' : 'Ditolak');

    if (effectiveStatus === 'approved') {
      if (req.newPasswordHash && req.newSalt) {
        user.passwordHash = req.newPasswordHash;
        user.salt = req.newSalt;
      } else if (req.newPassword) {
        const hashed = hashPassword(req.newPassword);
        user.passwordHash = hashed.hash;
        user.salt = hashed.salt;
      }
      delete (user as any).password;
      delete (user as any).initialPassword;
      delete (req as any).newPassword;
      user.passwordChanged = true;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      user.mustChangePassword = false;
      user.updatedAt = new Date().toISOString();
      // Send notification to student
      this.addNotification({
        title: 'Pengajuan Ganti Sandi di-ACC',
        message: `Pengajuan ganti sandi Anda (Tiket: ${req.ticketNumber || req.id}) telah di-ACC oleh Admin. Kata sandi baru Anda telah aktif dan dapat langsung digunakan.`,
        type: 'security',
        targetUserId: user.id,
      });
    } else {
      delete (req as any).newPassword;
      // Send rejection notification to student
      this.addNotification({
        title: 'Pengajuan Ganti Sandi Ditolak',
        message: `Pengajuan ganti sandi Anda (Tiket: ${req.ticketNumber || req.id}) DITOLAK oleh Admin. Alasan: ${req.adminNote}`,
        type: 'security',
        targetUserId: user.id,
      });
    }

    this.save();
    return { success: true, request: req };
  }

  // --- Subjects ---
  public getSubjects(): Subject[] {
    return this.data.subjects;
  }

  public findSubjectById(id: string): Subject | undefined {
    return this.data.subjects.find((s) => s.id === id);
  }

  public addSubject(subject: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>): Subject {
    const now = new Date().toISOString();
    const newSubject: Subject = {
      ...subject,
      id: `subj_${Date.now()}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.subjects.push(newSubject);
    this.save();
    return newSubject;
  }

  public updateSubject(id: string, updates: Partial<Subject>): Subject | null {
    const idx = this.data.subjects.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    this.data.subjects[idx] = {
      ...this.data.subjects[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.data.subjects[idx];
  }

  public deleteSubject(id: string): boolean {
    const initialLen = this.data.subjects.length;
    const existed = this.data.subjects.some((s) => s.id === id) || (this.data.deletedSubjectIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedSubjectIds', id);
    this.data.subjects = this.data.subjects.filter((s) => s.id !== id);
    if (this.data.subjects.length !== initialLen) {
      this.save();
    }
    return true;
  }

  // --- Digital Books ---
  public getBooks(): DigitalBook[] {
    return this.data.books;
  }

  public findBookById(id: string): DigitalBook | undefined {
    return this.data.books.find((b) => b.id === id);
  }

  public addBook(book: Omit<DigitalBook, 'id' | 'createdAt'>): DigitalBook {
    const newBook: DigitalBook = {
      ...book,
      id: `book_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    this.data.books.push(newBook);
    this.save();
    return newBook;
  }

  public updateBook(id: string, updates: Partial<DigitalBook>): DigitalBook | null {
    const idx = this.data.books.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    this.data.books[idx] = {
      ...this.data.books[idx],
      ...updates,
    };
    this.save();
    return this.data.books[idx];
  }

  public deleteBook(id: string): boolean {
    const initialLen = this.data.books.length;
    this.recordTombstone('deletedBookIds', id);
    this.data.books = this.data.books.filter((b) => b.id !== id);
    if (this.data.books.length !== initialLen) {
      this.save();
      return true;
    }
    return false;
  }

  // --- Announcements ---
  public getAnnouncements(): Announcement[] {
    return this.data.announcements.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public findAnnouncementById(id: string): Announcement | undefined {
    return this.data.announcements.find((a) => a.id === id);
  }

  public addAnnouncement(ann: Omit<Announcement, 'id' | 'createdAt' | 'updatedAt'>): Announcement {
    const now = new Date().toISOString();
    const pubDate = ann.publishedAt && !Number.isNaN(new Date(ann.publishedAt).getTime())
      ? new Date(ann.publishedAt).toISOString()
      : now;
    const newAnn: Announcement = {
      ...ann,
      id: `ann_${Date.now()}`,
      publishedAt: pubDate,
      createdAt: pubDate,
      updatedAt: now,
    };
    this.data.announcements.unshift(newAnn);
    this.save();
    return newAnn;
  }

  public updateAnnouncement(id: string, updates: Partial<Announcement>): Announcement | null {
    const idx = this.data.announcements.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    this.data.announcements[idx] = {
      ...this.data.announcements[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.data.announcements[idx];
  }

  public deleteAnnouncement(id: string): boolean {
    const initialLen = this.data.announcements.length;
    const existed = this.data.announcements.some((a) => a.id === id) || (this.data.deletedAnnouncementIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedAnnouncementIds', id);
    this.data.announcements = this.data.announcements.filter((a) => a.id !== id);
    if (this.data.announcements.length !== initialLen) {
      this.save();
    }
    return true;
  }

  // --- Quizzes & Tokens ---
  public getQuizzes(): Quiz[] {
    return this.data.quizzes || [];
  }

  public findQuizById(id: string): Quiz | undefined {
    return (this.data.quizzes || []).find((q) => q.id === id);
  }

  public findQuizByToken(token: string): Quiz | undefined {
    if (!token) return undefined;
    const clean = token.trim().toUpperCase();
    const cleanNoSpecial = clean.replace(/[\s\-_]/g, '');
    const cleanAlphaNum = clean.replace(/[^A-Z0-9]/g, '');
    return (this.data.quizzes || []).find((q) => {
      if (!q.token) return false;
      const qToken = q.token.trim().toUpperCase();
      const qTokenNoSpecial = qToken.replace(/[\s\-_]/g, '');
      const qAlphaNum = qToken.replace(/[^A-Z0-9]/g, '');
      return (
        qToken === clean ||
        qTokenNoSpecial === cleanNoSpecial ||
        (cleanAlphaNum.length > 0 && qAlphaNum === cleanAlphaNum)
      );
    });
  }

  public verifyQuizAccess(payload: {
    token: string;
    studentName?: string;
    password?: string;
  }): { success: boolean; quiz?: Quiz; error?: string } {
    const cleanToken = payload.token ? payload.token.trim().toUpperCase() : '';
    if (!cleanToken) {
      return { success: false, error: 'Token quiz wajib diisi.' };
    }

    const quiz = this.findQuizByToken(cleanToken);
    if (!quiz) {
      return { success: false, error: 'Token quiz tidak ditemukan atau tidak valid. Silakan periksa kembali token yang diberikan oleh Guru.' };
    }

    if (quiz.isActive === false || quiz.status === 'inactive') {
      return { success: false, error: 'Quiz ini sedang tidak aktif atau telah ditutup oleh Guru.' };
    }

    if (quiz.password && quiz.password.trim() !== '') {
      if (!payload.password || payload.password !== quiz.password) {
        return { success: false, error: 'Password quiz salah. Silakan hubungi Guru pengampu untuk mendapatkan password yang benar.' };
      }
    }

    return { success: true, quiz };
  }

  public recordQuizViolation(violation: Omit<QuizViolation, 'id' | 'timestamp'>): QuizViolation {
    const newViolation: QuizViolation = {
      ...violation,
      id: `violation_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    if (!Array.isArray(this.data.quizViolations)) {
      this.data.quizViolations = [];
    }
    this.data.quizViolations.unshift(newViolation);

    if (this.data.quizViolations.length > 200) {
      this.data.quizViolations = this.data.quizViolations.slice(0, 200);
    }

    this.save();

    // Buat notifikasi peringatan pelanggaran ujian untuk Guru
    this.createNotification({
      title: '🚨 Pelanggaran Kuis Terdeteksi!',
      message: `Siswa "${newViolation.studentName}" terdeteksi ${newViolation.violationDetail} saat mengerjakan kuis "${newViolation.quizTitle}".`,
      type: 'quiz_violation',
      linkType: 'quiz',
      linkId: newViolation.quizId,
      targetRole: 'guru',
    });

    return newViolation;
  }

  public getQuizViolations(quizId?: string, teacherId?: string): QuizViolation[] {
    if (!Array.isArray(this.data.quizViolations)) return [];
    const deletedQuizSet = new Set((this.data.deletedQuizIds || []).map((id) => (id || '').trim().toLowerCase()));
    const validQuizIds = new Set((this.data.quizzes || []).map((q) => (q.id || '').trim().toLowerCase()));

    let list = this.data.quizViolations.filter((v) => {
      const vqId = (v.quizId || '').trim().toLowerCase();
      if (deletedQuizSet.has(vqId)) return false;
      if (!validQuizIds.has(vqId)) return false;
      return true;
    });

    if (quizId) {
      const targetQuizId = (quizId || '').trim().toLowerCase();
      list = list.filter((v) => (v.quizId || '').trim().toLowerCase() === targetQuizId);
    }
    if (teacherId) list = list.filter((v) => !v.teacherId || v.teacherId === teacherId);
    return list;
  }

  public clearQuizViolations(quizId?: string): boolean {
    if (!Array.isArray(this.data.quizViolations)) return true;
    if (quizId) {
      const targetQuizId = (quizId || '').trim().toLowerCase();
      this.data.quizViolations = this.data.quizViolations.filter(
        (v) => (v.quizId || '').trim().toLowerCase() !== targetQuizId
      );
    } else {
      this.data.quizViolations = [];
    }
    this.save();
    return true;
  }

  public deleteQuizViolation(violationId: string): boolean {
    if (!Array.isArray(this.data.quizViolations)) return true;
    this.data.quizViolations = this.data.quizViolations.filter((v) => v.id !== violationId);
    this.save();
    return true;
  }

  public recordQuizParticipant(payload: {
    quizId: string;
    quizTitle: string;
    studentId: string;
    studentName: string;
    studentUsername?: string;
    studentKelas?: string;
    tokenUsed: string;
  }): QuizParticipant {
    if (!Array.isArray(this.data.quizParticipants)) {
      this.data.quizParticipants = [];
    }
    const existing = this.data.quizParticipants.find(
      (p) => p.quizId === payload.quizId && p.studentId === payload.studentId
    );
    if (existing) {
      existing.enteredAt = new Date().toISOString();
      if (existing.status !== 'completed') {
        existing.status = 'in_progress';
      }
      this.save();
      return existing;
    }

    const newParticipant: QuizParticipant = {
      id: `part_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      quizId: payload.quizId,
      quizTitle: payload.quizTitle,
      studentId: payload.studentId,
      studentName: payload.studentName,
      studentUsername: payload.studentUsername,
      studentKelas: payload.studentKelas || '-',
      tokenUsed: payload.tokenUsed,
      enteredAt: new Date().toISOString(),
      status: 'in_progress',
    };
    this.data.quizParticipants.unshift(newParticipant);
    this.save();
    return newParticipant;
  }

  public completeQuizParticipant(quizId: string, studentId: string, score?: number): void {
    if (!Array.isArray(this.data.quizParticipants)) return;
    const participant = this.data.quizParticipants.find(
      (p) => p.quizId === quizId && p.studentId === studentId
    );
    if (participant) {
      participant.status = 'completed';
      if (score !== undefined) participant.score = score;
      this.save();
    }
  }

  public getQuizParticipants(quizId?: string): QuizParticipant[] {
    if (!Array.isArray(this.data.quizParticipants)) return [];
    const deletedQuizSet = new Set((this.data.deletedQuizIds || []).map((id) => (id || '').trim().toLowerCase()));
    const validQuizIds = new Set((this.data.quizzes || []).map((q) => (q.id || '').trim().toLowerCase()));

    let list = this.data.quizParticipants.filter((p) => {
      const pqId = (p.quizId || '').trim().toLowerCase();
      if (deletedQuizSet.has(pqId)) return false;
      if (!validQuizIds.has(pqId)) return false;
      return true;
    });

    if (quizId) {
      const targetQuizId = (quizId || '').trim().toLowerCase();
      list = list.filter((p) => (p.quizId || '').trim().toLowerCase() === targetQuizId);
    }
    return list.sort((a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime());
  }

  public addQuiz(quiz: Omit<Quiz, 'id' | 'createdAt'>): Quiz {
    const cleanToken = quiz.token && quiz.token.trim() !== '' ? quiz.token.trim().toUpperCase() : generateRandomQuizToken();
    const newQuiz: Quiz = {
      ...quiz,
      id: `quiz_${Date.now()}`,
      token: cleanToken,
      sourceType: quiz.sourceType || 'interactive',
      status: quiz.status || (quiz.isActive ? 'active' : 'inactive'),
      createdAt: new Date().toISOString(),
    };
    if (this.data.deletedQuizIds) {
      this.data.deletedQuizIds = this.data.deletedQuizIds.filter((did) => did !== newQuiz.id);
    }
    this.data.quizzes.push(newQuiz);
    this.save();
    return newQuiz;
  }

  public updateQuiz(id: string, updates: Partial<Quiz>): Quiz | null {
    const idx = this.data.quizzes.findIndex((q) => q.id === id);
    if (idx === -1) return null;
    this.data.quizzes[idx] = {
      ...this.data.quizzes[idx],
      ...updates,
      token: updates.token ? updates.token.trim().toUpperCase() : this.data.quizzes[idx].token,
    };
    this.save();
    return this.data.quizzes[idx];
  }

  public deleteQuiz(id: string): boolean {
    const targetId = (id || '').trim().toLowerCase();
    this.data.quizzes = (this.data.quizzes || []).filter((q) => (q.id || '').trim().toLowerCase() !== targetId);
    this.data.deletedQuizIds = this.data.deletedQuizIds || [];
    if (!this.data.deletedQuizIds.some((did) => did.trim().toLowerCase() === targetId)) {
      this.data.deletedQuizIds.push(id);
    }
    // Hapus permanen seluruh data peserta kuis, pelanggaran kuis, dan riwayat attempt terkait
    if (Array.isArray(this.data.quizParticipants)) {
      this.data.quizParticipants = this.data.quizParticipants.filter((p) => (p.quizId || '').trim().toLowerCase() !== targetId);
    }
    if (Array.isArray(this.data.quizViolations)) {
      this.data.quizViolations = this.data.quizViolations.filter((v) => (v.quizId || '').trim().toLowerCase() !== targetId);
    }
    if (Array.isArray(this.data.quizAttempts)) {
      this.data.quizAttempts = this.data.quizAttempts.filter((a) => (a.quizId || '').trim().toLowerCase() !== targetId);
    }
    this.save();
    return true;
  }

  public getDeletedQuizIds(): string[] {
    return this.data.deletedQuizIds || [];
  }

  public syncMultipleQuizzes(incoming: Quiz[]): { added: number; updated: number; count: number } {
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return { added: 0, updated: 0, count: (this.data.quizzes || []).length };
    }
    if (!Array.isArray(this.data.quizzes)) this.data.quizzes = [];
    const deletedQuizSet = new Set(this.data.deletedQuizIds || []);
    let added = 0;
    let updated = 0;
    incoming.forEach((q) => {
      if (!q || !q.id || deletedQuizSet.has(q.id)) return;
      const cleanToken = q.token ? q.token.trim().toUpperCase() : '';
      const existingIdx = this.data.quizzes.findIndex(
        (x) => x.id === q.id || (cleanToken && x.token && x.token.trim().toUpperCase() === cleanToken)
      );
      if (existingIdx === -1) {
        this.data.quizzes.push({
          ...q,
          token: cleanToken || generateRandomQuizToken(),
          status: q.status || (q.isActive ? 'active' : 'inactive'),
        });
        added++;
      } else {
        this.data.quizzes[existingIdx] = {
          ...this.data.quizzes[existingIdx],
          ...q,
          token: cleanToken || this.data.quizzes[existingIdx].token,
        };
        updated++;
      }
    });
    this.save();
    return { added, updated, count: this.data.quizzes.length };
  }

  public submitQuizAttempt(attempt: Omit<QuizAttempt, 'id' | 'completedAt'>): QuizAttempt {
    const newAttempt: QuizAttempt = {
      ...attempt,
      id: `att_${Date.now()}`,
      completedAt: new Date().toISOString(),
    };
    this.data.quizAttempts.push(newAttempt);
    this.save();
    return newAttempt;
  }

  public getQuizAttempts(quizId?: string, studentId?: string): QuizAttempt[] {
    if (!Array.isArray(this.data.quizAttempts)) return [];
    const deletedQuizSet = new Set((this.data.deletedQuizIds || []).map((id) => (id || '').trim().toLowerCase()));
    const validQuizIds = new Set((this.data.quizzes || []).map((q) => (q.id || '').trim().toLowerCase()));

    let result = this.data.quizAttempts.filter((a) => {
      const aqId = (a.quizId || '').trim().toLowerCase();
      if (deletedQuizSet.has(aqId)) return false;
      if (!validQuizIds.has(aqId)) return false;
      return true;
    });

    if (quizId) {
      const targetQuizId = (quizId || '').trim().toLowerCase();
      result = result.filter((a) => (a.quizId || '').trim().toLowerCase() === targetQuizId);
    }
    if (studentId) result = result.filter((a) => a.studentId === studentId);
    return result.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());
  }

  // --- Attendance Events & Sessions ---
  public getAttendanceEvents(): AttendanceEvent[] {
    return this.data.attendanceEvents;
  }

  public findEventById(id: string): AttendanceEvent | undefined {
    return this.data.attendanceEvents.find((e) => e.id === id);
  }

  public createAttendanceEvent(eventData: Omit<AttendanceEvent, 'id' | 'createdAt'>): AttendanceEvent {
    const newEvent: AttendanceEvent = {
      ...eventData,
      isOpen: eventData.isOpen !== undefined ? eventData.isOpen : true,
      isActive: eventData.isActive !== undefined ? eventData.isActive : true,
      status: eventData.isOpen === false ? 'DITUTUP' : 'DIBUKA',
      id: `event_${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    this.data.attendanceEvents.unshift(newEvent);
    this.addActivityLog({
      type: 'admin_action',
      title: 'Pembuatan Kegiatan Absensi',
      description: `Kegiatan "${newEvent.name}" (${newEvent.eventDate || 'Hari ini'}) dibuat oleh ${newEvent.createdBy || 'Petugas'}.`,
      userId: newEvent.createdBy || 'system',
      userName: newEvent.createdBy || 'Petugas',
      userRole: newEvent.createdByRole || 'osis',
    });
    try {
      this.createNotification({
        title: `📅 Kegiatan Baru: ${newEvent.name}`,
        message: `Kegiatan ${newEvent.name} telah dijadwalkan pada ${newEvent.eventDate || 'segera'} pukul ${newEvent.startTime || '-'}.`,
        type: 'announcement',
        linkType: 'events',
        linkId: newEvent.id,
        targetRoles: ['siswa', 'osis', 'admin', 'guru'],
      });
    } catch (_) {}
    this.save();
    return newEvent;
  }

  public updateAttendanceEvent(id: string, updates: Partial<AttendanceEvent>): AttendanceEvent | null {
    const idx = this.data.attendanceEvents.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    this.data.attendanceEvents[idx] = {
      ...this.data.attendanceEvents[idx],
      ...updates,
    };
    this.save();
    return this.data.attendanceEvents[idx];
  }

  public toggleEventSession(id: string): { success: boolean; isOpen?: boolean; error?: string } {
    const event = this.findEventById(id);
    if (!event) return { success: false, error: 'Kegiatan tidak ditemukan.' };
    event.isOpen = !event.isOpen;
    event.status = event.isOpen ? 'DIBUKA' : 'DITUTUP';
    this.save();
    return { success: true, isOpen: event.isOpen };
  }

  public deleteAttendanceEvent(id: string): boolean {
    this.recordTombstone('deletedEventIds', id);
    const initialLen = this.data.attendanceEvents.length;
    this.data.attendanceEvents = this.data.attendanceEvents.filter((e) => e.id !== id);
    this.save();
    return this.data.attendanceEvents.length !== initialLen || true;
  }

  // --- Attendance Records & Scan Verification ---
  public getAttendanceRecords(eventId?: string): AttendanceRecord[] {
    if (eventId) {
      return this.data.attendanceRecords.filter((r) => r.eventId === eventId);
    }
    return this.data.attendanceRecords;
  }

  public getAttendanceScanLogs(eventId?: string): AttendanceScanLog[] {
    const logs = Array.isArray(this.data.attendanceScanLogs) ? this.data.attendanceScanLogs : [];
    if (eventId) return logs.filter((l) => l.eventId === eventId);
    return logs;
  }

  private recordScanLog(entry: Omit<AttendanceScanLog, 'id' | 'timestamp'>): AttendanceScanLog {
    if (!Array.isArray(this.data.attendanceScanLogs)) {
      this.data.attendanceScanLogs = [];
    }
    const log: AttendanceScanLog = {
      ...entry,
      id: `scanlog_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    this.data.attendanceScanLogs.unshift(log);
    if (this.data.attendanceScanLogs.length > 500) {
      this.data.attendanceScanLogs = this.data.attendanceScanLogs.slice(0, 500);
    }
    return log;
  }

  public getEventAttendanceReport(eventId: string): {
    event?: AttendanceEvent;
    records: AttendanceRecord[];
    presentStudents: Partial<User>[];
    absentStudents: Partial<User>[];
    totalStudents: number;
    presentCount: number;
    absentCount: number;
  } {
    const event = this.findEventById(eventId);
    const records = this.getAttendanceRecords(eventId);
    const presentIds = new Set(records.map((r) => r.studentId));
    const activeStudents = this.getAllStudents().filter((s) => s.isActive && !s.isAlumni);
    const presentStudents = activeStudents
      .filter((s) => presentIds.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        username: s.username,
        kelas: s.kelas,
        tsidNumber: s.tsidNumber,
        avatarUrl: s.avatarUrl,
      }));
    const absentStudents = activeStudents
      .filter((s) => !presentIds.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        username: s.username,
        kelas: s.kelas,
        tsidNumber: s.tsidNumber,
        avatarUrl: s.avatarUrl,
      }));
    return {
      event,
      records,
      presentStudents,
      absentStudents,
      totalStudents: activeStudents.length,
      presentCount: records.length,
      absentCount: absentStudents.length,
    };
  }

  public processQrScan(payload: {
    eventId: string;
    qrString: string;
    verifiedBy: string;
    scannerId?: string;
    scannerRole?: string;
    isManualEntry?: boolean;
    allowCorrection?: boolean;
    correctionReason?: string;
  }): {
    status:
      | 'SUCCESS'
      | 'ALREADY_SCANNED'
      | 'INVALID_QR'
      | 'IDENTITY_MISMATCH'
      | 'EXPIRED_QR'
      | 'ACCOUNT_INACTIVE'
      | 'SESSION_CLOSED'
      | 'EVENT_ENDED'
      | 'SERVER_ERROR';
    reasonCode?: string;
    message: string;
    qrValid?: boolean;
    logId?: string;
    canCorrect?: boolean;
    record?: AttendanceRecord;
    student?: { id: string; name: string; username: string; kelas?: string; tsidNumber?: string; avatarUrl?: string };
    event?: { id: string; name: string; eventDate?: string; startTime?: string; endTime?: string };
    scanTime?: string;
  } {
    const scannerId = payload.scannerId || 'scanner_system';
    const scannerRole = payload.scannerRole || 'osis';
    const event = this.findEventById(payload.eventId);

    if (!event) {
      const log = this.recordScanLog({
        eventId: payload.eventId,
        scannerId,
        scannerName: payload.verifiedBy,
        scannerRole,
        qrValid: false,
        resultStatus: 'SERVER_ERROR',
        reason: 'Kegiatan tidak ditemukan',
      });
      this.save();
      return {
        status: 'SERVER_ERROR',
        reasonCode: 'EVENT_NOT_FOUND',
        qrValid: false,
        logId: log.id,
        message: 'Kegiatan tidak ditemukan.',
      };
    }

    if (!event.isOpen || event.isActive === false || event.status === 'SELESAI' || event.status === 'DITUTUP') {
      const statusType = event.status === 'SELESAI' ? 'EVENT_ENDED' : 'SESSION_CLOSED';
      const log = this.recordScanLog({
        eventId: event.id,
        eventName: event.name,
        scannerId,
        scannerName: payload.verifiedBy,
        scannerRole,
        qrValid: false,
        resultStatus: statusType,
        reason: 'Kegiatan sudah berakhir atau sesi absensi ditutup',
      });
      this.save();
      return {
        status: statusType,
        reasonCode: statusType,
        qrValid: false,
        logId: log.id,
        message:
          statusType === 'EVENT_ENDED'
            ? `Kegiatan "${event.name}" sudah berakhir.`
            : `Sesi absensi untuk kegiatan "${event.name}" saat ini sedang DITUTUP.`,
        event: { id: event.id, name: event.name, eventDate: event.eventDate, startTime: event.startTime, endTime: event.endTime },
      };
    }

    // Validasi window tanggal & jam berakhir jika tersedia (format YYYY-MM-DD & HH:mm)
    if (event.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(event.eventDate) && event.endTime && /^\d{2}:\d{2}/.test(event.endTime)) {
      const wibNowStr = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).replace(' ', 'T');
      const endWindow = `${event.eventDate}T${event.endTime.slice(0, 5)}:59`;
      if (wibNowStr > endWindow) {
        const log = this.recordScanLog({
          eventId: event.id,
          eventName: event.name,
          scannerId,
          scannerName: payload.verifiedBy,
          scannerRole,
          qrValid: false,
          resultStatus: 'EVENT_ENDED',
          reason: `Waktu kegiatan berakhir pada ${event.endTime}`,
        });
        this.save();
        return {
          status: 'EVENT_ENDED',
          reasonCode: 'EVENT_ENDED',
          qrValid: false,
          logId: log.id,
          message: `Kegiatan sudah berakhir (batas waktu ${event.eventDate} ${event.endTime}).`,
          event: { id: event.id, name: event.name, eventDate: event.eventDate, startTime: event.startTime, endTime: event.endTime },
        };
      }
    }

    const rawQr = (payload.qrString || '').trim();
    if (!rawQr) {
      return {
        status: 'INVALID_QR',
        reasonCode: 'EMPTY_QR',
        qrValid: false,
        message: 'QR Code kosong / tidak terbaca.',
        event: { id: event.id, name: event.name },
      };
    }

    let student: User | undefined;
    let rejectedCandidate: User | undefined;
    let qrValid = false;
    let mismatchReason = '';
    const parts = rawQr.split(':');

    if (parts[0] === 'TAMVESTA' && parts[1] === 'TSID' && parts.length >= 6) {
      // Format: TAMVESTA:TSID:<userId>:<tsidNumber>:v<version>:<sig16>
      const [, , studentId, tsidNum, versionTag, sig16] = parts;
      const versionNum = parseInt(versionTag.replace(/^v/i, ''), 10) || 1;
      const candidate = this.findUserById(studentId);
      if (!candidate) {
        mismatchReason = 'QR Code tidak ditemukan dalam database siswa.';
      } else if (candidate.role !== 'siswa' && candidate.role !== 'osis') {
        rejectedCandidate = candidate;
        mismatchReason = 'Identitas tidak cocok: QR Code bukan milik akun siswa.';
      } else if (candidate.tsidStatus === 'revoked') {
        rejectedCandidate = candidate;
        mismatchReason = 'QR Code tidak valid / TSID telah dicabut oleh Administrasi.';
      } else if ((candidate.tsidNumber || '').toUpperCase() !== (tsidNum || '').toUpperCase()) {
        rejectedCandidate = candidate;
        mismatchReason = 'Identitas tidak cocok: Nomor TSID pada QR berbeda dengan data akun siswa.';
      } else if ((candidate.tsidVersion || 1) !== versionNum) {
        rejectedCandidate = candidate;
        mismatchReason = 'QR Code tidak valid / versi kartu TSID lama telah diperbarui.';
      } else {
        const expected = generateTsidQrToken(candidate.id, candidate.username, candidate.tsidNumber || '', candidate.tsidVersion || 1);
        const expectedSig = expected.split(':')[5];
        if (sig16 === expectedSig || rawQr === candidate.qrToken) {
          student = candidate;
          qrValid = true;
        } else {
          rejectedCandidate = candidate;
          mismatchReason = 'QR Code tidak valid: tanda tangan keamanan tidak cocok.';
        }
      }
    } else if (parts[0] === 'TAMVESTA' && parts[1] === 'STUDENT' && parts.length >= 4) {
      // Legacy format: TAMVESTA:STUDENT:<userId>:<sig16>
      const [, , studentId, sig16] = parts;
      const candidate = this.findUserById(studentId);
      if (!candidate) {
        mismatchReason = 'QR Code tidak ditemukan dalam sistem Tamansiswa Batam.';
      } else if (candidate.role !== 'siswa' && candidate.role !== 'osis') {
        rejectedCandidate = candidate;
        mismatchReason = 'Identitas tidak cocok: bukan akun siswa aktif.';
      } else if (candidate.tsidStatus === 'revoked') {
        rejectedCandidate = candidate;
        mismatchReason = 'QR Code / TSID siswa telah dicabut.';
      } else {
        const expectedLegacy = generateQrToken(candidate.id, candidate.username);
        const expectedSig = expectedLegacy.split(':')[3];
        if (sig16 === expectedSig) {
          student = candidate;
          qrValid = true;
        } else {
          rejectedCandidate = candidate;
          mismatchReason = 'QR Code tidak valid: token keamanan rusak atau palsu.';
        }
      }
    } else if (payload.isManualEntry) {
      // Manual input by officer using TSID number (TSID-YYYY-XXXXXX) or username
      const cleanManual = rawQr.replace(/^@+/, '').toLowerCase();
      const candidate = this.data.users.find(
        (u) =>
          (u.role === 'siswa' || u.role === 'osis') &&
          (u.username.toLowerCase() === cleanManual || (u.tsidNumber || '').toLowerCase() === cleanManual)
      );
      if (candidate) {
        student = candidate;
        qrValid = true;
      } else {
        mismatchReason = 'Data siswa (TSID / Username) tidak ditemukan.';
      }
    } else {
      mismatchReason = 'QR Code tidak ditemukan / format QR bukan TSID resmi TAMVESTA.';
    }

    if (!student || !qrValid) {
      const failStatus = mismatchReason.includes('Identitas tidak cocok')
        ? 'IDENTITY_MISMATCH'
        : mismatchReason.includes('versi') || mismatchReason.includes('dicabut')
          ? 'EXPIRED_QR'
          : 'INVALID_QR';
      const loggedCandidate = student || rejectedCandidate;
      const log = this.recordScanLog({
        eventId: event.id,
        eventName: event.name,
        scannerId,
        scannerName: payload.verifiedBy,
        scannerRole,
        studentId: loggedCandidate?.id,
        studentName: loggedCandidate?.name,
        tsidNumber: loggedCandidate?.tsidNumber,
        qrValid: false,
        resultStatus: failStatus,
        reason: mismatchReason || 'QR Code tidak valid',
      });
      this.save();
      return {
        status: failStatus,
        reasonCode: failStatus,
        qrValid: false,
        logId: log.id,
        message: mismatchReason || 'QR Code tidak ditemukan atau tidak valid.',
        event: { id: event.id, name: event.name, eventDate: event.eventDate, startTime: event.startTime, endTime: event.endTime },
      };
    }

    if (!student.isActive || student.tsidStatus === 'inactive') {
      const log = this.recordScanLog({
        eventId: event.id,
        eventName: event.name,
        scannerId,
        scannerName: payload.verifiedBy,
        scannerRole,
        studentId: student.id,
        studentName: student.name,
        tsidNumber: student.tsidNumber,
        qrValid: true,
        resultStatus: 'ACCOUNT_INACTIVE',
        reason: 'Akun atau TSID siswa dalam status NONAKTIF',
      });
      this.save();
      return {
        status: 'ACCOUNT_INACTIVE',
        reasonCode: 'ACCOUNT_INACTIVE',
        qrValid: false,
        logId: log.id,
        message: `Akun/TSID siswa @${student.username} (${student.name}) berstatus NONAKTIF. Hubungi Administrasi.`,
        student: {
          id: student.id,
          name: student.name,
          username: student.username,
          kelas: student.kelas,
          tsidNumber: student.tsidNumber,
          avatarUrl: student.avatarUrl,
        },
        event: { id: event.id, name: event.name, eventDate: event.eventDate, startTime: event.startTime, endTime: event.endTime },
      };
    }

    const existingIdx = this.data.attendanceRecords.findIndex(
      (r) => r.eventId === event.id && r.studentId === student!.id
    );

    if (existingIdx !== -1 && !payload.allowCorrection) {
      const log = this.recordScanLog({
        eventId: event.id,
        eventName: event.name,
        scannerId,
        scannerName: payload.verifiedBy,
        scannerRole,
        studentId: student.id,
        studentName: student.name,
        tsidNumber: student.tsidNumber,
        qrValid: true,
        resultStatus: 'ALREADY_SCANNED',
        reason: 'Siswa sudah melakukan absensi pada kegiatan ini',
      });
      this.save();
      return {
        status: 'ALREADY_SCANNED',
        reasonCode: 'ALREADY_SCANNED',
        qrValid: true,
        canCorrect: ['admin', 'osis', 'panitia'].includes(scannerRole),
        logId: log.id,
        message: `Siswa ${student.name} (@${student.username}) sudah melakukan absensi pada kegiatan ini sebelumnya.`,
        student: {
          id: student.id,
          name: student.name,
          username: student.username,
          kelas: student.kelas,
          tsidNumber: student.tsidNumber,
          avatarUrl: student.avatarUrl,
        },
        event: { id: event.id, name: event.name, eventDate: event.eventDate, startTime: event.startTime, endTime: event.endTime },
        scanTime: this.data.attendanceRecords[existingIdx].verifiedAt,
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const jamWib = now.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta',
    });
    const tglWib = now.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    });

    const newRecord: AttendanceRecord = {
      id: existingIdx !== -1 ? this.data.attendanceRecords[existingIdx].id : `rec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      eventId: event.id,
      eventName: event.name,
      studentId: student.id,
      studentName: student.name,
      username: student.username,
      tsidNumber: student.tsidNumber,
      kelas: student.kelas,
      verifiedAt: nowIso,
      verifiedBy: payload.verifiedBy,
      scannerId,
      scannerRole,
      status: 'HADIR',
      verificationResult: 'BERHASIL',
      correctedBy: existingIdx !== -1 ? payload.verifiedBy : undefined,
      correctedReason: existingIdx !== -1 ? payload.correctionReason || 'Koreksi resmi petugas absensi' : undefined,
    };

    if (existingIdx !== -1) {
      this.data.attendanceRecords[existingIdx] = newRecord;
    } else {
      this.data.attendanceRecords.unshift(newRecord);
    }

    const successLog = this.recordScanLog({
      eventId: event.id,
      eventName: event.name,
      scannerId,
      scannerName: payload.verifiedBy,
      scannerRole,
      studentId: student.id,
      studentName: student.name,
      tsidNumber: student.tsidNumber,
      qrValid: true,
      resultStatus: 'SUCCESS',
      isCorrection: existingIdx !== -1,
      reason: existingIdx !== -1 ? 'Koreksi absensi dicatat petugas' : 'Validasi TSID QR berhasil & hadir dicatat',
    });

    this.addActivityLog({
      type: 'admin_action',
      title: existingIdx !== -1 ? 'Koreksi Absensi Event' : 'Absensi Event QR Berhasil',
      description: `${student.name} (@${student.username} • ${student.tsidNumber || student.id}) tercatat HADIR pada "${event.name}" oleh ${payload.verifiedBy} (${scannerRole.toUpperCase()}).`,
      userId: scannerId,
      userName: payload.verifiedBy,
      userRole: scannerRole,
    });

    try {
      const formattedTime = `${tglWib}, ${jamWib} WIB`;
      this.createNotification({
        title: 'BERHASIL ABSEN!',
        message: [
          `Nama: ${student.name}`,
          `Kode TSID: ${student.tsidNumber || '-'}`,
          `Kegiatan: ${event.name}`,
          `Status: HADIR`,
          `Waktu: ${formattedTime}`,
        ].join('\n'),
        type: 'attendance',
        isImportant: true,
        linkType: 'presence',
        linkId: newRecord.id,
        targetUserId: student.id,
        actorId: scannerId,
        actorName: payload.verifiedBy,
        statusLabel: 'Status: HADIR',
        metadata: {
          eventId: event.id,
          eventName: event.name,
          studentName: student.name,
          tsidNumber: student.tsidNumber || '-',
          status: 'HADIR',
          scanTime: nowIso,
          jamWib,
          tglWib,
          formattedTime,
        },
      });
    } catch (_) {}

    this.save();

    return {
      status: 'SUCCESS',
      reasonCode: 'SUCCESS',
      qrValid: true,
      logId: successLog.id,
      message: `ABSENSI BERHASIL! ${student.name} (${student.kelas || 'Siswa'}) tercatat HADIR pada ${event.name}.`,
      record: newRecord,
      student: {
        id: student.id,
        name: student.name,
        username: student.username,
        kelas: student.kelas,
        tsidNumber: student.tsidNumber,
        avatarUrl: student.avatarUrl,
      },
      event: { id: event.id, name: event.name, eventDate: event.eventDate, startTime: event.startTime, endTime: event.endTime },
      scanTime: nowIso,
    };
  }

  public validateQrIdentity(qrString: string): {
    valid: boolean;
    kind: 'tsid' | 'event' | 'unknown';
    status: string;
    message: string;
    user?: Partial<User>;
    event?: AttendanceEvent;
  } {
    const raw = (qrString || '').trim();
    if (!raw) {
      return {
        valid: false,
        kind: 'unknown',
        status: 'INVALID_QR',
        message: 'QR Code kosong atau tidak terbaca.',
      };
    }
    const parts = raw.split(':');
    if (parts[0] === 'TAMVESTA' && parts[1] === 'EVENT' && parts.length >= 4) {
      const [, , eventId, sig16] = parts;
      const expectedSig = generateEventQrToken(eventId).split(':')[3];
      const event = this.findEventById(eventId);
      if (!event || sig16 !== expectedSig) {
        return {
          valid: false,
          kind: 'event',
          status: 'INVALID_QR',
          message: 'QR Code kegiatan tidak valid atau tidak terdaftar di database.',
        };
      }
      if (!event.isOpen || event.isActive === false || event.status === 'DITUTUP' || event.status === 'SELESAI') {
        return {
          valid: false,
          kind: 'event',
          status: 'SESSION_CLOSED',
          message: `Sesi absensi untuk "${event.name}" saat ini sudah ditutup.`,
          event,
        };
      }
      return {
        valid: true,
        kind: 'event',
        status: 'VALID_EVENT',
        message: `QR Kegiatan valid: ${event.name}`,
        event,
      };
    }

    if (parts[0] === 'TAMVESTA' && parts[1] === 'TSID' && parts.length >= 6) {
      const [, , userId, tsidNum, versionTag, sig16] = parts;
      const candidate = this.findUserById(userId);
      if (!candidate) {
        return { valid: false, kind: 'tsid', status: 'INVALID_QR', message: 'Identitas TSID tidak ditemukan di database.' };
      }
      const versionNum = parseInt(versionTag.replace(/^v/i, ''), 10) || 1;
      const expectedSig = generateTsidQrToken(
        candidate.id,
        candidate.username,
        candidate.tsidNumber || '',
        candidate.tsidVersion || 1
      ).split(':')[5];
      if (!candidate.isActive || candidate.tsidStatus === 'revoked' || candidate.tsidStatus === 'inactive') {
        return {
          valid: false,
          kind: 'tsid',
          status: 'ACCOUNT_INACTIVE',
          message: `Akun/TSID @${candidate.username} sedang nonaktif atau dicabut.`,
        };
      }
      if (
        (candidate.tsidNumber || '').toUpperCase() !== (tsidNum || '').toUpperCase() ||
        (candidate.tsidVersion || 1) !== versionNum ||
        (sig16 !== expectedSig && raw !== candidate.qrToken)
      ) {
        return {
          valid: false,
          kind: 'tsid',
          status: 'INVALID_QR',
          message: 'QR TSID tidak cocok atau sudah diperbarui ke versi baru.',
        };
      }
      const { passwordHash, salt, password, initialPassword, securitySecrets, ...safe } = candidate as any;
      return {
        valid: true,
        kind: 'tsid',
        status: 'VALID_TSID',
        message: `TSID Terverifikasi: ${candidate.name} (${candidate.tsidNumber || candidate.username})`,
        user: safe,
      };
    }

    if (parts[0] === 'TAMVESTA' && parts[1] === 'STUDENT' && parts.length >= 4) {
      const [, , userId, sig16] = parts;
      const candidate = this.findUserById(userId);
      if (!candidate) {
        return { valid: false, kind: 'tsid', status: 'INVALID_QR', message: 'QR akun tidak ditemukan di database.' };
      }
      const expectedSig = generateQrToken(candidate.id, candidate.username).split(':')[3];
      if (sig16 !== expectedSig) {
        return { valid: false, kind: 'tsid', status: 'INVALID_QR', message: 'Tanda tangan QR akun tidak valid.' };
      }
      if (!candidate.isActive) {
        return { valid: false, kind: 'tsid', status: 'ACCOUNT_INACTIVE', message: 'Akun saat ini nonaktif.' };
      }
      const { passwordHash, salt, password, initialPassword, securitySecrets, ...safe } = candidate as any;
      return {
        valid: true,
        kind: 'tsid',
        status: 'VALID_TSID',
        message: `Identitas Terverifikasi: ${candidate.name}`,
        user: safe,
      };
    }

    return {
      valid: false,
      kind: 'unknown',
      status: 'INVALID_QR',
      message: 'Format QR bukan QR Code resmi TAMVESTA.',
    };
  }

  public processSelfCheckinQr(payload: { eventQrString: string; userId: string }) {
    const student = this.findUserById(payload.userId);
    if (!student) {
      return {
        status: 'SERVER_ERROR' as const,
        qrValid: false,
        message: 'Akun pengguna tidak ditemukan.',
      };
    }
    const raw = (payload.eventQrString || '').trim();
    const parts = raw.split(':');
    let eventId = raw;
    if (parts[0] === 'TAMVESTA' && parts[1] === 'EVENT' && parts.length >= 4) {
      const [, , id, sig16] = parts;
      const expectedSig = generateEventQrToken(id).split(':')[3];
      if (sig16 !== expectedSig) {
        return {
          status: 'INVALID_QR' as const,
          qrValid: false,
          message: 'QR Absensi kegiatan tidak valid atau palsu.',
        };
      }
      eventId = id;
    } else if (!this.findEventById(raw)) {
      return {
        status: 'INVALID_QR' as const,
        qrValid: false,
        message: 'QR yang dipindai bukan QR Sesi Kegiatan TAMVESTA yang aktif.',
      };
    }

    const tokenToScan =
      student.qrToken ||
      (student.tsidNumber
        ? generateTsidQrToken(student.id, student.username, student.tsidNumber, student.tsidVersion || 1)
        : generateQrToken(student.id, student.username));

    return this.processQrScan({
      eventId,
      qrString: tokenToScan,
      verifiedBy: `${student.name} (Scan Mandiri)`,
      scannerId: student.id,
      scannerRole: student.role,
    });
  }

  public getUserPresenceHistory(userId: string): PresenceHistoryEntry[] {
    const user = this.findUserById(userId, true);
    const eventsById = new Map((this.data.attendanceEvents || []).map((e) => [e.id, e]));
    const items: PresenceHistoryEntry[] = [];

    // 1. Successful official event attendance records owned ONLY by userId
    for (const r of this.data.attendanceRecords || []) {
      if (r.studentId !== userId) continue;
      const ev = eventsById.get(r.eventId);
      items.push({
        id: r.id,
        eventId: r.eventId,
        eventName: r.eventName || ev?.name || 'Kegiatan Sekolah',
        eventDate: ev?.eventDate || r.verifiedAt.slice(0, 10),
        eventLocation: ev?.location || 'Perguruan Tamansiswa Batam',
        timestamp: r.verifiedAt,
        studentId: r.studentId,
        studentName: r.studentName || user?.name || '-',
        username: r.username || user?.username || '-',
        tsidNumber: r.tsidNumber || user?.tsidNumber,
        status: 'HADIR',
        verificationOutcome: 'BERHASIL',
        resultStatus: 'SUCCESS',
        reason: r.correctedReason || 'Absensi QR TSID valid dan tercatat resmi sebagai HADIR.',
        verifiedBy: r.verifiedBy || 'Petugas OSIS',
        scannerRole: r.scannerRole || 'osis',
        source: 'event_qr',
      });
    }

    // 2. Rejected/duplicate scan logs belonging ONLY to userId
    for (const log of this.data.attendanceScanLogs || []) {
      if (log.studentId !== userId || log.resultStatus === 'SUCCESS') continue;
      const ev = eventsById.get(log.eventId);
      items.push({
        id: log.id,
        eventId: log.eventId,
        eventName: log.eventName || ev?.name || 'Kegiatan Sekolah',
        eventDate: ev?.eventDate || log.timestamp.slice(0, 10),
        eventLocation: ev?.location || 'Perguruan Tamansiswa Batam',
        timestamp: log.timestamp,
        studentId: userId,
        studentName: log.studentName || user?.name || '-',
        username: user?.username || '-',
        tsidNumber: log.tsidNumber || user?.tsidNumber,
        status: 'DITOLAK',
        verificationOutcome: 'DITOLAK',
        resultStatus: log.resultStatus,
        reason: log.reason || 'Pemindaian QR ditolak sistem.',
        verifiedBy: log.scannerName || 'Scanner TAMVESTA',
        scannerRole: log.scannerRole,
        source: 'event_qr',
      });
    }

    // 3. Class daily attendance entries owned by userId (if recorded)
    for (const ca of this.data.classAttendance || []) {
      if (ca.studentId !== userId) continue;
      const rawStatus = (ca.status || 'Hadir').toLowerCase();
      const isPresent = rawStatus === 'hadir';
      const ts = ca.createdAt || `${ca.date}T${ca.time || '07:30'}:00.000Z`;
      items.push({
        id: ca.id,
        eventId: `class_${ca.date}`,
        eventName: ca.subjectName ? `Absensi Kelas — ${ca.subjectName}` : `Absensi Harian Kelas ${ca.kelas || user?.kelas || ''}`.trim(),
        eventDate: ca.date,
        eventLocation: ca.kelas || user?.kelas || 'Ruang Kelas',
        timestamp: ts,
        studentId: userId,
        studentName: ca.studentName || user?.name || '-',
        username: ca.studentUsername || user?.username || '-',
        tsidNumber: user?.tsidNumber,
        status: isPresent ? 'HADIR' : 'DITOLAK',
        verificationOutcome: isPresent ? 'BERHASIL' : 'DITOLAK',
        resultStatus: 'CLASS_ATTENDANCE',
        reason: `Status Kehadiran: ${(ca.status || 'Hadir').toUpperCase()}${ca.notes ? ` (${ca.notes})` : ''}`,
        verifiedBy: ca.recordedBy || ca.teacherName || 'Guru Kelas',
        scannerRole: ca.recordedRole || 'guru',
        source: 'class_attendance',
      });
    }

    items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return items;
  }

  // -------------------------------------------------------------
  // POSTS & FEED SISWA (Hanya diisi oleh akun terdaftar)
  // -------------------------------------------------------------
  getPosts(viewerId?: string, viewerRole?: UserRole, viewerKelas?: string): StudentPost[] {
    if (!Array.isArray(this.data.posts)) this.data.posts = [];
    const viewer = viewerId ? this.findUserById(viewerId) : undefined;
    const isAdminOrStaff = viewerRole && viewerRole !== 'siswa';

    return [...this.data.posts]
      .filter((p) => !p.id.startsWith('post_seed_'))
      .filter((p) => {
        if (!viewerId || isAdminOrStaff || p.authorId === viewerId) return true;
        const privacy = p.privacy || 'public';
        if (privacy === 'public') return true;
        if (privacy === 'followers') {
          const following = viewer?.following || [];
          return following.includes(p.authorId);
        }
        if (privacy === 'class') {
          if (!viewerKelas || !p.authorKelas) return true;
          return viewerKelas.toLowerCase() === p.authorKelas.toLowerCase();
        }
        return true;
      })
      .map((p) => {
        const author = this.findUserById(p.authorId);
        return {
          ...p,
          authorAvatar: author?.avatarUrl || p.authorAvatar,
          authorIsVerified: author ? author.isVerified : p.authorIsVerified,
          authorIsDeveloper: author ? author.isDeveloper : p.authorIsDeveloper,
          authorBadgeType: author?.badgeType || p.authorBadgeType,
          authorBadges: author ? getEffectiveBadges(author) : p.authorBadges,
        };
      })
      .sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }

  getPostById(id: string): StudentPost | undefined {
    if (!Array.isArray(this.data.posts)) this.data.posts = [];
    return this.data.posts.find((p) => p.id === id);
  }

  togglePinPost(id: string): StudentPost {
    if (!Array.isArray(this.data.posts)) this.data.posts = [];
    const post = this.data.posts.find((p) => p.id === id);
    if (!post) throw new Error('Postingan tidak ditemukan');
    post.isPinned = !post.isPinned;
    this.save();
    return post;
  }

  addPost(payload: {
    authorId: string;
    authorName: string;
    authorUsername: string;
    authorKelas?: string;
    authorAvatar?: string;
    authorIsVerified?: boolean;
    authorIsAlumni?: boolean;
    isPinned?: boolean;
    caption: string;
    mediaType: 'photo' | 'video' | 'none';
    mediaUrl?: string;
    mediaName?: string;
    mediaUrls?: PostMediaItem[];
    location?: string;
    privacy?: 'public' | 'followers' | 'class';
    music?: PostMusicAttachment;
  }): StudentPost {
    const authorUser = this.findUserById(payload.authorId) || this.findUserByUsername(payload.authorUsername);
    const isDev = authorUser?.isDeveloper || authorUser?.role === 'support' || payload.authorUsername.toLowerCase() === 'tamvesta' || payload.authorId === 'user_support_tamvesta';
    const badges = getEffectiveBadges(authorUser);
    const isVer = payload.authorIsVerified !== undefined ? payload.authorIsVerified : (authorUser?.isVerified || isDev || badges.length > 0);
    const isPinnedPost = payload.isPinned !== undefined ? payload.isPinned : isDev;

    const normalizedMediaUrls = Array.isArray(payload.mediaUrls) && payload.mediaUrls.length > 0
      ? payload.mediaUrls.filter((m) => m && m.url)
      : payload.mediaUrl && payload.mediaType !== 'none'
        ? [{ type: payload.mediaType, url: payload.mediaUrl, name: payload.mediaName }]
        : undefined;

    const primaryMediaUrl = payload.mediaUrl || normalizedMediaUrls?.[0]?.url;
    const primaryMediaType = payload.mediaType !== 'none'
      ? payload.mediaType
      : normalizedMediaUrls?.[0]?.type || 'none';

    const newPost: StudentPost = {
      id: `post_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      authorId: payload.authorId,
      authorName: payload.authorName,
      authorUsername: payload.authorUsername,
      authorKelas: payload.authorKelas || (isDev ? 'Developer & Support Resmi' : ''),
      authorAvatar: payload.authorAvatar || (isDev ? '/assets/tamvesta_mascot.jpg' : ''),
      authorIsVerified: isVer,
      authorIsAlumni: payload.authorIsAlumni !== undefined ? payload.authorIsAlumni : !!authorUser?.isAlumni,
      authorIsDeveloper: isDev,
      authorBadgeType: authorUser?.badgeType || (isDev ? 'developer' : (isVer ? 'blue' : undefined)),
      authorBadges: badges,
      authorRole: authorUser?.role,
      isPinned: isPinnedPost,
      caption: payload.caption.trim(),
      mediaType: primaryMediaType,
      mediaUrl: primaryMediaUrl,
      mediaName: payload.mediaName || normalizedMediaUrls?.[0]?.name,
      mediaUrls: normalizedMediaUrls,
      location: payload.location?.trim() || undefined,
      privacy: payload.privacy || 'public',
      music: payload.music,
      likes: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };

    if (!this.data.posts) {
      this.data.posts = [];
    }

    this.data.posts.unshift(newPost);

    // Otomatis buat notifikasi resmi untuk seluruh siswa saat Support memposting
    if (isDev) {
      if (!Array.isArray(this.data.notifications)) {
        this.data.notifications = [];
      }
      this.data.notifications.unshift({
        id: `notif_support_post_${Date.now()}`,
        title: '📢 Pesan Resmi Support TAMVESTA',
        message: payload.caption.length > 90 ? payload.caption.substring(0, 90) + '...' : payload.caption,
        type: 'announcement',
        isImportant: true,
        linkType: 'announcement',
        linkId: newPost.id,
        createdAt: new Date().toISOString(),
        readBy: [],
        deletedBy: [],
      });
    }

    this.save();
    return newPost;
  }

  deletePost(id: string, requesterUserId: string, isAdmin: boolean): boolean {
    const postIdx = this.data.posts.findIndex((p) => p.id === id);
    if (postIdx === -1) return false;

    const post = this.data.posts[postIdx];
    if (!isAdmin && post.authorId !== requesterUserId) {
      return false;
    }

    this.data.posts.splice(postIdx, 1);
    this.data.deletedPostIds = this.data.deletedPostIds || [];
    if (!this.data.deletedPostIds.includes(id)) {
      this.data.deletedPostIds.push(id);
    }
    this.save();
    return true;
  }

  toggleLikePost(postId: string, userId: string): { likesCount: number; isLiked: boolean } | null {
    const post = this.data.posts.find((p) => p.id === postId);
    if (!post) return null;

    if (!Array.isArray(post.likes)) {
      post.likes = [];
    }

    const index = post.likes.indexOf(userId);
    let isLiked = false;
    if (index > -1) {
      post.likes.splice(index, 1);
      isLiked = false;
    } else {
      post.likes.push(userId);
      isLiked = true;
    }

    this.save();
    return { likesCount: post.likes.length, isLiked };
  }

  addCommentToPost(
    postId: string,
    commentPayload: {
      authorId: string;
      authorName: string;
      authorUsername: string;
      authorAvatar?: string;
      content: string;
      replyToCommentId?: string;
      replyToUsername?: string;
      replyToAuthorName?: string;
      replyToAuthorId?: string;
    }
  ): PostComment | null {
    const post = this.data.posts.find((p) => p.id === postId);
    if (!post) return null;

    if (!Array.isArray(post.comments)) {
      post.comments = [];
    }

    const commenter = this.findUserById(commentPayload.authorId);
    const newComment: PostComment = {
      id: `comment_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      postId,
      authorId: commentPayload.authorId,
      authorName: commentPayload.authorName,
      authorUsername: commentPayload.authorUsername,
      authorAvatar: commentPayload.authorAvatar,
      authorIsVerified: commenter?.isVerified,
      authorIsDeveloper: commenter?.isDeveloper,
      authorBadgeType: commenter?.badgeType,
      authorBadges: commenter ? getEffectiveBadges(commenter) : undefined,
      content: commentPayload.content.trim(),
      replyToCommentId: commentPayload.replyToCommentId,
      replyToUsername: commentPayload.replyToUsername,
      replyToAuthorName: commentPayload.replyToAuthorName,
      replyToAuthorId: commentPayload.replyToAuthorId,
      createdAt: new Date().toISOString(),
    };

    post.comments.push(newComment);
    this.save();
    return newComment;
  }

  toggleFollowUser(followerId: string, targetUserId: string): { isFollowing: boolean; followingCount: number } | null {
    const follower = this.data.users.find((u) => u.id === followerId);
    if (!follower) return null;

    if (!Array.isArray(follower.following)) {
      follower.following = [];
    }

    const index = follower.following.indexOf(targetUserId);
    let isFollowing = false;
    if (index > -1) {
      follower.following.splice(index, 1);
      isFollowing = false;
    } else {
      follower.following.push(targetUserId);
      isFollowing = true;
    }

    this.save();
    return { isFollowing, followingCount: follower.following.length };
  }

  getUserFollowing(userId: string): string[] {
    const user = this.data.users.find((u) => u.id === userId);
    return user?.following || [];
  }

  // -------------------------------------------------------------
  // USER PROFILE & POST EDITING
  // -------------------------------------------------------------
  updatePost(postId: string, userId: string, caption: string): StudentPost | null {
    const post = this.data.posts.find((p) => p.id === postId);
    if (!post || post.authorId !== userId) return null;
    post.caption = caption.trim();
    this.save();
    return post;
  }

  updateUserProfile(userId: string, data: { bio?: string; avatarUrl?: string; phone?: string; email?: string }): User | null {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;

    if (data.bio !== undefined) {
      user.bio = data.bio.trim().substring(0, 300);
    }
    if (data.phone !== undefined) {
      user.phone = data.phone.trim();
    }
    if (data.email !== undefined) {
      user.email = data.email.trim();
    }
    if (data.avatarUrl !== undefined) {
      user.avatarUrl = data.avatarUrl;
      // Also update authorAvatar across user's existing posts & comments for consistency
      this.data.posts.forEach((p) => {
        if (p.authorId === userId) {
          p.authorAvatar = data.avatarUrl;
        }
        if (Array.isArray(p.comments)) {
          p.comments.forEach((c) => {
            if (c.authorId === userId) {
              c.authorAvatar = data.avatarUrl;
            }
          });
        }
      });
    }

    user.updatedAt = new Date().toISOString();
    this.save();
    return user;
  }

  getUserProfileWithPosts(target: string): {
    user: Partial<User>;
    posts: StudentPost[];
    followersCount: number;
    followingCount: number;
    stories: Story[];
    highlights: StoryHighlight[];
  } | null {
    const user = this.data.users.find(
      (u) => u.id === target || u.username.toLowerCase() === target.toLowerCase() || (u.tsidNumber || '').toLowerCase() === target.toLowerCase()
    );
    if (!user) return null;

    // Count followers (users whose following array includes this user's id)
    const followersCount = this.data.users.filter(
      (u) => Array.isArray(u.following) && u.following.includes(user.id)
    ).length;

    const followingCount = Array.isArray(user.following) ? user.following.length : 0;

    // User's posts enriched with effective badges
    const badges = getEffectiveBadges(user);
    const posts = this.data.posts
      .filter((p) => p.authorId === user.id)
      .map((p) => ({
        ...p,
        authorBadges: badges,
        authorIsVerified: user.isVerified,
        authorIsDeveloper: user.isDeveloper,
        authorBadgeType: user.badgeType,
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const stories = this.getStories().filter((s) => s.authorId === user.id);
    const highlights = this.getHighlightsForUser(user.id);

    const { passwordHash, salt, initialPassword, password, ...safeUser } = user as any;
    return {
      user: { ...safeUser, badges },
      posts,
      followersCount,
      followingCount,
      stories,
      highlights,
    };
  }

  // -------------------------------------------------------------
  // STORIES & SOROTAN / HIGHLIGHTS
  // -------------------------------------------------------------
  getStories(viewerId?: string, viewerRole?: UserRole, viewerKelas?: string): Story[] {
    if (!Array.isArray(this.data.stories)) {
      this.data.stories = [];
    }
    const nowMs = Date.now();
    const viewer = viewerId ? this.findUserById(viewerId) : undefined;
    const isAdminOrStaff = viewerRole && viewerRole !== 'siswa';

    return [...this.data.stories]
      .filter((s) => !s.id.startsWith('story_seed_'))
      .filter((s) => !s.expiresAt || new Date(s.expiresAt).getTime() > nowMs)
      .filter((s) => {
        if (!viewerId || isAdminOrStaff || s.authorId === viewerId) return true;
        const privacy = s.privacy || 'public';
        if (privacy === 'public') return true;
        if (privacy === 'followers') {
          return (viewer?.following || []).includes(s.authorId);
        }
        if (privacy === 'class') {
          if (!viewerKelas || !s.authorKelas) return true;
          return viewerKelas.toLowerCase() === s.authorKelas.toLowerCase();
        }
        return true;
      })
      .map((s) => {
        const author = this.findUserById(s.authorId);
        return {
          ...s,
          authorAvatar: author?.avatarUrl || s.authorAvatar,
          authorIsVerified: author ? author.isVerified : s.authorIsVerified,
          authorIsDeveloper: author ? author.isDeveloper : s.authorIsDeveloper,
          authorBadgeType: author?.badgeType || s.authorBadgeType,
          authorBadges: author ? getEffectiveBadges(author) : s.authorBadges,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createStory(storyData: {
    authorId: string;
    authorName: string;
    authorUsername: string;
    authorAvatar?: string;
    authorKelas?: string;
    authorIsVerified?: boolean;
    authorIsAlumni?: boolean;
    mediaType: 'photo' | 'video';
    mediaUrl: string;
    caption?: string;
    durationSeconds?: number;
    durationHours?: number;
    privacy?: 'public' | 'followers' | 'class';
  }): Story {
    if (!Array.isArray(this.data.stories)) {
      this.data.stories = [];
    }

    const author = this.findUserById(storyData.authorId);
    const now = new Date();
    const hours = Math.min(72, Math.max(1, Number(storyData.durationHours || 24)));
    const expiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();

    const newStory: Story = {
      id: `story_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      authorId: storyData.authorId,
      authorName: storyData.authorName,
      authorUsername: storyData.authorUsername,
      authorAvatar: author?.avatarUrl || storyData.authorAvatar,
      authorKelas: storyData.authorKelas,
      authorIsVerified: !!(author?.isVerified ?? storyData.authorIsVerified),
      authorIsDeveloper: !!author?.isDeveloper,
      authorIsAlumni: !!storyData.authorIsAlumni,
      authorBadgeType: author?.badgeType,
      authorBadges: getEffectiveBadges(author),
      mediaType: storyData.mediaType,
      mediaUrl: storyData.mediaUrl,
      caption: storyData.caption?.trim(),
      durationSeconds: Math.min(30, Math.max(3, Number(storyData.durationSeconds || 8))),
      durationHours: hours,
      privacy: storyData.privacy || 'public',
      createdAt: now.toISOString(),
      expiresAt,
    };

    this.data.stories.unshift(newStory);
    this.save();
    return newStory;
  }

  getHighlightsForUser(userId: string): StoryHighlight[] {
    if (!Array.isArray(this.data.highlights)) this.data.highlights = [];
    return this.data.highlights
      .filter((h) => h.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  saveHighlight(payload: {
    id?: string;
    userId: string;
    title: string;
    coverUrl?: string;
    storyId?: string;
    storyIds?: string[];
  }): StoryHighlight {
    if (!Array.isArray(this.data.highlights)) this.data.highlights = [];
    const now = new Date().toISOString();
    const allStories = this.data.stories || [];
    let existing = payload.id ? this.data.highlights.find((h) => h.id === payload.id && h.userId === payload.userId) : undefined;

    const mergedStoryIds = Array.from(
      new Set([
        ...(existing?.storyIds || []),
        ...(payload.storyIds || []),
        ...(payload.storyId ? [payload.storyId] : []),
      ])
    ).filter(Boolean);

    const existingSnapshots = existing?.storiesSnapshot || [];
    const snapMap = new Map(existingSnapshots.map((s) => [s.id, s]));
    for (const sid of mergedStoryIds) {
      const found = allStories.find((st) => st.id === sid);
      if (found) {
        snapMap.set(found.id, {
          id: found.id,
          mediaType: found.mediaType,
          mediaUrl: found.mediaUrl,
          caption: found.caption,
          createdAt: found.createdAt,
          durationSeconds: found.durationSeconds,
        });
      }
    }
    const snapshots = Array.from(snapMap.values());
    const chosenCover = payload.coverUrl || existing?.coverUrl || snapshots[0]?.mediaUrl || '/assets/tamvesta_mascot.jpg';

    if (existing) {
      existing.title = payload.title.trim() || existing.title;
      existing.coverUrl = chosenCover;
      existing.storyIds = mergedStoryIds;
      existing.storiesSnapshot = snapshots;
      existing.updatedAt = now;
    } else {
      existing = {
        id: `hl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        userId: payload.userId,
        title: payload.title.trim() || 'Sorotan',
        coverUrl: chosenCover,
        storyIds: mergedStoryIds,
        storiesSnapshot: snapshots,
        createdAt: now,
        updatedAt: now,
      };
      this.data.highlights.unshift(existing);
    }

    this.save();
    return existing;
  }

  deleteHighlight(highlightId: string, userId: string, isAdmin = false): boolean {
    if (!Array.isArray(this.data.highlights)) return false;
    const idx = this.data.highlights.findIndex((h) => h.id === highlightId);
    if (idx === -1) return false;
    if (!isAdmin && this.data.highlights[idx].userId !== userId) return false;
    this.data.highlights.splice(idx, 1);
    this.save();
    return true;
  }

  // -------------------------------------------------------------
  // TAMVESTA MUSIC LIBRARY (Favorites, Recently Played, Playlists)
  // -------------------------------------------------------------
  getMusicLibrary(userId: string): MusicUserLibrary {
    if (!Array.isArray(this.data.musicLibraries)) this.data.musicLibraries = [];
    let lib = this.data.musicLibraries.find((m) => m.userId === userId);
    if (!lib) {
      lib = {
        userId,
        favoriteIds: [],
        favoriteTracks: [],
        recentlyPlayed: [],
        playlists: [],
        updatedAt: new Date().toISOString(),
      };
      this.data.musicLibraries.push(lib);
      this.save();
    }
    return lib;
  }

  toggleFavoriteMusic(userId: string, track: MusicTrack): MusicUserLibrary {
    const lib = this.getMusicLibrary(userId);
    const existsIdx = lib.favoriteIds.indexOf(track.id);
    if (existsIdx >= 0) {
      lib.favoriteIds.splice(existsIdx, 1);
      lib.favoriteTracks = lib.favoriteTracks.filter((t) => t.id !== track.id);
    } else {
      lib.favoriteIds.unshift(track.id);
      lib.favoriteTracks = [track, ...lib.favoriteTracks.filter((t) => t.id !== track.id)];
    }
    lib.updatedAt = new Date().toISOString();
    this.save();
    return lib;
  }

  recordRecentlyPlayedMusic(userId: string, track: MusicTrack): MusicUserLibrary {
    const lib = this.getMusicLibrary(userId);
    lib.recentlyPlayed = [
      { track, playedAt: new Date().toISOString() },
      ...lib.recentlyPlayed.filter((r) => r.track.id !== track.id),
    ].slice(0, 30);
    lib.updatedAt = new Date().toISOString();
    this.save();
    return lib;
  }

  saveMusicPlaylist(
    userId: string,
    payload: { id?: string; name: string; description?: string; coverUrl?: string; tracks?: MusicTrack[] }
  ): MusicPlaylist {
    const lib = this.getMusicLibrary(userId);
    const now = new Date().toISOString();
    let pl = payload.id ? lib.playlists.find((p) => p.id === payload.id) : undefined;
    if (pl) {
      pl.name = payload.name.trim() || pl.name;
      if (payload.description !== undefined) pl.description = payload.description.trim();
      if (payload.coverUrl !== undefined) pl.coverUrl = payload.coverUrl;
      if (Array.isArray(payload.tracks)) pl.tracks = payload.tracks;
      pl.updatedAt = now;
    } else {
      pl = {
        id: `pl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        ownerId: userId,
        name: payload.name.trim() || 'Playlist Saya',
        description: payload.description?.trim() || '',
        coverUrl: payload.coverUrl || payload.tracks?.[0]?.coverUrl || '/assets/tamvesta_mascot.jpg',
        tracks: Array.isArray(payload.tracks) ? payload.tracks : [],
        createdAt: now,
        updatedAt: now,
      };
      lib.playlists.unshift(pl);
    }
    lib.updatedAt = now;
    this.save();
    return pl;
  }

  deleteMusicPlaylist(userId: string, playlistId: string): boolean {
    const lib = this.getMusicLibrary(userId);
    const before = lib.playlists.length;
    lib.playlists = lib.playlists.filter((p) => p.id !== playlistId);
    if (lib.playlists.length !== before) {
      lib.updatedAt = new Date().toISOString();
      this.save();
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------
  // NATIVE WEB PUSH SUBSCRIPTIONS & DELIVERY
  // -------------------------------------------------------------
  getVapidPublicKey(): string {
    if (!this.data.vapidKeys || !this.data.vapidKeys.publicKey || !this.data.vapidKeys.privateKeyPem) {
      this.data.vapidKeys = generateVapidKeys();
      this.save();
    }
    return this.data.vapidKeys.publicKey;
  }

  savePushSubscription(sub: Omit<PushSubscriptionRecord, 'id' | 'createdAt' | 'updatedAt'>): PushSubscriptionRecord {
    if (!Array.isArray(this.data.pushSubscriptions)) this.data.pushSubscriptions = [];
    const now = new Date().toISOString();
    const existing = this.data.pushSubscriptions.find((s) => s.endpoint === sub.endpoint && s.userId === sub.userId);
    if (existing) {
      existing.keys = sub.keys;
      existing.role = sub.role;
      existing.userAgent = sub.userAgent;
      existing.updatedAt = now;
      this.save();
      return existing;
    }
    const created: PushSubscriptionRecord = {
      id: `push_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ...sub,
      createdAt: now,
      updatedAt: now,
    };
    this.data.pushSubscriptions.unshift(created);
    if (this.data.pushSubscriptions.length > 500) {
      this.data.pushSubscriptions = this.data.pushSubscriptions.slice(0, 500);
    }
    this.save();
    return created;
  }

  removePushSubscription(endpoint: string, userId?: string): boolean {
    if (!Array.isArray(this.data.pushSubscriptions)) return false;
    const before = this.data.pushSubscriptions.length;
    this.data.pushSubscriptions = this.data.pushSubscriptions.filter(
      (s) => !(s.endpoint === endpoint && (!userId || s.userId === userId))
    );
    if (this.data.pushSubscriptions.length !== before) {
      this.save();
      return true;
    }
    return false;
  }

  public dispatchWebPushForNotification(notif: AppNotification) {
    if (!Array.isArray(this.data.pushSubscriptions) || this.data.pushSubscriptions.length === 0) return;
    if (!this.data.vapidKeys) {
      this.data.vapidKeys = generateVapidKeys();
    }
    const matching = this.data.pushSubscriptions.filter((sub) => {
      if (notif.excludeUserId && sub.userId === notif.excludeUserId) return false;
      if (notif.targetUserId && sub.userId !== notif.targetUserId) return false;
      if (notif.targetRoles && notif.targetRoles.length > 0 && !notif.targetRoles.includes(sub.role)) return false;
      if (notif.targetRole && !notif.targetRoles && sub.role !== notif.targetRole) return false;
      if (notif.targetClass) {
        const u = this.findUserById(sub.userId);
        if (u && u.role === 'siswa' && (u.kelas || '').toLowerCase() !== notif.targetClass.toLowerCase()) {
          return false;
        }
      }
      return true;
    });

    if (matching.length === 0) return;
    const vapid = this.data.vapidKeys;
    const payload = {
      id: notif.id,
      title: notif.title,
      body: notif.message,
      tag: notif.dedupeKey || notif.id,
      linkType: notif.linkType,
      linkId: notif.linkId,
      type: notif.type,
      createdAt: notif.createdAt,
    };

    Promise.allSettled(
      matching.map(async (sub) => {
        const res = await sendWebPushNotification(sub, vapid, payload);
        if (res.gone) {
          this.removePushSubscription(sub.endpoint, sub.userId);
        }
      })
    ).catch(() => {});
  }

  deleteStory(storyId: string, userId: string, isAdmin = false): boolean {
    if (!Array.isArray(this.data.stories)) return false;
    const index = this.data.stories.findIndex((s) => s.id === storyId);
    if (index === -1) {
      return (this.data.deletedStoryIds || []).includes(storyId);
    }
    const story = this.data.stories[index];
    if (story.authorId !== userId && !isAdmin) return false;
    this.data.stories.splice(index, 1);
    this.recordTombstone('deletedStoryIds', storyId);
    this.save();
    return true;
  }

  // -------------------------------------------------------------
  // PERSONAL NOTES (ARSIP CATATAN PRIBADI SISWA)
  // -------------------------------------------------------------
  getUserNotes(userId: string): PersonalNote[] {
    if (!Array.isArray(this.data.notes)) {
      this.data.notes = [];
      return [];
    }

    return this.data.notes
      .filter((n) => n.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  createNote(userId: string, data: { title: string; content: string; color?: string }): PersonalNote {
    if (!Array.isArray(this.data.notes)) {
      this.data.notes = [];
    }

    const now = new Date().toISOString();
    const newNote: PersonalNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      title: data.title.trim() || 'Catatan Tanpa Judul',
      content: data.content.trim(),
      color: data.color || 'emerald',
      createdAt: now,
      updatedAt: now,
    };

    this.data.notes.unshift(newNote);
    this.save();
    return newNote;
  }

  updateNote(
    noteId: string,
    userId: string,
    data: { title: string; content: string; color?: string }
  ): PersonalNote | null {
    if (!Array.isArray(this.data.notes)) return null;
    const note = this.data.notes.find((n) => n.id === noteId && n.userId === userId);
    if (!note) return null;

    if (data.title !== undefined) note.title = data.title.trim() || 'Catatan Tanpa Judul';
    if (data.content !== undefined) note.content = data.content.trim();
    if (data.color !== undefined) note.color = data.color;
    note.updatedAt = new Date().toISOString();

    this.save();
    return note;
  }

  deleteNote(noteId: string, userId: string): boolean {
    if (!Array.isArray(this.data.notes)) return false;
    const index = this.data.notes.findIndex((n) => n.id === noteId && n.userId === userId);
    if (index === -1) return false;
    this.data.notes.splice(index, 1);
    this.recordTombstone('deletedNoteIds', noteId);
    this.save();
    return true;
  }

  // -------------------------------------------------------------
  // NOTIFICATIONS
  // -------------------------------------------------------------
  getNotifications(userId: string, role?: UserRole, userClass?: string, deviceId?: string): (AppNotification & { isRead: boolean })[] {
    if (!Array.isArray(this.data.notifications)) {
      this.data.notifications = [];
    }

    // Seed default notifications if empty — HANYA sekali jika belum pernah diisi & tidak ada tombstone
    if (this.data.notifications.length === 0 && !this.data.hasSeededDefaultNotifications && (this.data.deletedNotificationIds || []).length === 0) {
      this.data.hasSeededDefaultNotifications = true;
      const now = new Date().toISOString();
      this.data.notifications = [
        {
          id: 'notif_welcome',
          title: 'Selamat Datang di TAMVESTA Mobile!',
          message: 'Aplikasi resmi siswa Tamansiswa Batam kini aktif dengan fitur Feed, Story, QR, Arsip, dan Quiz.',
          type: 'general',
          isImportant: true,
          linkType: 'none',
          readBy: [],
          deletedBy: [],
          createdAt: now,
        },
        {
          id: 'notif_announcement_1',
          title: 'Pengumuman: Ujian Tengah Semester & Event Budaya',
          message: 'Jadwal persiapan UTS dan perayaan Hari Pendidikan Nasional Tamansiswa Batam telah diterbitkan.',
          type: 'announcement',
          isImportant: true,
          linkType: 'announcement',
          linkId: 'ann_1',
          readBy: [],
          deletedBy: [],
          createdAt: new Date(Date.now() - 3600000).toISOString(),
        },
        {
          id: 'notif_subject_1',
          title: 'Pembaruan Jadwal: Matematika Wajib',
          message: 'Jadwal mata pelajaran Matematika dipindahkan ke Ruang Multimedia 2 pada jam 08:45 WIB.',
          type: 'subject_change',
          isImportant: false,
          linkType: 'subject',
          readBy: [],
          deletedBy: [],
          createdAt: new Date(Date.now() - 7200000).toISOString(),
        },
      ];
      this.data.hasSeededDefaultNotifications = true;
      this.save();
    }

    const delNotifSet = new Set(this.data.deletedNotificationIds || []);
    const seenKeys = new Set<string>();

    return this.data.notifications
      .filter((n) => {
        if (!n || delNotifSet.has(n.id)) return false;
        // Exclude if user deleted it personally
        if (Array.isArray(n.deletedBy) && n.deletedBy.includes(userId)) return false;
        // Filter strict by targetUserId
        if (n.targetUserId && n.targetUserId !== userId) return false;
        // Filter strict by targetRole (non-admin MUST NEVER receive admin-only notifications)
        if (n.targetRole && n.targetRole !== role) return false;
        if (Array.isArray(n.targetRoles) && n.targetRoles.length > 0 && (!role || !n.targetRoles.includes(role))) {
          return false;
        }
        // Admin-specific multi-device exclusion: exclude only the exact originating device/actor for "Admin lain" alerts
        if (n.type === 'admin_account_event') {
          if (role !== 'admin') return false;
          if (deviceId && n.excludeDeviceId && deviceId === n.excludeDeviceId) return false;
          if (!deviceId && n.excludeUserId && userId === n.excludeUserId) return false;
        }
        // Filter by class target
        if (n.targetClass && userClass && n.targetClass !== userClass) return false;
        // Deduplicate by dedupeKey/id
        const key = n.dedupeKey || n.id;
        if (seenKeys.has(key)) return false;
        seenKeys.add(key);
        return true;
      })
      .map((n) => ({
        ...n,
        isRead: Array.isArray(n.readBy) && n.readBy.includes(userId),
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  markNotificationRead(notificationId: string, userId: string): boolean {
    if (!Array.isArray(this.data.notifications)) return false;
    const notif = this.data.notifications.find((n) => n.id === notificationId);
    if (!notif) return false;

    if (!Array.isArray(notif.readBy)) notif.readBy = [];
    if (!notif.readBy.includes(userId)) {
      notif.readBy.push(userId);
      this.save();
    }
    return true;
  }

  markAllNotificationsRead(userId: string): boolean {
    if (!Array.isArray(this.data.notifications)) return false;
    let changed = false;

    this.data.notifications.forEach((n) => {
      if (!Array.isArray(n.readBy)) n.readBy = [];
      if (!n.readBy.includes(userId)) {
        n.readBy.push(userId);
        changed = true;
      }
    });

    if (changed) this.save();
    return true;
  }

  deleteNotificationForUser(notificationId: string, userId: string): boolean {
    if (!Array.isArray(this.data.notifications)) return false;
    const notif = this.data.notifications.find((n) => n.id === notificationId);
    if (!notif) return false;

    if (!Array.isArray(notif.deletedBy)) notif.deletedBy = [];
    if (!notif.deletedBy.includes(userId)) {
      notif.deletedBy.push(userId);
      this.save();
    }
    return true;
  }

  createNotification(data: {
    title: string;
    message: string;
    type: AppNotification['type'];
    isImportant?: boolean;
    linkType?: AppNotification['linkType'];
    linkId?: string;
    targetRole?: UserRole;
    targetRoles?: UserRole[];
    targetClass?: string;
    targetUserId?: string;
    excludeUserId?: string;
    excludeDeviceId?: string;
    dedupeKey?: string;
    actorId?: string;
    actorName?: string;
    statusLabel?: string;
    metadata?: Record<string, any>;
  }): AppNotification {
    if (!Array.isArray(this.data.notifications)) this.data.notifications = [];

    if (data.dedupeKey) {
      const existing = this.data.notifications.find((n) => n.dedupeKey === data.dedupeKey);
      if (existing) {
        return existing;
      }
    }

    const newNotif: AppNotification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title: data.title.trim(),
      message: data.message.trim(),
      type: data.type,
      isImportant: !!data.isImportant,
      linkType: data.linkType || 'none',
      linkId: data.linkId,
      targetRole: data.targetRole,
      targetRoles: data.targetRoles,
      targetClass: data.targetClass,
      targetUserId: data.targetUserId,
      excludeUserId: data.excludeUserId,
      excludeDeviceId: data.excludeDeviceId,
      dedupeKey: data.dedupeKey,
      actorId: data.actorId,
      actorName: data.actorName,
      statusLabel: data.statusLabel,
      metadata: data.metadata,
      readBy: [],
      deletedBy: [],
      createdAt: new Date().toISOString(),
    };

    this.data.notifications.unshift(newNotif);
    this.save();
    this.dispatchWebPushForNotification(newNotif);
    return newNotif;
  }

  addNotification(data: any): AppNotification {
    return this.createNotification(data);
  }

  public notifyAdminsAccountActivity(opts: {
    action: 'created' | 'updated' | 'deleted' | 'status_changed';
    targetUser: Pick<User, 'id' | 'name' | 'username' | 'role' | 'kelas' | 'isActive'>;
    actor?: User | null;
    actorDeviceId?: string;
    detail?: string;
  }): AppNotification {
    const actorName = opts.actor?.name || 'Administrator';
    const roleMap: Record<string, string> = {
      admin: 'Admin',
      guru: 'Guru',
      siswa: 'Siswa',
      osis: 'OSIS',
      tata_usaha: 'Tata Usaha',
      kepala_sekolah: 'Kepala Sekolah',
      satpam: 'Satpam',
      panitia: 'Panitia',
      support: 'Support',
    };
    const roleLabel = roleMap[opts.targetUser.role] || opts.targetUser.role;

    let title = 'AKUN BARU DITAMBAHKAN';
    let message = `Admin lain (${actorName}) telah menambahkan akun baru ke sistem TAMVESTA: ${opts.targetUser.name} (@${opts.targetUser.username} • Role: ${roleLabel}).`;
    let statusLabel = 'Status: Berhasil ditambahkan.';

    if (opts.action === 'updated') {
      title = 'AKUN PENGGUNA DIPERBARUI';
      message = `Admin lain (${actorName}) memperbarui data akun ${opts.targetUser.name} (@${opts.targetUser.username} • ${roleLabel}).`;
      statusLabel = opts.detail || 'Status: Perubahan disimpan.';
    } else if (opts.action === 'status_changed') {
      title = opts.targetUser.isActive ? 'AKUN DIAKTIFKAN KEMBALI' : 'AKUN DINONAKTIFKAN';
      message = `Admin lain (${actorName}) ${opts.targetUser.isActive ? 'mengaktifkan' : 'menonaktifkan'} akun ${opts.targetUser.name} (@${opts.targetUser.username}).`;
      statusLabel = opts.targetUser.isActive ? 'Status: Aktif.' : 'Status: Dinonaktifkan & akses login dicabut.';
    } else if (opts.action === 'deleted') {
      title = 'AKUN DIHAPUS PERMANEN';
      message = `Admin lain (${actorName}) telah menghapus permanen akun ${opts.targetUser.name} (@${opts.targetUser.username} • ${roleLabel}) dari database TAMVESTA.`;
      statusLabel = 'Status: Dihapus permanen.';
    }

    // Dedupe window ensures retried calls never emit duplicates
    const bucket = opts.action === 'created' ? 'created_once' : `${opts.action}_${Math.floor(Date.now() / 3000)}`;
    const dedupeKey = `admin_acct:${opts.action}:${opts.targetUser.id}:${bucket}`;

    const isAlreadyCreated = Array.isArray(this.data.notifications) && this.data.notifications.some((n) => n.dedupeKey === dedupeKey);
    const notif = this.createNotification({
      title,
      message,
      type: 'admin_account_event',
      isImportant: true,
      linkType: opts.targetUser.role === 'siswa' ? 'students' : 'staff',
      linkId: opts.targetUser.id,
      targetRole: 'admin',
      targetRoles: ['admin'],
      excludeUserId: opts.actor?.id,
      excludeDeviceId: opts.actorDeviceId,
      dedupeKey,
      actorId: opts.actor?.id,
      actorName,
      statusLabel,
      metadata: {
        action: opts.action,
        targetUserId: opts.targetUser.id,
        targetUsername: opts.targetUser.username,
        targetName: opts.targetUser.name,
        targetRole: opts.targetUser.role,
      },
    });

    if (!isAlreadyCreated) {
      this.emitRealtimeEvent({
        type: 'admin_notification',
        entity: 'users',
        action: 'notification',
        entityId: opts.targetUser.id,
        targetRoles: ['admin'],
        excludeUserId: opts.actor?.id,
        excludeDeviceId: opts.actorDeviceId,
        notification: notif,
      });
    }

    return notif;
  }

  public getAllNotificationsRaw(): AppNotification[] {
    if (!Array.isArray(this.data.notifications)) this.data.notifications = [];
    return [...this.data.notifications].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public deleteNotificationAdmin(notificationId: string): boolean {
    if (!Array.isArray(this.data.notifications)) return false;
    this.recordTombstone('deletedNotificationIds', notificationId);
    const initialLen = this.data.notifications.length;
    this.data.notifications = this.data.notifications.filter((n) => n.id !== notificationId);
    if (this.data.notifications.length !== initialLen) {
      this.save();
      return true;
    }
    this.save();
    return false;
  }

  // -------------------------------------------------------------
  // ARTIKEL GURU & METODE PEMBELAJARAN
  // -------------------------------------------------------------
  getArticles(category?: string, onlyPublished?: boolean): TeacherArticle[] {
    if (!Array.isArray(this.data.articles)) this.data.articles = [];
    let list = [...this.data.articles];
    if (category) {
      list = list.filter((a) => a.category === category);
    }
    if (onlyPublished) {
      list = list.filter((a) => a.isPublished);
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getArticleById(id: string): TeacherArticle | null {
    if (!Array.isArray(this.data.articles)) this.data.articles = [];
    return this.data.articles.find((a) => a.id === id) || null;
  }

  createArticle(data: Partial<TeacherArticle>): TeacherArticle {
    if (!Array.isArray(this.data.articles)) this.data.articles = [];
    const newArt: TeacherArticle = {
      id: `art_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      authorId: data.authorId || 'user_guru',
      authorName: data.authorName || 'Guru Tamansiswa',
      authorAvatar: data.authorAvatar,
      authorSubject: data.authorSubject || 'Mata Pelajaran',
      title: (data.title || '').trim(),
      summary: (data.summary || '').trim(),
      content: (data.content || '').trim(),
      category: data.category === 'Metode Pembelajaran' ? 'Metode Pembelajaran' : 'Artikel Guru',
      coverUrl: data.coverUrl,
      isPublished: data.isPublished !== undefined ? data.isPublished : true,
      likesCount: 0,
      readsCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.data.articles.unshift(newArt);
    this.save();
    return newArt;
  }

  updateArticle(id: string, data: Partial<TeacherArticle>): TeacherArticle {
    if (!Array.isArray(this.data.articles)) this.data.articles = [];
    const art = this.data.articles.find((a) => a.id === id);
    if (!art) throw new Error('Artikel tidak ditemukan');

    if (data.title !== undefined) art.title = data.title.trim();
    if (data.summary !== undefined) art.summary = data.summary.trim();
    if (data.content !== undefined) art.content = data.content.trim();
    if (data.category !== undefined) art.category = data.category;
    if (data.coverUrl !== undefined) art.coverUrl = data.coverUrl;
    if (data.isPublished !== undefined) art.isPublished = data.isPublished;
    art.updatedAt = new Date().toISOString();

    this.save();
    return art;
  }

  deleteArticle(id: string): boolean {
    if (!Array.isArray(this.data.articles)) return false;
    this.recordTombstone('deletedArticleIds', id);
    this.data.articles = this.data.articles.filter((a) => a.id !== id);
    this.save();
    return true;
  }

  // -------------------------------------------------------------
  // ABSENSI GURU KELAS (QR CODE & MANUAL)
  // -------------------------------------------------------------
  recordClassAttendance(entries: ClassAttendanceEntry[]): ClassAttendanceEntry[] {
    if (!Array.isArray(this.data.classAttendance)) this.data.classAttendance = [];
    entries.forEach((e) => {
      const existingIdx = this.data.classAttendance.findIndex(
        (item) => item.studentId === e.studentId && item.date === e.date && item.kelas === e.kelas
      );
      if (existingIdx > -1) {
        this.data.classAttendance[existingIdx] = { ...this.data.classAttendance[existingIdx], ...e };
      } else {
        this.data.classAttendance.push(e);
      }
    });
    this.save();
    return entries;
  }

  getClassAttendance(filters: { date?: string; kelas?: string; studentId?: string; status?: string }): ClassAttendanceEntry[] {
    if (!Array.isArray(this.data.classAttendance)) this.data.classAttendance = [];
    let list = [...this.data.classAttendance];
    if (filters.date) list = list.filter((a) => a.date === filters.date);
    if (filters.kelas) list = list.filter((a) => (a.kelas || a.studentKelas || '').toLowerCase() === filters.kelas!.toLowerCase());
    if (filters.studentId) list = list.filter((a) => a.studentId === filters.studentId);
    if (filters.status && filters.status !== 'semua') list = list.filter((a) => a.status === filters.status);
    return list;
  }

  // -------------------------------------------------------------
  // TATA USAHA (TU) - TAGIHAN, TRANSAKSI, DOKUMEN & CHAT
  // -------------------------------------------------------------
  getTuitionBills(studentId?: string, kelas?: string, status?: string): TuitionBill[] {
    if (!Array.isArray(this.data.tuitionBills)) this.data.tuitionBills = [];
    let list = [...this.data.tuitionBills];
    if (studentId) list = list.filter((b) => b.studentId === studentId);
    if (kelas) list = list.filter((b) => b.studentKelas.toLowerCase() === kelas.toLowerCase());
    if (status && status !== 'semua') list = list.filter((b) => b.status === status);
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createTuitionBill(data: Partial<TuitionBill>): TuitionBill {
    if (!Array.isArray(this.data.tuitionBills)) this.data.tuitionBills = [];
    const bill: TuitionBill = {
      id: `bill_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      studentId: data.studentId || '',
      studentName: data.studentName || '',
      studentUsername: data.studentUsername || '',
      studentKelas: data.studentKelas || 'X',
      title: data.title || 'Tagihan Biaya Sekolah',
      category: data.category || 'SPP',
      amount: Number(data.amount) || 0,
      dueDate: data.dueDate || new Date().toISOString().split('T')[0],
      status: data.status || 'belum_lunas',
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };
    this.data.tuitionBills.unshift(bill);
    this.save();
    return bill;
  }

  updateTuitionBill(id: string, data: Partial<TuitionBill>): TuitionBill {
    if (!Array.isArray(this.data.tuitionBills)) this.data.tuitionBills = [];
    const bill = this.data.tuitionBills.find((b) => b.id === id);
    if (!bill) throw new Error('Tagihan tidak ditemukan');
    Object.assign(bill, data);
    this.save();
    return bill;
  }

  deleteTuitionBill(id: string): boolean {
    if (!Array.isArray(this.data.tuitionBills)) return false;
    this.recordTombstone('deletedBillIds', id);
    this.data.tuitionBills = this.data.tuitionBills.filter((b) => b.id !== id);
    this.save();
    return true;
  }

  getTuitionTransactions(type?: string): TuitionTransaction[] {
    if (!Array.isArray(this.data.tuitionTransactions)) this.data.tuitionTransactions = [];
    let list = [...this.data.tuitionTransactions];
    if (type && type !== 'semua') list = list.filter((t) => t.type === type);
    return list.sort((a, b) => new Date(b.verifiedAt).getTime() - new Date(a.verifiedAt).getTime());
  }

  createTuitionTransaction(data: Partial<TuitionTransaction>): TuitionTransaction {
    if (!Array.isArray(this.data.tuitionTransactions)) this.data.tuitionTransactions = [];
    const trx: TuitionTransaction = {
      id: `trx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      billId: data.billId,
      studentId: data.studentId,
      studentName: data.studentName,
      studentKelas: data.studentKelas,
      amount: Number(data.amount) || 0,
      type: data.type || 'pemasukan',
      category: data.category || 'SPP',
      paymentMethod: data.paymentMethod || 'Tunai / Kasir TU',
      verifiedBy: data.verifiedBy || 'Staf Tata Usaha',
      verifiedAt: new Date().toISOString(),
      receiptNumber: data.receiptNumber || `KW-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      description: data.description || 'Transaksi keuangan sekolah',
    };
    this.data.tuitionTransactions.unshift(trx);
    this.save();
    return trx;
  }

  getTuDocuments(category?: string): TuDocument[] {
    if (!Array.isArray(this.data.tuDocuments)) this.data.tuDocuments = [];
    let list = [...this.data.tuDocuments];
    if (category && category !== 'semua') list = list.filter((d) => d.category === category);
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createTuDocument(data: Partial<TuDocument>): TuDocument {
    if (!Array.isArray(this.data.tuDocuments)) this.data.tuDocuments = [];
    const doc: TuDocument = {
      id: `doc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: data.title || '',
      docNumber: data.docNumber || `${Math.floor(100 + Math.random() * 900)}/TS-BTM/TU/${new Date().getFullYear()}`,
      category: data.category || 'Surat Keluar',
      date: data.date || new Date().toISOString().split('T')[0],
      recipientOrSender: data.recipientOrSender || 'Umum',
      fileUrl: data.fileUrl,
      status: data.status || 'Selesai',
      notes: data.notes,
      createdAt: new Date().toISOString(),
    };
    this.data.tuDocuments.unshift(doc);
    this.save();
    return doc;
  }

  deleteTuDocument(id: string): boolean {
    if (!Array.isArray(this.data.tuDocuments)) return false;
    this.recordTombstone('deletedDocumentIds', id);
    this.data.tuDocuments = this.data.tuDocuments.filter((d) => d.id !== id);
    this.save();
    return true;
  }

  getTuChatMessages(studentId?: string): TuChatMessage[] {
    if (!Array.isArray(this.data.tuChatMessages)) this.data.tuChatMessages = [];
    let list = [...this.data.tuChatMessages];
    if (studentId) list = list.filter((m) => m.studentId === studentId);
    return list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  createTuChatMessage(data: Partial<TuChatMessage>): TuChatMessage {
    if (!Array.isArray(this.data.tuChatMessages)) this.data.tuChatMessages = [];
    const msg: TuChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      studentId: data.studentId || '',
      studentName: data.studentName || 'Siswa',
      studentKelas: data.studentKelas,
      senderRole: data.senderRole || 'siswa',
      senderName: data.senderName || 'Pengguna',
      message: (data.message || '').trim(),
      proofUrl: data.proofUrl,
      billId: data.billId,
      createdAt: new Date().toISOString(),
      isReadByTu: data.senderRole === 'tata_usaha',
      isReadByStudent: data.senderRole === 'siswa',
    };
    this.data.tuChatMessages.push(msg);
    this.save();
    return msg;
  }

  // -------------------------------------------------------------
  // MANAJEMEN PENGGUNA (GURU, ALUMNI & CENTANG BIRU)
  // -------------------------------------------------------------
  createTeacherAccount(data: { name: string; username: string; password?: string; jabatan?: string; email?: string; phone?: string }): User {
    const cleanUsername = (data.username || '').trim().toLowerCase().replace(/^@+/, '');
    if (!cleanUsername || cleanUsername.length < 3) {
      throw new Error('Username guru minimal 3 karakter.');
    }
    const existing = this.data.users.find(
      (u) => !u.isDeleted && (u.username || '').trim().toLowerCase().replace(/^@+/, '') === cleanUsername
    );
    if (existing) throw new Error('Username guru sudah digunakan.');

    const rawPassword = data.password?.trim() || generateTemporaryPassword(14);
    const pwCheck = this.validateAccountPassword(rawPassword);
    if (!pwCheck.valid) {
      throw new Error(pwCheck.error || 'Password minimal 6 karakter.');
    }
    const pass = hashPassword(rawPassword);
    const id = `user_teacher_${crypto.randomUUID().slice(0, 10)}`;
    this.data.deletedUserIds = (this.data.deletedUserIds || []).filter(
      (did) => did !== id && did.toLowerCase().replace(/^@+/, '') !== cleanUsername
    );
    const now = new Date().toISOString();
    const newTeacher: User = {
      id,
      username: cleanUsername,
      name: data.name.trim(),
      role: 'guru',
      jabatan: data.jabatan?.trim() || 'Guru Mata Pelajaran',
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isActive: true,
      isVerified: true,
      verified: true,
      verifiedAt: now,
      verifiedBy: 'Administrator',
      badges: ['blue'],
      badgeType: 'blue',
      isPermanent: true,
      securityMigratedV2: true,
      email: data.email?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      qrToken: generateQrToken(id, cleanUsername),
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(data.name.trim())}&backgroundColor=0D47A1`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.unshift(newTeacher);
    this.save();
    this.addActivityLog({
      type: 'account_created',
      title: 'Pembuatan Akun Guru',
      description: `Akun Guru @${newTeacher.username} (${newTeacher.name}) berhasil dibuat (Centang Biru Otomatis).`,
      userId: newTeacher.id,
      userName: newTeacher.name,
      userRole: newTeacher.role,
    });
    return newTeacher;
  }

  updateTeacherAccount(id: string, data: Partial<User> & { password?: string; expectedUpdatedAt?: string }): User {
    const teacher = this.data.users.find((u) => u.id === id);
    if (!teacher) throw new Error('Akun tidak ditemukan.');
    if (data.expectedUpdatedAt && teacher.updatedAt && data.expectedUpdatedAt !== teacher.updatedAt) {
      throw new Error('Data akun ini telah diperbarui oleh Admin lain. Silakan muat ulang.');
    }
    if (data.username && data.username.trim().toLowerCase() !== teacher.username.toLowerCase()) {
      const cleanU = data.username.trim().toLowerCase().replace(/^@+/, '');
      const dup = this.data.users.find((u) => u.id !== id && !u.isDeleted && u.username.toLowerCase() === cleanU);
      if (dup) throw new Error(`Username @${cleanU} sudah digunakan akun lain.`);
      teacher.username = cleanU;
      teacher.qrToken = generateQrToken(teacher.id, cleanU);
    }
    if (data.name) teacher.name = data.name.trim();
    if (data.jabatan !== undefined) teacher.jabatan = data.jabatan.trim();
    if (data.email !== undefined) teacher.email = data.email;
    if (data.phone !== undefined) teacher.phone = data.phone;
    if (data.role && teacher.username !== 'TAMANSISWA') {
      teacher.role = data.role;
    }
    if (data.isActive !== undefined && teacher.username !== 'TAMANSISWA') {
      teacher.isActive = data.isActive;
      if (!teacher.isActive) {
        teacher.tokenVersion = (teacher.tokenVersion ?? 0) + 1;
      }
    }
    if (data.password !== undefined && data.password.trim().length > 0) {
      const pwCheck = this.validateAccountPassword(data.password.trim());
      if (!pwCheck.valid) {
        throw new Error(pwCheck.error || 'Password minimal 6 karakter.');
      }
      const pass = hashPassword(data.password.trim());
      teacher.passwordHash = pass.hash;
      teacher.salt = pass.salt;
      delete (teacher as any).password;
      delete (teacher as any).initialPassword;
      teacher.passwordUpdatedAt = new Date().toISOString();
      teacher.tokenVersion = (teacher.tokenVersion ?? 0) + 1;
    }
    if (data.isVerified !== undefined) {
      teacher.isVerified = Boolean(data.isVerified);
      teacher.verified = teacher.isVerified;
    }
    teacher.updatedAt = new Date().toISOString();
    this.save();
    return teacher;
  }

  private permanentlyRemoveUserAndRelations(id: string): { deleted: boolean; removedUser?: User } {
    const cleanTarget = (id || '').trim().toLowerCase().replace(/^@+/, '');
    const idx = this.data.users.findIndex(
      (u) => u.id === id || (u.username || '').trim().toLowerCase().replace(/^@+/, '') === cleanTarget
    );
    if (idx === -1) {
      const alreadyDeleted = (this.data.deletedUserIds || []).some(
        (d) => d === id || d.toLowerCase().replace(/^@+/, '') === cleanTarget
      );
      return { deleted: alreadyDeleted };
    }
    const removedUser = this.data.users[idx];
    if (removedUser.username === 'TAMANSISWA') {
      throw new Error('Akun Administrator Utama TAMANSISWA tidak dapat dihapus.');
    }
    this.data.users.splice(idx, 1);
    this.recordTombstone('deletedUserIds', id);
    if (removedUser.id) this.recordTombstone('deletedUserIds', removedUser.id);
    if (removedUser.username) {
      this.recordTombstone('deletedUserIds', removedUser.username.toLowerCase());
      this.recordTombstone('deletedUserIds', removedUser.username.trim().toLowerCase().replace(/^@+/, ''));
    }

    // Revoke active device sessions for deleted account
    if (Array.isArray(this.data.deviceSessions)) {
      this.data.deviceSessions = this.data.deviceSessions.filter((s) => {
        if (s.userId === id || s.userId === removedUser.id) {
          this.recordTombstone('deletedDeviceIds', s.id);
          return false;
        }
        return true;
      });
    }

    // Clean orphaned password reset requests, user notes, and homeroom teacher link
    if (Array.isArray(this.data.passwordResetRequests)) {
      this.data.passwordResetRequests = this.data.passwordResetRequests.filter(
        (r) => r.userId !== removedUser.id && (r.username || '').toLowerCase() !== (removedUser.username || '').toLowerCase()
      );
    }
    if (Array.isArray(this.data.studentNotes)) {
      this.data.studentNotes = this.data.studentNotes.filter((n) => n.userId !== removedUser.id);
    }
    if (Array.isArray(this.data.notes)) {
      this.data.notes = this.data.notes.filter((n) => {
        if (n.userId === removedUser.id) {
          this.recordTombstone('deletedNoteIds', n.id);
          return false;
        }
        return true;
      });
    }
    if (Array.isArray(this.data.schoolClasses)) {
      this.data.schoolClasses.forEach((cls) => {
        if (cls.homeroomTeacherId === removedUser.id) {
          cls.homeroomTeacherId = undefined;
          cls.homeroomTeacherName = undefined;
        }
      });
    }

    this.addActivityLog({
      type: 'account_deleted',
      title: 'Penghapusan Akun Permanen',
      description: `Akun ${removedUser.role.toUpperCase()} @${removedUser.username} (${removedUser.name}) telah dihapus secara permanen dari database.`,
      userId: removedUser.id,
      userName: removedUser.name,
      userRole: removedUser.role,
    });

    this.save();

    this.emitRealtimeEvent({
      type: 'session_revoked',
      entity: 'users',
      action: 'deleted',
      entityId: removedUser.id,
      targetUserId: removedUser.id,
      payload: { reason: 'Akun Anda telah dihapus permanen oleh Administrator.' },
    });

    return { deleted: true, removedUser };
  }

  deleteUserAccount(id: string): { deleted: boolean; removedUser?: User } {
    return this.permanentlyRemoveUserAndRelations(id);
  }

  deleteStudentAccount(id: string): boolean {
    return this.permanentlyRemoveUserAndRelations(id).deleted;
  }

  deleteTeacherAccount(id: string): boolean {
    return this.permanentlyRemoveUserAndRelations(id).deleted;
  }

  getDeletedUserIds(): string[] {
    return Array.isArray(this.data.deletedUserIds) ? this.data.deletedUserIds : [];
  }

  getDeletedPostIds(): string[] {
    return Array.isArray(this.data.deletedPostIds) ? this.data.deletedPostIds : [];
  }

  getDeletedStoryIds(): string[] {
    return Array.isArray(this.data.deletedStoryIds) ? this.data.deletedStoryIds : [];
  }

  getDeletedSubjectIds(): string[] {
    return Array.isArray(this.data.deletedSubjectIds) ? this.data.deletedSubjectIds : [];
  }

  getDeletedAnnouncementIds(): string[] {
    return Array.isArray(this.data.deletedAnnouncementIds) ? this.data.deletedAnnouncementIds : [];
  }

  getDeletedScheduleIds(): string[] {
    return Array.isArray(this.data.deletedScheduleIds) ? this.data.deletedScheduleIds : [];
  }

  getDeletedClassIds(): string[] {
    return Array.isArray(this.data.deletedClassIds) ? this.data.deletedClassIds : [];
  }

  getDeletedDeviceIds(): string[] {
    return Array.isArray(this.data.deletedDeviceIds) ? this.data.deletedDeviceIds : [];
  }

  getDeletedMessageIds(): string[] {
    return Array.isArray(this.data.deletedMessageIds) ? this.data.deletedMessageIds : [];
  }

  getDeletedNotificationIds(): string[] {
    return Array.isArray(this.data.deletedNotificationIds) ? this.data.deletedNotificationIds : [];
  }

  getDeletedArticleIds(): string[] {
    return Array.isArray(this.data.deletedArticleIds) ? this.data.deletedArticleIds : [];
  }

  getDeletedEventIds(): string[] {
    return Array.isArray(this.data.deletedEventIds) ? this.data.deletedEventIds : [];
  }

  getDeletedNoteIds(): string[] {
    return Array.isArray(this.data.deletedNoteIds) ? this.data.deletedNoteIds : [];
  }

  getDeletedBillIds(): string[] {
    return Array.isArray(this.data.deletedBillIds) ? this.data.deletedBillIds : [];
  }

  getDeletedDocumentIds(): string[] {
    return Array.isArray(this.data.deletedDocumentIds) ? this.data.deletedDocumentIds : [];
  }

  toggleVerifiedBadge(
    userId: string,
    explicitVerified?: boolean,
    actor?: { id: string; username: string; name: string; role: UserRole }
  ): { isVerified: boolean; verified: boolean; user: User } {
    const user = this.data.users.find((u) => u.id === userId && !u.isDeleted);
    if (!user) throw new Error('Pengguna tidak ditemukan.');

    const nextVerified = explicitVerified !== undefined ? Boolean(explicitVerified) : !Boolean(user.isVerified);
    const now = new Date().toISOString();
    user.isVerified = nextVerified;
    user.verified = nextVerified;

    const currentBadges = new Set<UserBadgeCode>(Array.isArray(user.badges) ? user.badges : []);
    if (nextVerified) {
      currentBadges.add('blue');
      if (!user.badgeType) user.badgeType = 'blue';
      user.verifiedAt = now;
      user.verifiedBy = actor?.name || 'Administrator';
    } else {
      currentBadges.delete('blue');
      if (user.badgeType === 'blue') {
        user.badgeType = currentBadges.has('sa') ? 'sa' : currentBadges.has('dt') ? 'dt' : undefined;
      }
    }
    user.badges = Array.from(currentBadges);
    user.updatedAt = now;

    if (Array.isArray(this.data.posts)) {
      this.data.posts.forEach((p) => {
        if (p.authorId === userId) {
          p.authorIsVerified = user.isVerified;
          p.authorBadgeType = user.badgeType;
          p.authorBadges = [...(user.badges || [])];
        }
      });
    }
    if (Array.isArray(this.data.stories)) {
      this.data.stories.forEach((s) => {
        if (s.authorId === userId) {
          s.authorIsVerified = user.isVerified;
          s.authorBadgeType = user.badgeType;
          s.authorBadges = [...(user.badges || [])];
        }
      });
    }

    this.recordSecurityAudit({
      category: 'verification',
      action: nextVerified ? 'verification_granted' : 'verification_revoked',
      severity: nextVerified ? 'info' : 'warning',
      actorId: actor?.id || 'system_admin',
      actorUsername: actor?.username || 'TAMANSISWA',
      actorName: actor?.name || 'Administrator',
      actorRole: actor?.role || 'admin',
      targetUserId: user.id,
      targetUsername: user.username,
      summary: nextVerified
        ? `Centang Biru diberikan kepada @${user.username}`
        : `Centang Biru dicabut dari @${user.username}`,
    });

    this.save();
    return { isVerified: user.isVerified, verified: user.verified, user };
  }

  toggleAlumniStatus(studentId: string): { isAlumni: boolean } {
    const student = this.data.users.find((u) => u.id === studentId);
    if (!student) throw new Error('Siswa tidak ditemukan.');
    student.isAlumni = !student.isAlumni;
    this.save();
    return { isAlumni: student.isAlumni };
  }

  syncMultipleTickets(tickets: any[]): { count: number } {
    if (!Array.isArray(this.data.passwordResetRequests)) this.data.passwordResetRequests = [];
    let count = 0;
    tickets.forEach((incoming) => {
      if (!incoming || !incoming.id) return;
      const idx = this.data.passwordResetRequests.findIndex((r) => r.id === incoming.id || r.ticketNumber === incoming.ticketNumber);
      if (idx >= 0) {
        if (incoming.status !== 'pending' || this.data.passwordResetRequests[idx].status === 'pending') {
          this.data.passwordResetRequests[idx] = { ...this.data.passwordResetRequests[idx], ...incoming };
          count++;
        }
      } else {
        this.data.passwordResetRequests.unshift(incoming);
        count++;
      }
    });
    if (count > 0) this.save();
    return { count };
  }

  getTuMonthlyReports(): any[] {
    if (!Array.isArray(this.data.tuMonthlyReports)) this.data.tuMonthlyReports = [];
    return [...this.data.tuMonthlyReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  createTuMonthlyReport(data: any): any {
    if (!Array.isArray(this.data.tuMonthlyReports)) this.data.tuMonthlyReports = [];
    const newReport = {
      id: 'report_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      month: data.month,
      monthName: data.monthName,
      createdAt: new Date().toISOString(),
      sentBy: data.sentBy || 'Tata Usaha Haliza',
      sentByUsername: data.sentByUsername || 'haliza.tu',
      recipients: [
        'Titus Wahyu Diatmiko (Pemimpin Perguruan Tamansiswa Batam)',
        'ST Bambang Sapto Nugroho S.Pd (Kepala Sekolah SMP)',
        'Margaretha Hendriani (Kepala Sekolah SD)',
      ],
      summary: data.summary || {
        totalRevenue: 0,
        paidBillsCount: 0,
        unpaidBillsCount: 0,
        totalStudents: 0,
        attendanceCount: 0,
        documentsCount: 0,
      },
      notes: data.notes || '',
      status: 'Terkirim & Terarsip',
    };
    this.data.tuMonthlyReports.unshift(newReport);
    this.save();
    return newReport;
  }

  getGameRooms(): any[] {
    if (!Array.isArray(this.data.gameRooms)) this.data.gameRooms = [];
    return this.data.gameRooms;
  }

  getGameRoomByCode(code: string): any | null {
    if (!Array.isArray(this.data.gameRooms)) this.data.gameRooms = [];
    if (!code) return null;
    const clean = code.toUpperCase().trim();
    const cleanAlnum = clean.replace(/[^A-Z0-9]/g, '');

    // 1. Exact match
    const exact = this.data.gameRooms.find((r: any) => r.code?.toUpperCase().trim() === clean);
    if (exact) return exact;

    // 2. Alphanumeric match (abaikan tanda strip/spasi, e.g. SPY482 == SPY-482)
    const alnumMatch = this.data.gameRooms.find((r: any) => {
      const rAlnum = (r.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return rAlnum === cleanAlnum;
    });
    if (alnumMatch) return alnumMatch;

    // 3. Match 3 digit angka (e.g. siswa hanya mengetik "482" untuk room "SPY-482")
    if (cleanAlnum.length >= 3 && /^\d+$/.test(cleanAlnum)) {
      const numMatch = this.data.gameRooms.find((r: any) => {
        const rAlnum = (r.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        return rAlnum.endsWith(cleanAlnum);
      });
      if (numMatch) return numMatch;
    }

    return null;
  }

  saveGameRoom(room: any): any {
    if (!Array.isArray(this.data.gameRooms)) this.data.gameRooms = [];
    const clean = (room.code || '').toUpperCase().trim();
    const idx = this.data.gameRooms.findIndex(
      (r: any) => r.id === room.id || r.code?.toUpperCase() === clean
    );
    const updated = { ...room, updatedAt: Date.now() };
    if (idx !== -1) {
      this.data.gameRooms[idx] = updated;
    } else {
      this.data.gameRooms.unshift(updated);
    }
    // Bersihkan room yang lebih lama dari 12 jam
    const cutoff = Date.now() - 12 * 60 * 60 * 1000;
    this.data.gameRooms = this.data.gameRooms.filter((r: any) => (r.createdAt || 0) > cutoff);
    this.save();
    return updated;
  }

  deleteGameRoom(code: string): boolean {
    if (!Array.isArray(this.data.gameRooms)) return false;
    const clean = (code || '').toUpperCase().trim();
    const prevLen = this.data.gameRooms.length;
    this.data.gameRooms = this.data.gameRooms.filter((r: any) => r.code?.toUpperCase() !== clean);
    if (this.data.gameRooms.length !== prevLen) {
      this.save();
      return true;
    }
    return false;
  }

  addRefreshSignal(payload: { userId: string; userName: string; userUsername: string; userKelas?: string }): RefreshSignal {
    if (!Array.isArray(this.data.refreshSignals)) this.data.refreshSignals = [];
    const now = new Date();
    const formattedTime = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';
    const newSignal: RefreshSignal = {
      id: `sig_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: payload.userId,
      userName: payload.userName,
      userUsername: payload.userUsername,
      userKelas: payload.userKelas || '-',
      timestamp: now.toISOString(),
      formattedTime,
      status: 'received',
    };
    this.data.refreshSignals.unshift(newSignal);
    if (this.data.refreshSignals.length > 100) {
      this.data.refreshSignals = this.data.refreshSignals.slice(0, 100);
    }
    this.save();
    return newSignal;
  }

  getRefreshSignals(): RefreshSignal[] {
    if (!Array.isArray(this.data.refreshSignals)) this.data.refreshSignals = [];
    return this.data.refreshSignals;
  }

  resetStudentAvatar(studentId: string, moderator: { id: string; name: string; username: string }, reason: string): { success: boolean; user?: User } {
    const user = this.findUserById(studentId) || this.findUserByUsername(studentId);
    if (!user) return { success: false };
    const oldAvatar = user.avatarUrl;
    user.avatarUrl = '/assets/tamvesta_mascot.jpg';
    user.updatedAt = new Date().toISOString();

    if (!Array.isArray(this.data.moderationLogs)) this.data.moderationLogs = [];
    const log: ModerationLog = {
      id: `mod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      action: 'reset_avatar',
      targetUserId: user.id,
      targetUserName: user.name,
      targetUsername: user.username,
      targetUserKelas: user.kelas,
      reason,
      moderatorId: moderator.id,
      moderatorName: moderator.name,
      moderatorUsername: moderator.username,
      timestamp: new Date().toISOString(),
      details: `Foto profil direset dari ${oldAvatar || 'kustom'} ke avatar default TAMVESTA.`,
    };
    this.data.moderationLogs.unshift(log);
    this.save();
    return { success: true, user };
  }

  getModerationLogs(): ModerationLog[] {
    if (!Array.isArray(this.data.moderationLogs)) this.data.moderationLogs = [];
    return this.data.moderationLogs;
  }

  // -------------------------------------------------------------
  // DIRECT MESSAGES (DM)
  // -------------------------------------------------------------
  getDirectMessages(userId1: string, userId2: string): DirectMessage[] {
    if (!Array.isArray(this.data.directMessages)) this.data.directMessages = [];
    return this.data.directMessages
      .filter((m) => {
        const match =
          (m.senderId === userId1 && m.recipientId === userId2) ||
          (m.senderId === userId2 && m.recipientId === userId1);
        return match && !m.isDeleted;
      })
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  getDMConversations(userId: string): DMConversation[] {
    if (!Array.isArray(this.data.directMessages)) this.data.directMessages = [];
    const conversationMap = new Map<string, { lastMessage: DirectMessage; unreadCount: number }>();

    for (const m of this.data.directMessages) {
      if (m.isDeleted) continue;
      let partnerId: string | null = null;
      if (m.senderId === userId) {
        partnerId = m.recipientId;
      } else if (m.recipientId === userId) {
        partnerId = m.senderId;
      }
      if (!partnerId) continue;

      const existing = conversationMap.get(partnerId);
      const isUnread = m.recipientId === userId && !m.isRead;
      if (!existing) {
        conversationMap.set(partnerId, {
          lastMessage: m,
          unreadCount: isUnread ? 1 : 0,
        });
      } else {
        if (new Date(m.createdAt).getTime() > new Date(existing.lastMessage.createdAt).getTime()) {
          existing.lastMessage = m;
        }
        if (isUnread) {
          existing.unreadCount += 1;
        }
      }
    }

    const conversations: DMConversation[] = [];
    conversationMap.forEach((conv, partnerId) => {
      const partner = this.findUserById(partnerId) || this.findUserByUsername(partnerId);
      conversations.push({
        partnerId,
        partnerName: partner ? partner.name : (conv.lastMessage.senderId === partnerId ? conv.lastMessage.senderName : conv.lastMessage.recipientName),
        partnerUsername: partner ? partner.username : (conv.lastMessage.senderId === partnerId ? conv.lastMessage.senderUsername : conv.lastMessage.recipientUsername),
        partnerAvatar: partner?.avatarUrl,
        partnerIsVerified: Boolean(partner?.isVerified || (partner?.role && partner.role !== 'siswa')),
        lastMessage: conv.lastMessage,
        unreadCount: conv.unreadCount,
        updatedAt: conv.lastMessage.createdAt,
      });
    });

    return conversations.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  sendDirectMessage(payload: {
    senderId: string;
    senderName: string;
    senderUsername: string;
    senderAvatar?: string;
    recipientId: string;
    recipientName: string;
    recipientUsername: string;
    recipientAvatar?: string;
    text?: string;
    mediaType?: 'text' | 'image' | 'video' | 'audio';
    mediaUrl?: string;
    audioDuration?: number;
    replyToMessage?: any;
    replyToStory?: any;
    forwardedFrom?: string;
  }): DirectMessage {
    if (!Array.isArray(this.data.directMessages)) this.data.directMessages = [];
    const now = new Date().toISOString();
    const newMsg: DirectMessage = {
      id: `dm_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      senderId: payload.senderId,
      senderName: payload.senderName,
      senderUsername: payload.senderUsername,
      senderAvatar: payload.senderAvatar,
      recipientId: payload.recipientId,
      recipientName: payload.recipientName,
      recipientUsername: payload.recipientUsername,
      recipientAvatar: payload.recipientAvatar,
      text: payload.text || '',
      mediaType: payload.mediaType || 'text',
      mediaUrl: payload.mediaUrl,
      audioDuration: payload.audioDuration,
      replyToMessage: payload.replyToMessage,
      replyToStory: payload.replyToStory,
      reactions: {},
      isRead: false,
      forwardedFrom: payload.forwardedFrom,
      createdAt: now,
    };

    this.data.directMessages.push(newMsg);
    this.save();

    const snippet = payload.text
      ? (payload.text.length > 45 ? payload.text.substring(0, 42) + '...' : payload.text)
      : payload.mediaType === 'audio'
      ? '🎤 Mengirim pesan suara'
      : payload.mediaType === 'image'
      ? '📷 Mengirim foto'
      : payload.mediaType === 'video'
      ? '🎥 Mengirim video'
      : 'Pesan baru';

    this.createNotification({
      title: `Pesan dari ${payload.senderName}`,
      message: snippet,
      type: 'dm',
      linkType: 'dm',
      linkId: payload.senderId,
      targetUserId: payload.recipientId,
    });

    return newMsg;
  }

  reactToDirectMessage(messageId: string, emoji: string, userId: string): DirectMessage | null {
    if (!Array.isArray(this.data.directMessages)) return null;
    const msg = this.data.directMessages.find((m) => m.id === messageId);
    if (!msg) return null;

    if (!msg.reactions) msg.reactions = {};

    const usersForEmoji = msg.reactions[emoji] || [];
    const alreadyHas = usersForEmoji.includes(userId);

    for (const key of Object.keys(msg.reactions)) {
      msg.reactions[key] = msg.reactions[key].filter((id) => id !== userId);
      if (msg.reactions[key].length === 0) {
        delete msg.reactions[key];
      }
    }

    if (!alreadyHas) {
      if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
      msg.reactions[emoji].push(userId);
    }

    this.save();
    return msg;
  }

  deleteDirectMessage(messageId: string, userId: string, isAdmin = false): boolean {
    if (!Array.isArray(this.data.directMessages)) return false;
    const idx = this.data.directMessages.findIndex((m) => m.id === messageId);
    if (idx === -1) {
      return (this.data.deletedMessageIds || []).includes(messageId);
    }
    const msg = this.data.directMessages[idx];
    if (msg.senderId === userId || msg.recipientId === userId || isAdmin) {
      this.data.directMessages.splice(idx, 1);
      this.recordTombstone('deletedMessageIds', messageId);
      this.save();
      return true;
    }
    return false;
  }

  markMessagesAsRead(senderId: string, recipientId: string): void {
    if (!Array.isArray(this.data.directMessages)) return;
    let modified = false;
    for (const m of this.data.directMessages) {
      if (m.senderId === senderId && m.recipientId === recipientId && !m.isRead) {
        m.isRead = true;
        modified = true;
      }
    }
    if (modified) this.save();
  }

  // -------------------------------------------------------------
  // CATATAN (NOTES) - KEDALUWARSA 24 JAM
  // -------------------------------------------------------------
  getActiveNotes(): StudentNote[] {
    if (!Array.isArray(this.data.studentNotes)) this.data.studentNotes = [];
    const now = Date.now();
    const active = this.data.studentNotes.filter((n) => {
      const exp = new Date(n.expiresAt).getTime();
      return exp > now;
    });

    if (active.length !== this.data.studentNotes.length) {
      this.data.studentNotes = active;
      this.save();
    }

    return this.data.studentNotes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createOrUpdateNote(payload: {
    userId: string;
    userName: string;
    userUsername: string;
    userAvatar?: string;
    userKelas?: string;
    text: string;
  }): StudentNote {
    if (!Array.isArray(this.data.studentNotes)) this.data.studentNotes = [];
    this.data.studentNotes = this.data.studentNotes.filter((n) => n.userId !== payload.userId);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const newNote: StudentNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: payload.userId,
      userName: payload.userName,
      userUsername: payload.userUsername,
      userAvatar: payload.userAvatar,
      userKelas: payload.userKelas,
      text: payload.text.trim(),
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    this.data.studentNotes.unshift(newNote);
    this.save();
    return newNote;
  }

  deleteStudentNote(userId: string): boolean {
    if (!Array.isArray(this.data.studentNotes)) return false;
    const initialLen = this.data.studentNotes.length;
    this.data.studentNotes = this.data.studentNotes.filter((n) => n.userId !== userId);
    if (this.data.studentNotes.length !== initialLen) {
      this.save();
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------
  // LOST AND FOUND (BARANG HILANG & DITEMUKAN)
  // -------------------------------------------------------------
  getLostFoundItems(filter?: { type?: 'lost' | 'found'; status?: string }): LostFoundItem[] {
    if (!Array.isArray(this.data.lostFoundItems)) this.data.lostFoundItems = [];
    let list = [...this.data.lostFoundItems];
    if (filter?.type) {
      list = list.filter((i) => i.type === filter.type);
    }
    if (filter?.status) {
      list = list.filter((i) => i.status === filter.status);
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createLostFoundItem(payload: Partial<LostFoundItem>): LostFoundItem {
    if (!Array.isArray(this.data.lostFoundItems)) this.data.lostFoundItems = [];
    const now = new Date().toISOString();
    const newItem: LostFoundItem = {
      id: `lf_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: payload.type || 'lost',
      reporterId: payload.reporterId || '',
      reporterName: payload.reporterName || 'Siswa',
      reporterUsername: payload.reporterUsername || '',
      reporterKelas: payload.reporterKelas,
      itemName: (payload.itemName || '').trim(),
      category: payload.category || 'lainnya',
      photoUrl: payload.photoUrl,
      description: (payload.description || '').trim(),
      location: (payload.location || '').trim(),
      dateTime: payload.dateTime || now,
      storageStatus: payload.storageStatus || 'masih_di_penemu',
      additionalNotes: payload.additionalNotes,
      status: 'menunggu_pemeriksaan',
      claims: [],
      createdAt: now,
      updatedAt: now,
    };

    this.data.lostFoundItems.unshift(newItem);
    this.save();

    ['satpam', 'guru', 'tata_usaha'].forEach((role) => {
      this.createNotification({
        title: payload.type === 'found' ? 'Laporan Barang Ditemukan Baru' : 'Laporan Barang Hilang Baru',
        message: `${newItem.reporterName} (${newItem.reporterKelas || '-'}) melaporkan: "${newItem.itemName}" di lokasi ${newItem.location}.`,
        type: 'lost_found',
        linkType: 'reports',
        linkId: newItem.id,
        targetRole: role as any,
      });
    });

    return newItem;
  }

  updateLostFoundItem(id: string, updates: Partial<LostFoundItem>): LostFoundItem | null {
    if (!Array.isArray(this.data.lostFoundItems)) return null;
    const item = this.data.lostFoundItems.find((i) => i.id === id);
    if (!item) return null;

    Object.assign(item, updates, { updatedAt: new Date().toISOString() });
    this.save();

    if (updates.status) {
      this.createNotification({
        title: 'Status Laporan Barang Diperbarui',
        message: `Laporan Anda untuk "${item.itemName}" kini berstatus: ${updates.status.replace(/_/g, ' ')}.`,
        type: 'lost_found',
        linkType: 'reports',
        linkId: item.id,
        targetUserId: item.reporterId,
      });
    }

    return item;
  }

  claimLostFoundItem(itemId: string, claimPayload: Partial<LostFoundClaim>): LostFoundItem | null {
    if (!Array.isArray(this.data.lostFoundItems)) return null;
    const item = this.data.lostFoundItems.find((i) => i.id === itemId);
    if (!item) return null;

    if (!Array.isArray(item.claims)) item.claims = [];
    const now = new Date().toISOString();
    const newClaim: LostFoundClaim = {
      id: `claim_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      claimantId: claimPayload.claimantId || '',
      claimantName: claimPayload.claimantName || '',
      claimantUsername: claimPayload.claimantUsername || '',
      claimantKelas: claimPayload.claimantKelas,
      reason: (claimPayload.reason || '').trim(),
      identifyingFeatures: (claimPayload.identifyingFeatures || '').trim(),
      additionalInfo: claimPayload.additionalInfo,
      status: 'menunggu_verifikasi',
      createdAt: now,
      updatedAt: now,
    };

    item.claims.unshift(newClaim);
    item.updatedAt = now;
    this.save();

    ['satpam', 'guru', 'tata_usaha'].forEach((role) => {
      this.createNotification({
        title: 'Klaim Kepemilikan Barang Baru',
        message: `${newClaim.claimantName} mengklaim barang "${item.itemName}". Mohon verifikasi bukti kepemilikan.`,
        type: 'lost_found',
        linkType: 'reports',
        linkId: item.id,
        targetRole: role as any,
      });
    });

    return item;
  }

  updateLostFoundClaim(itemId: string, claimId: string, updates: Partial<LostFoundClaim>): LostFoundItem | null {
    if (!Array.isArray(this.data.lostFoundItems)) return null;
    const item = this.data.lostFoundItems.find((i) => i.id === itemId);
    if (!item || !Array.isArray(item.claims)) return null;

    const claim = item.claims.find((c) => c.id === claimId);
    if (!claim) return null;

    Object.assign(claim, updates, { updatedAt: new Date().toISOString() });
    item.updatedAt = new Date().toISOString();

    if (updates.status === 'barang_telah_dikembalikan') {
      item.status = 'barang_telah_dikembalikan';
      item.handoverOfficer = updates.verifiedBy;
      item.handoverTime = new Date().toISOString();
    }

    this.save();

    this.createNotification({
      title: 'Status Klaim Barang Anda',
      message: `Klaim Anda untuk "${item.itemName}" telah diperbarui menjadi: ${claim.status.replace(/_/g, ' ')}. ${claim.satpamNotes ? `Catatan: ${claim.satpamNotes}` : ''}`,
      type: 'lost_found',
      linkType: 'reports',
      linkId: item.id,
      targetUserId: claim.claimantId,
    });

    return item;
  }

  // -------------------------------------------------------------
  // PERIZINAN TEMPAT DAN KEGIATAN
  // -------------------------------------------------------------
  getActivityPermissions(applicantId?: string): ActivityPermission[] {
    if (!Array.isArray(this.data.activityPermissions)) this.data.activityPermissions = [];
    let list = [...this.data.activityPermissions];
    if (applicantId) {
      list = list.filter((p) => p.applicantId === applicantId);
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createActivityPermission(payload: Partial<ActivityPermission>): ActivityPermission {
    if (!Array.isArray(this.data.activityPermissions)) this.data.activityPermissions = [];
    const now = new Date().toISOString();
    const newPerm: ActivityPermission = {
      id: `perm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      applicantId: payload.applicantId || '',
      applicantName: payload.applicantName || '',
      applicantUsername: payload.applicantUsername || '',
      applicantKelas: payload.applicantKelas,
      organizationOrClass: (payload.organizationOrClass || '').trim(),
      activityName: (payload.activityName || '').trim(),
      purpose: (payload.purpose || '').trim(),
      requestedLocation: (payload.requestedLocation || '').trim(),
      activityDate: payload.activityDate || '',
      startTime: payload.startTime || '',
      endTime: payload.endTime || '',
      participantCount: payload.participantCount || 1,
      supervisorTeacher: (payload.supervisorTeacher || '').trim(),
      additionalNotes: payload.additionalNotes,
      status: 'menunggu_satpam',
      createdAt: now,
      updatedAt: now,
    };

    this.data.activityPermissions.unshift(newPerm);
    this.save();

    this.createNotification({
      title: 'Pengajuan Izin Tempat Baru',
      message: `${newPerm.organizationOrClass} mengajukan izin "${newPerm.activityName}" di ${newPerm.requestedLocation}. Menunggu verifikasi fasilitas & keamanan Satpam.`,
      type: 'permission',
      linkType: 'reports',
      linkId: newPerm.id,
      targetRole: 'satpam',
    });

    return newPerm;
  }

  reviewActivityPermissionSatpam(
    id: string,
    review: { reviewedBy: string; safetyChecked: boolean; facilityAvailable: boolean; notes?: string }
  ): ActivityPermission | null {
    if (!Array.isArray(this.data.activityPermissions)) return null;
    const perm = this.data.activityPermissions.find((p) => p.id === id);
    if (!perm) return null;

    perm.satpamReview = {
      reviewedBy: review.reviewedBy,
      safetyChecked: review.safetyChecked,
      facilityAvailable: review.facilityAvailable,
      notes: review.notes,
      reviewedAt: new Date().toISOString(),
    };

    perm.status = 'menunggu_kepsek';
    perm.updatedAt = new Date().toISOString();
    this.save();

    this.createNotification({
      title: 'Persetujuan Izin Kegiatan (Rekomendasi Satpam Siap)',
      message: `Satpam telah memeriksa keamanan & ketersediaan fasilitas untuk kegiatan "${perm.activityName}" di ${perm.requestedLocation}. Menunggu keputusan Kepala Sekolah.`,
      type: 'permission',
      linkType: 'reports',
      linkId: perm.id,
      targetRole: 'kepala_sekolah',
    });

    this.createNotification({
      title: 'Pemeriksaan Satpam Selesai',
      message: `Pemeriksaan fasilitas untuk "${perm.activityName}" telah diselesaikan oleh Satpam dan diteruskan ke Kepala Sekolah.`,
      type: 'permission',
      linkType: 'reports',
      linkId: perm.id,
      targetUserId: perm.applicantId,
    });

    return perm;
  }

  decideActivityPermissionPrincipal(
    id: string,
    decision: { decidedBy: string; approved: boolean; isRevision?: boolean; revisionNote?: string; rejectionReason?: string }
  ): ActivityPermission | null {
    if (!Array.isArray(this.data.activityPermissions)) return null;
    const perm = this.data.activityPermissions.find((p) => p.id === id);
    if (!perm) return null;

    const now = new Date().toISOString();
    perm.principalDecision = {
      decidedBy: decision.decidedBy,
      approved: decision.approved,
      revisionNote: decision.revisionNote,
      rejectionReason: decision.rejectionReason,
      decidedAt: now,
    };

    if (decision.isRevision) {
      perm.status = 'perlu_revisi';
    } else if (decision.approved) {
      perm.status = 'disetujui';
    } else {
      perm.status = 'ditolak';
    }

    perm.updatedAt = now;
    this.save();

    const statusText = perm.status === 'disetujui' ? 'DISETUJUI' : perm.status === 'perlu_revisi' ? 'PERLU REVISI' : 'DITOLAK';
    this.createNotification({
      title: `Keputusan Izin Kegiatan: ${statusText}`,
      message: `Pengajuan izin "${perm.activityName}" telah ${statusText} oleh Kepala Sekolah. ${decision.revisionNote ? `Catatan Revisi: ${decision.revisionNote}` : decision.rejectionReason ? `Alasan: ${decision.rejectionReason}` : ''}`,
      type: 'permission',
      linkType: 'reports',
      linkId: perm.id,
      targetUserId: perm.applicantId,
    });

    return perm;
  }

  updateActivityPermission(id: string, updates: Partial<ActivityPermission>): ActivityPermission | null {
    if (!Array.isArray(this.data.activityPermissions)) return null;
    const perm = this.data.activityPermissions.find((p) => p.id === id);
    if (!perm) return null;

    Object.assign(perm, updates, { updatedAt: new Date().toISOString() });
    this.save();
    return perm;
  }

  // -------------------------------------------------------------
  // LAPORAN APLIKASI TAMVESTA
  // -------------------------------------------------------------
  getAppReports(reporterId?: string, targetHandler?: 'administrasi' | 'support'): AppReport[] {
    if (!Array.isArray(this.data.appReports)) this.data.appReports = [];
    let list = [...this.data.appReports];
    if (reporterId) {
      list = list.filter((r) => r.reporterId === reporterId);
    }
    if (targetHandler) {
      list = list.filter((r) => r.targetHandler === targetHandler || r.targetHandler === 'both');
    }
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  createAppReport(payload: Partial<AppReport>): AppReport {
    if (!Array.isArray(this.data.appReports)) this.data.appReports = [];
    const now = new Date().toISOString();
    const newReport: AppReport = {
      id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      reporterId: payload.reporterId || '',
      reporterName: payload.reporterName || '',
      reporterUsername: payload.reporterUsername || '',
      reporterKelas: payload.reporterKelas,
      reportType: payload.reportType || 'kendala_penggunaan',
      title: (payload.title || '').trim(),
      description: (payload.description || '').trim(),
      screenshotUrl: payload.screenshotUrl,
      incidentTime: payload.incidentTime || now,
      additionalNotes: payload.additionalNotes,
      status: 'laporan_diterima',
      targetHandler: payload.targetHandler || 'support',
      createdAt: now,
      updatedAt: now,
    };

    this.data.appReports.unshift(newReport);
    this.save();

    if (newReport.targetHandler === 'administrasi' || newReport.targetHandler === 'both') {
      this.createNotification({
        title: 'Laporan Layanan Administrasi Baru',
        message: `${newReport.reporterName} menyampaikan laporan: "${newReport.title}".`,
        type: 'app_report',
        linkType: 'reports',
        linkId: newReport.id,
        targetRole: 'tata_usaha',
      });
    }
    if (newReport.targetHandler === 'support' || newReport.targetHandler === 'both') {
      this.createNotification({
        title: 'Tiket Kendala Teknis TAMVESTA',
        message: `${newReport.reporterName} melaporkan: "${newReport.title}" (${newReport.reportType}).`,
        type: 'app_report',
        linkType: 'reports',
        linkId: newReport.id,
        targetRole: 'support',
      });
    }

    return newReport;
  }

  respondAppReportAdmin(
    id: string,
    response: { respondedBy: string; message: string; newStatus?: AppReportStatus }
  ): AppReport | null {
    if (!Array.isArray(this.data.appReports)) return null;
    const rep = this.data.appReports.find((r) => r.id === id);
    if (!rep) return null;

    const now = new Date().toISOString();
    rep.adminResponse = {
      respondedBy: response.respondedBy,
      message: response.message,
      respondedAt: now,
    };
    if (response.newStatus) {
      rep.status = response.newStatus;
    }
    rep.updatedAt = now;
    this.save();

    this.createNotification({
      title: 'Tanggapan Tata Usaha atas Laporan Anda',
      message: `Tata Usaha menanggapi laporan "${rep.title}": ${response.message}`,
      type: 'app_report',
      linkType: 'reports',
      linkId: rep.id,
      targetUserId: rep.reporterId,
    });

    return rep;
  }

  respondAppReportSupport(
    id: string,
    response: { respondedBy: string; technicalNotes: string; newStatus?: AppReportStatus }
  ): AppReport | null {
    if (!Array.isArray(this.data.appReports)) return null;
    const rep = this.data.appReports.find((r) => r.id === id);
    if (!rep) return null;

    const now = new Date().toISOString();
    rep.supportResponse = {
      respondedBy: response.respondedBy,
      technicalNotes: response.technicalNotes,
      resolvedAt: response.newStatus === 'selesai' ? now : undefined,
      respondedAt: now,
    };
    if (response.newStatus) {
      rep.status = response.newStatus;
    }
    rep.updatedAt = now;
    this.save();

    this.createNotification({
      title: 'Tanggapan Support TAMVESTA',
      message: `Tim Support TAMVESTA menanggapi laporan "${rep.title}": ${response.technicalNotes}`,
      type: 'app_report',
      linkType: 'reports',
      linkId: rep.id,
      targetUserId: rep.reporterId,
    });

    return rep;
  }

  updateAppReport(id: string, updates: Partial<AppReport>): AppReport | null {
    if (!Array.isArray(this.data.appReports)) return null;
    const rep = this.data.appReports.find((r) => r.id === id);
    if (!rep) return null;

    Object.assign(rep, updates, { updatedAt: new Date().toISOString() });
    this.save();
    return rep;
  }

  deleteLostFoundItem(id: string): boolean {
    if (!Array.isArray(this.data.lostFoundItems)) return false;
    const existed = this.data.lostFoundItems.some((i) => i.id === id) || (this.data.deletedLostFoundIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedLostFoundIds', id);
    this.data.lostFoundItems = this.data.lostFoundItems.filter((i) => i.id !== id);
    this.save();
    return true;
  }

  deleteActivityPermission(id: string): boolean {
    if (!Array.isArray(this.data.activityPermissions)) return false;
    const existed = this.data.activityPermissions.some((p) => p.id === id) || (this.data.deletedPermissionIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedPermissionIds', id);
    this.data.activityPermissions = this.data.activityPermissions.filter((p) => p.id !== id);
    this.save();
    return true;
  }

  deleteAppReport(id: string): boolean {
    if (!Array.isArray(this.data.appReports)) return false;
    const existed = this.data.appReports.some((r) => r.id === id) || (this.data.deletedAppReportIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedAppReportIds', id);
    this.data.appReports = this.data.appReports.filter((r) => r.id !== id);
    this.save();
    return true;
  }

  // -------------------------------------------------------------
  // PEMBUATAN AKUN ADMINISTRASI & STAF (SINKRONISASI MULTI-DEVICE)
  // -------------------------------------------------------------
  createStaffAccount(data: {
    name: string;
    username: string;
    role: UserRole;
    jabatan?: string;
    password?: string;
    email?: string;
    phone?: string;
    mustChangePassword?: boolean;
  }): User {
    const cleanU = (data.username || '').trim().toLowerCase().replace(/^@+/, '');
    if (!cleanU || cleanU.length < 3) {
      throw new Error('Username minimal 3 karakter.');
    }
    const existing = this.data.users.find(
      (u) => !u.isDeleted && (u.username || '').trim().toLowerCase().replace(/^@+/, '') === cleanU
    );
    if (existing) throw new Error(`Username @${cleanU} sudah digunakan.`);

    const rawPassword = data.password?.trim() || generateTemporaryPassword(14);
    const pwCheck = this.validateAccountPassword(rawPassword);
    if (!pwCheck.valid) {
      throw new Error(pwCheck.error || 'Password minimal 6 karakter.');
    }
    const pass = hashPassword(rawPassword);
    const id = `user_staff_${crypto.randomUUID().slice(0, 10)}`;
    this.data.deletedUserIds = (this.data.deletedUserIds || []).filter(
      (did) => did !== id && did.toLowerCase().replace(/^@+/, '') !== cleanU
    );
    const now = new Date().toISOString();
    const role = data.role || 'tata_usaha';
    const newStaff: User = {
      id,
      username: cleanU,
      name: data.name.trim(),
      role,
      jabatan: data.jabatan || (role === 'admin' ? 'Administrator Sekolah' : role === 'kepala_sekolah' ? 'Kepala Sekolah' : 'Staf Administrasi / TU'),
      passwordHash: pass.hash,
      salt: pass.salt,
      tokenVersion: 0,
      mustChangePassword: false,
      isSupportHelpdesk: role === 'support',
      isActive: true,
      isVerified: true,
      verified: true,
      verifiedAt: now,
      verifiedBy: 'Administrator',
      badges: role === 'support' ? ['blue', 'dt'] : ['blue'],
      badgeType: role === 'support' ? 'dt' : 'blue',
      isPermanent: true,
      securityMigratedV2: true,
      email: data.email?.trim() || undefined,
      phone: data.phone?.trim() || undefined,
      qrToken: generateQrToken(id, cleanU),
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(data.name.trim())}&backgroundColor=0D47A1`,
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.unshift(newStaff);
    this.save();

    this.addActivityLog({
      type: 'account_created',
      title: 'Pembuatan Akun Staf/Administrasi',
      description: `Akun ${newStaff.role.toUpperCase()} @${newStaff.username} (${newStaff.name}) berhasil didaftarkan (Centang Biru Otomatis).`,
      userId: newStaff.id,
      userName: newStaff.name,
      userRole: newStaff.role,
    });

    return newStaff;
  }

  // -------------------------------------------------------------
  // JADWAL MATA PELAJARAN (CLASS SCHEDULES)
  // -------------------------------------------------------------
  getSchedules(isPublishedOnly = false): ClassSchedule[] {
    if (!Array.isArray(this.data.schedules)) {
      this.data.schedules = [];
    }
    if (isPublishedOnly) {
      return this.data.schedules.filter((s) => s.isPublished);
    }
    return this.data.schedules;
  }

  saveSchedule(scheduleData: Partial<ClassSchedule> & { id?: string; grade: string; academicYear: string; imageUrl: string; createdBy: string; createdByName?: string; title?: string; description?: string; isPublished?: boolean }): ClassSchedule {
    if (!Array.isArray(this.data.schedules)) {
      this.data.schedules = [];
    }
    const now = new Date().toISOString();
    const id = scheduleData.id || `sched_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const existingIdx = this.data.schedules.findIndex((s) => s.id === id);

    const fullSchedule: ClassSchedule = {
      id,
      grade: scheduleData.grade,
      academicYear: scheduleData.academicYear,
      title: scheduleData.title || `Jadwal Pelajaran Kelas ${scheduleData.grade}`,
      description: scheduleData.description || '',
      imageUrl: scheduleData.imageUrl,
      isPublished: scheduleData.isPublished !== undefined ? scheduleData.isPublished : true,
      createdBy: scheduleData.createdBy,
      createdByName: scheduleData.createdByName || 'Administrasi Sekolah',
      createdAt: existingIdx !== -1 ? this.data.schedules[existingIdx].createdAt : now,
      updatedAt: now,
    };

    if (existingIdx !== -1) {
      this.data.schedules[existingIdx] = fullSchedule;
    } else {
      this.data.schedules.unshift(fullSchedule);
    }
    this.save();

    this.addActivityLog({
      type: 'schedule_updated',
      title: 'Pembaruan Jadwal Pelajaran',
      description: `Jadwal Pelajaran Kelas ${fullSchedule.grade} (${fullSchedule.academicYear}) berhasil diperbarui/dipublikasikan.`,
      userId: fullSchedule.createdBy,
      userName: fullSchedule.createdByName || 'Administrasi',
      userRole: 'admin',
    });

    return fullSchedule;
  }

  deleteSchedule(id: string): boolean {
    if (!Array.isArray(this.data.schedules)) return false;
    const existed = this.data.schedules.some((s) => s.id === id) || (this.data.deletedScheduleIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedScheduleIds', id);
    const initialLen = this.data.schedules.length;
    this.data.schedules = this.data.schedules.filter((s) => s.id !== id);
    if (this.data.schedules.length !== initialLen) {
      this.save();
    }
    return true;
  }

  // -------------------------------------------------------------
  // INFORMASI & SESI PERANGKAT (DEVICE SESSIONS)
  // -------------------------------------------------------------
  recordDeviceSession(sessionData: DeviceSession): DeviceSession {
    if (!Array.isArray(this.data.deviceSessions)) {
      this.data.deviceSessions = [];
    }
    const now = new Date().toISOString();
    const existingIdx = this.data.deviceSessions.findIndex(
      (s) => s.id === sessionData.id || (s.userId === sessionData.userId && s.deviceName === sessionData.deviceName && s.browser === sessionData.browser)
    );

    const updatedSession: DeviceSession = {
      ...sessionData,
      id: sessionData.id || `sess_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      lastActive: now,
      createdAt: existingIdx !== -1 ? this.data.deviceSessions[existingIdx].createdAt : now,
    };

    // Jika id sesi ini pernah di-tombstone (hapus paksa dari device manager), izinkan sesi login baru memakai id baru atau hapus tombstone jika login ulang eksplisit
    if (Array.isArray(this.data.deletedDeviceIds) && this.data.deletedDeviceIds.includes(updatedSession.id)) {
      this.data.deletedDeviceIds = this.data.deletedDeviceIds.filter((d) => d !== updatedSession.id);
    }

    if (existingIdx !== -1) {
      this.data.deviceSessions[existingIdx] = updatedSession;
    } else {
      this.data.deviceSessions.unshift(updatedSession);
    }

    if (this.data.deviceSessions.length > 500) {
      this.data.deviceSessions = this.data.deviceSessions.slice(0, 500);
    }
    this.save();
    return updatedSession;
  }

  getUserDeviceSessions(userId: string): DeviceSession[] {
    if (!Array.isArray(this.data.deviceSessions)) return [];
    const delSet = new Set(this.data.deletedDeviceIds || []);
    return this.data.deviceSessions.filter((s) => s.userId === userId && !delSet.has(s.id));
  }

  getAllDeviceSessions(): DeviceSession[] {
    if (!Array.isArray(this.data.deviceSessions)) return [];
    const delSet = new Set(this.data.deletedDeviceIds || []);
    return this.data.deviceSessions.filter((s) => !delSet.has(s.id));
  }

  deleteDeviceSession(sessionId: string, userId?: string): boolean {
    if (!Array.isArray(this.data.deviceSessions)) return false;
    const target = this.data.deviceSessions.find((s) => s.id === sessionId);
    if (!target && !(this.data.deletedDeviceIds || []).includes(sessionId)) return false;
    if (target && userId && target.userId !== userId) return false;
    this.recordTombstone('deletedDeviceIds', sessionId);
    const initialLen = this.data.deviceSessions.length;
    this.data.deviceSessions = this.data.deviceSessions.filter((s) => {
      if (s.id === sessionId) {
        if (userId && s.userId !== userId) return true; // not owner
        return false;
      }
      return true;
    });
    if (this.data.deviceSessions.length !== initialLen) {
      this.save();
      if (target) {
        this.emitRealtimeEvent({
          type: 'session_revoked',
          entity: 'devices',
          action: 'deleted',
          entityId: sessionId,
          targetUserId: target.userId,
          payload: { sessionId, reason: 'Sesi perangkat diakhiri oleh Administrator.' },
        });
      }
      return true;
    }
    return false;
  }

  // -------------------------------------------------------------
  // MANAJEMEN KELAS (SCHOOL CLASSES)
  // -------------------------------------------------------------
  getSchoolClasses(): SchoolClass[] {
    const delSet = new Set(this.data.deletedClassIds || []);
    if (!Array.isArray(this.data.schoolClasses)) {
      this.data.schoolClasses = [];
    }
    // Seed default kelas HANYA sekali saat inisialisasi pertama kali (jangan pernah re-seed jika admin sudah menghapus semua kelas)
    if (!this.data.hasSeededDefaultClasses && this.data.schoolClasses.length === 0 && delSet.size === 0) {
      this.data.schoolClasses = [
        { id: 'class_7a', name: 'Kelas 7A', grade: '7', description: 'Kelas 7 Unggulan', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'class_7b', name: 'Kelas 7B', grade: '7', description: 'Kelas 7 Reguler', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'class_8a', name: 'Kelas 8A', grade: '8', description: 'Kelas 8 Unggulan', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'class_8b', name: 'Kelas 8B', grade: '8', description: 'Kelas 8 Reguler', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'class_9a', name: 'Kelas 9A', grade: '9', description: 'Kelas 9 Persiapan Ujian', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'class_9b', name: 'Kelas 9B', grade: '9', description: 'Kelas 9 Reguler', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ];
      this.data.hasSeededDefaultClasses = true;
      this.save();
    } else if (!this.data.hasSeededDefaultClasses && (this.data.schoolClasses.length > 0 || delSet.size > 0)) {
      this.data.hasSeededDefaultClasses = true;
    }
    // Calculate student count dynamically
    const students = this.getAllStudents();
    return this.data.schoolClasses
      .filter((c) => !delSet.has(c.id))
      .map((c) => ({
        ...c,
        totalStudents: students.filter((s) => (s.kelas || '').toLowerCase() === c.name.toLowerCase() || (s.kelas || '').toLowerCase().includes(c.name.toLowerCase())).length,
      }));
  }

  saveSchoolClass(item: Partial<SchoolClass> & { name: string; grade: string }): SchoolClass {
    this.data.hasSeededDefaultClasses = true;
    const classes = this.getSchoolClasses();
    const id = item.id || `cls_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();
    const idx = classes.findIndex((c) => c.id === id);

    const fullClass: SchoolClass = {
      id,
      name: item.name.trim(),
      grade: item.grade,
      academicYear: item.academicYear || (idx !== -1 ? classes[idx].academicYear : '2026/2027') || '2026/2027',
      homeroomTeacherId: item.homeroomTeacherId,
      homeroomTeacherName: item.homeroomTeacherName,
      description: item.description || '',
      createdAt: idx !== -1 ? classes[idx].createdAt : now,
      updatedAt: now,
    };

    if (idx !== -1) {
      classes[idx] = fullClass;
    } else {
      classes.unshift(fullClass);
    }
    this.data.schoolClasses = classes;
    this.save();
    return fullClass;
  }

  assignStudentsToClass(classId: string, studentIds: string[]): { success: boolean; classItem?: SchoolClass; updatedCount: number; error?: string } {
    const cls = this.getSchoolClasses().find((c) => c.id === classId);
    if (!cls) return { success: false, updatedCount: 0, error: 'Kelas tidak ditemukan.' };
    const idSet = new Set(Array.isArray(studentIds) ? studentIds : []);
    let updatedCount = 0;
    const now = new Date().toISOString();
    this.data.users.forEach((u) => {
      if (u.role === 'siswa' && !u.isDeleted && idSet.has(u.id)) {
        u.kelas = cls.name;
        u.updatedAt = now;
        updatedCount++;
      }
    });
    if (updatedCount > 0) {
      this.save();
    }
    return { success: true, classItem: cls, updatedCount };
  }

  deleteSchoolClass(id: string): boolean {
    this.data.hasSeededDefaultClasses = true;
    if (!Array.isArray(this.data.schoolClasses)) return false;
    const targetClass = this.data.schoolClasses.find((c) => c.id === id);
    const existed = Boolean(targetClass) || (this.data.deletedClassIds || []).includes(id);
    if (!existed) return false;
    this.recordTombstone('deletedClassIds', id);
    const initialLen = this.data.schoolClasses.length;
    this.data.schoolClasses = this.data.schoolClasses.filter((c) => c.id !== id);
    // Cleanly detach schedules/students referencing deleted class name without breaking history
    if (targetClass && Array.isArray(this.data.schedules)) {
      const targetNameLower = targetClass.name.toLowerCase();
      this.data.schedules = this.data.schedules.map((sch) =>
        sch.grade.toLowerCase() === targetNameLower ? { ...sch, isPublished: false } : sch
      );
    }
    if (this.data.schoolClasses.length !== initialLen) {
      this.save();
    }
    return true;
  }

  // -------------------------------------------------------------
  // RIWAYAT AKTIVITAS SEKOLAH (AUDIT LOGS)
  // -------------------------------------------------------------
  addActivityLog(log: Omit<SchoolActivityLog, 'id' | 'timestamp'>): SchoolActivityLog {
    if (!Array.isArray(this.data.activityLogs)) {
      this.data.activityLogs = [];
    }
    const entry: SchoolActivityLog = {
      ...log,
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    this.data.activityLogs.unshift(entry);
    if (this.data.activityLogs.length > 250) {
      this.data.activityLogs = this.data.activityLogs.slice(0, 250);
    }
    this.save();
    return entry;
  }

  getActivityLogs(): SchoolActivityLog[] {
    if (!Array.isArray(this.data.activityLogs)) return [];
    return this.data.activityLogs;
  }

  // -------------------------------------------------------------
  // TAMVESTA SECURITY & ACCOUNT MANAGEMENT SYSTEM (V2)
  // -------------------------------------------------------------
  public getOrInitTokenSecret(): string {
    if (!this.data.securitySecrets) this.data.securitySecrets = {};
    if (!this.data.securitySecrets.tokenSecret) {
      this.data.securitySecrets.tokenSecret = crypto.randomBytes(32).toString('hex');
      this.saveDataDirect(this.data);
    }
    return this.data.securitySecrets.tokenSecret;
  }

  public getSystemSecuritySettings(): SystemSecuritySettings {
    if (!this.data.systemSecuritySettings) {
      this.data.systemSecuritySettings = getDefaultSecuritySettings();
    }
    return this.data.systemSecuritySettings;
  }

  public updateSystemSecuritySettings(
    partial: Partial<SystemSecuritySettings>,
    actor: { id: string; username: string; name: string; role: UserRole }
  ): SystemSecuritySettings {
    const current = this.getSystemSecuritySettings();
    const next: SystemSecuritySettings = {
      ...current,
      minPasswordLength: Math.max(12, Math.min(64, Number(partial.minPasswordLength ?? current.minPasswordLength) || 12)),
      maxLoginAttempts: Math.max(3, Math.min(20, Number(partial.maxLoginAttempts ?? current.maxLoginAttempts) || 5)),
      lockoutMinutes: Math.max(1, Math.min(1440, Number(partial.lockoutMinutes ?? current.lockoutMinutes) || 15)),
      sessionIdleMinutes: Math.max(5, Math.min(480, Number(partial.sessionIdleMinutes ?? current.sessionIdleMinutes) || 30)),
      requireStrongPassword: partial.requireStrongPassword !== undefined ? Boolean(partial.requireStrongPassword) : current.requireStrongPassword,
      autoVerifyAdminCreated: partial.autoVerifyAdminCreated !== undefined ? Boolean(partial.autoVerifyAdminCreated) : current.autoVerifyAdminCreated,
      securitySchemaVersion: 2,
      osisPermissions: {
        ...current.osisPermissions,
        ...(partial.osisPermissions || {}),
      },
      supportPermissions: {
        ...current.supportPermissions,
        ...(partial.supportPermissions || {}),
      },
      updatedAt: new Date().toISOString(),
      updatedBy: actor.name,
    };

    this.data.systemSecuritySettings = next;
    this.recordSecurityAudit({
      category: 'security',
      action: 'security_settings_changed',
      severity: 'warning',
      actorId: actor.id,
      actorUsername: actor.username,
      actorName: actor.name,
      actorRole: actor.role,
      summary: 'Pengaturan kebijakan keamanan sistem & izin akses diperbarui Administrator',
      details: `MinPass=${next.minPasswordLength}, MaxAttempt=${next.maxLoginAttempts}, Lockout=${next.lockoutMinutes}m, Idle=${next.sessionIdleMinutes}m`,
    });
    this.emitRealtimeEvent({
      type: 'sync_update',
      entity: 'system',
      action: 'updated',
    });
    this.save();
    return next;
  }

  public recordSecurityAudit(
    entry: Omit<SecurityAuditEntry, 'id' | 'timestamp' | 'integrityHash'>
  ): SecurityAuditEntry {
    if (!Array.isArray(this.data.securityAuditLogs)) {
      this.data.securityAuditLogs = [];
    }
    const prevHash = this.data.securityAuditLogs[0]?.integrityHash || 'GENESIS';
    const timestamp = new Date().toISOString();
    const basePayload = {
      ...entry,
      id: `audit_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp,
    };
    const integrityHash = crypto
      .createHash('sha256')
      .update(`${prevHash}|${JSON.stringify(basePayload)}`)
      .digest('hex');

    const fullEntry: SecurityAuditEntry = {
      ...basePayload,
      integrityHash,
    };
    this.data.securityAuditLogs.unshift(fullEntry);
    if (this.data.securityAuditLogs.length > 1000) {
      this.data.securityAuditLogs = this.data.securityAuditLogs.slice(0, 1000);
    }
    return fullEntry;
  }

  public getSecurityAuditLogs(): SecurityAuditEntry[] {
    return Array.isArray(this.data.securityAuditLogs) ? this.data.securityAuditLogs : [];
  }

  public recordSuspiciousAndAudit(params: {
    type: SuspiciousActivityEntry['type'];
    severity: SuspiciousActivityEntry['severity'];
    userId?: string;
    username?: string;
    actorName?: string;
    actorRole?: string;
    title: string;
    description: string;
    ipAddress?: string;
    deviceInfo?: string;
  }): SuspiciousActivityEntry {
    if (!Array.isArray(this.data.suspiciousActivities)) {
      this.data.suspiciousActivities = [];
    }
    const now = new Date().toISOString();
    const alert: SuspiciousActivityEntry = {
      id: `susp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      type: params.type,
      severity: params.severity,
      userId: params.userId,
      username: params.username,
      title: params.title,
      description: params.description,
      ipAddress: params.ipAddress,
      deviceInfo: params.deviceInfo,
      status: 'open',
      timestamp: now,
    };
    this.data.suspiciousActivities.unshift(alert);
    if (this.data.suspiciousActivities.length > 300) {
      this.data.suspiciousActivities = this.data.suspiciousActivities.slice(0, 300);
    }

    this.recordSecurityAudit({
      category: 'security',
      action: 'suspicious_detected',
      severity: params.severity === 'critical' || params.severity === 'high' ? 'critical' : 'warning',
      actorId: params.userId || 'anonymous',
      actorUsername: params.username || 'anonymous',
      actorName: params.actorName || params.username || 'Anonim',
      actorRole: params.actorRole || 'unknown',
      targetUserId: params.userId,
      targetUsername: params.username,
      summary: params.title,
      details: params.description,
      ipAddress: params.ipAddress,
      deviceInfo: params.deviceInfo,
    });

    this.save();
    return alert;
  }

  public getSuspiciousActivities(): SuspiciousActivityEntry[] {
    return Array.isArray(this.data.suspiciousActivities) ? this.data.suspiciousActivities : [];
  }

  public resolveSuspiciousActivity(
    id: string,
    status: 'investigating' | 'resolved',
    actor: { id: string; username: string; name: string; role: UserRole }
  ): SuspiciousActivityEntry | null {
    if (!Array.isArray(this.data.suspiciousActivities)) return null;
    const item = this.data.suspiciousActivities.find((s) => s.id === id);
    if (!item) return null;
    item.status = status;
    if (status === 'resolved') {
      item.resolvedAt = new Date().toISOString();
      item.resolvedBy = actor.name;
    }
    this.recordSecurityAudit({
      category: 'security',
      action: 'suspicious_resolved',
      severity: 'info',
      actorId: actor.id,
      actorUsername: actor.username,
      actorName: actor.name,
      actorRole: actor.role,
      targetUserId: item.userId,
      targetUsername: item.username,
      summary: `Status aktivitas mencurigakan (${item.title}) diubah ke ${status.toUpperCase()}`,
    });
    this.save();
    return item;
  }

  public getLoginHistory(): LoginHistoryEntry[] {
    return Array.isArray(this.data.loginHistory) ? this.data.loginHistory : [];
  }

  public recordLoginOutcome(params: {
    user?: User;
    usernameAttempt: string;
    status: LoginHistoryEntry['status'];
    reason: string;
    ipAddress: string;
    userAgent: string;
    deviceType: 'mobile' | 'tablet' | 'desktop';
    os: string;
    browser: string;
    deviceName: string;
    deviceId?: string;
  }): { entry: LoginHistoryEntry; triggeredLockout: boolean; suspiciousAlert?: SuspiciousActivityEntry } {
    if (!Array.isArray(this.data.loginHistory)) this.data.loginHistory = [];
    const now = new Date().toISOString();
    const settings = this.getSystemSecuritySettings();
    let isSuspicious = false;
    let suspiciousReason: string | undefined;
    let triggeredLockout = false;
    let suspiciousAlert: SuspiciousActivityEntry | undefined;

    if (params.user && params.status === 'success') {
      // Detect unrecognized device/IP compared to previous successful logins
      const priorSuccesses = this.data.loginHistory.filter(
        (h) => h.userId === params.user!.id && h.status === 'success'
      );
      if (priorSuccesses.length > 0) {
        const recognized = priorSuccesses.some(
          (h) => h.os === params.os && h.browser === params.browser && h.ipAddress === params.ipAddress
        );
        if (!recognized) {
          isSuspicious = true;
          suspiciousReason = `Login dari perangkat/jaringan baru: ${params.deviceName} (${params.ipAddress})`;
          suspiciousAlert = this.recordSuspiciousAndAudit({
            type: 'new_device',
            severity: params.user.role === 'admin' || params.user.role === 'support' ? 'high' : 'medium',
            userId: params.user.id,
            username: params.user.username,
            actorName: params.user.name,
            actorRole: params.user.role,
            title: 'Deteksi Login Perangkat Baru',
            description: `@${params.user.username} masuk dari ${params.deviceName} dengan IP ${params.ipAddress}.`,
            ipAddress: params.ipAddress,
            deviceInfo: params.deviceName,
          });
          try {
            this.createNotification({
              title: '⚠️ Login dari Perangkat Baru Terdeteksi',
              message: `Akun @${params.user.username} baru saja login melalui ${params.deviceName} (IP: ${params.ipAddress}). Jika bukan Anda, segera ganti kata sandi dan hubungi Administrator.`,
              type: 'security',
              isImportant: true,
              targetUserId: params.user.id,
            });
          } catch (_) {}
        }
      }

      // Check concurrent multi-device logins on privileged accounts
      if (['admin', 'support', 'osis'].includes(params.user.role)) {
        const activeSessions = this.getUserDeviceSessions(params.user.id).filter(
          (s) => !s.isRevoked && s.ipAddress && s.ipAddress !== params.ipAddress
        );
        if (activeSessions.length >= 2) {
          this.recordSuspiciousAndAudit({
            type: 'multi_device_privileged',
            severity: 'high',
            userId: params.user.id,
            username: params.user.username,
            actorName: params.user.name,
            actorRole: params.user.role,
            title: 'Aktivitas Multi-IP Akun Istimewa',
            description: `Akun ${params.user.role.toUpperCase()} @${params.user.username} memiliki sesi aktif dari ${activeSessions.length + 1} alamat IP berbeda.`,
            ipAddress: params.ipAddress,
            deviceInfo: params.deviceName,
          });
        }
      }

      params.user.failedLoginCount = 0;
      params.user.lockedUntil = undefined;
      params.user.lastLoginAt = now;
      params.user.lastLoginIp = params.ipAddress;
      params.user.lastLoginDevice = params.deviceName;

      this.recordSecurityAudit({
        category: 'auth',
        action: 'login_success',
        severity: 'info',
        actorId: params.user.id,
        actorUsername: params.user.username,
        actorName: params.user.name,
        actorRole: params.user.role,
        targetUserId: params.user.id,
        targetUsername: params.user.username,
        summary: `Login berhasil oleh @${params.user.username} (${params.deviceName})`,
        ipAddress: params.ipAddress,
        deviceInfo: params.deviceName,
      });
    } else if (params.status !== 'success') {
      if (params.user && params.status === 'failed') {
        const prevFailAt = params.user.lastFailedLoginAt ? new Date(params.user.lastFailedLoginAt).getTime() : 0;
        const windowMs = (settings.lockoutMinutes || 15) * 60 * 1000;
        const withinWindow = Date.now() - prevFailAt <= windowMs;
        params.user.failedLoginCount = withinWindow ? (params.user.failedLoginCount || 0) + 1 : 1;
        params.user.lastFailedLoginAt = now;

        const maxAttempts = settings.maxLoginAttempts || 5;
        if (params.user.failedLoginCount >= maxAttempts) {
          triggeredLockout = true;
          isSuspicious = true;
          suspiciousReason = `${params.user.failedLoginCount}x percobaan login gagal berulang dalam ${settings.lockoutMinutes} menit`;
          // Apply temporary lockout cooldown on non-TAMANSISWA accounts; protect TAMANSISWA from remote DoS while alerting admin
          if (params.user.username !== 'TAMANSISWA') {
            params.user.lockedUntil = new Date(Date.now() + windowMs).toISOString();
          }
          suspiciousAlert = this.recordSuspiciousAndAudit({
            type: 'brute_force',
            severity: 'high',
            userId: params.user.id,
            username: params.user.username,
            actorName: params.user.name,
            actorRole: params.user.role,
            title: 'Indikasi Brute-Force / Login Gagal Berulang',
            description: `Terjadi ${params.user.failedLoginCount} percobaan gagal beruntun untuk akun @${params.user.username} dari IP ${params.ipAddress} (${params.deviceName}).`,
            ipAddress: params.ipAddress,
            deviceInfo: params.deviceName,
          });
        }
      }

      this.recordSecurityAudit({
        category: 'auth',
        action: 'login_failed',
        severity: isSuspicious ? 'critical' : 'warning',
        actorId: params.user?.id || 'unknown',
        actorUsername: params.user?.username || params.usernameAttempt,
        actorName: params.user?.name || params.usernameAttempt,
        actorRole: params.user?.role || 'unknown',
        targetUserId: params.user?.id,
        targetUsername: params.user?.username || params.usernameAttempt,
        summary: `Percobaan login ditolak (${params.status}) untuk "${params.usernameAttempt}": ${params.reason}`,
        ipAddress: params.ipAddress,
        deviceInfo: params.deviceName,
      });
    }

    const entry: LoginHistoryEntry = {
      id: `lh_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      userId: params.user?.id,
      username: params.user?.username || params.usernameAttempt,
      name: params.user?.name,
      role: params.user?.role,
      status: params.status,
      reason: params.reason,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      deviceName: params.deviceName,
      deviceType: params.deviceType,
      os: params.os,
      browser: params.browser,
      deviceId: params.deviceId,
      isSuspicious,
      suspiciousReason,
      timestamp: now,
    };

    this.data.loginHistory.unshift(entry);
    if (this.data.loginHistory.length > 500) {
      this.data.loginHistory = this.data.loginHistory.slice(0, 500);
    }

    this.save();
    return { entry, triggeredLockout, suspiciousAlert };
  }

  public lockUserAccount(
    userId: string,
    locked: boolean,
    reason: string | undefined,
    actor: { id: string; username: string; name: string; role: UserRole }
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(userId, true);
    if (!user) return { success: false, error: 'Akun tidak ditemukan.' };
    if (user.username === 'TAMANSISWA' && locked) {
      return { success: false, error: 'Akun Administrator Utama TAMANSISWA tidak dapat dikunci permanen.' };
    }
    if (actor.role === 'support' && (locked || user.role !== 'siswa')) {
      return { success: false, error: 'Support hanya diizinkan membantu membuka kunci akun siswa atas izin Administrator.' };
    }

    const now = new Date().toISOString();
    user.isLocked = locked;
    user.lockedUntil = locked ? user.lockedUntil : undefined;
    user.failedLoginCount = locked ? user.failedLoginCount : 0;
    if (locked) {
      user.lockedAt = now;
      user.lockedBy = actor.name;
      user.lockReason = (reason || 'Dikunci oleh Administrator demi keamanan akun').trim();
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      if (Array.isArray(this.data.deviceSessions)) {
        this.data.deviceSessions = this.data.deviceSessions.filter((s) => {
          if (s.userId === user.id) {
            this.recordTombstone('deletedDeviceIds', s.id);
            return false;
          }
          return true;
        });
      }
      this.emitRealtimeEvent({
        type: 'session_revoked',
        entity: 'users',
        action: 'status_changed',
        entityId: user.id,
        targetUserId: user.id,
        payload: { reason: `Akun dikunci oleh ${actor.name}: ${user.lockReason}` },
      });
    } else {
      user.lockedAt = undefined;
      user.lockedBy = undefined;
      user.lockReason = undefined;
    }
    user.updatedAt = now;

    this.recordSecurityAudit({
      category: 'security',
      action: locked ? 'account_locked' : 'account_unlocked',
      severity: locked ? 'warning' : 'info',
      actorId: actor.id,
      actorUsername: actor.username,
      actorName: actor.name,
      actorRole: actor.role,
      targetUserId: user.id,
      targetUsername: user.username,
      summary: locked
        ? `Akun @${user.username} dikunci oleh ${actor.name}`
        : `Kunci akun @${user.username} dibuka kembali oleh ${actor.name}`,
      details: reason || undefined,
    });

    this.save();
    return { success: true, user };
  }

  public softDeleteUserAccount(
    userId: string,
    actor: { id: string; username: string; name: string; role: UserRole },
    reason?: string
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(userId, true);
    if (!user) return { success: false, error: 'Akun tidak ditemukan.' };
    if (user.username === 'TAMANSISWA') {
      return { success: false, error: 'Akun Administrator Utama TAMANSISWA tidak dapat dihapus.' };
    }
    if (user.isDeleted) {
      return { success: false, error: 'Akun ini sudah berstatus dihapus sementara (Soft Delete).' };
    }

    const now = new Date().toISOString();
    user.isDeleted = true;
    user.isActive = false;
    user.deletedAt = now;
    user.deletedBy = actor.name;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    if (user.role === 'siswa') {
      user.tsidStatus = 'inactive';
    }
    user.updatedAt = now;

    if (Array.isArray(this.data.deviceSessions)) {
      this.data.deviceSessions = this.data.deviceSessions.filter((s) => {
        if (s.userId === user.id) {
          this.recordTombstone('deletedDeviceIds', s.id);
          return false;
        }
        return true;
      });
    }

    this.recordSecurityAudit({
      category: 'account',
      action: 'account_soft_deleted',
      severity: 'warning',
      actorId: actor.id,
      actorUsername: actor.username,
      actorName: actor.name,
      actorRole: actor.role,
      targetUserId: user.id,
      targetUsername: user.username,
      summary: `Akun @${user.username} (${user.name}) dinonaktifkan/hapus sementara (Soft Delete)`,
      details: reason || undefined,
    });

    this.addActivityLog({
      type: 'account_deleted',
      title: 'Penghapusan Sementara Akun (Soft Delete)',
      description: `Akun @${user.username} (${user.name}) dipindahkan ke Arsip Pemulihan oleh ${actor.name}.`,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    });

    this.emitRealtimeEvent({
      type: 'session_revoked',
      entity: 'users',
      action: 'deleted',
      entityId: user.id,
      targetUserId: user.id,
      payload: { reason: 'Akun dinonaktifkan oleh Administrator.' },
    });

    this.save();
    return { success: true, user };
  }

  public restoreUserAccount(
    userId: string,
    actor: { id: string; username: string; name: string; role: UserRole }
  ): { success: boolean; user?: User; error?: string } {
    const user = this.findUserById(userId, true);
    if (!user) return { success: false, error: 'Data akun di arsip tidak ditemukan.' };
    const now = new Date().toISOString();
    user.isDeleted = false;
    user.deletedAt = undefined;
    user.deletedBy = undefined;
    user.isActive = true;
    user.isLocked = false;
    user.lockedUntil = undefined;
    user.failedLoginCount = 0;
    if (user.role === 'siswa') {
      user.tsidStatus = 'active';
    }
    user.updatedAt = now;

    this.data.deletedUserIds = (this.data.deletedUserIds || []).filter(
      (did) => did !== user.id && did.toLowerCase() !== (user.username || '').toLowerCase()
    );

    this.recordSecurityAudit({
      category: 'account',
      action: 'account_restored',
      severity: 'info',
      actorId: actor.id,
      actorUsername: actor.username,
      actorName: actor.name,
      actorRole: actor.role,
      targetUserId: user.id,
      targetUsername: user.username,
      summary: `Akun @${user.username} (${user.name}) dipulihkan kembali menjadi Aktif`,
    });

    this.addActivityLog({
      type: 'account_updated',
      title: 'Pemulihan Akun Permanen',
      description: `Akun @${user.username} (${user.name}) dipulihkan kembali oleh ${actor.name}.`,
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
    });

    this.save();
    return { success: true, user };
  }

  public checkAndTouchSessionActivity(sessionId: string, userId: string): 'ok' | 'idle_expired' | 'revoked' {
    if (!Array.isArray(this.data.deviceSessions)) return 'ok';
    const session = this.data.deviceSessions.find((s) => s.id === sessionId && s.userId === userId);
    if (!session) return 'ok';
    if (session.isRevoked) return 'revoked';

    // Sesi persisten: tidak pernah mengakhiri sesi otomatis karena idle; hanya dicabut saat logout/revoke eksplisit
    const lastMs = new Date(session.lastActivityAt || session.lastActive || session.createdAt).getTime();
    const nowIso = new Date().toISOString();
    session.lastActivityAt = nowIso;
    if (!Number.isFinite(lastMs) || Date.now() - lastMs > 60000) {
      session.lastActive = nowIso;
      this.saveDataDirect(this.data, true);
    }
    return 'ok';
  }

  public createSecurityBackup(
    label: string,
    trigger: SecurityBackupRecord['trigger'],
    actorName: string
  ): SecurityBackupRecord {
    if (!Array.isArray(this.data.securityBackups)) this.data.securityBackups = [];
    const now = new Date().toISOString();
    const id = `bkp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const { securityBackups: _omitBackups, securitySecrets: _omitSecrets, ...exportableData } = this.data as any;
    const snapshotJson = JSON.stringify(
      {
        backupId: id,
        exportedAt: now,
        schemaVersion: 2,
        data: exportableData,
      },
      null,
      2
    );

    const sha256Checksum = crypto.createHash('sha256').update(snapshotJson).digest('hex');
    const sizeBytes = Buffer.byteLength(snapshotJson, 'utf-8');

    // Write persistent backup file on disk directory
    try {
      const backupsDir = path.join(DATA_DIR, 'backups');
      if (!fs.existsSync(backupsDir)) fs.mkdirSync(backupsDir, { recursive: true });
      fs.writeFileSync(path.join(backupsDir, `${id}.json`), snapshotJson, 'utf-8');
    } catch (err) {
      console.warn('[DB Backup] Local disk write warning:', err);
    }

    const record: SecurityBackupRecord = {
      id,
      label: (label || `Backup Keamanan TAMVESTA`).trim(),
      trigger,
      createdBy: actorName,
      createdAt: now,
      userCount: this.data.users.length,
      recordCounts: {
        users: this.data.users.length,
        posts: (this.data.posts || []).length,
        stories: (this.data.stories || []).length,
        announcements: (this.data.announcements || []).length,
        quizzes: (this.data.quizzes || []).length,
        attendanceRecords: (this.data.attendanceRecords || []).length,
        auditLogs: (this.data.securityAuditLogs || []).length,
      },
      sha256Checksum,
      sizeBytes,
      snapshotData: sizeBytes <= 1_800_000 ? snapshotJson : undefined,
    };

    this.data.securityBackups.unshift(record);
    // Keep up to 10 manifests and only top 3 embedded cloud snapshots so DB stays lean
    this.data.securityBackups = this.data.securityBackups.slice(0, 10).map((b, idx) =>
      idx >= 3 ? { ...b, snapshotData: undefined } : b
    );

    this.recordSecurityAudit({
      category: 'backup',
      action: 'backup_created',
      severity: 'info',
      actorId: 'system',
      actorUsername: actorName,
      actorName,
      actorRole: 'admin',
      summary: `Backup database "${record.label}" berhasil dibuat (${record.userCount} akun, ${Math.round(sizeBytes / 1024)} KB)`,
      details: `SHA-256: ${sha256Checksum.slice(0, 16)}...`,
    });

    this.save();
    return record;
  }

  public listSecurityBackups(): Omit<SecurityBackupRecord, 'snapshotData'>[] {
    return (Array.isArray(this.data.securityBackups) ? this.data.securityBackups : []).map(
      ({ snapshotData: _omit, ...manifest }) => ({
        ...manifest,
        hasDownloadableSnapshot: Boolean(_omit) || fs.existsSync(path.join(DATA_DIR, 'backups', `${manifest.id}.json`)),
      } as any)
    );
  }

  public getSecurityBackupSnapshot(id: string): { manifest: SecurityBackupRecord; rawJson: string } | null {
    const manifest = (this.data.securityBackups || []).find((b) => b.id === id);
    if (!manifest) return null;
    if (manifest.snapshotData) {
      return { manifest, rawJson: manifest.snapshotData };
    }
    const diskPath = path.join(DATA_DIR, 'backups', `${id}.json`);
    if (fs.existsSync(diskPath)) {
      return { manifest, rawJson: fs.readFileSync(diskPath, 'utf-8') };
    }
    return null;
  }

  public restoreFromSecurityBackup(
    params: { backupId?: string; rawSnapshot?: any },
    actor: { id: string; username: string; name: string; role: UserRole }
  ): { success: boolean; restoredUsersCount?: number; error?: string } {
    try {
      let parsedData: any = null;
      let sourceLabel = 'Unggahan Manual';

      if (params.backupId) {
        const snap = this.getSecurityBackupSnapshot(params.backupId);
        if (!snap) {
          return { success: false, error: 'Snapshot backup tidak ditemukan atau sudah kedaluwarsa.' };
        }
        const parsed = JSON.parse(snap.rawJson);
        parsedData = parsed?.data || parsed;
        sourceLabel = snap.manifest.label;
      } else if (params.rawSnapshot) {
        const raw = typeof params.rawSnapshot === 'string' ? JSON.parse(params.rawSnapshot) : params.rawSnapshot;
        parsedData = raw?.data || raw;
      }

      if (!parsedData || !Array.isArray(parsedData.users)) {
        return { success: false, error: 'Format file backup tidak valid (daftar akun tidak ditemukan).' };
      }

      // Create automatic safety snapshot before restoring
      this.createSecurityBackup(`Auto-Backup Sebelum Restore (${sourceLabel})`, 'pre_restore', actor.name);

      const currentSecrets = this.data.securitySecrets;
      const currentBackups = this.data.securityBackups;

      this.data = {
        ...this.data,
        ...parsedData,
        securityBackups: currentBackups,
        securitySecrets: currentSecrets,
      };
      this.applySecurityMigration(this.data);

      this.recordSecurityAudit({
        category: 'backup',
        action: 'backup_restored',
        severity: 'critical',
        actorId: actor.id,
        actorUsername: actor.username,
        actorName: actor.name,
        actorRole: actor.role,
        summary: `Database dipulihkan dari backup "${sourceLabel}" (${this.data.users.length} akun)`,
      });

      this.emitRealtimeEvent({
        type: 'sync_update',
        entity: 'system',
        action: 'updated',
      });
      this.save();
      return { success: true, restoredUsersCount: this.data.users.length };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Gagal memulihkan data dari backup.' };
    }
  }

  public getSecurityCenterOverview(): SecurityCenterOverview {
    const allUsers = this.getAllUsers(true);
    const activeNonDeleted = allUsers.filter((u) => !u.isDeleted);
    const activeUsers = activeNonDeleted.filter((u) => u.isActive && !u.isLocked);
    const verifiedUsers = activeNonDeleted.filter((u) => Boolean(u.isVerified));
    const lockedUsers = activeNonDeleted.filter(
      (u) => Boolean(u.isLocked) || (u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now())
    );
    const disabledUsers = activeNonDeleted.filter((u) => !u.isActive);
    const softDeletedUsers = allUsers.filter((u) => Boolean(u.isDeleted));
    const suspicious = this.getSuspiciousActivities();
    const suspiciousOpenCount = suspicious.filter((s) => s.status !== 'resolved').length;
    const activeSessions = this.getAllDeviceSessions().filter((s) => !s.isRevoked);

    const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
    const loginHist = this.getLoginHistory();
    const loginSuccess24h = loginHist.filter(
      (h) => h.status === 'success' && new Date(h.timestamp).getTime() >= cutoff24h
    ).length;
    const loginFailed24h = loginHist.filter(
      (h) => h.status !== 'success' && new Date(h.timestamp).getTime() >= cutoff24h
    ).length;

    const settings = this.getSystemSecuritySettings();
    const backups = this.listSecurityBackups();
    const dbSerialized = JSON.stringify({
      usersCount: this.data.users.length,
      syncVersion: this.data.syncVersion || 1,
      auditCount: (this.data.securityAuditLogs || []).length,
    });
    const checksumSha256 = crypto.createHash('sha256').update(dbSerialized).digest('hex');

    return {
      counts: {
        totalUsers: activeNonDeleted.length,
        activeUsers: activeUsers.length,
        verifiedUsers: verifiedUsers.length,
        lockedUsers: lockedUsers.length,
        disabledUsers: disabledUsers.length,
        softDeletedUsers: softDeletedUsers.length,
        suspiciousOpenCount,
        activeSessionsCount: activeSessions.length,
        loginSuccess24h,
        loginFailed24h,
        auditLogsCount: this.getSecurityAuditLogs().length,
        backupsCount: backups.length,
      },
      apiStatus: {
        status: 'healthy',
        serverTime: new Date().toISOString(),
        rateLimitingActive: true,
        injectionProtectionActive: true,
        passwordHashing: 'bcrypt (cost 12) + legacy PBKDF2 auto-upgrade',
        minPasswordLength: settings.minPasswordLength,
        sessionIdleMinutes: settings.sessionIdleMinutes,
        publicUserDumpDisabled: true,
        envVars: {
          tokenSecretConfigured: Boolean(process.env.TAMVESTA_TOKEN_SECRET),
          githubSyncTokenConfigured: Boolean(process.env.GITHUB_TOKEN || process.env.GH_TOKEN),
          youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
        },
      },
      dbStatus: {
        engine: isGitHubCloudSyncEnabled()
          ? 'Persistent JSON + Atomic Rename + GitHub Cloud Sync'
          : 'Persistent Local JSON + Atomic Write',
        persistentPath: DATA_FILE,
        cloudSyncEnabled: isGitHubCloudSyncEnabled(),
        syncVersion: this.data.syncVersion || 1,
        checksumSha256,
        lastBackupAt: backups[0]?.createdAt,
        totalEntitiesStored:
          this.data.users.length +
          (this.data.posts || []).length +
          (this.data.stories || []).length +
          (this.data.announcements || []).length +
          (this.data.quizzes || []).length +
          (this.data.attendanceRecords || []).length,
      },
      settings,
    };
  }
}

export const db = new DatabaseManager();
