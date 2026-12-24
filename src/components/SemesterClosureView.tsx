import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView } from '../types/academic';
import { getEnrolledSemesters, getLevelAndSemester } from '../utils/academicLevels';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

export function SemesterClosureView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    semesters,
    subjects,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
    closeSemester,
  } = useAcademic();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);

  if (!profile) return null;

  const levelInfo = getLevelAndSemester(selectedSemesterNumber, profile);
  const currentSem = semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null;
  const semSubjects = subjects.filter((s) => s.semesterNumber === selectedSemesterNumber);

  const isValidated = currentSem?.status === 'validated';
  const isClosed = currentSem?.status === 'closed';

  const subjectsWithoutGrade = semSubjects.filter((s) => s.finalGrade === null);
  const subjectsWithoutLecturer = semSubjects.filter((s) => s.lecturerName.trim().length < 2);

  const reqValidated = Boolean(isValidated);
  const reqHasSubjects = semSubjects.length > 0;
  const reqAllGraded = reqHasSubjects && subjectsWithoutGrade.length === 0;
  const reqAllLecturers = reqHasSubjects && subjectsWithoutLecturer.length === 0;

  const canClose = reqValidated && reqAllGraded && reqAllLecturers;

  const handleCloseSemester = async () => {
    if (!currentSem) return;
    setError(null);
    setClosedMessage(null);
    setBusy(true);
    try {
      await closeSemester(currentSem.id);
      setClosedMessage(
        `${currentSem.semesterNumber}º Semestre encerrado com sucesso. Todas as classificações foram gravadas permanentemente no Histórico Académico e a sua evolução académica foi actualizada.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível encerrar o semestre.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Acta de Verificação e Encerramento — ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre`}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Verificação e Encerramento do Semestre
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Confirme que todos os requisitos académicos estão cumpridos antes de encerrar o semestre e avançar na trajetória (Regras RG11, RG14 e RG15).
            </p>
          </div>
        </div>

        {(() => {
          const enrolled = getEnrolledSemesters(semesters);
          if (enrolled.length === 0) return null;
          return (
            <select
              value={
                enrolled.some((s) => s.semesterNumber === selectedSemesterNumber)
                  ? selectedSemesterNumber
                  : enrolled[enrolled.length - 1].semesterNumber
              }
              onChange={(e) => setSelectedSemesterNumber(Number(e.target.value))}
              className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
            >
              {enrolled.map((s) => (
                <option key={s.id} value={s.semesterNumber}>
                  {Math.ceil(s.semesterNumber / 2)}º Nível · {s.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem. ({s.academicYear})
                </option>
              ))}
            </select>
          );
        })()}
      </div>

      {closedMessage && (
        <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <p className="text-sm text-emerald-900">{closedMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Ver Histórico Académico</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {isClosed ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <Lock className="w-8 h-8 text-emerald-700 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">
            {levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre ({currentSem?.semesterNumber}º Sem.) Já Encerrado
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto">
            Este semestre foi encerrado em {currentSem?.closedAt?.slice(0, 10) || '—'}. Os seus registos encontram-se bloqueados e preservados permanentemente no Histórico Académico.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
            >
              Consultar Histórico Permanente
            </button>
            {profile.currentSemester !== selectedSemesterNumber && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSemesterNumber(profile.currentSemester);
                  onNavigate('enrollment');
                }}
                className="px-4 py-2 text-sm font-medium text-blue-900 border border-blue-900/20 rounded-lg cursor-pointer"
              >
                Ir para {profile.currentSemester}º Semestre
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Checklist de Requisitos (§17) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Requisitos Obrigatórios — {levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre ({selectedSemesterNumber}º Sem.)
              </h2>
              <span className="text-xs font-mono text-slate-500">
                Data limite: {currentSem?.endDate || '—'}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {reqValidated ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      1. Semestre validado com comprovativos obrigatórios (RG01 / RG02)
                    </p>
                    <p className="text-xs text-slate-500">
                      Estado actual: {currentSem?.status || 'Não iniciado'}
                    </p>
                  </div>
                </div>
                {!reqValidated && (
                  <button
                    type="button"
                    onClick={() => onNavigate('enrollment')}
                    className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                  >
                    Validar Inscrição
                  </button>
                )}
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {reqAllLecturers ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      2. Todos os docentes foram registados (RG04 / RG05)
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {semSubjects.length - subjectsWithoutLecturer.length} / {semSubjects.length}{' '}
                      cadeiras com docente associado
                    </p>
                  </div>
                </div>
                {!reqAllLecturers && (
                  <button
                    type="button"
                    onClick={() => onNavigate('subjects')}
                    className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                  >
                    Registar Docentes
                  </button>
                )}
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {reqAllGraded ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      3. Todas as cadeiras possuem nota final registada (RG11 / RG14)
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {semSubjects.length - subjectsWithoutGrade.length} / {semSubjects.length}{' '}
                      cadeiras classificadas
                    </p>
                  </div>
                </div>
                {!reqAllGraded && (
                  <button
                    type="button"
                    onClick={() => onNavigate('grades')}
                    className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
                  >
                    Actualizar Notas
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Alerta de Pendências (§16) */}
          {subjectsWithoutGrade.length > 0 && (
            <section className="p-5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-red-900">
                  ALERTA ACADÉMICO — Encerramento Bloqueado (RG11)
                </h3>
                <p className="text-xs text-red-800 mt-1">
                  Foram encontradas cadeiras sem notas registadas no {selectedSemesterNumber}º semestre. Por favor actualize as notas antes do encerramento:
                </p>
                <ul className="mt-2 space-y-1 text-xs font-medium text-red-900 list-disc pl-5">
                  {subjectsWithoutGrade.map((s) => (
                    <li key={s.id}>
                      {s.courseCode} — {s.courseName}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* Acção Final */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Encerramento Definitivo e Avanço Semestral
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Ao encerrar, o sistema grava o histórico permanente, actualiza créditos e média geral e desbloqueia o semestre seguinte.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!canClose || busy}
              onClick={handleCloseSemester}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {busy
                ? 'A encerrar semestre...'
                : `Encerrar ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Sem.`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
