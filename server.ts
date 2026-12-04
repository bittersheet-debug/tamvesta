import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, hashPassword, verifyPassword, verifyPasswordDetailed, generateRandomQuizToken, generateEventQrToken, getEffectiveBadges, OFFICIAL_STAFF_LIST, OFFICIAL_STUDENT_LIST } from './src/server/db.ts';
import { generateCuratedTrackWav, searchLicensedMusicCatalog } from './src/server/musicCatalog.ts';
import type { RealtimeEvent, UserRole } from './src/types/index.ts';
import {
  createSessionToken,
  createRefreshToken,
  verifyRefreshToken,
  authMiddleware,
  optionalAuthMiddleware,
  requireRole,
  type AuthenticatedRequest,
} from './src/server/auth.ts';

const ADMIN_AND_ADMINISTRASI_ROLES: UserRole[] = ['admin', 'administrasi', 'tata_usaha'];

function canManageTargetUser(actorRole: UserRole, targetUser?: { role?: UserRole } | null): boolean {
  if (actorRole === 'admin') return true;
  if (actorRole === 'administrasi' || actorRole === 'tata_usaha') {
    if (!targetUser?.role) return true;
    return targetUser.role !== 'admin';
  }
  return false;
}
import {
  securityHeadersMiddleware,
  createSanitizationMiddleware,
  createRateLimiter,
  extractClientContext,
  validateStrongPassword,
  generateStrongPassword,
  isSpecialPasswordCategoryRole,
} from './src/server/security.ts';
import {
  createGameRoom,
  joinOrReconnectRoom,
  startSpyGame,
  startMafiaGame,
  evaluateSpyVoting,
  evaluateMafiaNight,
  evaluateMafiaVoting,
} from './src/lib/gameEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Prevent server crash on uncaught exceptions or client aborts
process.on('uncaughtException', (err) => {
  console.error('[TAMVESTA Anti-Crash] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[TAMVESTA Anti-Crash] Unhandled Rejection:', reason);
});

// Enable CORS for Android APK & multi-device LAN access
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Device-Id, X-Session-Id');
  res.header('Access-Control-Expose-Headers', 'X-Deleted-User-Ids, X-Deleted-Post-Ids, X-Deleted-Story-Ids, X-Deleted-Quiz-Ids, X-Deleted-Subject-Ids, X-Deleted-Announcement-Ids, X-Deleted-Schedule-Ids, X-Deleted-Class-Ids, X-Deleted-Device-Ids, X-Deleted-Message-Ids, X-Deleted-Notification-Ids, X-Deleted-Article-Ids, X-Deleted-Event-Ids, X-Deleted-Note-Ids, X-Deleted-Bill-Ids, X-Deleted-Document-Ids, X-Sync-Version');
  if (req.path.startsWith('/api/')) {
    res.header('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.header('X-Sync-Version', String(db.getSyncVersion()));
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(
  createSanitizationMiddleware((req, field, sample) => {
    const ctx = extractClientContext(req);
    try {
      db.recordSuspiciousAndAudit({
        type: 'injection_attempt',
        severity: 'high',
        title: 'Deteksi Pola Injeksi Berbahaya pada Request',
        description: `Terdeteksi pola mencurigakan pada ${field} (${req.method} ${req.path}): "${sample}"`,
        ipAddress: ctx.ipAddress,
        deviceInfo: ctx.deviceName,
      });
    } catch (_) {}
  })
);

const authLoginAccountLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyPrefix: 'login_acct',
  keyGenerator: (req) => {
    const ctx = extractClientContext(req);
    const uname = String((req.body as any)?.username || '').trim().toLowerCase().replace(/^@+/, '');
    return `${ctx.ipAddress}:${uname || 'anon'}`;
  },
  message: 'Terlalu banyak percobaan login pada akun/perangkat ini. Tunggu beberapa menit sebelum mencoba lagi.',
  onLimitExceeded: (req) => {
    const ctx = extractClientContext(req);
    const uname = String((req.body as any)?.username || '').trim();
    db.recordSuspiciousAndAudit({
      type: 'brute_force',
      severity: 'high',
      username: uname || undefined,
      title: 'Rate-Limit Login Terlampaui',
      description: `IP ${ctx.ipAddress} melampaui batas percobaan login cepat untuk "${uname || '-'}".`,
      ipAddress: ctx.ipAddress,
      deviceInfo: ctx.deviceName,
    });
  },
});

const publicEndpointLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 60,
  keyPrefix: 'public_api',
  message: 'Batas permintaan publik tercapai. Silakan tunggu sebentar.',
});

const generalApiLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 900,
  keyPrefix: 'api_global',
});

app.use('/api/', generalApiLimiter);

// Helper to sanitize user object (never expose hash, salt, initialPassword, password)
function sanitizeUser(user: any) {
  if (!user) return null;
  const { passwordHash, salt, initialPassword, password, securitySecrets, ...safeUser } = user;
  const verifiedState = Boolean(user.isVerified);
  return {
    ...safeUser,
    isVerified: verifiedState,
    verified: verifiedState,
    badges: getEffectiveBadges(user),
  };
}

// Lightweight directory projection for non-admin social lookups (strips NISN, email, phone, address, secrets)
function sanitizeDirectoryUser(user: any) {
  if (!user) return null;
  const verifiedState = Boolean(user.isVerified);
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    kelas: user.kelas,
    jabatan: user.jabatan,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    isActive: user.isActive,
    isAlumni: user.isAlumni,
    isVerified: verifiedState,
    verified: verifiedState,
    isDeveloper: user.isDeveloper,
    badgeType: user.badgeType,
    badges: getEffectiveBadges(user),
    tsidNumber: user.tsidNumber,
    tsidStatus: user.tsidStatus,
    followersCountDisplay: user.followersCountDisplay,
    followers: user.followers,
    following: user.following,
  };
}

function emitSyncUpdate(
  entity: RealtimeEvent['entity'],
  action: RealtimeEvent['action'],
  entityId?: string,
  excludeDeviceId?: string,
  payload?: Record<string, any>
) {
  db.emitRealtimeEvent({
    type: 'sync_update',
    entity,
    action,
    entityId,
    excludeDeviceId,
    payload: {
      ...payload,
      dbVersion: db.getSyncVersion(),
    },
  });
}

// -------------------------------------------------------------
// Health check — digunakan APK untuk ping server sebelum login
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    server: 'TAMVESTA',
    dbVersion: db.getSyncVersion(),
    realtimeSeq: db.getRealtimeSeq(),
    time: new Date().toISOString(),
  });
});

// -------------------------------------------------------------
// Real-time Multi-Device Synchronization Stream (SSE) & Events Poll
app.get('/api/realtime/stream', authMiddleware, (req: AuthenticatedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof (res as any).flushHeaders === 'function') {
    (res as any).flushHeaders();
  }

  const sendEvent = (eventName: string, data: any) => {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch (_) {}
  };

  const sinceSeq = parseInt(String(req.query.since || '0'), 10) || 0;
  sendEvent('connected', {
    seq: db.getRealtimeSeq(),
    dbVersion: db.getSyncVersion(),
    userId: req.user?.id,
    role: req.user?.role,
    deviceId: req.deviceId,
  });

  if (sinceSeq > 0) {
    const missed = db.getRealtimeEventsSince(sinceSeq, req.user, req.deviceId);
    missed.events.forEach((ev) => sendEvent(ev.type, ev));
  }

  const unsubscribe = db.subscribeRealtime((ev) => {
    // Live-lookup user from DB so deactivated/deleted accounts get revoked immediately
    const liveUser = req.user?.id ? db.findUserById(req.user.id) : null;
    if (!liveUser || !liveUser.isActive) {
      if (ev.type === 'session_revoked' && ev.targetUserId === req.user?.id) {
        sendEvent('session_revoked', ev);
      }
      return;
    }
    if (db.isEventVisibleToUser(ev, liveUser, req.deviceId)) {
      sendEvent(ev.type, ev);
    }
  });

  const heartbeat = setInterval(() => {
    sendEvent('heartbeat', {
      seq: db.getRealtimeSeq(),
      dbVersion: db.getSyncVersion(),
      time: Date.now(),
    });
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

app.get('/api/realtime/events', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  const sinceSeq = parseInt(String(req.query.since || '0'), 10) || 0;
  const result = db.getRealtimeEventsSince(sinceSeq, req.user, req.deviceId);
  return res.json(result);
});

// -------------------------------------------------------------
// Authenticated Directory Sync — endpoint /api/users/public-sync & /api/users/public
// WAJIB login (tidak lagi terbuka untuk publik anonim demi melindungi data siswa & staf)
const handleAuthenticatedDirectorySync = async (req: AuthenticatedRequest, res: any) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  try {
    const allUsers = db.getAllUsers();
    const isAdminOrSupport = req.user?.role === 'admin' || req.user?.role === 'support';
    const safeUsers = allUsers
      .filter((u: any) => u.isActive !== false && !u.isDeleted)
      .map((u: any) => (isAdminOrSupport ? sanitizeUser(u) : sanitizeDirectoryUser(u)));
    const deletedUserIds = db.getDeletedUserIds();
    return res.json({ users: safeUsers, count: safeUsers.length, deletedUserIds });
  } catch (err) {
    return res.status(500).json({ error: 'Gagal mengambil data direktori pengguna' });
  }
};
app.get('/api/users/public-sync', authMiddleware, handleAuthenticatedDirectorySync);
app.get('/api/users/public', authMiddleware, handleAuthenticatedDirectorySync);

// -------------------------------------------------------------
// Endpoint Unduh Langsung APK Android
app.get('/TAMVESTA.apk', (req, res) => {
  const apkPath = path.resolve(__dirname, 'TAMVESTA.apk');
  if (fs.existsSync(apkPath)) {
    res.download(apkPath, 'TAMVESTA.apk', (err) => {
      if (err && !res.headersSent) {
        console.warn('[TAMVESTA] Unduhan APK dihentikan atau klien disconnect:', err.message);
      }
    });
  } else {
    res.status(404).json({ error: 'File APK tidak ditemukan di server.' });
  }
});

// -------------------------------------------------------------
// Proxy In-App Viewer Website Kemendikdasmen (buku.kemendikdasmen.go.id)
// Memungkinkan situs SIBI Kemendikdasmen dibuka langsung di dalam APK / Aplikasi tanpa lempar ke Chrome
app.get('/api/proxy/sibi-api', async (req, res) => {
  try {
    const targetUrl = (req.query.url as string) || '';
    if (!targetUrl || (!targetUrl.includes('cloudapp.web.id') && !targetUrl.includes('kemendikdasmen.go.id'))) {
      return res.status(400).json({ error: 'URL tidak valid' });
    }
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Referer': 'https://buku.kemendikdasmen.go.id/',
      },
    });
    const data = await response.json();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/json');
    return res.json(data);
  } catch (err: any) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(500).json({ error: err?.message || 'Gagal mengambil data dari API SIBI' });
  }
});

