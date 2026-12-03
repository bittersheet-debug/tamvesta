import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';
import type { User, UserRole } from '../types/index.ts';
import { extractClientContext } from './security.ts';

const ACCESS_TOKEN_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 jam (diperbarui otomatis via refresh token)
const REFRESH_TOKEN_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000; // 365 hari (login permanen hingga logout)

function resolveTokenSecret(): string {
  if (process.env.TAMVESTA_TOKEN_SECRET && process.env.TAMVESTA_TOKEN_SECRET.trim().length >= 16) {
    return process.env.TAMVESTA_TOKEN_SECRET.trim();
  }
  return db.getOrInitTokenSecret();
}

export interface AuthenticatedRequest extends Request {
  user?: User;
  deviceId?: string;
  sessionId?: string;
}

export interface VerifiedSession {
  userId: string;
  tokenVersion: number;
  issuedAt: number;
  jti?: string;
  sessionId?: string;
  tokenType: 'access' | 'refresh';
}

// Signed access token format: base64url(access|userId|issuedAt|tokenVersion|jti).hmacSha256Hex
export function createSessionToken(userId: string, tokenVersion: number = 0): string {
  const jti = crypto.randomBytes(8).toString('hex');
  const payload = `access|${userId}|${Date.now()}|${tokenVersion}|${jti}`;
  const encodedPayload = Buffer.from(payload).toString('base64url');
  const signature = crypto.createHmac('sha256', resolveTokenSecret()).update(encodedPayload).digest('hex');
  return `${encodedPayload}.${signature}`;
}

// Persistent refresh token format: base64url(refresh|userId|issuedAt|tokenVersion|sessionId|jti).hmacSha256Hex
export function createRefreshToken(userId: string, tokenVersion: number = 0, sessionId?: string): string {
  const jti = crypto.randomBytes(10).toString('hex');
  const cleanSess = (sessionId || '').replace(/\|/g, '');
  const payload = `refresh|${userId}|${Date.now()}|${tokenVersion}|${cleanSess}|${jti}`;
  const encodedPayload = Buffer.from(payload).toString('base64url');
  const signature = crypto.createHmac('sha256', resolveTokenSecret()).update(encodedPayload).digest('hex');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionTokenDetailed(
  token: string,
  expectedType: 'access' | 'refresh' = 'access'
): { valid: true; session: VerifiedSession } | { valid: false; reason: 'expired' | 'invalid' } {
  try {
    const partsRaw = (token || '').split('.');
    const encodedPayload = partsRaw[0];
    const signature = partsRaw[1];
    if (!encodedPayload || !signature) return { valid: false, reason: 'invalid' };

    const expectedSig = crypto.createHmac('sha256', resolveTokenSecret()).update(encodedPayload).digest('hex');
    const sigBuf = Buffer.from(signature, 'hex');
    const expBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length === 0 || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false, reason: 'invalid' };
    }

    const payload = Buffer.from(encodedPayload, 'base64url').toString('utf-8');
    let tokenType: 'access' | 'refresh' = 'access';
    let userId = '';
    let timestamp = 0;
    let tokenVersion = 0;
    let jti: string | undefined;
    let sessionId: string | undefined;

    if (payload.startsWith('access|')) {
      const parts = payload.split('|');
      tokenType = 'access';
      userId = parts[1] || '';
      timestamp = parseInt(parts[2] || '0', 10);
      tokenVersion = parseInt(parts[3] || '0', 10) || 0;
      jti = parts[4] || undefined;
    } else if (payload.startsWith('refresh|')) {
      const parts = payload.split('|');
      tokenType = 'refresh';
      userId = parts[1] || '';
      timestamp = parseInt(parts[2] || '0', 10);
      tokenVersion = parseInt(parts[3] || '0', 10) || 0;
      sessionId = parts[4] || undefined;
      jti = parts[5] || undefined;
    } else if (payload.includes('|')) {
      // Legacy format: userId|timestamp|tokenVersion|jti
      const parts = payload.split('|');
      tokenType = 'access';
      userId = parts[0] || '';
      timestamp = parseInt(parts[1] || '0', 10);
      tokenVersion = parseInt(parts[2] || '0', 10) || 0;
      jti = parts[3] || undefined;
    } else {
      const parts = payload.split(':');
      tokenType = 'access';
      userId = parts[0] || '';
      timestamp = parseInt(parts[1] || '0', 10);
    }

    if (tokenType !== expectedType) {
      return { valid: false, reason: 'invalid' };
    }
    if (!userId || !Number.isFinite(timestamp) || timestamp <= 0) {
      return { valid: false, reason: 'invalid' };
    }

    const maxAge = expectedType === 'refresh' ? REFRESH_TOKEN_MAX_AGE_MS : ACCESS_TOKEN_MAX_AGE_MS;
    if (Date.now() - timestamp > maxAge) {
      return { valid: false, reason: 'expired' };
    }

    return { valid: true, session: { userId, tokenVersion, issuedAt: timestamp, jti, sessionId, tokenType } };
  } catch {
    return { valid: false, reason: 'invalid' };
  }
}

export function verifySessionToken(token: string): VerifiedSession | null {
  const res = verifySessionTokenDetailed(token, 'access');
  return res.valid ? res.session : null;
}

export function verifyRefreshToken(token: string): VerifiedSession | null {
  const res = verifySessionTokenDetailed(token, 'refresh');
  return res.valid ? res.session : null;
}

