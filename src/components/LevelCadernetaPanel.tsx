import { useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, FileEdit, FileUp, Printer, Search } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import { AppView, SubjectResult } from '../types/academic';
import { getEnrolledSemesters, getLevelAndSemester } from '../utils/academicLevels';
import { isBacklogSubjectAttempt, isTransversalSubject } from '../utils/academicEngine';
import { GradeDeclarationImportModal } from './GradeDeclarationImportModal';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

interface CadernetaRow {
  key: string;
  courseCode: string;
  courseName: string;
  level: number;
  semesterNumber: number;
  academicYear: string;
  credits: number;
  lecturerName: string;
  lecturerCategory: string;
  lecturerContact: string;
  mediaFreq: number | null;
  obs: string;
  exameNormal: number | null;
  exameRecor: number | null;
  mediaFinal: number | null;
  resultadoFinal: Exclude<SubjectResult, 'Pendente'> | '';
  completionYear: string;
  completionNote?: string;
  isBacklog?: boolean;
  subjectId?: string;
  canEditGrades: boolean;
  courseType?: string;
  isEnrollmentConfirmed: boolean;
  isTransversal: boolean;
}

function extractFourDigitYear(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = value.trim().match(/\b(19|20)\d{2}\b/);
    return match ? match[0] : '';
  }
  if (typeof value === 'number' && value >= 1900 && value <= 2100) {
    return String(Math.trunc(value));
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return String(value.getFullYear());
  }
  if (typeof value === 'object') {
    const ts = value as { toDate?: () => Date; seconds?: number };
    if (typeof ts.toDate === 'function') {
      const d = ts.toDate();
      if (!Number.isNaN(d.getTime())) return String(d.getFullYear());
    }
    if (typeof ts.seconds === 'number') {
      const d = new Date(ts.seconds * 1000);
      if (!Number.isNaN(d.getTime())) return String(d.getFullYear());
    }
  }
  return '';
}