app.get(['/api/proxy/kemendikdasmen', '/api/kemendikdasmen-viewer'], async (req, res) => {
  try {
    const rawUrl = (req.query.url as string) || 'https://buku.kemendikdasmen.go.id/';
    let targetUrl = rawUrl;
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = 'https://buku.kemendikdasmen.go.id/' + targetUrl.replace(/^\/+/, '');
    }
    const parsed = new URL(targetUrl);
    if (!parsed.hostname.endsWith('kemendikdasmen.go.id') && !parsed.hostname.endsWith('kemdikbud.go.id')) {
      targetUrl = 'https://buku.kemendikdasmen.go.id/';
    }

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'id,en-US;q=0.9,en;q=0.8',
      },
    });

    const contentType = response.headers.get('content-type') || 'text/html';
    res.setHeader('Content-Type', contentType);
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (contentType.includes('text/html')) {
      let html = await response.text();
      if (!html.includes('<base ') && !html.includes('<base>')) {
        const baseHref = `https://${parsed.hostname}/`;
        html = html.replace(/<head>/i, `<head>\n  <base href="${baseHref}">`);
      }

      const targetPath = parsed.pathname || '/';
      const targetSearch = parsed.search || '';

      // Injeksi script patch agar website SIBI berjalan sempurna di dalam iframe aplikasi
      const patchScript = `
        <script>
          (function() {
            // 1. Sinkronkan pathname agar React Router SIBI merender halaman tujuan (bukan URL proxy)
            try {
              if (window.history && window.history.replaceState) {
                var initialPath = ${JSON.stringify(targetPath + targetSearch)};
                window.history.replaceState(null, '', initialPath);
              }
            } catch (_) {}

            // 2. Mock serviceWorker agar tidak melempar SecurityError di iframe
            if (navigator && navigator.serviceWorker) {
              try {
                navigator.serviceWorker.getRegistrations = function() {
                  return Promise.resolve([]);
                };
              } catch (_) {}
            }

            // 3. Pastikan window.open tidak membuka browser eksternal Chrome
            try {
              var _origOpen = window.open;
              window.open = function(url, target, features) {
                if (url) {
                  window.location.href = url;
                  return window;
                }
                return _origOpen ? _origOpen.apply(this, arguments) : null;
              };
            } catch (_) {}

            // 4. Tangani klik tautan <a> dengan target="_blank" agar tetap di dalam frame
            document.addEventListener('click', function(e) {
              try {
                var a = e.target && e.target.closest ? e.target.closest('a') : null;
                if (a && a.target === '_blank') {
                  a.target = '_self';
                }
              } catch (_) {}
            }, true);
          })();
        </script>
      `;
      html = html.replace(/<head>/i, `<head>\n${patchScript}`);
      return res.send(html);
    } else {
      const buffer = await response.arrayBuffer();
      return res.send(Buffer.from(buffer));
    }
  } catch (err: any) {
    return res.status(500).send(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Portal SIBI Kemendikdasmen</title>
          <style>
            body { font-family: sans-serif; background: #0f172a; color: #fff; text-align: center; padding: 30px; margin: 0; }
            .box { max-width: 480px; margin: 40px auto; background: #1e293b; padding: 24px; border-radius: 16px; border: 1px solid #334155; }
            a { color: #38bdf8; text-decoration: none; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="box">
            <h3>Portal SIBI Kemendikdasmen RI</h3>
            <p style="color: #94a3b8; font-size: 13px;">Sedang menyambungkan ke server resmi Kemendikdasmen...</p>
            <p style="margin-top: 20px;"><a href="https://buku.kemendikdasmen.go.id/" target="_self">Muat Ulang Halaman SIBI</a></p>
          </div>
        </body>
      </html>
    `);
  }
});

// 1. AUTHENTICATION ENDPOINTS
// -------------------------------------------------------------

// POST /api/auth/register (Dinonaktifkan untuk mencegah pendaftaran akun aktif tanpa persetujuan Admin)
app.post('/api/auth/register', async (_req, res) => {
  return res.status(403).json({
    error: 'Pendaftaran akun aktif hanya dapat dilakukan oleh Administrator melalui Portal Dashboard TAMVESTA. Untuk pendaftaran PPDB calon siswa (menunggu ACC Admin), gunakan jalur pendaftaran PPDB.',
  });
});

// POST /api/auth/register-portal (Website / Portal Pendaftaran Siswa Baru Khusus PPDB - Menunggu ACC)
app.post('/api/auth/register-portal', publicEndpointLimiter, async (req, res) => {
  const { name, username, password, confirmPassword, gender, kelas, nisn, phone, parentName, birthPlaceDate, address } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nama lengkap calon siswa wajib diisi.' });
  if (!gender || (gender !== 'Laki-laki' && gender !== 'Perempuan')) return res.status(400).json({ error: 'Pilih jenis kelamin (Laki-laki / Perempuan).' });
  if (!kelas || !kelas.trim()) return res.status(400).json({ error: 'Pilih jenjang/kelas yang diinginkan.' });
  if (!username || !username.trim()) return res.status(400).json({ error: 'Username akun wajib diisi.' });
  const pwCheck = validateStrongPassword(password || '', db.getSystemSecuritySettings().minPasswordLength || 12);
  if (!pwCheck.valid) return res.status(400).json({ error: pwCheck.error });
  if (confirmPassword && password !== confirmPassword) return res.status(400).json({ error: 'Password dan konfirmasi password tidak cocok.' });

  const result = db.createPortalRegistration({
    name,
    username,
    password,
    gender,
    kelas,
    nisn,
    phone,
    parentName,
    birthPlaceDate,
    address,
  });

  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  emitSyncUpdate('users', 'created', result.user?.id);
  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json({
    success: true,
    message: 'Pendaftaran berhasil dikirim! Data Anda otomatis tercatat dalam sistem dan saat ini MENUNGGU PERSETUJUAN (ACC) dari Admin / Tata Usaha Tamansiswa Batam.',
    registrationNumber: result.registrationNumber,
    user: sanitizeUser(result.user),
  });
});

// GET /api/public/registration-status/:query (Live Status Pendaftaran Siswa - Data Disamarkan)
app.get('/api/public/registration-status/:query', publicEndpointLimiter, (req, res) => {
  const query = (req.params.query || '').trim().toLowerCase().replace(/^@+/, '');
  if (!query) {
    return res.status(400).json({ error: 'Masukkan Nomor Registrasi atau Username untuk cek status.' });
  }

  const match = db.getAllStudents().find((u) => {
    if (u.role !== 'siswa') return false;
    const regNum = (u.registrationNumber || '').toLowerCase();
    const uname = (u.username || '').toLowerCase().replace(/^@+/, '');
    return regNum === query || uname === query;
  });

  if (!match) {
    return res.json({
      found: false,
      message: 'Data pendaftaran tidak ditemukan. Mohon pastikan Nomor Registrasi atau Username sudah benar.',
    });
  }

  const status = match.registrationStatus || (match.isActive ? 'approved' : 'pending');

  return res.json({
    found: true,
    user: {
      name: match.name,
      registrationNumber: match.registrationNumber || '-',
      kelas: match.kelas,
      registeredAt: match.registeredAt || match.createdAt,
      approvedAt: match.approvedAt,
      status,
      isActive: match.isActive,
    },
  });
});

// POST /api/auth/login
app.post('/api/auth/login', authLoginAccountLimiter, async (req, res) => {
  const { username, password, role: expectedRole } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi.' });
  }

  const rawUsername = String(username).trim();
  const cleanUsername = rawUsername.toLowerCase().replace(/^@+/, '');
  const rawPassword = String(password).trim();
  const ctx = extractClientContext(req);

  // Ensure multi-lambda Vercel deployments always load the latest GitHub DB snapshot before login checks
  await db.ensureCloudReady();
  await db.reloadFromGitHub().catch(() => {});

  const user = db.findUserByUsername(cleanUsername, true) || db.findUserByUsername(rawUsername, true);

  if (db.isUserDeleted(cleanUsername) || user?.isDeleted) {
    db.recordLoginOutcome({
      user,
      usernameAttempt: rawUsername,
      status: 'deleted',
      reason: 'Akun dihapus / dinonaktifkan sementara oleh Administrator',
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    return res.status(403).json({ error: 'Akun ini telah dinonaktifkan atau dihapus dari sistem oleh Administrator.' });
  }

  if (!user) {
    db.recordLoginOutcome({
      usernameAttempt: rawUsername,
      status: 'failed',
      reason: 'Username tidak terdaftar',
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    return res.status(401).json({ error: 'Username atau password tidak terdaftar di sistem TAMVESTA.' });
  }

  if (user.isLocked) {
    db.recordLoginOutcome({
      user,
      usernameAttempt: rawUsername,
      status: 'locked',
      reason: user.lockReason || 'Akun dikunci oleh Administrator',
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    return res.status(423).json({
      error: `Akun Anda sedang dikunci oleh Administrator${user.lockReason ? `: ${user.lockReason}` : '.'} Hubungi Administrator atau Support.`,
      code: 'ACCOUNT_LOCKED',
    });
  }

  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    const minsLeft = Math.max(1, Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000));
    db.recordLoginOutcome({
      user,
      usernameAttempt: rawUsername,
      status: 'locked',
      reason: `Terkunci sementara karena gagal login berulang (${minsLeft} menit tersisa)`,
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    return res.status(423).json({
      error: `Akun terkunci sementara karena percobaan login gagal berulang. Coba lagi dalam ${minsLeft} menit atau hubungi Administrator/Support.`,
      code: 'TEMP_LOCKED',
      retryAfterMinutes: minsLeft,
    });
  }

  if (expectedRole && user.role !== expectedRole) {
    db.recordLoginOutcome({
      user,
      usernameAttempt: rawUsername,
      status: 'failed',
      reason: `Role tidak cocok (terdaftar: ${user.role}, diminta: ${expectedRole})`,
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    return res.status(403).json({ error: `Role pengguna tidak sesuai. Akun ini terdaftar sebagai ${user.role}.` });
  }

  if (!user.isActive) {
    db.recordLoginOutcome({
      user,
      usernameAttempt: rawUsername,
      status: 'disabled',
      reason: `Akun nonaktif (${user.registrationStatus || 'disabled'})`,
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    if (user.registrationStatus === 'pending') {
      return res.status(403).json({
        error: `Pendaftaran akun Anda (${user.name || user.username}) dengan Nomor Registrasi ${user.registrationNumber || '-'} sedang MENUNGGU PERSETUJUAN (ACC) dari Admin / Tata Usaha (TU) Tamansiswa Batam. Silakan tunggu verifikasi sebelum masuk.`,
        registrationStatus: 'pending',
        registrationNumber: user.registrationNumber,
      });
    }
    if (user.registrationStatus === 'rejected') {
      return res.status(403).json({
        error: 'Pendaftaran akun Anda belum dapat disetujui oleh pihak sekolah. Silakan hubungi bagian Tata Usaha Perguruan Tamansiswa Batam.',
        registrationStatus: 'rejected',
      });
    }
    return res.status(403).json({
      error: 'Akun Anda belum aktif atau dinonaktifkan oleh Administrator. Silakan hubungi Administrator sekolah.',
    });
  }

  const pwCheck = verifyPasswordDetailed(rawPassword, user.passwordHash, user.salt);
  if (!pwCheck.valid) {
    const outcome = db.recordLoginOutcome({
      user,
      usernameAttempt: rawUsername,
      status: 'failed',
      reason: 'Password tidak sesuai',
      ...ctx,
    });
    try { await db.saveAsync(); } catch (_) {}
    if (outcome.triggeredLockout) {
      const mins = db.getSystemSecuritySettings().lockoutMinutes || 15;
      return res.status(423).json({
        error: `Terlalu banyak percobaan login gagal. Akun/sesi dikunci sementara selama ${mins} menit dan aktivitas mencurigakan telah dicatat.`,
        code: 'BRUTE_FORCE_LOCKED',
      });
    }
    return res.status(401).json({ error: 'Username atau password tidak sesuai.' });
  }

  // Upgrade hash lawas (PBKDF2) ke bcrypt (cost 12) secara transparan saat login
  if (pwCheck.needsRehash) {
    const upgraded = hashPassword(rawPassword);
    user.passwordHash = upgraded.hash;
    user.salt = upgraded.salt;
    delete (user as any).password;
    delete (user as any).initialPassword;
  }

  const deviceSession = db.recordDeviceSession({
    id: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    userId: user.id,
    username: user.username,
    userName: user.name,
    userRole: user.role,
    deviceId: ctx.deviceId,
    deviceName: ctx.deviceName,
    deviceType: ctx.deviceType,
    os: ctx.os,
    browser: ctx.browser,
    ip: ctx.ipAddress,
    ipAddress: ctx.ipAddress,
    lastActive: new Date().toISOString(),
    lastActivityAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });

  db.recordLoginOutcome({
    user,
    usernameAttempt: rawUsername,
    status: 'success',
    reason: 'Login terverifikasi',
    ...ctx,
  });

  // Pastikan password tidak pernah berubah otomatis & tidak ada kewajiban ganti password saat login
  if (user.mustChangePassword) {
    user.mustChangePassword = false;
  }

  try {
    await db.saveAsync();
  } catch (_) {}

  const token = createSessionToken(user.id, user.tokenVersion ?? 0);
  const refreshToken = createRefreshToken(user.id, user.tokenVersion ?? 0, deviceSession.id);
  const sanitized = sanitizeUser(user);
  if (sanitized) sanitized.mustChangePassword = false;
  return res.json({
    token,
    refreshToken,
    sessionId: deviceSession.id,
    user: sanitized,
    mustChangePassword: false,
    persistentSession: true,
    sessionIdleMinutes: db.getSystemSecuritySettings().sessionIdleMinutes || 30,
  });
});

// POST /api/auth/refresh - Perbarui access token secara otomatis menggunakan refresh token permanen
app.post('/api/auth/refresh', async (req, res) => {
  const { refreshToken } = req.body || {};
  if (!refreshToken || typeof refreshToken !== 'string') {
    return res.status(401).json({ error: 'Refresh token tidak tersedia.', code: 'NO_REFRESH_TOKEN' });
  }

  await db.ensureCloudReady();

  let verified = verifyRefreshToken(refreshToken);
  if (!verified) {
    await db.reloadFromGitHub(true).catch(() => {});
    verified = verifyRefreshToken(refreshToken);
  }
  if (!verified) {
    return res.status(401).json({ error: 'Sesi login telah berakhir. Silakan masuk kembali.', code: 'SESSION_REVOKED' });
  }

  if (db.isUserDeleted(verified.userId)) {
    return res.status(401).json({ error: 'Akun telah dihapus dari sistem.', code: 'SESSION_REVOKED' });
  }

  let user = db.findUserById(verified.userId, true);
  if (!user) {
    await db.reloadFromGitHub(true).catch(() => {});
    user = db.findUserById(verified.userId, true);
  }
  if (!user || user.isDeleted || db.isUserDeleted(verified.userId)) {
    return res.status(401).json({ error: 'Akun pengguna tidak ditemukan.', code: 'SESSION_REVOKED' });
  }
  if (user.isLocked) {
    return res.status(423).json({ error: 'Akun sedang dikunci oleh Administrator.', code: 'ACCOUNT_LOCKED' });
  }
  if (!user.isActive || user.registrationStatus === 'rejected') {
    return res.status(403).json({ error: 'Akun dinonaktifkan oleh Administrator.', code: 'ACCOUNT_DISABLED' });
  }
  if ((user.tokenVersion ?? 0) !== verified.tokenVersion) {
    return res.status(401).json({ error: 'Sesi Anda telah dicabut atau password telah diubah.', code: 'SESSION_REVOKED' });
  }
  if (verified.sessionId && db.isDeviceSessionDeleted(verified.sessionId)) {
    return res.status(401).json({ error: 'Sesi perangkat ini telah diakhiri.', code: 'SESSION_REVOKED' });
  }

  if (verified.sessionId) {
    db.checkAndTouchSessionActivity(verified.sessionId, user.id);
  }

  const nextToken = createSessionToken(user.id, user.tokenVersion ?? 0);
  const nextRefreshToken = createRefreshToken(user.id, user.tokenVersion ?? 0, verified.sessionId);
  const sanitized = sanitizeUser(user);
  if (sanitized) sanitized.mustChangePassword = false;
  return res.json({
    token: nextToken,
    refreshToken: nextRefreshToken,
    sessionId: verified.sessionId,
    user: sanitized,
    mustChangePassword: false,
    persistentSession: true,
  });
});

// POST /api/auth/logout
app.post('/api/auth/logout', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const ctx = extractClientContext(req);
  if (req.sessionId) {
    db.deleteDeviceSession(req.sessionId, req.user!.id);
  }
  db.recordSecurityAudit({
    category: 'auth',
    action: 'logout',
    severity: 'info',
    actorId: req.user!.id,
    actorUsername: req.user!.username,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    targetUserId: req.user!.id,
    targetUsername: req.user!.username,
    summary: `Logout akun @${req.user!.username} selesai`,
    ipAddress: ctx.ipAddress,
    deviceInfo: ctx.deviceName,
  });
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ success: true, message: 'Berhasil keluar dengan aman.' });
});

// GET /api/auth/me - Sinkronkan profil akun terbaru & validasi status aktif
app.get('/api/auth/me', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const freshUser = req.user?.id ? db.findUserById(req.user.id, true) : null;
  if (!freshUser || freshUser.isDeleted || db.isUserDeleted(req.user!.id)) {
    return res.status(401).json({ error: 'Akun telah dihapus.', code: 'SESSION_REVOKED' });
  }
  if (freshUser.isLocked) {
    return res.status(423).json({ error: 'Akun sedang dikunci oleh Administrator.', code: 'ACCOUNT_LOCKED' });
  }
  if (!freshUser.isActive) {
    return res.status(403).json({ error: 'Akun dinonaktifkan oleh Admin.', code: 'ACCOUNT_DISABLED' });
  }
  const sanitized = sanitizeUser(freshUser);
  if (sanitized) sanitized.mustChangePassword = false;
  return res.json({
    user: sanitized,
    mustChangePassword: false,
    sessionIdleMinutes: db.getSystemSecuritySettings().sessionIdleMinutes || 30,
    dbVersion: db.getSyncVersion(),
  });
});

// POST /api/auth/change-password
app.post('/api/auth/change-password', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ error: 'Password lama dan password baru wajib diisi.' });
  }

  const result = db.changePassword(req.user!.id, oldPassword, newPassword);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  emitSyncUpdate('users', 'updated', req.user!.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}

  const updatedUser = db.findUserById(req.user!.id);
  const newToken = createSessionToken(req.user!.id, updatedUser?.tokenVersion ?? 0);
  const newRefreshToken = createRefreshToken(req.user!.id, updatedUser?.tokenVersion ?? 0, req.sessionId);
  return res.json({
    message: 'Password berhasil diperbarui!',
    user: sanitizeUser(updatedUser),
    token: newToken,
    refreshToken: newRefreshToken,
  });
});

// PUT /api/auth/username (Maksimal 1 kali dalam 30 hari)
app.put('/api/auth/username', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { newUsername } = req.body;
  if (!newUsername) {
    return res.status(400).json({ error: 'Username baru wajib diisi.' });
  }

  const result = db.updateUsername(req.user!.id, newUsername);
  if (!result.success) {
    return res.status(400).json({
      error: result.error,
      daysRemaining: result.daysRemaining,
    });
  }

  emitSyncUpdate('users', 'updated', result.user!.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}

  const newToken = createSessionToken(result.user!.id, result.user!.tokenVersion ?? 0);
  const newRefreshToken = createRefreshToken(result.user!.id, result.user!.tokenVersion ?? 0, req.sessionId);
  return res.json({
    message: 'Username berhasil diperbarui!',
    user: sanitizeUser(result.user),
    token: newToken,
    refreshToken: newRefreshToken,
  });
});

// POST /api/auth/password-reset-request (Permintaan reset/ganti sandi siswa)
app.post('/api/auth/password-reset-request', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { newPassword, confirmPassword, reason } = req.body;
  const pwCheck = validateStrongPassword(newPassword || '', db.getSystemSecuritySettings().minPasswordLength || 12);
  if (!pwCheck.valid) {
    return res.status(400).json({ error: pwCheck.error });
  }
  if (confirmPassword && newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'Password baru dan konfirmasi password tidak cocok.' });
  }

  const result = db.createPasswordResetRequest(req.user!.id, newPassword, reason);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json({
    message: 'Pengajuan ganti sandi berhasil dikirim! Menunggu persetujuan Administrator.',
    request: result.request,
  });
});

// GET /api/student/tickets (Riwayat tiket siswa sendiri)
app.get('/api/student/tickets', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const all = db.getPasswordResetRequests();
  const currentUserId = req.user!.id;
  const currentUsername = (req.user!.username || '').toLowerCase();
  const mine = all.filter(
    (r) => r.userId === currentUserId || (r.username && r.username.toLowerCase() === currentUsername)
  );
  const safe = mine.map(({ newPasswordHash, newSalt, newPassword, ...rest }: any) => rest);
  return res.json(safe);
});

// POST /api/student/tickets/sync-multiple (Sinkronisasi tiket lokal ke server)
app.post('/api/student/tickets/sync-multiple', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { tickets } = req.body;
  if (!Array.isArray(tickets)) {
    return res.status(400).json({ error: 'Data tiket harus berupa array.' });
  }
  const result = db.syncMultipleTickets(tickets);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Tiket berhasil disinkronkan', ...result });
});

// GET /api/admin/password-reset-requests (Admin & Kepsek — tanpa hash/password)
app.get('/api/admin/password-reset-requests', authMiddleware, requireRole(['admin', 'kepala_sekolah']), async (req, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const requests = db.getPasswordResetRequests().map(({ newPasswordHash: _h, newSalt: _s, newPassword: _p, ...safe }: any) => safe);
  return res.json(requests);
});

// POST /api/admin/password-reset-requests/:id/process (ACC / Tolak Tiket)
app.post('/api/admin/password-reset-requests/:id/process', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  let { status, adminNote } = req.body;
  if (status === 'acc') status = 'approved';
  if (!status || (status !== 'approved' && status !== 'rejected')) {
    return res.status(400).json({ error: 'Status harus "approved" atau "rejected".' });
  }

  const result = db.processPasswordResetRequest(id, req.user!, status, adminNote || (status === 'approved' ? 'ACC' : 'Ditolak'));
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  // Multi-device sync signal: Broadcast signal so the student's device and other admins receive the update immediately
  try {
    db.addRefreshSignal({
      userId: result.request?.userId || id,
      userName: result.request?.name || 'Siswa',
      userUsername: result.request?.username || 'siswa',
    });
  } catch (_) {}

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.json({
    message: status === 'approved' ? 'Pengajuan ganti sandi telah di-ACC. Sandi akun siswa berhasil otomatis diperbarui!' : 'Pengajuan ganti sandi telah ditolak.',
    request: result.request,
  });
});

// -------------------------------------------------------------
// 2. ADMIN: STUDENT REGISTRATION & MANAGEMENT
// -------------------------------------------------------------

// GET /api/users/deleted-ids (Hanya untuk klien terautentikasi)
app.get('/api/users/deleted-ids', authMiddleware, (_req, res) => {
  return res.json({ deletedUserIds: db.getDeletedUserIds() });
});

// GET /api/admin/students
app.get('/api/admin/students', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const includeDeleted = req.query.includeDeleted === 'true';
  const students = db.getAllStudents(includeDeleted);
  const deletedUserIds = db.getDeletedUserIds();
  res.setHeader('X-Deleted-User-Ids', JSON.stringify(deletedUserIds));
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (req.query.withDeleted === 'true' || req.query.detail === 'true') {
    return res.json({
      students: students.map(sanitizeUser),
      deletedUserIds,
    });
  }
  return res.json(students.map(sanitizeUser));
});

// POST /api/admin/sync-local-users (Admin only — hormati deletedUserIds)
app.post('/api/admin/sync-local-users', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { users } = req.body;
    if (Array.isArray(users) && users.length > 0) {
      const result = db.syncMultipleUsers(users);
      if (result.added > 0 || result.updated > 0) {
        emitSyncUpdate('users', 'updated', undefined, req.deviceId);
        await db.saveAsync();
      }
      return res.json({
        success: true,
        message: 'Sinkronisasi akun berhasil',
        added: result.added,
        updated: result.updated,
        users: result.users.map(sanitizeUser),
      });
    }
    return res.json({ success: true, message: 'Tidak ada data untuk disinkronkan' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Gagal sinkronisasi data akun' });
  }
});

// POST /api/admin/sync-local-tickets (Sinkronisasi tiket sandi antar perangkat milik pengguna / Admin)
app.post('/api/admin/sync-local-tickets', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { tickets } = req.body;
    if (Array.isArray(tickets) && tickets.length > 0) {
      const scopedTickets =
        req.user?.role === 'admin'
          ? tickets
          : tickets.filter((t: any) => t && t.userId === req.user?.id);
      if (scopedTickets.length === 0) {
        return res.json({ success: true, message: 'Tidak ada tiket milik akun ini untuk disinkronkan', count: 0 });
      }
      const result = db.syncMultipleTickets(scopedTickets);
      try { await db.saveAsync(); } catch (_) {}
      return res.json({ success: true, message: 'Sinkronisasi tiket antar perangkat berhasil', ...result });
    }
    return res.json({ success: true, message: 'Tidak ada tiket untuk disinkronkan' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Gagal sinkronisasi data tiket' });
  }
});

// Unified Admin & Administrasi Users Endpoints (Siswa, Guru, Administrasi, TU, Kepsek, Satpam, Panitia, Support)
app.get('/api/admin/users', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  const includeDeleted = req.query.includeDeleted === 'true';
  const users = db.getAllUsers(includeDeleted).map(sanitizeUser);
  const deletedUserIds = db.getDeletedUserIds();
  res.setHeader('X-Deleted-User-Ids', JSON.stringify(deletedUserIds));
  return res.json({ users, deletedUserIds, dbVersion: db.getSyncVersion() });
});

app.post('/api/admin/users', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { name, username, password, role, gender, kelas, jabatan, email, phone, isActive } = req.body;
  const requestedRole = (role || 'siswa') as UserRole;
  if (requestedRole === 'admin' && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Hanya Admin Sekolah yang diizinkan membuat akun dengan role Admin Sekolah.' });
  }
  const result = db.createUserByAdmin({
    name,
    username,
    password,
    role: requestedRole,
    gender,
    kelas,
    jabatan,
    email,
    phone,
    isActive,
    mustChangePassword: false,
    issuedBy: req.user?.name || 'Admin Administrasi',
    actor: req.user ? { id: req.user.id, username: req.user.username, name: req.user.name, role: req.user.role } : undefined,
  });

  if (!result.success || !result.user) {
    const status = (result.error || '').includes('sudah') ? 409 : 400;
    return res.status(status).json({ error: result.error });
  }

  try {
    db.addRefreshSignal({
      userId: result.user.id,
      userName: result.user.name,
      userUsername: result.user.username,
      userKelas: result.user.kelas || result.user.role,
    });
  } catch (_) {}

  db.notifyAdminsAccountActivity({
    action: 'created',
    targetUser: result.user,
    actor: req.user,
    actorDeviceId: req.deviceId,
  });
  emitSyncUpdate('users', 'created', result.user.id, req.deviceId, { role: result.user.role });

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json({
    message: `Akun ${result.user.name} (@${result.user.username}) berhasil ditambahkan (Centang Biru Otomatis) dan tersinkron ke seluruh perangkat.`,
    user: sanitizeUser(result.user),
  });
});

app.put('/api/admin/users/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const targetUser = db.findUserById(id, true);
  if (targetUser && !canManageTargetUser(req.user!.role, targetUser)) {
    return res.status(403).json({ error: 'Administrasi tidak diizinkan mengubah akun Admin Sekolah.' });
  }
  if (req.body?.role === 'admin' && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Hanya Admin Sekolah yang dapat menetapkan role Admin Sekolah.' });
  }
  const result = db.updateStudent(id, {
    ...req.body,
    actor: req.user
      ? { id: req.user.id, username: req.user.username, name: req.user.name, role: req.user.role }
      : undefined,
  });
  if (!result.success || !result.user) {
    return res.status(result.conflict ? 409 : 400).json({ error: result.error });
  }
  db.notifyAdminsAccountActivity({
    action: 'updated',
    targetUser: result.user,
    actor: req.user,
    actorDeviceId: req.deviceId,
  });
  emitSyncUpdate('users', 'updated', result.user.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Informasi akun berhasil diperbarui.', user: sanitizeUser(result.user) });
});

app.patch('/api/admin/users/:id/toggle-active', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const targetUser = db.findUserById(id, true);
  if (targetUser && !canManageTargetUser(req.user!.role, targetUser)) {
    return res.status(403).json({ error: 'Administrasi tidak diizinkan menonaktifkan akun Admin Sekolah.' });
  }
  const result = db.toggleUserActive(id);
  if (!result.success || !result.user) {
    return res.status(400).json({ error: result.error });
  }
  db.recordSecurityAudit({
    category: 'account',
    action: result.isActive ? 'account_enabled' : 'account_disabled',
    severity: result.isActive ? 'info' : 'warning',
    actorId: req.user!.id,
    actorUsername: req.user!.username,
    actorName: req.user!.name,
    actorRole: req.user!.role,
    targetUserId: result.user.id,
    targetUsername: result.user.username,
    summary: `Status akun @${result.user.username} diubah menjadi ${result.isActive ? 'AKTIF' : 'NONAKTIF'} oleh ${req.user!.name}`,
  });
  db.notifyAdminsAccountActivity({
    action: 'status_changed',
    targetUser: result.user,
    actor: req.user,
    actorDeviceId: req.deviceId,
  });
  emitSyncUpdate('users', 'status_changed', id, req.deviceId, { isActive: result.isActive });
  try { await db.saveAsync(); } catch (_) {}
  return res.json({
    message: `Status akun berhasil ${result.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
    isActive: result.isActive,
    user: sanitizeUser(result.user),
  });
});

// PATCH /api/admin/users/:id/lock (Kunci / Buka Kunci Akun)
app.patch('/api/admin/users/:id/lock', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const { locked, reason } = req.body;
  const target = db.findUserById(id, true);
  if (!target) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
  const nextLocked = locked !== undefined ? Boolean(locked) : !Boolean(target.isLocked);
  const result = db.lockUserAccount(id, nextLocked, reason, {
    id: req.user!.id,
    username: req.user!.username,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!result.success || !result.user) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'status_changed', id, req.deviceId, { isLocked: nextLocked });
  try { await db.saveAsync(); } catch (_) {}
  return res.json({
    message: nextLocked ? `Akun @${result.user.username} berhasil dikunci.` : `Kunci akun @${result.user.username} berhasil dibuka kembali.`,
    user: sanitizeUser(result.user),
  });
});

// POST /api/admin/users/:id/temporary-password (Diubah menjadi Atur Password Aktif Permanen Tanpa Wajib Ganti Login)
app.post('/api/admin/users/:id/temporary-password', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const { newPassword, password, note, fromAutoPolicy } = req.body;
  const targetUser = db.findUserById(id, true);
  if (fromAutoPolicy && targetUser && isSpecialPasswordCategoryRole(targetUser.role)) {
    return res.status(403).json({
      error: 'Kategori khusus OSIS, Support, dan Administrasi dikecualikan dari kebijakan perubahan password otomatis.',
    });
  }
  const chosenPassword = (newPassword || password || '').trim() || generateStrongPassword(14);
  const result = db.resetUserPassword(
    id,
    chosenPassword,
    { id: req.user!.id, name: req.user!.name, role: req.user!.role },
    note || 'Password baru diterbitkan oleh Administrator (langsung aktif tanpa kewajiban ganti saat login)',
    false
  );
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({
    message: 'Password baru berhasil diatur dan langsung aktif untuk login (tanpa wajib ganti saat login pertama).',
    generatedPassword: chosenPassword,
    temporaryPassword: chosenPassword,
    user: sanitizeUser(db.findUserById(id)),
  });
});

