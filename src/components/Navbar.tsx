import React, { useState } from 'react';

interface NavbarProps {
  onNavigate?: (tab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onNavigate }) => {
  const [logoSrc, setLogoSrc] = useState('/assets/aistudio/tamvesta_apk_12aad39c.jpeg');

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E3F2FD] shadow-[0_2px_14px_rgba(13,71,161,0.06)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center h-16">
          <button
            type="button"
            onClick={() => onNavigate?.('beranda')}
            className="flex items-center gap-3 text-left group focus:outline-none cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-sm border border-[#64B5F6]/50 bg-[#E3F2FD] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <img
                src={logoSrc}
                alt="Logo TAMVESTA"
                className="w-full h-full object-cover"
                onError={() => {
                  if (logoSrc !== '/assets/tamvesta_mascot.jpg') {
                    setLogoSrc('/assets/tamvesta_mascot.jpg');
                  }
                }}
              />
            </div>
            <div className="leading-tight">
              <span className="block font-black text-base sm:text-lg tracking-tight text-[#082B55] group-hover:text-[#0D47A1] transition-colors">
                TAMVESTA
              </span>
              <span className="block text-[11px] font-semibold text-[#2196F3] -mt-0.5">
                Perguruan Tamansiswa Batam
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
