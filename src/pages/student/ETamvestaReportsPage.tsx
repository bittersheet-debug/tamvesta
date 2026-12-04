import React, { useEffect, useState } from 'react';
import {
  FileText,
  ArrowLeft,
  ClipboardList,
  CheckCircle2,
  BookOpen,
  HelpCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../lib/api.ts';
import type { AppReport, PresenceHistoryEntry, QuizAttempt } from '../../types/index.ts';
import { SchoolReportsPage } from '../reports/SchoolReportsPage.tsx';

interface ETamvestaReportsPageProps {
  onBackHome: () => void;
}

export const ETamvestaReportsPage: React.FC<ETamvestaReportsPageProps> = ({ onBackHome }) => {
  const { user } = useAuth();
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [presenceCount, setPresenceCount] = useState(0);
  const [reportsCount, setReportsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadAcademicSummary = async () => {
    setLoading(true);
    try {
      const [quizRes, presRes, repRes] = await Promise.all([
        api.getQuizAttempts().catch(() => [] as QuizAttempt[]),
        api.getMyPresenceHistory().catch(() => [] as PresenceHistoryEntry[]),
        api.getAppReports().catch(() => [] as AppReport[]),
      ]);
      const allAttempts = Array.isArray(quizRes) ? quizRes : [];
      setAttempts(
        user?.id ? allAttempts.filter((a) => !a.studentId || a.studentId === user.id) : allAttempts
      );
      setPresenceCount(
        (Array.isArray(presRes) ? presRes : []).filter((p) => p.verificationOutcome === 'BERHASIL').length
      );
      setReportsCount(Array.isArray(repRes) ? repRes.length : 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAcademicSummary();
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-5 py-4 space-y-5 pb-28 sm:pb-32 page-transition-enter">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white hover:bg-[#E3F2FD] text-[#0D47A1] border border-[#E3F2FD] text-xs font-extrabold shadow-xs transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#2196F3]" />
          <span>Beranda E-TAMVESTA</span>
        </button>

        <button
          type="button"
          onClick={loadAcademicSummary}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#E3F2FD] hover:bg-blue-100 text-[#0D47A1] text-xs font-bold transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Segarkan</span>
        </button>
      </div>

      {/* Header Laporan Khusus E-TAMVESTA */}
      <div
        className="rounded-3xl p-5 sm:p-6 text-white shadow-[0_14px_34px_-12px_rgba(8,43,85,0.5)] relative overflow-hidden"
        style={{ background: 'linear-gradient(145deg, #082B55 0%, #0D47A1 65%, #2196F3 100%)' }}
      >
        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black uppercase tracking-widest">
            <FileText className="w-3.5 h-3.5 text-[#64B5F6]" />
            <span>Laporan Khusus E-TAMVESTA</span>
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight">
              Laporan Belajar & Layanan Akademik
            </h1>
            <p className="text-xs text-[#E3F2FD]/90 mt-0.5">
              Ringkasan hasil kuis CBT, kehadiran pembelajaran {user?.name}, serta pengajuan layanan E-TAMVESTA.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-white/15">
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-[10px] text-[#E3F2FD]/75 uppercase font-bold">Kuis Selesai</p>
              <p className="text-lg font-black">{attempts.length}</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-[10px] text-[#E3F2FD]/75 uppercase font-bold">Kehadiran Hadir</p>
              <p className="text-lg font-black">{presenceCount}</p>
            </div>
            <div className="rounded-2xl bg-white/10 p-3">
              <p className="text-[10px] text-[#E3F2FD]/75 uppercase font-bold">Tiket / Laporan</p>
              <p className="text-lg font-black">{reportsCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Ringkasan Nilai Kuis E-TAMVESTA */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-[#082B55] flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#2196F3]" />
            <span>Riwayat Nilai Kuis & Evaluasi E-TAMVESTA</span>
          </h2>
          <span className="text-[11px] font-bold text-[#0D47A1] bg-[#E3F2FD] px-2.5 py-0.5 rounded-full">
            {attempts.length} Evaluasi
          </span>
        </div>

        {attempts.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#F8FBFF] border border-[#E3F2FD] text-center text-xs text-slate-500">
            Belum ada riwayat evaluasi/kuis selesai untuk akun ini.
          </div>
        ) : (
          <div className="space-y-2">
            {attempts.slice(0, 6).map((att) => (
              <div
                key={att.id}
                className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#E3F2FD] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-extrabold text-[#082B55] truncate flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#2196F3] shrink-0" />
                    <span className="truncate">{att.quizTitle}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Token: <span className="font-mono">{att.tokenUsed}</span> •{' '}
                    {att.correctAnswersCount}/{att.totalQuestions} Benar •{' '}
                    {new Date(att.completedAt).toLocaleDateString('id-ID')}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-xl font-black text-xs shrink-0 inline-flex items-center gap-1 ${
                    att.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Skor {att.score}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Formulir Pengajuan & Pelaporan Akademik / Layanan */}
      <div className="bg-white rounded-3xl p-2 sm:p-4 border border-[#E3F2FD] shadow-xs">
        <div className="px-3 pt-2 pb-1 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#2196F3]" />
          <span className="text-sm font-black text-[#082B55]">
            Pelaporan & Izin Kegiatan Siswa (E-TAMVESTA)
          </span>
        </div>
        <SchoolReportsPage defaultTab="school_services" />
      </div>
    </div>
  );
};