// POST /api/admin/users/:id/restore (Pulihkan Akun dari Soft Delete)
app.post('/api/admin/users/:id/restore', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const result = db.restoreUserAccount(id, {
    id: req.user!.id,
    username: req.user!.username,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!result.success || !result.user) {
    return res.status(404).json({ error: result.error || 'Akun tidak ditemukan di arsip.' });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({
    message: `Akun @${result.user.username} berhasil dipulihkan dan diaktifkan kembali.`,
    user: sanitizeUser(result.user),
  });
});

app.delete('/api/admin/users/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const targetCheck = db.findUserById(id, true);
  if (targetCheck && !canManageTargetUser(req.user!.role, targetCheck)) {
    return res.status(403).json({ error: 'Administrasi tidak diizinkan menghapus akun Admin Sekolah.' });
  }
  const isPermanent = req.query.permanent === 'true';
  try {
    if (isPermanent) {
      const targetUser = db.findUserById(id, true);
      const removal = db.deleteUserAccount(id);
      if (!removal.deleted) return res.status(404).json({ error: 'Akun tidak ditemukan.' });
      if (targetUser) {
        db.recordSecurityAudit({
          category: 'account',
          action: 'account_permanently_deleted',
          severity: 'critical',
          actorId: req.user!.id,
          actorUsername: req.user!.username,
          actorName: req.user!.name,
          actorRole: req.user!.role,
          targetUserId: targetUser.id,
          targetUsername: targetUser.username,
          summary: `Akun @${targetUser.username} (${targetUser.name}) dihapus permanen`,
        });
      }
      if (removal.removedUser) {
        db.notifyAdminsAccountActivity({
          action: 'deleted',
          targetUser: removal.removedUser,
          actor: req.user,
          actorDeviceId: req.deviceId,
        });
      }
      emitSyncUpdate('users', 'deleted', id, req.deviceId);
      try { await db.saveAsync(); } catch (_) {}
      return res.json({ message: 'Akun berhasil dihapus secara permanen dari database.' });
    }

    const soft = db.softDeleteUserAccount(
      id,
      { id: req.user!.id, username: req.user!.username, name: req.user!.name, role: req.user!.role },
      typeof req.body?.reason === 'string' ? req.body.reason : undefined
    );
    if (!soft.success || !soft.user) {
      return res.status(soft.error?.includes('tidak ditemukan') ? 404 : 400).json({ error: soft.error });
    }
    emitSyncUpdate('users', 'deleted', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({
      message: `Akun @${soft.user.username} berhasil dinonaktifkan (Soft Delete) dan dapat dipulihkan dari Security Center.`,
      user: sanitizeUser(soft.user),
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Gagal menghapus akun.' });
  }
});

app.post('/api/admin/students', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { name, username, password, gender, kelas, nisn, phone, email } = req.body;
  const result = db.createStudent({
    name,
    username,
    password,
    gender,
    kelas,
    nisn,
    phone,
    email,
    mustChangePassword: false,
    issuedBy: req.user?.name || 'Admin Administrasi',
    actor: req.user ? { id: req.user.id, username: req.user.username, name: req.user.name, role: req.user.role } : undefined,
  });

  if (!result.success || !result.user) {
    const status = (result.error || '').includes('sudah') ? 409 : 400;
    return res.status(status).json({ error: result.error });
  }

  // Multi-device sync signal
  try {
    db.addRefreshSignal({
      userId: result.user.id,
      userName: result.user.name || name || 'Siswa',
      userUsername: result.user.username || username || 'siswa',
      userKelas: kelas,
    });
  } catch (_) {}

  db.notifyAdminsAccountActivity({
    action: 'created',
    targetUser: result.user,
    actor: req.user,
    actorDeviceId: req.deviceId,
  });
  emitSyncUpdate('users', 'created', result.user.id, req.deviceId, { role: 'siswa' });

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json({
    message: 'Akun siswa berhasil didaftarkan (Centang Biru Otomatis)!',
    student: sanitizeUser(result.user),
  });
});

// PATCH /api/admin/students/:id/toggle-active
app.patch('/api/admin/students/:id/toggle-active', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const result = db.toggleUserActive(id);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  if (result.user) {
    db.notifyAdminsAccountActivity({
      action: 'status_changed',
      targetUser: result.user,
      actor: req.user,
      actorDeviceId: req.deviceId,
    });
  }
  emitSyncUpdate('users', 'status_changed', id, req.deviceId, { isActive: result.isActive });
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({
    message: `Status akun siswa berhasil ${result.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
    isActive: result.isActive,
  });
});

// POST /api/admin/registrations/:id/approve (ACC Pendaftaran Siswa oleh Admin atau Administrasi/TU)
app.post('/api/admin/registrations/:id/approve', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const approverName = req.user?.name || (req.user?.role === 'tata_usaha' || req.user?.role === 'administrasi' ? 'Administrasi' : 'Administrator');
  const result = db.approveRegistration(id, approverName);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }

  try {
    db.addRefreshSignal({
      userId: result.user?.id || id,
      userName: result.user?.name || 'Siswa',
      userUsername: result.user?.username || 'siswa',
      userKelas: result.user?.kelas,
    });
  } catch (_) {}

  if (result.user) {
    db.notifyAdminsAccountActivity({
      action: 'status_changed',
      targetUser: result.user,
      actor: req.user,
      actorDeviceId: req.deviceId,
      detail: 'Status: Pendaftaran disetujui (ACC) & aktif.',
    });
  }
  emitSyncUpdate('users', 'status_changed', id, req.deviceId);

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.json({
    message: `Pendaftaran siswa ${result.user?.name} berhasil disetujui (ACC)! Akun kini aktif dan dapat langsung digunakan untuk login.`,
    user: sanitizeUser(result.user),
  });
});

// POST /api/admin/registrations/:id/reject (Tolak Pendaftaran Siswa)
app.post('/api/admin/registrations/:id/reject', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const result = db.rejectRegistration(id);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'status_changed', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({
    message: `Pendaftaran siswa telah ditolak.`,
    user: sanitizeUser(result.user),
  });
});

// PUT /api/admin/students/:id
app.put('/api/admin/students/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const targetUser = db.findUserById(id, true);
  if (targetUser && !canManageTargetUser(req.user!.role, targetUser)) {
    return res.status(403).json({ error: 'Administrasi tidak diizinkan mengubah akun Admin Sekolah.' });
  }
  if (req.body?.role === 'admin' && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Hanya Admin Sekolah yang dapat menetapkan role Admin Sekolah.' });
  }
  const { name, gender, kelas, username, phone, email, bio, isActive, password, role, jabatan, expectedUpdatedAt } = req.body;
  const result = db.updateStudent(id, { name, gender, kelas, username, phone, email, bio, isActive, password, role, jabatan, expectedUpdatedAt });
  if (!result.success) {
    return res.status(result.conflict ? 409 : 400).json({ error: result.error });
  }
  if (result.user) {
    db.notifyAdminsAccountActivity({
      action: 'updated',
      targetUser: result.user,
      actor: req.user,
      actorDeviceId: req.deviceId,
    });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Data siswa berhasil diperbarui.', student: sanitizeUser(result.user) });
});

app.delete('/api/admin/students/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const targetCheck = db.findUserById(id, true);
  if (targetCheck && !canManageTargetUser(req.user!.role, targetCheck)) {
    return res.status(403).json({ error: 'Administrasi tidak diizinkan menghapus akun Admin Sekolah.' });
  }
  const isPermanent = req.query.permanent === 'true';
  try {
    if (isPermanent) {
      const removal = db.deleteUserAccount(id);
      if (!removal.deleted) return res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      if (removal.removedUser) {
        db.notifyAdminsAccountActivity({
          action: 'deleted',
          targetUser: removal.removedUser,
          actor: req.user,
          actorDeviceId: req.deviceId,
        });
      }
      emitSyncUpdate('users', 'deleted', id, req.deviceId);
      try {
        await db.saveAsync();
      } catch (_) {}
      return res.json({ message: 'Akun siswa berhasil dihapus secara permanen.' });
    }
    const soft = db.softDeleteUserAccount(id, {
      id: req.user!.id,
      username: req.user!.username,
      name: req.user!.name,
      role: req.user!.role,
    });
    if (!soft.success) return res.status(404).json({ error: soft.error || 'Siswa tidak ditemukan.' });
    emitSyncUpdate('users', 'deleted', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ message: 'Akun siswa berhasil dinonaktifkan (Soft Delete) & dapat dipulihkan oleh Admin.' });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Gagal menghapus siswa.' });
  }
});

// POST /api/admin/students/:id/reset-password & /api/admin/users/:id/reset-password
const handleAdminResetPassword = async (req: AuthenticatedRequest, res: any) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const targetUser = db.findUserById(id, true);
  if (targetUser && !canManageTargetUser(req.user!.role, targetUser)) {
    return res.status(403).json({ error: 'Administrasi tidak diizinkan mereset password akun Admin Sekolah.' });
  }
  const { newPassword, note } = req.body;
  const result = db.resetUserPassword(
    id,
    newPassword,
    { id: req.user!.id, name: req.user!.name, role: req.user!.role },
    note
  );
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  const roleDesc =
    targetUser?.role === 'guru'
      ? 'guru'
      : targetUser?.role === 'siswa'
      ? 'siswa'
      : 'pengguna';
  return res.json({
    message: `Password akun ${roleDesc} berhasil direset dan disimpan aman dalam hash. Pengguna dapat langsung login menggunakan password baru.`,
  });
};

app.post('/api/admin/students/:id/reset-password', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), handleAdminResetPassword);
app.post('/api/admin/users/:id/reset-password', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), handleAdminResetPassword);

// PATCH /api/admin/users/:id/badges (Kelola Centang Biru, Siswa Aktif S.A, Developer Tamvesta D.T)
app.patch('/api/admin/users/:id/badges', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const { badges } = req.body;
  if (!Array.isArray(badges)) {
    return res.status(400).json({ error: 'Format badges wajib berupa array.' });
  }
  const result = db.setUserBadges(id, badges, {
    id: req.user!.id,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!result.success || !result.user) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Badge verifikasi akun berhasil diperbarui.', user: sanitizeUser(result.user) });
});

// PATCH /api/admin/students/:id/followers-display (Pengaturan Tampilan Jumlah Followers)
app.patch('/api/admin/students/:id/followers-display', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const { followersCountDisplay } = req.body;
  const result = db.setFollowersDisplay(id, followersCountDisplay ?? '', {
    id: req.user!.id,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!result.success || !result.user) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Tampilan jumlah followers berhasil diperbarui.', user: sanitizeUser(result.user) });
});

// POST /api/admin/students/:id/tsid/regenerate (Penerbitan ulang TSID & QR Token baru)
app.post('/api/admin/students/:id/tsid/regenerate', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const result = db.regenerateStudentTsid(id, {
    id: req.user!.id,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!result.success || !result.user) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: `TSID ${result.user.tsidNumber} berhasil diterbitkan ulang.`, user: sanitizeUser(result.user) });
});

// PATCH /api/admin/students/:id/tsid/status (Aktif / Cabut / Nonaktifkan TSID)
app.patch('/api/admin/students/:id/tsid/status', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const { status } = req.body;
  if (!['active', 'revoked', 'inactive'].includes(status)) {
    return res.status(400).json({ error: 'Status TSID tidak valid.' });
  }
  const result = db.setTsidStatus(id, status, {
    id: req.user!.id,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!result.success || !result.user) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: `Status TSID diperbarui ke ${status.toUpperCase()}.`, user: sanitizeUser(result.user) });
});

// GET /api/admin/analytics (Statistik Dashboard Administrasi & OSIS)
app.get('/api/admin/analytics', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah', 'osis']), (_req, res) => {
  const allUsers = db.getAllUsers();
  const students = allUsers.filter((u) => u.role === 'siswa');
  const activeAccounts = allUsers.filter((u) => u.isActive);
  const inactiveAccounts = allUsers.filter((u) => !u.isActive);
  const posts = db.getPosts();
  const attendanceRecords = db.getAttendanceRecords();
  const events = db.getAttendanceEvents();
  const stories = db.getStories();
  const totalRealFollowers = allUsers.reduce((acc, u) => acc + (Array.isArray(u.following) ? u.following.length : 0), 0);
  const roleDistribution = allUsers.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] || 0) + 1;
    return acc;
  }, {});

  return res.json({
    totalStudents: students.length,
    activeAccounts: activeAccounts.length,
    inactiveAccounts: inactiveAccounts.length,
    totalUsers: allUsers.length,
    totalFollowers: totalRealFollowers,
    totalPosts: posts.length,
    totalStories: stories.length,
    totalAttendance: attendanceRecords.length,
    totalEvents: events.length,
    roleDistribution,
    recentActivities: db.getActivityLogs().slice(0, 20),
    usageStats: {
      dailyLogins: activeAccounts.length,
      tsidIssuedCount: students.filter((s) => Boolean(s.tsidNumber)).length,
      verifiedCount: allUsers.filter((u) => u.isVerified || (u.badges && u.badges.length > 0)).length,
    },
  });
});

// -------------------------------------------------------------
// 2C. SUPPORT BANTUAN AKUN & KEAMANAN PASSWORD (STRICT RBAC)
// -------------------------------------------------------------
app.get('/api/support/users', authMiddleware, requireRole(['support', 'admin']), (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const users = db.getAllUsers()
    .filter((u) => !q || u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || (u.tsidNumber || '').toLowerCase().includes(q))
    .map(sanitizeUser);
  return res.json(users);
});

app.get('/api/support/permissions', authMiddleware, requireRole(['support', 'admin']), (_req, res) => {
  return res.json(db.getSystemSecuritySettings().supportPermissions);
});

app.post('/api/support/verify-identity', authMiddleware, requireRole(['support', 'admin']), async (req: AuthenticatedRequest, res) => {
  const perms = db.getSystemSecuritySettings().supportPermissions;
  if (req.user?.role === 'support' && !perms.verifyStudentIdentity) {
    return res.status(403).json({ error: 'Izin verifikasi identitas untuk Support sedang dinonaktifkan oleh Administrator.' });
  }
  const { query, tsidNumber, kelas, emailOrPhone } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Username / Nama / ID akun wajib diisi.' });
  }
  const result = db.verifyUserIdentityForSupport({
    query,
    tsidNumber,
    kelas,
    emailOrPhone,
    actor: { id: req.user!.id, name: req.user!.name, role: req.user!.role },
  });
  try { await db.saveAsync(); } catch (_) {}
  return res.json(result);
});

app.post('/api/support/reset-password', authMiddleware, requireRole(['support', 'admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const perms = db.getSystemSecuritySettings().supportPermissions;
  if (req.user?.role === 'support' && !perms.assistStudentPasswordReset) {
    return res.status(403).json({ error: 'Izin reset password oleh Support sedang dinonaktifkan Administrator.' });
  }
  const { userId, newPassword, note } = req.body;
  if (!userId || !newPassword) {
    return res.status(400).json({ error: 'ID akun dan password baru wajib diisi.' });
  }
  const targetUser = db.findUserById(userId);
  if (req.user?.role === 'support' && targetUser && targetUser.role !== 'siswa') {
    const ctx = extractClientContext(req);
    db.recordSuspiciousAndAudit({
      type: 'unauthorized_access',
      severity: 'high',
      userId: req.user.id,
      username: req.user.username,
      actorName: req.user.name,
      actorRole: req.user.role,
      title: 'Upaya Support Mereset Akun Non-Siswa',
      description: `Support @${req.user.username} mencoba mereset sandi akun ${targetUser.role} (@${targetUser.username}).`,
      ipAddress: ctx.ipAddress,
      deviceInfo: ctx.deviceName,
    });
    return res.status(403).json({ error: 'Support hanya diizinkan membantu reset sandi akun siswa dan tidak dapat mengubah akun Admin atau Staf.' });
  }
  const result = db.resetUserPassword(
    userId,
    newPassword,
    { id: req.user!.id, name: req.user!.name, role: req.user!.role },
    note
  );
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('users', 'updated', userId, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Password berhasil direset dengan hashing bcrypt dan notifikasi keamanan telah dikirim ke pengguna.' });
});

app.post('/api/support/users/:id/unlock', authMiddleware, requireRole(['support', 'admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const perms = db.getSystemSecuritySettings().supportPermissions;
  if (req.user?.role === 'support' && !perms.unlockStudentAccount) {
    return res.status(403).json({ error: 'Izin membuka kunci akun oleh Support sedang dinonaktifkan Administrator.' });
  }
  const targetUser = db.findUserById(req.params.id, true);
  if (!targetUser) return res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
  if (req.user?.role === 'support' && targetUser.role !== 'siswa') {
    return res.status(403).json({ error: 'Support hanya dapat membantu membuka kunci akun siswa.' });
  }
  const result = db.lockUserAccount(
    req.params.id,
    false,
    req.body?.reason || 'Pemulihan buka kunci akun siswa oleh Tim Support',
    { id: req.user!.id, username: req.user!.username, name: req.user!.name, role: req.user!.role }
  );
  if (!result.success) return res.status(400).json({ error: result.error });
  emitSyncUpdate('users', 'status_changed', req.params.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: `Kunci akun siswa @${targetUser.username} berhasil dibuka kembali.`, user: sanitizeUser(result.user) });
});

app.get('/api/support/password-logs', authMiddleware, requireRole(['support', 'admin']), (_req, res) => {
  return res.json(db.getPasswordChangeLogs());
});

app.get('/api/support/password-reset-requests', authMiddleware, requireRole(['support', 'admin']), (_req, res) => {
  const requests = db
    .getPasswordResetRequests()
    .filter((r) => r.role === 'siswa')
    .map(({ newPasswordHash: _h, newSalt: _s, newPassword: _p, ...safe }: any) => safe);
  return res.json(requests);
});

app.post('/api/support/password-reset-requests/:id/assist', authMiddleware, requireRole(['support', 'admin']), async (req: AuthenticatedRequest, res) => {
  const perms = db.getSystemSecuritySettings().supportPermissions;
  if (req.user?.role === 'support' && !perms.assistStudentPasswordReset) {
    return res.status(403).json({ error: 'Izin bantuan reset sandi oleh Support dinonaktifkan Administrator.' });
  }
  const existing = db.getPasswordResetRequests().find((r) => r.id === req.params.id);
  if (!existing) return res.status(404).json({ error: 'Tiket reset sandi tidak ditemukan.' });
  if (existing.role !== 'siswa' && req.user?.role === 'support') {
    return res.status(403).json({ error: 'Support hanya dapat memproses tiket bantuan akun siswa.' });
  }
  let { status, note } = req.body;
  if (status === 'acc') status = 'approved';
  if (status !== 'approved' && status !== 'rejected') {
    return res.status(400).json({ error: 'Status harus approved atau rejected.' });
  }
  const result = db.processPasswordResetRequest(req.params.id, req.user!, status, note || `Diproses Tim Support (${req.user!.name})`);
  if (!result.success) return res.status(400).json({ error: result.error });
  emitSyncUpdate('users', 'updated', existing.userId, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Tiket pemulihan akun siswa berhasil diproses.', request: result.request });
});

app.post('/api/support/security-alert', authMiddleware, requireRole(['support', 'admin']), async (req: AuthenticatedRequest, res) => {
  const { targetUserId, title, message } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'Judul dan isi peringatan keamanan wajib diisi.' });
  }
  const notif = db.createNotification({
    title,
    message,
    type: 'security',
    isImportant: true,
    linkType: 'none',
    targetUserId: targetUserId || undefined,
    actorId: req.user!.id,
    actorName: req.user!.name,
  });
  emitSyncUpdate('notifications', 'created', notif.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json({ success: true, notification: notif });
});

// -------------------------------------------------------------
// 2D. SECURITY CENTER ENDPOINTS (ADMIN ONLY)
// -------------------------------------------------------------
app.get('/api/admin/security/overview', authMiddleware, requireRole(['admin']), async (_req, res) => {
  try { await db.reloadFromGitHub().catch(() => {}); } catch (_) {}
  return res.json(db.getSecurityCenterOverview());
});

app.get('/api/admin/security/login-history', authMiddleware, requireRole(['admin']), (_req, res) => {
  return res.json({ history: db.getLoginHistory() });
});

app.get('/api/admin/security/suspicious', authMiddleware, requireRole(['admin']), (_req, res) => {
  return res.json({ alerts: db.getSuspiciousActivities() });
});

app.patch('/api/admin/security/suspicious/:id', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { status } = req.body;
  if (status !== 'investigating' && status !== 'resolved') {
    return res.status(400).json({ error: 'Status harus investigating atau resolved.' });
  }
  const updated = db.resolveSuspiciousActivity(req.params.id, status, {
    id: req.user!.id,
    username: req.user!.username,
    name: req.user!.name,
    role: req.user!.role,
  });
  if (!updated) return res.status(404).json({ error: 'Laporan aktivitas mencurigakan tidak ditemukan.' });
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Status aktivitas mencurigakan diperbarui.', alert: updated });
});

app.get('/api/admin/security/audit-logs', authMiddleware, requireRole(['admin']), (_req, res) => {
  return res.json({ logs: db.getSecurityAuditLogs() });
});

app.get('/api/admin/security/backups', authMiddleware, requireRole(['admin']), (_req, res) => {
  return res.json({ backups: db.listSecurityBackups() });
});

app.post('/api/admin/security/backups', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const label = (req.body?.label || `Backup Manual (${new Date().toLocaleDateString('id-ID')})`).trim();
  const created = db.createSecurityBackup(label, 'manual', req.user!.name || req.user!.username);
  try { await db.saveAsync(); } catch (_) {}
  const { snapshotData: _omit, ...manifest } = created;
  return res.status(201).json({ message: 'Snapshot backup database berhasil dibuat.', backup: manifest });
});

app.get('/api/admin/security/backups/:id/download', authMiddleware, requireRole(['admin']), (req, res) => {
  const found = db.getSecurityBackupSnapshot(req.params.id);
  if (!found) return res.status(404).json({ error: 'File backup tidak ditemukan.' });
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="tamvesta-backup-${found.manifest.id}.json"`);
  return res.send(found.rawJson);
});

app.post('/api/admin/security/backups/:id/restore', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const result = db.restoreFromSecurityBackup(
    { backupId: req.params.id },
    { id: req.user!.id, username: req.user!.username, name: req.user!.name, role: req.user!.role }
  );
  if (!result.success) return res.status(400).json({ error: result.error });
  emitSyncUpdate('system', 'updated', undefined, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: `Data database berhasil dipulihkan (${result.restoredUsersCount} akun).` });
});

