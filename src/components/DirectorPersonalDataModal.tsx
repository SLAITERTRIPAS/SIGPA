import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Camera,
  Check,
  Clock,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Trash2,
  Upload,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { compressImageToAvatarDataUrl } from '../utils/fileStorage';

interface DirectorPersonalDataModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function DirectorPersonalDataModal({ isOpen, onClose }: DirectorPersonalDataModalProps) {
  const { directorProfile, updateDirectorProfile } = useAcademic();

  const [fullName, setFullName] = useState('');
  const [title, setTitle] = useState('');
  const [nuit, setNuit] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [officeRoom, setOfficeRoom] = useState('');
  const [consultationHours, setConsultationHours] = useState('');
  const [universityName, setUniversityName] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [courseName, setCourseName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');

  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState(false);

  useEffect(() => {
    if (!directorProfile || !isOpen) return;
    setFullName(directorProfile.fullName || '');
    setTitle(directorProfile.title || 'Prof. Doutor');
    setNuit(directorProfile.nuit || '');
    setEmail(directorProfile.email || '');
    setPhone(directorProfile.phone || '');
    setDepartment(directorProfile.department || '');
    setOfficeRoom(directorProfile.officeRoom || '');
    setConsultationHours(directorProfile.consultationHours || '');
    setUniversityName(directorProfile.universityName || '');
    setFacultyName(directorProfile.facultyName || '');
    setCourseName(directorProfile.courseName || '');
    setAvatarUrl(directorProfile.avatarUrl || '');
    setError(null);
    setSuccessNotice(false);
  }, [directorProfile, isOpen]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProcessingPhoto(true);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file, 200);
      setAvatarUrl(dataUrl);
    } catch {
      setError('Falha ao processar fotografia. Tente com JPG ou PNG.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setAvatarUrl('');
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const initials = (() => {
    const parts = (fullName || directorProfile.fullName || 'DC').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) {
      setError('Por favor preencha o Nome Completo do Director.');
      return;
    }

    setSaving(true);
    try {
      updateDirectorProfile({
        fullName: fullName.trim(),
        title: title.trim(),
        nuit: nuit.trim(),
        email: email.trim(),
        phone: phone.trim(),
        department: department.trim(),
        officeRoom: officeRoom.trim(),
        consultationHours: consultationHours.trim(),
        universityName: universityName.trim(),
        facultyName: facultyName.trim(),
        courseName: courseName.trim(),
        avatarUrl,
      });

      setSuccessNotice(true);
      setTimeout(() => {
        setSuccessNotice(false);
        onClose();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar dados do Director.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#040b1d] text-white px-5 sm:px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#091b3a] border border-blue-500/40 text-emerald-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide truncate">
                Dados do Director de Curso
              </h2>
              <p className="text-[11px] text-blue-200/90 truncate">
                {directorProfile.email} · NUIT: <span className="font-mono text-amber-300 font-bold">{directorProfile.nuit || '—'}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs sm:text-sm text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successNotice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs sm:text-sm text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-semibold">Dados e foto do Director actualizados com sucesso!</span>
            </div>
          )}

          {/* Fotografia / Avatar */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6">
            <div className="relative group shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white shadow-md bg-[#081736] flex items-center justify-center overflow-hidden">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={fullName || 'Foto do director'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-black text-emerald-400 tracking-wider font-mono">
                    {initials}
                  </span>
                )}
              </div>
              <label
                htmlFor="director-photo-upload"
                title="Clique para alterar fotografia"
                className="absolute bottom-0 right-0 p-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 border-2 border-white shadow-md cursor-pointer transition-transform hover:scale-105"
              >
                <Camera className="w-4 h-4" />
                <input
                  id="director-photo-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  disabled={processingPhoto}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Fotografia Oficial do Director
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  Apresentada no cabeçalho da direcção, despachos e relatórios do curso.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <label
                  htmlFor="director-photo-upload-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg shadow-2xs cursor-pointer transition-colors"
                >
                  {processingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0b4b75]" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-[#0b4b75]" />
                  )}
                  <span>{avatarUrl ? 'Substituir Foto' : 'Carregar Fotografia'}</span>
                  <input
                    id="director-photo-upload-btn"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={processingPhoto}
                    className="hidden"
                  />
                </label>

                {avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover Foto</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Dados Pessoais & Contactos */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
              <User className="w-4 h-4 text-[#0b4b75]" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                1. Identificação e Contactos
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Título Académico
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Prof. Doutor, Mestre, Dr."
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nome do Director de Curso"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NUIT
                </label>
                <input
                  type="text"
                  value={nuit}
                  onChange={(e) => setNuit(e.target.value)}
                  placeholder="Ex: 108164611"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefone / Celular
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+258 84/82..."
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correio Electrónico
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="director@ies.ac.mz"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>
            </div>
          </div>

          {/* Dados Institucionais & Atendimento */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
              <Building2 className="w-4 h-4 text-[#0b4b75]" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                2. Informações Institucionais e Horário de Gabinete
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Departamento
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Ex: Departamento de Engenharia Electrotécnica"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gabinete / Sala
                </label>
                <input
                  type="text"
                  value={officeRoom}
                  onChange={(e) => setOfficeRoom(e.target.value)}
                  placeholder="Ex: Bloco B, Sala 204"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Horário de Atendimento / Consulta
                </label>
                <input
                  type="text"
                  value={consultationHours}
                  onChange={(e) => setConsultationHours(e.target.value)}
                  placeholder="Ex: Terças e Quintas: 10h00 às 12h30"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instituição de Ensino Superior (IES)
                </label>
                <input
                  type="text"
                  value={universityName}
                  onChange={(e) => setUniversityName(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Curso sob Direcção
                </label>
                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold bg-[#0b4b75] hover:bg-[#083858] text-white rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A guardar alterações...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Guardar Alterações</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
