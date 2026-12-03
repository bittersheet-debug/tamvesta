import React from 'react';
import { Crown } from 'lucide-react';
import type { User, UserBadgeCode } from '../types/index.ts';

interface VerifiedBadgeProps {
  isVerified?: boolean;
  isDeveloper?: boolean;
  badgeType?: 'blue' | 'yellow' | 'developer' | 'green' | 'gold' | 'sa' | 'dt' | string;
  type?: 'blue' | 'yellow' | 'developer' | 'green' | 'gold' | 'sa' | 'dt' | string;
  badges?: UserBadgeCode[];
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
};

export const BADGE_META: Record<
  string,
  { name: string; abbr: string; tooltip: string }
> = {
  blue: {
    name: 'Centang Biru',
    abbr: 'Terverifikasi',
    tooltip: 'Akun Terverifikasi Resmi Perguruan Tamansiswa Batam',
  },
  sa: {
    name: 'Siswa Aktif',
    abbr: 'S.A',
    tooltip: 'Siswa Aktif (S.A) — Siswa aktif resmi yang ditetapkan Administrasi',
  },
  dt: {
    name: 'Developer Tamvesta',
    abbr: 'D.T',
    tooltip: 'Developer Tamvesta (D.T) — Pengembang & Pengelola Ekosistem TAMVESTA',
  },
  developer: {
    name: 'Developer Resmi TAMVESTA',
    abbr: 'DEV',
    tooltip: 'Akun Resmi Developer & Support TAMVESTA',
  },
  green: {
    name: 'Pendidik / Guru',
    abbr: 'GURU',
    tooltip: 'Guru & Tenaga Pendidik Resmi Tamansiswa Batam',
  },
};

export function resolveBadgeList(input?: {
  badges?: UserBadgeCode[];
  isVerified?: boolean;
  verified?: boolean;
  isDeveloper?: boolean;
  badgeType?: string;
  role?: string;
}): UserBadgeCode[] {
  if (!input) return [];
  const explicitlyRevoked = input.isVerified === false || input.verified === false;
  const set = new Set<UserBadgeCode>();
  if (Array.isArray(input.badges)) {
    for (const b of input.badges) {
      if (b === 'blue' && explicitlyRevoked) continue;
      if (b === 'blue' || b === 'sa' || b === 'dt' || b === 'developer') set.add(b);
    }
  }
  if (input.isDeveloper || input.badgeType === 'developer' || input.badgeType === 'yellow' || input.badgeType === 'gold') {
    set.add('developer');
  }
  if (input.badgeType === 'sa') set.add('sa');
  if (input.badgeType === 'dt') set.add('dt');
  if (!explicitlyRevoked && (input.isVerified || input.verified || input.badgeType === 'blue')) {
    if (!set.has('developer') && !set.has('dt')) {
      set.add('blue');
    } else if (input.role === 'osis' || input.role === 'support' || input.role === 'admin') {
      set.add('blue');
    }
  }
  return Array.from(set);
}