app.post('/api/admin/security/backups/import', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const rawSnapshot = req.body?.backup || req.body;
  const result = db.restoreFromSecurityBackup(
    { rawSnapshot },
    { id: req.user!.id, username: req.user!.username, name: req.user!.name, role: req.user!.role }
  );
  if (!result.success) return res.status(400).json({ error: result.error });
  emitSyncUpdate('system', 'updated', undefined, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: `Backup JSON berhasil diimpor dan dipulihkan (${result.restoredUsersCount} akun).` });
});

app.get('/api/admin/security/settings', authMiddleware, requireRole(['admin']), (_req, res) => {
  return res.json({ settings: db.getSystemSecuritySettings() });
});

app.put('/api/admin/security/settings', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const updated = db.updateSystemSecuritySettings(req.body || {}, {
    id: req.user!.id,
    username: req.user!.username,
    name: req.user!.name,
    role: req.user!.role,
  });
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Pengaturan keamanan & izin akses berhasil disimpan.', settings: updated });
});

// GET /api/osis/permissions (Cek izin OSIS yang dikonfigurasi Administrator)
app.get('/api/osis/permissions', authMiddleware, requireRole(['osis', 'admin']), (_req, res) => {
  return res.json(db.getSystemSecuritySettings().osisPermissions);
});

// GET /api/osis/students (Data Siswa Read-Only khusus OSIS, Guru & Petugas)
app.get('/api/osis/students', authMiddleware, requireRole(['osis', 'admin', 'administrasi', 'tata_usaha', 'panitia', 'guru', 'kepala_sekolah']), (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.viewStudentDirectory) {
    return res.status(403).json({ error: 'Akses direktori siswa untuk OSIS sedang dinonaktifkan oleh Administrator.' });
  }
  const students = db.getAllStudents().map((s) => ({
    id: s.id,
    name: s.name,
    username: s.username,
    kelas: s.kelas,
    gender: s.gender,
    isActive: s.isActive,
    isAlumni: s.isAlumni,
    tsidNumber: s.tsidNumber,
    tsidStatus: s.tsidStatus,
    avatarUrl: s.avatarUrl,
    badges: getEffectiveBadges(s),
    isVerified: s.isVerified,
    verified: Boolean(s.isVerified),
  }));
  return res.json(students);
});

// -------------------------------------------------------------
// 2B. ADMIN: STAFF & TEACHER ACCOUNTS (Daftar Akun Guru & Staf)
// -------------------------------------------------------------

// GET /api/admin/staff (Admin, Administrasi & Kepala Sekolah)
app.get('/api/admin/staff', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const staff = db.getStaffUsers();
  return res.json(staff.map(sanitizeUser));
});

// POST /api/admin/staff/:id/reset-initial (Terbitkan Password Kuat Aktif Permanen)
app.post('/api/admin/staff/:id/reset-initial', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { id } = req.params;
  const result = db.resetStaffPasswordToInitial(id, {
    id: req.user!.id,
    name: req.user!.name,
    role: req.user!.role,
  }, { fromAutoPolicy: Boolean(req.body?.fromAutoPolicy) });
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({
    message: 'Password baru berhasil dibuat dan langsung aktif untuk login tanpa kewajiban ganti sandi.',
    generatedPassword: result.generatedPassword || result.temporaryPassword,
    initialPassword: result.generatedPassword || result.temporaryPassword,
    temporaryPassword: result.generatedPassword || result.temporaryPassword,
  });
});

// -------------------------------------------------------------
// 3. MATA PELAJARAN (SUBJECTS)
// -------------------------------------------------------------

// GET /api/subjects
app.get('/api/subjects', authMiddleware, (req, res) => {
  const subjects = db.getSubjects();
  return res.json(subjects);
});

// POST /api/subjects (Admin only)
app.post('/api/subjects', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { name, code, teacherName, description, grade, schedule, imageUrl, room } = req.body;
  if (!name || !code) {
    return res.status(400).json({ error: 'Nama dan kode mata pelajaran wajib diisi.' });
  }
  const newSub = db.addSubject({
    name,
    code,
    teacherName: teacherName || 'Guru Pengampu',
    description: description || '',
    grade: grade || 'Semua Tingkat',
    schedule: schedule || 'Sesuai Jadwal',
    imageUrl: imageUrl || 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=800&q=80',
    room: room || 'Ruang Kelas',
  });
  emitSyncUpdate('subjects', 'created', newSub.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(newSub);
});

// PUT /api/subjects/:id
app.put('/api/subjects/:id', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const updated = db.updateSubject(id, req.body);
  if (!updated) {
    return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
  }
  emitSyncUpdate('subjects', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json(updated);
});

// DELETE /api/subjects/:id
app.delete('/api/subjects/:id', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const ok = db.deleteSubject(id);
  if (!ok) {
    return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
  }
  emitSyncUpdate('subjects', 'deleted', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Mata pelajaran berhasil dihapus permanen.' });
});

// -------------------------------------------------------------
// 4. PERPUSTAKAAN DIGITAL (BOOKS)
// -------------------------------------------------------------

// GET /api/books
app.get('/api/books', authMiddleware, (req, res) => {
  const books = db.getBooks();
  return res.json(books);
});

// POST /api/books (Admin only)
app.post('/api/books', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { title, author, category, coverUrl, description, totalPages, publishedYear, content } = req.body;
  if (!title || !author) {
    return res.status(400).json({ error: 'Judul dan penulis buku wajib diisi.' });
  }
  const newBook = db.addBook({
    title,
    author,
    category: category || 'Umum',
    coverUrl: coverUrl || 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=80',
    description: description || '',
    totalPages: Number(totalPages) || 120,
    publishedYear: publishedYear || '2024',
    content: Array.isArray(content) && content.length > 0 ? content : [
      'BAB I: Pengantar dan Latar Belakang Topik Buku Digital Tamansiswa Batam.',
      'BAB II: Uraian Konsep Dasar dan Diskusi Materi.',
      'BAB III: Studi Kasus, Penerapan Praktis, dan Kesimpulan Akademik.',
    ],
  });
  emitSyncUpdate('books', 'created', newBook.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(newBook);
});

// PUT /api/books/:id
app.put('/api/books/:id', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const updated = db.updateBook(id, req.body);
  if (!updated) {
    return res.status(404).json({ error: 'Buku digital tidak ditemukan.' });
  }
  emitSyncUpdate('books', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json(updated);
});

// DELETE /api/books/:id
app.delete('/api/books/:id', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const ok = db.deleteBook(id);
  if (!ok) {
    return res.status(404).json({ error: 'Buku tidak ditemukan.' });
  }
  emitSyncUpdate('books', 'deleted', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Buku berhasil dihapus permanen dari katalog.' });
});

// -------------------------------------------------------------
// 5. PENGUMUMAN SEKOLAH (ANNOUNCEMENTS)
// -------------------------------------------------------------

// GET /api/announcements
app.get('/api/announcements', authMiddleware, async (req, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  const announcements = db.getAnnouncements();
  return res.json(announcements);
});

// POST /api/announcements (Admin, Administrasi/TU, OSIS & Support Tamvesta)
app.post('/api/announcements', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'osis', 'support']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.publishAnnouncements) {
    return res.status(403).json({ error: 'Izin publikasi pengumuman untuk OSIS sedang dinonaktifkan Administrator.' });
  }
  const { title, content, category, publishedAt } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
  }
  const isDev = req.user?.role === 'support' || req.user?.isDeveloper || req.user?.username.toLowerCase() === 'tamvesta';
  const isOsis = req.user?.role === 'osis';
  const isAdministrasi = req.user?.role === 'administrasi' || req.user?.role === 'tata_usaha';
  const newAnn = db.addAnnouncement({
    title,
    content,
    category: isOsis ? 'Kegiatan' : (category || (isDev ? 'Pembaruan Sistem' : 'Penting')),
    authorName: req.user?.name || (isOsis ? 'OSIS Tamansiswa Batam' : isDev ? 'Support TAMVESTA' : isAdministrasi ? 'Administrasi Tamansiswa' : 'Administrator Tamansiswa'),
    authorRole: isDev ? 'Developer Resmi TAMVESTA' : isOsis ? 'OSIS Tamansiswa Batam' : isAdministrasi ? 'Administrasi Sekolah' : (req.user?.role === 'admin' ? 'Admin Sekolah' : 'Pihak Sekolah'),
    isPublished: true,
    publishedAt,
  });
  emitSyncUpdate('announcements', 'created', newAnn.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(newAnn);
});

// PUT /api/announcements/:id
app.put('/api/announcements/:id', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'osis', 'support']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.publishAnnouncements) {
    return res.status(403).json({ error: 'Izin kelola pengumuman OSIS dinonaktifkan Administrator.' });
  }
  const { id } = req.params;
  const updated = db.updateAnnouncement(id, req.body);
  if (!updated) {
    return res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
  }
  emitSyncUpdate('announcements', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json(updated);
});

// DELETE /api/announcements/:id
app.delete('/api/announcements/:id', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'osis', 'support']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.publishAnnouncements) {
    return res.status(403).json({ error: 'Izin hapus pengumuman OSIS dinonaktifkan Administrator.' });
  }
  const { id } = req.params;
  const ok = db.deleteAnnouncement(id);
  if (!ok) {
    return res.status(404).json({ error: 'Pengumuman tidak ditemukan.' });
  }
  emitSyncUpdate('announcements', 'deleted', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Pengumuman berhasil dihapus permanen.' });
});

// -------------------------------------------------------------
// 6. QUIZ & EXAMS (ADMIN, GURU, SISWA)
// -------------------------------------------------------------

// GET /api/quizzes
app.get('/api/quizzes', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const quizzes = db.getQuizzes();
  if (req.user?.role === 'siswa') {
    // Return active quizzes for students
    return res.json(quizzes.filter((q) => q.isActive !== false && q.status !== 'inactive'));
  }
  return res.json(quizzes);
});

// GET /api/quizzes/participants (Guru & Admin pantau siapa saja yang sudah masuk ujian — wajib login)
app.get('/api/quizzes/participants', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), async (req, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const quizId = req.query.quizId as string | undefined;
  const participants = db.getQuizParticipants(quizId);
  return res.json(participants);
});

// GET /api/quizzes/violations (Guru & Admin pantau pelanggaran ujian real-time — wajib login)
app.get('/api/quizzes/violations', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const quizId = req.query.quizId as string;
  const violations = db.getQuizViolations(quizId);
  return res.json(violations);
});

// GET /api/quizzes/:id
app.get('/api/quizzes/:id', optionalAuthMiddleware, async (req, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const { id } = req.params;
  const quiz = db.findQuizById(id);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz tidak ditemukan.' });
  }
  return res.json(quiz);
});

// POST /api/quizzes/verify-token (Siswa memasukkan nama dan token untuk akses kuis)
app.post('/api/quizzes/verify-token', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const { token, studentName, password } = req.body;
  const result = db.verifyQuizAccess({ token, studentName, password });
  if (!result.success || !result.quiz) {
    return res.status(400).json({ error: result.error });
  }

  // Catat data peserta yang berhasil masuk ke sesi kuis (In Progress)
  try {
    db.recordQuizParticipant({
      quizId: result.quiz.id,
      quizTitle: result.quiz.title,
      studentId: req.user?.id || `stu_${Date.now()}`,
      studentName: studentName || req.user?.name || 'Siswa',
      studentUsername: req.user?.username || '',
      studentKelas: req.user?.kelas || '-',
      tokenUsed: token,
    });
    await db.saveAsync();
  } catch (_) {}

  return res.json({
    success: true,
    quiz: result.quiz,
  });
});

// POST /api/quizzes/generate-token (Guru/Admin generate token otomatis)
app.post('/api/quizzes/generate-token', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), (req, res) => {
  const token = generateRandomQuizToken();
  return res.json({ token });
});

// POST /api/quizzes/sync-local (Sinkronisasi kuis lokal ke cloud server)
app.post('/api/quizzes/sync-local', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), async (req: AuthenticatedRequest, res) => {
  try {
    const { quizzes } = req.body;
    if (Array.isArray(quizzes) && quizzes.length > 0) {
      const result = db.syncMultipleQuizzes(quizzes);
      emitSyncUpdate('quizzes', 'updated', undefined, req.deviceId);
      try {
        await db.saveAsync();
      } catch (_) {}
      return res.json({ success: true, message: 'Sinkronisasi kuis berhasil', ...result });
    }
    return res.json({ success: true, message: 'Tidak ada kuis untuk disinkronkan' });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Gagal sinkronisasi kuis' });
  }
});

// POST /api/quizzes (Admin & Guru)
app.post('/api/quizzes', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), async (req: AuthenticatedRequest, res) => {
  const {
    title,
    subjectId,
    subjectName,
    description,
    durationMinutes,
    passingScore,
    questions,
    isActive,
    token,
    sourceType,
    externalUrl,
    password,
    scheduleStart,
    scheduleEnd,
    status,
  } = req.body;

  if (!title) {
    return res.status(400).json({ error: 'Judul kuis wajib diisi.' });
  }

  const isGoogleForms = sourceType === 'google_forms';
  if (isGoogleForms && !externalUrl) {
    return res.status(400).json({ error: 'Tautan Google Forms atau sumber quiz eksternal wajib diisi.' });
  }

  if (!isGoogleForms && (!questions || !Array.isArray(questions) || questions.length === 0)) {
    return res.status(400).json({ error: 'Untuk kuis interaktif, minimal 1 butir pertanyaan wajib diisi.' });
  }

  const cleanToken = token ? String(token).trim().toUpperCase() : generateRandomQuizToken();

  const newQuiz = db.addQuiz({
    title,
    subjectId: subjectId || 'sub_general',
    subjectName: subjectName || 'Umum',
    teacherId: req.user?.id || 'guru_user',
    teacherName: req.user?.name || 'Guru Pengampu',
    description: description || '',
    durationMinutes: Number(durationMinutes) || 15,
    passingScore: Number(passingScore) || 70,
    questions: Array.isArray(questions) ? questions : [],
    isActive: isActive !== false,
    token: cleanToken,
    sourceType: isGoogleForms ? 'google_forms' : 'interactive',
    externalUrl: externalUrl || '',
    password: password || '',
    scheduleStart: scheduleStart || '',
    scheduleEnd: scheduleEnd || '',
    status: status || (isActive !== false ? 'active' : 'inactive'),
  });

  // Kirim notifikasi siaran ke seluruh siswa bahwa ada kuis baru
  try {
    db.createNotification({
      title: '📢 Quiz Baru Tersedia!',
      message: `${req.user?.name || 'Guru'} telah menerbitkan quiz: "${title}" (${subjectName || 'Umum'}). Token: ${newQuiz.token}`,
      type: 'quiz',
      linkType: 'quiz',
      linkId: newQuiz.id,
      targetRole: 'siswa',
    });
  } catch (_) {}

  // Multi-device sync signal: Broadcast signal so other devices (Android APK, Web) get instant signal of active quiz
  try {
    db.addRefreshSignal({
      userId: req.user?.id || 'guru',
      userName: req.user?.name || 'Guru Pengampu',
      userUsername: req.user?.username || 'guru',
      userKelas: `Quiz: ${newQuiz.token}`,
    });
  } catch (_) {}

  // AWAIT SAVE TO GITHUB SO VERCEL SERVERLESS DOES NOT DROP SYNC!
  try {
    await db.saveAsync();
  } catch (err) {
    console.error('[Quiz] Failed to sync new quiz to GitHub:', err);
  }

  return res.status(201).json(newQuiz);
});

// POST /api/quizzes/:id/violation (Siswa melanggar aturan ujian / tab switch / minimize)
app.post('/api/quizzes/:id/violation', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { studentName, violationType, violationDetail } = req.body;
  const quiz = db.findQuizById(id);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz tidak ditemukan.' });
  }

  const violation = db.recordQuizViolation({
    quizId: id,
    quizTitle: quiz.title,
    studentId: req.user?.id || 'siswa_user',
    studentName: studentName || req.user?.name || 'Siswa',
    studentUsername: req.user?.username || '',
    teacherId: quiz.teacherId,
    teacherName: quiz.teacherName,
    violationType: violationType || 'tab_switch',
    violationDetail: violationDetail || 'Beralih tab / membuka aplikasi lain saat ujian berlangsung',
  });

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json({ success: true, violation });
});

// PUT /api/quizzes/:id (Admin & Guru)
app.put('/api/quizzes/:id', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const updated = db.updateQuiz(id, req.body);
  if (!updated) {
    return res.status(404).json({ error: 'Quiz tidak ditemukan.' });
  }
  emitSyncUpdate('quizzes', 'updated', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json(updated);
});

// DELETE /api/quizzes/:id (Admin & Guru)
app.delete('/api/quizzes/:id', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'tata_usaha', 'support']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  const ok = db.deleteQuiz(id);
  if (!ok && !(db.getDeletedQuizIds() || []).includes(id)) {
    return res.status(404).json({ error: 'Quiz tidak ditemukan.' });
  }
  db.clearQuizViolations(id);
  emitSyncUpdate('quizzes', 'deleted', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Quiz dan seluruh pelanggaran berhasil dihapus secara permanen.', deletedQuizId: id, ok: true });
});

// DELETE /api/quizzes/:id/violations (Bersihkan pelanggaran untuk kuis tertentu)
app.delete('/api/quizzes/:id/violations', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'support']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  db.clearQuizViolations(id);
  emitSyncUpdate('quizzes', 'updated', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ success: true, message: 'Pelanggaran kuis berhasil dibersihkan.' });
});

// DELETE /api/quizzes/violations (Bersihkan seluruh riwayat pelanggaran)
app.delete('/api/quizzes/violations', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'support']), async (req: AuthenticatedRequest, res) => {
  db.clearQuizViolations();
  emitSyncUpdate('quizzes', 'updated', undefined, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ success: true, message: 'Seluruh riwayat pelanggaran berhasil dibersihkan.' });
});

// DELETE /api/quizzes/violations/:id (Hapus satu pelanggaran spesifik)
app.delete('/api/quizzes/violations/:id', authMiddleware, requireRole(['admin', 'guru', 'kepala_sekolah', 'support']), async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  db.deleteQuizViolation(id);
  emitSyncUpdate('quizzes', 'updated', id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ success: true, message: 'Pelanggaran berhasil dihapus.' });
});

// POST /api/quizzes/:id/submit (Siswa mengerjakan quiz & auto-grading)
app.post('/api/quizzes/:id/submit', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { answers, tokenUsed, studentName } = req.body; // array of { questionId, selectedOption }

  const quiz = db.findQuizById(id);
  if (!quiz) {
    return res.status(404).json({ error: 'Quiz tidak ditemukan.' });
  }

  let correctCount = 0;
  let totalQuestions = quiz.questions?.length || 0;
  let score = 100;
  let passed = true;
  let detailedAnswers: { questionId: string; selectedOption: number; isCorrect: boolean }[] = [];

  if (quiz.sourceType === 'interactive' && Array.isArray(quiz.questions) && quiz.questions.length > 0) {
    if (!Array.isArray(answers)) {
      return res.status(400).json({ error: 'Format jawaban tidak valid.' });
    }

    detailedAnswers = quiz.questions.map((q) => {
      const studentAns = answers.find((a: any) => a.questionId === q.id);
      const selected = studentAns !== undefined ? studentAns.selectedOption : -1;
      const isCorrect = selected === q.correctOptionIndex;
      if (isCorrect) correctCount++;
      return {
        questionId: q.id,
        selectedOption: selected,
        isCorrect,
      };
    });

    score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
    passed = score >= quiz.passingScore;
  }

  const attempt = db.submitQuizAttempt({
    quizId: quiz.id,
    quizTitle: quiz.title,
    studentId: req.user?.id || 'siswa_user',
    studentName: req.user?.name || studentName || 'Siswa',
    username: req.user?.username || '',
    tokenUsed: tokenUsed || quiz.token,
    score,
    totalQuestions,
    correctAnswersCount: correctCount,
    passed,
    answers: detailedAnswers,
  });

  try {
    db.completeQuizParticipant(quiz.id, req.user?.id || 'siswa_user', score);
    await db.saveAsync();
  } catch (_) {}

  return res.json({
    message: 'Quiz berhasil diselesaikan!',
    attempt,
  });
});

