import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Save } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, SemesterSubject } from '../types/academic';
import { getEnrolledSemesters, getLevelAndSemester } from '../utils/academicLevels';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

export function SubjectsLecturersView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    curriculum,
    semesters,
    subjects,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
    updateSubjectLecturer,
  } = useAcademic();

  const enrolledSemesters = getEnrolledSemesters(semesters);
  const levelInfo = getLevelAndSemester(selectedSemesterNumber, profile);
  const currentSem = semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null;
  const semSubjects = subjects.filter((s) => s.semesterNumber === selectedSemesterNumber);
  const plannedCurriculum = curriculum.filter((c) => c.semesterNumber === selectedSemesterNumber);

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [lecturerName, setLecturerName] = useState('');
  const [lecturerCategory, setLecturerCategory] = useState('');
  const [lecturerContact, setLecturerContact] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const startEdit = (subj: SemesterSubject) => {
    setError(null);
    setNotice(null);
    setEditingSubjectId(subj.id);
    setLecturerName(subj.lecturerName);
    setLecturerCategory(subj.lecturerCategory);
    setLecturerContact(subj.lecturerContact);
  };

  const handleSaveLecturer = async (e: React.FormEvent, subjectId: string) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await updateSubjectLecturer(subjectId, lecturerName, lecturerCategory, lecturerContact);
      setEditingSubjectId(null);
      setNotice('Docente associado à cadeira com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar docente.');
    } finally {
      setSaving(false);
    }
  };

  const isLockedByValidation = !currentSem || (currentSem.status !== 'validated' && currentSem.status !== 'closed');
  const isClosed = currentSem?.status === 'closed';
  const missingCount = semSubjects.filter((s) => !s.lecturerName.trim()).length;

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Cadeiras e Docentes — ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre`}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Cadeiras Disponibilizadas e Docentes
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Registe obrigatoriamente o docente de cada cadeira inscrita no semestre (Regras RG04, RG05 e RG10).
            </p>
          </div>
        </div>

        {enrolledSemesters.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Nível / Semestre:
            </label>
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
          </div>
        )}
      </div>

      {isLockedByValidation ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
            <Lock className="w-8 h-8 text-amber-700 mx-auto" />
            <h2 className="text-lg font-semibold text-slate-900">
              Cadeiras Bloqueadas (Regra Geral RG03) — {levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              O {levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre ({selectedSemesterNumber}º semestre) ainda não foi validado. Carregue os comprovativos obrigatórios e valide a inscrição semestral para desbloquear o registo de docentes.
            </p>
            <button
              type="button"
              onClick={() => onNavigate(semesters.length === 0 ? 'curriculum' : 'enrollment')}
              className="px-4 py-2.5 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              {semesters.length === 0 ? 'Ir para Plano Curricular' : 'Ir para Inscrição Semestral'}
            </button>
          </div>

          {plannedCurriculum.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900">
                  Cadeiras Previstas no Plano ({levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre)
                </h3>
                <span className="text-xs font-mono text-slate-500">
                  {plannedCurriculum.length} cadeiras · {plannedCurriculum.reduce((s, c) => s + c.credits, 0)} créditos
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {plannedCurriculum.map((c) => (
                  <div key={c.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {c.code} · {c.credits} Créd. · {c.workloadHours}h · {c.courseType}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500">Aguarda validação</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {missingCount > 0 && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-950">
                <p className="font-semibold">
                  {missingCount} cadeira(s) sem docente associado (RG04 / RG05)
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Nenhuma cadeira pode permanecer activa nem o semestre pode ser encerrado sem o registo do docente responsável.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {semSubjects.length === 0 ? (
              <p className="p-8 text-sm text-slate-500 text-center">
                Não existem cadeiras associadas ao {selectedSemesterNumber}º semestre.
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {semSubjects.map((subj) => {
                  const isEditing = editingSubjectId === subj.id;
                  const hasLecturer = subj.lecturerName.trim().length >= 2;

                  return (
                    <div key={subj.id} className="p-5">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <h3 className="text-base font-semibold text-slate-900">
                              {subj.courseName}
                            </h3>
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {subj.courseCode} · {subj.credits} Créd. · {subj.workloadHours}h · {subj.courseType}
                            </span>
                          </div>

                          <div className="mt-2">
                            {hasLecturer ? (
                              <LecturerContactInfo
                                lecturerName={subj.lecturerName}
                                lecturerCategory={subj.lecturerCategory}
                                lecturerContact={subj.lecturerContact}
                                onAssignClick={() => startEdit(subj)}
                              />
                            ) : (
                              <span className="text-xs text-amber-700 font-semibold">
                                Docente e contacto não registados — Registo obrigatório (RG05)
                              </span>
                            )}
                          </div>
                        </div>

                        {!isClosed && !isEditing && (
                          subj.lecturerLockedByDirector ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-purple-900 bg-purple-50 border border-purple-200 rounded-lg whitespace-nowrap shrink-0">
                              Atribuído pelo Diretor do Curso
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(subj)}
                              className="px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {hasLecturer ? 'Editar Docente e Contacto' : 'Registar Docente e Contacto'}
                            </button>
                          )
                        )}
                      </div>

                      {isEditing && !isClosed && (
                        <form
                          onSubmit={(e) => handleSaveLecturer(e, subj.id)}
                          className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                        >
                          <div className="sm:col-span-4">
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Nome do docente *
                            </label>
                            <input
                              type="text"
                              required
                              value={lecturerName}
                              onChange={(e) => setLecturerName(e.target.value)}
                              placeholder="Ex: Prof. Dr. António Silva"
                              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Categoria académica (opcional)
                            </label>
                            <input
                              type="text"
                              value={lecturerCategory}
                              onChange={(e) => setLecturerCategory(e.target.value)}
                              placeholder="Ex: Professor Associado"
                              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Contacto do docente (Tel / E-mail) *
                            </label>
                            <input
                              type="text"
                              required
                              value={lecturerContact}
                              onChange={(e) => setLecturerContact(e.target.value)}
                              placeholder="Ex: +258 84 000 0000 ou docente@up.ac.mz"
                              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-2 flex gap-2">
                            <button
                              type="submit"
                              disabled={saving}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSubjectId(null)}
                              className="px-3 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
