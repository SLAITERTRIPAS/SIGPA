import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Upload,
  FileText,
  UserCheck,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { GenderType, StudyRegime } from '../types/academic';
import { compressImageToAvatarDataUrl, compressImageToLogoDataUrl } from '../utils/fileStorage';
import { MOZAMBIQUE_PROVINCES_DISTRICTS } from '../data/mozambiqueProvinces';
import { CURRICULUM_TEMPLATES } from '../data/institutionsCatalog';
import { formatAuthError, hashPassword } from '../utils/studentAuth';
import { InstitutionLogo } from './InstitutionLogo';

interface StudentOnboardingProps {
  coverMode?: boolean;
  onCancelCoverMode?: () => void;
}

export function StudentOnboarding({ coverMode = false, onCancelCoverMode }: StudentOnboardingProps = {}) {
  const {
    user,
    profile,
    universities,
    createUniversity,
    createFaculty,
    createCourse,
    registerStudentProfile,
    createStudentAccountFromCover,
    confirmCredentials,
    setIsCredentialsConfirmed,
    setIsRegisteringProfile,
    awaitingRegistrationConfirm,
    setAwaitingRegistrationConfirm,
    getCourseCurriculumPlan,
    isCurriculumPlanDisabled,
    logout,
  } = useAcademic();

  const [fullName, setFullName] = useState(user?.displayName || '');
  const [studentNumber, setStudentNumber] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [accessPassword, setAccessPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  // Fluxo de confirmação obrigatória de credenciais após registo
  const [localWaitingConfirm, setLocalWaitingConfirm] = useState(false);
  const isRegisteredWaitingConfirm = awaitingRegistrationConfirm || (Boolean(profile) && localWaitingConfirm);
  const [reconfirmCode, setReconfirmCode] = useState('');
  const [reconfirmPassword, setReconfirmPassword] = useState('');
  const [showReconfirmPassword, setShowReconfirmPassword] = useState(false);
  const [reconfirmError, setReconfirmError] = useState<string | null>(null);
  const [confirmingCredentials, setConfirmingCredentials] = useState(false);

  const [idDocumentNumber, setIdDocumentNumber] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<GenderType>('Masculino');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');

  // Province and District selection (sem província pré-seleccionada por padrão)
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const selectedProvince = useMemo(
    () => MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === selectedProvinceId) || null,
    [selectedProvinceId]
  );

  const [selectedDistrictId, setSelectedDistrictId] = useState('');
  const selectedDistrict = useMemo(
    () => selectedProvince?.districts.find((d) => d.id === selectedDistrictId) || null,
    [selectedProvince, selectedDistrictId]
  );

  // Filter higher education schools belonging to the selected district
  const districtUniversities = useMemo(() => {
    if (!selectedDistrictId) return [];
    const directMatches = universities.filter(
      (u) => u.districtId === selectedDistrictId
    );
    if (directMatches.length > 0) return directMatches;
    // If no institution explicitly tied to this district yet, show universities in the same province
    return universities.filter(
      (u) => !u.provinceId || u.provinceId === selectedProvinceId
    );
  }, [universities, selectedDistrictId, selectedProvinceId]);

  const hasSpecificDistrictInstitutions = useMemo(() => {
    return universities.some((u) => u.districtId === selectedDistrictId);
  }, [universities, selectedDistrictId]);

  const [selectedUnivId, setSelectedUnivId] = useState(
    districtUniversities[0]?.id || universities[0]?.id || ''
  );
  const selectedUniv = useMemo(
    () => universities.find((u) => u.id === selectedUnivId) || null,
    [universities, selectedUnivId]
  );

  const [selectedFacId, setSelectedFacId] = useState(
    selectedUniv?.faculties[0]?.id || universities[0]?.faculties[0]?.id || ''
  );
  const selectedFac = useMemo(
    () => selectedUniv?.faculties.find((f) => f.id === selectedFacId) || null,
    [selectedUniv, selectedFacId]
  );

  // Study Regime selection: Laboral, Pós-laboral, EAD (inicia como null para ocultar dados abaixo)
  const [selectedRegime, setSelectedRegime] = useState<StudyRegime | null>(null);

  // Filter courses belonging to the selected regime
  const filteredCourses = useMemo(() => {
    if (!selectedFac || !selectedRegime) return [];
    return selectedFac.courses.filter(
      (c) => !c.regime || c.regime === selectedRegime
    );
  }, [selectedFac, selectedRegime]);

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const selectedCourse = useMemo(
    () => selectedFac?.courses.find((c) => c.id === selectedCourseId) || null,
    [selectedFac, selectedCourseId]
  );

  // Explicit course duration state (editable by the student)
  const [courseDurationYears, setCourseDurationYears] = useState(4);
  const [totalSemesters, setTotalSemesters] = useState(8);

  useEffect(() => {
    if (selectedCourse) {
      const yrs = selectedCourse.durationYears || 4;
      const sems = selectedCourse.totalSemesters || yrs * 2;
      setCourseDurationYears(yrs);
      setTotalSemesters(sems);
    }
  }, [selectedCourse]);

  // Checagem se o curso já possui plano curricular registado no sistema (pelo Admin ou modelo base)
  const matchedCurriculum = useMemo(() => {
    if (!selectedCourse?.name) return null;
    const adminPlan = getCourseCurriculumPlan(selectedCourse.id, selectedCourse.name);
    if (adminPlan && adminPlan.courses.length > 0) {
      return {
        key: adminPlan.courseKey,
        title: `Plano Oficial Carregado — ${adminPlan.courseName}`,
        courseCount: adminPlan.courses.length,
      };
    }
    if (isCurriculumPlanDisabled(selectedCourse.id, selectedCourse.name)) {
      return null;
    }
    const norm = selectedCourse.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (norm.includes('informatica aplicada')) {
      return {
        key: 'informatica_aplicada',
        title: CURRICULUM_TEMPLATES.informatica_aplicada.label,
        courseCount: CURRICULUM_TEMPLATES.informatica_aplicada.courses.length,
      };
    }
    if (
      norm.includes('informatica') ||
      norm.includes('computacao') ||
      norm.includes('software') ||
      norm.includes('tecnologia')
    ) {
      return {
        key: 'informatica',
        title: CURRICULUM_TEMPLATES.informatica.label,
        courseCount: CURRICULUM_TEMPLATES.informatica.courses.length,
      };
    }
    if (
      norm.includes('gestao') ||
      norm.includes('administracao') ||
      norm.includes('economia') ||
      norm.includes('contabilidade')
    ) {
      return {
        key: 'gestao',
        title: CURRICULUM_TEMPLATES.gestao.label,
        courseCount: CURRICULUM_TEMPLATES.gestao.courses.length,
      };
    }
    return null;
  }, [selectedCourse?.id, selectedCourse?.name, getCourseCurriculumPlan, isCurriculumPlanDisabled]);

  const [curriculumPlanFile, setCurriculumPlanFile] = useState<{
    name: string;
    size: number;
    uploadedAt: string;
  } | null>(null);

  const handleCurriculumPlanUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > 20 * 1024 * 1024) {
      setError('O ficheiro do plano curricular excede o limite máximo de 20 MB.');
      return;
    }
    setCurriculumPlanFile({
      name: file.name,
      size: file.size,
      uploadedAt: new Date().toISOString(),
    });
  };

  const [admissionYear, setAdmissionYear] = useState(new Date().getFullYear());

  // Inline institution creation states
  const [showNewUniv, setShowNewUniv] = useState(false);
  const [newUnivName, setNewUnivName] = useState('');
  const [newUnivAcronym, setNewUnivAcronym] = useState('');
  const [newUnivLogoUrl, setNewUnivLogoUrl] = useState('');
  const [selectedUnivCustomLogo, setSelectedUnivCustomLogo] = useState('');

  const [showNewFac, setShowNewFac] = useState(false);
  const [newFacName, setNewFacName] = useState('');

  const [showNewCourse, setShowNewCourse] = useState(false);
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseDegree, setNewCourseDegree] = useState('Licenciatura');
  const [newCourseYears, setNewCourseYears] = useState(4);
  const [newCourseSemesters, setNewCourseSemesters] = useState(8);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleProvinceChange = (provId: string) => {
    setSelectedProvinceId(provId);
    const p = MOZAMBIQUE_PROVINCES_DISTRICTS.find((x) => x.id === provId);
    if (!provId) {
      setSelectedDistrictId('');
      setSelectedUnivId('');
      setSelectedFacId('');
      setSelectedCourseId('');
      return;
    }
    const firstDist = p?.districts[0];
    const distId = firstDist?.id || '';
    setSelectedDistrictId(distId);

    const matchUnivs = universities.filter(
      (u) => u.districtId === distId || (!u.districtId && u.provinceId === provId)
    );
    const firstUniv = matchUnivs[0] || universities[0];
    setSelectedUnivId(firstUniv?.id || '');
    const firstFac = firstUniv?.faculties[0];
    setSelectedFacId(firstFac?.id || '');
    const fCourses = firstFac?.courses || [];
    setSelectedCourseId(fCourses[0]?.id || '');
  };

  const handleDistrictChange = (distId: string) => {
    setSelectedDistrictId(distId);
    const inDist = universities.filter(
      (u) => u.districtId === distId || (!u.districtId && u.provinceId === selectedProvinceId)
    );
    if (inDist.length > 0) {
      setSelectedUnivId(inDist[0].id);
      const firstFac = inDist[0].faculties[0];
      setSelectedFacId(firstFac?.id || '');
      const fCourses = firstFac?.courses || [];
      setSelectedCourseId(fCourses[0]?.id || '');
    }
  };

  const handleUnivChange = (univId: string) => {
    setSelectedUnivId(univId);
    const u = universities.find((x) => x.id === univId);
    const firstFac = u?.faculties[0];
    setSelectedFacId(firstFac?.id || '');
    const fCourses = firstFac?.courses || [];
    setSelectedCourseId(fCourses[0]?.id || '');
  };

  const handleFacChange = (facId: string) => {
    setSelectedFacId(facId);
    const f = selectedUniv?.faculties.find((x) => x.id === facId);
    const fCourses = f?.courses || [];
    setSelectedCourseId(fCourses[0]?.id || '');
  };

  const handleRegimeChange = (regime: StudyRegime) => {
    setSelectedRegime(regime);
    const fCourses = selectedFac
      ? selectedFac.courses.filter((c) => !c.regime || c.regime === regime)
      : [];
    setSelectedCourseId(fCourses[0]?.id || '');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToAvatarDataUrl(file, 160);
      setPhotoUrl(compressed);
    } catch {
      setError('Não foi possível processar a fotografia seleccionada.');
    }
  };

  const handleNewUnivLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToLogoDataUrl(file, 220);
      setNewUnivLogoUrl(compressed);
    } catch {
      setError('Não foi possível processar o logotipo da instituição.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSelectedUnivLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressImageToLogoDataUrl(file, 220);
      setSelectedUnivCustomLogo(compressed);
    } catch {
      setError('Não foi possível processar o logotipo da instituição.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateUniversity = async () => {
    if (newUnivName.trim().length < 2 || newUnivAcronym.trim().length < 1) {
      setError('Indique o nome e a sigla da universidade.');
      return;
    }
    if (!newUnivLogoUrl) {
      setError('Ao registar uma instituição, deve aplicar o logotipo da instituição.');
      return;
    }
    setError(null);
    try {
      const created = await createUniversity(newUnivName, newUnivAcronym, {
        provinceId: selectedProvinceId,
        districtId: selectedDistrictId,
        logoUrl: newUnivLogoUrl,
      });
      setSelectedUnivId(created.id);
      setSelectedUnivCustomLogo(created.logoUrl || newUnivLogoUrl);
      setSelectedFacId('');
      setSelectedCourseId('');
      setNewUnivName('');
      setNewUnivAcronym('');
      setNewUnivLogoUrl('');
      setShowNewUniv(false);
      setShowNewFac(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar a instituição.');
    }
  };

  const handleCreateFaculty = async () => {
    if (!selectedUnivId || newFacName.trim().length < 2) {
      setError('Seleccione uma universidade e indique o nome da faculdade.');
      return;
    }
    setError(null);
    try {
      const created = await createFaculty(selectedUnivId, newFacName);
      setSelectedFacId(created.id);
      setSelectedCourseId('');
      setNewFacName('');
      setShowNewFac(false);
      setShowNewCourse(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar a faculdade.');
    }
  };

  const handleCreateCourse = async () => {
    if (!selectedRegime) {
      setError('Seleccione um regime de estudos antes de adicionar um curso.');
      return;
    }
    if (!selectedUnivId || !selectedFacId || newCourseName.trim().length < 2) {
      setError('Indique o nome do curso e associe à faculdade.');
      return;
    }
    setError(null);
    try {
      const created = await createCourse(selectedUnivId, selectedFacId, {
        name: newCourseName,
        academicDegree: newCourseDegree,
        durationYears: newCourseYears,
        totalSemesters: newCourseSemesters,
        regime: selectedRegime,
      });
      setSelectedCourseId(created.id);
      setCourseDurationYears(newCourseYears);
      setTotalSemesters(newCourseSemesters);
      setNewCourseName('');
      setShowNewCourse(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar o curso.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) return setError('Indique o nome completo.');
    if (studentNumber.trim().length < 2) return setError('Indique o código de estudante.');
    const cleanEmail = (email || user?.email || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail.length < 5) {
      return setError('Indique um endereço de e-mail válido.');
    }
    if (accessPassword.length < 6) {
      return setError('A senha de acesso deve ter no mínimo 6 caracteres.');
    }
    if (accessPassword !== confirmPassword) {
      return setError('A confirmação da senha não coincide com a senha de acesso indicada.');
    }
    if (idDocumentNumber.trim().length < 4) return setError('Indique o número de BI ou Passaporte.');
    if (!birthDate) return setError('Indique a data de nascimento.');
    if (phone.trim().length < 6) return setError('Indique um número de telefone válido.');
    if (address.trim().length < 3) return setError('Indique o endereço.');
    if (!selectedProvince || !selectedDistrict) {
      return setError('Seleccione a província e o distrito.');
    }
    if (!selectedRegime) {
      return setError('Seleccione o regime de estudos (Laboral, Pós-laboral ou EAD).');
    }
    if (!selectedUniv || !selectedFac || !selectedCourse) {
      return setError('Seleccione (ou registe) a escola de ensino superior, faculdade e curso.');
    }
    if (selectedCourse && !matchedCurriculum && !curriculumPlanFile) {
      return setError(
        'Regra Institucional: O curso selecionado não possui plano curricular registado no sistema. É obrigatório fazer o upload do documento do plano curricular descarregado na plataforma oficial da instituição.'
      );
    }
    if (courseDurationYears < 1 || totalSemesters < 1) {
      return setError('Indique uma duração do curso válida.');
    }

    setSubmitting(true);
    setIsRegisteringProfile(true);
    try {
      const passwordHash = await hashPassword(studentNumber, accessPassword);

      const profilePayload = {
        fullName: fullName.trim(),
        studentNumber: studentNumber.trim().toUpperCase(),
        passwordHash,
        idDocumentNumber: idDocumentNumber.trim(),
        birthDate,
        gender,
        phone: phone.trim(),
        email: cleanEmail,
        address: address.trim(),
        photoUrl,
        provinceId: selectedProvince.id,
        provinceName: selectedProvince.name,
        districtId: selectedDistrict.id,
        districtName: selectedDistrict.name,
        universityId: selectedUniv.id,
        universityName: selectedUniv.name,
        universityAcronym: selectedUniv.acronym,
        universityLogoUrl: selectedUnivCustomLogo || selectedUniv.logoUrl || '',
        facultyId: selectedFac.id,
        facultyName: selectedFac.name,
        courseId: selectedCourse.id,
        courseName: selectedCourse.name,
        academicDegree: selectedCourse.academicDegree,
        courseDurationYears: Number(courseDurationYears),
        totalSemesters: Number(totalSemesters),
        admissionYear: Number(admissionYear),
        regime: selectedRegime,
        curriculumPlanFileName: curriculumPlanFile?.name,
        curriculumPlanFileUploadedAt: curriculumPlanFile?.uploadedAt,
      };

      if (!user) {
        await createStudentAccountFromCover(profilePayload, accessPassword);
      } else {
        await registerStudentProfile(profilePayload);
      }

      setSubmitting(false);
      setLocalWaitingConfirm(true);
      setAwaitingRegistrationConfirm(true);
      setReconfirmCode('');
      setReconfirmPassword('');
      setReconfirmError(null);
    } catch (err) {
      setIsRegisteringProfile(false);
      setAwaitingRegistrationConfirm(false);
      setError(formatAuthError(err));
      setSubmitting(false);
    }
  };

  const handleReconfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReconfirmError(null);
    if (!reconfirmCode.trim() || !reconfirmPassword) {
      setReconfirmError('Por favor, indique o Código do Estudante e a Senha de Acesso.');
      return;
    }
    setConfirmingCredentials(true);
    try {
      const ok = await confirmCredentials(reconfirmCode, reconfirmPassword);
      if (ok) {
        setIsCredentialsConfirmed(true);
        setIsRegisteringProfile(false);
        setAwaitingRegistrationConfirm(false);
        setLocalWaitingConfirm(false);
      } else {
        setReconfirmError('Código do estudante ou senha incorrectos. Recoloque as credenciais que configurou durante o registo.');
        setConfirmingCredentials(false);
      }
    } catch (err) {
      setReconfirmError(err instanceof Error ? err.message : 'Erro ao confirmar credenciais.');
      setConfirmingCredentials(false);
    }
  };

  if (isRegisteredWaitingConfirm) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
          <div className="mb-4">
            <button
              type="button"
              onClick={() => {
                setAwaitingRegistrationConfirm(false);
                setLocalWaitingConfirm(false);
                if (coverMode && onCancelCoverMode) {
                  onCancelCoverMode();
                } else {
                  logout();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar ao Login</span>
            </button>
          </div>
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="text-center mb-6">
            <span className="inline-block text-[11px] font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full mb-2">
              Registo Concluído com Sucesso
            </span>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Confirme as suas Credenciais
            </h2>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Por motivos de segurança e para validar o seu primeiro acesso à <strong>Área de Trabalho do Estudante</strong>, por favor recoloque o seu <strong>Código do Estudante</strong> e a <strong>Senha</strong> que acabou de definir:
            </p>
          </div>

          {reconfirmError && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-medium leading-relaxed">
              {reconfirmError}
            </div>
          )}

          <form onSubmit={handleReconfirmSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Código do Estudante *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={reconfirmCode}
                onChange={(e) => setReconfirmCode(e.target.value)}
                placeholder="Ex: 20260419"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Senha de Acesso *
              </label>
              <div className="relative">
                <input
                  type={showReconfirmPassword ? 'text' : 'password'}
                  required
                  value={reconfirmPassword}
                  onChange={(e) => setReconfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                />
                <button
                  type="button"
                  onClick={() => setShowReconfirmPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showReconfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={confirmingCredentials}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60 shadow-sm"
            >
              <span>{confirmingCredentials ? 'A validar credenciais...' : 'Confirmar e Entrar na Área de Trabalho'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="w-full pl-1.5 pr-4 sm:pl-2 sm:pr-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/assets/aistudio/SIGPA_517fff9d.png"
                alt="SIGPA"
                className="w-full h-full object-contain"
              />
            </div>
            <span className="text-base sm:text-lg font-semibold text-slate-900">
              SIGPA · Sistema de Gestão do Percurso Académico
            </span>
          </div>
          <div className="flex items-center gap-4">
            {user?.email && <span className="text-xs text-slate-500 hidden sm:inline">{user.email}</span>}
            {coverMode && onCancelCoverMode ? (
              <button
                type="button"
                onClick={onCancelCoverMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao Login</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="mb-8">
          <p className="text-xs font-medium text-blue-900 mb-2">
            Configuração Inicial da Conta · Regras RG01 e RG02 (Moçambique)
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 tracking-tight mb-2">
            Registo do Estudante e Vínculo Institucional
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Preencha os seus dados pessoais, seleccione a província, o distrito de pertença, as escolas de ensino superior daquele distrito, o regime e a duração do curso.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Dados Pessoais */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
            <div className="flex items-center gap-2.5 pb-4 mb-6 border-b border-slate-100">
              <UserCheck className="w-5 h-5 text-blue-900" />
              <h2 className="text-lg font-semibold text-slate-900">01. Dados Pessoais</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-3 flex flex-col items-start gap-3">
                <div className="w-24 h-24 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Fotografia do estudante"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs text-slate-500 text-center px-2">
                      Foto opcional
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Carregar Foto</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nome completo *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Franziss Tripalonga"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Código de Estudante (atribuído pela universidade) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(e.target.value)}
                    placeholder="Ex: 11.0588.2021"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Número de BI ou Passaporte *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={idDocumentNumber}
                    onChange={(e) => setIdDocumentNumber(e.target.value)}
                    placeholder="Ex: 004589123LA042"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Data de nascimento *
                  </label>
                  <input
                    type="date"
                    required
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Sexo *
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as GenderType)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  >
                    <option value="Masculino">Masculino</option>
                    <option value="Feminino">Feminino</option>
                    <option value="Outro">Outro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Telefone *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+258 84 000 0000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    E-mail {user?.email && !coverMode ? 'verificado' : 'institucional ou pessoal *'}
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={150}
                    disabled={Boolean(user?.email && !coverMode)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Ex: estudante@uem.ac.mz"
                    className={`w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 ${
                      user?.email && !coverMode ? 'bg-slate-100 text-slate-600' : 'bg-white text-slate-900'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Endereço residencial *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={250}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Bairro, Rua, Casa nº"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>

                {/* Configuração de Credenciais de Acesso */}
                <div className="sm:col-span-2 p-5 bg-gradient-to-br from-blue-50/70 to-slate-50 border border-blue-200 rounded-xl space-y-3.5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-blue-900" />
                    <h3 className="text-xs font-bold text-blue-950 uppercase tracking-wide">
                      Credenciais de Acesso ao Sistema (Para Iniciar Sessão) *
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600">
                    O <strong>Código de Estudante</strong> (definido acima) e a <strong>Senha</strong> definida abaixo serão as suas credenciais obrigatórias para aceder à Área de Trabalho. Após submeter o registo, o sistema solicitará que as recoloque para validação de segurança.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                        Senha de Acesso (Mínimo 6 caracteres) *
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={accessPassword}
                          onChange={(e) => setAccessPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 pr-10 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-500 mt-1 block">
                        Senha secreta para acesso aos seus registos e notas.
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                        Confirmar Senha de Acesso *
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                        />
                      </div>
                      {confirmPassword && (
                        <p className={`text-xs mt-1.5 font-medium ${
                          accessPassword === confirmPassword ? 'text-emerald-700' : 'text-red-600'
                        }`}>
                          {accessPassword === confirmPassword
                            ? '✓ As senhas coincidem'
                            : '✗ A confirmação não coincide com a senha'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Dados Académicos e Cadastro Institucional */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
            <div className="flex items-center justify-between gap-4 pb-4 mb-6 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-blue-900" />
                <h2 className="text-lg font-semibold text-slate-900">
                  02. Instituição, Faculdade, Curso e Duração
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Filtre por distrito e indique a duração
              </span>
            </div>

            {/* Provincia e Distrito */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  1. Província de Moçambique *
                </label>
                <select
                  value={selectedProvinceId}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 font-medium"
                >
                  <option value="">— Seleccione a província —</option>
                  {MOZAMBIQUE_PROVINCES_DISTRICTS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.districts.length} distritos)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  2. Distrito da Alçada{selectedProvince ? ` (${selectedProvince.name})` : ''} *
                </label>
                <select
                  value={selectedDistrictId}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  disabled={!selectedProvince}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 font-medium disabled:bg-slate-100"
                >
                  <option value="">
                    {selectedProvince ? '— Seleccione o distrito —' : '— Escolha primeiro a província —'}
                  </option>
                  {selectedProvince?.districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Regime de Estudos Selector (§ Regime: Laboral, Pós-laboral, EAD) */}
            <div className={`mb-6 p-4 rounded-xl border transition-all ${
              !selectedRegime
                ? 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-200/50'
                : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                  3. Regime de Estudos * (Seleccione primeiro o regime para desbloquear as opções)
                </label>
                {!selectedRegime ? (
                  <span className="inline-flex items-center text-[11px] font-semibold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full w-fit">
                    Selecção Obrigatória
                  </span>
                ) : (
                  <span className="inline-flex items-center text-[11px] font-semibold text-blue-900 bg-blue-100 px-2.5 py-0.5 rounded-full w-fit">
                    Regime activo: {selectedRegime}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mb-3">
                Seleccione o regime no qual estuda para desbloquear e visualizar as escolas, faculdades e cursos correspondentes.
              </p>
              <div className="grid grid-cols-3 gap-3">
                {(['Laboral', 'Pós-laboral', 'EAD'] as StudyRegime[]).map((regime) => {
                  const isActive = selectedRegime === regime;
                  return (
                    <button
                      key={regime}
                      type="button"
                      onClick={() => handleRegimeChange(regime)}
                      className={`py-3 px-4 text-xs font-semibold rounded-lg border transition-all cursor-pointer text-center ${
                        isActive
                          ? 'bg-blue-900 text-white border-blue-900 shadow-sm ring-2 ring-blue-900/20'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                      }`}
                    >
                      {regime}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Informações por baixo: OCULTAS antes de seleccionar o regime, ABERTAS depois */}
            {!selectedRegime ? (
              <div className="p-8 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60 text-center flex flex-col items-center justify-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-900 border border-blue-100 flex items-center justify-center">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div className="max-w-md">
                  <h3 className="text-sm font-semibold text-slate-800 mb-1">
                    Informações Institucionais Ocultas
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Indique primeiro o seu <strong>Regime de Estudos</strong> (Laboral, Pós-laboral ou EAD) nas opções acima. As escolas do distrito de {selectedDistrict?.name || 'seu distrito'}, faculdades, cursos correspondentes e opções de duração abrirão automaticamente.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Escolas de Ensino Superior do Distrito */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-900" />
                        <span>Escolas de Ensino Superior em {selectedDistrict?.name} *</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowNewUniv((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nova
                      </button>
                    </div>
                    <select
                      value={selectedUnivId}
                      onChange={(e) => {
                        setSelectedUnivCustomLogo('');
                        handleUnivChange(e.target.value);
                      }}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                    >
                      {districtUniversities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.acronym} — {u.name}
                        </option>
                      ))}
                    </select>
                    {selectedUniv && (
                      <div className="mt-2 flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="flex items-center gap-2 min-w-0">
                          <InstitutionLogo
                            logoUrl={selectedUnivCustomLogo || selectedUniv.logoUrl || null}
                            acronym={selectedUniv.acronym}
                            name={selectedUniv.name}
                            size="xs"
                          />
                          <span className="text-[11px] text-slate-600 truncate">
                            {selectedUnivCustomLogo || selectedUniv.logoUrl
                              ? `Logotipo de ${selectedUniv.acronym} aplicado nos documentos`
                              : `Sem logotipo carregado para ${selectedUniv.acronym}`}
                          </span>
                        </div>
                        <label className="text-[11px] font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer">
                          {selectedUnivCustomLogo || selectedUniv.logoUrl ? 'Alterar' : 'Carregar logotipo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            onChange={handleSelectedUnivLogoUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}
                    {!hasSpecificDistrictInstitutions && (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Mostrando opções da província de {selectedProvince?.name}. Pode clicar em "Nova" para registar uma escola neste distrito.
                      </p>
                    )}
                  </div>

                  {/* Faculdade */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-medium text-slate-700">Faculdade / Escola *</label>
                      <button
                        type="button"
                        onClick={() => setShowNewFac((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nova
                      </button>
                    </div>
                    <select
                      value={selectedFacId}
                      onChange={(e) => handleFacChange(e.target.value)}
                      disabled={!selectedUniv}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 disabled:bg-slate-100"
                    >
                      <option value="">Seleccione a faculdade...</option>
                      {selectedUniv?.faculties.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Curso (Filtrado pelo Regime seleccionado) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      Curso no Regime <span className="font-semibold text-blue-900">({selectedRegime})</span> *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCourse((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Novo Curso
                    </button>
                  </div>
                  <select
                    value={selectedCourseId}
                    onChange={(e) => {
                      setSelectedCourseId(e.target.value);
                      setCurriculumPlanFile(null);
                    }}
                    disabled={!selectedFac}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 disabled:bg-slate-100"
                  >
                    <option value="">Seleccione o curso em regime {selectedRegime}...</option>
                    {filteredCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.academicDegree} · {c.durationYears} anos)
                      </option>
                    ))}
                  </select>
                  {filteredCourses.length === 0 && selectedFac && (
                    <p className="text-xs text-amber-700 mt-1">
                      Nenhum curso pré-registado no regime {selectedRegime} para esta faculdade. Pode adicionar clicando em "Novo Curso".
                    </p>
                  )}

                  {/* Informação Institucional sobre o Plano Curricular do Curso Selecionado */}
                  {selectedCourse && (
                    <div className="mt-3">
                      {matchedCurriculum ? (
                        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-emerald-950">
                                Plano Curricular Registado no Sistema
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-200/80 text-emerald-800">
                                Aplicação Automática Ativa
                              </span>
                            </div>
                            <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                              A matriz curricular oficial (<strong>{matchedCurriculum.title}</strong> — {matchedCurriculum.courseCount} disciplinas catalogadas) foi identificada e será aplicada automaticamente ao concluir o seu registo de estudante.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 bg-amber-50/80 border-2 border-dashed border-amber-300 rounded-xl space-y-3">
                          <div className="flex items-start gap-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                              <FileText className="w-5 h-5 text-amber-700" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-amber-950">
                                  Plano Curricular Não Registado no Sistema
                                </span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900">
                                  Carregamento Obrigatório
                                </span>
                              </div>
                              <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                                Este curso ainda não possui matriz curricular pré-configurada no sistema. De acordo com as normas institucionais, é <strong>obrigatório anexar o plano curricular oficial</strong> descarregado na plataforma da instituição (SIGA / Portal EAD).
                              </p>
                            </div>
                          </div>

                          {/* Se já foi carregado o ficheiro */}
                          {curriculumPlanFile ? (
                            <div className="flex items-center justify-between p-3 bg-white border border-amber-200 rounded-lg shadow-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FileText className="w-5 h-5 text-blue-900 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-800 truncate">
                                    {curriculumPlanFile.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {(curriculumPlanFile.size / 1024).toFixed(1)} KB · Ficheiro institucional anexado com sucesso
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setCurriculumPlanFile(null)}
                                className="px-2.5 py-1 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded font-medium cursor-pointer transition-colors"
                              >
                                Substituir
                              </button>
                            </div>
                          ) : (
                            <div>
                              <label className="flex flex-col items-center justify-center p-4 bg-white border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-lg cursor-pointer transition-colors group">
                                <Upload className="w-6 h-6 text-slate-400 group-hover:text-amber-600 transition-colors mb-1" />
                                <span className="text-xs font-semibold text-slate-700 group-hover:text-amber-800">
                                  Clique para anexar o Plano Curricular Oficial
                                </span>
                                <span className="text-[11px] text-slate-500 mt-0.5">
                                  Formatos suportados: PDF, DOC, DOCX, Imagem, TXT, CSV (máx. 20 MB)
                                </span>
                                <input
                                  type="file"
                                  accept=".pdf,.doc,.docx,.txt,.csv,image/*"
                                  onChange={handleCurriculumPlanUpload}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Campo para Adicionar / Confirmar Duração do Curso */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-4 bg-blue-50/50 border border-blue-100 rounded-xl">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Duração do Curso (em Anos) *
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        required
                        min={1}
                        max={10}
                        value={courseDurationYears}
                        onChange={(e) => {
                          const yrs = Number(e.target.value);
                          setCourseDurationYears(yrs);
                          setTotalSemesters(yrs * 2);
                        }}
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                      />
                      <span className="text-xs text-slate-600 font-medium shrink-0">anos</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1 block">
                      Ex: 4 anos (Licenciaturas habituais), 5 anos (Engenharias) ou 6 anos (Medicina).
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Número Total de Semestres *
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        required
                        min={1}
                        max={20}
                        value={totalSemesters}
                        onChange={(e) => setTotalSemesters(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                      />
                      <span className="text-xs text-slate-600 font-medium shrink-0">semestres</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1 block">
                      Determina a extensão da grelha curricular do estudante.
                    </span>
                  </div>
                </div>

                {/* Inline Creation Panels */}
                {showNewUniv && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-6">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nome da Escola / Universidade (em {selectedDistrict?.name}) *
                        </label>
                        <input
                          type="text"
                          value={newUnivName}
                          onChange={(e) => setNewUnivName(e.target.value)}
                          placeholder="Ex: Instituto Superior Politécnico"
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-700 mb-1">Sigla *</label>
                        <input
                          type="text"
                          value={newUnivAcronym}
                          onChange={(e) => setNewUnivAcronym(e.target.value)}
                          placeholder="ISP"
                          className="w-full px-3 py-2 text-sm uppercase bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3 flex gap-2">
                        <button
                          type="button"
                          onClick={handleCreateUniversity}
                          className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowNewUniv(false)}
                          className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                      <div className="flex items-center gap-3">
                        <InstitutionLogo
                          logoUrl={newUnivLogoUrl || null}
                          acronym={newUnivAcronym || 'IES'}
                          name={newUnivName || 'Nova Instituição'}
                          size="sm"
                        />
                        <div>
                          <p className="text-xs font-medium text-slate-800">
                            Logotipo da Instituição * (Obrigatório)
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {newUnivLogoUrl
                              ? 'Logotipo aplicado para todos os documentos gerados.'
                              : 'Carregue o emblema ou logotipo oficial (PNG, JPG ou WebP).'}
                          </p>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{newUnivLogoUrl ? 'Alterar Logotipo' : 'Aplicar Logotipo *'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          onChange={handleNewUnivLogoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {showNewFac && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-9">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nome da Faculdade (em {selectedUniv?.acronym || 'Universidade'})
                      </label>
                      <input
                        type="text"
                        value={newFacName}
                        onChange={(e) => setNewFacName(e.target.value)}
                        placeholder="Ex: Faculdade de Ciências e Tecnologias"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3 flex gap-2">
                      <button
                        type="button"
                        onClick={handleCreateFaculty}
                        className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewFac(false)}
                        className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {showNewCourse && (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nome do Curso ({selectedRegime})
                      </label>
                      <input
                        type="text"
                        value={newCourseName}
                        onChange={(e) => setNewCourseName(e.target.value)}
                        placeholder="Ex: Licenciatura em Informática Aplicada"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Grau Académico
                      </label>
                      <select
                        value={newCourseDegree}
                        onChange={(e) => setNewCourseDegree(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                      >
                        <option value="Licenciatura">Licenciatura</option>
                        <option value="Mestrado">Mestrado</option>
                        <option value="Bacharelato">Bacharelato</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Duração (Anos)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={newCourseYears}
                        onChange={(e) => {
                          const yrs = Number(e.target.value);
                          setNewCourseYears(yrs);
                          setNewCourseSemesters(yrs * 2);
                        }}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nº Semestres
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={newCourseSemesters}
                        onChange={(e) => setNewCourseSemesters(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 flex gap-2">
                      <button
                        type="button"
                        onClick={handleCreateCourse}
                        className="flex-1 px-3 py-2 text-xs font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowNewCourse(false)}
                        className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Ano de ingresso *
                  </label>
                  <input
                    type="number"
                    required
                    min={1990}
                    max={2050}
                    value={admissionYear}
                    onChange={(e) => setAdmissionYear(Number(e.target.value))}
                    className="w-full sm:w-1/2 px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>
              </div>
            )}
          </section>

          <div className="flex flex-col sm:flex-row items-center justify-end gap-4">
            {!selectedRegime && (
              <span className="text-xs text-amber-700 font-medium">
                Seleccione o regime de estudos acima para prosseguir
              </span>
            )}
            <button
              type="submit"
              disabled={submitting || !selectedRegime}
              className="w-full sm:w-auto px-6 py-3 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? 'A criar conta académica...' : 'Concluir Registo Académico'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
