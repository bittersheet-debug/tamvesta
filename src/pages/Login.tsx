import React, { useEffect, useRef, useState } from 'react';
import {
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Download,
  QrCode,
  Info,
  HelpCircle,
  Fingerprint,
  X,
  UserCheck,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { api } from '../lib/api.ts';
import { IosInstallModal } from '../components/IosInstallModal.tsx';
import { LoginHeroIllustration } from '../components/LoginHeroIllustration.tsx';

interface LoginProps {
  onOpenRegistrationPortal?: () => void;
  initialUsername?: string;
}

const SAVED_USERNAME_KEY = 'tamvesta_last_username_v1';
const ADMIN_WHATSAPP_DISPLAY = '085185739546';
const ADMIN_WHATSAPP_HREF =
  'https://wa.me/6285185739546?text=Halo%20Administrasi%20Perguruan%20Tamansiswa%20Batam%2C%20saya%20memerlukan%20bantuan%20akses%20akun%20TAMVESTA.';

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12.032 2c-5.514 0-9.998 4.484-9.998 9.998 0 1.76.46 3.479 1.335 4.994L2 22l5.134-1.346a9.96 9.96 0 0 0 4.898 1.278h.004c5.513 0 9.997-4.484 9.997-9.998S17.546 2 12.032 2zm5.822 14.212c-.246.692-1.43 1.324-1.99 1.404-.508.074-1.15.105-1.855-.118-.428-.136-.978-.318-1.685-.622-2.966-1.28-4.902-4.274-5.05-4.47-.147-.197-1.205-1.602-1.205-3.056s.763-2.168 1.034-2.464c.27-.296.59-.37.788-.37.196 0 .394.002.566.01.182.008.426-.07.667.51.246.592.838 2.044.912 2.192.074.148.123.32.025.517-.099.197-.148.32-.296.493-.147.173-.31.386-.443.518-.148.148-.302.308-.13.604.173.296.768 1.267 1.65 2.052 1.134 1.01 2.09 1.324 2.386 1.472.295.148.468.123.64-.074.173-.197.74-.862.937-1.158.197-.296.394-.247.665-.148.271.098 1.725.813 2.02.96.296.149.493.223.567.346.074.124.074.716-.172 1.408z" />
  </svg>
);

