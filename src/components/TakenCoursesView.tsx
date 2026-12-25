import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardEdit,
  FileWarning,
  Filter,
  ListChecks,
  Printer,
  Search,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import { AppView, SubjectResult } from '../types/academic';
import { getLevelAndSemester } from '../utils/academicLevels';
import { DocumentHeader } from './DocumentHeader';
import { LecturerContactInfo } from './LecturerContactInfo';

type GradeFilterTab = 'all' | 'without_grade' | 'with_grade' | 'approved' | 'failed';

interface TakenCourseRow {
  key: string;
  semesterId: string;
  semesterNumber: number;
  academicYear: string;
  semesterStatus: string;
  courseCode: string;
  courseName: string;
  credits: number;
  lecturerName: string;
  lecturerCategory: string;
  lecturerContact: string;
  frequencyGrade: number | null;
  normalExamGrade: number | null;
  recurrenceExamGrade: number | null;
  examGrade: number | null;
  finalGrade: number | null;
  result: SubjectResult;
  isLocked: boolean;
  hasFinalGrade: boolean;
  hasOnlyFrequency: boolean;
}

export function TakenCoursesView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    semesters,
    subjects,
    history,
    setSelectedSemesterNumber,
  } = useAcademic();
  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLDivElement | null>(null);

  const [filterTab, setFilterTab] = useState<GradeFilterTab>('all');
  const [semesterFilter, setSemesterFilter] = useState<number | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const semesterMap = useMemo(() => {
    const map = new Map<number, { academicYear: string; status: string }>();
    for (const s of semesters) {
      map.set(s.semesterNumber, { academicYear: s.academicYear, status: s.status });
    }
    return map;
  }, [semesters]);

  const takenCourses = useMemo<TakenCourseRow[]>(() => {
    const rowsMap = new Map<string, TakenCourseRow>();

    // First, add all attended semester subjects
    for (const subj of subjects) {
      const semMeta = semesterMap.get(subj.semesterNumber);
      const key = `${subj.semesterNumber}_${subj.courseCode.toUpperCase()}`;
      const hasFinalGrade = subj.finalGrade !== null && !Number.isNaN(subj.finalGrade);
      const hasOnlyFrequency =
        !hasFinalGrade &&
        subj.frequencyGrade !== null &&
        !Number.isNaN(subj.frequencyGrade);

      rowsMap.set(key, {
        key,
        semesterId: subj.semesterId,
        semesterNumber: subj.semesterNumber,
        academicYear: semMeta?.academicYear || '—',
        semesterStatus: semMeta?.status || 'validated',
        courseCode: subj.courseCode,
        courseName: subj.courseName,
        credits: subj.credits,
        lecturerName: subj.lecturerName,
        lecturerCategory: subj.lecturerCategory,
        lecturerContact: subj.lecturerContact,
        frequencyGrade: subj.frequencyGrade,
        normalExamGrade: subj.normalExamGrade,
        recurrenceExamGrade: subj.recurrenceExamGrade,
        examGrade: subj.examGrade,
        finalGrade: subj.finalGrade,
        result: subj.result,
        isLocked: subj.isLocked,
        hasFinalGrade,
        hasOnlyFrequency,
      });
    }

    // Merge history entries that might exist for closed semesters not already covered
    for (const h of history) {
      const key = `${h.semesterNumber}_${h.courseCode.toUpperCase()}`;
      const existing = rowsMap.get(key);
      if (!existing) {
        rowsMap.set(key, {
          key,
          semesterId: h.semesterId,
          semesterNumber: h.semesterNumber,
          academicYear: h.academicYear,
          semesterStatus: 'closed',
          courseCode: h.courseCode,
          courseName: h.courseName,
          credits: h.credits,
          lecturerName: h.lecturerName,
          lecturerCategory: '',
          lecturerContact: '',
          frequencyGrade: h.frequencyGrade,
          normalExamGrade: h.examGrade,
          recurrenceExamGrade: null,
          examGrade: h.examGrade,
          finalGrade: h.finalGrade,
          result: h.result,
          isLocked: true,
          hasFinalGrade: true,
          hasOnlyFrequency: false,
        });
      }
    }

    return Array.from(rowsMap.values()).sort((a, b) => {
      if (a.semesterNumber !== b.semesterNumber) {
        return a.semesterNumber - b.semesterNumber;
      }
      return a.courseName.localeCompare(b.courseName);
    });
  }, [subjects, history, semesterMap]);

  const stats = useMemo(() => {
    const total = takenCourses.length;
    const withGrade = takenCourses.filter((c) => c.hasFinalGrade).length;
    const withoutGrade = takenCourses.filter((c) => !c.hasFinalGrade).length;
    const approved = takenCourses.filter((c) => c.result === 'Aprovado').length;
    const failed = takenCourses.filter(
      (c) => c.result === 'Reprovado' || c.result === 'Admitido a recorrência'
    ).length;
    return { total, withGrade, withoutGrade, approved, failed };
  }, [takenCourses]);

  const availableSemesters = useMemo(() => {
    const nums = Array.from(new Set(takenCourses.map((c) => c.semesterNumber))).sort(
      (a: number, b: number) => a - b
    );
    return nums;
  }, [takenCourses]);

  const filteredCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return takenCourses.filter((item) => {
      if (semesterFilter !== 'all' && item.semesterNumber !== semesterFilter) {
        return false;
      }
      if (filterTab === 'without_grade' && item.hasFinalGrade) return false;
      if (filterTab === 'with_grade' && !item.hasFinalGrade) return false;
      if (filterTab === 'approved' && item.result !== 'Aprovado') return false;
      if (
        filterTab === 'failed' &&
        item.result !== 'Reprovado' &&
        item.result !== 'Admitido a recorrência'
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.courseCode} ${item.courseName} ${item.lecturerName} ${item.academicYear}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [takenCourses, semesterFilter, filterTab, searchTerm]);

  if (!profile) return null;

  const handleGoToGrades = (semesterNumber: number) => {
    setSelectedSemesterNumber(semesterNumber);
    onNavigate('grades');
  };

  return (
    <div ref={printableRef} className="space-y-6 printable-document">
      <DocumentHeader
        documentTitle="Consulta de Cadeiras Já Feitas (Com e Sem Notas)"
        metaLine={`Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · ${profile.courseName}`}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ListChecks className="w-6 h-6 text-blue-900 shrink-0" />
            <span>Cadeiras Já Feitas — Com e Sem Notas</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Consulte todas as disciplinas já frequentadas e identifique rapidamente quais possuem nota lançada e quais estão sem classificação final.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              openPdfFromElement(printableRef.current, {
                title: 'Cadeiras Já Feitas — Com e Sem Notas',
                subtitle: `Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · ${profile.courseName}`,
                fileName: `cadeiras_feitas_${profile.studentNumber || 'sigpa'}.pdf`,
                justifyText: true,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Lista</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('grades')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
          >
            <span>Avaliações e Notas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Summary Cards (clicáveis para filtrar) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setFilterTab('all')}
          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
            filterTab === 'all'
              ? 'bg-blue-50/70 border-blue-900/30 ring-1 ring-blue-900/20'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Total de Cadeiras Feitas</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
            {stats.total}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Em {availableSemesters.length} semestre(s)</p>
        </button>

        <button
          type="button"
          onClick={() => setFilterTab('with_grade')}
          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
            filterTab === 'with_grade'
              ? 'bg-emerald-50/80 border-emerald-500 ring-1 ring-emerald-500/30'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Com Nota Lançada</p>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
            {stats.withGrade}
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-1">
            {stats.approved} aprovada(s) · {stats.failed} reprov./rec.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilterTab('without_grade')}
          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
            filterTab === 'without_grade'
              ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-500/30'
              : stats.withoutGrade > 0
                ? 'bg-amber-50/40 border-amber-200 hover:bg-amber-50'
                : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-600">Sem Nota (Em Falta)</p>
            <FileWarning
              className={`w-4 h-4 ${stats.withoutGrade > 0 ? 'text-amber-600' : 'text-slate-400'}`}
            />
          </div>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              stats.withoutGrade > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {stats.withoutGrade}
          </p>
          <p className="text-[11px] text-slate-600 mt-1">
            {stats.withoutGrade > 0 ? 'Clique para ver pendentes de nota' : 'Todas com nota lançada'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilterTab('approved')}
          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
            filterTab === 'approved'
              ? 'bg-blue-50/80 border-blue-500 ring-1 ring-blue-500/30'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium text-slate-500">Aprovadas</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-blue-900 mt-1">
            {stats.approved}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Taxa: {stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0}% do total feito
          </p>
        </button>
      </div>

      {/* Alerta se houver cadeiras já frequentadas sem nota */}
      {stats.withoutGrade > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Existem {stats.withoutGrade} cadeira(s) frequentada(s) sem classificação final registada.
              </p>
              <p className="text-amber-800 mt-0.5">
                Filtre por &ldquo;Sem Nota&rdquo; e utilize o botão &ldquo;Lançar Nota&rdquo; para actualizar as notas em falta antes de abrir uma nova inscrição.
              </p>
            </div>
          </div>
          {filterTab !== 'without_grade' && (
            <button
              type="button"
              onClick={() => setFilterTab('without_grade')}
              className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver Apenas Sem Nota ({stats.withoutGrade})
            </button>
          )}
        </div>
      )}

      {/* Filtros + Tabela */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Todas (${stats.total})` },
                { id: 'without_grade', label: `Sem Nota (${stats.withoutGrade})` },
                { id: 'with_grade', label: `Com Nota (${stats.withGrade})` },
                { id: 'approved', label: `Aprovadas (${stats.approved})` },
                { id: 'failed', label: `Reprov. / Recorr. (${stats.failed})` },
              ] as Array<{ id: GradeFilterTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-blue-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={semesterFilter}
                onChange={(e) =>
                  setSemesterFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
              >
                <option value="all">Todos os Níveis / Semestres</option>
                {availableSemesters.map((num) => {
                  const lvl = getLevelAndSemester(num, profile);
                  const semMeta = semesterMap.get(num);
                  return (
                    <option key={num} value={num}>
                      {lvl.level}º Ano · {lvl.semInLevel}º Sem. ({num}º)
                      {semMeta?.academicYear ? ` — ${semMeta.academicYear}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Pesquisar cadeira ou docente..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg w-full sm:w-56"
              />
            </div>
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              {takenCourses.length === 0
                ? 'Ainda não existem cadeiras frequentadas registadas.'
                : 'Nenhuma cadeira encontrada para os filtros seleccionados.'}
            </p>
            <p className="text-xs text-slate-500">
              {takenCourses.length === 0
                ? 'Valide uma inscrição semestral ou importe a sua Declaração de Notas para consultar as cadeiras feitas.'
                : 'Altere o filtro de notas, semestre ou pesquisa.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Nível / Sem.</th>
                  <th className="py-3 px-3">Disciplina</th>
                  <th className="py-3 px-3">Estado da Nota</th>
                  <th className="py-3 px-3 text-center">Freq.</th>
                  <th className="py-3 px-3 text-center">Ex. Norm.</th>
                  <th className="py-3 px-3 text-center">Recorr.</th>
                  <th className="py-3 px-3 text-center">Nota Final</th>
                  <th className="py-3 px-3">Resultado</th>
                  <th className="py-3 px-4 text-right no-print">Acção</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCourses.map((row) => {
                  const lvl = getLevelAndSemester(row.semesterNumber, profile);
                  return (
                    <tr
                      key={row.key}
                      className={`hover:bg-slate-50/70 ${
                        !row.hasFinalGrade ? 'bg-amber-50/25' : ''
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-medium text-slate-900 tabular-nums">
                          {lvl.level}º Ano · {lvl.semInLevel}º Sem.
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {row.semesterNumber}º Sem. · {row.academicYear}
                        </p>
                      </td>

                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-900">{row.courseName}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {row.courseCode} · {row.credits} cr.
                        </p>
                        <LecturerContactInfo
                          lecturerName={row.lecturerName}
                          lecturerCategory={row.lecturerCategory}
                          lecturerContact={row.lecturerContact}
                          compact
                          className="mt-1"
                        />
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {row.hasFinalGrade ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Com Nota
                          </span>
                        ) : row.hasOnlyFrequency ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <AlertTriangle className="w-3 h-3" />
                            Sem Exame / Final
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            <FileWarning className="w-3 h-3" />
                            Sem Nota
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-700">
                        {row.frequencyGrade !== null ? row.frequencyGrade : '—'}
                      </td>

                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-700">
                        {row.normalExamGrade !== null ? row.normalExamGrade : '—'}
                      </td>

                      <td className="py-3 px-3 text-center font-mono tabular-nums text-slate-700">
                        {row.recurrenceExamGrade !== null ? row.recurrenceExamGrade : '—'}
                      </td>

                      <td
                        className={`py-3 px-3 text-center font-mono tabular-nums font-semibold ${
                          row.finalGrade === null
                            ? 'text-amber-700'
                            : row.finalGrade < 9.5
                              ? 'text-red-600'
                              : 'text-emerald-700'
                        }`}
                      >
                        {row.finalGrade !== null ? Math.round(row.finalGrade) : '—'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-medium">
                        <span
                          className={
                            row.result === 'Aprovado'
                              ? 'text-emerald-700'
                              : row.result === 'Reprovado'
                                ? 'text-red-700'
                                : row.result === 'Admitido a recorrência'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                          }
                        >
                          {row.result}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => handleGoToGrades(row.semesterNumber)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                            !row.hasFinalGrade && !row.isLocked
                              ? 'bg-blue-900 text-white hover:bg-blue-950'
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <ClipboardEdit className="w-3.5 h-3.5" />
                          <span>
                            {row.isLocked
                              ? 'Ver Pauta'
                              : row.hasFinalGrade
                                ? 'Editar'
                                : 'Lançar Nota'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
