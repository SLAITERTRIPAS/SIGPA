import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  FolderArchive,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView } from '../types/academic';
import { isBacklogSubjectAttempt } from '../utils/academicEngine';
import { getEnrolledSemesters, getLevelAndSemester } from '../utils/academicLevels';
import { GradeDeclarationImportModal } from './GradeDeclarationImportModal';
import { LevelCadernetaPanel } from './LevelCadernetaPanel';
import { DocumentArchivePanel } from './DocumentArchivePanel';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

type GradeFilter = 'all' | 'missing' | 'approved' | 'recurrence' | 'failed';

export function GradesAssessmentsView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    uploadedDocuments,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
  } = useAcademic();

  const [viewMode, setViewMode] = useState<'entry' | 'caderneta' | 'archive'>('entry');
  const [filter, setFilter] = useState<GradeFilter>('all');
  const [showVerificationReport, setShowVerificationReport] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const enrolledSemesters = getEnrolledSemesters(semesters);
  const levelInfo = getLevelAndSemester(selectedSemesterNumber, profile);
  const currentSem = semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null;
  const semSubjects = subjects.filter((s) => s.semesterNumber === selectedSemesterNumber);
  const declarationDocsCount = uploadedDocuments.filter(
    (d) => d.category === 'grade_declaration'
  ).length;

  const isLockedByValidation =
    !currentSem || (currentSem.status !== 'validated' && currentSem.status !== 'closed');
  const isClosed = currentSem?.status === 'closed';

  const ungradedSubjects = semSubjects.filter((s) => s.finalGrade === null);

  const filteredSubjects = semSubjects.filter((s) => {
    if (filter === 'missing') return s.finalGrade === null;
    if (filter === 'approved') return s.result === 'Aprovado';
    if (filter === 'recurrence') return s.result === 'Admitido a recorrência';
    if (filter === 'failed') return s.result === 'Reprovado';
    return true;
  });

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Pauta de Avaliações e Notas — ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre`}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Avaliações, Notas e Monitoria Semestral
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              As notas são inseridas exclusivamente com base na Declaração de Notas oficial emitida pelo sistema da universidade. Todos os ficheiros carregados ficam preservados para consulta.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('entry')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'entry'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pauta Oficial
            </button>
            <button
              type="button"
              onClick={() => setViewMode('caderneta')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'caderneta'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Caderneta do Nível
            </button>
            <button
              type="button"
              onClick={() => setViewMode('archive')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'archive'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>Ficheiros ({uploadedDocuments.length})</span>
            </button>
          </div>

          {viewMode !== 'archive' && enrolledSemesters.length > 0 && (
            <select
              value={
                enrolledSemesters.some((s) => s.semesterNumber === selectedSemesterNumber)
                  ? selectedSemesterNumber
                  : enrolledSemesters[enrolledSemesters.length - 1].semesterNumber
              }
              onChange={(e) => setSelectedSemesterNumber(Number(e.target.value))}
              className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
            >
              {enrolledSemesters.map((s) => (
                <option key={s.id} value={s.semesterNumber}>
                  {Math.ceil(s.semesterNumber / 2)}º Nível · {s.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem. ({s.academicYear})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Carregar Declaração de Notas</span>
          </button>

          {viewMode === 'entry' && !isLockedByValidation && (
            <button
              type="button"
              onClick={() => setShowVerificationReport((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Verificar Pendências</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'archive' ? (
        <DocumentArchivePanel
          defaultCategory="all"
          onUploadDeclarationClick={() => {
            setNotice(null);
            setShowImportModal(true);
          }}
        />
      ) : viewMode === 'caderneta' ? (
        <LevelCadernetaPanel onNavigate={onNavigate} />
      ) : isLockedByValidation ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <Lock className="w-8 h-8 text-amber-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            Semestre Ainda Não Validado — {levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            As notas são carregadas exclusivamente através da Declaração de Notas oficial emitida pelo sistema da universidade. Carregue o documento oficial para acompanhar e preservar o registo para conferência.
          </p>
          {notice && (
            <div className="max-w-lg mx-auto p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800">
              {notice}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              <span>Carregar Declaração de Notas</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate(semesters.length === 0 ? 'curriculum' : 'enrollment')}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              {semesters.length === 0 ? 'Ir para Plano Curricular' : 'Ir para Inscrição Semestral'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Política Oficial: Inserção exclusiva via Declaração de Notas */}
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
              <div className="text-xs text-blue-950 space-y-1">
                <p className="font-semibold text-sm">
                  Inserção Oficial via Declaração de Notas (Edição Manual Bloqueada)
                </p>
                <p className="text-blue-900/90">
                  Para garantir autenticidade, as notas só podem ser actualizadas carregando a Declaração de Notas gerida pelo sistema oficial da universidade. Cada ficheiro carregado fica preservado permanentemente para confrontar com a realidade.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('archive')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span>Consultar Declarações ({declarationDocsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Carregar Declaração</span>
              </button>
            </div>
          </div>

          {/* Alerta Automático §16 quando há cadeiras sem notas ou verificação accionada */}
          {(showVerificationReport || ungradedSubjects.length > 0) && (
            <div
              className={`border rounded-xl p-5 ${
                ungradedSubjects.length > 0
                  ? 'bg-red-50 border-red-200'
                  : 'bg-emerald-50 border-emerald-200'
              }`}
            >
              {ungradedSubjects.length > 0 ? (
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-red-900">
                      ALERTA ACADÉMICO — Cadeiras sem Notas Registadas
                    </h2>
                    <p className="text-xs text-red-800 mt-1">
                      Semestre: {selectedSemesterNumber}º · Por favor actualize as notas antes do encerramento do semestre (RG09 / RG11).
                    </p>
                    <ul className="mt-2.5 space-y-1 text-xs font-medium text-red-900 list-disc pl-5">
                      {ungradedSubjects.map((u) => (
                        <li key={u.id}>
                          {u.courseCode} — {u.courseName}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 text-sm text-emerald-900 font-medium">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    <span>
                      Todas as cadeiras do {selectedSemesterNumber}º semestre possuem nota final registada.
                    </span>
                  </div>
                  {!isClosed && (
                    <button
                      type="button"
                      onClick={() => onNavigate('closure')}
                      className="text-xs font-semibold text-emerald-900 underline cursor-pointer"
                    >
                      Avançar para Encerramento
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Filtros */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              {(
                [
                  ['all', 'Todas'],
                  ['missing', `Sem Nota (${ungradedSubjects.length})`],
                  ['approved', 'Aprovadas'],
                  ['recurrence', 'Recorrência'],
                  ['failed', 'Reprovadas'],
                ] as Array<[GradeFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {/* Tabela de Cadeiras e Avaliações */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredSubjects.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">
                Nenhuma cadeira encontrada para o filtro seleccionado.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredSubjects.map((subj) => {
                  const isBacklog = isBacklogSubjectAttempt(subj, curriculum, subjects, history);
                  const displayExam =
                    subj.recurrenceExamGrade !== null
                      ? subj.recurrenceExamGrade
                      : subj.normalExamGrade !== null
                        ? subj.normalExamGrade
                        : subj.examGrade;
                  const rawDisplayFinal = isBacklog ? displayExam : subj.finalGrade;
                  const displayFinal =
                    rawDisplayFinal !== null ? Math.round(rawDisplayFinal) : null;
                  const isMissing = displayFinal === null;

                  return (
                    <div
                      key={subj.id}
                      className={`p-5 ${isMissing ? 'bg-amber-50/40' : ''}`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h3 className="text-base font-semibold text-slate-900">
                              {subj.courseName}
                            </h3>
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {subj.courseCode} · {subj.credits} Créd.
                            </span>
                            {isBacklog && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-900 rounded uppercase">
                                Em Atraso · 100% Exame
                              </span>
                            )}
                            {isMissing && (
                              <span className="text-xs font-semibold text-red-700">
                                · Nota Final em Falta (RG10)
                              </span>
                            )}
                          </div>

                          {isBacklog ? (
                            <p className="mt-2 text-xs text-amber-800">
                              Exame de cadeira em atraso: sem nota de frequência. A nota do exame é igual à média final.
                            </p>
                          ) : (
                            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-600">
                              <span>
                                Teste 1: {subj.test1 !== null ? subj.test1.toFixed(1) : '—'}
                              </span>
                              <span>
                                Teste 2: {subj.test2 !== null ? subj.test2.toFixed(1) : '—'}
                              </span>
                              <span>
                                Trabalho: {subj.assignment !== null ? subj.assignment.toFixed(1) : '—'}
                              </span>
                              <span>
                                Seminário: {subj.seminar !== null ? subj.seminar.toFixed(1) : '—'}
                              </span>
                              <span>
                                Prática: {subj.practice !== null ? subj.practice.toFixed(1) : '—'}
                              </span>
                            </div>
                          )}

                          <div className="mt-2">
                            <LecturerContactInfo
                              lecturerName={subj.lecturerName}
                              lecturerCategory={subj.lecturerCategory}
                              lecturerContact={subj.lecturerContact}
                              compact
                              onAssignClick={() => onNavigate('subjects')}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-5">
                          <div className="text-right">
                            <p className="text-[11px] text-slate-500">Frequência</p>
                            <p className="text-sm font-mono tabular-nums font-medium text-slate-900">
                              {isBacklog
                                ? '—'
                                : subj.frequencyGrade !== null
                                  ? subj.frequencyGrade.toFixed(1)
                                  : '—'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] text-slate-500">Exame</p>
                            <p className="text-sm font-mono tabular-nums font-medium text-slate-900">
                              {displayExam !== null ? displayExam.toFixed(1) : '—'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] text-slate-500">Nota Final</p>
                            <p
                              className={`text-base font-mono tabular-nums font-semibold ${
                                isMissing ? 'text-red-700' : 'text-slate-900'
                              }`}
                            >
                              {displayFinal !== null ? String(displayFinal) : 'Em falta'}
                            </p>
                          </div>
                          <div className="min-w-[110px] text-right">
                            <p className="text-[11px] text-slate-500">Resultado</p>
                            <p
                              className={`text-xs font-semibold ${
                                subj.result === 'Aprovado'
                                  ? 'text-emerald-700'
                                  : subj.result === 'Reprovado'
                                    ? 'text-red-700'
                                    : subj.result === 'Admitido a recorrência'
                                      ? 'text-amber-700'
                                      : 'text-slate-500'
                              }`}
                            >
                              {subj.result}
                            </p>
                          </div>

                          <span
                            title="As notas só podem ser inseridas ou actualizadas através da Declaração de Notas oficial."
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Via Declaração</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <GradeDeclarationImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={(msg) => setNotice(msg)}
      />
    </div>
  );
}
