import React, { useEffect, useState } from 'react';
import { School, Sparkles } from 'lucide-react';

interface WelcomeAnimationProps {
  name: string;
  username?: string;
  onFinish: () => void;
}

export const WelcomeAnimation: React.FC<WelcomeAnimationProps> = ({ name, username, onFinish }) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [logoSrc, setLogoSrc] = useState('/assets/aistudio/tamvesta_apk_12aad39c.jpeg');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    const isReduced = Boolean(mq?.matches);
    setReducedMotion(isReduced);

    if (isReduced) {
      setStep(3);
      const tOut = window.setTimeout(() => setStep(4), 1000);
      const tDone = window.setTimeout(() => onFinish(), 1300);
      return () => {
        clearTimeout(tOut);
        clearTimeout(tDone);
      };
    }

    // ScratchBook 4-Step Sequence (~2.6s total)
    const t2 = window.setTimeout(() => setStep(2), 780);  // Step 2: WELCOME!
    const t3 = window.setTimeout(() => setStep(3), 1220); // Step 3: User Full Name
    const t4 = window.setTimeout(() => setStep(4), 2250); // Step 4: Fade-out transition
    const tDone = window.setTimeout(() => onFinish(), 2620);

    return () => {
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(tDone);
    };
  }, [onFinish]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden transition-all duration-400 ${
        step === 4 ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
      }`}
      style={{
        background: 'linear-gradient(155deg, #082B55 0%, #0D47A1 48%, #2196F3 100%)',
      }}
    >
      {/* Decorative ScratchBook Blue Circles & Rings */}
      {!reducedMotion && (
        <>
          <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full border-[28px] border-[#64B5F6]/20 pointer-events-none" />
          <div className="absolute -bottom-28 -right-24 w-96 h-96 rounded-full bg-[#E3F2FD]/10 blur-2xl pointer-events-none" />
          <div className="absolute top-1/4 right-1/4 w-64 h-64 rounded-full bg-[#64B5F6]/20 blur-3xl pointer-events-none animate-pulse" />
        </>
      )}

      <div className="relative z-10 flex flex-col items-center max-w-md w-full space-y-6">
        {/* STEP 1: Official TAMVESTA Logo ScratchBook Bounce Appear */}
        <div className={`relative ${!reducedMotion ? 'anim-scratch-logo' : ''}`}>
          {!reducedMotion && (
            <div className="absolute inset-0 -m-3 rounded-[2rem] border-2 border-[#64B5F6]/45 animate-ping opacity-40 pointer-events-none" />
          )}

          <div className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-[1.85rem] overflow-hidden shadow-[0_24px_60px_-10px_rgba(8,43,85,0.65)] border-4 border-white/90 bg-white mx-auto flex items-center justify-center ${!reducedMotion ? 'anim-scratch-float' : ''}`}>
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

          {!reducedMotion && (
            <>
              <div className="absolute -top-2.5 -right-2.5 w-8 h-8 rounded-full bg-[#E3F2FD] text-[#0D47A1] flex items-center justify-center shadow-lg border-2 border-white anim-scratch-sparkle">
                <Sparkles className="w-4 h-4 fill-[#2196F3] stroke-[#0D47A1]" />
              </div>
              <div className="absolute -bottom-2 -left-2 w-6 h-6 rounded-full bg-[#64B5F6] text-white flex items-center justify-center shadow-md border-2 border-white anim-scratch-sparkle" style={{ animationDelay: '0.4s' }}>
                <span className="w-2 h-2 rounded-full bg-white" />
              </div>
            </>
          )}
        </div>

        {/* STEP 2 & STEP 3: WELCOME! + Dynamic User Full Name */}
        <div className="space-y-2.5 min-h-[120px] flex flex-col items-center justify-start">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-[#64B5F6]/40 text-[#E3F2FD] text-[11px] font-bold tracking-wider uppercase">
            <School className="w-3.5 h-3.5 text-[#64B5F6]" />
            <span>Perguruan Tamansiswa Batam</span>
          </div>

          {step >= 2 && (
            <h1 className={`text-3xl sm:text-4xl font-black tracking-[0.14em] text-white drop-shadow-md ${!reducedMotion ? 'anim-scratch-text' : ''}`}>
              WELCOME!
            </h1>
          )}

          {step >= 3 && (
            <div className={`space-y-1 ${!reducedMotion ? 'anim-scratch-text' : ''}`}>
              <p className="text-lg sm:text-2xl font-extrabold uppercase tracking-wide text-[#E3F2FD] drop-shadow-sm px-2 leading-tight">
                {(name || 'PENGGUNA TAMVESTA').toUpperCase()}
              </p>
              {username && (
                <p className="text-xs font-semibold text-[#64B5F6] tracking-wide">
                  @{username} • Masuk ke Beranda TAMVESTA
                </p>
              )}
            </div>
          )}
        </div>

        {/* Minimal Blue Progress Bar */}
        <div className="w-48 h-1.5 rounded-full bg-white/15 overflow-hidden border border-white/20">
          <div
            className="h-full bg-gradient-to-r from-[#E3F2FD] via-[#64B5F6] to-white rounded-full transition-all duration-500 ease-out"
            style={{ width: step === 1 ? '32%' : step === 2 ? '68%' : step >= 3 ? '100%' : '0%' }}
          />
        </div>
      </div>
    </div>
  );
};
