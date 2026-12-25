import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  FileUp,
  Lock,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import { AppView, SemesterRecord, SemesterSubject } from '../types/academic';
import {
  EAD_EXAM_TIME_SLOTS,
  RECURRENCE_DELAY_DAYS,
  diffDaysYMD,
  getUnresolvedFailedSubjects,
} from '../utils/academicEngine';
import { getSubjectOriginInfo } from '../utils/enrollmentSlipActivation';
import {
  getLevelAndSemester,
  getSemesterPeriodLabel,
  getSemesterStatusBadge,
} from '../utils/academicLevels';
import { ExamCalendarImportModal } from './ExamCalendarImportModal';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

function formatExamDateParts(dateStr: string): { weekday: string; formatted: string } | null {
  if (!dateStr) return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, y, m, d] = match;
    const dt = new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
    if (!Number.isNaN(dt.getTime())) {
      const weekdayRaw = dt.toLocaleDateString('pt-PT', { weekday: 'long' });
      const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
      return { weekday, formatted: `${d}/${m}/${y}` };
    }
  }
  const dt = new Date(dateStr);
  if (!Number.isNaN(dt.getTime())) {
    const weekdayRaw = dt.toLocaleDateString('pt-PT', { weekday: 'long' });
    const weekday = weekdayRaw.charAt(0).toUpperCase() + weekdayRaw.slice(1);
    return { weekday, formatted: dt.toLocaleDateString('pt-PT') };
  }
  return { weekday: 'Data definida', formatted: dateStr };
}

function getExamEligibilityInfo(
  subj: SemesterSubject,
  examType: 'normal' | 'recurrence',
  isBacklog: boolean
): { label: string; className: string; needsExam: boolean } {
  if (examType === 'normal') {
    if (subj.result === 'Aprovado') {
      return {
        label: 'Aprovado / Dispensado',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        needsExam: false,
      };
    }
    if (subj.result === 'Admitido a recorrência') {
      return {
        label: 'Admitido a Recorrência',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
        needsExam: true,
      };
    }
    if (subj.result === 'Reprovado' || isBacklog) {
      return {
        label: 'Exame (Em Atraso)',
        className: 'bg-red-50 text-red-800 border-red-200',
        needsExam: true,
      };
    }
    return {
      label: 'Exame Normal',
      className: 'bg-blue-50 text-blue-900 border-blue-200',
      needsExam: true,
    };
  }

  // Recurrence tab
  if (subj.result === 'Aprovado') {
    return {
      label: 'Aprovado (Isento)',
      className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      needsExam: false,
    };
  }
  if (subj.result === 'Admitido a recorrência') {
    return {
      label: 'Convocado p/ Recorrência',
      className: 'bg-amber-50 text-amber-800 border-amber-200',
      needsExam: true,
    };
  }
  if (subj.result === 'Reprovado' || isBacklog) {
    return {
      label: 'Exame (Em Atraso)',
      className: 'bg-red-50 text-red-800 border-red-200',
      needsExam: true,
    };
  }
  return {
    label: 'Previsto (se admitido)',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    needsExam: false,
  };
}

