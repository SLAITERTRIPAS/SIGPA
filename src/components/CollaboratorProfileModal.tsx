import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  FileText,
  Loader2,
  Mail,
  Phone,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { compressImageToAvatarDataUrl } from '../utils/fileStorage';

const COLLABORATOR_STORAGE_KEY = 'sigpa_collaborator_profile_v2';

export interface CollaboratorProfileData {
  fullName: string;
  nuit: string;
  idDocumentNumber: string;
  gender: string;
  birthDate: string;
  fatherName: string;
  motherName: string;
  phone: string;
  email: string;
  primaryRole: string;
  leadershipRole: string;
  direction: string;
  department: string;
  sector: string;
  academicLevel: string;
  studyArea: string;
  photoUrl: string;
}

export function loadStoredCollaboratorProfile(defaultName = 'SLAITER TRIPAS', defaultEmail = ''): CollaboratorProfileData {
  try {
    const raw = localStorage.getItem(COLLABORATOR_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore
  }
  return {
    fullName: defaultName,
    nuit: '108164611',
    idDocumentNumber: '050305072524J',
    gender: 'Masculino (M)',
    birthDate: '1995-04-19',
    fatherName: '',
    motherName: '',
    phone: '+258 84 123 4567',
    email: defaultEmail || 'antonia.mutilima@songo.ac.mz',
    primaryRole: 'Assistente Técnico',
    leadershipRole: 'PROPRIETARIO DO SISTEMA',
    direction: '',
    department: '',
    sector: '',
    academicLevel: 'Licenciatura',
    studyArea: 'Engenharia Informática',
    photoUrl: '',
  };
}

export function saveStoredCollaboratorProfile(data: CollaboratorProfileData): void {
  try {
    localStorage.setItem(COLLABORATOR_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

interface CollaboratorProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileUpdated?: (updated: CollaboratorProfileData) => void;
}

export function CollaboratorProfileModal({
  isOpen,
  onClose,
  onProfileUpdated,
}: CollaboratorProfileModalProps) {
  const { profile, directorProfile, updateStudentProfile, updateDirectorProfile } = useAcademic();

  const [formData, setFormData] = useState<CollaboratorProfileData>(() =>
    loadStoredCollaboratorProfile(
      profile?.fullName || directorProfile?.fullName || 'SLAITER TRIPAS',
      profile?.email || directorProfile?.email || ''
    )
  );

  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const initialName = profile?.fullName || directorProfile?.fullName || 'SLAITER TRIPAS';
    const initialEmail = profile?.email || directorProfile?.email || '';
    const loaded = loadStoredCollaboratorProfile(initialName, initialEmail);

    // Mesclar com foto e contactos actuais da sessão activa
    const photo = profile?.photoUrl || directorProfile?.avatarUrl || loaded.photoUrl || '';
    const phone = profile?.phone || directorProfile?.phone || loaded.phone || '';
    const idDoc = profile?.idDocumentNumber || loaded.idDocumentNumber || '';
    const nuit = directorProfile?.nuit || loaded.nuit || '';

    setFormData({
      ...loaded,
      fullName: initialName,
      email: initialEmail || loaded.email,
      photoUrl: photo,
      phone: phone || loaded.phone,
      idDocumentNumber: idDoc || loaded.idDocumentNumber,
      nuit: nuit || loaded.nuit,
    });

    setError(null);
    setSuccessNotice(false);
  }, [isOpen, profile, directorProfile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFieldChange = (field: keyof CollaboratorProfileData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProcessingPhoto(true);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file, 200);
      setFormData((prev) => ({ ...prev, photoUrl: dataUrl }));
    } catch {
      setError('Não foi possível processar a fotografia. Tente com ficheiro JPG ou PNG.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setFormData((prev) => ({ ...prev, photoUrl: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim()) {
      setError('Por favor preencha o Nome Completo.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      saveStoredCollaboratorProfile(formData);

      // Sincronizar com perfil de estudante se logado
      if (profile && updateStudentProfile) {
        await updateStudentProfile({
          fullName: formData.fullName.trim(),
          photoUrl: formData.photoUrl,
          phone: formData.phone.trim(),
          idDocumentNumber: formData.idDocumentNumber.trim(),
          birthDate: formData.birthDate,
          gender: formData.gender.includes('Feminino') ? 'Feminino' : 'Masculino',
        });
      }

      // Sincronizar com perfil de diretor se logado
      if (directorProfile && updateDirectorProfile) {
        updateDirectorProfile({
          fullName: formData.fullName.trim(),
          avatarUrl: formData.photoUrl,
          phone: formData.phone.trim(),
          nuit: formData.nuit.trim(),
          department: formData.department || directorProfile.department,
        });
      }

      onProfileUpdated?.(formData);
      setSuccessNotice(true);
      setTimeout(() => {
        setSuccessNotice(false);
        onClose();
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar dados do colaborador.');
    } finally {
      setSaving(false);
    }
  };

  const initials = (() => {
    const parts = (formData.fullName || 'ST').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[94vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho Escuro Oficial como no Anexo */}
        <div className="bg-[#0f173a] text-white px-5 sm:px-6 py-4 border-b border-blue-900/60 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              {/* Badge Cápsula Superior */}
              <div className="inline-flex items-center px-3 py-0.5 rounded-full bg-[#1b2b57] border border-[#304780] text-[10.5px] font-bold text-[#8fa7db] tracking-wider uppercase">
                Processo Individual & Identificação
              </div>

              {/* Título Principal */}
              <div className="flex items-center gap-2.5 pt-0.5">
                <div className="w-8 h-8 rounded-full bg-[#1e2f5d] border border-amber-400/50 flex items-center justify-center text-amber-400 shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white truncate">
                  Atualizar Dados do Colaborador
                </h2>
              </div>

              <p className="text-[11px] sm:text-xs text-[#a2b3d6] leading-relaxed">
                Altere a sua fotografia e informações pessoais; serão aplicadas automaticamente no seu processo individual.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0 mt-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corpo com Scroll Interno */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
              {error}
            </div>
          )}

          {successNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 flex items-center gap-2 font-semibold">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Dados do colaborador gravados e aplicados com sucesso!</span>
            </div>
          )}

          {/* Cartão de Fotografia Oficial do Colaborador (Exatamente como Anexo) */}
          <div className="bg-[#f8faff] border border-[#dbe4f0] rounded-2xl p-4 flex flex-col sm:flex-row items-center sm:items-start gap-4">
            <div className="relative shrink-0">
              <div className="w-24 h-28 rounded-xl overflow-hidden border border-slate-300 bg-slate-200 shadow-xs flex items-center justify-center">
                {formData.photoUrl ? (
                  <img
                    src={formData.photoUrl}
                    alt={formData.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-black text-[#14224d] font-mono">{initials}</span>
                )}
              </div>
              {formData.photoUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  title="Remover foto"
                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow-md hover:bg-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left space-y-2">
              <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[#1b3b80] text-xs font-bold uppercase tracking-wide">
                <User className="w-3.5 h-3.5" />
                <span>Fotografia Oficial do Colaborador</span>
              </div>
              <p className="text-[11px] text-slate-500 leading-normal">
                Esta foto será aplicada no seu cabeçalho, cartão institucional e no campo oficial de fotografia do seu Processo Individual.
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1">
                <label
                  htmlFor="collab-photo-input"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#14224d] hover:bg-[#0d1736] rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {processingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Alterar Fotografia</span>
                  <input
                    id="collab-photo-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={processingPhoto}
                    className="hidden"
                  />
                </label>

                {formData.photoUrl && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline cursor-pointer"
                  >
                    Remover Foto
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Secção 1: IDENTIFICAÇÃO PESSOAL */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5c688c] uppercase tracking-wider pb-1 border-b border-slate-100">
              <FileText className="w-3.5 h-3.5 text-[#3b5998]" />
              <span>1. Identificação Pessoal</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.fullName}
                  onChange={(e) => handleFieldChange('fullName', e.target.value)}
                  placeholder="Nome Completo do Colaborador"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-semibold bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NUIT</label>
                  <input
                    type="text"
                    value={formData.nuit}
                    onChange={(e) => handleFieldChange('nuit', e.target.value)}
                    placeholder="Número Único de Identificação Tributária"
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Número do B.I. / Passaporte
                  </label>
                  <input
                    type="text"
                    value={formData.idDocumentNumber}
                    onChange={(e) => handleFieldChange('idDocumentNumber', e.target.value.toUpperCase())}
                    placeholder="Ex: 050305072524J"
                    className="w-full px-3.5 py-2 text-xs sm:text-sm font-mono bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Género</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => handleFieldChange('gender', e.target.value)}
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                  >
                    <option value="Masculino (M)">Masculino (M)</option>
                    <option value="Feminino (F)">Feminino (F)</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data de Nascimento
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={formData.birthDate}
                      onChange={(e) => handleFieldChange('birthDate', e.target.value)}
                      className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Filiação (Pai)
                  </label>
                  <input
                    type="text"
                    value={formData.fatherName}
                    onChange={(e) => handleFieldChange('fatherName', e.target.value)}
                    placeholder="Nome do Pai"
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Filiação (Mãe)
                  </label>
                  <input
                    type="text"
                    value={formData.motherName}
                    onChange={(e) => handleFieldChange('motherName', e.target.value)}
                    placeholder="Nome da Mãe"
                    className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Secção 2: CONTACTOS E COMUNICAÇÃO */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5c688c] uppercase tracking-wider pb-1 border-b border-slate-100">
              <Phone className="w-3.5 h-3.5 text-[#3b5998]" />
              <span>2. Contactos e Comunicação</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefone / Telemóvel
                </label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  placeholder="+258 84/86/82..."
                  className="w-full px-3.5 py-2 text-xs sm:text-sm font-mono bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correio Eletrónico (E-mail)
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleFieldChange('email', e.target.value)}
                  placeholder="antonia.mutilima@songo.ac.mz"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>
            </div>
          </div>

          {/* Secção 3: DADOS INSTITUCIONAIS & AFETAÇÃO */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5c688c] uppercase tracking-wider pb-1 border-b border-slate-100">
              <Building2 className="w-3.5 h-3.5 text-[#3b5998]" />
              <span>3. Dados Institucionais & Afetação</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cargo / Função Principal
                </label>
                <input
                  type="text"
                  value={formData.primaryRole}
                  onChange={(e) => handleFieldChange('primaryRole', e.target.value)}
                  placeholder="Ex: Assistente Técnico"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cargo de Chefia
                </label>
                <input
                  type="text"
                  value={formData.leadershipRole}
                  onChange={(e) => handleFieldChange('leadershipRole', e.target.value)}
                  placeholder="Ex: PROPRIETARIO DO SISTEMA"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Direção / Unidade Orgânica <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.direction}
                  onChange={(e) => handleFieldChange('direction', e.target.value)}
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                >
                  <option value="">Selecione a Direção...</option>
                  <option value="Direção Pedagógica">Direção Pedagógica</option>
                  <option value="Direção de Engenharia e Tecnologias">Direção de Engenharia e Tecnologias</option>
                  <option value="Direção Científica e Pós-Graduação">Direção Científica e Pós-Graduação</option>
                  <option value="Direção de Administração e Finanças">Direção de Administração e Finanças</option>
                  <option value="Direção Geral Institucional">Direção Geral Institucional</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Departamento de Afetação <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.department}
                  onChange={(e) => handleFieldChange('department', e.target.value)}
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                >
                  <option value="">Selecione o Departamento...</option>
                  <option value="Departamento de Engenharia Informática">Departamento de Engenharia Informática</option>
                  <option value="Departamento de Tecnologias de Informação">Departamento de Tecnologias de Informação</option>
                  <option value="Departamento de Ciências de Educação">Departamento de Ciências de Educação</option>
                  <option value="Secretaria Geral e Registos Académicos">Secretaria Geral e Registos Académicos</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Setor / Repartição de Afetação
                </label>
                <select
                  value={formData.sector}
                  onChange={(e) => handleFieldChange('sector', e.target.value)}
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                >
                  <option value="">Selecione o Setor / Repartição (opcional se afeto ao departamento direto)...</option>
                  <option value="Setor de Registos e Matrículas">Setor de Registos e Matrículas</option>
                  <option value="Repartição de Informática e Redes">Repartição de Informática e Redes</option>
                  <option value="Setor de Tesouraria e Emolumentos">Setor de Tesouraria e Emolumentos</option>
                  <option value="Gabinete de Apoio Psicopedagógico">Gabinete de Apoio Psicopedagógico</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Habilitações Literárias (Nível Académico)
                </label>
                <input
                  type="text"
                  value={formData.academicLevel}
                  onChange={(e) => handleFieldChange('academicLevel', e.target.value)}
                  placeholder="Ex: Licenciatura / Mestrado / Doutoramento"
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Área de Formação
                </label>
                <input
                  type="text"
                  value={formData.studyArea}
                  onChange={(e) => handleFieldChange('studyArea', e.target.value)}
                  placeholder="Ex: Engenharia Informática / Gestão / ..."
                  className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#14224d]"
                />
              </div>
            </div>
          </div>

          {/* Rodapé: Cancelar e Gravar & Atualizar Dados */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs sm:text-sm font-bold bg-[#14224d] hover:bg-[#0d1736] text-white rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A gravar dados...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Gravar & Atualizar Dados</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