function normalizeCourseLookupKey(code: string, name: string): string {
  const cleanCode = (code || '').trim().toUpperCase();
  if (cleanCode) return `CODE:${cleanCode}`;
  return `NAME:${(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;
}

function formatGradeCell(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '';
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

function computeObservation(params: {
  mediaFreq: number | null;
  exameNormal: number | null;
  exameRecor: number | null;
  mediaFinal: number | null;
  resultadoFinal: string;
}): string {
  const { mediaFreq, exameNormal, exameRecor, mediaFinal, resultadoFinal } = params;
  if (
    mediaFreq === null &&
    exameNormal === null &&
    exameRecor === null &&
    mediaFinal === null
  ) {
    return '';
  }

  if (
    exameNormal === null &&
    exameRecor === null &&
    mediaFinal !== null &&
    mediaFinal >= 9.5
  ) {
    return mediaFreq !== null && mediaFreq >= 14 ? 'Dispensado' : 'Aprovado';
  }

  if (
    mediaFreq !== null &&
    mediaFreq >= 14 &&
    exameNormal === null &&
    exameRecor === null
  ) {
    return 'Dispensado';
  }

  if (
    mediaFreq !== null &&
    mediaFreq < 7 &&
    exameNormal === null &&
    exameRecor === null &&
    mediaFinal === null &&
    resultadoFinal !== 'Aprovado'
  ) {
    return 'Excluído';
  }

  return 'Admitido';
}

export function LevelCadernetaPanel({
  onNavigate,
}: {
  onNavigate?: (view: AppView) => void;
}) {
  const {
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
  } = useAcademic();

  const [selectedLevelTab, setSelectedLevelTab] = useState<number | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const availableLevels = useMemo(() => {
    const lvls = new Set<number>();
    for (const c of curriculum) {
      lvls.add(Math.ceil(c.semesterNumber / 2));
    }
    if (lvls.size === 0) lvls.add(1);
    return Array.from(lvls).sort((a, b) => a - b);
  }, [curriculum]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const sem of getEnrolledSemesters(semesters)) {
      if (sem.academicYear) years.add(sem.academicYear);
    }
    for (const h of history) {
      if (h.academicYear) years.add(h.academicYear);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [semesters, history]);

  const rows = useMemo<CadernetaRow[]>(() => {
    if (!profile) return [];

    let targetSemesters: number[] = [];
    if (selectedLevelTab === 'all') {
      targetSemesters = Array.from(new Set(curriculum.map((c) => c.semesterNumber)));
      if (targetSemesters.length === 0) {
        targetSemesters = [1, 2, 3, 4, 5, 6, 7, 8];
      }
    } else {
      const sem1 = (selectedLevelTab - 1) * 2 + 1;
      const sem2 = (selectedLevelTab - 1) * 2 + 2;
      targetSemesters = [sem1, sem2];
    }

    const semesterYearMap = new Map<number, string>();
    const semesterStatusMap = new Map<number, string>();
    const semesterById = new Map<string, typeof semesters[number]>();
    const semesterByNum = new Map<number, typeof semesters[number]>();
    for (const sem of semesters) {
      const semDisplayYear =
        extractFourDigitYear(sem.enrollmentSlip?.academicYear) ||
        extractFourDigitYear(sem.academicYear) ||
        sem.academicYear;
      semesterYearMap.set(sem.semesterNumber, semDisplayYear);
      semesterStatusMap.set(sem.semesterNumber, sem.status);
      semesterById.set(sem.id, sem);
      semesterByNum.set(sem.semesterNumber, sem);
    }

    const resolveApprovalYear = (params: {
      academicYear?: string;
      semesterId?: string;
      semesterNumber: number;
      fallbackTimestamp?: unknown;
    }): string => {
      const sem =
        (params.semesterId ? semesterById.get(params.semesterId) : undefined) ||
        semesterByNum.get(params.semesterNumber);
      return (
        extractFourDigitYear(params.academicYear) ||
        extractFourDigitYear(sem?.enrollmentSlip?.academicYear) ||
        extractFourDigitYear(sem?.academicYear) ||
        extractFourDigitYear(sem?.closedAt) ||
        extractFourDigitYear(sem?.endDate) ||
        extractFourDigitYear(params.fallbackTimestamp) ||
        String(new Date().getFullYear())
      );
    };

    const approvedYearByKey = new Map<string, { year: string; semesterNumber: number }>();
    const approvedYearByName = new Map<string, { year: string; semesterNumber: number }>();

    const recordApproval = (
      code: string,
      name: string,
      year: string,
      semesterNumber: number
    ) => {
      if (!year) return;
      const key = normalizeCourseLookupKey(code, name);
      const normName = (name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      const prev = approvedYearByKey.get(key);
      if (!prev || Number(year) >= Number(prev.year)) {
        approvedYearByKey.set(key, { year, semesterNumber });
      }
      if (normName) {
        const prevName = approvedYearByName.get(normName);
        if (!prevName || Number(year) >= Number(prevName.year)) {
          approvedYearByName.set(normName, { year, semesterNumber });
        }
      }
    };

    for (const h of history) {
      if (h.result === 'Aprovado') {
        const yr = resolveApprovalYear({
          academicYear: h.academicYear,
          semesterId: h.semesterId,
          semesterNumber: h.semesterNumber,
          fallbackTimestamp: h.recordedAt,
        });
        recordApproval(h.courseCode, h.courseName, yr, h.semesterNumber);
      }
    }
    for (const subj of subjects) {
      if (subj.result === 'Aprovado') {
        const yr = resolveApprovalYear({
          semesterId: subj.semesterId,
          semesterNumber: subj.semesterNumber,
          fallbackTimestamp: subj.updatedAt,
        });
        recordApproval(subj.courseCode, subj.courseName, yr, subj.semesterNumber);
      }
    }

    const findLaterApproval = (code: string, name: string) => {
      const key = normalizeCourseLookupKey(code, name);
      const byKey = approvedYearByKey.get(key);
      if (byKey) return byKey;
      const normName = (name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      return normName ? approvedYearByName.get(normName) : undefined;
    };

    const rowMap = new Map<string, CadernetaRow>();

    // 1. Pre-populate from Curriculum for target semesters
    for (const c of curriculum) {
      if (!targetSemesters.includes(c.semesterNumber)) continue;
      const semYear = semesterYearMap.get(c.semesterNumber) || '';
      const semStatus = semesterStatusMap.get(c.semesterNumber) || 'not_started';
      const isEnrollmentConfirmed = semStatus === 'validated' || semStatus === 'closed';
      const isTransversal = isTransversalSubject(c.code, c.name, c.courseType);
      const key = `${c.semesterNumber}_${c.code.toUpperCase()}_${c.name.toLowerCase()}`;
      rowMap.set(key, {
        key,
        courseCode: c.code,
        courseName: c.name,
        level: Math.ceil(c.semesterNumber / 2),
        semesterNumber: c.semesterNumber,
        academicYear: semYear,
        credits: c.credits,
        lecturerName: '',
        lecturerCategory: '',
        lecturerContact: '',
        mediaFreq: null,
        obs: isTransversal ? (isEnrollmentConfirmed ? 'Participado' : 'Aguarda inscrição') : '',
        exameNormal: null,
        exameRecor: null,
        mediaFinal: null,
        resultadoFinal: isTransversal && isEnrollmentConfirmed ? 'Aprovado' : '',
        completionYear: isTransversal && isEnrollmentConfirmed ? extractFourDigitYear(semYear) : '',
        canEditGrades: false,
        courseType: c.courseType,
        isEnrollmentConfirmed,
        isTransversal,
      });
    }

    // 2. Merge SemesterSubjects
    for (const subj of subjects) {
      if (!targetSemesters.includes(subj.semesterNumber)) continue;
      const semYear = semesterYearMap.get(subj.semesterNumber) || '';
      const semStatus = semesterStatusMap.get(subj.semesterNumber) || 'not_started';
      const canEditGrades = semStatus === 'validated';

      const matchingKey = Array.from(rowMap.keys()).find((k) => {
        const existing = rowMap.get(k);
        return (
          existing &&
          existing.semesterNumber === subj.semesterNumber &&
          (existing.courseCode.toUpperCase() === subj.courseCode.toUpperCase() ||
            existing.courseName.toLowerCase() === subj.courseName.toLowerCase())
        );
      });

      const key =
        matchingKey ||
        `${subj.semesterNumber}_${subj.courseCode.toUpperCase()}_${subj.courseName.toLowerCase()}`;

      const existing = matchingKey ? rowMap.get(matchingKey) : undefined;
      const isEnrollmentConfirmed = semStatus === 'validated' || semStatus === 'closed';
      const isTransversal = isTransversalSubject(
        subj.courseCode,
        subj.courseName,
        existing?.courseType
      );
      const isBacklog = !isTransversal && isBacklogSubjectAttempt(subj, curriculum, subjects, history);
      const effectiveExam =
        subj.recurrenceExamGrade !== null
          ? subj.recurrenceExamGrade
          : subj.normalExamGrade !== null
            ? subj.normalExamGrade
            : subj.examGrade;
      const effectiveMediaFreq = isTransversal || isBacklog ? null : subj.frequencyGrade;
      const effectiveMediaFinal = isTransversal
        ? null
        : isBacklog
          ? effectiveExam !== null
            ? Math.round(effectiveExam)
            : null
          : subj.finalGrade !== null
            ? Math.round(subj.finalGrade)
            : null;

      const resultadoFinal: CadernetaRow['resultadoFinal'] = isTransversal
        ? isEnrollmentConfirmed
          ? 'Aprovado'
          : ''
        : isBacklog
          ? effectiveMediaFinal === null
            ? ''
            : effectiveMediaFinal >= 9.5
              ? 'Aprovado'
              : subj.recurrenceExamGrade === null && effectiveMediaFinal >= 7
                ? 'Admitido a recorrência'
                : 'Reprovado'
          : subj.result === 'Pendente'
            ? ''
            : subj.result;

      const obs = isTransversal
        ? isEnrollmentConfirmed
          ? 'Participado'
          : 'Aguarda inscrição'
        : isBacklog
          ? 'Em Atraso'
          : computeObservation({
              mediaFreq: effectiveMediaFreq,
              exameNormal: subj.normalExamGrade,
              exameRecor: subj.recurrenceExamGrade,
              mediaFinal: effectiveMediaFinal,
              resultadoFinal,
            });

      const completionYear =
        resultadoFinal === 'Aprovado'
          ? resolveApprovalYear({
              academicYear: semYear,
              semesterId: subj.semesterId,
              semesterNumber: subj.semesterNumber,
              fallbackTimestamp: subj.updatedAt,
            })
          : '';

      rowMap.set(key, {
        key,
        courseCode: subj.courseCode,
        courseName: subj.courseName,
        level: Math.ceil(subj.semesterNumber / 2),
        semesterNumber: subj.semesterNumber,
        academicYear: semYear,
        credits: subj.credits,
        lecturerName: subj.lecturerName || '',
        lecturerCategory: subj.lecturerCategory || '',
        lecturerContact: subj.lecturerContact || '',
        mediaFreq: effectiveMediaFreq,
        obs,
        exameNormal: isTransversal ? null : subj.normalExamGrade,
        exameRecor: isTransversal ? null : subj.recurrenceExamGrade,
        mediaFinal: effectiveMediaFinal,
        resultadoFinal,
        completionYear,
        isBacklog,
        subjectId: subj.id,
        canEditGrades: !isTransversal && canEditGrades,
        courseType: existing?.courseType,
        isEnrollmentConfirmed,
        isTransversal,
      });
    }

    // 3. Merge History
    for (const h of history) {
      if (!targetSemesters.includes(h.semesterNumber)) continue;
      const existingKey = Array.from(rowMap.keys()).find((k) => {
        const existing = rowMap.get(k);
        return (
          existing &&
          existing.semesterNumber === h.semesterNumber &&
          (existing.courseCode.toUpperCase() === h.courseCode.toUpperCase() ||
            existing.courseName.toLowerCase() === h.courseName.toLowerCase())
        );
      });

      const existing = existingKey ? rowMap.get(existingKey) : undefined;
      if (existing && existing.mediaFinal !== null) continue;

      const key =
        existingKey ||
        `${h.semesterNumber}_${h.courseCode.toUpperCase()}_${h.courseName.toLowerCase()}`;
      const isTransversal = isTransversalSubject(
        h.courseCode,
        h.courseName,
        existing?.courseType
      );
      const isBacklog = !isTransversal && isBacklogSubjectAttempt(h, curriculum, subjects, history);
      const exameNormal = isTransversal
        ? null
        : h.examGrade > 0
          ? h.examGrade
          : existing?.exameNormal ?? null;
      const effectiveMediaFreq = isTransversal || isBacklog ? null : h.frequencyGrade;
      const effectiveMediaFinal = isTransversal
        ? null
        : isBacklog
          ? exameNormal !== null
            ? Math.round(exameNormal)
            : Math.round(h.finalGrade)
          : Math.round(h.finalGrade);
      const effectiveResult: CadernetaRow['resultadoFinal'] = isTransversal
        ? 'Aprovado'
        : isBacklog
          ? effectiveMediaFinal !== null && effectiveMediaFinal >= 9.5
            ? 'Aprovado'
            : effectiveMediaFinal !== null && effectiveMediaFinal >= 7
              ? 'Admitido a recorrência'
              : 'Reprovado'
          : h.result;
      const obs = isTransversal
        ? 'Participado'
        : isBacklog
          ? 'Em Atraso'
          : computeObservation({
              mediaFreq: effectiveMediaFreq,
              exameNormal,
              exameRecor: existing?.exameRecor ?? null,
              mediaFinal: effectiveMediaFinal,
              resultadoFinal: effectiveResult,
            });

      const completionYear =
        effectiveResult === 'Aprovado'
          ? resolveApprovalYear({
              academicYear: h.academicYear,
              semesterId: h.semesterId,
              semesterNumber: h.semesterNumber,
              fallbackTimestamp: h.recordedAt,
            })
          : '';

      rowMap.set(key, {
        key,
        courseCode: h.courseCode,
        courseName: h.courseName,
        level: Math.ceil(h.semesterNumber / 2),
        semesterNumber: h.semesterNumber,
        academicYear: h.academicYear,
        credits: h.credits,
        lecturerName: existing?.lecturerName || h.lecturerName || '',
        lecturerCategory: existing?.lecturerCategory || '',
        lecturerContact: existing?.lecturerContact || '',
        mediaFreq: effectiveMediaFreq,
        obs,
        exameNormal,
        exameRecor: isTransversal ? null : existing?.exameRecor ?? null,
        mediaFinal: effectiveMediaFinal,
        resultadoFinal: effectiveResult,
        completionYear,
        isBacklog,
        subjectId: existing?.subjectId,
        canEditGrades: false,
        courseType: existing?.courseType,
        isEnrollmentConfirmed: true,
        isTransversal,
      });
    }

    let list = Array.from(rowMap.values()).map((r) => {
      if (r.completionYear) return r;
      const approval = findLaterApproval(r.courseCode, r.courseName);
      if (!approval) return r;
      return {
        ...r,
        completionYear: approval.year,
        completionNote:
          approval.semesterNumber !== r.semesterNumber
            ? `Concluída no ${Math.ceil(approval.semesterNumber / 2)}º Nível · ${
                approval.semesterNumber % 2 === 1 ? '1º' : '2º'
              } Sem.`
            : undefined,
      };
    });

    if (selectedYear !== 'all') {
      list = list.filter((r) => r.academicYear === selectedYear);
    }

    const q = appliedSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.courseName.toLowerCase().includes(q) ||
          r.courseCode.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (a.semesterNumber !== b.semesterNumber) {
        return a.semesterNumber - b.semesterNumber;
      }
      return a.courseName.localeCompare(b.courseName, 'pt');
    });

    return list;
  }, [
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    selectedLevelTab,
    selectedYear,
    appliedSearch,
  ]);

  const groupedByLevel = useMemo(() => {
    const map = new Map<number, CadernetaRow[]>();
    for (const r of rows) {
      const list = map.get(r.level) || [];
      list.push(r);
      map.set(r.level, list);
    }
    return map;
  }, [rows]);

  if (!profile) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput);
  };

  const approvedCount = rows.filter((r) => r.resultadoFinal === 'Aprovado').length;
  const gradedRows = rows.filter((r) => r.mediaFinal !== null);
  const overallAverage =
    gradedRows.length > 0
      ? gradedRows.reduce((sum, r) => sum + (r.mediaFinal ?? 0), 0) / gradedRows.length
      : null;

  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLElement | null>(null);

  return (
    <section
      ref={printableRef}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden space-y-6 printable-document"
    >
      {/* Cabeçalho de Impressão */}
      <DocumentHeader
        documentTitle="Caderneta de Exames e Avaliações — Percurso Académico"
        metaLine={`Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · Organizado por Nível`}
        className="px-6 pt-5 mb-0"
      />

      {/* Cabeçalho Principal */}
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <InstitutionLogo size="md" shape="circle" className="no-print" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
              Caderneta de Exames e Avaliações · Organizada por Nível
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {rows.length} disciplinas listadas · {approvedCount} aprovadas
              {overallAverage !== null ? ` · Média global: ${overallAverage.toFixed(2)} / 20` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() =>
              openPdfFromElement(printableRef.current, {
                title: 'Caderneta de Exames e Avaliações — Percurso Académico',
                subtitle: `Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · ${profile.courseName}`,
                fileName: `caderneta_avaliacoes_${profile.studentNumber || 'sigpa'}.pdf`,
                justifyText: true,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir Caderneta</span>
          </button>
        </div>
      </div>

      {/* Seletor de Nível (Abas Limpas) e Filtro de Ano / Busca */}
      <div className="px-6 py-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedLevelTab('all')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              selectedLevelTab === 'all'
                ? 'bg-[#0b4b75] text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Todos os Níveis
          </button>
          {availableLevels.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevelTab(lvl)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                selectedLevelTab === lvl
                  ? 'bg-[#0b4b75] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {lvl}º Nível ({lvl}º Ano)
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label="Ano Lectivo"
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value="all">Todos os Anos</option>
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                Ano {yr}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (!e.target.value.trim()) setAppliedSearch('');
            }}
            placeholder="Pesquisar cadeira..."
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 w-44 sm:w-56"
          />

          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
          >
            <span>Filtrar</span>
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {importNotice && (
        <div className="mx-6 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800 flex items-center gap-2 no-print">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{importNotice}</span>
        </div>
      )}

      {/* Conteúdo da Caderneta Organizado por Nível */}
      {rows.length === 0 ? (
        <div className="p-12 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-800">Sem disciplinas registadas</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Carregue o plano curricular ou importe uma declaração de notas para visualizar a caderneta organizada.
          </p>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('curriculum')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              Ir para Plano Curricular
            </button>
          )}
        </div>
      ) : (
        <div className="px-6 pb-8 space-y-8">
          {Array.from(groupedByLevel.entries()).map(([lvl, lvlRows]) => {
            const lvlApproved = lvlRows.filter((r) => r.resultadoFinal === 'Aprovado').length;
            const lvlGraded = lvlRows.filter((r) => r.mediaFinal !== null);
            const lvlAvg =
              lvlGraded.length > 0
                ? lvlGraded.reduce((sum, r) => sum + (r.mediaFinal ?? 0), 0) / lvlGraded.length
                : null;

            return (
              <div key={lvl} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                {/* Cabeçalho do Nível */}
                <div className="px-5 py-3.5 bg-slate-100 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[#0b4b75] text-white flex items-center justify-center font-bold text-xs font-mono">
                      {lvl}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      {lvl}º Nível ({lvl}º Ano Académico)
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-slate-600">
                    {lvlRows.length} disciplinas · {lvlApproved} aprovadas
                    {lvlAvg !== null ? ` · Média: ${lvlAvg.toFixed(2)} / 20` : ''}
                  </span>
                </div>

                {/* Tabela do Nível */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-700">
                        <th className="py-2.5 px-4 border-r border-slate-200/70">Disciplina</th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/70">Média Freq</th>
                        <th className="py-2.5 px-3 border-r border-slate-200/70">Obs.</th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/70">Exame Normal</th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/70">Exame Recor.</th>
                        <th className="py-2.5 px-3 text-center border-r border-slate-200/70">Média Final</th>
                        <th className="py-2.5 px-4 border-r border-slate-200/70">Resultado</th>
                        <th className="py-2.5 px-3 text-center whitespace-nowrap">Conclusão</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {lvlRows.map((row) => {
                        const isTransversal = row.isTransversal;
                        const isTransversalConfirmed = isTransversal && row.isEnrollmentConfirmed;
                        const freqText = isTransversal
                          ? isTransversalConfirmed
                            ? 'Participado'
                            : '—'
                          : formatGradeCell(row.mediaFreq);
                        const normalText = isTransversal
                          ? isTransversalConfirmed
                            ? 'Participado'
                            : '—'
                          : formatGradeCell(row.exameNormal);
                        const recorText = isTransversal ? '—' : formatGradeCell(row.exameRecor);
                        const finalText = isTransversal
                          ? isTransversalConfirmed
                            ? 'Participado'
                            : '—'
                          : row.mediaFinal !== null && !Number.isNaN(row.mediaFinal)
                            ? String(Math.round(row.mediaFinal))
                            : '';

                        const freqFailed = !isTransversal && row.mediaFreq !== null && row.mediaFreq < 10;
                        const normalFailed = !isTransversal && row.exameNormal !== null && row.exameNormal < 10;
                        const recorFailed = !isTransversal && row.exameRecor !== null && row.exameRecor < 10;
                        const finalFailed = !isTransversal && row.mediaFinal !== null && row.mediaFinal < 9.5;
                        const semInLvl = row.semesterNumber % 2 === 1 ? '1º Sem.' : '2º Sem.';
                        const effectiveResult = isTransversal
                          ? isTransversalConfirmed
                            ? 'Aprovado'
                            : ''
                          : row.resultadoFinal;

                        return (
                          <tr
                            key={row.key}
                            onClick={() => {
                              if (row.canEditGrades && onNavigate) {
                                setSelectedSemesterNumber(row.semesterNumber);
                                onNavigate('grades');
                              }
                            }}
                            className={`hover:bg-slate-50/90 transition-colors ${
                              row.canEditGrades && onNavigate ? 'cursor-pointer' : ''
                            }`}
                          >
                            <td className="py-2.5 px-4 border-r border-slate-200/60">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-slate-900">{row.courseName}</p>
                                {isTransversal && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-blue-100 text-blue-900 rounded uppercase">
                                    Transversal
                                  </span>
                                )}
                                {row.isBacklog && !isTransversal && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-amber-100 text-amber-900 rounded uppercase">
                                    Atraso
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-mono text-slate-500">
                                {row.courseCode} · {semInLvl} · {row.credits} Créd.
                              </p>
                              <LecturerContactInfo
                                lecturerName={row.lecturerName}
                                lecturerCategory={row.lecturerCategory}
                                lecturerContact={row.lecturerContact}
                                compact
                                onAssignClick={
                                  onNavigate
                                    ? () => {
                                        setSelectedSemesterNumber(row.semesterNumber);
                                        onNavigate('subjects');
                                      }
                                    : undefined
                                }
                                className="mt-1"
                              />
                            </td>

                            <td
                              className={`py-2.5 px-3 text-center font-mono tabular-nums font-medium border-r border-slate-200/60 ${
                                freqFailed ? 'text-red-600' : 'text-slate-900'
                              }`}
                            >
                              {row.isBacklog && !isTransversal ? '—' : freqText}
                            </td>

                            <td className="py-2.5 px-3 text-slate-800 border-r border-slate-200/60 whitespace-nowrap">
                              {isTransversal ? (
                                isTransversalConfirmed ? (
                                  <span className="text-slate-800 font-medium">Participado</span>
                                ) : (
                                  <span className="text-slate-400 italic">Aguarda inscrição</span>
                                )
                              ) : (
                                row.obs
                              )}
                            </td>

                            <td
                              className={`py-2.5 px-3 text-center font-mono tabular-nums font-medium border-r border-slate-200/60 ${
                                normalFailed ? 'text-red-600' : 'text-slate-900'
                              }`}
                            >
                              {normalText}
                            </td>

                            <td
                              className={`py-2.5 px-3 text-center font-mono tabular-nums font-medium border-r border-slate-200/60 ${
                                recorFailed ? 'text-red-600' : 'text-slate-900'
                              }`}
                            >
                              {recorText}
                            </td>

                            <td
                              className={`py-2.5 px-3 text-center font-mono tabular-nums font-semibold border-r border-slate-200/60 ${
                                finalFailed ? 'text-red-600' : 'text-slate-900'
                              }`}
                            >
                              {finalText}
                            </td>

                            <td className="py-2.5 px-4 whitespace-nowrap font-medium border-r border-slate-200/60">
                              {effectiveResult === 'Aprovado' && (
                                <span className="text-emerald-700 font-bold">
                                  {isTransversal ? 'Participado (Aprovado)' : 'Aprovado'}
                                </span>
                              )}
                              {effectiveResult === 'Reprovado' && (
                                <span className="text-red-700 font-semibold">Reprovado</span>
                              )}
                              {effectiveResult === 'Admitido a recorrência' && (
                                <span className="text-amber-700 font-semibold">Admitido a recorrência</span>
                              )}
                              {isTransversal && !isTransversalConfirmed && (
                                <span className="text-slate-500 font-medium">Pendente</span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-center font-mono tabular-nums whitespace-nowrap">
                              {row.completionYear ? (
                                <span className="font-semibold text-emerald-700">
                                  {row.completionYear}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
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
          })}
        </div>
      )}

      <GradeDeclarationImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={(msg) => setImportNotice(msg)}
      />
    </section>
  );
}