/** Official access information card rendered below the login form and in help modal. */
const OfficialAccessNotice: React.FC = () => (
  <div className="rounded-2xl bg-gradient-to-br from-[#F4F9FF] via-[#E3F2FD]/75 to-white border border-[#90CAF9]/70 p-3.5 sm:p-4 shadow-xs space-y-2.5">
    <div className="flex items-center gap-2">
      <div className="w-7 h-7 rounded-xl bg-white border border-[#90CAF9]/70 flex items-center justify-center shadow-2xs shrink-0">
        <ShieldCheck className="w-4 h-4 text-[#1677db]" />
      </div>
      <h3 className="text-[13px] sm:text-sm font-extrabold text-[#0D47A1] tracking-tight leading-snug">
        Akses Terdaftar
      </h3>
    </div>

    <div className="space-y-1.5 text-[11px] sm:text-xs text-slate-600 leading-relaxed">
      <p>
        Akun siswa, OSIS, dan staf dikelola resmi oleh Administrasi Perguruan Tamansiswa Batam.
      </p>
      <p>
        Lupa sandi? atau pendaftaran Hubungi akun Administrasi.
      </p>
    </div>

    <div className="pt-2 border-t border-[#90CAF9]/45 flex flex-col gap-1.5">
      <span className="text-[11px] font-bold text-[#0D47A1]">
        Kontak Administrasi:
      </span>
      <a
        href={ADMIN_WHATSAPP_HREF}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white hover:bg-[#E3F2FD] active:scale-[0.99] border border-[#90CAF9]/80 text-[#0D47A1] transition shadow-2xs group"
        aria-label={`Hubungi WhatsApp Administrasi ${ADMIN_WHATSAPP_DISPLAY}`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-[#25D366]/15 text-[#128C7E] flex items-center justify-center shrink-0">
            <WhatsAppIcon className="w-4 h-4" />
          </span>
          <span className="text-xs font-extrabold tracking-tight truncate">
            WhatsApp: {ADMIN_WHATSAPP_DISPLAY}
          </span>
        </span>
        <ExternalLink className="w-3.5 h-3.5 text-[#2196F3] shrink-0 group-hover:translate-x-0.5 transition-transform" />
      </a>
    </div>
  </div>
);

export const Login: React.FC<LoginProps> = ({ onOpenRegistrationPortal, initialUsername }) => {
  const { login, loginNotice, setLoginNotice } = useAuth();

  const savedStoredUsername = (() => {
    try {
      return localStorage.getItem(SAVED_USERNAME_KEY) || '';
    } catch {
      return '';
    }
  })();

  const [username, setUsername] = useState(initialUsername || savedStoredUsername);
  const [password, setPassword] = useState('');
  const [rememberUsername, setRememberUsername] = useState(Boolean(savedStoredUsername));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showLoginSheet, setShowLoginSheet] = useState(
    Boolean(initialUsername || loginNotice)
  );
  const [showIosModal, setShowIosModal] = useState(false);
  const [infoSheet, setInfoSheet] = useState<'fastmenu' | 'tsid' | 'help' | null>(null);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialUsername) {
      setUsername(initialUsername);
      setShowLoginSheet(true);
    }
  }, [initialUsername]);

  useEffect(() => {
    if (loginNotice || error) {
      setShowLoginSheet(true);
    }
  }, [loginNotice, error]);

  useEffect(() => {
    if (!showLoginSheet) return;
    const t = setTimeout(() => {
      if (username.trim()) {
        passwordInputRef.current?.focus();
      } else {
        usernameInputRef.current?.focus();
      }
    }, 120);
    return () => clearTimeout(t);
  }, [showLoginSheet]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      setError('Harap isi username dan password Anda.');
      return;
    }

    setLoading(true);
    try {
      try {
        if (rememberUsername) {
          localStorage.setItem(SAVED_USERNAME_KEY, cleanUsername);
        } else {
          localStorage.removeItem(SAVED_USERNAME_KEY);
        }
      } catch {}

      if (loginNotice) setLoginNotice(null);
      await login(cleanUsername, password);
    } catch (err: any) {
      setError(err.message || 'Login gagal. Periksa kembali username dan password Anda.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAccessClick = () => {
    if (savedStoredUsername) {
      setUsername(savedStoredUsername);
      setError(null);
      setShowLoginSheet(true);
      setTimeout(() => passwordInputRef.current?.focus(), 140);
      return;
    }
    setInfoSheet('help');
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#eef3fa] flex items-center justify-center sm:px-6 sm:py-8 relative overflow-hidden">
      {/* Desktop/Tablet decorative geometric backdrop shapes matching modern mobile showcase */}
      <div
        aria-hidden="true"
        className="hidden sm:block absolute -top-24 left-1/2 -translate-x-[360px] w-72 h-72 rounded-full border-[38px] border-[#0a74cc] opacity-90 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden sm:block absolute -top-10 left-1/2 translate-x-[130px] w-44 h-44 rounded-full bg-gradient-to-br from-[#7dc4f8] to-[#3997e6] opacity-85 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden sm:block absolute -bottom-36 left-1/2 translate-x-[60px] w-[420px] h-[340px] rounded-tl-[160px] bg-gradient-to-tr from-[#0D47A1] to-[#2196F3] opacity-95 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden sm:block absolute bottom-8 left-1/2 -translate-x-[270px] w-24 h-24 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-300 shadow-xl pointer-events-none"
      />

      {/* Main Mobile-Style App Frame (Edge-to-edge on mobile, sleek card on tablet/laptop) */}
      <div className="relative z-10 w-full min-h-[100dvh] sm:min-h-[680px] sm:max-w-[400px] sm:rounded-[36px] sm:border sm:border-slate-200/80 sm:shadow-[0_24px_70px_-14px_rgba(14,72,140,0.3)] bg-white flex flex-col justify-between overflow-hidden">
        {/* Top Vibrant Blue Welcome Hero */}
        <div className="relative bg-gradient-to-b from-[#1778de] via-[#136fd3] to-[#0f64c2] text-white pt-7 sm:pt-8 pb-6 px-5 flex flex-col items-center">
          {/* Subtle top background arc highlight */}
          <div className="absolute -top-16 -right-12 w-52 h-52 rounded-full bg-white/10 pointer-events-none" />
          <div className="absolute top-20 -left-16 w-40 h-40 rounded-full bg-sky-300/10 pointer-events-none" />

          {/* Centered Brand Mark */}
          <div className="relative z-10 flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl overflow-hidden bg-white shadow-md border border-white/60 shrink-0">
              <img
                src="/assets/tamvesta_mascot.jpg"
                alt="Logo TAMVESTA"
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div className="text-left leading-none">
              <span className="block text-sm font-black tracking-wide text-white">TAMVESTA</span>
              <span className="block text-[9px] font-bold tracking-wider text-sky-100/90 uppercase mt-0.5">
                Tamansiswa Batam
              </span>
            </div>
          </div>

          {/* Greeting Title */}
          <h1 className="relative z-10 text-xl sm:text-2xl font-extrabold tracking-tight text-white text-center">
            Hai, Selamat Datang!
          </h1>
          <p className="relative z-10 text-[11px] font-medium text-sky-100/90 mt-1 text-center">
            Portal Sekolah, TSID Digital & Layanan Siswa
          </p>

          {/* Hero Vector Illustration */}
          <div className="relative z-10 w-full mt-1 -mb-4">
            <LoginHeroIllustration />
          </div>

          {/* Curved Convex White Wave Transition */}
          <svg
            viewBox="0 0 400 32"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 w-full h-7 sm:h-8 pointer-events-none"
            aria-hidden="true"
          >
            <path d="M0,16 Q200,0 400,16 L400,32 L0,32 Z" fill="#FFFFFF" />
          </svg>
        </div>

        {/* Bottom White Section: Fast Menu + Login CTA */}
        <div className="flex-1 bg-white px-5 sm:px-6 pt-3 pb-6 flex flex-col justify-between gap-5">
          {/* Notice preview pill on welcome surface if logged out with notice/error */}
          {(loginNotice || error) && !showLoginSheet && (
            <button
              type="button"
              onClick={() => setShowLoginSheet(true)}
              className={`w-full text-left px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-2 border transition ${
                error
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-blue-50 border-blue-200 text-blue-800'
              }`}
            >
              {error ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-blue-600" />
              )}
              <span className="truncate flex-1">{error || loginNotice}</span>
            </button>
          )}

          {/* Fast Menu Header + 4 Quick Tiles */}
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-1.5">
              <span className="text-sm font-extrabold text-[#1677db] tracking-tight">Fast Menu</span>
              <button
                type="button"
                onClick={() => setInfoSheet('fastmenu')}
                className="p-0.5 rounded-full text-[#1677db] hover:bg-blue-50 transition"
                title="Informasi Fast Menu TAMVESTA"
                aria-label="Informasi Fast Menu"
              >
                <Info className="w-4 h-4 fill-[#1677db] text-white" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:gap-2.5 text-center">
              {/* 1. TSID & QR */}
              <button
                type="button"
                onClick={() => setInfoSheet('tsid')}
                className="group flex flex-col items-center gap-1.5 focus:outline-none"
              >
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#eaf3fd] border border-blue-100 flex items-center justify-center shadow-xs group-hover:scale-105 group-active:scale-95 transition">
                  <QrCode className="w-6 h-6 text-[#1677db]" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 leading-tight">TSID Card</span>
              </button>

              {/* 2. Bantuan & Akun */}
              <button
                type="button"
                onClick={() => setInfoSheet('help')}
                className="group flex flex-col items-center gap-1.5 focus:outline-none"
              >
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#E3F2FD] border border-[#64B5F6]/40 flex items-center justify-center shadow-xs group-hover:scale-105 group-active:scale-95 transition">
                  <HelpCircle className="w-6 h-6 text-[#0D47A1]" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 leading-tight">Bantuan</span>
              </button>

              {/* 3. Android APK */}
              <a
                href="https://tamvesta.vercel.app/TAMVESTA.apk"
                download="TAMVESTA.apk"
                className="group flex flex-col items-center gap-1.5 focus:outline-none"
              >
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#E3F2FD] border border-[#64B5F6]/40 flex items-center justify-center shadow-xs group-hover:scale-105 group-active:scale-95 transition">
                  <Download className="w-6 h-6 text-[#2196F3]" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 leading-tight">Android APK</span>
              </a>

              {/* 4. iPhone iOS */}
              <button
                type="button"
                onClick={() => setShowIosModal(true)}
                className="group flex flex-col items-center gap-1.5 focus:outline-none"
              >
                <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#edf6ff] border border-sky-100 flex items-center justify-center shadow-xs group-hover:scale-105 group-active:scale-95 transition">
                  <Smartphone className="w-6 h-6 text-sky-600" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 leading-tight">iPhone iOS</span>
              </button>
            </div>
          </div>

          {/* Bottom Primary Action Buttons matching screenshot */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setShowLoginSheet(true);
                }}
                className="flex-1 py-3.5 px-5 rounded-2xl bg-[#1677db] hover:bg-[#1265bc] active:scale-[0.98] text-white font-extrabold text-sm tracking-wide shadow-lg shadow-blue-600/25 transition cursor-pointer"
              >
                Login
              </button>

              <button
                type="button"
                onClick={handleQuickAccessClick}
                title={savedStoredUsername ? `Masuk cepat @${savedStoredUsername}` : 'Info Akses Cepat & Bantuan'}
                aria-label="Akses Cepat Login"
                className="w-13 h-12 rounded-2xl bg-[#1677db] hover:bg-[#1265bc] active:scale-95 text-white flex items-center justify-center shadow-lg shadow-blue-600/25 transition shrink-0 cursor-pointer"
              >
                {savedStoredUsername ? <Fingerprint className="w-6 h-6" /> : <UserCheck className="w-5 h-5" />}
              </button>
            </div>

            {onOpenRegistrationPortal && (
              <button
                type="button"
                onClick={onOpenRegistrationPortal}
                className="w-full py-2 text-center text-xs font-bold text-[#1677db] hover:underline"
              >
                Daftar Akun Siswa Baru
              </button>
            )}

            <p className="text-center text-[10px] text-slate-400 font-medium">
              © 2026 Perguruan Tamansiswa Batam • TAMVESTA Resmi
            </p>
          </div>
        </div>
      </div>

      {/* Slide-Up Login Form Sheet / Modal */}
      {showLoginSheet && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
          onClick={() => !loading && setShowLoginSheet(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-100 p-5 sm:p-7 space-y-4 animate-in slide-in-from-bottom-4 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Sheet Handle */}
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto sm:hidden" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1677db] text-white flex items-center justify-center font-black text-xs shadow-sm overflow-hidden">
                  <img
                    src="/assets/tamvesta_mascot.jpg"
                    alt="TAMVESTA"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900">Masuk ke TAMVESTA</h2>
                  <p className="text-xs text-slate-500">Perguruan Tamansiswa Batam</p>
                </div>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowLoginSheet(false)}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500 transition"
                aria-label="Tutup form login"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loginNotice && (
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-2xl text-xs font-semibold flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-blue-800">Pemberitahuan</p>
                  <p className="text-[11px] text-blue-700 mt-0.5">{loginNotice}</p>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-2xl text-xs font-semibold flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span className="flex-1">{error}</span>
              </div>
            )}

            <form className="space-y-3.5" onSubmit={handleLoginSubmit}>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Username Akun
                </label>
                <div className="relative">
                  <input
                    ref={usernameInputRef}
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username Anda"
                    required
                    autoCapitalize="none"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 pl-10 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1677db]/25 focus:border-[#1677db] font-medium text-slate-900 transition"
                  />
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    required
                    autoComplete="current-password"
                    className="w-full px-3.5 py-2.5 pl-10 pr-10 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1677db]/25 focus:border-[#1677db] font-medium text-slate-900 transition"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 focus:outline-none"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberUsername}
                  onChange={(e) => setRememberUsername(e.target.checked)}
                  className="rounded border-slate-300 text-[#1677db] focus:ring-[#1677db]"
                />
                <span>Ingat username untuk akses cepat</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl shadow-lg shadow-blue-600/25 text-sm font-black text-white bg-[#1677db] hover:bg-[#1265bc] focus:outline-none focus:ring-2 focus:ring-[#1677db] transition active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span>Memverifikasi Kredensial...</span>
                ) : (
                  <>
                    <span>Masuk ke TAMVESTA</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100">
              <OfficialAccessNotice />
            </div>
          </div>
        </div>
      )}

      {/* Fast Menu Info Modals */}
      {infoSheet && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInfoSheet(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">
                {infoSheet === 'tsid'
                  ? 'TAMANSISWA STUDENT ID (TSID)'
                  : infoSheet === 'help'
                    ? 'Bantuan Akun & Lupa Password'
                    : 'Tentang Fast Menu TAMVESTA'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoSheet(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {infoSheet === 'tsid' && (
              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>
                  Setiap siswa resmi Perguruan Tamansiswa Batam memperoleh <strong>Kartu Tanda Siswa Digital (TSID)</strong> unik lengkap dengan QR Code resmi untuk identifikasi dan <strong>Absensi Event OSIS</strong>.
                </p>
                <p>Silakan masuk ke akun siswa Anda untuk melihat, mengunduh, atau mencetak kartu TSID depan-belakang.</p>
              </div>
            )}

            {infoSheet === 'help' && (
              <div className="space-y-3">
                <OfficialAccessNotice />
              </div>
            )}

            {infoSheet === 'fastmenu' && (
              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>
                  <strong>Fast Menu</strong> memudahkan akses cepat sebelum login: memeriksa informasi Kartu Siswa Digital (<strong>TSID</strong>), panduan bantuan akun/reset sandi, mengunduh <strong>Android APK</strong> resmi, maupun memasang versi <strong>iPhone iOS</strong>.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setInfoSheet(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setInfoSheet(null);
                  setShowLoginSheet(true);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#1677db] hover:bg-[#1265bc] text-white text-xs font-black"
              >
                Login Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Panduan iOS */}
      <IosInstallModal isOpen={showIosModal} onClose={() => setShowIosModal(false)} />
    </div>
  );
};
