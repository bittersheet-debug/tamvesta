export type UserRole = 'admin' | 'administrasi' | 'guru' | 'siswa' | 'osis' | 'kepala_sekolah' | 'tata_usaha' | 'panitia' | 'support' | 'satpam';

export type UserBadgeCode = 'blue' | 'sa' | 'dt' | 'developer';

export interface StoryHighlight {
  id: string;
  userId: string;
  title: string;
  coverUrl: string;
  storyIds: string[];
  storiesSnapshot?: {
    id: string;
    mediaType: 'photo' | 'video';
    mediaUrl: string;
    caption?: string;
    createdAt: string;
    durationSeconds?: number;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  nisn?: string;
  gender?: 'Laki-laki' | 'Perempuan';
  jabatan?: string;
  initialPassword?: string;
  password?: string;
  passwordHash: string;
  salt: string;
  mustChangePassword?: boolean;
  isActive: boolean;
  isAlumni?: boolean; // Status Siswa: Siswa Aktif vs Alumni
  isVerified?: boolean; // Status Terverifikasi Resmi
  verified?: boolean; // Alias eksplisit status Centang Biru di DB persisten
  verifiedAt?: string;
  verifiedBy?: string;
  isDeveloper?: boolean; // Centang kuning resmi (Developer Resmi TAMVESTA)
  isSupportHelpdesk?: boolean; // Akun Support Bantuan & Pergantian Password (wajib ganti sandi awal)
  isLocked?: boolean;
  lockedAt?: string;
  lockedBy?: string;
  lockReason?: string;
  failedLoginCount?: number;
  lastFailedLoginAt?: string;
  lockedUntil?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  isPermanent?: boolean;
  lastLoginAt?: string;
  lastLoginIp?: string;
  lastLoginDevice?: string;
  passwordUpdatedAt?: string;
  securityMigratedV2?: boolean;
  badgeType?: 'blue' | 'yellow' | 'developer' | 'green' | 'gold' | 'sa' | 'dt'; // Tipe lencana akun
  badges?: UserBadgeCode[]; // Daftar lencana aktif (Centang Biru, Siswa Aktif S.A, Developer Tamvesta D.T)
  followersCountDisplay?: string; // Tampilan pengikut kustom (misal: "1,1M" atau "1.1M")
  kelas?: string;
  classGrade?: string;
  classMajor?: string;
  // TAMANSISWA STUDENT ID (TSID)
  tsidNumber?: string;
  tsidIssuedAt?: string;
  tsidIssuedBy?: string;
  tsidStatus?: 'active' | 'revoked' | 'inactive';
  tsidVersion?: number;
  qrToken: string; // Secure unique identification token for attendance
  avatarUrl?: string;
  bio?: string;
  phone?: string; // Nomor Telepon / WhatsApp
  email?: string; // Gmail / Email siswa
  passwordChanged?: boolean; // True jika siswa sudah pernah mengganti kata sandi dari default
  contactInfoCompleted?: boolean; // True jika siswa sudah melengkapi nomor HP & Gmail
  lastUsernameChange?: string; // Catatan waktu perubahan username terakhir (maksimal 1x per 30 hari)
  // Pendaftaran Siswa Baru Mandiri (PPDB Portal)
  registrationStatus?: 'pending' | 'approved' | 'rejected';
  registrationNumber?: string;
  registeredAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  parentName?: string;
  birthPlaceDate?: string;
  address?: string;
  usernameChangeHistory?: { oldUsername: string; newUsername: string; changedAt: string }[];
  following?: string[]; // Daftar ID pengguna yang diikuti
  followers?: string[]; // Daftar ID pengikut
  highlights?: StoryHighlight[];
  tokenVersion?: number; // Dinaikkan saat password berubah / akun dinonaktifkan / dihapus untuk cabut sesi lama
  createdAt: string;
  updatedAt: string;
}

export interface RefreshSignal {
  id: string;
  userId: string;
  userName: string;
  userUsername: string;
  userKelas?: string;
  timestamp: string; // ISO string
  formattedTime?: string;
  status: 'received' | 'processed';
}

export interface ModerationLog {
  id: string;
  action: 'reset_avatar' | 'delete_post' | 'delete_story';
  targetUserId: string;
  targetUserName: string;
  targetUsername: string;
  targetUserKelas?: string;
  reason: string;
  moderatorId: string;
  moderatorName: string;
  moderatorUsername: string;
  timestamp: string;
  details?: string;
}

export interface PasswordResetRequest {
  id: string;
  ticketNumber?: string;
  userId: string;
  username: string;
  name: string;
  kelas?: string;
  role: UserRole;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  newPasswordHash?: string;
  newSalt?: string;
  newPassword?: string;
  createdAt: string;
  processedAt?: string;
  processedBy?: string;
  adminNote?: string;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  teacherId?: string;
  teacherName: string;
  description: string;
  grade: string;
  schedule: string;
  imageUrl: string;
  room?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DigitalBook {
  id: string;
  title: string;
  author: string;
  category: string;
  coverUrl: string;
  description: string;
  totalPages: number;
  publishedYear: string;
  content: string[];
  createdAt: string;
  pdfUrl?: string;
  downloadUrl?: string;
  sourceUrl?: string;
  bookType?: 'Buku Siswa' | 'Buku Guru' | 'Umum' | string;
  gradeLevel?: string;
  curriculum?: string;
  fileSize?: string;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: 'Penting' | 'Akademik' | 'Kegiatan' | 'Umum';
  authorName: string;
  authorRole: string;
  isPublished: boolean;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// ARTIKEL GURU & METODE PEMBELAJARAN
// -------------------------------------------------------------
export interface TeacherArticle {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  authorSubject?: string;
  title: string;
  summary: string;
  content: string;
  category: 'Artikel Guru' | 'Metode Pembelajaran';
  coverUrl?: string;
  isPublished: boolean; // Diterbitkan ke siswa atau masih draf
  likesCount?: number;
  readsCount?: number;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// KUIS SISWA
// -------------------------------------------------------------
export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
}

export interface Quiz {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  teacherId?: string;
  teacherName: string;
  description: string;
  durationMinutes: number;
  passingScore: number;
  token: string;
  sourceType: 'interactive' | 'google_forms';
  externalUrl?: string;
  password?: string;
  scheduleStart?: string;
  scheduleEnd?: string;
  questions: QuizQuestion[];
  isActive: boolean;
  status?: 'active' | 'inactive' | 'scheduled';
  createdAt: string;
}

export interface QuizViolation {
  id: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  studentUsername?: string;
  teacherId?: string;
  teacherName?: string;
  violationType: 'tab_switch' | 'window_blur' | 'attempt_exit' | 'fullscreen_exit';
  violationDetail: string;
  timestamp: string;
}

export interface QuizParticipant {
  id: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  studentUsername?: string;
  studentKelas?: string;
  tokenUsed: string;
  enteredAt: string;
  status: 'in_progress' | 'completed';
  score?: number;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  studentId: string;
  studentName: string;
  username: string;
  tokenUsed: string;
  score: number;
  totalQuestions: number;
  correctAnswersCount: number;
  passed: boolean;
  answers: { questionId: string; selectedOption: number; isCorrect: boolean }[];
  completedAt: string;
}

// -------------------------------------------------------------
// ABSENSI & DATA KEHADIRAN (EVENT & HARIAN KELAS GURU)
// -------------------------------------------------------------
export type ClassAttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpa' | 'hadir' | 'izin' | 'sakit' | 'alpa';

export interface ClassAttendanceEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  kelas?: string;
  studentKelas?: string;
  subjectName?: string;
  teacherId?: string;
  teacherName?: string;
  studentId: string;
  studentName: string;
  studentUsername?: string;
  status: ClassAttendanceStatus;
  notes?: string;
  method?: 'qr_scan' | 'manual';
  recordedBy?: string;
  recordedRole?: string;
  createdAt?: string;
}

export interface AttendanceEvent {
  id: string;
  name: string;
  category?: 'Event Sekolah' | 'Kegiatan OSIS' | 'Rapat OSIS' | 'Lomba Sekolah' | 'Kegiatan Khusus Siswa' | string;
  description?: string;
  location?: string;
  eventDate?: string;
  startTime?: string;
  endTime?: string;
  status?: 'DIBUKA' | 'DITUTUP' | 'BERLANGSUNG' | 'SELESAI';
  isOpen?: boolean;
  isActive?: boolean;
  createdAt?: string;
  createdBy?: string;
  createdByRole?: string;
  timestamp?: string;
  type?: string;
  eventQrToken?: string;
  studentName?: string;
  studentKelas?: string;
}

export interface AttendanceRecord {
  id: string;
  eventId: string;
  eventName: string;
  studentId: string;
  studentName: string;
  username: string;
  tsidNumber?: string;
  kelas?: string;
  verifiedAt: string;
  verifiedBy: string;
  scannerId?: string;
  scannerRole?: string;
  status: 'TELAH MASUK' | 'HADIR' | 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';
  verificationResult: 'BERHASIL';
  correctedBy?: string;
  correctedReason?: string;
  notes?: string;
}

export type ScanVerificationStatus =
  | 'SUCCESS'
  | 'ALREADY_SCANNED'
  | 'INVALID_QR'
  | 'IDENTITY_MISMATCH'
  | 'EXPIRED_QR'
  | 'ACCOUNT_INACTIVE'
  | 'SESSION_CLOSED'
  | 'EVENT_ENDED'
  | 'SERVER_ERROR';

export interface AttendanceScanLog {
  id: string;
  eventId: string;
  eventName?: string;
  scannerId: string;
  scannerName: string;
  scannerRole: string;
  studentId?: string;
  studentName?: string;
  tsidNumber?: string;
  qrValid: boolean;
  resultStatus: ScanVerificationStatus;
  reason: string;
  isCorrection?: boolean;
  timestamp: string;
}

export interface ScanResultPayload {
  status: ScanVerificationStatus;
  reasonCode?: string;
  message: string;
  qrValid?: boolean;
  logId?: string;
  canCorrect?: boolean;
  record?: AttendanceRecord;
  student?: {
    id: string;
    name: string;
    username: string;
    kelas?: string;
    tsidNumber?: string;
    avatarUrl?: string;
  };
  event?: {
    id: string;
    name: string;
    eventDate?: string;
    startTime?: string;
    endTime?: string;
  };
  scanTime?: string;
}

export interface PresenceHistoryEntry {
  id: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  eventLocation?: string;
  timestamp: string;
  studentId: string;
  studentName: string;
  username: string;
  tsidNumber?: string;
  status: 'HADIR' | 'DITOLAK';
  verificationOutcome: 'BERHASIL' | 'DITOLAK';
  resultStatus: ScanVerificationStatus | 'CLASS_ATTENDANCE';
  reason: string;
  verifiedBy: string;
  scannerRole?: string;
  source: 'event_qr' | 'class_attendance';
}

// -------------------------------------------------------------
// TAMVESTA MUSIC & AUDIO
// -------------------------------------------------------------
export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  durationSec: number;
  fullDurationSec?: number;
  coverUrl?: string;
  audioUrl: string;
  previewUrl?: string;
  sourceProvider: 'youtube_music' | 'audius_full' | 'deezer_preview' | 'itunes_preview' | 'spotify_preview' | 'custom_full' | 'tamvesta_licensed';
  youtubeVideoId?: string;
  spotifyTrackId?: string;
  externalUrl?: string;
  licenseLabel: string;
  downloadAllowed: boolean;
  downloadUrl?: string;
  downloadFilename?: string;
  isPopular?: boolean;
  isNewRelease?: boolean;
  isRecommended?: boolean;
  releaseYear?: string;
}

export interface MusicPlaylist {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  coverUrl?: string;
  tracks: MusicTrack[];
  createdAt: string;
  updatedAt: string;
}

export interface MusicUserLibrary {
  userId: string;
  favoriteIds: string[];
  favoriteTracks: MusicTrack[];
  recentlyPlayed: { track: MusicTrack; playedAt: string }[];
  playlists: MusicPlaylist[];
  updatedAt: string;
}

export interface PostMusicAttachment {
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  audioUrl: string;
  startSec?: number;
  endSec?: number;
  clipDurationSec?: number;
  trackDurationSec?: number;
  youtubeVideoId?: string;
  sourceProvider?: string;
  licenseLabel?: string;
}

export interface PostMediaItem {
  type: 'photo' | 'video';
  url: string;
  name?: string;
}

export interface PasswordAuditEntry {
  id: string;
  targetUserId: string;
  targetUsername: string;
  targetName: string;
  targetRole: UserRole;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: 'initial_password_change' | 'user_password_change' | 'support_reset' | 'admin_reset' | 'identity_verified';
  note?: string;
  securityNotified: boolean;
  timestamp: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  role: UserRole;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// POSTINGAN & FEED SOSIAL SISWA
// -------------------------------------------------------------
export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  authorIsVerified?: boolean;
  authorIsDeveloper?: boolean;
  authorBadgeType?: 'blue' | 'yellow' | 'developer' | 'green' | 'gold' | 'sa' | 'dt';
  authorBadges?: UserBadgeCode[];
  content: string;
  createdAt: string;
  replyToCommentId?: string;
  replyToUsername?: string;
  replyToAuthorName?: string;
  replyToAuthorId?: string;
}

export interface StudentPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorKelas?: string;
  authorAvatar?: string;
  authorIsVerified?: boolean;
  authorIsDeveloper?: boolean;
  authorIsAlumni?: boolean;
  authorBadgeType?: 'blue' | 'yellow' | 'developer' | 'green' | 'gold' | 'sa' | 'dt';
  authorBadges?: UserBadgeCode[];
  authorRole?: string;
  isPinned?: boolean; // Pinned feed feature
  caption: string;
  mediaType: 'photo' | 'video' | 'none';
  mediaUrl?: string;
  mediaName?: string;
  mediaUrls?: PostMediaItem[]; // Carousel multi-foto / video
  location?: string;
  privacy?: 'public' | 'followers' | 'class';
  music?: PostMusicAttachment;
  likes: string[];
  comments: PostComment[];
  createdAt: string;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatar?: string;
  authorKelas?: string;
  authorIsVerified?: boolean;
  authorIsDeveloper?: boolean;
  authorIsAlumni?: boolean;
  authorBadgeType?: 'blue' | 'yellow' | 'developer' | 'green' | 'gold' | 'sa' | 'dt';
  authorBadges?: UserBadgeCode[];
  mediaType: 'photo' | 'video';
  mediaUrl: string;
  caption?: string;
  durationSeconds?: number;
  durationHours?: number;
  privacy?: 'public' | 'followers' | 'class';
  createdAt: string;
  expiresAt?: string;
}