// GET /api/quiz-attempts
app.get('/api/quiz-attempts', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { quizId, studentId } = req.query;
  if (req.user?.role === 'siswa') {
    // Siswa only sees their own attempts
    const attempts = db.getQuizAttempts(quizId as string, req.user.id);
    return res.json(attempts);
  }
  // Admin & Guru can see all attempts or filter by quizId
  const attempts = db.getQuizAttempts(quizId as string, studentId as string);
  return res.json(attempts);
});

// -------------------------------------------------------------
// 7. ABSENSI QR CODE (EVENT & OSIS)
// -------------------------------------------------------------

// GET /api/attendance/events
app.get('/api/attendance/events', authMiddleware, (req, res) => {
  const events = db.getAttendanceEvents();
  const records = db.getAttendanceRecords();

  // Attach live attendance counts + signed QR event token to each event
  const eventsWithCount = events.map((e) => {
    const attendees = records.filter((r) => r.eventId === e.id);
    return {
      ...e,
      totalAttendees: attendees.length,
      eventQrToken: generateEventQrToken(e.id),
    };
  });

  return res.json(eventsWithCount);
});

// POST /api/attendance/events (Admin, OSIS & Panitia)
app.post('/api/attendance/events', authMiddleware, requireRole(['admin', 'osis', 'panitia']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.manageEvents) {
    return res.status(403).json({ error: 'Izin kelola event OSIS sedang dinonaktifkan oleh Administrator.' });
  }
  const { name, category, description, location, eventDate, startTime, endTime } = req.body;
  if (!name || !eventDate) {
    return res.status(400).json({ error: 'Nama kegiatan dan tanggal kegiatan wajib diisi.' });
  }

  const newEvent = db.createAttendanceEvent({
    name,
    category: category || (req.user?.role === 'osis' ? 'Kegiatan OSIS' : 'Event Sekolah'),
    description: description || '',
    location: location || 'Tamansiswa Batam',
    eventDate,
    startTime: startTime || '08:00',
    endTime: endTime || '14:00',
    isOpen: true,
    isActive: true,
    createdBy: req.user!.name || req.user!.id,
    createdByRole: req.user!.role,
  });

  emitSyncUpdate('events', 'created', newEvent.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(newEvent);
});

// PUT /api/attendance/events/:id (Admin, OSIS & Panitia)
app.put('/api/attendance/events/:id', authMiddleware, requireRole(['admin', 'osis', 'panitia']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.manageEvents) {
    return res.status(403).json({ error: 'Izin kelola event OSIS sedang dinonaktifkan oleh Administrator.' });
  }
  const updated = db.updateAttendanceEvent(req.params.id, req.body);
  if (!updated) {
    return res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
  }
  emitSyncUpdate('events', 'updated', updated.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json(updated);
});

// PATCH /api/attendance/events/:id/toggle-session (Buka / Tutup Sesi)
app.patch('/api/attendance/events/:id/toggle-session', authMiddleware, requireRole(['admin', 'osis', 'panitia']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.manageEvents) {
    return res.status(403).json({ error: 'Izin kelola event OSIS sedang dinonaktifkan oleh Administrator.' });
  }
  const { id } = req.params;
  const result = db.toggleEventSession(id);
  if (!result.success) {
    return res.status(400).json({ error: result.error });
  }
  emitSyncUpdate('events', 'updated', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({
    message: `Sesi absensi kegiatan berhasil ${result.isOpen ? 'DIBUKA' : 'DITUTUP'}.`,
    isOpen: result.isOpen,
  });
});

// DELETE /api/attendance/events/:id
app.delete('/api/attendance/events/:id', authMiddleware, requireRole(['admin', 'osis', 'panitia']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.manageEvents) {
    return res.status(403).json({ error: 'Izin kelola event OSIS sedang dinonaktifkan oleh Administrator.' });
  }
  const { id } = req.params;
  const ok = db.deleteAttendanceEvent(id);
  if (!ok) {
    return res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
  }
  emitSyncUpdate('events', 'deleted', id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Kegiatan berhasil dihapus permanen.' });
});

// POST /api/attendance/scan (OSIS, Panitia, Admin, Guru QR Scanner Webhook)
app.post('/api/attendance/scan', authMiddleware, requireRole(['admin', 'osis', 'panitia', 'guru']), async (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.scanAttendance) {
    return res.status(403).json({ error: 'Izin pemindaian QR absensi untuk OSIS sedang dinonaktifkan Administrator.' });
  }
  const { qrData, eventId, isManualEntry, allowCorrection, correctionReason } = req.body;
  if (!qrData || !eventId) {
    return res.status(400).json({
      status: 'SERVER_ERROR',
      message: 'Parameter QR Code dan ID Kegiatan wajib dikirimkan.',
      scanTime: new Date().toISOString(),
    });
  }

  const scanResult = db.processQrScan({
    qrString: qrData,
    eventId,
    verifiedBy: req.user!.name || req.user!.username,
    scannerId: req.user!.id,
    scannerRole: req.user!.role,
    isManualEntry: Boolean(isManualEntry),
    allowCorrection: Boolean(allowCorrection),
    correctionReason: correctionReason ? String(correctionReason) : undefined,
  });

  if (scanResult.status === 'SUCCESS') {
    emitSyncUpdate('events', 'updated', eventId, req.deviceId);
    emitSyncUpdate('notifications', 'created', undefined, req.deviceId, {
      targetUserId: scanResult.student?.id,
    });
    try { await db.saveAsync(); } catch (_) {}
    return res.status(200).json(scanResult);
  }
  try { await db.saveAsync(); } catch (_) {}
  if (
    ['ALREADY_SCANNED', 'INVALID_QR', 'IDENTITY_MISMATCH', 'EXPIRED_QR', 'ACCOUNT_INACTIVE', 'SESSION_CLOSED', 'EVENT_ENDED'].includes(
      scanResult.status
    )
  ) {
    return res.status(200).json(scanResult);
  }
  return res.status(500).json(scanResult);
});

// GET /api/attendance/records (List kehadiran per event)
app.get('/api/attendance/records', authMiddleware, (req, res) => {
  const { eventId } = req.query;
  const records = db.getAttendanceRecords(eventId as string);
  return res.json(records);
});

// GET /api/attendance/events/:eventId/report (Hadir vs Belum Hadir lengkap)
app.get('/api/attendance/events/:eventId/report', authMiddleware, requireRole(['admin', 'osis', 'panitia', 'guru', 'kepala_sekolah']), (req, res) => {
  const report = db.getEventAttendanceReport(req.params.eventId);
  if (!report.event) {
    return res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
  }
  return res.json(report);
});

// GET /api/attendance/scan-logs (Audit hasil pemindaian QR)
app.get('/api/attendance/scan-logs', authMiddleware, requireRole(['admin', 'osis', 'panitia', 'guru']), (req, res) => {
  const { eventId } = req.query;
  return res.json(db.getAttendanceScanLogs(eventId as string | undefined));
});

// GET /api/presence/my-history (Riwayat absensi pribadi milik pengguna yang sedang login)
app.get('/api/presence/my-history', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  const history = db.getUserPresenceHistory(req.user!.id);
  return res.json(history);
});

// POST /api/attendance/validate-qr (Validasi QR TSID / Kegiatan resmi TAMVESTA ke database)
app.post('/api/attendance/validate-qr', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  const { qrData } = req.body || {};
  const result = db.validateQrIdentity(String(qrData || ''));
  return res.status(result.valid ? 200 : 200).json(result);
});

// POST /api/attendance/self-checkin (Siswa/pengguna memindai QR kegiatan menggunakan kamera E-TAMVESTA QR Absen)
app.post('/api/attendance/self-checkin', authMiddleware, async (req: AuthenticatedRequest, res) => {
  await db.reloadFromGitHub(true).catch(() => {});
  const { qrData, eventId } = req.body || {};
  const payload = String(qrData || eventId || '').trim();
  if (!payload) {
    return res.status(400).json({
      status: 'INVALID_QR',
      qrValid: false,
      message: 'QR Code kegiatan tidak valid atau kosong.',
    });
  }
  const scanResult = db.processSelfCheckinQr({
    eventQrString: payload,
    userId: req.user!.id,
  });
  if (scanResult.status === 'SUCCESS') {
    emitSyncUpdate('events', 'updated', scanResult.event?.id || payload, req.deviceId);
    emitSyncUpdate('notifications', 'created', undefined, req.deviceId, {
      targetUserId: req.user!.id,
    });
  }
  try { await db.saveAsync(); } catch (_) {}
  return res.status(200).json(scanResult);
});

// GET /api/attendance/export/:eventId (Unduh Laporan CSV)
app.get('/api/attendance/export/:eventId', authMiddleware, requireRole(['admin', 'osis', 'panitia', 'kepala_sekolah', 'guru']), (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'osis' && !db.getSystemSecuritySettings().osisPermissions.exportReports) {
    return res.status(403).json({ error: 'Izin ekspor laporan absensi untuk OSIS sedang dinonaktifkan Administrator.' });
  }
  const { eventId } = req.params;
  const event = db.findEventById(eventId);
  if (!event) {
    return res.status(404).json({ error: 'Kegiatan tidak ditemukan.' });
  }

  const records = db.getAttendanceRecords(eventId);

  // Generate CSV Header & rows
  const header = ['No', 'ID Absensi', 'NISN / Username', 'Nama Lengkap Siswa', 'Kelas', 'Nama Kegiatan', 'Waktu Masuk (WIB)', 'Status', 'Verifikasi', 'Petugas Pemindai'];
  const rows = records.map((r, i) => [
    i + 1,
    `"${r.id}"`,
    `"${r.username}"`,
    `"${r.studentName}"`,
    `"${r.kelas || '-'}"`,
    `"${r.eventName}"`,
    `"${new Date(r.verifiedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}"`,
    `"${r.status}"`,
    `"${r.verificationResult}"`,
    `"${r.verifiedBy}"`,
  ]);

  const csvContent = [header.join(','), ...rows.map((row) => row.join(','))].join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Laporan_Absensi_${event.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv"`
  );
  return res.send('\uFEFF' + csvContent); // Add UTF-8 BOM for Excel compatibility
});

// -------------------------------------------------------------
// 7. STUDENT FEED & POSTS ENDPOINTS (MEDIA SOSIAL SISWA)
// -------------------------------------------------------------

// GET /api/posts - Ambil daftar postingan siswa
app.get('/api/posts', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const posts = db.getPosts(req.user?.id, req.user?.role, req.user?.kelas);
  const enriched = posts.map(p => {
    const author = db.findUserById(p.authorId);
    return {
      ...p,
      authorIsVerified: author ? !!author.isVerified : !!(p as any).authorIsVerified,
      authorIsDeveloper: author ? !!author.isDeveloper : !!(p as any).authorIsDeveloper,
      authorBadgeType: author?.badgeType || (p as any).authorBadgeType,
      authorBadges: author ? getEffectiveBadges(author) : (p as any).authorBadges,
      authorIsAlumni: author ? !!author.isAlumni : !!(p as any).authorIsAlumni,
    };
  });
  return res.json(enriched);
});

// POST /api/posts - Terbitkan postingan baru (mendukung multi-foto carousel, lokasi, privasi, lagu)
app.post('/api/posts', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { caption, mediaType, mediaUrl, mediaName, mediaUrls, location, privacy, music, isPinned } = req.body;
  const hasMultiMedia = Array.isArray(mediaUrls) && mediaUrls.length > 0;

  if (!caption?.trim() && !mediaUrl && !hasMultiMedia) {
    return res.status(400).json({ error: 'Keterangan caption atau media foto/video wajib diisi.' });
  }

  // Validasi ukuran data URL media jika ada
  if (mediaUrl && typeof mediaUrl === 'string' && mediaUrl.length > 35 * 1024 * 1024) {
    return res.status(400).json({ error: 'Ukuran file media terlalu besar. Maksimal 25MB.' });
  }
  if (hasMultiMedia) {
    const totalLen = mediaUrls.reduce((acc: number, item: any) => acc + (typeof item?.url === 'string' ? item.url.length : 0), 0);
    if (totalLen > 45 * 1024 * 1024) {
      return res.status(400).json({ error: 'Total ukuran multi-media melebihi batas (45MB).' });
    }
  }

  const validMediaType: 'photo' | 'video' | 'none' =
    mediaType === 'photo' || mediaType === 'video' ? mediaType : (hasMultiMedia ? (mediaUrls[0]?.type === 'video' ? 'video' : 'photo') : 'none');

  const isDev =
    req.user!.role === 'support' ||
    req.user!.isDeveloper ||
    req.user!.username.toLowerCase() === 'tamvesta' ||
    req.user!.id === 'user_support_tamvesta';

  const newPost = db.addPost({
    authorId: req.user!.id,
    authorName: req.user!.name,
    authorUsername: req.user!.username,
    authorKelas: isDev ? 'Developer & Support Resmi' : (req.user!.kelas || ''),
    authorAvatar: req.user!.avatarUrl || (isDev ? '/assets/tamvesta_mascot.jpg' : ''),
    authorIsVerified: !!req.user!.isVerified || isDev,
    authorIsAlumni: !!req.user!.isAlumni,
    isPinned: isDev ? (isPinned !== false) : !!isPinned,
    caption: caption || '',
    mediaType: validMediaType,
    mediaUrl: mediaUrl || undefined,
    mediaName: mediaName || undefined,
    mediaUrls: hasMultiMedia ? mediaUrls : undefined,
    location: location ? String(location).trim() : undefined,
    privacy: ['public', 'followers', 'class'].includes(privacy) ? privacy : 'public',
    music: music && music.audioUrl ? music : undefined,
  });

  emitSyncUpdate('posts', 'created', newPost.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json(newPost);
});

// DELETE /api/posts/:id - Hapus postingan
app.delete('/api/posts/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const success = db.deletePost(req.params.id, req.user!.id, req.user!.role === 'admin');
  if (!success) {
    return res.status(403).json({ error: 'Postingan tidak ditemukan atau Anda tidak memiliki izin untuk menghapusnya.' });
  }
  emitSyncUpdate('posts', 'deleted', req.params.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Postingan berhasil dihapus.' });
});

// POST /api/posts/:id/like - Toggle like postingan
app.post('/api/posts/:id/like', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const result = db.toggleLikePost(req.params.id, req.user!.id);
  if (!result) {
    return res.status(404).json({ error: 'Postingan tidak ditemukan.' });
  }
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ success: true, ...result });
});

// POST /api/posts/:id/comments & /api/posts/:id/comment - Tambah komentar / balasan
app.post(['/api/posts/:id/comments', '/api/posts/:id/comment'], authMiddleware, async (req: AuthenticatedRequest, res) => {
  const commentText = req.body.content || req.body.text;
  if (!commentText || !commentText.trim()) {
    return res.status(400).json({ error: 'Isi komentar tidak boleh kosong.' });
  }

  const { replyToCommentId, replyToUsername, replyToAuthorName, replyToAuthorId } = req.body;

  const comment = db.addCommentToPost(req.params.id, {
    authorId: req.user!.id,
    authorName: req.user!.name,
    authorUsername: req.user!.username,
    authorAvatar: req.user!.avatarUrl,
    content: commentText.trim(),
    replyToCommentId,
    replyToUsername,
    replyToAuthorName,
    replyToAuthorId,
  });

  if (!comment) {
    return res.status(404).json({ error: 'Postingan tidak ditemukan.' });
  }

  // Notifikasi 1: Jika ini balasan ke komentar seseorang, kirim notifikasi langsung ke user yang dibalas
  if (replyToAuthorId && replyToAuthorId !== req.user!.id) {
    try {
      db.createNotification({
        title: 'Balasan Komentar',
        message: `${req.user!.name} (@${req.user!.username}) membalas komentar Anda: "${commentText.trim().slice(0, 80)}"`,
        type: 'social_reply',
        linkType: 'post',
        linkId: req.params.id,
        targetUserId: replyToAuthorId,
      });
    } catch (_) {}
  }

  // Notifikasi 2: Kirim notifikasi ke pembuat postingan (jika bukan dirinya sendiri & tidak sama dengan user yang dibalas)
  try {
    const post = db.getPostById(req.params.id);
    if (post && post.authorId !== req.user!.id && post.authorId !== replyToAuthorId) {
      db.createNotification({
        title: 'Komentar Baru di Postingan Anda',
        message: `${req.user!.name} (@${req.user!.username}) mengomentari postingan Anda: "${commentText.trim().slice(0, 80)}"`,
        type: 'social_comment',
        linkType: 'post',
        linkId: req.params.id,
        targetUserId: post.authorId,
      });
    }
  } catch (_) {}

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json(comment);
});

// POST /api/users/:id/toggle-follow & /api/users/:id/follow - Ikuti / Berhenti Mengikuti
app.post(['/api/users/:id/toggle-follow', '/api/users/:id/follow'], authMiddleware, (req: AuthenticatedRequest, res) => {
  const targetId = req.params.id;
  if (targetId === req.user!.id) {
    return res.status(400).json({ error: 'Tidak dapat mengikuti akun sendiri.' });
  }

  const result = db.toggleFollowUser(req.user!.id, targetId);
  if (!result) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }

  return res.json({ success: true, ...result });
});

// GET /api/users/following - Daftar akun yang diikuti
app.get('/api/users/following', authMiddleware, (req: AuthenticatedRequest, res) => {
  const following = db.getUserFollowing(req.user!.id);
  return res.json({ following });
});

// PUT /api/posts/:id - Edit caption postingan milik sendiri
app.put('/api/posts/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { caption } = req.body;
  if (!caption || !caption.trim()) {
    return res.status(400).json({ error: 'Keterangan caption tidak boleh kosong.' });
  }
  const updated = db.updatePost(req.params.id, req.user!.id, caption);
  if (!updated) {
    return res.status(403).json({ error: 'Postingan tidak ditemukan atau bukan milik Anda.' });
  }
  return res.json(updated);
});

// POST /api/posts/:id/pin - Sematkan atau lepas sematan postingan (Pinned Feed)
app.post('/api/posts/:id/pin', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const isSupport = req.user!.role === 'support' || req.user!.isDeveloper || req.user!.username.toLowerCase() === 'tamvesta';
    const post = db.getPostById(req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Postingan tidak ditemukan.' });
    }
    if (!isSupport) {
      return res.status(403).json({ error: 'Fitur sematkan postingan (pinned) hanya dapat digunakan oleh akun Support TAMVESTA.' });
    }
    const updated = db.togglePinPost(req.params.id);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({
      message: updated.isPinned ? 'Postingan berhasil disematkan ke bagian atas profil!' : 'Sematan postingan berhasil dilepas.',
      post: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Gagal mengubah status sematan postingan.' });
  }
});

// -------------------------------------------------------------
// SINYAL REFRESH SISWA & LOG ADMIN
// -------------------------------------------------------------
app.post('/api/refresh-signals', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const signal = db.addRefreshSignal({
      userId: user.id,
      userName: user.name,
      userUsername: user.username,
      userKelas: user.kelas || '-',
    });
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.status(201).json({
      success: true,
      message: 'Sinyal refresh berhasil diterima oleh Admin Dashboard!',
      signal,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Gagal memproses sinyal refresh.' });
  }
});

app.get('/api/refresh-signals', authMiddleware, (req: AuthenticatedRequest, res) => {
  return res.json({ signals: db.getRefreshSignals() });
});

// -------------------------------------------------------------
// MODERASI FOTO PROFIL SISWA (SUPPORT & ADMIN)
// -------------------------------------------------------------
app.post('/api/moderation/avatar-reset', authMiddleware, requireRole(['admin', 'support']), async (req: AuthenticatedRequest, res) => {
  const { studentId, reason } = req.body;
  if (!studentId || !reason?.trim()) {
    return res.status(400).json({ error: 'ID siswa dan alasan moderasi wajib disertakan.' });
  }
  const result = db.resetStudentAvatar(studentId, {
    id: req.user!.id,
    name: req.user!.name,
    username: req.user!.username,
  }, reason.trim());

  if (!result.success) {
    return res.status(404).json({ error: 'Siswa tidak ditemukan.' });
  }

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.json({
    success: true,
    message: 'Foto profil siswa berhasil direset ke avatar default TAMVESTA.',
    user: result.user,
  });
});

app.get('/api/moderation/logs', authMiddleware, requireRole(['admin', 'support']), (req, res) => {
  return res.json({ logs: db.getModerationLogs() });
});

// PUT /api/users/profile - Perbarui foto profil, bio, nomor WhatsApp & Gmail
app.put('/api/users/profile', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { bio, avatarUrl, phone, email } = req.body;
  const updated = db.updateUserProfile(req.user!.id, { bio, avatarUrl, phone, email });
  if (!updated) {
    return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  }

  try {
    await db.saveAsync();
  } catch (_) {}

  return res.json({
    message: 'Profil dan informasi kontak berhasil diperbarui!',
    user: sanitizeUser(updated),
  });
});

