import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  Camera,
  Check,
  GraduationCap,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Trash2,
  Upload,
  User,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { useLiveWeather } from '../context/LiveWeatherContext';
import { MOZAMBIQUE_PROVINCES_DISTRICTS } from '../data/mozambiqueProvinces';
import { GenderType, StudyRegime } from '../types/academic';
import { compressImageToAvatarDataUrl } from '../utils/fileStorage';

interface StudentPersonalDataModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function StudentPersonalDataModal({ isOpen, onClose }: StudentPersonalDataModalProps) {
  const { profile, updateStudentProfile } = useAcademic();
  const { registerProfileFallback } = useLiveWeather();

  const [fullName, setFullName] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [idDocumentNumber, setIdDocumentNumber] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<GenderType>('Masculino');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [provinceName, setProvinceName] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState('');
  const [districtName, setDistrictName] = useState('');

  const [universityName, setUniversityName] = useState('');
  const [universityAcronym, setUniversityAcronym] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [courseName, setCourseName] = useState('');
  const [academicDegree, setAcademicDegree] = useState('Licenciatura');
  const [regime, setRegime] = useState<StudyRegime>('Laboral');
  const [admissionYear, setAdmissionYear] = useState<number>(new Date().getFullYear());

  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState(false);

  // Inicializar formulário com dados actuais do perfil
  useEffect(() => {
    if (!profile || !isOpen) return;
    setFullName(profile.fullName || '');
    setStudentNumber(profile.studentNumber || '');
    setIdDocumentNumber(profile.idDocumentNumber || '');
    setBirthDate(profile.birthDate || '');
    setGender(profile.gender || 'Masculino');
    setPhone(profile.phone || '');
    setEmail(profile.email || '');
    setAddress(profile.address || '');
    setPhotoUrl(profile.photoUrl || '');

    // Identificar província inicial
    const provMatch = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => {
      if (profile.provinceId && p.id === profile.provinceId) return true;
      if (profile.provinceName && p.name.toLowerCase().includes(profile.provinceName.toLowerCase())) return true;
      return false;
    });

    if (provMatch) {
      setSelectedProvinceId(provMatch.id);
      setProvinceName(provMatch.name);
      const distMatch = provMatch.districts.find((d) => {
        if (profile.districtId && d.id === profile.districtId) return true;
        if (profile.districtName && d.name.toLowerCase() === profile.districtName.toLowerCase()) return true;
        return false;
      });
      if (distMatch) {
        setSelectedDistrictId(distMatch.id);
        setDistrictName(distMatch.name);
      } else {
        setSelectedDistrictId(provMatch.districts[0]?.id || '');
        setDistrictName(provMatch.districts[0]?.name || '');
      }
    } else {
      setSelectedProvinceId(profile.provinceId || '');
      setProvinceName(profile.provinceName || '');
      setSelectedDistrictId(profile.districtId || '');
      setDistrictName(profile.districtName || '');
    }

    setUniversityName(profile.universityName || '');
    setUniversityAcronym(profile.universityAcronym || '');
    setFacultyName(profile.facultyName || '');
    setCourseName(profile.courseName || '');
    setAcademicDegree(profile.academicDegree || 'Licenciatura');
    setRegime(profile.regime || 'Laboral');
    setAdmissionYear(profile.admissionYear || new Date().getFullYear());

    setError(null);
    setSuccessNotice(false);
  }, [profile, isOpen]);

  // Lista de distritos da província actualmente seleccionada
  const activeProvinceDistricts = useMemo(() => {
    if (!selectedProvinceId) return [];
    const prov = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === selectedProvinceId);
    return prov ? prov.districts : [];
  }, [selectedProvinceId]);

  const handleProvinceChange = (newProvId: string) => {
    setSelectedProvinceId(newProvId);
    const prov = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === newProvId);
    if (prov) {
      setProvinceName(prov.name);
      if (prov.districts.length > 0) {
        setSelectedDistrictId(prov.districts[0].id);
        setDistrictName(prov.districts[0].name);
      } else {
        setSelectedDistrictId('');
        setDistrictName('');
      }
    } else {
      setProvinceName('');
      setSelectedDistrictId('');
      setDistrictName('');
    }
  };

  const handleDistrictChange = (newDistId: string) => {
    setSelectedDistrictId(newDistId);
    const dist = activeProvinceDistricts.find((d) => d.id === newDistId);
    setDistrictName(dist ? dist.name : '');
  };

  // Upload e compressão de foto de perfil
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProcessingPhoto(true);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file, 200);
      setPhotoUrl(dataUrl);
    } catch {
      setError('Não foi possível processar a fotografia seleccionada. Tente com outro formato (JPG ou PNG).');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUrl('');
  };

  // Fechar com Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !profile) return null;

  const initials = (() => {
    const parts = (fullName || profile.fullName).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'ES';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessNotice(false);

    if (!fullName.trim()) {
      setError('Por favor preencha o Nome Completo.');
      return;
    }
    if (!studentNumber.trim()) {
      setError('Por favor preencha o Número de Estudante.');
      return;
    }

    setSaving(true);
    try {
      await updateStudentProfile({
        fullName: fullName.trim(),
        studentNumber: studentNumber.trim().toUpperCase(),
        idDocumentNumber: idDocumentNumber.trim().toUpperCase(),
        birthDate: birthDate.trim(),
        gender,
        phone: phone.trim(),
        address: address.trim(),
        photoUrl,
        provinceId: selectedProvinceId,
        provinceName,
        districtId: selectedDistrictId,
        districtName,
        universityName: universityName.trim(),
        universityAcronym: universityAcronym.trim().toUpperCase(),
        facultyName: facultyName.trim(),
        courseName: courseName.trim(),
        academicDegree: academicDegree.trim(),
        regime,
        admissionYear: Number(admissionYear) || new Date().getFullYear(),
      });

      // Actualizar fallback meteorológico se a província/distrito tiverem mudado
      registerProfileFallback(provinceName, districtName, universityName);

      setSuccessNotice(true);
      setTimeout(() => {
        setSuccessNotice(false);
        onClose();
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar dados pessoais do estudante.');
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
        className="w-full max-w-3xl max-h-[92vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Modal */}
        <div className="bg-[#040b1d] text-white px-5 sm:px-6 py-4 border-b border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#091b3a] border border-blue-500/40 text-amber-400 flex items-center justify-center shrink-0">
              <UserCircle2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide truncate">
                Dados Pessoais do Utilizador Logado
              </h2>
              <p className="text-[11px] text-blue-200/90 truncate">
                {profile.email} · Código: <span className="font-mono text-amber-300 font-bold">{profile.studentNumber}</span>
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

        {/* Formulário com Scroll Interno */}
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
              <span className="font-semibold">Dados pessoais e fotografia actualizados com sucesso!</span>
            </div>
          )}

          {/* Secção Destaque: Fotografia de Perfil */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6">
            <div className="relative group shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white shadow-md bg-[#081736] flex items-center justify-center overflow-hidden">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={fullName || 'Foto do estudante'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-black text-amber-300 tracking-wider font-mono">
                    {initials}
                  </span>
                )}
              </div>
              <label
                htmlFor="student-photo-upload"
                title="Clique para alterar fotografia"
                className="absolute bottom-0 right-0 p-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-white shadow-md cursor-pointer transition-transform hover:scale-105"
              >
                <Camera className="w-4 h-4" />
                <input
                  id="student-photo-upload"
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
                  Fotografia Oficial do Utilizador
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                  A fotografia é visível no cabeçalho do sistema, pautas, cartões e fichas de inscrição.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <label
                  htmlFor="student-photo-upload-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg shadow-2xs cursor-pointer transition-colors"
                >
                  {processingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0b4b75]" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-[#0b4b75]" />
                  )}
                  <span>{photoUrl ? 'Substituir Foto' : 'Carregar Fotografia'}</span>
                  <input
                    id="student-photo-upload-btn"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={processingPhoto}
                    className="hidden"
                  />
                </label>

                {photoUrl && (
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

          {/* Secção 1: Identificação Pessoal */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
              <User className="w-4 h-4 text-[#0b4b75]" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                1. Identificação Pessoal
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Completo <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nome e apelido do estudante"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nº de Estudante / Código <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={studentNumber}
                  onChange={(e) => setStudentNumber(e.target.value.toUpperCase())}
                  placeholder="Ex: 20241088"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  BI / Passaporte / DIRE
                </label>
                <input
                  type="text"
                  value={idDocumentNumber}
                  onChange={(e) => setIdDocumentNumber(e.target.value.toUpperCase())}
                  placeholder="Ex: 110100234567M"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Data de Nascimento
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sexo / Género
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as GenderType)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                >
                  <option value="Masculino">Masculino</option>
                  <option value="Feminino">Feminino</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>
            </div>
          </div>

          {/* Secção 2: Contactos e Localização (Província / Distrito de Moçambique) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
              <MapPin className="w-4 h-4 text-[#0b4b75]" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                2. Contactos e Localização Geográfica
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefone / Celular
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+258 84/82/86/87..."
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Correio Electrónico (Email)
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    disabled
                    title="O e-mail está associado à conta autenticada"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-100 text-slate-600 border border-slate-300 rounded-lg cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Província de Residência
                </label>
                <select
                  value={selectedProvinceId}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                >
                  <option value="">Seleccione a província...</option>
                  {MOZAMBIQUE_PROVINCES_DISTRICTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Distrito de Residência
                </label>
                <select
                  value={selectedDistrictId}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  disabled={!selectedProvinceId}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75] disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">
                    {selectedProvinceId ? 'Seleccione o distrito...' : 'Escolha primeiro a província'}
                  </option>
                  {activeProvinceDistricts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Morada / Bairro / Endereço Completo
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ex: Bairro Central, Av. Eduardo Mondlane, Prédio 123"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>
            </div>
          </div>

          {/* Secção 3: Informações Académicas */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
              <GraduationCap className="w-4 h-4 text-[#0b4b75]" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                3. Informações Académicas e Institucionais
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instituição de Ensino Superior (IES)
                </label>
                <input
                  type="text"
                  value={universityName}
                  onChange={(e) => setUniversityName(e.target.value)}
                  placeholder="Ex: Universidade Eduardo Mondlane"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sigla da IES
                </label>
                <input
                  type="text"
                  value={universityAcronym}
                  onChange={(e) => setUniversityAcronym(e.target.value.toUpperCase())}
                  placeholder="Ex: UEM, UP, USTM..."
                  className="w-full px-3 py-2 text-xs sm:text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Faculdade / Escola
                </label>
                <input
                  type="text"
                  value={facultyName}
                  onChange={(e) => setFacultyName(e.target.value)}
                  placeholder="Ex: Faculdade de Engenharia"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Curso de Frequência
                </label>
                <input
                  type="text"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Ex: Engenharia Informática"
                  className="w-full px-3 py-2 text-xs sm:text-sm font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Grau Académico
                </label>
                <select
                  value={academicDegree}
                  onChange={(e) => setAcademicDegree(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                >
                  <option value="Licenciatura">Licenciatura</option>
                  <option value="Mestrado">Mestrado</option>
                  <option value="Doutoramento">Doutoramento</option>
                  <option value="Bacharelato">Bacharelato</option>
                  <option value="Pós-Graduação">Pós-Graduação</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Regime de Estudos
                </label>
                <select
                  value={regime}
                  onChange={(e) => setRegime(e.target.value as StudyRegime)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                >
                  <option value="Laboral">Laboral (Diurno)</option>
                  <option value="Pós-Laboral">Pós-Laboral (Nocturno)</option>
                  <option value="Ensino à Distância">Ensino à Distância</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ano de Ingresso / Admissão
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="1990"
                    max={new Date().getFullYear() + 2}
                    value={admissionYear}
                    onChange={(e) => setAdmissionYear(Number(e.target.value))}
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Rodapé com Botões de Gravação */}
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
