import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  HelpCircle,
  FileText,
  Archive,
  Megaphone,
  Music,
  Gamepad2,
  ArrowLeft,
  ChevronRight,
  Sparkles,
  GraduationCap,
} from 'lucide-react';
import { StudentScheduleModal } from '../../components/StudentScheduleModal.tsx';

interface ETamvestaLearningPageProps {
  onBackHome: () => void;
  onOpenSubjects: () => void;
  onOpenQuiz: () => void;
  onOpenArticles: () => void;
  onOpenArchive: () => void;
  onOpenAnnouncements: () => void;
  onOpenMusic: () => void;
  onOpenGames: () => void;
}

export const ETamvestaLearningPage: React.FC<ETamvestaLearningPageProps> = ({
  onBackHome,
  onOpenSubjects,
  onOpenQuiz,
  onOpenArticles,
  onOpenArchive,
  onOpenAnnouncements,
  onOpenMusic,
  onOpenGames,
}) => {
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const learningMenus = [
    {
      id: 'mapel',
      title: 'Mata Pelajaran & Materi',
      desc: 'Akses modul materi belajar, silabus & bahan ajar guru',
      icon: BookOpen,
      onClick: onOpenSubjects,
    },
    {
      id: 'quiz',
      title: 'Kuis & Evaluasi CBT',
      desc: 'Kerjakan ujian & evaluasi pembelajaran menggunakan token',
      icon: HelpCircle,
      onClick: onOpenQuiz,
    },
    {
      id: 'jadwal',
      title: 'Jadwal Pelajaran',
      desc: 'Jadwal resmi jam belajar sesuai tingkat kelas',
      icon: Calendar,
      onClick: () => setScheduleOpen(true),
    },
    {
      id: 'artikel',
      title: 'Artikel & Referensi Guru',
      desc: 'Tulisan edukasi, ringkasan konsep & literasi sekolah',
      icon: FileText,
      onClick: onOpenArticles,
    },
    {
      id: 'arsip',
      title: 'Arsip Belajar & Catatan',
      desc: 'Simpan catatan pribadi, rangkuman tugas & dokumen',
      icon: Archive,
      onClick: onOpenArchive,
    },
    {
      id: 'pengumuman',
      title: 'Pengumuman Akademik',
      desc: 'Info ujian, kalender akademik & kegiatan belajar',
      icon: Megaphone,
      onClick: onOpenAnnouncements,
    },
  ];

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
        <span className="px-3 py-1 rounded-full bg-[#E3F2FD] text-[#0D47A1] text-[11px] font-extrabold">
          Menu Pembelajaran
        </span>
      </div>

      <div
        className="rounded-3xl p-5 sm:p-6 text-white shadow-[0_14px_34px_-12px_rgba(8,43,85,0.5)] relative overflow-hidden"
        style={{ background: 'linear-gradient(145deg, #082B55 0%, #0D47A1 65%, #2196F3 100%)' }}
      >
        <div className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-[#64B5F6]/20 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6 text-[#64B5F6]" />
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-[#E3F2FD]/80">
              Pusat Akademik E-TAMVESTA
            </p>
            <h1 className="text-lg sm:text-xl font-black tracking-tight">
              Menu Pembelajaran Terpadu
            </h1>
            <p className="text-xs text-[#E3F2FD]/90 mt-0.5">
              Seluruh layanan materi belajar, jadwal, evaluasi kuis, dan literasi siswa.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {learningMenus.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={m.onClick}
              className="group bg-white hover:bg-[#F4F9FF] rounded-3xl p-4 sm:p-5 border border-[#E3F2FD] hover:border-[#64B5F6] shadow-xs hover:shadow-md transition text-left flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#E3F2FD] group-hover:bg-[#0D47A1] text-[#0D47A1] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="w-5.5 h-5.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-[#082B55] truncate">{m.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{m.desc}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#2196F3] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#E3F2FD] shadow-xs space-y-3">
        <p className="text-xs font-black text-[#082B55] flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#2196F3]" />
          <span>Pendukung Belajar E-TAMVESTA</span>
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenMusic}
            className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F8FF] hover:bg-[#E3F2FD] border border-[#E3F2FD] transition cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-xs font-extrabold text-[#082B55]">
              <Music className="w-4 h-4 text-[#2196F3]" />
              TAMVESTA Musik Fokus Belajar
            </span>
            <ChevronRight className="w-4 h-4 text-[#2196F3]" />
          </button>
          <button
            type="button"
            onClick={onOpenGames}
            className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F4F8FF] hover:bg-[#E3F2FD] border border-[#E3F2FD] transition cursor-pointer"
          >
            <span className="flex items-center gap-2.5 text-xs font-extrabold text-[#082B55]">
              <Gamepad2 className="w-4 h-4 text-[#2196F3]" />
              Edugame & Kuis Interaktif
            </span>
            <ChevronRight className="w-4 h-4 text-[#2196F3]" />
          </button>
        </div>
      </div>

      <StudentScheduleModal isOpen={scheduleOpen} onClose={() => setScheduleOpen(false)} />
    </div>
  );
};
