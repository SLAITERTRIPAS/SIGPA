import React, { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { CourseDirectorProfile } from '../types/academic';
import { SYSTEM_ADMIN_PROFILE } from '../data/defaultDirectorData';

export function DirectorOnboardingModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const {
    registeredDirectors,
    registerDirectorByAdmin,
    deleteDirectorByAdmin,
    courseManagement,
    loginAsDirector,
  } = useAcademic();

  const [fullName, setFullName] = useState('');
  const [title, setTitle] = useState('Prof. Doutor');
  const [nuit, setNuit] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [universityName, setUniversityName] = useState(courseManagement.universityName || '');
  const [universityAcronym, setUniversityAcronym] = useState(courseManagement.universityAcronym || '');
  const [facultyName, setFacultyName] = useState(courseManagement.facultyName || '');
  const [courseName, setCourseName] = useState(courseManagement.courseName || '');
  const [academicDegree, setAcademicDegree] = useState('Licenciatura');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanNuit = nuit.replace(/\s+/g, '');
    if (!/^\d{9}$/.test(cleanNuit)) {
      setError('O NUIT deve conter exactamente 9 dígitos numéricos (ex: 102938475).');
      return;
    }
    if (!password.trim()) {
      setError('Defina uma senha inicial para o Diretor de Curso.');
      return;
    }

    const created: CourseDirectorProfile = registerDirectorByAdmin({
      fullName: fullName.trim(),
      title: title.trim() || 'Prof. Doutor',
      nuit: cleanNuit,
      password: password.trim(),
      email: email.trim(),
      phone: phone.trim(),
      department: department.trim(),
      universityId: 'mz_unipungue_tete',
      universityName: universityName.trim(),
      universityAcronym: universityAcronym.trim(),
      facultyId: 'fac_unipungue_tete_cienc',
      facultyName: facultyName.trim(),
      courseId: `crs_${courseName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      courseName: courseName.trim(),
      academicDegree: academicDegree.trim() || 'Licenciatura',
    });

    setNotice(
      `Diretor "${created.fullName}" registado com sucesso! Pode autenticar-se com o NUIT ${created.nuit}.`
    );
    setFullName('');
    setNuit('');
    setPassword('');
    setEmail('');
    setPhone('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl my-8 border border-slate-200">
        {/* Cabeçalho do Administrador */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-amber-500/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide">
                Administração do Sistema · Registo de Diretores de Curso
              </h2>
              <p className="text-xs text-slate-300">
                Cadastre os Diretores de Curso / Docentes com o seu NUIT (9 dígitos) e Senha de Acesso.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {/* Credenciais do Administrador do Sistema */}
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="font-bold uppercase tracking-wider text-amber-900">
                  Dados do Administrador do Sistema
                </p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Utilize o NUIT ou E-mail e a Senha abaixo na capa inicial para abrir este painel de gestão.
                </p>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 bg-amber-200/70 text-amber-950 rounded-lg font-bold text-[11px] self-start">
                {SYSTEM_ADMIN_PROFILE.fullName}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs">
              <div className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg">
                NUIT: <strong>{SYSTEM_ADMIN_PROFILE.nuit}</strong>
              </div>
              <div className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg">
                Senha: <strong>{SYSTEM_ADMIN_PROFILE.password}</strong>
              </div>
              <div className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg truncate">
                E-mail: <strong>{SYSTEM_ADMIN_PROFILE.email}</strong>
              </div>
            </div>
          </div>

          {/* Lista de Diretores Registados */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <KeyRound className="w-3.5 h-3.5 text-amber-600" />
              <span>Diretores de Curso Registados ({registeredDirectors.length})</span>
            </h3>
            {registeredDirectors.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                Nenhum diretor de curso registado no sistema. Utilize o formulário abaixo para registar um diretor.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">NUIT (Login)</th>
                      <th className="py-2.5 px-3">Senha</th>
                      <th className="py-2.5 px-3">Nome / Título</th>
                      <th className="py-2.5 px-3">Curso</th>
                      <th className="py-2.5 px-3">E-mail</th>
                      <th className="py-2.5 px-3 text-right">Acções</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registeredDirectors.map((dir) => (
                      <tr key={dir.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-900 whitespace-nowrap">
                          {dir.nuit || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {dir.password || 'admin'}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-900">{dir.fullName}</p>
                          <p className="text-[11px] text-slate-500">{dir.title}</p>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{dir.courseName}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{dir.email}</td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              if (dir.nuit) {
                                await loginAsDirector(dir.nuit, dir.password);
                                onClose();
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg mr-1.5 cursor-pointer"
                          >
                            Entrar
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteDirectorByAdmin(dir.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer align-middle"
                            title="Remover Diretor"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Formulário de Novo Registo de Diretor */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200 pt-5 space-y-4 text-xs">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-900" />
              <span>Registar Novo Diretor de Curso</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  NUIT (9 dígitos — Identificador de Login) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={9}
                  value={nuit}
                  onChange={(e) => setNuit(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  placeholder="Ex: 102938475"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Senha de Acesso *
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Prof. Doutor Armando Manuel Cossa"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título Académico</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Prof. Doutor / Mestre"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">E-mail Institucional *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="diretor@upungue.ac.mz"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Telefone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+258 84 000 0000"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Universidade *</label>
                <input
                  type="text"
                  required
                  value={universityName}
                  onChange={(e) => setUniversityName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sigla *</label>
                <input
                  type="text"
                  required
                  value={universityAcronym}
                  onChange={(e) => setUniversityAcronym(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Faculdade *</label>
                <input
                  type="text"
                  required
                  value={facultyName}
                  onChange={(e) => setFacultyName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Curso *</label>
                <input
                  type="text"
                  required
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Grau Académico</label>
                <input
                  type="text"
                  value={academicDegree}
                  onChange={(e) => setAcademicDegree(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Departamento</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-blue-900 hover:bg-blue-950 rounded-xl cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Registar Diretor de Curso</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
