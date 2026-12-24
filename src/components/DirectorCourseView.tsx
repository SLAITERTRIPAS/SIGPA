import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Edit3,
  FileText,
  GraduationCap,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, LecturerRecord, SubjectLecturerAssignment } from '../types/academic';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

export function DirectorCourseView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    courseManagement,
    updateCourseManagement,
    directorProfile,
    updateDirectorProfile,
    lecturers,
    subjectAssignments,
  } = useAcademic();

  const [isEditing, setIsEditing] = useState(false);
  const [courseName, setCourseName] = useState(courseManagement.courseName);
  const [academicCalendarYear, setAcademicCalendarYear] = useState(courseManagement.academicCalendarYear);
  const [description, setDescription] = useState(courseManagement.description);
  const [directorName, setDirectorName] = useState(directorProfile.fullName);
  const [directorEmail, setDirectorEmail] = useState(directorProfile.email);
  const [directorPhone, setDirectorPhone] = useState(directorProfile.phone);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCourseManagement({
      courseName: courseName.trim(),
      academicCalendarYear: academicCalendarYear.trim(),
      description: description.trim(),
      directorName: directorName.trim(),
      directorEmail: directorEmail.trim(),
      directorPhone: directorPhone.trim(),
    });
    updateDirectorProfile({
      fullName: directorName.trim(),
      email: directorEmail.trim(),
      phone: directorPhone.trim(),
    });
    setIsEditing(false);
    setNotice('Dados de gestão do curso actualizados com sucesso.');
    setTimeout(() => setNotice(null), 3000);
  };

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Gestão do Curso · ${courseManagement.courseName} (${courseManagement.universityAcronym})`}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Gestão Oficial do Curso
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Painel de Direcção de Curso: parâmetros curriculares, regulamentos, corpo docente e estatísticas do curso.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('director_subjects')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer"
          >
            Gestão de Cadeiras
          </button>
          <button
            type="button"
            onClick={() => onNavigate('director_lecturers')}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            Registo de Docentes
          </button>
          <button
            type="button"
            onClick={() => onNavigate('director_reports')}
            className="px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors cursor-pointer"
          >
            Relatório de Aproveitamento
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Cartão de Resumo do Curso */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 lg:p-8 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-blue-900 text-amber-300 flex items-center justify-center shadow-sm shrink-0">
              <GraduationCap className="w-7 h-7" />
            </div>
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded bg-blue-100 text-blue-900 text-xs font-bold uppercase tracking-wider mb-1">
                {courseManagement.degree} · {courseManagement.regime}
              </span>
              <h2 className="text-xl lg:text-2xl font-bold text-slate-900">
                {courseManagement.courseName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">
                {courseManagement.universityName} ({courseManagement.universityAcronym}) · {courseManagement.facultyName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer self-start md:self-auto"
          >
            <Edit3 className="w-4 h-4" />
            <span>{isEditing ? 'Cancelar Edição' : 'Editar Dados do Curso'}</span>
          </button>
        </div>

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Oficial do Curso</label>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-medium text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ano Lectivo / Calendário</label>
                <input
                  type="text"
                  required
                  value={academicCalendarYear}
                  onChange={(e) => setAcademicCalendarYear(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome do Diretor de Curso</label>
                <input
                  type="text"
                  required
                  value={directorName}
                  onChange={(e) => setDirectorName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-medium text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Institucional do Diretor</label>
                <input
                  type="email"
                  required
                  value={directorEmail}
                  onChange={(e) => setDirectorEmail(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Descrição e Objectivos Académicos</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Alterações</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Diretor de Curso</span>
              <p className="text-sm font-bold text-slate-900">{directorProfile.fullName}</p>
              <p className="text-xs font-mono text-blue-900">{directorProfile.email}</p>
              <p className="text-xs text-slate-600">{directorProfile.phone}</p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Estrutura Curricular</span>
              <p className="text-sm font-bold text-slate-900">{courseManagement.durationYears} Anos ({courseManagement.totalSemesters} Semestres)</p>
              <p className="text-xs text-slate-600">{courseManagement.totalCurriculumCredits} Créditos Totais</p>
              <p className="text-xs text-slate-500 font-mono">Ano Lectivo: {courseManagement.academicCalendarYear}</p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Estatísticas Operacionais</span>
              <p className="text-sm font-bold text-slate-900">{lecturers.length} Docentes Registados</p>
              <p className="text-xs text-slate-600">{subjectAssignments.length} Cadeiras com Docente Atribuído</p>
              <p className="text-xs text-emerald-700 font-medium">Validação RG04/RG05 Activa</p>
            </div>
          </div>
        )}

        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-950 leading-relaxed">
          <p className="font-semibold mb-1">Apresentação do Curso e Atribuição de Docentes</p>
          <p>{courseManagement.description}</p>
        </div>
      </div>
    </div>
  );
}