// GET /api/users/search?q=... - Pencarian akun real-time (nama lengkap, username, Student ID)
app.get('/api/users/search', authMiddleware, (req: AuthenticatedRequest, res) => {
  const q = String(req.query.q || '').trim();
  const limit = Math.min(40, Math.max(5, Number(req.query.limit || 20)));
  const results = db.searchUsers(q, limit);
  return res.json(results);
});

// GET /api/users/profile/:username - Profil publik & postingan siswa/guru
app.get(['/api/users/profile/:username', '/api/users/:username/public-profile'], authMiddleware, (req: AuthenticatedRequest, res) => {
  const profileData = db.getUserProfileWithPosts(req.params.username);
  if (!profileData) {
    return res.status(404).json({ error: 'Profil pengguna tidak ditemukan.' });
  }
  const isSelf = profileData.user.id === req.user!.id;
  const isFollowing = db.getUserFollowing(req.user!.id).includes(profileData.user.id!);
  return res.json({
    ...profileData,
    isSelf,
    isFollowing,
  });
});

// -------------------------------------------------------------
// 8. STORIES & SOROTAN / HIGHLIGHTS ENDPOINTS
// -------------------------------------------------------------

// GET /api/stories - Ambil seluruh story aktif dengan filter privasi
app.get('/api/stories', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const stories = db.getStories(req.user?.id, req.user?.role, req.user?.kelas);
  const enriched = stories.map((s) => {
    const author = db.findUserById(s.authorId);
    return {
      ...s,
      authorIsVerified: author ? !!author.isVerified : !!(s as any).authorIsVerified,
      authorIsDeveloper: author ? !!author.isDeveloper : !!(s as any).authorIsDeveloper,
      authorBadgeType: author?.badgeType || (s as any).authorBadgeType,
      authorBadges: author ? getEffectiveBadges(author) : (s as any).authorBadges,
      authorIsAlumni: author ? !!author.isAlumni : !!(s as any).authorIsAlumni,
    };
  });
  return res.json(enriched);
});

// POST /api/stories - Buat story baru (durasi & privasi)
app.post('/api/stories', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { mediaUrl, mediaType, caption, durationSeconds, durationHours, privacy } = req.body;
  if (!mediaUrl) {
    return res.status(400).json({ error: 'Media foto atau video untuk Story wajib diisi.' });
  }

  const author = db.findUserById(req.user!.id) || req.user!;

  const newStory = db.createStory({
    authorId: author.id,
    authorName: author.name,
    authorUsername: author.username,
    authorAvatar: author.avatarUrl,
    authorKelas: author.kelas,
    authorIsVerified: !!author.isVerified,
    authorIsAlumni: !!author.isAlumni,
    mediaType: mediaType === 'video' ? 'video' : 'photo',
    mediaUrl,
    caption,
    durationSeconds: durationSeconds ? Number(durationSeconds) : undefined,
    durationHours: durationHours ? Number(durationHours) : undefined,
    privacy: ['public', 'followers', 'class'].includes(privacy) ? privacy : 'public',
  });

  emitSyncUpdate('stories', 'created', newStory.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}

  return res.status(201).json(newStory);
});

// GET /api/highlights/user/:userId
app.get('/api/highlights/user/:userId', authMiddleware, (req, res) => {
  return res.json(db.getHighlightsForUser(req.params.userId));
});

// POST /api/highlights (Simpan atau perbarui Sorotan)
app.post('/api/highlights', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { id, title, coverUrl, storyId, storyIds } = req.body;
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Nama Sorotan wajib diisi.' });
  }
  const saved = db.saveHighlight({
    id,
    userId: req.user!.id,
    title: String(title),
    coverUrl,
    storyId,
    storyIds,
  });
  emitSyncUpdate('highlights', 'updated', saved.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(saved);
});

// DELETE /api/highlights/:id
app.delete('/api/highlights/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteHighlight(req.params.id, req.user!.id, req.user!.role === 'admin');
  if (!ok) return res.status(403).json({ error: 'Sorotan tidak ditemukan atau tidak memiliki akses.' });
  emitSyncUpdate('highlights', 'deleted', req.params.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Sorotan berhasil dihapus.' });
});

// DELETE /api/stories/:id - Hapus story
app.delete('/api/stories/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const success = db.deleteStory(req.params.id, req.user!.id, req.user!.role === 'admin');
  if (!success) {
    return res.status(403).json({ error: 'Story tidak ditemukan atau Anda tidak memiliki izin untuk menghapusnya.' });
  }
  emitSyncUpdate('stories', 'deleted', req.params.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Story berhasil dihapus permanen.' });
});

// -------------------------------------------------------------
// 9. ARSIP & CATATAN PRIBADI SISWA
// -------------------------------------------------------------

// GET /api/notes - Ambil catatan pribadi pengguna
app.get('/api/notes', authMiddleware, (req: AuthenticatedRequest, res) => {
  const notes = db.getUserNotes(req.user!.id);
  return res.json(notes);
});

// POST /api/notes - Buat catatan baru
app.post('/api/notes', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { title, content, color } = req.body;
  if (!content?.trim() && !title?.trim()) {
    return res.status(400).json({ error: 'Judul atau isi catatan tidak boleh kosong.' });
  }
  const note = db.createNote(req.user!.id, { title, content, color });
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(note);
});

// PUT /api/notes/:id - Edit catatan
app.put('/api/notes/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { title, content, color } = req.body;
  const updated = db.updateNote(req.params.id, req.user!.id, { title, content, color });
  if (!updated) {
    return res.status(404).json({ error: 'Catatan tidak ditemukan.' });
  }
  try { await db.saveAsync(); } catch (_) {}
  return res.json(updated);
});

// DELETE /api/notes/:id - Hapus catatan
app.delete('/api/notes/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteNote(req.params.id, req.user!.id);
  if (!ok) {
    return res.status(404).json({ error: 'Catatan tidak ditemukan.' });
  }
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Catatan berhasil dihapus permanen.' });
});

// -------------------------------------------------------------
// 10. NOTIFIKASI TERPADU SISWA
// -------------------------------------------------------------

// GET /api/notifications - Ambil daftar notifikasi
app.get('/api/notifications', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  const notifs = db.getNotifications(req.user!.id, req.user!.role, req.user!.kelas, req.deviceId);
  return res.json(notifs);
});

// PATCH /api/notifications/:id/read - Tandai notifikasi sudah dibaca
app.patch('/api/notifications/:id/read', authMiddleware, async (req: AuthenticatedRequest, res) => {
  db.markNotificationRead(req.params.id, req.user!.id);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ success: true });
});

// POST /api/notifications/read-all - Tandai semua notifikasi sudah dibaca
app.post('/api/notifications/read-all', authMiddleware, async (req: AuthenticatedRequest, res) => {
  db.markAllNotificationsRead(req.user!.id);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ success: true });
});

// DELETE /api/notifications/:id - Hapus notifikasi dari daftar pengguna
app.delete('/api/notifications/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  db.deleteNotificationForUser(req.params.id, req.user!.id);
  emitSyncUpdate('notifications', 'deleted', req.params.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Notifikasi berhasil dihapus dari daftar Anda.' });
});

// POST /api/notifications (Admin, Administrasi/TU, OSIS, Kepala Sekolah, Guru, Support menerbitkan siaran notifikasi)
app.post('/api/notifications', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'osis', 'kepala_sekolah', 'guru', 'support']), async (req: AuthenticatedRequest, res) => {
  try {
    const { title, message, type, isImportant, linkType, linkId, targetRole, targetClass, targetUserId } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: 'Judul dan isi pesan notifikasi wajib diisi.' });
    }

    const newNotif = db.createNotification({
      title,
      message,
      type: type || 'announcement',
      isImportant: !!isImportant,
      linkType: linkType || 'none',
      linkId,
      targetRole: targetRole === 'semua' || !targetRole ? undefined : targetRole,
      targetClass: targetClass === 'semua' || !targetClass ? undefined : targetClass,
      targetUserId,
      actorId: req.user?.id,
      actorName: req.user?.name,
    });

    try {
      db.addRefreshSignal({
        userId: req.user?.id || 'admin',
        userName: req.user?.name || 'Pengelola',
        userUsername: req.user?.username || 'admin',
        userKelas: targetRole ? `Notif ke ${targetRole}` : 'Notif ke Semua Siswa',
      });
    } catch (_) {}

    emitSyncUpdate('notifications', 'created', newNotif.id, req.deviceId);

    try {
      await db.saveAsync();
    } catch (err) {
      console.warn('Failed to save notification to cloud:', err);
    }

    return res.status(201).json({
      success: true,
      message: 'Notifikasi berhasil diterbitkan dan dikirim ke Pusat Kontrol & Push Native!',
      notification: newNotif,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Gagal menerbitkan notifikasi.' });
  }
});

// GET /api/admin/notifications (Daftar seluruh riwayat siaran notifikasi)
app.get('/api/admin/notifications', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'osis', 'kepala_sekolah', 'guru', 'support']), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub();
  } catch (_) {}
  const all = db.getAllNotificationsRaw();
  // Hanya role 'admin' yang berhak melihat notifikasi internal khusus Admin
  const filtered = req.user!.role === 'admin' ? all : all.filter((n) => n.targetRole !== 'admin' && n.type !== 'admin_account_event');
  return res.json(filtered);
});

// DELETE /api/admin/notifications/:id (Hapus siaran notifikasi oleh Admin/TU/OSIS)
app.delete('/api/admin/notifications/:id', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'osis', 'kepala_sekolah', 'guru', 'support']), async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteNotificationAdmin(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Notifikasi tidak ditemukan.' });
  emitSyncUpdate('notifications', 'deleted', req.params.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Notifikasi berhasil dihapus permanen.' });
});

// -------------------------------------------------------------
// ARTIKEL GURU & METODE PEMBELAJARAN ENDPOINTS
// -------------------------------------------------------------
app.get('/api/articles', async (req, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  const category = req.query.category as string | undefined;
  const onlyPublished = req.query.onlyPublished === 'true';
  const list = db.getArticles(category, onlyPublished);
  return res.json(list);
});

app.get('/api/articles/:id', (req, res) => {
  const art = db.getArticleById(req.params.id);
  if (!art) return res.status(404).json({ error: 'Artikel tidak ditemukan' });
  return res.json(art);
});

app.post('/api/articles', authMiddleware, requireRole(['guru', 'admin', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  const { title, summary, content, category, coverUrl, isPublished } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: 'Judul dan konten artikel wajib diisi' });
  }
  const created = db.createArticle({
    authorId: req.user!.id,
    authorName: req.user!.name,
    authorAvatar: req.user!.avatarUrl,
    authorSubject: req.user!.jabatan || 'Guru Tamansiswa',
    title,
    summary,
    content,
    category,
    coverUrl,
    isPublished: isPublished !== false,
  });
  emitSyncUpdate('articles', 'created', created.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(created);
});

app.put('/api/articles/:id', authMiddleware, requireRole(['guru', 'admin', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  try {
    const updated = db.updateArticle(req.params.id, req.body);
    emitSyncUpdate('articles', 'updated', req.params.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json(updated);
  } catch (e: any) {
    return res.status(404).json({ error: e.message });
  }
});

app.delete('/api/articles/:id', authMiddleware, requireRole(['guru', 'admin', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  const success = db.deleteArticle(req.params.id);
  if (!success) return res.status(404).json({ error: 'Artikel tidak ditemukan' });
  emitSyncUpdate('articles', 'deleted', req.params.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Artikel berhasil dihapus permanen' });
});

// -------------------------------------------------------------
// ABSENSI KELAS GURU (QR SCAN & MANUAL) ENDPOINTS
// -------------------------------------------------------------
app.get('/api/class-attendance', authMiddleware, requireRole(['guru', 'admin', 'kepala_sekolah']), (req, res) => {
  const { date, kelas, studentId, status } = req.query;
  const list = db.getClassAttendance({
    date: date as string,
    kelas: kelas as string,
    studentId: studentId as string,
    status: status as string,
  });
  return res.json(list);
});

app.post('/api/class-attendance', authMiddleware, requireRole(['guru', 'admin']), async (req: AuthenticatedRequest, res) => {
  const { entries } = req.body;
  if (!Array.isArray(entries) || entries.length === 0) {
    return res.status(400).json({ error: 'Data absensi tidak valid' });
  }
  const processed = entries.map((e) => ({
    ...e,
    teacherId: req.user!.id,
    teacherName: req.user!.name,
    createdAt: new Date().toISOString(),
  }));
  const saved = db.recordClassAttendance(processed);
  emitSyncUpdate('events', 'updated', undefined, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json({ message: 'Absensi kelas berhasil disimpan', count: saved.length });
});

// -------------------------------------------------------------
// TATA USAHA (TU) - TAGIHAN, TRANSAKSI, DOKUMEN & CHAT RESMI
// -------------------------------------------------------------
app.get('/api/tu/bills', authMiddleware, (req: AuthenticatedRequest, res) => {
  const studentId = req.user!.role === 'siswa' ? req.user!.id : (req.query.studentId as string);
  const kelas = req.query.kelas as string;
  const status = req.query.status as string;
  const bills = db.getTuitionBills(studentId, kelas, status);
  return res.json(bills);
});

app.post('/api/tu/bills', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  const bill = db.createTuitionBill(req.body);
  emitSyncUpdate('tu_bills', 'created', bill.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(bill);
});

app.put('/api/tu/bills/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    // Siswa hanya boleh konfirmasi/upload bukti bayar
    if (req.user!.role === 'siswa') {
      const allowed = { status: 'menunggu_verifikasi' as const, paymentProofUrl: req.body.paymentProofUrl, notes: req.body.notes };
      const updated = db.updateTuitionBill(req.params.id, allowed);
      emitSyncUpdate('tu_bills', 'updated', req.params.id, req.deviceId);
      try { await db.saveAsync(); } catch (_) {}
      return res.json(updated);
    }
    if (!ADMIN_AND_ADMINISTRASI_ROLES.includes(req.user!.role)) {
      return res.status(403).json({ error: 'Hanya Administrasi / Admin Sekolah yang dapat memperbarui tagihan.' });
    }
    const updated = db.updateTuitionBill(req.params.id, req.body);
    emitSyncUpdate('tu_bills', 'updated', req.params.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json(updated);
  } catch (e: any) {
    return res.status(404).json({ error: e.message });
  }
});

app.delete('/api/tu/bills/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteTuitionBill(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Tagihan tidak ditemukan' });
  emitSyncUpdate('tu_bills', 'deleted', req.params.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Tagihan berhasil dihapus permanen' });
});

app.get('/api/tu/transactions', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), (req, res) => {
  const trxs = db.getTuitionTransactions(req.query.type as string);
  return res.json(trxs);
});

app.post('/api/tu/transactions', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  const trx = db.createTuitionTransaction({
    ...req.body,
    verifiedBy: req.user!.name,
  });
  emitSyncUpdate('tu_transactions', 'created', trx.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(trx);
});

app.get('/api/tu/documents', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), (req, res) => {
  const docs = db.getTuDocuments(req.query.category as string);
  return res.json(docs);
});

app.post('/api/tu/documents', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  const doc = db.createTuDocument(req.body);
  emitSyncUpdate('tu_documents', 'created', doc.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(doc);
});

app.delete('/api/tu/documents/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteTuDocument(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Dokumen tidak ditemukan' });
  emitSyncUpdate('tu_documents', 'deleted', req.params.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Dokumen berhasil dihapus permanen' });
});

app.get('/api/tu/chat', authMiddleware, (req: AuthenticatedRequest, res) => {
  const studentId = req.user!.role === 'siswa' ? req.user!.id : (req.query.studentId as string);
  const msgs = db.getTuChatMessages(studentId);
  return res.json(msgs);
});

app.post('/api/tu/chat', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { message, proofUrl, billId, studentId, studentName, studentKelas } = req.body;
  const isStudent = req.user!.role === 'siswa';

  const msg = db.createTuChatMessage({
    studentId: isStudent ? req.user!.id : (studentId || ''),
    studentName: isStudent ? req.user!.name : (studentName || 'Siswa'),
    studentKelas: isStudent ? (req.user!.kelas || req.user!.classGrade) : studentKelas,
    senderRole: isStudent ? 'siswa' : 'tata_usaha',
    senderName: req.user!.name,
    message,
    proofUrl,
    billId,
  });
  emitSyncUpdate('dm', 'created', msg.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(msg);
});

// GET /api/tu/monthly-reports - Ambil laporan bulanan TU
app.get('/api/tu/monthly-reports', authMiddleware, async (_req, res) => {
  try { await db.reloadFromGitHub(); } catch (_) {}
  return res.json(db.getTuMonthlyReports());
});

// POST /api/tu/monthly-reports - Kirim laporan bulanan TU ke Pemimpin & Kepala Sekolah
app.post('/api/tu/monthly-reports', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  const report = db.createTuMonthlyReport({
    ...req.body,
    sentBy: req.user?.name,
    sentByUsername: req.user?.username,
  });
  emitSyncUpdate('tu_reports', 'created', report.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Laporan bulanan berhasil dikirimkan ke Pemimpin & Kepala Sekolah!', report });
});

// -------------------------------------------------------------
// MANAJEMEN PENGGUNA (GURU, ADMINISTRASI, ALUMNI & CENTANG HIJAU/BIRU)
// -------------------------------------------------------------
app.post('/api/admin/teachers', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub(true).catch(() => {});
    const teacher = db.createTeacherAccount(req.body);
    db.notifyAdminsAccountActivity({
      action: 'created',
      targetUser: teacher,
      actor: req.user,
      actorDeviceId: req.deviceId,
    });
    emitSyncUpdate('users', 'created', teacher.id, req.deviceId, { role: 'guru' });
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.status(201).json({ message: 'Akun guru berhasil dibuat', teacher: sanitizeUser(teacher) });
  } catch (e: any) {
    const status = (e.message || '').includes('sudah') ? 409 : 400;
    return res.status(status).json({ error: e.message });
  }
});

// Pembuatan Akun Staf/Administrasi Antarperangkat
app.post('/api/admin/staff', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub(true).catch(() => {});
    if (req.body?.role === 'admin' && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Hanya Admin Sekolah yang diizinkan membuat akun Admin Sekolah.' });
    }
    const staff = db.createStaffAccount(req.body);
    db.notifyAdminsAccountActivity({
      action: 'created',
      targetUser: staff,
      actor: req.user,
      actorDeviceId: req.deviceId,
    });
    emitSyncUpdate('users', 'created', staff.id, req.deviceId, { role: staff.role });
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.status(201).json({
      message: `Akun ${staff.role.toUpperCase()} berhasil dibuat dan disinkronkan ke seluruh perangkat.`,
      staff: sanitizeUser(staff),
      teacher: sanitizeUser(staff),
    });
  } catch (e: any) {
    const status = (e.message || '').includes('sudah') ? 409 : 400;
    return res.status(status).json({ error: e.message });
  }
});

app.put('/api/admin/teachers/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub(true).catch(() => {});
    const targetCheck = db.findUserById(req.params.id, true);
    if (targetCheck && !canManageTargetUser(req.user!.role, targetCheck)) {
      return res.status(403).json({ error: 'Administrasi tidak diizinkan mengubah akun Admin Sekolah.' });
    }
    if (req.body?.role === 'admin' && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Hanya Admin Sekolah yang dapat menetapkan role Admin Sekolah.' });
    }
    const teacher = db.updateTeacherAccount(req.params.id, req.body);
    db.notifyAdminsAccountActivity({
      action: 'updated',
      targetUser: teacher,
      actor: req.user,
      actorDeviceId: req.deviceId,
    });
    emitSyncUpdate('users', 'updated', teacher.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ message: 'Akun guru berhasil diperbarui', teacher: sanitizeUser(teacher) });
  } catch (e: any) {
    const status = (e.message || '').includes('sudah') || (e.message || '').includes('diperbarui') ? 409 : 400;
    return res.status(status).json({ error: e.message });
  }
});

app.delete('/api/admin/teachers/:id', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub(true).catch(() => {});
    const targetCheck = db.findUserById(req.params.id, true);
    if (targetCheck && !canManageTargetUser(req.user!.role, targetCheck)) {
      return res.status(403).json({ error: 'Administrasi tidak diizinkan menghapus akun Admin Sekolah.' });
    }
    const isPermanent = req.query.permanent === 'true';
    if (isPermanent) {
      const removal = db.deleteUserAccount(req.params.id);
      if (!removal.deleted) return res.status(404).json({ error: 'Akun guru tidak ditemukan' });
      if (removal.removedUser) {
        db.notifyAdminsAccountActivity({
          action: 'deleted',
          targetUser: removal.removedUser,
          actor: req.user,
          actorDeviceId: req.deviceId,
        });
      }
      emitSyncUpdate('users', 'deleted', req.params.id, req.deviceId);
      try { await db.saveAsync(); } catch (_) {}
      return res.json({ message: 'Akun berhasil dihapus secara permanen dari sistem' });
    }
    const soft = db.softDeleteUserAccount(req.params.id, {
      id: req.user!.id,
      username: req.user!.username,
      name: req.user!.name,
      role: req.user!.role,
    });
    if (!soft.success) return res.status(404).json({ error: soft.error || 'Akun tidak ditemukan' });
    emitSyncUpdate('users', 'deleted', req.params.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ message: 'Akun berhasil dinonaktifkan (Soft Delete) & dapat dipulihkan dari Security Center.' });
  } catch (e: any) {
    return res.status(400).json({ error: e.message || 'Gagal menghapus akun' });
  }
});

