import React from 'react';

export const LoginHeroIllustration: React.FC = () => {
  return (
    <div className="relative w-full max-w-[330px] mx-auto pt-2 pb-1 select-none pointer-events-none">
      <svg
        viewBox="0 0 360 225"
        className="w-full h-auto drop-shadow-sm"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Ilustrasi siswa Perguruan Tamansiswa Batam menggunakan aplikasi TAMVESTA"
      >
        <defs>
          <linearGradient id="heroCardGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id="phoneScreen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#E2EEFF" />
          </linearGradient>
          <linearGradient id="badgeGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1677DB" />
            <stop offset="100%" stopColor="#0E59B2" />
          </linearGradient>
        </defs>

        {/* Soft layered background hill/cloud shapes */}
        <path
          d="M25 188 C30 132, 95 104, 155 118 C190 95, 275 102, 330 165 L340 205 L20 205 Z"
          fill="url(#heroCardGlow)"
        />
        <ellipse cx="95" cy="126" rx="54" ry="28" fill="#FFFFFF" fillOpacity="0.08" />
        <ellipse cx="268" cy="118" rx="60" ry="30" fill="#FFFFFF" fillOpacity="0.09" />

        {/* Sparkle stars */}
        <path d="M56 78 L58.5 84 L64.5 86.5 L58.5 89 L56 95 L53.5 89 L47.5 86.5 L53.5 84 Z" fill="#FFFFFF" fillOpacity="0.85" />
        <path d="M236 62 L238 67 L243 69 L238 71 L236 76 L234 71 L229 69 L234 67 Z" fill="#FFFFFF" fillOpacity="0.9" />
        <circle cx="305" cy="108" r="3" fill="#BAE6FD" fillOpacity="0.85" />
        <circle cx="88" cy="60" r="2.5" fill="#FFFFFF" fillOpacity="0.7" />
        <circle cx="176" cy="40" r="2.2" fill="#E0F2FE" fillOpacity="0.7" />

        {/* Floating App Feature Tiles (QR/TSID, Keamanan, Mapel, Musik/Notif) */}
        {/* Top-left tile: TSID / QR */}
        <g transform="translate(52 104) rotate(-11)">
          <rect width="34" height="34" rx="10" fill="#FFFFFF" fillOpacity="0.96" />
          <rect x="7" y="7" width="8" height="8" rx="2" fill="#3B82F6" />
          <rect x="19" y="7" width="8" height="8" rx="2" fill="#93C5FD" />
          <rect x="7" y="19" width="8" height="8" rx="2" fill="#93C5FD" />
          <rect x="19" y="19" width="8" height="8" rx="2" fill="#1D4ED8" />
        </g>

        {/* Upper-mid-left tile: Akademik / Tablet */}
        <g transform="translate(106 34) rotate(-14)">
          <rect width="46" height="46" rx="14" fill="#FFFFFF" fillOpacity="0.96" />
          <rect x="9" y="12" width="28" height="22" rx="4" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.8" />
          <line x1="14" y1="19" x2="26" y2="19" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="14" y1="25" x2="31" y2="25" stroke="#60A5FA" strokeWidth="2.2" strokeLinecap="round" />
        </g>

        {/* Upper-mid-right tile: Keamanan / Lock */}
        <g transform="translate(194 26) rotate(11)">
          <rect width="36" height="36" rx="11" fill="#FFFFFF" fillOpacity="0.96" />
          <rect x="10" y="16" width="16" height="12" rx="3.5" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.5" />
          <path d="M13 16 V13 C13 10.5 23 10.5 23 13 V16" stroke="#DB2777" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Top-right tile: Musik & Pengumuman */}
        <g transform="translate(262 46) rotate(13)">
          <rect width="42" height="42" rx="13" fill="#FFFFFF" fillOpacity="0.96" />
          <rect x="9" y="11" width="24" height="20" rx="5" fill="#86EFAC" />
          <circle cx="17" cy="24" r="3" fill="#15803D" />
          <circle cx="26" cy="22" r="3" fill="#15803D" />
          <path d="M19 24 V15 L28 13.5 V22" stroke="#15803D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Decorative foliage */}
        <path d="M268 188 C275 152, 294 126, 318 118 C312 146, 296 172, 276 190 Z" fill="#67C3F3" fillOpacity="0.55" />
        <path d="M282 192 C292 166, 312 148, 330 144 C322 166, 306 184, 288 194 Z" fill="#93D8FA" fillOpacity="0.5" />
        <path d="M68 190 C54 166, 46 144, 52 126 C64 142, 74 164, 78 190 Z" fill="#67C3F3" fillOpacity="0.45" />

        {/* Left Student (Girl greeting cheerfully) */}
        <g transform="translate(76 92)">
          {/* Hair back */}
          <path d="M22 24 C10 28, 6 52, 12 68 C22 72, 48 70, 56 62 C58 44, 52 24, 34 22 Z" fill="#1E293B" />
          {/* Torso / Sweater & Apron/Uniform */}
          <path d="M6 104 C8 74, 24 64, 38 64 C54 64, 68 76, 70 104 Z" fill="#FBBF24" />
          <path d="M20 70 H54 L58 104 H16 Z" fill="#0F766E" />
          <path d="M28 64 C32 72, 44 72, 46 64" fill="#FDE68A" />
          {/* Raised Waving Arm */}
          <path d="M56 76 C68 70, 74 62, 78 52" stroke="#FCD5CE" strokeWidth="9" strokeLinecap="round" />
          <circle cx="80" cy="49" r="5.5" fill="#FCD5CE" />
          {/* Neck */}
          <rect x="33" y="54" width="10" height="14" rx="5" fill="#FBC4AB" />
          {/* Face */}
          <circle cx="38" cy="40" r="18" fill="#FCD5CE" />
          {/* Hair bangs */}
          <path d="M20 36 C24 22, 46 20, 56 35 C48 28, 32 30, 20 36 Z" fill="#1E293B" />
          {/* Smile & eyes */}
          <circle cx="32" cy="40" r="2" fill="#0F172A" />
          <circle cx="44" cy="40" r="2" fill="#0F172A" />
          <path d="M33 47 Q38 52 43 47" stroke="#E11D48" strokeWidth="2.2" strokeLinecap="round" fill="#FFFFFF" />
          {/* Blush */}
          <circle cx="27" cy="44" r="3" fill="#FDA4AF" fillOpacity="0.6" />
          <circle cx="49" cy="44" r="3" fill="#FDA4AF" fillOpacity="0.6" />
        </g>

        {/* Right Student (Boy waving & holding phone) */}
        <g transform="translate(186 84)">
          {/* Raised Waving Hand */}
          <path d="M18 82 C6 72, 0 56, -4 44" stroke="#FCD5CE" strokeWidth="9" strokeLinecap="round" />
          <circle cx="-6" cy="41" r="6" fill="#FCD5CE" />
          {/* Body / Jacket */}
          <path d="M12 112 C12 80, 28 70, 48 70 C68 70, 84 82, 86 112 Z" fill="#F97316" />
          <path d="M34 72 L48 92 L62 72 Z" fill="#FFFFFF" />
          <path d="M24 72 L30 112" stroke="#EA580C" strokeWidth="2.5" strokeOpacity="0.5" />
          {/* Neck */}
          <rect x="42" y="58" width="11" height="16" rx="5" fill="#FBC4AB" />
          {/* Face */}
          <circle cx="48" cy="44" r="19" fill="#FCD5CE" />
          {/* Stylish hair */}
          <path d="M28 40 C26 24, 42 16, 62 24 C70 28, 70 40, 66 44 C60 32, 38 32, 28 40 Z" fill="#1E293B" />
          {/* Eyes & cheerful smile */}
          <circle cx="41" cy="44" r="2.1" fill="#0F172A" />
          <circle cx="55" cy="44" r="2.1" fill="#0F172A" />
          <path d="M42 52 Q48 58 54 52" stroke="#E11D48" strokeWidth="2.2" strokeLinecap="round" fill="#FFFFFF" />
          <circle cx="35" cy="49" r="3" fill="#FDA4AF" fillOpacity="0.55" />
          <circle cx="60" cy="49" r="3" fill="#FDA4AF" fillOpacity="0.55" />
        </g>

        {/* Center Held Smartphone Showing TAMVESTA Emblem */}
        <g transform="translate(148 134) rotate(-8)">
          <rect x="0" y="0" width="54" height="84" rx="11" fill="#0F172A" stroke="#38BDF8" strokeWidth="2" />
          <rect x="4" y="5" width="46" height="74" rx="8" fill="url(#phoneScreen)" />
          <rect x="19" y="7" width="16" height="2.5" rx="1.2" fill="#94A3B8" />
          {/* Center App Icon Box */}
          <rect x="13" y="25" width="28" height="28" rx="8" fill="url(#badgeGrad)" />
          <text
            x="27"
            y="38"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="7"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            TAM
          </text>
          <text
            x="27"
            y="47"
            textAnchor="middle"
            fill="#BAE6FD"
            fontSize="6"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            VESTA
          </text>
          <rect x="14" y="60" width="26" height="4" rx="2" fill="#93C5FD" />
        </g>

        {/* Hand holding phone */}
        <ellipse cx="204" cy="176" rx="9" ry="7" fill="#FCD5CE" />
        <ellipse cx="148" cy="196" rx="8" ry="6" fill="#FCD5CE" />
      </svg>
    </div>
  );
};