export function ExamsScheduleView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
    updateSubjectExamSchedule,
    regenerateSemesterExams,
    generateAllExamsSchedule,
    requestNewEnrollment,
  } = useAcademic();

  const [activeTab, setActiveTab] = useState<'all' | 'normal' | 'backlog' | 'recurrence'>('all');
  const [scopeFilter, setScopeFilter] = useState<'all_enrolled' | number>('all_enrolled');
  const [showAllRecurrenceSlots, setShowAllRecurrenceSlots] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingType, setEditingType] = useState<'normal' | 'recurrence'>('normal');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  const isEad = profile?.regime === 'EAD';
  const selectedLevelInfo = getLevelAndSemester(selectedSemesterNumber, profile);
  const currentSelectedSem = semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null;
  const plannedCountSelected = curriculum.filter((c) => c.semesterNumber === selectedSemesterNumber).length;

  // All semesters where the student is enrolled (validated, closed, or pending enrollment with proof/slip).
  // Unenrolled semesters (not_started / rejected) are strictly blocked from the calendar.
  const enrolledSemesters = useMemo(() => {
    const semMap = new Map<number, SemesterRecord>();
    for (const s of semesters) {
      if (s.status === 'rejected') continue;
      const hasSubmittedDocs = Boolean(
        s.enrollmentSlip || (s.enrollmentProof && s.paymentProof)
      );
      if (
        s.status === 'validated' ||
        s.status === 'closed' ||
        (s.status === 'pending' && hasSubmittedDocs)
      ) {
        semMap.set(s.semesterNumber, s);
      }
    }
    return Array.from(semMap.values()).sort((a, b) => a.semesterNumber - b.semesterNumber);
  }, [semesters]);

  const effectiveScopeFilter: 'all_enrolled' | number =
    scopeFilter === 'all_enrolled'
      ? 'all_enrolled'
      : enrolledSemesters.some((s) => s.semesterNumber === scopeFilter)
        ? scopeFilter
        : 'all_enrolled';

  const displayedSemesters = useMemo(() => {
    if (effectiveScopeFilter === 'all_enrolled') return enrolledSemesters;
    return enrolledSemesters.filter((s) => s.semesterNumber === effectiveScopeFilter);
  }, [enrolledSemesters, effectiveScopeFilter]);

  const unresolvedFailedSubjects = useMemo(
    () => getUnresolvedFailedSubjects(subjects, history),
    [subjects, history]
  );

  const unresolvedFailedKeys = useMemo(
    () => new Set(unresolvedFailedSubjects.map((f) => f.key)),
    [unresolvedFailedSubjects]
  );

  const backlogSubjects = useMemo(() => {
    return subjects.filter((s) => {
      if (s.result !== 'Reprovado') return false;
      const codeKey = s.courseCode?.trim()
        ? `CODE:${s.courseCode.trim().toUpperCase()}`
        : `NAME:${s.courseName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim()}`;
      return unresolvedFailedKeys.has(codeKey);
    });
  }, [subjects, unresolvedFailedKeys]);

  const activeExamSummary = useMemo(() => {
    const enrolledIds = new Set(enrolledSemesters.map((s) => s.semesterNumber));
    const enrolledSubs = subjects.filter((s) => enrolledIds.has(s.semesterNumber));
    const totalEnrolled = enrolledSubs.length;
    const withNormalExam = enrolledSubs.filter((s) => s.result !== 'Aprovado').length;
    const recurrenceEligible = enrolledSubs.filter(
      (s) => s.result === 'Admitido a recorrência' || s.result === 'Reprovado'
    ).length;
    const scheduledCount = enrolledSubs.filter((s) =>
      activeTab === 'recurrence' ? Boolean(s.recurrenceExamDate) : Boolean(s.normalExamDate)
    ).length;
    const uniqueLevels = Array.from(new Set(enrolledSemesters.map((s) => Math.ceil(s.semesterNumber / 2)))).sort(
      (a, b) => a - b
    );
    return {
      uniqueLevels,
      totalEnrolled,
      withNormalExam,
      recurrenceEligible,
      scheduledCount,
      backlogCount: unresolvedFailedSubjects.length,
    };
  }, [enrolledSemesters, subjects, activeTab, unresolvedFailedSubjects]);

  const startEdit = (subj: SemesterSubject, mode: 'normal' | 'recurrence') => {
    setError(null);
    setNotice(null);
    setEditingId(subj.id);
    setEditingType(mode);
    if (mode === 'normal') {
      setEditDate(subj.normalExamDate);
      setEditTime(subj.normalExamTime);
      setEditRoom(subj.normalExamRoom);
    } else {
      setEditDate(subj.recurrenceExamDate);
      setEditTime(subj.recurrenceExamTime);
      setEditRoom(subj.recurrenceExamRoom);
    }
  };

  const handleSave = async (e: React.FormEvent, subjectId: string) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await updateSubjectExamSchedule(subjectId, editingType, editDate, editTime, editRoom);
      setEditingId(null);
      setNotice(
        editingType === 'normal'
          ? `Horário de Exame Normal actualizado e Recorrência sincronizada (+${RECURRENCE_DELAY_DAYS} dias).`
          : 'Horário de Exame de Recorrência actualizado com sucesso.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao actualizar horário.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAllSchedule = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result = await generateAllExamsSchedule();
      setActiveTab('all');
      setScopeFilter('all_enrolled');
      setNotice(
        `Horário completo gerado: ${result.scheduledCount} cadeira(s) em ${result.levelCount} nível(is)${
          result.backlogCount > 0 ? ` (incluindo ${result.backlogCount} em atraso)` : ''
        }. Recorrência agendada exactamente ${RECURRENCE_DELAY_DAYS} dias após cada Exame Normal.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar horário completo.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async (sem: SemesterRecord) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await regenerateSemesterExams(sem.id);
      setNotice(
        `Horários de exames para o ${Math.ceil(sem.semesterNumber / 2)}º Nível · ${
          sem.semesterNumber % 2 === 1 ? '1º' : '2º'
        } Semestre actualizados (Recorrência +${RECURRENCE_DELAY_DAYS} dias).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao regenerar horários.');
    } finally {
      setBusy(false);
    }
  };

  const institutionSubtitle = useMemo(() => {
    if (!profile) return '';
    const parts = [profile.universityName];
    if (profile.districtName) {
      parts.push(`Extensão de ${profile.districtName}`);
    } else if (profile.facultyName) {
      parts.push(profile.facultyName);
    }
    if (profile.courseName) {
      parts.push(profile.courseName);
    }
    return parts.filter(Boolean).join(' · ');
  }, [profile]);

  const hasAnyEnrolled = enrolledSemesters.length > 0;

  const activeTabLabel =
    activeTab === 'all'
      ? 'Normal, Atraso e Recorrência (+15 dias)'
      : activeTab === 'normal'
        ? 'Época Normal'
        : activeTab === 'backlog'
          ? 'Cadeiras em Atraso'
          : `Época de Recorrência (+${RECURRENCE_DELAY_DAYS} dias)`;

  const selectedDocTitle =
    effectiveScopeFilter === 'all_enrolled'
      ? `Calendário de Exames — Todos os Níveis (${activeTabLabel})`
      : `Calendário de Exames — ${Math.ceil(effectiveScopeFilter / 2)}º Nível · ${
          effectiveScopeFilter % 2 === 1 ? '1º' : '2º'
        } Semestre (${getSemesterPeriodLabel(effectiveScopeFilter)}) (${activeTabLabel})`;

  const renderSubjectRow = (
    subj: SemesterSubject,
    sem: SemesterRecord,
    isBacklog: boolean,
    modeOverride?: 'normal' | 'recurrence'
  ) => {
    const rowMode: 'normal' | 'recurrence' =
      modeOverride || (activeTab === 'recurrence' ? 'recurrence' : 'normal');
    const dateVal = rowMode === 'normal' ? subj.normalExamDate : subj.recurrenceExamDate;
    const timeVal = rowMode === 'normal' ? subj.normalExamTime : subj.recurrenceExamTime;
    const roomVal = rowMode === 'normal' ? subj.normalExamRoom : subj.recurrenceExamRoom;
    const dateParts = formatExamDateParts(dateVal);
    const normalParts = rowMode === 'recurrence' ? formatExamDateParts(subj.normalExamDate) : null;
    const dayGap =
      rowMode === 'recurrence'
        ? diffDaysYMD(subj.normalExamDate, subj.recurrenceExamDate)
        : null;
    const isEditing = editingId === subj.id && editingType === rowMode;
    const hasLecturer = Boolean(subj.lecturerName.trim());
    const semIsClosed = sem.status === 'closed' || subj.isLocked;
    const canEdit = sem.status === 'validated' && !subj.isLocked;
    const originInfo = getSubjectOriginInfo(subj, curriculum);
    const effectiveIsBacklog = isBacklog || originInfo.isBacklog;
    const eligibility = getExamEligibilityInfo(subj, rowMode, effectiveIsBacklog);

    return (
      <React.Fragment key={`${sem.id}_${subj.id}_${rowMode}_${effectiveIsBacklog ? 'backlog' : 'reg'}`}>
        <tr className="hover:bg-slate-50/80 transition-colors">
          <td className="py-3 px-4 font-semibold text-slate-900 border-r border-slate-200 bg-slate-50/40 whitespace-nowrap">
            {dateParts ? (
              <div>
                <p className="text-slate-900">{dateParts.weekday}</p>
                <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                  {dateParts.formatted}
                </p>
                {rowMode === 'recurrence' && normalParts && (
                  <p className="text-[10px] font-mono text-amber-800 mt-0.5">
                    Normal: {normalParts.formatted}
                    {dayGap !== null ? ` (+${dayGap}d)` : ''}
                  </p>
                )}
              </div>
            ) : (
              <span className="text-xs font-normal text-slate-500">Por agendar</span>
            )}
          </td>
          <td className="py-3 px-4 font-mono font-semibold text-blue-900 border-r border-slate-200 text-center whitespace-nowrap tabular-nums">
            {timeVal || <span className="text-xs font-sans font-normal text-slate-400">—</span>}
          </td>
          <td className="py-3 px-4 border-r border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-900">{subj.courseName}</p>
              {effectiveIsBacklog && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-100 text-red-800 rounded uppercase">
                  Atraso · {originInfo.originLevel}º Nível / {originInfo.originSemInLevel}º Sem.
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {subj.courseCode} · {subj.credits} Créd.
            </p>
          </td>
          <td className="py-3 px-4 border-r border-slate-200 text-center">
            <span
              className={`inline-block px-2 py-1 text-[11px] font-semibold rounded border whitespace-nowrap ${eligibility.className}`}
            >
              {eligibility.label}
            </span>
          </td>
          <td className="py-3 px-4 font-medium text-slate-800 border-r border-slate-200 text-center bg-blue-50/15 whitespace-nowrap">
            {roomVal || <span className="text-xs font-normal text-slate-400">Por definir</span>}
          </td>
          <td className="py-3 px-4 font-medium text-slate-800">
            {hasLecturer ? (
              <div>
                <p className="font-semibold text-slate-900">{subj.lecturerName}</p>
                {subj.lecturerCategory && (
                  <p className="text-[11px] text-slate-500">{subj.lecturerCategory}</p>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-xs text-amber-700 hover:underline cursor-pointer font-medium no-print"
              >
                Atribuir Docente
              </button>
            )}
          </td>
          <td className="py-3 px-4 text-right no-print">
            {canEdit && !semIsClosed ? (
              <button
                type="button"
                onClick={() => startEdit(subj, rowMode)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Ajustar</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                {semIsClosed ? 'Fechado' : 'Pendente'}
              </span>
            )}
          </td>
        </tr>

        {isEditing && canEdit && (
          <tr className="bg-slate-50 no-print">
            <td colSpan={7} className="p-4">
              <form
                onSubmit={(e) => handleSave(e, subj.id)}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Data * {isEad && <span className="text-blue-900">(Sáb / Dom)</span>}
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hora * {isEad && <span className="text-blue-900">(2h · 10m interv.)</span>}
                  </label>
                  {isEad ? (
                    <select
                      required
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">Seleccione o turno...</option>
                      {EAD_EXAM_TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                      {editTime && !(EAD_EXAM_TIME_SLOTS as readonly string[]).includes(editTime) && (
                        <option value={editTime}>{editTime}</option>
                      )}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      placeholder="Ex: 08:30 - 10:30"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                    />
                  )}
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sala *</label>
                  <input
                    type="text"
                    required
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    placeholder="Ex: Sala 4 / Lab. Inf."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3 flex gap-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
                {editingType === 'normal' && (
                  <p className="sm:col-span-12 text-[11px] text-blue-900">
                    Ao confirmar a nova data do Exame Normal, o Exame de Recorrência será actualizado automaticamente para +{RECURRENCE_DELAY_DAYS} dias após esta data.
                  </p>
                )}
              </form>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLDivElement | null>(null);

  return (
    <div ref={printableRef} className="space-y-6 printable-document">
      <DocumentHeader documentTitle={selectedDocTitle} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Calendário de Exames
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {institutionSubtitle || 'Consulte os níveis inscritos e as cadeiras com exames agendados.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasAnyEnrolled && (
            <button
              type="button"
              disabled={busy}
              onClick={handleGenerateAllSchedule}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Gerar Horário Completo</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              openPdfFromElement(printableRef.current, {
                title: selectedDocTitle || 'Calendário de Exames',
                subtitle: institutionSubtitle || undefined,
                fileName: 'calendario_exames_sigpa.pdf',
                justifyText: true,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Importar Calendário Oficial</span>
          </button>
        </div>
      </div>

      {/* Regra de Agendamento Automático (+15 dias Recorrência) */}
      <div className="p-3.5 bg-slate-100 border border-slate-200 rounded-xl flex flex-wrap items-center gap-2 text-xs text-slate-700 no-print">
        <Calendar className="w-4 h-4 text-blue-900 shrink-0" />
        <span>
          <strong>Regra de geração do horário:</strong> Reúne todas as cadeiras e níveis sem conflitos, separados por{' '}
          <strong>Exame Normal</strong>, <strong>Cadeiras em Atraso</strong> e{' '}
          <strong>Exame de Recorrência (+{RECURRENCE_DELAY_DAYS} dias após o Exame Normal)</strong>.
        </span>
      </div>

      {/* Alerta de Cadeiras Reprovadas — Notificação para Nova Inscrição */}
      {unresolvedFailedSubjects.length > 0 && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex flex-col sm:flex-row sm:items-start justify-between gap-4 no-print">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-red-950">
                Alerta: {unresolvedFailedSubjects.length} cadeira(s) reprovada(s) — Efectue uma nova inscrição
              </p>
              <p className="text-xs text-red-800">
                Foram detectadas cadeiras reprovadas que ainda não foram aprovadas. Deve realizar uma nova inscrição no próximo semestre (Fevereiro–Junho ou Agosto–Dezembro) para repetir estas disciplinas e activar o respectivo calendário de exames.
              </p>
              <ul className="flex flex-wrap gap-1.5 pt-0.5">
                {unresolvedFailedSubjects.map((item) => (
                  <li
                    key={item.key}
                    className="px-2 py-0.5 text-[11px] font-medium bg-white border border-red-200 rounded text-red-900"
                  >
                    {item.level}º Nível · {item.semInLevel}º Sem. — {item.courseName}{' '}
                    <span className="font-mono">
                      ({item.finalGrade !== null ? Math.round(item.finalGrade) : '—'})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              requestNewEnrollment();
              onNavigate('enrollment');
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Fazer Nova Inscrição</span>
          </button>
        </div>
      )}

      {/* Aviso de Horário Oficial para Regime EAD */}
      {isEad && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-blue-950">
            <Clock className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Regime EAD · Exames apenas no Final de Semana (Sábado e Domingo)
              </p>
              <p className="text-blue-900/90 mt-0.5">
                Início às 08:30 (janela até 14:30), duração de <strong>2h por exame</strong> com{' '}
                <strong>intervalo de 10 minutos</strong> entre provas:{' '}
                <span className="font-mono font-semibold">
                  {EAD_EXAM_TIME_SLOTS.join(' · ')}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Painel de Níveis Inscritos & Resumo das Cadeiras com Exame */}
      {hasAnyEnrolled && (
        <section className="space-y-4 no-print">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Níveis Inscritos</p>
              <p className="text-lg font-bold text-slate-900 mt-1 font-mono tabular-nums">
                {activeExamSummary.uniqueLevels.length > 0
                  ? activeExamSummary.uniqueLevels.map((l) => `${l}º`).join(', ')
                  : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {enrolledSemesters.length} semestre(s) inscrito(s)
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Cadeiras Inscritas</p>
              <p className="text-lg font-bold text-slate-900 mt-1 font-mono tabular-nums">
                {activeExamSummary.totalEnrolled}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeExamSummary.backlogCount > 0
                  ? `${activeExamSummary.backlogCount} em atraso`
                  : 'Sem cadeiras em atraso'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">
                {activeTab === 'normal' ? 'Cadeiras p/ Exame Normal' : 'Convocadas p/ Recorrência'}
              </p>
              <p className="text-lg font-bold text-blue-900 mt-1 font-mono tabular-nums">
                {activeTab === 'normal'
                  ? activeExamSummary.withNormalExam
                  : activeExamSummary.recurrenceEligible}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeTab === 'normal'
                  ? 'Não aprovadas/dispensadas'
                  : 'Admitidas ou em atraso'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">Exames com Data Agendada</p>
              <p className="text-lg font-bold text-emerald-700 mt-1 font-mono tabular-nums">
                {activeExamSummary.scheduledCount} / {activeExamSummary.totalEnrolled}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeTab === 'normal' ? 'Época Normal' : 'Época de Recorrência'}
              </p>
            </div>
          </div>

          {/* Seletor rápido apenas de Níveis / Semestres Inscritos */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScopeFilter('all_enrolled')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                effectiveScopeFilter === 'all_enrolled'
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Todos os Níveis Inscritos ({enrolledSemesters.length})
            </button>
            {enrolledSemesters.map((sem) => {
              const info = getLevelAndSemester(sem.semesterNumber, profile);
              const badge = getSemesterStatusBadge(sem.status);
              const periodShort = getSemesterPeriodLabel(sem.semesterNumber, true);
              const semSubCount = subjects.filter(
                (s) => s.semesterId === sem.id || s.semesterNumber === sem.semesterNumber
              ).length;
              const isActive = effectiveScopeFilter === sem.semesterNumber;
              return (
                <button
                  key={sem.id}
                  type="button"
                  onClick={() => {
                    setScopeFilter(sem.semesterNumber);
                    setSelectedSemesterNumber(sem.semesterNumber);
                  }}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>
                    {info.level}º Nível · {info.semInLevel}º Sem. ({periodShort} · {sem.academicYear})
                  </span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${
                      isActive ? 'bg-blue-800 text-blue-100' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {semSubCount} cad. · {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {!hasAnyEnrolled ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <Lock className="w-8 h-8 text-amber-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Calendário Bloqueado — Nenhum Semestre Inscrito
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            O calendário de exames é activado exclusivamente por semestre inscrito e não permite acesso a semestres sem inscrição.
            Cada ano lectivo decorre de <strong>Fevereiro até Junho</strong> (1º Semestre) e de <strong>Agosto até Dezembro</strong> (2º Semestre).
            {plannedCountSelected > 0
              ? ` No plano curricular constam ${plannedCountSelected} cadeiras previstas para o ${selectedLevelInfo.level}º Nível · ${selectedLevelInfo.semInLevel}º Semestre.`
              : ''}
          </p>
          {notice && (
            <div className="max-w-lg mx-auto p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800">
              {notice}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(semesters.length === 0 ? 'curriculum' : 'enrollment')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              {semesters.length === 0 ? 'Ir para Plano Curricular' : 'Ir para Inscrição Semestral'}
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              <span>Importar Calendário Oficial</span>
            </button>
          </div>
          {!currentSelectedSem && (
            <p className="text-xs text-slate-400">
              Após submeter e validar a inscrição de um semestre, o respectivo calendário será activado automaticamente.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 no-print">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setEditingId(null);
                }}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos (Completo)
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('normal');
                  setEditingId(null);
                }}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'normal'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Exame Normal
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('backlog');
                  setEditingId(null);
                }}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'backlog'
                    ? 'bg-white text-red-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cadeiras em Atraso ({backlogSubjects.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('recurrence');
                  setEditingId(null);
                }}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'recurrence'
                    ? 'bg-white text-amber-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Recorrência (+{RECURRENCE_DELAY_DAYS} dias)
              </button>
            </div>

            {(activeTab === 'recurrence' || activeTab === 'all') && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showAllRecurrenceSlots}
                  onChange={(e) => setShowAllRecurrenceSlots(e.target.checked)}
                  className="rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span>Mostrar também datas previstas para todas as cadeiras na Recorrência</span>
              </label>
            )}
          </div>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 no-print">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2 no-print">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* SECÇÃO UNIFICADA OU FILTRADA */}
          <div className="space-y-8">
            {/* 1. EXAMES NORMAIS (por nível / semestre) */}
            {(activeTab === 'all' || activeTab === 'normal') && (
              <section className="space-y-6">
                {activeTab === 'all' && (
                  <div className="flex items-center justify-between border-b-2 border-blue-950 pb-2">
                    <h2 className="text-base font-bold text-blue-950 uppercase tracking-wide">
                      1. Exames Normais — Todas as Cadeiras e Níveis
                    </h2>
                    <span className="text-xs font-mono text-slate-600">
                      {displayedSemesters.length} nível(is)/semestre(s)
                    </span>
                  </div>
                )}

                {displayedSemesters.map((sem) => {
                  const info = getLevelAndSemester(sem.semesterNumber, profile);
                  const badge = getSemesterStatusBadge(sem.status);
                  const semSubjects = subjects.filter(
                    (s) => s.semesterId === sem.id || s.semesterNumber === sem.semesterNumber
                  );
                  const slipSubjects = sem.enrollmentSlip?.enrolledSubjects || [];
                  const regularSemSubjects = semSubjects.filter((s) => {
                    const origin = getSubjectOriginInfo(s, curriculum);
                    return !origin.isBacklog && s.result !== 'Reprovado';
                  });
                  const pendingExamCount = regularSemSubjects.filter(
                    (s) => s.result !== 'Aprovado'
                  ).length;

                  return (
                    <div
                      key={`${sem.id}_normal`}
                      className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm break-inside-avoid"
                    >
                      <div className="bg-blue-950 text-white px-5 py-3.5 border-b border-blue-900 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <InstitutionLogo
                            size="sm"
                            shape="circle"
                            className="bg-white border-white/30"
                          />
                          <div>
                            <p className="text-[11px] font-mono text-blue-200 uppercase tracking-wider">
                              {institutionSubtitle || profile?.universityName || 'Instituição de Ensino Superior'}
                            </p>
                            <h3 className="text-sm sm:text-base font-bold tracking-tight text-white mt-0.5">
                              EXAME NORMAL — {info.level}º ANO ({info.level}º NÍVEL) / {info.semInLevel}º SEMESTRE ·{' '}
                              {getSemesterPeriodLabel(sem.semesterNumber)} {sem.academicYear}
                            </h3>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 no-print">
                          <span className="px-2.5 py-1 rounded bg-blue-900 text-blue-100 text-xs font-mono font-semibold">
                            {badge.label} · {pendingExamCount} c/ exame
                          </span>
                          {sem.status === 'validated' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRegenerate(sem)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-950 bg-white hover:bg-blue-50 rounded-md cursor-pointer"
                              title="Gerar horários automáticos para este semestre"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Gerar Datas</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {sem.status === 'pending' && (
                        <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                          <span>
                            Inscrição pendente de validação. Valide o semestre em Inscrição Semestral para ajustar datas de exame.
                          </span>
                        </div>
                      )}

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                              <th className="py-3 px-4 w-40 border-r border-slate-200">Dia / Data</th>
                              <th className="py-3 px-4 w-28 border-r border-slate-200 text-center">Horas</th>
                              <th className="py-3 px-4 border-r border-slate-200">Disciplinas / Cadeiras</th>
                              <th className="py-3 px-4 w-44 border-r border-slate-200 text-center">Situação</th>
                              <th className="py-3 px-4 w-28 border-r border-slate-200 text-center">Sala</th>
                              <th className="py-3 px-4">Docente / Tutor</th>
                              <th className="py-3 px-4 text-right w-24 no-print">Acção</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {regularSemSubjects.length === 0 ? (
                              semSubjects.length === 0 && slipSubjects.length > 0 ? (
                                slipSubjects.map((slipSubj, idx) => (
                                  <tr key={`${sem.id}_slip_${idx}`} className="bg-slate-50/40">
                                    <td className="py-3 px-4 border-r border-slate-200 text-xs text-slate-500">
                                      Por agendar
                                    </td>
                                    <td className="py-3 px-4 border-r border-slate-200 text-center text-xs text-slate-400">
                                      —
                                    </td>
                                    <td className="py-3 px-4 border-r border-slate-200">
                                      <p className="font-semibold text-slate-900">{slipSubj.courseName}</p>
                                      <p className="text-[11px] font-mono text-slate-500">
                                        Da ficha de inscrição · Turma {slipSubj.turma || '1'}
                                      </p>
                                    </td>
                                    <td className="py-3 px-4 border-r border-slate-200 text-center">
                                      <span className="inline-block px-2 py-1 text-[11px] font-semibold rounded border bg-blue-50 text-blue-900 border-blue-200">
                                        Inscrita (Ficha)
                                      </span>
                                    </td>
                                    <td className="py-3 px-4 border-r border-slate-200 text-center text-xs text-slate-400">
                                      Por definir
                                    </td>
                                    <td className="py-3 px-4 text-xs text-slate-400">—</td>
                                    <td className="py-3 px-4 text-right no-print">
                                      <span className="text-[11px] text-slate-400">Aguardar</span>
                                    </td>
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={7} className="py-6 px-4 text-center text-sm text-slate-500">
                                    Nenhuma cadeira regular registada para o {info.level}º Nível · {info.semInLevel}º Semestre.
                                  </td>
                                </tr>
                              )
                            ) : (
                              regularSemSubjects.map((subj) =>
                                renderSubjectRow(subj, sem, false, 'normal')
                              )
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* 2. CADEIRAS EM ATRASO */}
            {(activeTab === 'all' || activeTab === 'backlog') && (
              <section className="space-y-4 break-inside-avoid">
                {activeTab === 'all' && (
                  <div className="flex items-center justify-between border-b-2 border-red-800 pb-2">
                    <h2 className="text-base font-bold text-red-900 uppercase tracking-wide">
                      2. Exames de Cadeiras em Atraso
                    </h2>
                    <span className="text-xs font-mono text-red-800">
                      {backlogSubjects.length} cadeira(s) em atraso
                    </span>
                  </div>
                )}

                <div className="bg-white border border-red-300 rounded-xl overflow-hidden shadow-sm">
                  <div className="bg-red-900 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold tracking-tight">
                        CADEIRAS EM ATRASO — EXAME NORMAL & RECORRÊNCIA (+{RECURRENCE_DELAY_DAYS} DIAS)
                      </h3>
                      <p className="text-[11px] text-red-100 mt-0.5">
                        Disciplinas reprovadas ou de níveis anteriores integradas sem conflito no horário geral.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-red-800 text-red-100 text-xs font-mono font-semibold">
                      {backlogSubjects.length} disciplina(s)
                    </span>
                  </div>

                  {backlogSubjects.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-600">
                      Nenhuma cadeira em atraso registada no seu percurso académico.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-red-50/70 border-b border-red-200 text-red-950 font-bold uppercase tracking-wider text-[11px]">
                            <th className="py-3 px-4 border-r border-red-200">Cadeira / Nível de Origem</th>
                            <th className="py-3 px-4 w-44 border-r border-red-200">Exame Normal</th>
                            <th className="py-3 px-4 w-28 border-r border-red-200 text-center">Hora / Sala</th>
                            <th className="py-3 px-4 w-48 border-r border-red-200">
                              Recorrência (+{RECURRENCE_DELAY_DAYS} dias)
                            </th>
                            <th className="py-3 px-4">Docente</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {backlogSubjects.map((subj) => {
                            const originInfo = getSubjectOriginInfo(subj, curriculum);
                            const normalParts = formatExamDateParts(subj.normalExamDate);
                            const recParts = formatExamDateParts(subj.recurrenceExamDate);
                            const dayGap = diffDaysYMD(subj.normalExamDate, subj.recurrenceExamDate);
                            return (
                              <tr key={`backlog_${subj.id}`} className="hover:bg-red-50/30">
                                <td className="py-3 px-4 border-r border-slate-200">
                                  <p className="font-semibold text-slate-900">{subj.courseName}</p>
                                  <p className="text-[11px] font-mono text-red-800 mt-0.5">
                                    {subj.courseCode} · {originInfo.originLevel}º Nível / {originInfo.originSemInLevel}º Sem. · {subj.credits} Créd.
                                  </p>
                                </td>
                                <td className="py-3 px-4 border-r border-slate-200 whitespace-nowrap">
                                  {normalParts ? (
                                    <div>
                                      <p className="font-semibold text-slate-900">{normalParts.weekday}</p>
                                      <p className="text-[11px] font-mono text-slate-600">{normalParts.formatted}</p>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-500">Por agendar</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 border-r border-slate-200 text-center whitespace-nowrap">
                                  <p className="font-mono font-semibold text-blue-900 text-xs">
                                    {subj.normalExamTime || '—'}
                                  </p>
                                  <p className="text-[11px] text-slate-600">
                                    {subj.normalExamRoom || 'Por definir'}
                                  </p>
                                </td>
                                <td className="py-3 px-4 border-r border-slate-200 whitespace-nowrap">
                                  {recParts ? (
                                    <div>
                                      <p className="font-semibold text-amber-950">{recParts.weekday}</p>
                                      <p className="text-[11px] font-mono text-amber-800">
                                        {recParts.formatted}
                                        {dayGap !== null ? ` (+${dayGap} dias)` : ''}
                                      </p>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-500">Por agendar</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-700">
                                  {subj.lecturerName || 'Por atribuir'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* 3. EXAMES DE RECORRÊNCIA (+15 dias após Exame Normal) */}
            {(activeTab === 'all' || activeTab === 'recurrence') && (
              <section className="space-y-6">
                {activeTab === 'all' && (
                  <div className="flex items-center justify-between border-b-2 border-amber-700 pb-2">
                    <h2 className="text-base font-bold text-amber-950 uppercase tracking-wide">
                      3. Exames de Recorrência (+{RECURRENCE_DELAY_DAYS} Dias Após Exame Normal)
                    </h2>
                    <span className="text-xs font-mono text-amber-800">
                      Todos os níveis + atraso
                    </span>
                  </div>
                )}

                {displayedSemesters.map((sem) => {
                  const info = getLevelAndSemester(sem.semesterNumber, profile);
                  const semSubjects = subjects.filter(
                    (s) => s.semesterId === sem.id || s.semesterNumber === sem.semesterNumber
                  );
                  const visibleRecSubjects = !showAllRecurrenceSlots
                    ? semSubjects.filter(
                        (s) => s.result === 'Admitido a recorrência' || s.result === 'Reprovado'
                      )
                    : semSubjects;

                  return (
                    <div
                      key={`${sem.id}_recurrence`}
                      className="bg-white border border-amber-300 rounded-xl overflow-hidden shadow-sm break-inside-avoid"
                    >
                      <div className="bg-amber-900 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-mono text-amber-200 uppercase tracking-wider">
                            {institutionSubtitle || profile?.universityName || 'Instituição de Ensino Superior'}
                          </p>
                          <h3 className="text-sm sm:text-base font-bold tracking-tight mt-0.5">
                            RECORRÊNCIA (+{RECURRENCE_DELAY_DAYS} DIAS) — {info.level}º NÍVEL / {info.semInLevel}º SEMESTRE ·{' '}
                            {getSemesterPeriodLabel(sem.semesterNumber)} {sem.academicYear}
                          </h3>
                        </div>
                        <span className="px-2.5 py-1 rounded bg-amber-800 text-amber-100 text-xs font-mono font-semibold">
                          {visibleRecSubjects.length} cadeira(s)
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead>
                            <tr className="bg-amber-50/70 border-b border-amber-200 text-amber-950 font-bold uppercase tracking-wider text-[11px]">
                              <th className="py-3 px-4 w-44 border-r border-amber-200">Data Recorrência (+15d)</th>
                              <th className="py-3 px-4 w-28 border-r border-amber-200 text-center">Horas</th>
                              <th className="py-3 px-4 border-r border-amber-200">Disciplinas / Cadeiras</th>
                              <th className="py-3 px-4 w-44 border-r border-amber-200 text-center">Situação</th>
                              <th className="py-3 px-4 w-28 border-r border-amber-200 text-center">Sala</th>
                              <th className="py-3 px-4">Docente / Tutor</th>
                              <th className="py-3 px-4 text-right w-24 no-print">Acção</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {visibleRecSubjects.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-6 px-4 text-center text-sm text-slate-500">
                                  Nenhuma cadeira convocada para recorrência neste nível/semestre.
                                </td>
                              </tr>
                            ) : (
                              visibleRecSubjects.map((subj) => {
                                const origin = getSubjectOriginInfo(subj, curriculum);
                                return renderSubjectRow(
                                  subj,
                                  sem,
                                  origin.isBacklog || subj.result === 'Reprovado',
                                  'recurrence'
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        </>
      )}

      <ExamCalendarImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={(msg) => setNotice(msg)}
      />
    </div>
  );
}
