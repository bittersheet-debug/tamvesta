import React, { useState } from 'react';
import { Lock, Eye, EyeOff, CheckCircle2, AlertTriangle, ShieldCheck, ArrowLeft, Check } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface Props {
  isOpen: boolean;
  isMandatory?: boolean;
  onClose?: () => void;
}

export const PasswordChangeModal: React.FC<Props> = ({ isOpen, isMandatory = false, onClose }) => {
  const { setMustChangePassword, refreshUser, logout } = useAuth();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const trimmedNew = newPassword.trim();
  const hasMinLength = trimmedNew.length >= 12;
  const hasUpper = /[A-Z]/.test(trimmedNew);
  const hasLower = /[a-z]/.test(trimmedNew);
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(trimmedNew);
  const passedCount = [hasMinLength, hasUpper, hasLower, hasDigitOrSymbol].filter(Boolean).length;
  const isStrong = hasMinLength && hasUpper && hasLower && hasDigitOrSymbol;

  const handleBackToLogin = () => {
    logout();
    if (onClose) onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!isStrong) {
      setError('Password baru wajib minimal 12 karakter dengan kombinasi huruf besar, huruf kecil, serta angka atau simbol.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password tidak cocok dengan password baru.');
      return;
    }

    if (oldPassword === newPassword) {
      setError('Password baru harus berbeda dari password sebelumnya.');
      return;
    }

    setLoading(true);
    try {
      await api.changePassword({ oldPassword, newPassword });
      setMustChangePassword(false);
      setSuccess('Password aman berhasil disimpan dengan enkripsi bcrypt! Memuat sesi...');

      await refreshUser();

      setTimeout(() => {
        setSuccess(null);
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        if (onClose) onClose();
      }, 900);
    } catch (err: any) {
      setError(err.message || 'Gagal mengganti password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#061224]/80 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Navy + Bright Blue */}
        <div className="bg-gradient-to-r from-[#0B1F3A] via-[#12315E] to-[#0284C7] px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/15 rounded-xl backdrop-blur-sm border border-white/20">
              <ShieldCheck className="w-6 h-6 text-sky-300" />
            </div>
            <div>
              <h3 className="text-lg font-black tracking-tight">
                {isMandatory ? 'Wajib Ganti Password Awal' : 'Perbarui Password Keamanan'}
              </h3>
              <p className="text-xs text-sky-100 mt-0.5">
                {isMandatory
                  ? 'Demi keamanan sistem, ubah sandi awal Anda sebelum mengakses dashboard.'
                  : 'Kebijakan keamanan TAMVESTA: minimal 12 karakter kuat (bcrypt)'}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {isMandatory && (
            <div className="flex items-start gap-2.5 p-3.5 bg-amber-50 text-amber-950 border border-amber-200 rounded-2xl text-xs leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Login Pertama Terdeteksi:</strong> Akun Anda menggunakan sandi awal sementara. Buat password pribadi minimal 12 karakter agar akun tetap aman dan permanen.
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold">
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 p-3 bg-sky-50 text-[#0B1F3A] border border-sky-200 rounded-xl text-xs font-bold animate-pulse">
              <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#0B1F3A] mb-1.5">
              Password Lama / Password Awal
            </label>
            <div className="relative">
              <input
                type={showOld ? 'text' : 'password'}
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
                placeholder="Masukkan password saat ini"
                className="w-full px-3.5 py-2.5 pl-10 pr-10 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-[#0284C7] font-medium text-slate-900"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <button
                type="button"
                onClick={() => setShowOld(!showOld)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                {showOld ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-[#0B1F3A]">
                Password Baru (Minimal 12 karakter)
              </label>
              <span className={`text-[11px] font-bold ${isStrong ? 'text-emerald-600' : 'text-slate-500'}`}>
                {trimmedNew.length}/12+
              </span>
            </div>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={12}
                placeholder="Contoh: TamansiswaBatam#2026"
                className="w-full px-3.5 py-2.5 pl-10 pr-10 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-[#0284C7] font-medium text-slate-900"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password strength bar + checklist */}
            <div className="mt-2.5 space-y-2">
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex gap-0.5">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`flex-1 transition-all duration-200 ${
                      passedCount >= step
                        ? passedCount === 4
                          ? 'bg-emerald-500'
                          : passedCount >= 3
                          ? 'bg-sky-500'
                          : 'bg-amber-400'
                        : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { ok: hasMinLength, text: 'Minimal 12 karakter' },
                  { ok: hasUpper, text: 'Huruf besar (A-Z)' },
                  { ok: hasLower, text: 'Huruf kecil (a-z)' },
                  { ok: hasDigitOrSymbol, text: 'Angka / Simbol' },
                ].map((c) => (
                  <div key={c.text} className={`flex items-center gap-1 font-semibold ${c.ok ? 'text-emerald-700' : 'text-slate-400'}`}>
                    <Check className={`w-3.5 h-3.5 ${c.ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                    <span>{c.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1F3A] mb-1.5">
              Konfirmasi Password Baru
            </label>
            <div className="relative">
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={12}
                placeholder="Ulangi password baru"
                className="w-full px-3.5 py-2.5 pl-10 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-[#0284C7] font-medium text-slate-900"
              />
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            </div>
          </div>

          <div className="pt-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 border-t border-slate-100">
            {isMandatory ? (
              <button
                type="button"
                onClick={handleBackToLogin}
                className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Keluar ke Login</span>
              </button>
            ) : (
              onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Batal
                </button>
              )
            )}

            <button
              type="submit"
              disabled={loading || !isStrong}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-black rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? 'Menyimpan...' : 'Simpan Password Aman'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
