import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';

const BCRYPT_ROUNDS = 12;

export const COMMON_WEAK_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  'password1234',
  'password12345',
  'tamvesta1234',
  'tamansiswa12',
  'tamansiswa123',
  'qwertyuiop12',
  'admin1234567',
  'administrator',
]);

/** Hash password using bcrypt (cost 12) */
export function hashPasswordSecure(password: string): { hash: string; salt: string } {
  const pTrim = (password || '').trim();
  const hash = bcrypt.hashSync(pTrim, BCRYPT_ROUNDS);
  return { hash, salt: 'bcrypt' };
}

/**
 * Verify password against bcrypt ($2a$/$2b$/$2y$) or legacy PBKDF2-SHA512 hashes.
 * Returns whether login succeeded and whether hash should be transparently upgraded to bcrypt.
 */
export function verifyPasswordSecure(
  password: string,
  hash?: string,
  salt?: string
): { valid: boolean; needsRehash: boolean } {
  const pTrim = (password || '').trim();
  if (!pTrim || !hash) {
    return { valid: false, needsRehash: false };
  }

  try {
    if (hash.startsWith('$2a$') || hash.startsWith('$2b$') || hash.startsWith('$2y$')) {
      const valid = bcrypt.compareSync(pTrim, hash);
      return { valid, needsRehash: false };
    }

    if (!salt) {
      return { valid: false, needsRehash: false };
    }

    let expectedHex = hash;
    let iterations = 10000;
    if (hash.startsWith('pbkdf2v2$')) {
      expectedHex = hash.slice('pbkdf2v2$'.length);
      iterations = 100000;
    }

    const derivedHex = crypto.pbkdf2Sync(pTrim, salt, iterations, 64, 'sha512').toString('hex');
    const buf1 = Buffer.from(expectedHex, 'hex');
    const buf2 = Buffer.from(derivedHex, 'hex');
    if (buf1.length > 0 && buf1.length === buf2.length && crypto.timingSafeEqual(buf1, buf2)) {
      return { valid: true, needsRehash: true };
    }
  } catch {
    return { valid: false, needsRehash: false };
  }

  return { valid: false, needsRehash: false };
}

export function validateStrongPassword(
  password: string,
  minLength: number = 12
): { valid: boolean; error?: string } {
  const p = typeof password === 'string' ? password.trim() : '';
  const effectiveMin = Math.max(12, minLength);

  if (p.length < effectiveMin) {
    return {
      valid: false,
      error: `Password minimal ${effectiveMin} karakter demi keamanan akun.`,
    };
  }
  if (p.length > 128) {
    return {
      valid: false,
      error: 'Password maksimal 128 karakter.',
    };
  }
  if (COMMON_WEAK_PASSWORDS.has(p.toLowerCase())) {
    return {
      valid: false,
      error: 'Password terlalu umum dan mudah ditebak. Gunakan kombinasi huruf besar, huruf kecil, dan angka/simbol yang unik.',
    };
  }

  const hasLower = /[a-z]/.test(p);
  const hasUpper = /[A-Z]/.test(p);
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(p);

  if (!hasLower || !hasUpper || !hasDigitOrSymbol) {
    return {
      valid: false,
      error: 'Password wajib mengombinasikan huruf besar (A-Z), huruf kecil (a-z), serta angka atau simbol.',
    };
  }

  return { valid: true };
}

export const SPECIAL_PASSWORD_CATEGORY_ROLES = new Set(['osis', 'support', 'administrasi', 'tata_usaha']);

export function isSpecialPasswordCategoryRole(role?: string): boolean {
  return SPECIAL_PASSWORD_CATEGORY_ROLES.has((role || '').trim().toLowerCase());
}