export interface PersonalNote {
  id: string;
  userId: string;
  title: string;
  content: string;
  color?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// ADMINISTRASI SEKOLAH / TATA USAHA (TU) & CHAT RESMI
// -------------------------------------------------------------
export interface TuitionBill {
  id: string;
  studentId: string;
  studentName: string;
  studentUsername: string;
  studentKelas: string;
  title: string;
  category: 'SPP' | 'Uang Gedung' | 'Seragam' | 'Ujian' | 'Lainnya';
  amount: number;
  dueDate: string;
  status: 'belum_lunas' | 'menunggu_verifikasi' | 'lunas';
  paidAt?: string;
  paymentProofUrl?: string;
  notes?: string;
  createdAt: string;
}

export interface TuitionTransaction {
  id: string;
  billId?: string;
  studentId?: string;
  studentName?: string;
  studentKelas?: string;
  amount: number;
  type: 'pemasukan' | 'pengeluaran';
  category: string;
  date?: string;
  paymentMethod: 'Transfer Bank' | 'Tunai / Kasir TU' | 'QRIS' | 'Virtual Account';
  verifiedBy: string;
  verifiedAt: string;
  receiptNumber: string; // No Kwitansi resmi KW-2026-XXXX
  description: string;
  createdAt?: string;
  notes?: string;
}

export interface TuDocument {
  id: string;
  title: string;
  docNumber: string;
  category: 'Surat Masuk' | 'Surat Keluar' | 'Surat Keterangan Siswa' | 'Arsip Ijazah' | 'Dokumen Kurikulum';
  date: string;
  recipientOrSender: string;
  fileUrl?: string;
  status: 'Arsip' | 'Menunggu TTD' | 'Selesai';
  notes?: string;
  createdAt: string;
}

export interface TuChatMessage {
  id: string;
  studentId: string;
  studentName: string;
  studentKelas?: string;
  senderRole: 'siswa' | 'tata_usaha';
  senderName: string;
  message: string;
  proofUrl?: string;
  billId?: string;
  createdAt: string;
  isReadByTu?: boolean;
  isReadByStudent?: boolean;
}

export interface TuMonthlyReport {
  id: string;
  month: string;
  monthName: string;
  createdAt: string;
  sentBy: string;
  sentByUsername: string;
  recipients: string[];
  summary: {
    totalRevenue: number;
    totalExpense?: number;
    saldoKas?: number;
    paidBillsCount: number;
    unpaidBillsCount: number;
    totalStudents?: number;
    documentsCount?: number;
    billsTotalAmount?: number;
  };
  notes?: string;
  status: string;
}

// -------------------------------------------------------------
// NOTIFIKASI SISTEM
// -------------------------------------------------------------
export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type:
    | 'announcement'
    | 'subject_change'
    | 'general'
    | 'tuition'
    | 'article'
    | 'social_reply'
    | 'social_comment'
    | 'dm'
    | 'note'
    | 'lost_found'
    | 'permission'
    | 'app_report'
    | 'quiz'
    | 'quiz_violation'
    | 'attendance'
    | 'support'
    | 'security'
    | 'admin_account_event'
    | 'system';
  isImportant?: boolean;
  linkType?: 'announcement' | 'subject' | 'quiz' | 'tuition' | 'article' | 'post' | 'dm' | 'reports' | 'students' | 'staff' | 'tsid' | 'events' | 'presence' | 'music' | 'none';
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
  readBy: string[];
  deletedBy: string[];
  createdAt: string;
}

