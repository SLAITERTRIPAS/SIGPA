import { ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import {
  getEnrolledSemesters,
  getLevelAndSemester,
  getSemesterPeriodLabel,
  getSemesterStatusBadge,
} from '../utils/academicLevels';

export function LevelSemesterNavigator() {
  const {
    profile,
    semesters,
    subjects,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
  } = useAcademic();

  if (!profile) return null;

  const enrolledSemesters = getEnrolledSemesters(semesters);

  // If no semester is enrolled yet, hide unenrolled level/semester dropdowns cleanly
  if (enrolledSemesters.length === 0) {
    return (
      <div className="bg-white border-b border-slate-200 px-6 py-2.5 no-print">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span>Nenhum semestre inscrito ainda. Efectue a inscrição semestral para activar os semestres.</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400 hidden sm:inline">
            1º Sem: Fev–Jun · 2º Sem: Ago–Dez
          </span>
        </div>
      </div>
    );
  }

  const enrolledNumbers = enrolledSemesters.map((s) => s.semesterNumber);
  const currentIdx = enrolledNumbers.indexOf(selectedSemesterNumber);
  const effectiveSemesterNumber =
    currentIdx >= 0 ? selectedSemesterNumber : enrolledNumbers[enrolledNumbers.length - 1];
  const effectiveIdx = enrolledNumbers.indexOf(effectiveSemesterNumber);

  const { globalSemester, level, semInLevel } = getLevelAndSemester(
    effectiveSemesterNumber,
    profile
  );

  const enrolledLevels = Array.from(
    new Set(enrolledSemesters.map((s) => Math.ceil(s.semesterNumber / 2)))
  ).sort((a, b) => a - b);

  const enrolledInCurrentLevel = enrolledSemesters
    .filter((s) => Math.ceil(s.semesterNumber / 2) === level)
    .sort((a, b) => a.semesterNumber - b.semesterNumber);

  const activeSemRecord = enrolledSemesters.find((s) => s.semesterNumber === globalSemester);
  const statusBadge = getSemesterStatusBadge(activeSemRecord?.status);
  const enrolledCount = subjects.filter((s) => s.semesterNumber === globalSemester).length;

  const handleSelectLevel = (targetLevel: number) => {
    const firstInLevel = enrolledSemesters.find(
      (s) => Math.ceil(s.semesterNumber / 2) === targetLevel
    );
    if (firstInLevel) {
      setSelectedSemesterNumber(firstInLevel.semesterNumber);
    }
  };

  const handleSelectSemGlobal = (targetGlobal: number) => {
    setSelectedSemesterNumber(targetGlobal);
  };

  return (
    <div className="bg-white border-b border-slate-200 px-6 py-3 no-print">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Selectores apenas de Níveis e Semestres Inscritos */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="nav-level-select"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-blue-900" />
              <span>Nível:</span>
            </label>
            <select
              id="nav-level-select"
              value={level}
              onChange={(e) => handleSelectLevel(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 cursor-pointer"
            >
              {enrolledLevels.map((lvl) => {
                const s1 = (lvl - 1) * 2 + 1;
                const s2 = (lvl - 1) * 2 + 2;
                const isProfileCurrentLevel =
                  !profile.courseCompleted &&
                  (profile.currentSemester === s1 || profile.currentSemester === s2);

                return (
                  <option key={lvl} value={lvl}>
                    {lvl}º Nível ({lvl}º Ano){isProfileCurrentLevel ? ' · Actual' : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="nav-semester-select"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Semestre:
            </label>
            <select
              id="nav-semester-select"
              value={globalSemester}
              onChange={(e) => handleSelectSemGlobal(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 cursor-pointer font-mono tabular-nums"
            >
              {enrolledInCurrentLevel.map((s) => {
                const info = getLevelAndSemester(s.semesterNumber, profile);
                return (
                  <option key={s.id} value={s.semesterNumber}>
                    {info.semInLevel}º Semestre ({getSemesterPeriodLabel(s.semesterNumber, true)})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Estado do Semestre Inscrito Seleccionado + Navegação apenas entre inscritos */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
          <span
            className={`px-2.5 py-1 text-[11px] font-medium border rounded-md whitespace-nowrap ${statusBadge.classes}`}
          >
            {statusBadge.label}
            {activeSemRecord?.academicYear ? ` · ${activeSemRecord.academicYear}` : ''}
          </span>

          <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap hidden sm:inline">
            {enrolledCount} cadeiras · {semInLevel}º Sem.
          </span>

          <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              disabled={effectiveIdx <= 0}
              onClick={() => {
                if (effectiveIdx > 0) {
                  setSelectedSemesterNumber(enrolledNumbers[effectiveIdx - 1]);
                }
              }}
              title="Semestre inscrito anterior"
              className="p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-r border-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-mono tabular-nums text-slate-800 whitespace-nowrap">
              {effectiveIdx + 1}/{enrolledNumbers.length}
            </span>
            <button
              type="button"
              disabled={effectiveIdx >= enrolledNumbers.length - 1}
              onClick={() => {
                if (effectiveIdx < enrolledNumbers.length - 1) {
                  setSelectedSemesterNumber(enrolledNumbers[effectiveIdx + 1]);
                }
              }}
              title="Próximo semestre inscrito"
              className="p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-l border-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

