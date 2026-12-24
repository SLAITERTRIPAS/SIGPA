import React, { useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, LecturerRecord } from '../types/academic';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

export function DirectorLecturersView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const { lecturers, addLecturer, updateLecturer, deleteLecturer, curriculum, assignLecturerToSubject, subjectAssignments } =
    useAcademic();

  const [showAddModal, setShowAddModal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [academicTitle, setAcademicTitle] = useState<LecturerRecord['academicTitle']>('Doutor');
  const [category, setCategory] = useState<LecturerRecord['category']>('Professor Auxiliar');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nuit, setNuit] = useState('');
  const [lecturerPassword, setLecturerPassword] = useState('');
  const [department, setDepartment] = useState('Departamento de Ciências Tecnológicas');
  const [specialtyArea, setSpecialtyArea] = useState('');

  // Modal de Atribuição por Cadeira
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedLecturer, setSelectedLecturer] = useState<LecturerRecord | null>(null);
  const [targetCourseCode, setTargetCourseCode] = useState(curriculum[0]?.code || '');
  const [turma, setTurma] = useState('Turma A');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAddLecturer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanNuit = nuit.replace(/\s+/g, '');
    if (cleanNuit && !/^\d{9}$/.test(cleanNuit)) {
      setError('O NUIT deve ter exactamente 9 dígitos numéricos.');
      return;
    }
    try {
      await addLecturer({
        fullName: fullName.trim(),
        academicTitle,
        nuit: cleanNuit || undefined,
        password: lecturerPassword.trim() || undefined,
        category,
        email: email.trim(),
        phone: phone.trim(),
        department: department.trim(),
        specialtyArea: specialtyArea.trim(),
        status: 'Ativo',
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setNuit('');
      setLecturerPassword('');
      setSpecialtyArea('');
      setShowAddModal(false);
      setNotice('Docente registado com sucesso.');
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar docente.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLecturer) return;
    setError(null);

    const matchCourse = curriculum.find((c) => c.code.toUpperCase() === targetCourseCode.toUpperCase());
    if (!matchCourse) {
      setError('Cadeira seleccionada não encontrada no plano curricular.');
      return;
    }

    try {
      await assignLecturerToSubject({
        courseCode: matchCourse.code,
        courseName: matchCourse.name,
        semesterNumber: matchCourse.semesterNumber,
        lecturerId: selectedLecturer.id,
        lecturerName: selectedLecturer.fullName,
        lecturerCategory: selectedLecturer.category,
        lecturerContact: selectedLecturer.email || selectedLecturer.phone,
        turma,
      });
      setShowAssignModal(false);
      setSelectedLecturer(null);
      setNotice(`Docente ${selectedLecturer.fullName} afixado com sucesso à cadeira ${matchCourse.name}.`);
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao afixar docente.');
    }
  };

  return (
    <div className="space-y-8">
      <DocumentHeader documentTitle="Registo de Docentes e Atribuição por Cadeira" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Corpo Docente e Atribuição por Cadeira
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Registe novos docentes na universidade e atribua a responsabilidade de leccionação por cada cadeira do curso.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer shadow-sm"
        >
          <UserPlus className="w-4 h-4" />
          <span>Registar Novo Docente</span>
        </button>
      </div>

      {notice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Lista de Docentes */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Docentes Registados ({lecturers.length})
          </h3>
          <span className="text-xs font-mono text-slate-500">Corpo Académico Oficial</span>
        </div>

        {lecturers.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">Nenhum docente registado.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {lecturers.map((lec) => {
              const assignedCount = lec.assignedCourseCodes?.length || 0;
              return (
                <div key={lec.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-bold text-slate-900">{lec.fullName}</h4>
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-xs font-semibold">
                        {lec.category}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-xs font-medium">
                        {lec.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-mono">
                      {lec.department} · Área: {lec.specialtyArea}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-blue-900" />
                        {lec.email}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-blue-900" />
                        {lec.phone}
                      </span>
                      <span className="font-mono text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                        {assignedCount} cadeira(s) atribuída(s)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLecturer(lec);
                        setShowAssignModal(true);
                      }}
                      className="px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer"
                    >
                      Atribuir a Cadeira
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Pretende remover o docente ${lec.fullName}?`)) {
                          deleteLecturer(lec.id);
                        }
                      }}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="Remover docente"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Registar Novo Docente */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                Registar Novo Docente
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddLecturer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Completo do Docente *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Prof. Doutor Mário Santos"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-medium text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NUIT (9 dígitos — Login)</label>
                  <input
                    type="text"
                    maxLength={9}
                    value={nuit}
                    onChange={(e) => setNuit(e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="Ex: 104567890"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Senha Inicial</label>
                  <input
                    type="password"
                    value={lecturerPassword}
                    onChange={(e) => setLecturerPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Título Académico</label>
                  <select
                    value={academicTitle}
                    onChange={(e) => setAcademicTitle(e.target.value as LecturerRecord['academicTitle'])}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="Doutor">Doutor</option>
                    <option value="Mestre">Mestre</option>
                    <option value="Licenciado">Licenciado</option>
                    <option value="Especialista">Especialista</option>
                    <option value="Pós-Doutor">Pós-Doutor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Categoria na Carreira</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LecturerRecord['category'])}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="Professor Catedrático">Professor Catedrático</option>
                    <option value="Professor Associado">Professor Associado</option>
                    <option value="Professor Auxiliar">Professor Auxiliar</option>
                    <option value="Assistente">Assistente</option>
                    <option value="Assistente Estagiário">Assistente Estagiário</option>
                    <option value="Monitor">Monitor</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email Institucional *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="exemplo@uem.mz"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contacto Telefónico</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+258 84 000 0000"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Departamento / Faculdade</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Área de Especialidade Científica</label>
                <input
                  type="text"
                  value={specialtyArea}
                  onChange={(e) => setSpecialtyArea(e.target.value)}
                  placeholder="Ex: Inteligência Artificial e Redes"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer shadow-sm"
                >
                  Gravar Docente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Atribuir Docente a Cadeira */}
      {showAssignModal && selectedLecturer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                Atribuir Cadeira a Docente
              </h3>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950">
              <p className="font-semibold">{selectedLecturer.fullName}</p>
              <p className="text-[11px] text-blue-800">{selectedLecturer.category} · {selectedLecturer.department}</p>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Selecionar Cadeira do Plano *</label>
                <select
                  value={targetCourseCode}
                  onChange={(e) => setTargetCourseCode(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-medium"
                >
                  {curriculum.map((c) => (
                    <option key={c.id} value={c.code}>
                      [{c.code}] {c.name} — {Math.ceil(c.semesterNumber / 2)}º Nível ({c.semesterNumber}º Sem.)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Turma Atribuída</label>
                <input
                  type="text"
                  value={turma}
                  onChange={(e) => setTurma(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg font-mono"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer shadow-sm"
                >
                  Confirmar Atribuição
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
