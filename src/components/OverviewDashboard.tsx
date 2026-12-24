import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronRight, Clock, Lock, XCircle } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, SemesterStatus } from '../types/academic';
import { getEnrolledSemesters, getLevelAndSemester } from '../utils/academicLevels';
import { roundFinalGrade } from '../utils/academicEngine';
import { DocumentHeader } from './DocumentHeader';
import { LevelCadernetaPanel } from './LevelCadernetaPanel';
import { InstitutionHierarchyBlock, InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';
import { AcademicIndicatorsModal, IndicatorTab } from './AcademicIndicatorsModal';

function statusLabel(status: SemesterStatus): { text: string; colorClass: string } {
  switch (status) {
    case 'validated':
      return { text: 'Validada (Activa)', colorClass: 'text-emerald-700' };
    case 'pending':
      return { text: 'Pendente de Validação', colorClass: 'text-amber-700' };
    case 'rejected':
      return { text: 'Rejeitada', colorClass: 'text-red-700' };
    case 'closed':
      return { text: 'Encerrada', colorClass: 'text-slate-600' };
    default:
      return { text: 'Inscrição por efectuar', colorClass: 'text-slate-500' };
  }
}

export function OverviewDashboard({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    indicators,
    alerts,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
  } = useAcademic();

  const [indicatorsModalOpen, setIndicatorsModalOpen] = useState(false);
  const [indicatorsModalTab, setIndicatorsModalTab] = useState<IndicatorTab>('concluidas');

  const openIndicatorsModal = (tab: IndicatorTab) => {
    setIndicatorsModalTab(tab);
    setIndicatorsModalOpen(true);
  };

  if (!profile) return null;

  const enrolledSemesters = getEnrolledSemesters(semesters);
  const effectiveSemNum =
    enrolledSemesters.some((s) => s.semesterNumber === selectedSemesterNumber)
      ? selectedSemesterNumber
      : enrolledSemesters.length > 0
        ? enrolledSemesters[enrolledSemesters.length - 1].semesterNumber
        : selectedSemesterNumber;

  const { level, semInLevel, totalSemesters } = getLevelAndSemester(
    effectiveSemNum,
    profile
  );
  const currentLevelInfo = getLevelAndSemester(profile.currentSemester, profile);

  const activeSemester =
    semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null;
  const activeSubjects = subjects.filter(
    (s) => s.semesterNumber === selectedSemesterNumber
  );
  const plannedCurriculum = curriculum.filter(
    (c) => c.semesterNumber === selectedSemesterNumber
  );

  const semStatusInfo = activeSemester
    ? statusLabel(activeSemester.status)
    : plannedCurriculum.length > 0
      ? { text: 'Previsto no Plano (Semestres por gerar)', colorClass: 'text-blue-800' }
      : { text: 'Plano Curricular Pendente', colorClass: 'text-amber-700' };

  const completedInSem = activeSubjects.filter((s) => s.result === 'Aprovado').length;
  const ungradedInSem = activeSubjects.filter((s) => s.finalGrade === null).length;
  const gradedInSem = activeSubjects.filter((s) => s.finalGrade !== null);
  const semAverage =
    gradedInSem.length > 0
      ? roundFinalGrade(
          gradedInSem.reduce((acc, s) => acc + (s.finalGrade ?? 0), 0) / gradedInSem.length
        )
      : null;
  const semTotalCredits =
    activeSubjects.length > 0
      ? activeSubjects.reduce((acc, s) => acc + s.credits, 0)
      : plannedCurriculum.reduce((acc, c) => acc + c.credits, 0);

  return (
    <div className="space-y-8">
      <DocumentHeader documentTitle="Painel Geral do Percurso Académico" />

      {/* Perfil & Situação Académica */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-lg font-semibold text-blue-900">
                  {profile.fullName
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                {profile.fullName}
              </h1>
              <div className="mt-2 flex items-start gap-2.5">
                <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
                <InstitutionHierarchyBlock
                  universityName={profile.universityName}
                  universityAcronym={profile.universityAcronym}
                  districtName={profile.districtName}
                  facultyName={profile.facultyName}
                  courseName={profile.courseName}
                  regime={profile.regime}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
                <span>Estudante Nº {profile.studentNumber}</span>
                <span aria-hidden="true">·</span>
                <span>Ingresso {profile.admissionYear}</span>
                <span aria-hidden="true">·</span>
                <span>{profile.academicDegree}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Nível e Semestre Actual</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                {profile.courseCompleted
                  ? 'Curso Concluído'
                  : `${currentLevelInfo.level}º Nível · ${currentLevelInfo.semInLevel}º Sem.`}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 hidden sm:block" />
            <div>
              <p className="text-xs text-slate-500">
                Situação ({level}º Nível · {semInLevel}º Sem.)
              </p>
              <p className={`text-sm font-semibold mt-0.5 ${semStatusInfo.colorClass}`}>
                {semStatusInfo.text}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 hidden sm:block" />
            <div>
              <p className="text-xs text-slate-500">Média Geral</p>
              <p className="text-lg font-semibold font-mono tabular-nums text-blue-900">
                {indicators.overallAverage !== null
                  ? `${indicators.overallAverage} / 20`
                  : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Guia Inicial se o Plano Curricular ainda não estiver carregado */}
      {!profile.curriculumLoaded && (
        <section className="bg-blue-950 text-white rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              Passo seguinte: Carregar o Plano Curricular do Curso
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Carregue as cadeiras do curso de {profile.courseName} para gerar automaticamente os {profile.totalSemesters} semestres e desbloquear a inscrição do 1º semestre.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('curriculum')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-white text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Carregar Plano Curricular</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Indicadores Académicos (§18 & §20) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Indicadores de Evolução Académica
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Conclusão do curso: {indicators.completionPercentage}%
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div
              onClick={() => openIndicatorsModal('todas')}
              className="p-5 hover:bg-slate-50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Total do Curso</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-900 transition-colors" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {indicators.totalCurriculumCourses}
              </p>
              <p className="text-xs text-slate-500 mt-1">cadeiras previstas</p>
            </div>

            <div
              onClick={() => openIndicatorsModal('concluidas')}
              className="p-5 hover:bg-emerald-50/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Concluídas</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 transition-colors" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                {indicators.completedCoursesCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">aprovadas</p>
            </div>

            <div
              onClick={() => openIndicatorsModal('pendentes')}
              className="p-5 hover:bg-amber-50/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Pendentes</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-700 transition-colors" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {indicators.pendingCoursesCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">por concluir</p>
            </div>

            <div
              onClick={() => openIndicatorsModal('reprovadas')}
              className="p-5 hover:bg-red-50/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Reprovadas</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-red-700 transition-colors" />
              </div>
              <p
                className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
                  indicators.failedCoursesCount > 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {indicators.failedCoursesCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">disciplinas</p>
            </div>

            <div
              onClick={() => openIndicatorsModal('creditos')}
              className="p-5 hover:bg-indigo-50/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Créditos Obtidos</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-700 transition-colors" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {indicators.earnedCredits}
                <span className="text-sm font-normal text-slate-400">
                  /{indicators.totalCurriculumCredits}
                </span>
              </p>
              <p className="text-xs text-slate-500 mt-1">ECTS acumulados</p>
            </div>

            <div
              onClick={() => openIndicatorsModal('creditos')}
              className="p-5 hover:bg-blue-50/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Conclusão</p>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-900 transition-colors" />
              </div>
              <p className="text-2xl font-semibold font-mono tabular-nums text-blue-900 mt-1">
                {indicators.completionPercentage}%
              </p>
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
                <div
                  className="h-full bg-blue-900 transition-all duration-300"
                  style={{ width: `${indicators.completionPercentage}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Academic Indicators Detailed Modal */}
      <AcademicIndicatorsModal
        isOpen={indicatorsModalOpen}
        onClose={() => setIndicatorsModalOpen(false)}
        initialTab={indicatorsModalTab}
        profile={profile}
        curriculum={curriculum}
        semesters={semesters}
        subjects={subjects}
        history={history}
        indicators={indicators}
        onNavigate={onNavigate}
      />

      {/* Alertas Académicos (§16 & §20, RG09, RG10) */}
      {alerts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Alertas e Monitoria Automática
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {alerts.map((alert) => {
              const borderStyle =
                alert.severity === 'error'
                  ? 'border-red-200 bg-red-50/70'
                  : alert.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-white';
              const iconColor =
                alert.severity === 'error'
                  ? 'text-red-700'
                  : alert.severity === 'warning'
                    ? 'text-amber-700'
                    : 'text-blue-900';

              return (
                <div
                  key={alert.id}
                  className={`border rounded-xl p-5 flex flex-col justify-between gap-4 ${borderStyle}`}
                >
                  <div>
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{alert.title}</h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {alert.message}
                        </p>
                      </div>
                    </div>
                    {alert.items.length > 0 && (
                      <ul className="mt-3 pl-6 space-y-1 text-xs text-slate-700 list-disc">
                        {alert.items.slice(0, 5).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                        {alert.items.length > 5 && (
                          <li className="text-slate-500">
                            + {alert.items.length - 5} outros itens
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onNavigate(alert.targetView)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                    >
                      <span>Resolver agora</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Caderneta do Nível Seleccionado */}
      <LevelCadernetaPanel onNavigate={onNavigate} />

      {/* Mapa de Níveis e Semestres & Informações do Nível/Semestre Seleccionado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              Nível e Semestre Seleccionado
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {selectedSemesterNumber}/{totalSemesters}
            </span>
          </div>

          {enrolledSemesters.length === 0 ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-center">
              <p className="text-xs text-slate-600">
                Nenhum semestre inscrito ainda. Os semestres não inscritos permanecem ocultos até à inscrição.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('enrollment')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
              >
                Fazer Inscrição Semestral
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              <div>
                <label
                  htmlFor="overview-level-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Nível Académico (Inscrito)
                </label>
                <select
                  id="overview-level-select"
                  value={level}
                  onChange={(e) => {
                    const targetLevel = Number(e.target.value);
                    const firstInLevel = enrolledSemesters.find(
                      (s) => Math.ceil(s.semesterNumber / 2) === targetLevel
                    );
                    if (firstInLevel) {
                      setSelectedSemesterNumber(firstInLevel.semesterNumber);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-medium bg-white border border-slate-200 rounded-lg text-slate-900"
                >
                  {Array.from(
                    new Set(enrolledSemesters.map((s) => Math.ceil(s.semesterNumber / 2)))
                  )
                    .sort((a, b) => a - b)
                    .map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}º Nível ({lvl}º Ano)
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="overview-semester-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Semestre do Nível
                </label>
                <select
                  id="overview-semester-select"
                  value={effectiveSemNum}
                  onChange={(e) => setSelectedSemesterNumber(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                >
                  {enrolledSemesters
                    .filter((s) => Math.ceil(s.semesterNumber / 2) === level)
                    .map((s) => {
                      const info = getLevelAndSemester(s.semesterNumber, profile);
                      return (
                        <option key={s.id} value={s.semesterNumber}>
                          {info.semInLevel}º Semestre ({s.academicYear})
                        </option>
                      );
                    })}
                </select>
              </div>
            </div>
          )}

          {/* Apenas o Nível e Semestre seleccionado fica visível */}
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 tabular-nums">
                  {level}º Nível · {semInLevel}º Semestre
                </p>
                <p className="text-xs font-mono text-slate-600 tabular-nums mt-0.5">
                  {selectedSemesterNumber}º Semestre
                  {activeSemester?.academicYear ? ` · Ano Lectivo ${activeSemester.academicYear}` : ''}
                </p>
              </div>
              {activeSemester?.status === 'validated' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              )}
              {activeSemester?.status === 'pending' && (
                <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              )}
              {activeSemester?.status === 'rejected' && (
                <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              )}
              {(!activeSemester ||
                activeSemester.status === 'not_started' ||
                activeSemester.status === 'closed') && (
                <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              )}
            </div>

            <div className="pt-2 border-t border-blue-200/70 flex items-center justify-between gap-2 text-xs">
              <span className={`font-medium ${semStatusInfo.colorClass}`}>
                {semStatusInfo.text}
              </span>
              <span className="font-mono tabular-nums text-slate-600">
                {activeSubjects.length > 0 ? activeSubjects.length : plannedCurriculum.length} cadeiras
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 mb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {level}º Nível ({level}º Ano) · {semInLevel}º Semestre ({selectedSemesterNumber}º Sem.)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {activeSubjects.length > 0
                  ? `${activeSubjects.length} inscritas · ${completedInSem} aprovadas · ${ungradedInSem} sem nota final · ${semTotalCredits} créd.${semAverage !== null ? ` · Média: ${semAverage}` : ''}`
                  : `${plannedCurriculum.length} cadeiras previstas no plano · ${semTotalCredits} créditos`}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  activeSubjects.length === 0 && semesters.length === 0
                    ? 'curriculum'
                    : activeSemester?.status === 'validated'
                      ? 'grades'
                      : 'enrollment'
                )
              }
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeSubjects.length === 0 && semesters.length === 0
                ? 'Gerir Plano Curricular'
                : activeSemester?.status === 'validated'
                  ? 'Gerir Notas e Avaliações'
                  : 'Ir para Inscrição Semestral'}
            </button>
          </div>

          {activeSemester && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <div>
                <span className="text-slate-500 block">Estado</span>
                <span className={`font-semibold ${semStatusInfo.colorClass}`}>{semStatusInfo.text}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Ano Académico</span>
                <span className="font-mono font-medium text-slate-900">
                  {activeSemester.academicYear}
                </span>
                {activeSemester.enrollmentSlip && (
                  <span className="block text-[11px] text-emerald-700 font-medium">
                    Confirmado pelo talão
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-500 block">Período</span>
                <span className="font-mono text-slate-800">
                  {activeSemester.startDate} a {activeSemester.endDate}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Média do Semestre</span>
                <span className="font-mono font-semibold text-blue-900">
                  {semAverage !== null ? `${semAverage} / 20` : '—'}
                </span>
              </div>
            </div>
          )}

          {activeSubjects.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">Cadeira</th>
                    <th className="py-2.5 px-3">Docente e Contacto</th>
                    <th className="py-2.5 px-3 text-right">Nota Final</th>
                    <th className="py-2.5 pl-3 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {activeSubjects.map((subj) => {
                    const missingGrade = subj.finalGrade === null;
                    return (
                      <tr
                        key={subj.id}
                        className={missingGrade && activeSemester?.status === 'validated' ? 'bg-amber-50/40' : ''}
                      >
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900">{subj.courseName}</p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {subj.courseCode} · {subj.credits} Créd. · {subj.workloadHours}h
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <LecturerContactInfo
                            lecturerName={subj.lecturerName}
                            lecturerCategory={subj.lecturerCategory}
                            lecturerContact={subj.lecturerContact}
                            onAssignClick={() => onNavigate('subjects')}
                          />
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">
                          {subj.finalGrade !== null ? (
                            <span className="text-slate-900">{Math.round(subj.finalGrade)}</span>
                          ) : (
                            <span className="text-red-700 text-xs font-sans font-semibold">
                              Sem nota (RG10)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right text-xs font-medium">
                          {subj.result === 'Aprovado' && (
                            <span className="text-emerald-700">Aprovado</span>
                          )}
                          {subj.result === 'Reprovado' && (
                            <span className="text-red-700">Reprovado</span>
                          )}
                          {subj.result === 'Admitido a recorrência' && (
                            <span className="text-amber-700">Recorrência</span>
                          )}
                          {subj.result === 'Pendente' && (
                            <span className="text-slate-500">Pendente</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : plannedCurriculum.length > 0 ? (
            <div className="space-y-3">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                Disciplinas previstas no Plano Curricular para o {level}º Nível · {semInLevel}º Semestre.
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pr-3">Código</th>
                      <th className="py-2.5 px-3">Disciplina</th>
                      <th className="py-2.5 px-3">Tipo</th>
                      <th className="py-2.5 px-3 text-right">Créditos</th>
                      <th className="py-2.5 pl-3 text-right">Carga</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {plannedCurriculum.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-mono text-xs text-slate-600">{c.code}</td>
                        <td className="py-2.5 px-3">
                          <p className="font-medium text-slate-900">{c.name}</p>
                          {c.prerequisites.length > 0 && (
                            <p className="text-xs text-slate-500">
                              Prérreq: {c.prerequisites.join(', ')}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">{c.courseType}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                          {c.credits}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-slate-600">
                          {c.workloadHours}h
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">
              Nenhuma cadeira registada para o {level}º Nível · {semInLevel}º Semestre ({selectedSemesterNumber}º semestre).
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