app.patch('/api/admin/users/:id/verified', authMiddleware, requireRole(['admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const explicitVerified = req.body && typeof req.body.verified === 'boolean' ? req.body.verified : undefined;
    const result = db.toggleVerifiedBadge(req.params.id, explicitVerified, {
      id: req.user!.id,
      username: req.user!.username,
      name: req.user!.name,
      role: req.user!.role,
    });
    emitSyncUpdate('users', 'updated', req.params.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({
      message: result.isVerified ? 'Centang biru verifikasi aktif untuk akun ini.' : 'Status centang verifikasi akun telah dicabut.',
      isVerified: result.isVerified,
      verified: result.verified,
      user: sanitizeUser(result.user),
    });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

app.patch('/api/admin/students/:id/alumni', authMiddleware, requireRole(ADMIN_AND_ADMINISTRASI_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    const result = db.toggleAlumniStatus(req.params.id);
    emitSyncUpdate('users', 'updated', req.params.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ message: 'Status siswa/alumni berhasil diubah', isAlumni: result.isAlumni });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

// -------------------------------------------------------------
// JADWAL MATA PELAJARAN (CLASS SCHEDULES)
// -------------------------------------------------------------
app.get('/api/schedules', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  const isAdmin = req.user?.role === 'admin' || req.user?.role === 'administrasi' || req.user?.role === 'tata_usaha' || req.user?.role === 'kepala_sekolah';
  const schedules = db.getSchedules(!isAdmin);
  return res.json({ schedules });
});

app.post('/api/schedules', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  try {
    const { grade, imageUrl } = req.body;
    if (!grade || !imageUrl) {
      return res.status(400).json({ error: 'Kelas dan foto jadwal wajib diisi.' });
    }
    const schedule = db.saveSchedule({
      ...req.body,
      createdBy: req.user!.id,
      createdByName: req.user!.name,
    });
    emitSyncUpdate('schedules', 'created', schedule.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.status(201).json({ message: 'Jadwal pelajaran berhasil disimpan & disinkronkan.', schedule });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

app.put('/api/schedules/:id', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  try {
    const schedule = db.saveSchedule({
      ...req.body,
      id: req.params.id,
      createdBy: req.user!.id,
      createdByName: req.user!.name,
    });
    emitSyncUpdate('schedules', 'updated', schedule.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ message: 'Jadwal pelajaran berhasil diperbarui.', schedule });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

app.delete('/api/schedules/:id', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteSchedule(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
  emitSyncUpdate('schedules', 'deleted', req.params.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Jadwal pelajaran berhasil dihapus secara permanen.' });
});

// -------------------------------------------------------------
// INFORMASI & SESI PERANGKAT (DEVICE SESSIONS)
// -------------------------------------------------------------
app.get('/api/devices/me', authMiddleware, (req: AuthenticatedRequest, res) => {
  const sessions = db.getUserDeviceSessions(req.user!.id);
  return res.json({ sessions });
});

app.post('/api/devices/session', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const ctx = extractClientContext(req);
    const session = db.recordDeviceSession({
      ...req.body,
      userId: req.user!.id,
      username: req.user!.username,
      userName: req.user!.name,
      userRole: req.user!.role,
      deviceId: ctx.deviceId || req.body?.deviceId,
      ip: ctx.ipAddress,
      ipAddress: ctx.ipAddress,
      lastActivityAt: new Date().toISOString(),
    });
    emitSyncUpdate('devices', 'updated', session.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ session });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

app.delete('/api/devices/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const isAdmin = req.user?.role === 'admin';
  const ok = db.deleteDeviceSession(req.params.id, isAdmin ? undefined : req.user!.id);
  if (!ok) return res.status(404).json({ error: 'Sesi perangkat tidak ditemukan.' });
  emitSyncUpdate('devices', 'deleted', req.params.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Sesi perangkat berhasil dihentikan.' });
});

app.get('/api/admin/devices', authMiddleware, requireRole(['admin']), (req, res) => {
  const sessions = db.getAllDeviceSessions();
  return res.json({ sessions });
});

// -------------------------------------------------------------
// MANAJEMEN KELAS & WALI KELAS (SCHOOL CLASSES)
// -------------------------------------------------------------
app.get('/api/classes', optionalAuthMiddleware, async (req, res) => {
  try { await db.reloadFromGitHub().catch(() => {}); } catch (_) {}
  const classes = db.getSchoolClasses();
  return res.json({ classes });
});

app.post('/api/classes', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  try {
    const item = db.saveSchoolClass(req.body);
    emitSyncUpdate('classes', 'updated', item.id, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.status(201).json({ message: 'Data kelas berhasil disimpan.', classItem: item });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

app.post('/api/classes/:id/assign-students', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub(true).catch(() => {});
    const { studentIds } = req.body;
    const result = db.assignStudentsToClass(req.params.id, Array.isArray(studentIds) ? studentIds : []);
    if (!result.success) {
      return res.status(404).json({ error: result.error || 'Kelas tidak ditemukan.' });
    }
    emitSyncUpdate('classes', 'updated', req.params.id, req.deviceId);
    emitSyncUpdate('users', 'updated', undefined, req.deviceId);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({
      message: `${result.updatedCount} siswa berhasil dimasukkan ke kelas ${result.classItem?.name}.`,
      classItem: result.classItem,
      updatedCount: result.updatedCount,
    });
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }
});

app.delete('/api/classes/:id', authMiddleware, requireRole(['admin', 'administrasi', 'tata_usaha', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteSchoolClass(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Kelas tidak ditemukan.' });
  emitSyncUpdate('classes', 'deleted', req.params.id, req.deviceId);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ message: 'Kelas berhasil dihapus permanen.' });
});

// -------------------------------------------------------------
// RIWAYAT AKTIVITAS SEKOLAH (AUDIT LOGS)
// -------------------------------------------------------------
app.get('/api/admin/activity-logs', authMiddleware, requireRole(['admin', 'administrasi', 'osis', 'support', 'tata_usaha', 'kepala_sekolah']), (req, res) => {
  const logs = db.getActivityLogs();
  return res.json({ logs });
});

// -------------------------------------------------------------
// TAMVESTA MUSIC: KATALOG BERLISENSI, SPOTIFY / ITUNES PREVIEW & LIBRARY
// -------------------------------------------------------------
app.get('/api/music/audio/:id', (req, res) => {
  const wav = generateCuratedTrackWav(req.params.id);
  if (!wav) {
    return res.status(410).json({ error: 'Audio sintesis telah dinonaktifkan; seluruh katalog menggunakan rekaman musik asli dunia.' });
  }
  const total = wav.length;
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(String(range).trim());
    if (match) {
      const start = Math.min(total - 1, Math.max(0, parseInt(match[1], 10)));
      const requestedEnd = match[2] ? parseInt(match[2], 10) : Math.min(total - 1, start + 1024 * 1024 - 1);
      const end = Math.min(total - 1, Math.max(start, requestedEnd));
      const chunk = wav.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(chunk.length));
      return res.send(chunk);
    }
  }

  res.setHeader('Content-Length', String(total));
  return res.send(wav);
});

app.get('/api/music/catalog', authMiddleware, async (req, res) => {
  const query = String(req.query.q || '');
  const genre = String(req.query.genre || '');
  const result = await searchLicensedMusicCatalog({ query, genre });
  return res.json(result);
});

app.get('/api/music/library', authMiddleware, (req: AuthenticatedRequest, res) => {
  return res.json(db.getMusicLibrary(req.user!.id));
});

app.post('/api/music/favorites', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { track } = req.body;
  if (!track || !track.id) {
    return res.status(400).json({ error: 'Data lagu tidak lengkap.' });
  }
  const lib = db.toggleFavoriteMusic(req.user!.id, track);
  try { await db.saveAsync(); } catch (_) {}
  return res.json(lib);
});

app.post('/api/music/history', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { track } = req.body;
  if (!track || !track.id) {
    return res.status(400).json({ error: 'Data lagu tidak lengkap.' });
  }
  const lib = db.recordRecentlyPlayedMusic(req.user!.id, track);
  try { await db.saveAsync(); } catch (_) {}
  return res.json(lib);
});

app.post('/api/music/playlists', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { id, name, description, coverUrl, tracks } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Nama playlist wajib diisi.' });
  }
  const playlist = db.saveMusicPlaylist(req.user!.id, {
    id,
    name: String(name),
    description,
    coverUrl,
    tracks,
  });
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json(playlist);
});

app.delete('/api/music/playlists/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const ok = db.deleteMusicPlaylist(req.user!.id, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Playlist tidak ditemukan.' });
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ message: 'Playlist berhasil dihapus.' });
});

// -------------------------------------------------------------
// NATIVE PUSH NOTIFICATION SUBSCRIPTIONS (WEB PUSH / VAPID)
// -------------------------------------------------------------
app.get('/api/push/vapid-public-key', (_req, res) => {
  return res.json({ publicKey: db.getVapidPublicKey() });
});

app.post('/api/push/subscribe', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { subscription } = req.body;
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ error: 'Objek Web Push subscription tidak valid.' });
  }
  const record = db.savePushSubscription({
    userId: req.user!.id,
    role: req.user!.role,
    endpoint: subscription.endpoint,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
    userAgent: req.headers['user-agent'],
  });
  try { await db.saveAsync(); } catch (_) {}
  return res.status(201).json({ success: true, subscriptionId: record.id });
});

app.post('/api/push/unsubscribe', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const { endpoint } = req.body;
  if (!endpoint) return res.status(400).json({ error: 'Endpoint wajib dikirimkan.' });
  db.removePushSubscription(endpoint, req.user!.id);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ success: true });
});

app.post('/api/push/test', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const notif = db.createNotification({
    title: '🔔 Tes Notifikasi Native TAMVESTA',
    message: `Push Notification aktif untuk ${req.user!.name} (@${req.user!.username}). Notifikasi sistem berjalan normal.`,
    type: 'system',
    isImportant: true,
    targetUserId: req.user!.id,
  });
  emitSyncUpdate('notifications', 'created', notif.id, req.deviceId);
  try { await db.saveAsync(); } catch (_) {}
  return res.json({ success: true, notification: notif });
});

// -------------------------------------------------------------
// MULTIPLAYER GAME ENDPOINTS: WHO'S THE SPY & MAFIA
// -------------------------------------------------------------

// Helper untuk mengamankan data rahasia permainan Who's the Spy dan Mafia
// Memastikan hanya pemain bersangkutan yang melihat peran dan kata rahasianya sendiri
function sanitizeRoomForPlayer(room: any, userId?: string, username?: string): any {
  if (!room || room.status !== 'playing' || room.phase === 'ended') {
    return room;
  }
  const cleanU = (username || '').toLowerCase();
  const cloned = JSON.parse(JSON.stringify(room));

  if (cloned.gameType === 'spy') {
    // Sembunyikan kata rahasia seluruh room selama permainan berjalan
    if (cloned.phase !== 'ended') {
      delete cloned.civilianWord;
      delete cloned.spyWord;
    }
    // Setiap pemain hanya melihat peran dan kata rahasianya sendiri
    if (Array.isArray(cloned.players)) {
      cloned.players = cloned.players.map((p: any) => {
        const isMe = (userId && p.userId === userId) || (cleanU && p.username?.toLowerCase() === cleanU);
        if (isMe) return p;
        if (!p.isAlive && (cloned.phase === 'vote_result' || cloned.phase === 'spy_guess')) {
          return p;
        }
        return {
          ...p,
          role: undefined,
          secretWord: undefined,
        };
      });
    }
  } else if (cloned.gameType === 'mafia') {
    const me = cloned.players?.find((p: any) => (userId && p.userId === userId) || (cleanU && p.username?.toLowerCase() === cleanU));
    const myRole = me?.role;

    if (Array.isArray(cloned.players)) {
      cloned.players = cloned.players.map((p: any) => {
        const isMe = (userId && p.userId === userId) || (cleanU && p.username?.toLowerCase() === cleanU);
        if (isMe) return p;
        if (myRole === 'mafia' && p.role === 'mafia') return p;
        if (!p.isAlive && cloned.phase === 'vote_result') return p;
        return {
          ...p,
          role: undefined,
        };
      });
    }

    if (cloned.nightActions) {
      if (myRole !== 'detective' && cloned.nightActions.detectiveResult) {
        cloned.nightActions.detectiveResult = null;
      }
      if (myRole !== 'mafia' && cloned.phase === 'night' && cloned.nightActions.mafiaVotes) {
        cloned.nightActions.mafiaVotes = {};
      }
    }
  }

  return cloned;
}

// Helper untuk mengekstrak pengguna game dari token atau fallback body
function getGameUser(req: AuthenticatedRequest): any {
  if (req.user) return req.user;
  const b = req.body || {};
  if (b.user && (b.user.id || b.user.username)) return b.user;
  if (b.userId || b.userUsername) {
    return {
      id: b.userId || `user_${Date.now()}`,
      name: b.userName || b.userUsername || 'Pemain',
      username: b.userUsername || 'pemain',
      role: b.userRole || 'siswa',
      kelas: b.userKelas || 'Tamansiswa',
      avatarUrl: b.userAvatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(b.userName || 'Pemain')}`,
    };
  }
  return null;
}

// Ambil semua daftar room yang sedang aktif/menunggu
app.get('/api/games/rooms', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
    const rooms = db.getGameRooms();
    const user = getGameUser(req);
    const sanitizedRooms = rooms.map((r: any) => sanitizeRoomForPlayer(r, user?.id, user?.username));
    return res.json({ rooms: sanitizedRooms });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Buat room baru
app.post('/api/games/rooms', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
    const { gameType, spySettings, mafiaSettings } = req.body;
    if (gameType !== 'spy' && gameType !== 'mafia') {
      return res.status(400).json({ error: 'Jenis permainan tidak valid.' });
    }
    const user = getGameUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Pengguna wajib login untuk membuat room.' });
    }
    const room = createGameRoom(user, gameType, spySettings, mafiaSettings);
    db.saveGameRoom(room);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.status(201).json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Gagal membuat room permainan.' });
  }
});

// Ambil status room berdasarkan kode room
app.get('/api/games/rooms/:code', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) {
    try {
      await db.reloadFromGitHub().catch(() => {});
      room = db.getGameRoomByCode(req.params.code);
    } catch (_) {}
  }
  if (!room) {
    return res.status(404).json({ error: 'Room permainan tidak ditemukan. Periksa kode room kembali.' });
  }
  const user = getGameUser(req);
  return res.json({ room: sanitizeRoomForPlayer(room, user?.id, user?.username) });
});

// Bergabung atau Reconnect ke Room
app.post('/api/games/rooms/:code/join', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) {
    try {
      await db.reloadFromGitHub().catch(() => {});
      room = db.getGameRoomByCode(req.params.code);
    } catch (_) {}
  }
  if (!room) {
    return res.status(404).json({ error: 'Room permainan tidak ditemukan atau kode salah.' });
  }
  if (room.status === 'ended') {
    return res.status(400).json({ error: 'Room permainan ini sudah selesai / ditutup.' });
  }
  const user = getGameUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Pengguna wajib login untuk bergabung ke room.' });
  }
  const result = joinOrReconnectRoom(room, user);
  db.saveGameRoom(result.room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(result.room, user.id, user.username), player: result.player });
});

// Toggle Status Siap Pemain
app.post('/api/games/rooms/:code/ready', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });

  const cleanU = (user.username || '').toLowerCase();
  const player = room.players.find((p: any) => p.userId === user.id || (p.username && p.username.toLowerCase() === cleanU));
  if (!player) return res.status(403).json({ error: 'Anda belum bergabung dalam room ini.' });

  player.isReady = !player.isReady;
  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Update Pengaturan Room (Hanya Host)
app.post('/api/games/rooms/:code/settings', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  if (room.hostId !== user.id && (room.hostUsername || '').toLowerCase() !== cleanU) {
    return res.status(403).json({ error: 'Hanya host yang dapat mengubah pengaturan room.' });
  }

  const { spySettings, mafiaSettings } = req.body;
  if (spySettings) room.spySettings = { ...room.spySettings, ...spySettings };
  if (mafiaSettings) room.mafiaSettings = { ...room.mafiaSettings, ...mafiaSettings };

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Tambah Pemain Bot (Simulasi) ke Room (Hanya Host)
app.post('/api/games/rooms/:code/bot', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  if (room.hostId !== user.id && (room.hostUsername || '').toLowerCase() !== cleanU) {
    return res.status(403).json({ error: 'Hanya host yang dapat menambah bot simulasi.' });
  }

  const botCount = room.players.filter((p: any) => (p.username || '').startsWith('bot_')).length + 1;
  const botId = `bot_${Date.now()}_${botCount}`;
  const botPlayer = {
    id: botId,
    userId: botId,
    username: `bot_siswa_${botCount}`,
    name: `Siswa Simulasi ${botCount}`,
    kelas: 'Tamansiswa',
    avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=Bot${botCount}`,
    isHost: false,
    isReady: true,
    isAlive: true,
    isSpectator: false,
    joinedAt: Date.now(),
    lastSeenAt: Date.now(),
  };

  room.players.push(botPlayer);
  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Hapus Bot Simulasi Terakhir dari Room (Hanya Host)
app.delete('/api/games/rooms/:code/bot', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  if (room.hostId !== user.id && (room.hostUsername || '').toLowerCase() !== cleanU) {
    return res.status(403).json({ error: 'Hanya host yang dapat menghapus bot simulasi.' });
  }

  const bots = room.players.filter((p: any) => (p.username || '').startsWith('bot_'));
  if (bots.length > 0) {
    const lastBot = bots[bots.length - 1];
    room.players = room.players.filter((p: any) => p.id !== lastBot.id);
    db.saveGameRoom(room);
    try {
      await db.saveAsync();
    } catch (_) {}
  }
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Mulai Permainan (Hanya Host)
app.post('/api/games/rooms/:code/start', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  if (room.hostId !== user.id && (room.hostUsername || '').toLowerCase() !== cleanU) {
    return res.status(403).json({ error: 'Hanya host yang dapat memulai permainan.' });
  }

  try {
    let startedRoom: any;
    if (room.gameType === 'spy') {
      startedRoom = startSpyGame(room);
    } else {
      startedRoom = startMafiaGame(room);
    }
    db.saveGameRoom(startedRoom);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ room: sanitizeRoomForPlayer(startedRoom, user.id, user.username) });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// Pergantian Fase / Evaluasi Otomatis
app.post('/api/games/rooms/:code/next-phase', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  const { targetPhase } = req.body;
  const now = Date.now();

  if (room.gameType === 'spy') {
    if (targetPhase === 'clues') {
      room.phase = 'clues';
      room.activeCluePlayerIndex = 0;
      room.phaseDurationSeconds = room.spySettings.clueDuration || 30;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    } else if (targetPhase === 'next_clue') {
      const alivePlayers = room.players.filter((p: any) => p.isAlive && !p.isSpectator);
      const nextIdx = (room.activeCluePlayerIndex || 0) + 1;
      if (nextIdx < alivePlayers.length) {
        room.activeCluePlayerIndex = nextIdx;
        room.phaseDurationSeconds = room.spySettings.clueDuration || 30;
        room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
      } else {
        room.phase = 'discussion';
        room.phaseDurationSeconds = room.spySettings.discussionDuration || 60;
        room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
      }
    } else if (targetPhase === 'discussion') {
      room.phase = 'discussion';
      room.phaseDurationSeconds = room.spySettings.discussionDuration || 60;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    } else if (targetPhase === 'voting') {
      room.phase = 'voting';
      room.votes = {};
      room.phaseDurationSeconds = room.spySettings.votingDuration || 30;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    } else if (targetPhase === 'evaluate_vote') {
      const evaluated = evaluateSpyVoting(room);
      db.saveGameRoom(evaluated);
      try {
        await db.saveAsync();
      } catch (_) {}
      return res.json({ room: sanitizeRoomForPlayer(evaluated, user?.id, user?.username) });
    } else if (targetPhase === 'next_round') {
      room.round = (room.round || 1) + 1;
      room.phase = 'clues';
      room.activeCluePlayerIndex = 0;
      room.votes = {};
      room.phaseDurationSeconds = room.spySettings.clueDuration || 30;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    }
  } else if (room.gameType === 'mafia') {
    if (targetPhase === 'night') {
      room.phase = 'night';
      room.nightActions = { mafiaVotes: {}, doctorTargetId: null, detectiveTargetId: null, detectiveResult: null };
      room.nightVictimId = null;
      room.savedByDoctor = false;
      room.phaseDurationSeconds = room.mafiaSettings.nightDuration || 30;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    } else if (targetPhase === 'evaluate_night') {
      const evaluated = evaluateMafiaNight(room);
      db.saveGameRoom(evaluated);
      try {
        await db.saveAsync();
      } catch (_) {}
      return res.json({ room: sanitizeRoomForPlayer(evaluated, user?.id, user?.username) });
    } else if (targetPhase === 'discussion') {
      room.phase = 'discussion';
      room.phaseDurationSeconds = room.mafiaSettings.discussionDuration || 60;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    } else if (targetPhase === 'voting') {
      room.phase = 'voting';
      room.votes = {};
      room.phaseDurationSeconds = room.mafiaSettings.votingDuration || 30;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    } else if (targetPhase === 'evaluate_vote') {
      const evaluated = evaluateMafiaVoting(room);
      db.saveGameRoom(evaluated);
      try {
        await db.saveAsync();
      } catch (_) {}
      return res.json({ room: sanitizeRoomForPlayer(evaluated, user?.id, user?.username) });
    } else if (targetPhase === 'next_round') {
      room.round = (room.round || 1) + 1;
      room.phase = 'night';
      room.nightActions = { mafiaVotes: {}, doctorTargetId: null, detectiveTargetId: null, detectiveResult: null };
      room.nightVictimId = null;
      room.savedByDoctor = false;
      room.phaseDurationSeconds = room.mafiaSettings.nightDuration || 30;
      room.phaseEndTime = now + room.phaseDurationSeconds * 1000;
    }
  }

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user?.id, user?.username) });
});

