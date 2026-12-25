import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Award,
  BookOpen,
  Search,
  Filter,
  GraduationCap,
  ChevronRight,
  TrendingUp,
  FileText,
  Printer,
  Sparkles,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import { usePdfPrint } from '../context/PdfPrintContext';
import {
  AcademicHistoryEntry,
  AcademicIndicators,
  CurriculumCourse,
  SemesterRecord,
  SemesterSubject,
  StudentProfile,
} from '../types/academic';
import { getLevelAndSemester } from '../utils/academicLevels';
import { DocumentHeader } from './DocumentHeader';

export type IndicatorTab = 'concluidas' | 'pendentes' | 'reprovadas' | 'creditos' | 'todas';

interface AcademicIndicatorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: IndicatorTab;
  profile: StudentProfile;
  curriculum: CurriculumCourse[];
  semesters: SemesterRecord[];
  subjects: SemesterSubject[];
  history: AcademicHistoryEntry[];
  indicators: AcademicIndicators;
  onNavigate?: (view: any) => void;
}

export function AcademicIndicatorsModal({
  isOpen,
  onClose,
  initialTab = 'concluidas',
  profile,
  curriculum,
  semesters,
  subjects,
  history,
  indicators,
  onNavigate,
}: AcademicIndicatorsModalProps) {
  const [activeTab, setActiveTab] = useState<IndicatorTab>(initialTab);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  // Handle ESC key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Total semesters and levels
  const totalSemestersCount = Math.max(
    profile.totalSemesters || 8,
    curriculum.reduce((max, c) => Math.max(max, c.semesterNumber), 8)
  );

  // Group and harmonize course status across history, active subjects and curriculum
  const {
    completedList,
    failedList,
    inProgressList,
    pendingList,
    allCurriculumWithStatus,
    creditsBySemester,
  } = useMemo(() => {
    const closedSemesterIds = new Set(history.map((h) => h.semesterId));
    const activeSubjects = subjects.filter((s) => !closedSemesterIds.has(s.semesterId));

    // Map of completed course codes / names
    const completedMap = new Map<string, {
      code: string;
      name: string;
      semesterNumber: number;
      academicYear?: string;
      credits: number;
      finalGrade: number | null;
      frequencyGrade?: number | null;
      examGrade?: number | null;
      lecturerName?: string;
      source: 'histórico' | 'activo';
    }>();

    // Map of failed courses
    const failedMap = new Map<string, {
      code: string;
      name: string;
      semesterNumber: number;
      academicYear?: string;
      credits: number;
      finalGrade: number | null;
      frequencyGrade?: number | null;
      examGrade?: number | null;
      result: string;
    }>();

    // Fill completed from history
    for (const h of history) {
      const normKey = (h.courseCode || h.courseName).trim().toUpperCase();
      if (h.result === 'Aprovado') {
        completedMap.set(normKey, {
          code: h.courseCode,
          name: h.courseName,
          semesterNumber: h.semesterNumber,
          academicYear: h.academicYear,
          credits: h.credits,
          finalGrade: h.finalGrade,
          frequencyGrade: h.frequencyGrade,
          examGrade: h.examGrade,
          lecturerName: h.lecturerName,
          source: 'histórico',
        });
      } else if (h.result === 'Reprovado') {
        failedMap.set(normKey, {
          code: h.courseCode,
          name: h.courseName,
          semesterNumber: h.semesterNumber,
          academicYear: h.academicYear,
          credits: h.credits,
          finalGrade: h.finalGrade,
          frequencyGrade: h.frequencyGrade,
          examGrade: h.examGrade,
          result: h.result,
        });
      }
    }

    // Fill from active subjects
    const inProgressMap = new Map<string, SemesterSubject>();
    for (const s of activeSubjects) {
      const normKey = (s.courseCode || s.courseName).trim().toUpperCase();
      if (s.finalGrade !== null && s.result === 'Aprovado') {
        completedMap.set(normKey, {
          code: s.courseCode,
          name: s.courseName,
          semesterNumber: s.semesterNumber,
          credits: s.credits,
          finalGrade: s.finalGrade,
          frequencyGrade: s.frequencyGrade,
          examGrade: s.examGrade,
          lecturerName: s.lecturerName,
          source: 'activo',
        });
        failedMap.delete(normKey); // cleared!
      } else if (s.finalGrade !== null && s.result === 'Reprovado') {
        failedMap.set(normKey, {
          code: s.courseCode,
          name: s.courseName,
          semesterNumber: s.semesterNumber,
          credits: s.credits,
          finalGrade: s.finalGrade,
          frequencyGrade: s.frequencyGrade,
          examGrade: s.examGrade,
          result: s.result,
        });
      } else {
        // Enrolled currently
        inProgressMap.set(normKey, s);
      }
    }

    const completed = Array.from(completedMap.values()).sort(
      (a, b) => a.semesterNumber - b.semesterNumber || a.name.localeCompare(b.name)
    );
    const failed = Array.from(failedMap.values()).sort(
      (a, b) => a.semesterNumber - b.semesterNumber || a.name.localeCompare(b.name)
    );
    const inProgress = Array.from(inProgressMap.values()).sort(
      (a, b) => a.semesterNumber - b.semesterNumber || a.courseName.localeCompare(b.courseName)
    );

    // Curriculum pending courses (those not completed)
    const pending: Array<{
      course: CurriculumCourse;
      status: 'em_curso' | 'reprovada' | 'por_cursar';
      activeDetails?: SemesterSubject;
      failedDetails?: any;
    }> = [];

    const allWithStatus: Array<{
      course: CurriculumCourse;
      status: 'concluida' | 'em_curso' | 'reprovada' | 'por_cursar';
      details?: any;
    }> = [];

    for (const c of curriculum) {
      const normKey = (c.code || c.name).trim().toUpperCase();
      if (completedMap.has(normKey)) {
        allWithStatus.push({
          course: c,
          status: 'concluida',
          details: completedMap.get(normKey),
        });
      } else if (inProgressMap.has(normKey)) {
        allWithStatus.push({
          course: c,
          status: 'em_curso',
          details: inProgressMap.get(normKey),
        });
        pending.push({
          course: c,
          status: 'em_curso',
          activeDetails: inProgressMap.get(normKey),
        });
      } else if (failedMap.has(normKey)) {
        allWithStatus.push({
          course: c,
          status: 'reprovada',
          details: failedMap.get(normKey),
        });
        pending.push({
          course: c,
          status: 'reprovada',
          failedDetails: failedMap.get(normKey),
        });
      } else {
        allWithStatus.push({
          course: c,
          status: 'por_cursar',
        });
        pending.push({
          course: c,
          status: 'por_cursar',
        });
      }
    }

    // Credits per semester breakdown
    const creditMap = new Map<number, { total: number; earned: number }>();
    for (let sem = 1; sem <= totalSemestersCount; sem++) {
      creditMap.set(sem, { total: 0, earned: 0 });
    }

    for (const c of curriculum) {
      const sem = c.semesterNumber;
      const current = creditMap.get(sem) || { total: 0, earned: 0 };
      current.total += c.credits;
      const normKey = (c.code || c.name).trim().toUpperCase();
      if (completedMap.has(normKey)) {
        current.earned += c.credits;
      }
      creditMap.set(sem, current);
    }

    const creditsBySem = Array.from(creditMap.entries())
      .map(([semesterNumber, data]) => ({
        semesterNumber,
        total: data.total,
        earned: data.earned,
        percentage: data.total > 0 ? Math.min(100, Math.round((data.earned / data.total) * 100)) : 0,
      }))
      .sort((a, b) => a.semesterNumber - b.semesterNumber);

    return {
      completedList: completed,
      failedList: failed,
      inProgressList: inProgress,
      pendingList: pending,
      allCurriculumWithStatus: allWithStatus,
      creditsBySemester: creditsBySem,
    };
  }, [curriculum, history, subjects, totalSemestersCount]);

  if (!isOpen) return null;

  // Filter helper
  const filterMatches = (text: string, code?: string, semester?: number) => {
    if (selectedSemesterFilter !== 'all' && semester !== selectedSemesterFilter) {
      return false;
    }
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      text.toLowerCase().includes(term) ||
      (code && code.toLowerCase().includes(term))
    );
  };

  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLDivElement | null>(null);

  const handlePrint = () => {
    openPdfFromElement(printableRef.current, {
      title: 'Indicadores de Evolução Académica',
      subtitle: `${profile.fullName} (${profile.studentNumber}) — ${profile.courseName}`,
      fileName: `indicadores_evolucao_${profile.studentNumber || 'sigpa'}.pdf`,
      justifyText: true,
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div
        ref={printableRef}
        className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] printable-document"
      >
        <DocumentHeader
          documentTitle="Indicadores de Evolução Académica"
          metaLine={`Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · Média Global: ${indicators.overallAverage ?? '—'}`}
          className="px-6 pt-5 mb-0"
        />

        {/* Top Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-blue-900 to-indigo-900 text-white flex items-start justify-between gap-4 no-print">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/15 text-blue-100 border border-white/20">
                Auditoria do Percurso Académico
              </span>
              <span className="text-xs text-blue-200 font-mono">
                {profile.universityAcronym} · {profile.regime}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-1 text-white">
              Indicadores de Evolução Académica
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 mt-0.5">
              {profile.fullName} ({profile.studentNumber}) — {profile.courseName}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={handlePrint}
              title="Imprimir Relatório de Evolução em PDF"
              className="p-2 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
            >
              <Printer className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Fechar"
              className="p-2 text-blue-100 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="border-b border-slate-200 bg-slate-50/80 px-6 pt-3 flex items-center justify-between gap-2 overflow-x-auto scrollbar-none no-print">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('concluidas')}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-all border-b-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'concluidas'
                  ? 'bg-white border-emerald-600 text-emerald-800 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Concluídas</span>
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-mono bg-emerald-100 text-emerald-800">
                {completedList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('pendentes')}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-all border-b-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'pendentes'
                  ? 'bg-white border-blue-900 text-blue-900 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Pendentes</span>
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-mono bg-amber-100 text-amber-900">
                {pendingList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reprovadas')}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-all border-b-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'reprovadas'
                  ? 'bg-white border-red-600 text-red-800 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <span>Reprovadas</span>
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-mono ${
                  failedList.length > 0
                    ? 'bg-red-100 text-red-800 font-bold'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {failedList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('creditos')}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-all border-b-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'creditos'
                  ? 'bg-white border-indigo-600 text-indigo-900 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Award className="w-4 h-4 text-indigo-600" />
              <span>Créditos & ECTS</span>
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-mono bg-indigo-100 text-indigo-900">
                {indicators.earnedCredits}/{indicators.totalCurriculumCredits}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('todas')}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-t-lg transition-all border-b-2 cursor-pointer whitespace-nowrap ${
                activeTab === 'todas'
                  ? 'bg-white border-slate-700 text-slate-900 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4 text-slate-700" />
              <span>Total do Plano</span>
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[11px] font-mono bg-slate-200 text-slate-800">
                {curriculum.length}
              </span>
            </button>
          </div>
        </div>

        {/* Filters and Search Bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 no-print">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar por nome da disciplina ou código..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
              >
                Limpar
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500 shrink-0" />
            <select
              value={selectedSemesterFilter}
              onChange={(e) =>
                setSelectedSemesterFilter(
                  e.target.value === 'all' ? 'all' : Number(e.target.value)
                )
              }
              className="px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 cursor-pointer"
            >
              <option value="all">Todos os Semestres</option>
              {Array.from({ length: totalSemestersCount }).map((_, i) => {
                const sem = i + 1;
                const info = getLevelAndSemester(sem, profile);
                return (
                  <option key={sem} value={sem}>
                    {sem}º Semestre ({info.level}º Ano · {info.semInLevel}º Sem.)
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Tab Body (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* TAB 1: CONCLUÍDAS */}
          {activeTab === 'concluidas' && (
            <div className="space-y-5">
              {/* Metric Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                  <p className="text-xs font-semibold text-emerald-800">Cadeiras Aprovadas</p>
                  <p className="text-2xl font-bold font-mono text-emerald-900 mt-1">
                    {completedList.length}
                    <span className="text-xs font-normal text-emerald-700 ml-1">
                      de {curriculum.length || completedList.length} previstas
                    </span>
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-1">
                    {indicators.completionPercentage}% do total curricular concluído
                  </p>
                </div>

                <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl">
                  <p className="text-xs font-semibold text-blue-800">Créditos Obtidos com Sucesso</p>
                  <p className="text-2xl font-bold font-mono text-blue-900 mt-1">
                    {indicators.earnedCredits}
                    <span className="text-xs font-normal text-blue-700 ml-1">
                      / {indicators.totalCurriculumCredits} ECTS
                    </span>
                  </p>
                  <p className="text-[11px] text-blue-700 mt-1">
                    Conformes o Sistema Nacional de Acumulação e Transferência de Créditos
                  </p>
                </div>

                <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl">
                  <p className="text-xs font-semibold text-indigo-800">Média Geral Ponderada</p>
                  <p className="text-2xl font-bold font-mono text-indigo-900 mt-1">
                    {indicators.overallAverage !== null ? `${indicators.overallAverage}` : '—'}
                    <span className="text-xs font-normal text-indigo-700 ml-1">/ 20 valores</span>
                  </p>
                  <p className="text-[11px] text-indigo-700 mt-1">
                    Calculada com base na escala académica moçambicana (0 a 20)
                  </p>
                </div>
              </div>

              {/* Course Table */}
              {(() => {
                const filtered = completedList.filter((c) =>
                  filterMatches(c.name, c.code, c.semesterNumber)
                );

                if (filtered.length === 0) {
                  return (
                    <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-xl text-slate-500 space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="text-sm font-medium text-slate-700">
                        Nenhuma cadeira concluída encontrada com os filtros aplicados.
                      </p>
                      <p className="text-xs text-slate-500">
                        As cadeiras aprovadas e validadas na pauta de notas surgirão listadas aqui com suas notas finais e créditos.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider text-[11px]">
                            <th className="py-3 px-4">Código</th>
                            <th className="py-3 px-4">Nome da Cadeira</th>
                            <th className="py-3 px-4 text-center">Nível / Semestre</th>
                            <th className="py-3 px-4 text-center">Créditos</th>
                            <th className="py-3 px-4 text-center">Freq.</th>
                            <th className="py-3 px-4 text-center">Exame</th>
                            <th className="py-3 px-4 text-center">Nota Final</th>
                            <th className="py-3 px-4 text-center">Resultado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filtered.map((c, idx) => {
                            const levelInfo = getLevelAndSemester(c.semesterNumber, profile);
                            const gradeHigh = (c.finalGrade ?? 0) >= 14;

                            return (
                              <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                <td className="py-3 px-4 font-mono font-medium text-blue-900">
                                  {c.code || '—'}
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-semibold text-slate-900">{c.name}</p>
                                  {c.lecturerName && (
                                    <p className="text-[11px] text-slate-500">Docente: {c.lecturerName}</p>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-center font-mono">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                    {levelInfo.level}º Ano · {levelInfo.semInLevel}º Sem.
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">
                                  {c.credits} ECTS
                                </td>
                                <td className="py-3 px-4 text-center font-mono text-slate-600">
                                  {c.frequencyGrade !== undefined && c.frequencyGrade !== null
                                    ? Number(c.frequencyGrade).toFixed(1)
                                    : '—'}
                                </td>
                                <td className="py-3 px-4 text-center font-mono text-slate-600">
                                  {c.examGrade !== undefined && c.examGrade !== null
                                    ? Number(c.examGrade).toFixed(1)
                                    : '—'}
                                </td>
                                <td className="py-3 px-4 text-center font-mono font-bold">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-xs ${
                                      gradeHigh
                                        ? 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300'
                                        : 'bg-emerald-50 text-emerald-800'
                                    }`}
                                  >
                                    {c.finalGrade !== null ? Math.round(Number(c.finalGrade)) : '—'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    Aprovado
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2: PENDENTES */}
          {activeTab === 'pendentes' && (
            <div className="space-y-5">
              {/* Overview Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl">
                  <p className="text-xs font-semibold text-amber-800">Cadeiras Pendentes</p>
                  <p className="text-2xl font-bold font-mono text-amber-900 mt-1">
                    {pendingList.length}
                    <span className="text-xs font-normal text-amber-700 ml-1">por concluir</span>
                  </p>
                  <p className="text-[11px] text-amber-700 mt-1">
                    {inProgressList.length} em frequência este semestre
                  </p>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-xs font-semibold text-slate-700">Créditos Restantes</p>
                  <p className="text-2xl font-bold font-mono text-slate-900 mt-1">
                    {Math.max(0, indicators.totalCurriculumCredits - indicators.earnedCredits)}
                    <span className="text-xs font-normal text-slate-500 ml-1">ECTS a obter</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Necessários para concessão do grau de {profile.academicDegree}
                  </p>
                </div>

                <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl">
                  <p className="text-xs font-semibold text-blue-800">Semestres Restantes</p>
                  <p className="text-2xl font-bold font-mono text-blue-900 mt-1">
                    {Math.max(0, totalSemestersCount - profile.currentSemester + 1)}
                    <span className="text-xs font-normal text-blue-700 ml-1">estimados</span>
                  </p>
                  <p className="text-[11px] text-blue-700 mt-1">
                    Nível actual: {getLevelAndSemester(profile.currentSemester, profile).level}º Ano
                  </p>
                </div>
              </div>

              {/* Table of pending subjects */}
              {(() => {
                const filtered = pendingList.filter((p) =>
                  filterMatches(p.course.name, p.course.code, p.course.semesterNumber)
                );

                if (filtered.length === 0) {
                  return (
                    <div className="p-12 text-center border-2 border-dashed border-emerald-200 bg-emerald-50/30 rounded-xl space-y-2">
                      <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                      <h3 className="text-base font-bold text-emerald-900">
                        Nenhuma cadeira pendente no plano curricular!
                      </h3>
                      <p className="text-xs text-emerald-800 max-w-md mx-auto">
                        Todas as cadeiras previstas para a sua matriz curricular foram concluídas com sucesso.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider text-[11px]">
                            <th className="py-3 px-4">Código</th>
                            <th className="py-3 px-4">Nome da Cadeira</th>
                            <th className="py-3 px-4 text-center">Nível / Semestre</th>
                            <th className="py-3 px-4 text-center">Tipo</th>
                            <th className="py-3 px-4 text-center">Créditos</th>
                            <th className="py-3 px-4 text-center">Carga Horária</th>
                            <th className="py-3 px-4 text-center">Estado Actual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filtered.map((item, idx) => {
                            const levelInfo = getLevelAndSemester(item.course.semesterNumber, profile);
                            const isCurrentSemester = item.course.semesterNumber === profile.currentSemester;

                            return (
                              <tr
                                key={idx}
                                className={`transition-colors ${
                                  item.status === 'em_curso'
                                    ? 'bg-amber-50/50 hover:bg-amber-50'
                                    : item.status === 'reprovada'
                                    ? 'bg-red-50/40 hover:bg-red-50/60'
                                    : 'hover:bg-slate-50/70'
                                }`}
                              >
                                <td className="py-3 px-4 font-mono font-medium text-blue-900">
                                  {item.course.code || '—'}
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-semibold text-slate-900">{item.course.name}</p>
                                  {item.course.prerequisites && item.course.prerequisites.length > 0 && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                      Precedências: {item.course.prerequisites.join(', ')}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-center font-mono">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                    {levelInfo.level}º Ano · {levelInfo.semInLevel}º Sem.
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                                    {item.course.courseType || 'Obrigatória'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">
                                  {item.course.credits} ECTS
                                </td>
                                <td className="py-3 px-4 text-center font-mono text-slate-600">
                                  {item.course.workloadHours || item.course.credits * 25}h
                                </td>
                                <td className="py-3 px-4 text-center">
                                  {item.status === 'em_curso' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-900">
                                      <Clock className="w-3 h-3 text-blue-700" />
                                      Em Curso (Inscrito)
                                    </span>
                                  ) : item.status === 'reprovada' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800">
                                      <AlertTriangle className="w-3 h-3 text-red-600" />
                                      Cadeira em Atraso
                                    </span>
                                  ) : isCurrentSemester ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800">
                                      Recomendada Agora
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                                      Por Cursar
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: REPROVADAS */}
          {activeTab === 'reprovadas' && (
            <div className="space-y-5">
              {failedList.length === 0 ? (
                <div className="p-12 text-center border-2 border-dashed border-emerald-300 bg-emerald-50/50 rounded-2xl space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                  </div>
                  <h3 className="text-lg font-bold text-emerald-950">
                    Excelente! Sem Cadeiras Reprovadas
                  </h3>
                  <p className="text-xs text-emerald-800 max-w-lg mx-auto leading-relaxed">
                    Não existem disciplinas em situação de reprovação ou retenção no seu cadastro académico. Mantenha o seu aproveitamento contínuo nas provas e exames.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Warning banner */}
                  <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-red-900 leading-relaxed">
                      <p className="font-bold text-sm">
                        Atenção Institucional (§24 do Regulamento Académico)
                      </p>
                      <p className="mt-1">
                        As disciplinas abaixo exigem regularização através de <strong>Exame de Recorrência</strong> ou <strong>Inscrição como Cadeira em Atraso</strong> no semestre letivo homólogo. Disciplinas com reprovação podem bloquear cadeiras dependentes de precedência curricular.
                      </p>
                    </div>
                  </div>

                  {/* Failed table */}
                  {(() => {
                    const filtered = failedList.filter((f) =>
                      filterMatches(f.name, f.code, f.semesterNumber)
                    );

                    return (
                      <div className="border border-red-200 rounded-xl overflow-hidden shadow-xs">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-red-50/80 border-b border-red-200 text-red-900 font-semibold uppercase tracking-wider text-[11px]">
                                <th className="py-3 px-4">Código</th>
                                <th className="py-3 px-4">Nome da Cadeira</th>
                                <th className="py-3 px-4 text-center">Semestre Cursado</th>
                                <th className="py-3 px-4 text-center">Créditos</th>
                                <th className="py-3 px-4 text-center">Freq.</th>
                                <th className="py-3 px-4 text-center">Exame</th>
                                <th className="py-3 px-4 text-center">Nota Final</th>
                                <th className="py-3 px-4 text-center">Situação Académica</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-red-100 bg-white">
                              {filtered.map((f, idx) => {
                                const levelInfo = getLevelAndSemester(f.semesterNumber, profile);
                                const isEligibleRecurrence =
                                  (f.finalGrade ?? 0) >= 7.0 && (f.finalGrade ?? 0) < 9.5;

                                return (
                                  <tr key={idx} className="hover:bg-red-50/40 transition-colors">
                                    <td className="py-3 px-4 font-mono font-medium text-red-900">
                                      {f.code || '—'}
                                    </td>
                                    <td className="py-3 px-4">
                                      <p className="font-semibold text-slate-900">{f.name}</p>
                                    </td>
                                    <td className="py-3 px-4 text-center font-mono">
                                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                        {levelInfo.level}º Ano · {levelInfo.semInLevel}º Sem.
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">
                                      {f.credits} ECTS
                                    </td>
                                    <td className="py-3 px-4 text-center font-mono text-slate-600">
                                      {f.frequencyGrade !== undefined && f.frequencyGrade !== null
                                        ? Number(f.frequencyGrade).toFixed(1)
                                        : '—'}
                                    </td>
                                    <td className="py-3 px-4 text-center font-mono text-slate-600">
                                      {f.examGrade !== undefined && f.examGrade !== null
                                        ? Number(f.examGrade).toFixed(1)
                                        : '—'}
                                    </td>
                                    <td className="py-3 px-4 text-center font-mono font-bold text-red-700">
                                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-xs">
                                        {f.finalGrade !== null ? Math.round(Number(f.finalGrade)) : '—'}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 text-center">
                                      {isEligibleRecurrence ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                                          Admitido a Recorrência
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800">
                                          Cadeira em Atraso
                                        </span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CRÉDITOS & ECTS */}
          {activeTab === 'creditos' && (
            <div className="space-y-6">
              {/* Big Credit Summary Card */}
              <div className="bg-gradient-to-br from-indigo-900 to-blue-900 text-white p-6 rounded-2xl shadow-md">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div>
                    <span className="text-xs uppercase font-semibold text-indigo-200 tracking-wider">
                      Sistema Nacional de Acumulação e Transferência de Créditos (SNATCA)
                    </span>
                    <h2 className="text-2xl font-bold mt-1">Integralização de Créditos Académicos</h2>
                    <p className="text-xs text-indigo-100 mt-1 max-w-xl">
                      Cursos de {profile.academicDegree} ({profile.courseDurationYears} anos) requerem a conclusão integral de {indicators.totalCurriculumCredits} créditos formativos.
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-4xl font-extrabold font-mono text-white">
                      {indicators.earnedCredits}
                      <span className="text-xl font-normal text-indigo-200 ml-1">
                        / {indicators.totalCurriculumCredits}
                      </span>
                    </p>
                    <p className="text-xs font-semibold text-indigo-200 mt-1">
                      {indicators.completionPercentage}% dos Créditos Totais Obtidos
                    </p>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-5">
                  <div className="w-full h-3 bg-white/20 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all duration-500 shadow-sm"
                      style={{ width: `${indicators.completionPercentage}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-indigo-200 mt-1.5 font-mono">
                    <span>0 ECTS</span>
                    <span>{Math.round(indicators.totalCurriculumCredits / 2)} ECTS (50%)</span>
                    <span>{indicators.totalCurriculumCredits} ECTS (100%)</span>
                  </div>
                </div>
              </div>

              {/* Progress per semester breakdown */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-900" />
                  <span>Distribuição e Integralização por Semestre</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {creditsBySemester.map((item) => {
                    const info = getLevelAndSemester(item.semesterNumber, profile);
                    const isFullyCompleted = item.total > 0 && item.earned >= item.total;
                    const isPartial = item.earned > 0 && item.earned < item.total;

                    return (
                      <div
                        key={item.semesterNumber}
                        className={`p-4 border rounded-xl transition-all ${
                          isFullyCompleted
                            ? 'bg-emerald-50/50 border-emerald-200 shadow-xs'
                            : isPartial
                            ? 'bg-blue-50/50 border-blue-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold text-slate-800">
                            {item.semesterNumber}º Semestre
                          </p>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isFullyCompleted
                                ? 'bg-emerald-100 text-emerald-800'
                                : isPartial
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isFullyCompleted
                              ? '100% Concluído'
                              : isPartial
                              ? `${item.percentage}% Concluído`
                              : 'Pendente'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {info.level}º Ano Curricular · {info.semInLevel}º Semestre
                        </p>

                        <div className="flex items-baseline justify-between mt-3">
                          <p className="text-lg font-bold font-mono text-slate-900">
                            {item.earned}
                            <span className="text-xs font-normal text-slate-400">
                              /{item.total} ECTS
                            </span>
                          </p>
                          <span className="text-xs font-mono font-medium text-slate-600">
                            {item.percentage}%
                          </span>
                        </div>

                        <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isFullyCompleted
                                ? 'bg-emerald-600'
                                : 'bg-blue-900'
                            }`}
                            style={{ width: `${item.percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: TODAS AS CADEIRAS DO PLANO */}
          {activeTab === 'todas' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Matriz Curricular Completa do Curso
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {curriculum.length} cadeiras catalogadas em {totalSemestersCount} semestres lectivos.
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Concluída ({completedList.length})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    <Clock className="w-3 h-3 text-blue-600" /> Em Curso ({inProgressList.length})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-800 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                    <AlertTriangle className="w-3 h-3 text-red-600" /> Reprovada ({failedList.length})
                  </span>
                </div>
              </div>

              {(() => {
                const filtered = allCurriculumWithStatus.filter((item) =>
                  filterMatches(item.course.name, item.course.code, item.course.semesterNumber)
                );

                if (filtered.length === 0) {
                  return (
                    <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-xl text-slate-500">
                      Nenhuma disciplina localizada com os critérios actuais.
                    </div>
                  );
                }

                return (
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold uppercase tracking-wider text-[11px]">
                            <th className="py-3 px-4">Código</th>
                            <th className="py-3 px-4">Disciplina</th>
                            <th className="py-3 px-4 text-center">Nível / Semestre</th>
                            <th className="py-3 px-4 text-center">Tipo</th>
                            <th className="py-3 px-4 text-center">Créditos</th>
                            <th className="py-3 px-4 text-center">Nota Final</th>
                            <th className="py-3 px-4 text-center">Situação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filtered.map((item, idx) => {
                            const levelInfo = getLevelAndSemester(item.course.semesterNumber, profile);

                            return (
                              <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                                <td className="py-3 px-4 font-mono font-medium text-blue-900">
                                  {item.course.code || '—'}
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-semibold text-slate-900">{item.course.name}</p>
                                  {item.course.prerequisites && item.course.prerequisites.length > 0 && (
                                    <p className="text-[11px] text-slate-500">
                                      Precedências: {item.course.prerequisites.join(', ')}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-center font-mono">
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                    {levelInfo.level}º Ano · {levelInfo.semInLevel}º Sem.
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center">
                                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700">
                                    {item.course.courseType || 'Obrigatória'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center font-mono font-semibold text-slate-800">
                                  {item.course.credits} ECTS
                                </td>
                                <td className="py-3 px-4 text-center font-mono font-bold">
                                  {item.status === 'concluida' ? (
                                    <span className="text-emerald-700">
                                      {item.details?.finalGrade !== null
                                        ? Math.round(Number(item.details.finalGrade))
                                        : 'Aprov.'}
                                    </span>
                                  ) : item.status === 'reprovada' ? (
                                    <span className="text-red-700">
                                      {item.details?.finalGrade !== null
                                        ? Math.round(Number(item.details.finalGrade))
                                        : 'Reprov.'}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 font-normal">—</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-center">
                                  {item.status === 'concluida' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Aprovado
                                    </span>
                                  ) : item.status === 'em_curso' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-900">
                                      <Clock className="w-3 h-3 text-blue-700" /> Em Curso
                                    </span>
                                  ) : item.status === 'reprovada' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800">
                                      <AlertTriangle className="w-3 h-3 text-red-600" /> Reprovado
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                                      Por Cursar
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 no-print">
          <div>
            <span>Conforme as Normas e Pautas Oficiais de Avaliação Académica</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
            >
              Fechar Detalhes
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