// -------------------------------------------------------------
// DIRECT MESSAGES (DM)
// -------------------------------------------------------------
export interface DirectMessage {
  id: string;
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
  mediaUrl?: string; // photo or video URL or base64 data URL
  audioDuration?: number; // duration in seconds for Voice Notes
  replyToMessage?: {
    id: string;
    senderName: string;
    text?: string;
    mediaType?: string;
  };
  replyToStory?: {
    id: string;
    mediaUrl: string;
    authorName: string;
    caption?: string;
    isExpired?: boolean;
  };
  reactions?: Record<string, string[]>; // emoji -> array of userIds
  isRead: boolean;
  isDeleted?: boolean;
  forwardedFrom?: string;
  createdAt: string; // ISO string
}

export interface DMConversation {
  partnerId: string;
  partnerName: string;
  partnerUsername: string;
  partnerAvatar?: string;
  partnerIsVerified?: boolean;
  lastMessage?: DirectMessage;
  unreadCount: number;
  updatedAt: string;
}

// -------------------------------------------------------------
// CATATAN (NOTES) DENGAN KEDALUWARSA OTOMATIS 24 JAM
// -------------------------------------------------------------
export interface StudentNote {
  id: string;
  userId: string;
  userName: string;
  userUsername: string;
  userAvatar?: string;
  userKelas?: string;
  text: string; // short thought / text + emoji
  createdAt: string; // ISO string
  expiresAt: string; // ISO string, exactly createdAt + 24 hours
}

