import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { CURRICULUM_TEMPLATES } from '../data/institutionsCatalog';
import { StoredCoursePlanItem } from '../utils/localStudentWorkspace';
import { AppView, CourseType } from '../types/academic';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

export function DirectorCurriculumUploadView({
  onNavigate,
}: {
  onNavigate: (view: AppView) => void;
}) {
  const { courseManagement, saveCourseCurriculumPlan, getCourseCurriculumPlan } = useAcademic();

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const courseId = courseManagement.courseId || 'default_course';
  const courseName = courseManagement.courseName || 'Curso Superior';

  const activePlan = useMemo(() => {
    return getCourseCurriculumPlan(courseId, courseName);
  }, [courseId, courseName, getCourseCurriculumPlan]);

  const effectiveSubjects = useMemo<StoredCoursePlanItem[]>(() => {
    if (activePlan) return activePlan.courses;
    const norm = courseName.toLowerCase();
    if (norm.includes('informática aplicada') || norm.includes('informatica aplicada')) {
      return CURRICULUM_TEMPLATES.informatica_aplicada.courses;
    }
    if (norm.includes('informática') || norm.includes('informatica') || norm.includes('computação')) {
      return CURRICULUM_TEMPLATES.informatica.courses;
    }
    if (norm.includes('gestão') || norm.includes('gestao') || norm.includes('economia')) {
      return CURRICULUM_TEMPLATES.gestao.courses;
    }
    return CURRICULUM_TEMPLATES.informatica.courses.filter(
      (c) => c.semesterNumber <= courseManagement.totalSemesters
    );
  }, [activePlan, courseName, courseManagement.totalSemesters]);

  // Manual add subject form state
  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjSemester, setSubjSemester] = useState(1);
  const [subjCredits, setSubjCredits] = useState(6);
  const [subjHours, setSubjHours] = useState(64);
  const [subjType, setSubjType] = useState<CourseType>('Nuclear');
  const [subjPrereqs, setSubjPrereqs] = useState('');

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!subjCode.trim() || !subjName.trim()) {
      setError('Indique o código e o nome da disciplina.');
      return;
    }

    const newItem: StoredCoursePlanItem = {
      code: subjCode.trim().toUpperCase(),
      name: subjName.trim(),
      semesterNumber: Math.max(1, Math.min(20, Number(subjSemester) || 1)),
      credits: Math.max(1, Number(subjCredits) || 4),
      workloadHours: Math.max(10, Number(subjHours) || 48),
      courseType: subjType,
      prerequisites: subjPrereqs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    const existing = effectiveSubjects.filter(
      (s) => !(s.code.toUpperCase() === newItem.code && s.semesterNumber === newItem.semesterNumber)
    );
    const updated = [...existing, newItem].sort(
      (a, b) => a.semesterNumber - b.semesterNumber || a.code.localeCompare(b.code)
    );

    saveCourseCurriculumPlan(courseId, courseName, updated, {
      universityAcronym: courseManagement.universityAcronym,
      sourceFileName: activePlan?.sourceFileName || 'Diretor de Curso',
    });

    setSubjCode('');
    setSubjName('');
    setSubjPrereqs('');
    setNotice(`Disciplina "${newItem.code} — ${newItem.name}" adicionada ao plano curricular.`);
  };

  const handleRemoveSubject = (code: string, semesterNumber: number) => {
    setError(null);
    setNotice(null);
    const updated = effectiveSubjects.filter(
      (s) => !(s.code === code && s.semesterNumber === semesterNumber)
    );
    saveCourseCurriculumPlan(courseId, courseName, updated, {
      universityAcronym: courseManagement.universityAcronym,
      sourceFileName: activePlan?.sourceFileName || 'Diretor de Curso',
    });
    setNotice(`Disciplina "${code}" removida do plano curricular.`);
  };

  const handleApplyTemplate = (templateKey: keyof typeof CURRICULUM_TEMPLATES) => {
    setError(null);
    setNotice(null);
    const tpl = CURRICULUM_TEMPLATES[templateKey];
    const filtered = tpl.courses.filter(
      (c) => c.semesterNumber <= courseManagement.totalSemesters
    );
    saveCourseCurriculumPlan(courseId, courseName, filtered, {
      universityAcronym: courseManagement.universityAcronym,
      sourceFileName: tpl.label,
    });
    setNotice(`Modelo "${tpl.label}" (${filtered.length} cadeiras) aplicado com sucesso.`);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploading(true);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const text = await file.text();
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const parsed: StoredCoursePlanItem[] = [];
        lines.forEach((line, idx) => {
          const sep = line.includes(';') ? ';' : ',';
          const cols = line.split(sep).map((c) => c.trim());
          if (idx === 0 && /c[oó]digo|code|disciplina/i.test(cols[0] || '')) return;
          if (cols.length < 2) return;
          const code = (cols[0] || `DISC${idx + 1}`).toUpperCase().slice(0, 30);
          const name = (cols[1] || '').slice(0, 160);
          if (!name) return;
          const sem = Math.max(1, Math.min(20, Number(cols[2]) || 1));
          const cred = Math.max(1, Number(cols[3]) || 5);
          const hrs = Math.max(10, Number(cols[4]) || 60);
          const rawType = (cols[5] || 'Nuclear').trim();
          const validType: CourseType = [
            'Obrigatória',
            'Optativa',
            'Nuclear',
            'Complementar',
          ].includes(rawType)
            ? (rawType as CourseType)
            : 'Nuclear';
          const prereqs = (cols[6] || '')
            .split('|')
            .map((p) => p.trim())
            .filter(Boolean);

          parsed.push({
            code,
            name,
            semesterNumber: sem,
            credits: cred,
            workloadHours: hrs,
            courseType: validType,
            prerequisites: prereqs,
          });
        });

        if (parsed.length === 0) {
          throw new Error('Nenhuma disciplina reconhecida no ficheiro CSV.');
        }

        saveCourseCurriculumPlan(courseId, courseName, parsed, {
          universityAcronym: courseManagement.universityAcronym,
          sourceFileName: file.name,
        });
        setNotice(
          `Plano curricular carregado de "${file.name}" com ${parsed.length} cadeiras.`
        );
        return;
      }

      const reader = new FileReader();
      const base64Data: string = await new Promise((resolve, reject) => {
        reader.onload = () => {
          const result = String(reader.result || '');
          const base64 = result.split(',')[1] || '';
          resolve(base64);
        };
        reader.onerror = () => reject(new Error('Falha ao ler ficheiro.'));
        reader.readAsDataURL(file);
      });

      const resp = await fetch('/api/documents/parse-grade-statement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
          curriculumCourses: [],
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Erro ao extrair disciplinas do documento.');
      }

      const entries = Array.isArray(json.entries) ? json.entries : [];
      if (entries.length === 0) {
        throw new Error('Nenhuma disciplina extraída do PDF/imagem.');
      }

      const parsed: StoredCoursePlanItem[] = entries.map((item: any, i: number) => ({
        code: (item.courseCode || `CAD${String(i + 1).padStart(2, '0')}`)
          .trim()
          .toUpperCase()
          .slice(0, 30),
        name: (item.courseName || `Disciplina ${i + 1}`).trim().slice(0, 160),
        semesterNumber: Math.max(
          1,
          Math.min(20, item.semesterNumber || (item.level ? item.level * 2 - 1 : 1))
        ),
        credits: 5,
        workloadHours: 60,
        courseType: 'Nuclear',
        prerequisites: [],
      }));

      saveCourseCurriculumPlan(courseId, courseName, parsed, {
        universityAcronym: courseManagement.universityAcronym,
        sourceFileName: file.name,
      });
      setNotice(
        `Plano curricular importado de "${file.name}" com ${parsed.length} cadeiras.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar plano.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const csvContent =
      'Codigo;Nome da Disciplina;Semestre;Creditos;Horas;Tipo;PreRequisitos\n' +
      'MAT101;Matemática I;1;6;64;Nuclear;\n' +
      'INF102;Introdução à Informática;1;6;64;Nuclear;\n' +
      'FIS103;Física Geral I;2;5;60;Complementar;MAT101\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `modelo_plano_curricular_${courseName.replace(/\s+/g, '_').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <DocumentHeader documentTitle={`Carregar / Gerir Plano Curricular · ${courseName}`} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Plano Curricular do Curso ({effectiveSubjects.length} Cadeiras)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Carregue ou actualize o plano curricular oficial do curso. Os planos definidos aqui aplicam-se aos estudantes inscritos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadCsvTemplate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>Descarregar Modelo CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('director_subjects')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer"
          >
            Ver Cadeiras & Docentes
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Painel de Importação e Modelos */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#0b4b75]" />
          <span>Métodos de Carga do Plano Curricular</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5">
            <p className="font-bold text-slate-900 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#0b4b75]" />
              <span>Importar Ficheiro (CSV, TXT, PDF ou Imagem)</span>
            </p>
            <p className="text-xs text-slate-600">
              Carregue o documento oficial do plano de estudos do curso.
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#0b4b75] hover:bg-[#083858] text-white font-bold rounded-lg cursor-pointer text-xs shadow-xs">
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'A processar...' : 'Carregar Ficheiro do Plano'}</span>
              <input
                type="file"
                accept=".csv,.txt,.pdf,image/png,image/jpeg"
                disabled={uploading}
                onChange={handleUploadFile}
                className="hidden"
              />
            </label>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <p className="font-bold text-slate-900">Aplicar Modelo Curricular Padrão</p>
            <p className="text-xs text-slate-600">
              Inicialize rapidamente o curso com um modelo de referência institucional.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleApplyTemplate('informatica_aplicada')}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Inf. Aplicada
              </button>
              <button
                type="button"
                onClick={() => handleApplyTemplate('informatica')}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Eng. Informática
              </button>
              <button
                type="button"
                onClick={() => handleApplyTemplate('gestao')}
                className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Gestão & Economia
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Adicionar Disciplina Manualmente */}
      <form
        onSubmit={handleAddSubject}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-4 h-4 text-[#0b4b75]" />
          <span>Adicionar Disciplina ao Plano Curricular</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Código *</label>
            <input
              type="text"
              required
              value={subjCode}
              onChange={(e) => setSubjCode(e.target.value)}
              placeholder="Ex: MAT101"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg uppercase font-mono"
            />
          </div>
          <div className="sm:col-span-2 md:col-span-1">
            <label className="block font-semibold text-slate-700 mb-1">Nome da Disciplina *</label>
            <input
              type="text"
              required
              value={subjName}
              onChange={(e) => setSubjName(e.target.value)}
              placeholder="Ex: Matemática I"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Semestre (1..20)</label>
            <input
              type="number"
              min={1}
              max={20}
              value={subjSemester}
              onChange={(e) => setSubjSemester(Number(e.target.value) || 1)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Créditos</label>
            <input
              type="number"
              min={1}
              max={30}
              value={subjCredits}
              onChange={(e) => setSubjCredits(Number(e.target.value) || 5)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Horas</label>
            <input
              type="number"
              min={10}
              max={300}
              value={subjHours}
              onChange={(e) => setSubjHours(Number(e.target.value) || 60)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tipo</label>
            <select
              value={subjType}
              onChange={(e) => setSubjType(e.target.value as CourseType)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="Nuclear">Nuclear</option>
              <option value="Obrigatória">Obrigatória</option>
              <option value="Optativa">Optativa</option>
              <option value="Complementar">Complementar</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Pré-requisitos (códigos separados por vírgula)</label>
            <input
              type="text"
              value={subjPrereqs}
              onChange={(e) => setSubjPrereqs(e.target.value)}
              placeholder="Ex: MAT101, FIS101"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-[#0b4b75] hover:bg-[#083858] rounded-xl cursor-pointer text-xs shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar Disciplina</span>
          </button>
        </div>
      </form>

      {/* Lista de Disciplinas do Plano */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Disciplinas do Plano Curricular ({effectiveSubjects.length})
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {activePlan ? `Fonte: ${activePlan.sourceFileName}` : 'Modelo Padrão'}
          </span>
        </div>

        <div className="divide-y divide-slate-100 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4">Código</th>
                <th className="py-3 px-4">Nome da Disciplina</th>
                <th className="py-3 px-4 text-center">Semestre</th>
                <th className="py-3 px-4 text-center">Créditos</th>
                <th className="py-3 px-4 text-center">Horas</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4">Pré-requisitos</th>
                <th className="py-3 px-4 text-right">Acção</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {effectiveSubjects.map((s, idx) => (
                <tr key={`${s.code}-${s.semesterNumber}-${idx}`} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-bold text-[#0b4b75]">{s.code}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{s.name}</td>
                  <td className="py-3 px-4 text-center font-mono">
                    {Math.ceil(s.semesterNumber / 2)}º Nív ({s.semesterNumber}º Sem)
                  </td>
                  <td className="py-3 px-4 text-center font-mono font-semibold">{s.credits}</td>
                  <td className="py-3 px-4 text-center font-mono text-slate-600">{s.workloadHours}h</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-semibold text-[10px]">
                      {s.courseType}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-500">
                    {s.prerequisites?.length > 0 ? s.prerequisites.join(', ') : '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveSubject(s.code, s.semesterNumber)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer transition-colors"
                      title="Remover disciplina"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
