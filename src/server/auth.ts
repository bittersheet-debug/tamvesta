import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';
import type { User, UserRole } from '../types/index.ts';
import { extractClientContext } from './security.ts';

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
}

// Signed token format: base64url(userId|issuedAt|tokenVersion|jti).hmacSha256Hex
export function createSessionToken(userId: string, tokenVersion: number = 0): string {
  const jti = crypto.randomBytes(8).toString('hex');
  const payload = `${userId}|${Date.now()}|${tokenVersion}|${jti}`;
  const encodedPayload = Buffer.from(payload).toString('base64url');
  const signature = crypto.createHmac('sha256', resolveTokenSecret()).update(encodedPayload).digest('hex');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): VerifiedSession | null {
  try {
    const [encodedPayload, signature] = token.split('.');
    if (!encodedPayload || !signature) return null;

    const expectedSig = crypto.createHmac('sha256', resolveTokenSecret()).update(encodedPayload).digest('hex');
    const sigBuf = Buffer.from(signature, 'hex');
    const expBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = Buffer.from(encodedPayload, 'base64url').toString('utf-8');
    let userId = '';
    let timestamp = 0;
    let tokenVersion = 0;
    let jti: string | undefined;

    if (payload.includes('|')) {
      const parts = payload.split('|');
      userId = parts[0] || '';
      timestamp = parseInt(parts[1] || '0', 10);
      tokenVersion = parseInt(parts[2] || '0', 10) || 0;
      jti = parts[3] || undefined;
    } else {
      const parts = payload.split(':');
      userId = parts[0] || '';
      timestamp = parseInt(parts[1] || '0', 10);
    }

    if (!userId || !Number.isFinite(timestamp)) return null;

    // Maximum absolute session lifespan: 24 hours
    if (Date.now() - timestamp > 24 * 60 * 60 * 1000) {
      return null;
    }

    return { userId, tokenVersion, issuedAt: timestamp, jti };
  } catch {
    return null;
  }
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
    return res.status(401).json({ error: 'Sesi tidak valid. Harap login kembali.', code: 'NO_TOKEN' });
  }

  await db.ensureCloudReady();

  const verified = verifySessionToken(token);
  if (!verified) {
    return res.status(401).json({ error: 'Token kadaluarsa atau tidak valid.', code: 'INVALID_TOKEN' });
  }

  if (db.isUserDeleted(verified.userId)) {
    return res.status(401).json({ error: 'Akun Anda telah dihapus dari sistem. Harap hubungi Administrator.', code: 'SESSION_REVOKED' });
  }

  let user = db.findUserById(verified.userId, true);
  if (!user) {
    await db.reloadFromGitHub(true).catch(() => {});
    user = db.findUserById(verified.userId, true);
  }
  if (!user || user.isDeleted || db.isUserDeleted(verified.userId)) {
    return res.status(401).json({ error: 'Pengguna tidak ditemukan atau telah dihapus sementara.', code: 'SESSION_REVOKED' });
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
      error: 'Sesi Anda telah dicabut karena perubahan keamanan/akun. Silakan login kembali.',
      code: 'SESSION_REVOKED',
    });
  }

  const sessionId = extractSessionId(req);
  if (sessionId) {
    if (db.isDeviceSessionDeleted(sessionId)) {
      return res.status(401).json({
        error: 'Sesi perangkat ini telah diakhiri. Silakan login ulang.',
        code: 'SESSION_REVOKED',
      });
    }
    const idleCheck = db.checkAndTouchSessionActivity(sessionId, user.id);
    if (idleCheck === 'idle_expired') {
      return res.status(401).json({
        error: 'Sesi Anda telah berakhir otomatis karena tidak ada aktivitas demi keamanan akun.',
        code: 'SESSION_IDLE_TIMEOUT',
      });
    }
    if (idleCheck === 'revoked') {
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

export function optionalAuthMiddleware(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const token = extractRequestToken(req);
  if (!token) {
    return next();
  }

  const verified = verifySessionToken(token);
  if (verified && !db.isUserDeleted(verified.userId)) {
    const user = db.findUserById(verified.userId, true);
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