// -------------------------------------------------------------
// LOST AND FOUND (BARANG HILANG & DITEMUKAN)
// -------------------------------------------------------------
export type LostFoundType = 'lost' | 'found';
export type LostFoundStatus =
  | 'menunggu_pemeriksaan'
  | 'sedang_ditindaklanjuti'
  | 'barang_ditemukan'
  | 'disimpan_guru'
  | 'disimpan_satpam'
  | 'disimpan_tu'
  | 'menunggu_pengambilan'
  | 'barang_telah_dikembalikan'
  | 'laporan_selesai';

export interface LostFoundClaim {
  id: string;
  claimantId: string;
  claimantName: string;
  claimantUsername: string;
  claimantKelas?: string;
  reason: string;
  identifyingFeatures: string;
  additionalInfo?: string;
  status: 'menunggu_verifikasi' | 'sedang_diproses' | 'disetujui' | 'ditolak' | 'barang_telah_dikembalikan';
  satpamNotes?: string;
  officerNotes?: string;
  verifiedBy?: string;
  handedOverAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LostFoundItem {
  id: string;
  type: LostFoundType;
  reporterId: string;
  reporterName: string;
  reporterUsername: string;
  reporterKelas?: string;
  itemName: string;
  category: 'elektronik' | 'alat_tulis' | 'buku_dokumen' | 'pakaian_aksesoris' | 'uang_dompet' | 'kunci' | 'lainnya';
  photoUrl?: string;
  description: string;
  location: string;
  dateTime: string;
  storageStatus?: 'masih_di_penemu' | 'diserahkan_ke_satpam' | 'diserahkan_ke_guru' | 'diserahkan_ke_tu' | string;
  additionalNotes?: string;
  status: LostFoundStatus;
  claims?: LostFoundClaim[];
  handoverOfficer?: string;
  handoverTime?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// PERIZINAN TEMPAT DAN KEGIATAN
// -------------------------------------------------------------
export type ActivityPermissionStatus =
  | 'menunggu_satpam'
  | 'menunggu_kepsek'
  | 'perlu_revisi'
  | 'disetujui'
  | 'ditolak'
  | 'kegiatan_selesai';

export interface ActivityPermission {
  id: string;
  applicantId: string;
  applicantName: string;
  applicantUsername: string;
  applicantKelas?: string;
  organizationOrClass: string;
  activityName: string;
  purpose: string;
  requestedLocation: string;
  activityDate: string;
  startTime: string;
  endTime: string;
  participantCount: number;
  supervisorTeacher: string;
  additionalNotes?: string;
  status: ActivityPermissionStatus;
  satpamReview?: {
    reviewedBy: string;
    safetyChecked: boolean;
    facilityAvailable: boolean;
    notes?: string;
    reviewedAt: string;
  };
  principalDecision?: {
    decidedBy: string;
    approved: boolean;
    revisionNote?: string;
    rejectionReason?: string;
    decidedAt: string;
  };
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// LAPORAN MENGENAI APLIKASI TAMVESTA
// -------------------------------------------------------------
export type AppReportType =
  | 'error_bug'
  | 'tidak_bisa_login'
  | 'akun_bermasalah'
  | 'fitur_tidak_berfungsi'
  | 'pengumuman_notifikasi'
  | 'kendala_penggunaan'
  | 'saran_fitur'
  | 'lainnya';

export type AppReportStatus =
  | 'laporan_diterima'
  | 'sedang_ditinjau'
  | 'sedang_ditangani'
  | 'menunggu_informasi'
  | 'selesai'
  | 'ditolak';

export interface AppReport {
  id: string;
  reporterId: string;
  reporterName: string;
  reporterUsername: string;
  reporterKelas?: string;
  reportType: AppReportType;
  title: string;
  description: string;
  screenshotUrl?: string;
  incidentTime?: string;
  additionalNotes?: string;
  status: AppReportStatus;
  targetHandler: 'administrasi' | 'support' | 'both';
  adminResponse?: {
    respondedBy: string;
    message: string;
    respondedAt: string;
  };
  supportResponse?: {
    respondedBy: string;
    technicalNotes: string;
    resolvedAt?: string;
    respondedAt: string;
  };
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// JADWAL MATA PELAJARAN (CLASS SCHEDULES)
// -------------------------------------------------------------
export interface ClassSchedule {
  id: string;
  grade: '7' | '8' | '9' | string;
  academicYear: string;
  title?: string;
  description?: string;
  imageUrl: string; // Base64 data URL or photo URL (PNG, JPG, JPEG)
  isPublished: boolean; // draft vs published
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// INFORMASI & SESI PERANGKAT (DEVICE SESSIONS)
// -------------------------------------------------------------
export interface DeviceSession {
  id: string;
  userId: string;
  username: string;
  userName: string;
  userRole: UserRole;
  deviceId?: string;
  deviceName?: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  os: string;
  browser: string;
  ip?: string;
  ipAddress?: string;
  isSuspicious?: boolean;
  isRevoked?: boolean;
  revokedAt?: string;
  lastActive: string;
  lastActivityAt?: string;
  isCurrent?: boolean;
  createdAt: string;
}

// -------------------------------------------------------------
// TAMVESTA ULTIMATE SECURITY & ACCOUNT MANAGEMENT SYSTEM TYPES
// -------------------------------------------------------------
export interface LoginHistoryEntry {
  id: string;
  userId?: string;
  username: string;
  name?: string;
  role?: string;
  status: 'success' | 'failed' | 'locked' | 'disabled' | 'deleted' | 'rate_limited';
  reason: string;
  ipAddress: string;
  userAgent: string;
  deviceName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  os: string;
  browser: string;
  deviceId?: string;
  isSuspicious?: boolean;
  suspiciousReason?: string;
  timestamp: string;
}

export interface SuspiciousActivityEntry {
  id: string;
  type:
    | 'brute_force'
    | 'new_device'
    | 'multi_device_privileged'
    | 'unauthorized_access'
    | 'injection_attempt'
    | 'account_lockout';
  severity: 'low' | 'medium' | 'high' | 'critical';
  userId?: string;
  username?: string;
  title: string;
  description: string;
  ipAddress?: string;
  deviceInfo?: string;
  status: 'open' | 'investigating' | 'resolved';
  resolvedBy?: string;
  resolvedAt?: string;
  timestamp: string;
}

export interface SecurityAuditEntry {
  id: string;
  category: 'auth' | 'account' | 'verification' | 'security' | 'backup' | 'role' | 'system';
  action: string;
  severity: 'info' | 'warning' | 'critical';
  actorId: string;
  actorUsername: string;
  actorName: string;
  actorRole: string;
  targetUserId?: string;
  targetUsername?: string;
  summary: string;
  details?: string;
  ipAddress?: string;
  deviceInfo?: string;
  integrityHash: string;
  timestamp: string;
}

export interface SecurityBackupRecord {
  id: string;
  label: string;
  trigger: 'manual' | 'auto_migration' | 'pre_restore';
  createdBy: string;
  createdAt: string;
  userCount: number;
  recordCounts: {
    users: number;
    posts: number;
    stories: number;
    announcements: number;
    quizzes: number;
    attendanceRecords: number;
    auditLogs: number;
  };
  sha256Checksum: string;
  sizeBytes: number;
  snapshotData?: string;
}

export interface OsisPermissionsConfig {
  manageEvents: boolean;
  scanAttendance: boolean;
  publishAnnouncements: boolean;
  viewStudentDirectory: boolean;
  exportReports: boolean;
}

export interface SupportPermissionsConfig {
  assistStudentPasswordReset: boolean;
  unlockStudentAccount: boolean;
  verifyStudentIdentity: boolean;
  viewAppReports: boolean;
}

export interface SystemSecuritySettings {
  minPasswordLength: number;
  maxLoginAttempts: number;
  lockoutMinutes: number;
  sessionIdleMinutes: number;
  requireStrongPassword: boolean;
  autoVerifyAdminCreated: boolean;
  securitySchemaVersion: number;
  osisPermissions: OsisPermissionsConfig;
  supportPermissions: SupportPermissionsConfig;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SecurityCenterOverview {
  counts: {
    totalUsers: number;
    activeUsers: number;
    verifiedUsers: number;
    lockedUsers: number;
    disabledUsers: number;
    softDeletedUsers: number;
    suspiciousOpenCount: number;
    activeSessionsCount: number;
    loginSuccess24h: number;
    loginFailed24h: number;
    auditLogsCount: number;
    backupsCount: number;
  };
  apiStatus: {
    status: 'healthy' | 'degraded';
    serverTime: string;
    rateLimitingActive: boolean;
    injectionProtectionActive: boolean;
    passwordHashing: string;
    minPasswordLength: number;
    sessionIdleMinutes: number;
    publicUserDumpDisabled: boolean;
    envVars: {
      tokenSecretConfigured: boolean;
      githubSyncTokenConfigured: boolean;
      youtubeApiConfigured: boolean;
    };
  };
  dbStatus: {
    engine: string;
    persistentPath: string;
    cloudSyncEnabled: boolean;
    syncVersion: number;
    checksumSha256: string;
    lastBackupAt?: string;
    totalEntitiesStored: number;
  };
  settings: SystemSecuritySettings;
}

// -------------------------------------------------------------
// MANAJEMEN KELAS & WALI KELAS (SCHOOL CLASSES)
// -------------------------------------------------------------
export interface SchoolClass {
  id: string;
  name: string; // e.g. "Kelas 7A", "Kelas 7B", "Kelas 8A", "Kelas 9"
  grade: '7' | '8' | '9' | string;
  academicYear?: string;
  homeroomTeacherId?: string;
  homeroomTeacherName?: string;
  totalStudents?: number;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

// -------------------------------------------------------------
// RIWAYAT AKTIVITAS SEKOLAH (AUDIT LOGS)
// -------------------------------------------------------------
export interface SchoolActivityLog {
  id: string;
  type: 'account_created' | 'account_updated' | 'account_deleted' | 'post_created' | 'story_created' | 'schedule_updated' | 'announcement_created' | 'admin_action' | string;
  title: string;
  description: string;
  userId: string;
  userName: string;
  userRole: string;
  timestamp: string;
}

// -------------------------------------------------------------
// REAL-TIME MULTI-DEVICE SYNC EVENTS
// -------------------------------------------------------------
export interface RealtimeEvent {
  id: string;
  seq: number;
  type: 'sync_update' | 'admin_notification' | 'session_revoked' | 'heartbeat';
  entity:
    | 'users'
    | 'classes'
    | 'schedules'
    | 'announcements'
    | 'subjects'
    | 'books'
    | 'quizzes'
    | 'posts'
    | 'stories'
    | 'notifications'
    | 'articles'
    | 'events'
    | 'tu_bills'
    | 'tu_transactions'
    | 'tu_documents'
    | 'tu_reports'
    | 'lost_found'
    | 'permissions'
    | 'app_reports'
    | 'devices'
    | 'dm'
    | 'activity_logs'
    | 'highlights'
    | 'music'
    | 'push'
    | 'attendance_logs'
    | 'support'
    | 'system';
  action: 'created' | 'updated' | 'deleted' | 'status_changed' | 'notification';
  entityId?: string;
  targetRoles?: UserRole[];
  targetUserId?: string;
  excludeUserId?: string;
  excludeDeviceId?: string;
  notification?: AppNotification;
  payload?: Record<string, any>;
  createdAt: string;
}

// -------------------------------------------------------------
// MENU PERMAINAN (WHO'S THE SPY & MAFIA)
// -------------------------------------------------------------
export * from './game.ts';

