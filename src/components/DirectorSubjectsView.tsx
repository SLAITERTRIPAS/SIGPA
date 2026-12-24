import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Lock,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, CurriculumCourse } from '../types/academic';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

export function DirectorSubjectsView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const { curriculum, subjectAssignments, lecturers } = useAcademic();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterSemester, setFilterSemester] = useState<number>(0);

  const assignmentsMap = new Map<string, { name: string; category: string; contact: string }>();
  subjectAssignments.forEach((a) => {
    assignmentsMap.set(a.courseCode.toUpperCase(), {
      name: a.primaryLecturerName,
      category: a.primaryLecturerCategory,
      contact: a.primaryLecturerContact,
    });
  });

  const filteredCourses = curriculum.filter((c) => {
    const matchesSearch =
      c.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSem = filterSemester === 0 || c.semesterNumber === filterSemester;
    return matchesSearch && matchesSem;
  });

  return (
    <div className="space-y-8">
      <DocumentHeader documentTitle="Gestão de Cadeiras do Curso" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Gestão de Cadeiras e Corpo Docente
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Visualize todas as cadeiras do plano curricular, créditos, horas e o docente responsável por cada disciplina.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('director_lecturers')}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer"
        >
          Atribuir Docentes por Cadeira
        </button>
      </div>

      {/* Filtros */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar cadeira por código ou nome..."
            className="w-full pl-9 pr-3.5 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">Semestre:</label>
          <select
            value={filterSemester}
            onChange={(e) => setFilterSemester(Number(e.target.value))}
            className="px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
          >
            <option value={0}>Todos os Semestres (1 a 8)</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s}>
                {Math.ceil(s)}º Nível · {s % 2 === 1 ? '1º' : '2º'} Semestre ({s}º Sem.)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabela de Cadeiras */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Cadeiras do Plano Curricular ({filteredCourses.length})
          </h3>
          <span className="text-xs font-mono text-slate-500">
            Total Créditos: {filteredCourses.reduce((sum, c) => sum + c.credits, 0)}
          </span>
        </div>

        {filteredCourses.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">Nenhuma cadeira encontrada.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredCourses.map((c) => {
              const asg = assignmentsMap.get(c.code.toUpperCase());
              return (
                <div key={c.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-xs font-mono font-bold">
                        {c.code}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-900">{c.name}</h4>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                        {Math.ceil(c.semesterNumber / 2)}º Nível · {c.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem.
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono">
                      {c.credits} Créditos · {c.workloadHours} Horas · Tipo: {c.courseType}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      {asg ? (
                        <>
                          <p className="text-xs font-bold text-slate-900">{asg.name}</p>
                          <p className="text-[11px] text-slate-500">{asg.category} · {asg.contact}</p>
                        </>
                      ) : (
                        <span className="inline-block px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                          Docente não atribuído
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('director_lecturers')}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      {asg ? 'Alterar Docente' : 'Atribuir Docente'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