function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  // Query parameter ?token= is restricted to SSE stream where EventSource cannot pass headers
  if (req.path === '/api/realtime/stream' || req.originalUrl.startsWith('/api/realtime/stream')) {
    const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (queryToken) return queryToken;
  }
  return null;
}

function extractDeviceId(req: Request): string | undefined {
  const hdr = req.headers['x-device-id'];
  if (typeof hdr === 'string' && hdr.trim()) return hdr.trim();
  const q = typeof req.query.deviceId === 'string' ? req.query.deviceId.trim() : '';
  return q || undefined;
}

function extractSessionId(req: Request): string | undefined {
  const hdr = req.headers['x-session-id'];
  if (typeof hdr === 'string' && hdr.trim()) return hdr.trim();
  return undefined;
}

export async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractRequestToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk kembali.', code: 'NO_TOKEN' });
  }

  await db.ensureCloudReady();

  let check = verifySessionTokenDetailed(token, 'access');
  if (!check.valid && check.reason === 'invalid') {
    // Jika secret cloud baru saja disinkronkan di container lain, muat ulang DB sekali sebelum menolak token
    await db.reloadFromGitHub(true).catch(() => {});
    check = verifySessionTokenDetailed(token, 'access');
  }

  if (!check.valid) {
    if (check.reason === 'expired') {
      return res.status(401).json({ error: 'Access token habis masa berlaku, memperbarui sesi.', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ error: 'Token sesi tidak valid atau sudah dicabut.', code: 'INVALID_TOKEN' });
  }

  const verified = check.session;

  if (db.isUserDeleted(verified.userId)) {
    return res.status(401).json({ error: 'Akun Anda telah dihapus dari sistem. Harap hubungi Administrator.', code: 'SESSION_REVOKED' });
  }

  let user = db.findUserById(verified.userId, true);
  if (!user) {
    await db.reloadFromGitHub(true).catch(() => {});
    user = db.findUserById(verified.userId, true);
  }
  if (!user || user.isDeleted || db.isUserDeleted(verified.userId)) {
    return res.status(401).json({ error: 'Pengguna tidak ditemukan atau telah dinonaktifkan.', code: 'SESSION_REVOKED' });
  }

  if (user.isLocked) {
    return res.status(423).json({
      error: `Akun Anda sedang dikunci oleh Administrator${user.lockReason ? `: ${user.lockReason}` : '.'}`,
      code: 'ACCOUNT_LOCKED',
    });
  }

  if (!user.isActive || user.registrationStatus === 'rejected') {
    return res.status(403).json({ error: 'Akun Anda dinonaktifkan. Silakan hubungi Administrator.', code: 'ACCOUNT_DISABLED' });
  }

  const liveVersion = user.tokenVersion ?? 0;
  if (liveVersion !== verified.tokenVersion) {
    return res.status(401).json({
      error: 'Sesi Anda telah dicabut karena perubahan keamanan atau logout. Silakan login kembali.',
      code: 'SESSION_REVOKED',
    });
  }

  const sessionId = extractSessionId(req);
  if (sessionId) {
    if (db.isDeviceSessionDeleted(sessionId)) {
      return res.status(401).json({
        error: 'Sesi perangkat ini telah diakhiri secara eksplisit.',
        code: 'SESSION_REVOKED',
      });
    }
    const touchStatus = db.checkAndTouchSessionActivity(sessionId, user.id);
    if (touchStatus === 'revoked') {
      return res.status(401).json({
        error: 'Sesi perangkat ini telah diakhiri.',
        code: 'SESSION_REVOKED',
      });
    }
  }

  req.user = user;
  req.deviceId = extractDeviceId(req);
  req.sessionId = sessionId;
  next();
}

export async function optionalAuthMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const token = extractRequestToken(req);
  if (!token) {
    return next();
  }

  await db.ensureCloudReady().catch(() => {});

  const verified = verifySessionToken(token);
  if (verified && !db.isUserDeleted(verified.userId)) {
    let user = db.findUserById(verified.userId, true);
    if (!user) {
      await db.reloadFromGitHub(true).catch(() => {});
      user = db.findUserById(verified.userId, true);
    }
    if (user && !user.isDeleted && !user.isLocked && user.isActive && (user.tokenVersion ?? 0) === verified.tokenVersion) {
      const sessionId = extractSessionId(req);
      if (!sessionId || !db.isDeviceSessionDeleted(sessionId)) {
        req.user = user;
        req.deviceId = extractDeviceId(req);
        req.sessionId = sessionId;
      }
    }
  }

  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Akses ditolak. Harap login terlebih dahulu.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      const ctx = extractClientContext(req);
      try {
        db.recordSuspiciousAndAudit({
          type: 'unauthorized_access',
          severity: 'high',
          userId: req.user.id,
          username: req.user.username,
          actorName: req.user.name,
          actorRole: req.user.role,
          title: 'Upaya Akses Endpoint Melebihi Hak Akses (RBAC)',
          description: `Pengguna @${req.user.username} (${req.user.role}) mencoba mengakses ${req.method} ${req.path} yang memerlukan role [${allowedRoles.join(', ')}].`,
          ipAddress: ctx.ipAddress,
          deviceInfo: ctx.deviceName,
        });
      } catch (_) {}

      return res.status(403).json({
        error: `Akses ditolak. Fitur ini memerlukan hak akses [${allowedRoles.join(', ')}].`,
      });
    }

    next();
  };
}