const SingleBadge: React.FC<{
  code: UserBadgeCode | 'green';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ code, size = 'sm' }) => {
  const iconSize = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const meta = BADGE_META[code] || BADGE_META.blue;

  if (code === 'sa') {
    return (
      <span
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black leading-none shrink-0 align-middle select-none cursor-help shadow-xs"
        title={`${meta.name} (${meta.abbr}) — ${meta.tooltip}`}
        aria-label={meta.tooltip}
      >
        <Crown className={size === 'lg' ? 'w-3.5 h-3.5 text-amber-500 fill-amber-400' : 'w-2.5 h-2.5 text-amber-500 fill-amber-400'} />
        <span>S.A</span>
      </span>
    );
  }

  if (code === 'dt') {
    return (
      <span
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700 border border-slate-300 text-[10px] font-black leading-none shrink-0 align-middle select-none cursor-help"
        title={`${meta.name} (${meta.abbr}) — ${meta.tooltip}`}
        aria-label={meta.tooltip}
      >
        <span className="px-1 py-[1px] rounded bg-slate-600 text-white text-[8px] font-black tracking-tight">APP</span>
        <span>D.T</span>
      </span>
    );
  }

  if (code === 'developer') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 align-middle select-none cursor-help"
        title={meta.tooltip}
        aria-label={meta.tooltip}
      >
        <svg viewBox="0 0 24 24" className={`${iconSize} shrink-0 drop-shadow-sm`} aria-hidden="true">
          <path
            d="M12 2L14.8 4.1L18.3 3.9L19.6 7.2L22.5 9.1L21.7 12.5L23 15.8L20.3 18.1L19.5 21.5L16 21.6L13.4 24L12 22.8L10.6 24L8 21.6L4.5 21.5L3.7 18.1L1 15.8L2.3 12.5L1.5 9.1L4.4 7.2L5.7 3.9L9.2 4.1L12 2Z"
            fill="#F59E0B"
          />
          <path
            d="M9.8 16.5L6.2 12.9L7.6 11.5L9.8 13.7L16.4 7.1L17.8 8.5L9.8 16.5Z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
    );
  }

  if (code === 'green') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 align-middle select-none cursor-help"
        title={BADGE_META.green.tooltip}
        aria-label={BADGE_META.green.tooltip}
      >
        <svg viewBox="0 0 24 24" className={`${iconSize} shrink-0 drop-shadow-xs`} aria-hidden="true">
          <circle cx="12" cy="12" r="10.5" fill="#10B981" />
          <path
            d="M9.8 16.2L6.2 12.6L7.6 11.2L9.8 13.4L16.4 6.8L17.8 8.2L9.8 16.2Z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
    );
  }

  // Default: Centang Biru Resmi
  return (
    <span
      className="inline-flex items-center justify-center shrink-0 align-middle select-none cursor-help"
      title={BADGE_META.blue.tooltip}
      aria-label={BADGE_META.blue.tooltip}
    >
      <svg viewBox="0 0 24 24" className={`${iconSize} shrink-0`} aria-hidden="true">
        <path
          d="M12 2L14.4 3.9L17.4 3.4L18.8 6.1L21.5 7.5L21 10.5L22.9 12.9L21 15.3L21.5 18.3L18.8 19.7L17.4 22.4L14.4 21.9L12 23.8L9.6 21.9L6.6 22.4L5.2 19.7L2.5 18.3L3 15.3L1.1 12.9L3 10.5L2.5 7.5L5.2 6.1L6.6 3.4L9.6 3.9L12 2Z"
          fill="#0095F6"
        />
        <path
          d="M10.1 15.9L6.8 12.6L8.2 11.2L10.1 13.1L15.9 7.3L17.3 8.7L10.1 15.9Z"
          fill="#FFFFFF"
        />
      </svg>
    </span>
  );
};

export const UserBadges: React.FC<{
  user?: Partial<User> | null;
  badges?: UserBadgeCode[];
  isVerified?: boolean;
  isDeveloper?: boolean;
  badgeType?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ user, badges, isVerified, isDeveloper, badgeType, size = 'sm', className = '' }) => {
  const list = resolveBadgeList({
    badges: badges ?? user?.badges,
    isVerified: isVerified ?? user?.isVerified,
    verified: (user as any)?.verified,
    isDeveloper: isDeveloper ?? user?.isDeveloper,
    badgeType: badgeType ?? user?.badgeType,
    role: user?.role,
  });

  if (list.length === 0) return null;

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}>
      {list.map((code) => (
        <SingleBadge key={code} code={code} size={size} />
      ))}
    </span>
  );
};

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  isVerified,
  isDeveloper,
  badgeType,
  type,
  badges,
  size = 'sm',
  className = '',
}) => {
  const effectiveType = badgeType ?? type;
  if (effectiveType === 'green' && (!badges || badges.length === 0)) {
    return (
      <span className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}>
        <SingleBadge code="green" size={size} />
      </span>
    );
  }
  const list = resolveBadgeList({ badges, isVerified, isDeveloper, badgeType: effectiveType });
  if (list.length === 0) return null;

  return (
    <span className={`inline-flex items-center gap-1 shrink-0 align-middle ${className}`}>
      {list.map((code) => (
        <SingleBadge key={code} code={code} size={size} />
      ))}
    </span>
  );
};
