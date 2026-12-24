import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Layers, Plus, Trash2 } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { CURRICULUM_TEMPLATES } from '../data/institutionsCatalog';
import { AppView, CourseType } from '../types/academic';
import { getLevelAndSemester } from '../utils/academicLevels';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionHierarchyBlock, InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

export function CurriculumView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    curriculum,
    semesters,
    subjects,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
    addCurriculumCourse,
    loadCurriculumTemplate,
    removeCurriculumCourse,
    generateSemestersFromCurriculum,
  } = useAcademic();

  const [viewScope, setViewScope] = useState<'selected' | 'level' | 'all'>('all');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [semesterNumber, setSemesterNumber] = useState(selectedSemesterNumber);
  const [credits, setCredits] = useState(6);
  const [workloadHours, setWorkloadHours] = useState(64);
  const [courseType, setCourseType] = useState<CourseType>('Obrigatória');
  const [prerequisitesText, setPrerequisitesText] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSemesterNumber(selectedSemesterNumber);
  }, [selectedSemesterNumber]);

  const levelInfo = getLevelAndSemester(selectedSemesterNumber, profile);

  const filteredCurriculum = useMemo(() => {
    if (viewScope === 'selected') {
      return curriculum.filter((c) => c.semesterNumber === selectedSemesterNumber);
    }
    if (viewScope === 'level') {
      const s1 = (levelInfo.level - 1) * 2 + 1;
      const s2 = (levelInfo.level - 1) * 2 + 2;
      return curriculum.filter((c) => c.semesterNumber === s1 || c.semesterNumber === s2);
    }
    return curriculum;
  }, [curriculum, viewScope, selectedSemesterNumber, levelInfo.level]);

  const groupedBySemester = useMemo(() => {
    const groups = new Map<number, typeof curriculum>();
    for (const c of filteredCurriculum) {
      const list = groups.get(c.semesterNumber) || [];
      list.push(c);
      groups.set(c.semesterNumber, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredCurriculum]);

  if (!profile) return null;

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (code.trim().length < 2 || name.trim().length < 2) {
      setError('Indique o código e o nome da cadeira.');
      return;
    }

    const prereqs = prerequisitesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setBusy(true);
    try {
      await addCurriculumCourse({
        code,
        name,
        semesterNumber,
        credits,
        workloadHours,
        courseType,
        prerequisites: prereqs,
      });
      setCode('');
      setName('');
      setPrerequisitesText('');
      setNotice('Cadeira adicionada ao plano curricular.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar cadeira.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadTemplate = async (key: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await loadCurriculumTemplate(key);
      setNotice('Plano curricular modelo importado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar modelo.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateSemesters = async () => {
    setError(null);
    setNotice(null);
    if (curriculum.length === 0) {
      setError('Carregue pelo menos uma cadeira no plano curricular antes de gerar os semestres.');
      return;
    }
    setBusy(true);
    try {
      await generateSemestersFromCurriculum();
      setNotice(
        'Semestres gerados e cadeiras organizadas automaticamente. Pode agora avançar para a Inscrição Semestral.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar semestres.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Plano Curricular — ${profile.courseName}`}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Plano Curricular do Curso
            </h1>
            <InstitutionHierarchyBlock
              universityName={profile.universityName}
              universityAcronym={profile.universityAcronym}
              districtName={profile.districtName}
              facultyName={profile.facultyName}
              courseName={profile.courseName}
              regime={profile.regime}
              compact
              className="mt-1.5"
            />
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {profile.totalSemesters} semestres previstos (Regra RG03 e RG04).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleGenerateSemesters}
            disabled={busy || curriculum.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            <span>
              {profile.curriculumLoaded
                ? 'Sincronizar Semestres e Cadeiras'
                : 'Gerar Semestres Automaticamente'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          {semesters.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('enrollment')}
              className="text-xs font-semibold text-emerald-900 underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Avançar para Inscrição Semestral
            </button>
          )}
        </div>
      )}

      {/* Templates Rápidos */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-1">
          Carregamento Rápido de Plano Curricular Modelo
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Importe um plano curricular estruturado por semestre ou adicione as cadeiras manualmente abaixo.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(CURRICULUM_TEMPLATES).map(([key, tpl]) => (
            <div
              key={key}
              className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{tpl.label}</h3>
                <p className="text-xs text-slate-600 mt-1">{tpl.description}</p>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {tpl.courses.length} cadeiras
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleLoadTemplate(key)}
                  className="px-3 py-1.5 text-xs font-medium text-blue-900 border border-blue-900/20 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                >
                  Importar Plano
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Registo Individual de Cadeira */}
      <form
        onSubmit={handleAddCourse}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <BookOpen className="w-4 h-4 text-blue-900" />
          <h2 className="text-sm font-semibold text-slate-900">
            Adicionar Cadeira ao Plano Curricular
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Código *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ex: MAT101"
              className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-200 rounded-lg"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nome da cadeira *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Estrutura de Dados"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nível / Semestre *</label>
            <select
              value={semesterNumber}
              onChange={(e) => {
                const val = Number(e.target.value);
                setSemesterNumber(val);
                setSelectedSemesterNumber(val);
              }}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            >
              {Array.from({ length: profile.totalSemesters }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {Math.ceil(n / 2)}º Nível · {n % 2 === 1 ? '1º' : '2º'} Sem. ({n}º)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Créditos *</label>
            <input
              type="number"
              min={1}
              max={60}
              required
              value={credits}
              onChange={(e) => setCredits(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Carga horária (h)</label>
            <input
              type="number"
              min={1}
              max={500}
              required
              value={workloadHours}
              onChange={(e) => setWorkloadHours(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de cadeira</label>
            <select
              value={courseType}
              onChange={(e) => setCourseType(e.target.value as CourseType)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="Obrigatória">Obrigatória</option>
              <option value="Nuclear">Nuclear</option>
              <option value="Optativa">Optativa</option>
              <option value="Complementar">Complementar</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Pré-requisitos (separados por vírgula)
            </label>
            <input
              type="text"
              value={prerequisitesText}
              onChange={(e) => setPrerequisitesText(e.target.value)}
              placeholder="Ex: Matemática I, Introdução à Programação"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar</span>
            </button>
          </div>
        </div>
      </form>

      {/* Organização Automática por Nível e Semestre */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Estrutura Curricular por Nível e Semestre
            </h2>
            <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
              A mostrar: {filteredCurriculum.length} de {curriculum.length} cadeiras ·{' '}
              {filteredCurriculum.reduce((acc, c) => acc + c.credits, 0)} créditos
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setViewScope('selected')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewScope === 'selected'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {levelInfo.level}º Nível · {levelInfo.semInLevel}º Sem.
            </button>
            <button
              type="button"
              onClick={() => setViewScope('level')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewScope === 'level'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todo o {levelInfo.level}º Nível
            </button>
            <button
              type="button"
              onClick={() => setViewScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewScope === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Plano Completo ({curriculum.length})
            </button>
          </div>
        </div>

        {groupedBySemester.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              {curriculum.length === 0
                ? 'Nenhuma cadeira carregada no plano curricular'
                : `Nenhuma cadeira registada para o ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre`}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {curriculum.length === 0
                ? 'Utilize um dos planos modelo acima ou registe as cadeiras do seu curso manualmente.'
                : 'Seleccione outro nível/semestre no navegador acima ou adicione cadeiras abaixo.'}
            </p>
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${viewScope === 'selected' ? '' : 'lg:grid-cols-2'} gap-6`}>
            {groupedBySemester.map(([semNum, courses]) => (
              <div
                key={semNum}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 tabular-nums">
                    {Math.ceil(semNum / 2)}º Nível ({Math.ceil(semNum / 2)}º Ano) · {semNum % 2 === 1 ? '1º' : '2º'} Semestre ({semNum}º Sem.)
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {courses.length} cadeiras · {courses.reduce((s, c) => s + c.credits, 0)} créditos
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {courses.map((c) => {
                    const matchedSubj = subjects.find(
                      (s) =>
                        s.curriculumCourseId === c.id ||
                        (s.semesterNumber === c.semesterNumber &&
                          s.courseCode.toUpperCase() === c.code.toUpperCase())
                    );
                    return (
                      <div
                        key={c.id}
                        className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{c.name}</p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {c.code} · {c.credits} Créd. · {c.workloadHours}h · {c.courseType}
                            {c.prerequisites.length > 0 && ` · Prérreq: ${c.prerequisites.join(', ')}`}
                          </p>
                          {matchedSubj && (
                            <LecturerContactInfo
                              lecturerName={matchedSubj.lecturerName}
                              lecturerCategory={matchedSubj.lecturerCategory}
                              lecturerContact={matchedSubj.lecturerContact}
                              compact
                              onAssignClick={() => {
                                setSelectedSemesterNumber(c.semesterNumber);
                                onNavigate('subjects');
                              }}
                              className="mt-1"
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCurriculumCourse(c.id)}
                          title="Remover cadeira do plano"
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