export function generateStrongPassword(length: number = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-+=';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(0, upper.length)],
    upper[crypto.randomInt(0, upper.length)],
    lower[crypto.randomInt(0, lower.length)],
    lower[crypto.randomInt(0, lower.length)],
    digits[crypto.randomInt(0, digits.length)],
    digits[crypto.randomInt(0, digits.length)],
    symbols[crypto.randomInt(0, symbols.length)],
    symbols[crypto.randomInt(0, symbols.length)],
  ];
  while (chars.length < Math.max(12, length)) {
    chars.push(all[crypto.randomInt(0, all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export const generateTemporaryPassword = generateStrongPassword;

export interface ClientContextInfo {
  ipAddress: string;
  userAgent: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  os: string;
  browser: string;
  deviceName: string;
  deviceId?: string;
}

export function extractClientContext(req: Request): ClientContextInfo {
  const xff = req.headers['x-forwarded-for'];
  const rawIp =
    (Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff.split(',')[0] : '') ||
    (typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'] : '') ||
    req.socket?.remoteAddress ||
    '127.0.0.1';
  const ipAddress = rawIp.replace(/^::ffff:/, '').trim() || '127.0.0.1';

  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
  const isTablet = /iPad|Tablet|PlayBook|Silk/i.test(ua);
  const isMobile = !isTablet && /Android|iPhone|iPod|Mobile|webOS/i.test(ua);
  const deviceType: 'mobile' | 'tablet' | 'desktop' = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';

  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS|Macintosh/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'Client/API';

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua)
    ? 'Safari'
    : /TAMVESTA|Capacitor/i.test(ua)
    ? 'TAMVESTA App'
    : ua
    ? 'HTTP Client'
    : 'Unknown Client';

  const hdrDevice = req.headers['x-device-id'];
  const deviceId = typeof hdrDevice === 'string' && hdrDevice.trim() ? hdrDevice.trim().slice(0, 128) : undefined;

  return {
    ipAddress,
    userAgent: ua.slice(0, 300),
    deviceType,
    os,
    browser,
    deviceName: `${os} (${browser})`,
    deviceId,
  };
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeObjectDeep(input: unknown, depth: number = 0): unknown {
  if (depth > 10 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return input.replace(/\0/g, '');
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeObjectDeep(item, depth + 1));
  }
  if (typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = sanitizeObjectDeep(v, depth + 1);
    }
    return clean;
  }
  return input;
}

const SQLI_NOSQLI_PATTERNS: RegExp[] = [
  /(\bunion\b\s+\ball\b\s+\bselect\b|\bunion\b\s+\bselect\b)/i,
  /(?:'|"|`)?\s*\bor\b\s+1\s*=\s*1/i,
  /(?:'|"|`)?\s*\bor\b\s+['"]?\w+['"]?\s*=\s*['"]?\w+['"]?\s*(?:--|#|\/\*)/i,
  /;\s*(?:drop|delete|truncate|alter|exec|execute)\s+(?:table|database|from)/i,
  /\b(?:sleep|benchmark|waitfor\s+delay|pg_sleep|xp_cmdshell)\s*\(/i,
  /\$(?:where|ne|gt|gte|lt|lte|regex|expr|function)\b/i,
];

export function hasInjectionSignature(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 5000) return false;
  return SQLI_NOSQLI_PATTERNS.some((re) => re.test(trimmed));
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');

  // Preserve Kemendikdasmen embedded viewer iframe functionality while denying clickjacking elsewhere
  if (!req.path.startsWith('/api/proxy/kemendikdasmen') && !req.path.startsWith('/api/kemendikdasmen-viewer')) {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  next();
}

export function createSanitizationMiddleware(
  onInjectionDetected?: (req: Request, field: string, sample: string) => void
) {
  const checkedAuthFields = ['username', 'newUsername', 'query', 'role', 'email', 'tsidNumber', 'userId', 'id'];

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeObjectDeep(req.body);

      for (const field of checkedAuthFields) {
        const val = (req.body as Record<string, unknown>)[field];
        if (hasInjectionSignature(val)) {
          onInjectionDetected?.(req, `body.${field}`, String(val).slice(0, 120));
          return res.status(400).json({
            error: 'Input mengandung karakter atau pola berbahaya yang ditolak oleh sistem keamanan TAMVESTA.',
            code: 'INVALID_INPUT_BLOCKED',
          });
        }
      }
    }

    if (req.query && typeof req.query === 'object') {
      for (const [qk, qv] of Object.entries(req.query)) {
        if (DANGEROUS_KEYS.has(qk)) continue;
        if (typeof qv === 'string' && hasInjectionSignature(qv)) {
          onInjectionDetected?.(req, `query.${qk}`, qv.slice(0, 120));
          return res.status(400).json({
            error: 'Parameter query ditolak oleh proteksi keamanan TAMVESTA.',
            code: 'INVALID_QUERY_BLOCKED',
          });
        }
      }
    }

    for (const [pk, pv] of Object.entries(req.params || {})) {
      if (hasInjectionSignature(pv)) {
        onInjectionDetected?.(req, `param.${pk}`, String(pv).slice(0, 120));
        return res.status(400).json({
          error: 'Parameter URL tidak valid.',
          code: 'INVALID_PARAM_BLOCKED',
        });
      }
    }

    next();
  };
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(opts: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
  keyGenerator?: (req: Request) => string;
  onLimitExceeded?: (req: Request, key: string) => void;
}) {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (buckets.size > 4000) {
      for (const [k, b] of buckets.entries()) {
        if (b.resetAt <= now) buckets.delete(k);
      }
    }

    const ctx = extractClientContext(req);
    const dynamicKey = opts.keyGenerator ? opts.keyGenerator(req) : ctx.ipAddress;
    const key = `${opts.keyPrefix}:${dynamicKey}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, opts.max - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(opts.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (bucket.count > opts.max) {
      const retrySec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      opts.onLimitExceeded?.(req, key);
      return res.status(429).json({
        error: opts.message || `Terlalu banyak permintaan. Silakan coba lagi dalam ${retrySec} detik.`,
        code: 'RATE_LIMITED',
        retryAfterSeconds: retrySec,
      });
    }

    next();
  };
}