// Memberikan Suara Voting (Spy & Mafia)
app.post('/api/games/rooms/:code/vote', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  const voter = room.players.find((p: any) => p.userId === user.id || (p.username && p.username.toLowerCase() === cleanU));
  if (!voter || !voter.isAlive || voter.isSpectator) {
    return res.status(403).json({ error: 'Hanya pemain aktif yang masih hidup yang dapat memberikan suara.' });
  }

  const { targetPlayerId } = req.body;
  if (!room.votes) room.votes = {};
  room.votes[voter.id] = targetPlayerId;
  voter.voteTargetId = targetPlayerId;

  const alivePlayers = room.players.filter((p: any) => p.isAlive && !p.isSpectator);
  const allVoted = alivePlayers.length > 0 && alivePlayers.every((p: any) => Boolean(room.votes[p.id]));

  if (allVoted) {
    let evaluated: any;
    if (room.gameType === 'spy') {
      evaluated = evaluateSpyVoting(room);
    } else {
      evaluated = evaluateMafiaVoting(room);
    }
    db.saveGameRoom(evaluated);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ room: sanitizeRoomForPlayer(evaluated, user.id, user.username) });
  }

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Imposter Tebak Kata (Who's the Spy)
app.post('/api/games/rooms/:code/spy-guess', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  const { guess } = req.body;
  const cleanGuess = (guess || '').trim().toLowerCase();
  const actualWord = (room.civilianWord || '').trim().toLowerCase();

  const isCorrect = cleanGuess === actualWord || (cleanGuess.length >= 4 && actualWord.includes(cleanGuess));

  room.spyGuessResult = {
    guess,
    isCorrect,
    spyName: user?.name || 'Imposter',
  };
  room.status = 'ended';
  room.phase = 'ended';

  if (isCorrect) {
    room.winner = 'spies';
    room.winReason = `Tebakan Imposter Benar! Imposter (${user?.name || 'Imposter'}) berhasil menebak kata pemain biasa: "${room.civilianWord}"!`;
  } else {
    room.winner = 'civilians';
    room.winReason = `Tebakan Imposter Salah ("${guess}"). Kata sebenarnya adalah "${room.civilianWord}". Kemenangan mutlak untuk Pemain Biasa!`;
  }

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user?.id, user?.username) });
});

// Aksi Malam Mafia (Mafia, Dokter, Detektif)
app.post('/api/games/rooms/:code/night-action', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  const player = room.players.find((p: any) => p.userId === user.id || (p.username && p.username.toLowerCase() === cleanU));
  if (!player || !player.isAlive || player.isSpectator) {
    return res.status(403).json({ error: 'Hanya peran aktif yang dapat melakukan aksi malam.' });
  }

  const { actionType, targetPlayerId } = req.body;
  if (!room.nightActions) room.nightActions = {};

  if (actionType === 'mafia_kill') {
    if (player.role !== 'mafia') return res.status(403).json({ error: 'Hanya Mafia yang dapat memilih target eliminasi.' });
    if (!room.nightActions.mafiaVotes) room.nightActions.mafiaVotes = {};
    room.nightActions.mafiaVotes[player.id] = targetPlayerId;
    player.nightTargetId = targetPlayerId;
  } else if (actionType === 'doctor_heal') {
    if (player.role !== 'doctor') return res.status(403).json({ error: 'Hanya Dokter yang dapat memilih pasien untuk dilindungi.' });
    room.nightActions.doctorTargetId = targetPlayerId;
    player.nightTargetId = targetPlayerId;
  } else if (actionType === 'detective_inspect') {
    if (player.role !== 'detective') return res.status(403).json({ error: 'Hanya Detektif yang dapat memeriksa pemain.' });
    room.nightActions.detectiveTargetId = targetPlayerId;
    player.nightTargetId = targetPlayerId;
    const targetP = room.players.find((p: any) => p.id === targetPlayerId);
    if (targetP) {
      room.nightActions.detectiveResult = {
        targetId: targetP.id,
        targetName: targetP.name,
        isMafia: targetP.role === 'mafia',
      };
    }
  }

  const aliveMafia = room.players.filter((p: any) => p.isAlive && p.role === 'mafia');
  const aliveDoctor = room.players.filter((p: any) => p.isAlive && p.role === 'doctor');
  const aliveDetective = room.players.filter((p: any) => p.isAlive && p.role === 'detective');

  const mafiaDone = aliveMafia.length === 0 || aliveMafia.every((m: any) => Boolean(room.nightActions?.mafiaVotes?.[m.id]));
  const doctorDone = aliveDoctor.length === 0 || Boolean(room.nightActions?.doctorTargetId);
  const detectiveDone = aliveDetective.length === 0 || Boolean(room.nightActions?.detectiveTargetId);

  if (mafiaDone && doctorDone && detectiveDone) {
    const evaluated = evaluateMafiaNight(room);
    db.saveGameRoom(evaluated);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ room: sanitizeRoomForPlayer(evaluated, user.id, user.username) });
  }

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Kirim Pesan Chat Room
app.post('/api/games/rooms/:code/chat', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login untuk mengirim chat.' });

  const { text } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: 'Pesan chat tidak boleh kosong.' });

  const now = Date.now();
  const newMsg = {
    id: `msg_${now}_${Math.random().toString(36).substring(2, 6)}`,
    senderId: user.id,
    senderName: user.name,
    senderUsername: user.username,
    text: text.trim(),
    timestamp: now,
    isSystem: false,
  };

  if (!room.chatMessages) room.chatMessages = [];
  room.chatMessages.push(newMsg);
  if (room.chatMessages.length > 60) {
    room.chatMessages = room.chatMessages.slice(-60);
  }

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username), message: newMsg });
});

// Mulai Ulang Permainan (Restart Room ke Lobby)
app.post('/api/games/rooms/:code/restart', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const user = getGameUser(req);
  if (!user) return res.status(401).json({ error: 'Pengguna wajib login.' });
  const cleanU = (user.username || '').toLowerCase();

  if (room.hostId !== user.id && (room.hostUsername || '').toLowerCase() !== cleanU) {
    return res.status(403).json({ error: 'Hanya host yang dapat me-restart room permainan.' });
  }

  const now = Date.now();
  room.status = 'waiting';
  room.phase = 'lobby';
  room.round = 1;
  room.winner = null;
  room.winReason = undefined;
  room.civilianWord = undefined;
  room.spyWord = undefined;
  room.spyGuessResult = null;
  room.nightActions = undefined;
  room.nightVictimId = null;
  room.savedByDoctor = false;
  room.lastEliminatedPlayerId = null;
  room.votes = {};
  room.voteTally = {};

  room.players = room.players.map((p: any) => ({
    ...p,
    isReady: false,
    isAlive: true,
    isSpectator: false,
    role: undefined,
    secretWord: undefined,
    voteTargetId: null,
    nightTargetId: null,
    eliminatedAtRound: undefined,
    eliminationReason: undefined,
  }));

  if (!room.chatMessages) room.chatMessages = [];
  room.chatMessages.push({
    id: `msg_restart_${now}`,
    senderId: 'system',
    senderName: 'Sistem TAMVESTA',
    senderUsername: 'system',
    text: 'Permainan telah di-restart! Silakan klik Siap untuk memulai putaran baru.',
    timestamp: now,
    isSystem: true,
  });

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// Tinggalkan Room
app.post('/api/games/rooms/:code/leave', optionalAuthMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    await db.reloadFromGitHub().catch(() => {});
  } catch (_) {}
  let room = db.getGameRoomByCode(req.params.code);
  if (!room) return res.json({ message: 'Room tidak ada.' });

  const user = getGameUser(req);
  if (!user) return res.json({ message: 'Room tidak ada.' });
  const cleanU = (user.username || '').toLowerCase();

  room.players = room.players.filter((p: any) => p.userId !== user.id && (p.username || '').toLowerCase() !== cleanU);

  if (room.players.length === 0) {
    db.deleteGameRoom(room.code);
    try {
      await db.saveAsync();
    } catch (_) {}
    return res.json({ message: 'Room dihapus karena semua pemain keluar.' });
  }

  // Jika host keluar, alihkan host ke pemain pertama yang tersisa
  if (room.hostId === user.id || (room.hostUsername || '').toLowerCase() === cleanU) {
    room.players[0].isHost = true;
    room.hostId = room.players[0].userId;
    room.hostUsername = room.players[0].username;
  }

  const now = Date.now();
  if (!room.chatMessages) room.chatMessages = [];
  room.chatMessages.push({
    id: `msg_leave_${now}`,
    senderId: 'system',
    senderName: 'Sistem TAMVESTA',
    senderUsername: 'system',
    text: `${user.name} meninggalkan room permainan.`,
    timestamp: now,
    isSystem: true,
  });

  db.saveGameRoom(room);
  try {
    await db.saveAsync();
  } catch (_) {}
  return res.json({ room: sanitizeRoomForPlayer(room, user.id, user.username) });
});

// =============================================================
// DIRECT MESSAGES (DM) API
// =============================================================

app.get('/api/dm/conversations', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const list = db.getDMConversations(req.user!.id);
    return res.json({ conversations: list });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/dm/messages/:partnerId', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const { partnerId } = req.params;
    const messages = db.getDirectMessages(req.user!.id, partnerId);
    db.markMessagesAsRead(partnerId, req.user!.id);
    return res.json({ messages });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/dm/messages', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const {
      recipientId,
      recipientName,
      recipientUsername,
      recipientAvatar,
      text,
      mediaType,
      mediaUrl,
      audioDuration,
      replyToMessage,
      replyToStory,
      forwardedFrom,
    } = req.body;

    if (!recipientId) {
      return res.status(400).json({ error: 'recipientId wajib diisi.' });
    }

    const message = db.sendDirectMessage({
      senderId: req.user!.id,
      senderName: req.user!.name,
      senderUsername: req.user!.username,
      senderAvatar: req.user!.avatarUrl,
      recipientId,
      recipientName: recipientName || 'Pengguna',
      recipientUsername: recipientUsername || '',
      recipientAvatar,
      text,
      mediaType,
      mediaUrl,
      audioDuration,
      replyToMessage,
      replyToStory,
      forwardedFrom,
    });

    return res.json({ message });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/dm/messages/:id/react', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { emoji } = req.body;
    if (!emoji) return res.status(400).json({ error: 'Emoji wajib diisi.' });
    const updated = db.reactToDirectMessage(id, emoji, req.user!.id);
    if (!updated) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
    return res.json({ message: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/dm/messages/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user!.role === 'admin';
    const ok = db.deleteDirectMessage(id, req.user!.id, isAdmin);
    if (!ok) return res.status(404).json({ error: 'Pesan tidak ditemukan atau tidak dapat dihapus.' });
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================
// CATATAN (NOTES) - KEDALUWARSA OTOMATIS 24 JAM
// =============================================================

app.get('/api/notes/active', optionalAuthMiddleware, (_req, res) => {
  try {
    const notes = db.getActiveNotes();
    return res.json({ notes });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/notes', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Isi catatan tidak boleh kosong.' });
    }
    const note = db.createOrUpdateNote({
      userId: req.user!.id,
      userName: req.user!.name,
      userUsername: req.user!.username,
      userAvatar: req.user!.avatarUrl,
      userKelas: req.user!.kelas,
      text,
    });
    return res.json({ note });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/notes', authMiddleware, (req: AuthenticatedRequest, res) => {
  try {
    const ok = db.deleteStudentNote(req.user!.id);
    return res.json({ success: ok });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================
// LOST AND FOUND (BARANG HILANG & DITEMUKAN)
// =============================================================

app.get('/api/lost-found', optionalAuthMiddleware, async (req, res) => {
  try {
    try { await db.reloadFromGitHub(); } catch (_) {}
    const { type, status } = req.query;
    const items = db.getLostFoundItems({
      type: type as any,
      status: status as string,
    });
    return res.json({ items });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/lost-found', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { type, itemName, category, photoUrl, description, location, dateTime, storageStatus, additionalNotes } = req.body;
    if (!itemName || !description || !location) {
      return res.status(400).json({ error: 'Nama barang, deskripsi, dan lokasi wajib diisi.' });
    }
    const item = db.createLostFoundItem({
      type,
      reporterId: req.user!.id,
      reporterName: req.user!.name,
      reporterUsername: req.user!.username,
      reporterKelas: req.user!.kelas,
      itemName,
      category,
      photoUrl,
      description,
      location,
      dateTime,
      storageStatus,
      additionalNotes,
    });
    emitSyncUpdate('lost_found', 'created', item.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/lost-found/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const item = db.updateLostFoundItem(id, req.body);
    if (!item) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    emitSyncUpdate('lost_found', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/lost-found/:id', authMiddleware, requireRole(['admin', 'satpam', 'tata_usaha']), async (req: AuthenticatedRequest, res) => {
  try {
    const ok = db.deleteLostFoundItem(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Data barang tidak ditemukan.' });
    emitSyncUpdate('lost_found', 'deleted', req.params.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ message: 'Data barang berhasil dihapus permanen.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/lost-found/:id/claim', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { reason, identifyingFeatures, additionalInfo } = req.body;
    if (!reason || !identifyingFeatures) {
      return res.status(400).json({ error: 'Alasan klaim dan ciri-ciri khusus wajib diisi.' });
    }
    const item = db.claimLostFoundItem(id, {
      claimantId: req.user!.id,
      claimantName: req.user!.name,
      claimantUsername: req.user!.username,
      claimantKelas: req.user!.kelas,
      reason,
      identifyingFeatures,
      additionalInfo,
    });
    if (!item) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
    emitSyncUpdate('lost_found', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/lost-found/:id/claims/:claimId', authMiddleware, requireRole(['satpam', 'admin', 'guru', 'tata_usaha']), async (req: AuthenticatedRequest, res) => {
  try {
    const { id, claimId } = req.params;
    const { status, satpamNotes, officerNotes } = req.body;
    const item = db.updateLostFoundClaim(id, claimId, {
      status,
      satpamNotes: satpamNotes || officerNotes,
      officerNotes: officerNotes || satpamNotes,
      verifiedBy: req.user!.name,
    });
    if (!item) return res.status(404).json({ error: 'Klaim atau barang tidak ditemukan.' });
    emitSyncUpdate('lost_found', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ item });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================
// PERIZINAN TEMPAT DAN KEGIATAN
// =============================================================

app.get('/api/activity-permissions', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    try { await db.reloadFromGitHub(); } catch (_) {}
    const isOfficer = ['satpam', 'kepala_sekolah', 'admin', 'guru'].includes(req.user!.role);
    const filterId = isOfficer ? undefined : req.user!.id;
    const permissions = db.getActivityPermissions(filterId);
    return res.json({ permissions });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/activity-permissions', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      organizationOrClass,
      activityName,
      purpose,
      requestedLocation,
      activityDate,
      startTime,
      endTime,
      participantCount,
      supervisorTeacher,
      additionalNotes,
    } = req.body;

    if (!organizationOrClass || !activityName || !requestedLocation || !activityDate) {
      return res.status(400).json({ error: 'Organisasi, nama kegiatan, lokasi, dan tanggal wajib diisi.' });
    }

    const perm = db.createActivityPermission({
      applicantId: req.user!.id,
      applicantName: req.user!.name,
      applicantUsername: req.user!.username,
      applicantKelas: req.user!.kelas,
      organizationOrClass,
      activityName,
      purpose,
      requestedLocation,
      activityDate,
      startTime,
      endTime,
      participantCount: Number(participantCount) || 1,
      supervisorTeacher,
      additionalNotes,
    });

    emitSyncUpdate('permissions', 'created', perm.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ permission: perm });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/activity-permissions/:id/satpam-review', authMiddleware, requireRole(['satpam', 'admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { safetyChecked, facilityAvailable, notes } = req.body;
    const perm = db.reviewActivityPermissionSatpam(id, {
      reviewedBy: req.user!.name,
      safetyChecked: !!safetyChecked,
      facilityAvailable: !!facilityAvailable,
      notes,
    });
    if (!perm) return res.status(404).json({ error: 'Perizinan tidak ditemukan.' });
    emitSyncUpdate('permissions', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ permission: perm });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/activity-permissions/:id/principal-decision', authMiddleware, requireRole(['kepala_sekolah', 'admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { approved, isRevision, revisionNote, rejectionReason } = req.body;
    const perm = db.decideActivityPermissionPrincipal(id, {
      decidedBy: req.user!.name,
      approved: !!approved,
      isRevision: !!isRevision,
      revisionNote,
      rejectionReason,
    });
    if (!perm) return res.status(404).json({ error: 'Perizinan tidak ditemukan.' });
    emitSyncUpdate('permissions', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ permission: perm });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/activity-permissions/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const perm = db.updateActivityPermission(id, req.body);
    if (!perm) return res.status(404).json({ error: 'Perizinan tidak ditemukan.' });
    emitSyncUpdate('permissions', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ permission: perm });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/activity-permissions/:id', authMiddleware, requireRole(['admin', 'kepala_sekolah']), async (req: AuthenticatedRequest, res) => {
  try {
    const ok = db.deleteActivityPermission(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Perizinan tidak ditemukan.' });
    emitSyncUpdate('permissions', 'deleted', req.params.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ message: 'Permohonan izin berhasil dihapus permanen.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// =============================================================
// LAPORAN APLIKASI TAMVESTA
// =============================================================

app.get('/api/app-reports', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    try { await db.reloadFromGitHub(); } catch (_) {}
    const role = req.user!.role;
    let targetHandler: 'administrasi' | 'support' | undefined;
    let reporterId: string | undefined;

    if (role === 'siswa') {
      reporterId = req.user!.id;
    } else if (role === 'tata_usaha') {
      targetHandler = 'administrasi';
    } else if (role === 'support') {
      targetHandler = 'support';
    }

    const reports = db.getAppReports(reporterId, targetHandler);
    return res.json({ reports });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/app-reports', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { reportType, title, description, screenshotUrl, incidentTime, additionalNotes, targetHandler } = req.body;
    if (!title || !description) {
      return res.status(400).json({ error: 'Judul dan penjelasan laporan wajib diisi.' });
    }

    const report = db.createAppReport({
      reporterId: req.user!.id,
      reporterName: req.user!.name,
      reporterUsername: req.user!.username,
      reporterKelas: req.user!.kelas,
      reportType,
      title,
      description,
      screenshotUrl,
      incidentTime,
      additionalNotes,
      targetHandler: targetHandler || (reportType === 'error_bug' || reportType === 'tidak_bisa_login' ? 'support' : 'administrasi'),
    });

    emitSyncUpdate('app_reports', 'created', report.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ report });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/app-reports/:id/admin-response', authMiddleware, requireRole(['tata_usaha', 'admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { message, newStatus } = req.body;
    if (!message) return res.status(400).json({ error: 'Tanggapan wajib diisi.' });
    const rep = db.respondAppReportAdmin(id, {
      respondedBy: req.user!.name,
      message,
      newStatus,
    });
    if (!rep) return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    emitSyncUpdate('app_reports', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ report: rep });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/app-reports/:id/support-response', authMiddleware, requireRole(['support', 'admin']), async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { technicalNotes, newStatus } = req.body;
    if (!technicalNotes) return res.status(400).json({ error: 'Catatan teknis wajib diisi.' });
    const rep = db.respondAppReportSupport(id, {
      respondedBy: req.user!.name,
      technicalNotes,
      newStatus,
    });
    if (!rep) return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    emitSyncUpdate('app_reports', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ report: rep });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/app-reports/:id', authMiddleware, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const rep = db.updateAppReport(id, req.body);
    if (!rep) return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    emitSyncUpdate('app_reports', 'updated', id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ report: rep });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/app-reports/:id', authMiddleware, requireRole(['admin', 'support']), async (req: AuthenticatedRequest, res) => {
  try {
    const ok = db.deleteAppReport(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Laporan tidak ditemukan.' });
    emitSyncUpdate('app_reports', 'deleted', req.params.id, req.deviceId);
    try { await db.saveAsync(); } catch (_) {}
    return res.json({ message: 'Laporan aplikasi berhasil dihapus permanen.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// VITE INTEGRATION & STATIC SERVING
// -------------------------------------------------------------
async function setupVite() {
  if (process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist'))) {
    // Production static serving
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    // Development mode with Vite middleware
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use((err: any, req: any, res: any, next: any) => {
    console.error('[TAMVESTA Error Handler]:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Terjadi kesalahan sistem internal.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[TAMVESTA] Server running securely at http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  setupVite().catch((err) => {
    console.error('[TAMVESTA] Failed to start server:', err);
  });
}

export default app;


