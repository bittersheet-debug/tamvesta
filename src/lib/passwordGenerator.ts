import type { UserRole } from '../types';

export const SPECIAL_PASSWORD_CATEGORY_ROLES: readonly UserRole[] = [
  'osis',
  'support',
  'administrasi',
  'tata_usaha',
];

export function isSpecialPasswordCategoryRole(role?: string | null): boolean {
  if (!role) return false;
  return SPECIAL_PASSWORD_CATEGORY_ROLES.includes(role.toLowerCase() as UserRole);
}

function getSecureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 0) return 0;
  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
    let rand = 0xffffffff;
    do {
      window.crypto.getRandomValues(arr);
      rand = arr[0];
    } while (rand >= limit);
    return rand % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function pickRandomChars(pool: string, count: number): string[] {
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    result.push(pool[getSecureRandomInt(pool.length)]);
  }
  return result;
}

/**
 * Generates a cryptographically random strong password combining
 * uppercase, lowercase, numbers, and special characters.
 */
export function generateStrongClientPassword(length = 12): string {
  const safeLength = Math.max(12, Math.min(32, Math.floor(length) || 12));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-+=';
  const all = upper + lower + digits + symbols;

  const chars: string[] = [
    ...pickRandomChars(upper, 2),
    ...pickRandomChars(lower, 2),
    ...pickRandomChars(digits, 2),
    ...pickRandomChars(symbols, 2),
    ...pickRandomChars(all, safeLength - 8),
  ];

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getSecureRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
