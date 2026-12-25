import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Maximize2,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AdminStudentSummary, useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import { SYSTEM_ADMIN_PROFILE } from '../data/defaultDirectorData';
import { CURRICULUM_TEMPLATES } from '../data/institutionsCatalog';
import { MOZAMBIQUE_IES_CANONICAL } from '../data/mozambiqueIesDirectory';
import { MOZAMBIQUE_PROVINCES_DISTRICTS } from '../data/mozambiqueProvinces';
import { CourseDirectorProfile, CourseType, StudyRegime } from '../types/academic';
import { compressImageToLogoDataUrl } from '../utils/fileStorage';
import { StoredCoursePlanItem } from '../utils/localStudentWorkspace';
import { InstitutionLogo } from './InstitutionLogo';
import { MozambiqueIesDirectoryPanel } from './MozambiqueIesDirectoryPanel';
import { PageBackButton } from './PageBackButton';
import { PWAInstallButton } from './PWAInstallButton';
import { LiveWeatherPill } from './LiveWeatherPill';
import {
  AdminPersonalDataModal,
  ExtendedAdminProfile,
  loadStoredAdminProfile,
} from './AdminPersonalDataModal';
import { AboutAndSupportModal } from './AboutAndSupportModal';

type AdminTab =
  | 'admin_reports'
  | 'admin_directors'
  | 'admin_institutions'
  | 'admin_courses'
  | 'admin_curriculum'
  | 'admin_ies_directory';

export function AdminWorkspaceShell() {
  const {
    universities,
    createUniversity,
    deleteUniversity,
    createFaculty,
    deleteFaculty,
    createCourse,
    deleteCourse,
    registeredDirectors,
    registerDirectorByAdmin,
    deleteDirectorByAdmin,
    loginAsDirector,
    lecturers,
    subjectAssignments,
    customCoursePlans,
    saveCourseCurriculumPlan,
    deleteCourseCurriculumPlan,
    isCurriculumPlanDisabled,
    getCourseCurriculumPlan,
    logoutAdmin,
    dbConnected,
    dbSyncing,
    isSystemOwnerConnected,
    signInWithGoogle,
    syncAllDataToFirestore,
    listAllStudentsForAdmin,
    deleteSelectedStudents,
    clearAllTestDataFromSystem,
  } = useAcademic();

  const { openPdfFromElement } = usePdfPrint();
  const adminReportPrintRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('admin_reports');
  const [tabHistory, setTabHistory] = useState<AdminTab[]>(['admin_reports']);
  const [isSidebarMinimized, setIsSidebarMinimized] = useState(false);
  const [adminProfile, setAdminProfile] = useState<ExtendedAdminProfile>(() => loadStoredAdminProfile());
  const [isEditPersonalDataOpen, setIsEditPersonalDataOpen] = useState(false);
  const [isAboutSupportOpen, setIsAboutSupportOpen] = useState(false);

  // Global feedback banners
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Selectable student management state (Firestore + local)
  const [studentsList, setStudentsList] = useState<AdminStudentSummary[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentsCloudLoaded, setStudentsCloudLoaded] = useState(false);
  const [studentsCloudError, setStudentsCloudError] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentKeys, setSelectedStudentKeys] = useState<Set<string>>(() => new Set());
  const [pendingDeleteTargets, setPendingDeleteTargets] = useState<AdminStudentSummary[] | null>(null);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [studentActionNotice, setStudentActionNotice] = useState<string | null>(null);
  const [studentActionError, setStudentActionError] = useState<string | null>(null);
  const [isDeletingStudents, setIsDeletingStudents] = useState(false);
  const [studentsRefreshNonce, setStudentsRefreshNonce] = useState(0);
  const [showResetAllModal, setShowResetAllModal] = useState(false);
  const [isResettingAllData, setIsResettingAllData] = useState(false);
  const [resetAllModalError, setResetAllModalError] = useState<string | null>(null);

  // Interactive KPI cards state (admin_reports)
  type AdminKpiDetailKey = 'institutions' | 'courses' | 'curricula' | 'people';
  const [activeKpiDetail, setActiveKpiDetail] = useState<AdminKpiDetailKey | null>(null);
  const [kpiSearchQuery, setKpiSearchQuery] = useState('');
  const [kpiCourseRegimeFilter, setKpiCourseRegimeFilter] = useState<'Todos' | StudyRegime>('Todos');

  const handleToggleKpiDetail = (key: AdminKpiDetailKey) => {
    setKpiSearchQuery('');
    setActiveKpiDetail((prev) => (prev === key ? null : key));
  };

  // Catalog & Curriculum Plan delete confirmation state
  type PendingCatalogDelete =
    | {
        kind: 'university';
        universityId: string;
        name: string;
        acronym: string;
        facultiesCount: number;
        coursesCount: number;
      }
    | {
        kind: 'faculty';
        universityId: string;
        universityAcronym: string;
        facultyId: string;
        name: string;
        coursesCount: number;
      }
    | {
        kind: 'course';
        universityId: string;
        universityAcronym: string;
        facultyId: string;
        facultyName: string;
        courseId: string;
        name: string;
      }
    | {
        kind: 'curriculum';
        courseKey: string;
        courseName: string;
        universityAcronym?: string;
        subjectsCount: number;
      };

  const [pendingCatalogDelete, setPendingCatalogDelete] = useState<PendingCatalogDelete | null>(null);
  const [isDeletingCatalogItem, setIsDeletingCatalogItem] = useState(false);
  const [catalogDeleteError, setCatalogDeleteError] = useState<string | null>(null);
  const [expandedUnivIds, setExpandedUnivIds] = useState<Set<string>>(() => new Set());

  const toggleExpandUniv = (univId: string) => {
    setExpandedUnivIds((prev) => {
      const next = new Set(prev);
      if (next.has(univId)) next.delete(univId);
      else next.add(univId);
      return next;
    });
  };

  const isCloudStudentTarget = (t: AdminStudentSummary) =>
    t.source === 'cloud' || t.source === 'both' || Boolean(t.cloudUid);

  const clearBanners = () => {
    setNotice(null);
    setError(null);
    setStudentActionNotice(null);
    setStudentActionError(null);
    setDeleteModalError(null);
  };

  React.useEffect(() => {
    let active = true;
    const loadStudents = async () => {
      setLoadingStudents(true);
      const res = await listAllStudentsForAdmin();
      if (!active) return;
      setStudentsList(res.students);
      setStudentsCloudLoaded(res.firestoreConnected);
      setStudentsCloudError(res.cloudError || null);
      setSelectedStudentKeys((prev) => {
        const validKeys = new Set(res.students.map((s) => s.uid));
        const next = new Set<string>();
        prev.forEach((k) => {
          if (validKeys.has(k)) next.add(k);
        });
        return next;
      });
      setLoadingStudents(false);
    };
    loadStudents().catch(() => {
      if (active) setLoadingStudents(false);
    });
    return () => {
      active = false;
    };
  }, [listAllStudentsForAdmin, isSystemOwnerConnected, studentsRefreshNonce]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return studentsList;
    return studentsList.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentNumber.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.courseName.toLowerCase().includes(q) ||
        s.universityAcronym.toLowerCase().includes(q)
    );
  }, [studentsList, studentSearch]);

  const selectedStudents = useMemo(
    () => studentsList.filter((s) => selectedStudentKeys.has(s.uid)),
    [studentsList, selectedStudentKeys]
  );

  const allFilteredSelected =
    filteredStudents.length > 0 && filteredStudents.every((s) => selectedStudentKeys.has(s.uid));

  const toggleSelectAllFiltered = () => {
    setSelectedStudentKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredStudents.forEach((s) => next.delete(s.uid));
      } else {
        filteredStudents.forEach((s) => next.add(s.uid));
      }
      return next;
    });
  };

  const toggleSelectStudent = (uid: string) => {
    setSelectedStudentKeys((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const handleConfirmDeleteSelectedStudents = async () => {
    if (!pendingDeleteTargets || pendingDeleteTargets.length === 0) return;
    setDeleteModalError(null);
    setStudentActionNotice(null);
    setStudentActionError(null);
    setIsDeletingStudents(true);
    try {
      const targetsToRemove = [...pendingDeleteTargets];
      const deletedUids = new Set(targetsToRemove.map((t) => t.uid));
      const result = await deleteSelectedStudents(targetsToRemove);
      setStudentsList((prev) => prev.filter((s) => !deletedUids.has(s.uid)));
      setSelectedStudentKeys((prev) => {
        const next = new Set(prev);
        deletedUids.forEach((id) => next.delete(id));
        return next;
      });
      setPendingDeleteTargets(null);
      setStudentsRefreshNonce((prev) => prev + 1);
      const msg = result.firestoreConnected
        ? `${result.deletedStudentsCount} estudante(s) excluído(s): ${result.firestoreDeleted} registo(s) removido(s) da base de dados e ${result.localCleared} item(ns) local(is) limpo(s). A Memória Descritiva e os dados institucionais foram mantidos.`
        : `${result.deletedStudentsCount} estudante(s) removido(s) localmente (${result.localCleared} item(ns)). A Memória Descritiva e os dados institucionais foram mantidos.`;
      setNotice(msg);
      setStudentActionNotice(msg);
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Falha ao excluir os estudantes seleccionados.';
      setDeleteModalError(errMsg);
      setStudentActionError(errMsg);
      setError(errMsg);
    } finally {
      setIsDeletingStudents(false);
    }
  };

  const handleConfirmResetAllSystemData = async () => {
    setResetAllModalError(null);
    clearBanners();
    setIsResettingAllData(true);
    try {
      const res = await clearAllTestDataFromSystem();
      setStudentsList([]);
      setSelectedStudentKeys(new Set());
      setPendingDeleteTargets(null);
      setStudentsRefreshNonce((prev) => prev + 1);
      setShowResetAllModal(false);
      const msg = res.firestoreConnected
        ? `Sistema completamente limpo: ${res.firestoreDeleted} registo(s) removido(s) da base de dados na nuvem e ${res.localCleared} registo(s) local(is) limpo(s). A Conta do Administrador e a Memória Descritiva foram mantidas.`
        : `Dados de teste locais limpos (${res.localCleared} registo(s)). A Conta do Administrador e a Memória Descritiva foram mantidas.`;
      setNotice(msg);
      setStudentActionNotice(msg);
    } catch (err) {
      const errMsg = (err as Error)?.message || 'Falha ao limpar todos os dados de teste do sistema.';
      setResetAllModalError(errMsg);
      setError(errMsg);
    } finally {
      setIsResettingAllData(false);
    }
  };

  const handleConfirmCatalogDelete = async () => {
    if (!pendingCatalogDelete) return;
    setCatalogDeleteError(null);
    clearBanners();
    setIsDeletingCatalogItem(true);
    try {
      if (pendingCatalogDelete.kind === 'university') {
        await deleteUniversity(pendingCatalogDelete.universityId);
        setNotice(
          `Instituição "${pendingCatalogDelete.acronym} — ${pendingCatalogDelete.name}" excluída com sucesso${isSystemOwnerConnected ? ' da base de dados e do catálogo local' : ' localmente'}.`
        );
      } else if (pendingCatalogDelete.kind === 'faculty') {
        await deleteFaculty(pendingCatalogDelete.universityId, pendingCatalogDelete.facultyId);
        setNotice(
          `Faculdade "${pendingCatalogDelete.name}" (${pendingCatalogDelete.universityAcronym}) excluída com sucesso.`
        );
      } else if (pendingCatalogDelete.kind === 'course') {
        await deleteCourse(
          pendingCatalogDelete.universityId,
          pendingCatalogDelete.facultyId,
          pendingCatalogDelete.courseId
        );
        setNotice(
          `Curso "${pendingCatalogDelete.name}" (${pendingCatalogDelete.universityAcronym}) excluído com sucesso.`
        );
      } else if (pendingCatalogDelete.kind === 'curriculum') {
        await deleteCourseCurriculumPlan(
          pendingCatalogDelete.courseKey,
          pendingCatalogDelete.courseName
        );
        setNotice(
          `Plano curricular do curso "${pendingCatalogDelete.courseName}" excluído com sucesso.`
        );
      }
      setPendingCatalogDelete(null);
    } catch (err) {
      const msg = (err as Error)?.message || 'Falha ao excluir o registo seleccionado.';
      setCatalogDeleteError(msg);
      setError(msg);
    } finally {
      setIsDeletingCatalogItem(false);
    }
  };

  const ADMIN_TAB_LABELS: Record<AdminTab, string> = {
    admin_reports: 'Relatório Geral do Sistema',
    admin_directors: 'Diretores de Curso',
    admin_institutions: 'Instituições e Faculdades',
    admin_courses: 'Cursos Registados',
    admin_curriculum: 'Planos Curriculares',
    admin_ies_directory: 'IES de Moçambique',
  };

  const handleNavigateTab = (tab: AdminTab) => {
    clearBanners();
    setTabHistory((prev) => {
      if (prev[prev.length - 1] === tab) return prev;
      return [...prev.slice(-24), tab];
    });
    setActiveTab(tab);
  };

  const handleBackTab = () => {
    clearBanners();
    if (tabHistory.length > 1) {
      const nextHistory = tabHistory.slice(0, -1);
      setTabHistory(nextHistory);
      setActiveTab(nextHistory[nextHistory.length - 1]);
      return;
    }
    setActiveTab('admin_reports');
    setTabHistory(['admin_reports']);
  };

  const showAdminBackButton = activeTab !== 'admin_reports' || tabHistory.length > 1;
  const previousAdminTab =
    tabHistory.length > 1
      ? tabHistory[tabHistory.length - 2]
      : activeTab !== 'admin_reports'
        ? 'admin_reports'
        : undefined;

  // --- Computed System Metrics ---
  const allFaculties = useMemo(
    () =>
      universities.flatMap((u) =>
        u.faculties.map((f) => ({
          ...f,
          universityName: u.name,
          universityAcronym: u.acronym,
        }))
      ),
    [universities]
  );

  const allCourses = useMemo(
    () =>
      universities.flatMap((u) =>
        u.faculties.flatMap((f) =>
          f.courses.map((c) => ({
            ...c,
            universityName: u.name,
            universityAcronym: u.acronym,
            facultyName: f.name,
          }))
        )
      ),
    [universities]
  );

  const regimeBreakdown = useMemo(() => {
    const counts = { Laboral: 0, 'Pós-laboral': 0, EAD: 0 };
    allCourses.forEach((c) => {
      const r = c.regime || 'Laboral';
      if (r in counts) counts[r] += 1;
    });
    return counts;
  }, [allCourses]);

  // --- Tab 2: Diretores do Curso State ---
  const [dirUnivId, setDirUnivId] = useState(universities[0]?.id || '');
  const dirUniv = useMemo(
    () => universities.find((u) => u.id === dirUnivId) || universities[0] || null,
    [universities, dirUnivId]
  );
  const [dirFacId, setDirFacId] = useState(dirUniv?.faculties[0]?.id || '');
  const dirFac = useMemo(
    () => dirUniv?.faculties.find((f) => f.id === dirFacId) || dirUniv?.faculties[0] || null,
    [dirUniv, dirFacId]
  );
  const [dirCourseId, setDirCourseId] = useState(dirFac?.courses[0]?.id || '');
  const dirCourse = useMemo(
    () => dirFac?.courses.find((c) => c.id === dirCourseId) || dirFac?.courses[0] || null,
    [dirFac, dirCourseId]
  );

  const [dirNuit, setDirNuit] = useState('');
  const [dirPassword, setDirPassword] = useState('');
  const [dirFullName, setDirFullName] = useState('');
  const [dirTitle, setDirTitle] = useState('Prof. Doutor');
  const [dirEmail, setDirEmail] = useState('');
  const [dirPhone, setDirPhone] = useState('');
  const [dirDept, setDirDept] = useState('Departamento Académico');

  const handleRegisterDirector = (e: React.FormEvent) => {
    e.preventDefault();
    clearBanners();
    const cleanNuit = dirNuit.replace(/\s+/g, '');
    if (!/^\d{9}$/.test(cleanNuit)) {
      setError('O NUIT do Diretor deve conter exactamente 9 dígitos numéricos.');
      return;
    }
    if (!dirPassword.trim() || dirPassword.trim().length < 4) {
      setError('Defina uma senha inicial com pelo menos 4 caracteres.');
      return;
    }
    if (!dirFullName.trim() || !dirEmail.trim()) {
      setError('Preencha o nome completo e o e-mail institucional do Diretor.');
      return;
    }

    const created: CourseDirectorProfile = registerDirectorByAdmin({
      fullName: dirFullName.trim(),
      title: dirTitle.trim() || 'Prof. Doutor',
      nuit: cleanNuit,
      password: dirPassword.trim(),
      email: dirEmail.trim(),
      phone: dirPhone.trim(),
      department: dirDept.trim() || 'Departamento Académico',
      universityId: dirUniv?.id || 'univ_custom',
      universityName: dirUniv?.name || 'Instituição de Ensino Superior',
      universityAcronym: dirUniv?.acronym || 'IES',
      facultyId: dirFac?.id || 'fac_custom',
      facultyName: dirFac?.name || 'Faculdade Académica',
      courseId: dirCourse?.id || 'crs_custom',
      courseName: dirCourse?.name || 'Licenciatura',
      academicDegree: dirCourse?.academicDegree || 'Licenciatura',
    });

    setNotice(
      `Diretor de Curso "${created.fullName}" registado com sucesso (NUIT: ${created.nuit} | Curso: ${created.courseName}).`
    );
    setDirNuit('');
    setDirPassword('');
    setDirFullName('');
    setDirEmail('');
    setDirPhone('');
  };

  // --- Tab 3: Instituições & Faculdades State ---
  const [instSearch, setInstSearch] = useState('');
  const [newUnivName, setNewUnivName] = useState('');
  const [newUnivAcronym, setNewUnivAcronym] = useState('');
  const [newUnivProvId, setNewUnivProvId] = useState('');
  const selectedInstProvince = useMemo(
    () => MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === newUnivProvId) || null,
    [newUnivProvId]
  );
  const [newUnivDistId, setNewUnivDistId] = useState('');
  const [newUnivLogoUrl, setNewUnivLogoUrl] = useState('');
  const [creatingUniv, setCreatingUniv] = useState(false);

  const [facTargetUnivId, setFacTargetUnivId] = useState(universities[0]?.id || '');
  const [newFacName, setNewFacName] = useState('');
  const [creatingFac, setCreatingFac] = useState(false);

  const handleUploadInstLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearBanners();
    try {
      const dataUrl = await compressImageToLogoDataUrl(file);
      setNewUnivLogoUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar logótipo.');
    }
  };

  const handleCreateInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    clearBanners();
    if (newUnivName.trim().length < 3 || newUnivAcronym.trim().length < 2) {
      setError('Indique o nome completo e a sigla oficial da instituição.');
      return;
    }
    setCreatingUniv(true);
    try {
      const created = await createUniversity(newUnivName.trim(), newUnivAcronym.trim(), {
        provinceId: newUnivProvId || undefined,
        districtId: newUnivDistId || undefined,
        logoUrl: newUnivLogoUrl || undefined,
      });
      setFacTargetUnivId(created.id);
      setCourseTargetUnivId(created.id);
      setPlanTargetUnivId(created.id);
      setNewUnivName('');
      setNewUnivAcronym('');
      setNewUnivLogoUrl('');
      setNotice(`Instituição "${created.name} (${created.acronym})" registada no catálogo do sistema.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar instituição.');
    } finally {
      setCreatingUniv(false);
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    clearBanners();
    if (!facTargetUnivId || newFacName.trim().length < 3) {
      setError('Seleccione a instituição e indique o nome da faculdade/escola.');
      return;
    }
    setCreatingFac(true);
    try {
      const created = await createFaculty(facTargetUnivId, newFacName.trim());
      setCourseTargetUnivId(facTargetUnivId);
      setCourseTargetFacId(created.id);
      setNewFacName('');
      setNotice(`Faculdade "${created.name}" adicionada com sucesso.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar faculdade.');
    } finally {
      setCreatingFac(false);
    }
  };

  const filteredUniversities = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    if (!q) return universities;
    return universities.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.acronym.toLowerCase().includes(q) ||
        (u.provinceId || '').toLowerCase().includes(q)
    );
  }, [universities, instSearch]);

  // --- Tab 4: Cursos State ---
  const [courseTargetUnivId, setCourseTargetUnivId] = useState(universities[0]?.id || '');
  const courseTargetUniv = useMemo(
    () => universities.find((u) => u.id === courseTargetUnivId) || universities[0] || null,
    [universities, courseTargetUnivId]
  );
  const [courseTargetFacId, setCourseTargetFacId] = useState(
    courseTargetUniv?.faculties[0]?.id || ''
  );
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseDegree, setNewCourseDegree] = useState('Licenciatura');
  const [newCourseYears, setNewCourseYears] = useState(4);
  const [newCourseSemesters, setNewCourseSemesters] = useState(8);
  const [newCourseRegime, setNewCourseRegime] = useState<StudyRegime>('Laboral');
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [courseSearch, setCourseSearch] = useState('');

  const [newCoursePlanItems, setNewCoursePlanItems] = useState<StoredCoursePlanItem[] | null>(null);
  const [newCoursePlanSource, setNewCoursePlanSource] = useState<string>('');
  const [uploadingNewCoursePlan, setUploadingNewCoursePlan] = useState(false);

  const handleUploadNewCoursePlanFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    clearBanners();
    setUploadingNewCoursePlan(true);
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
          const validType: CourseType = ['Obrigatória', 'Optativa', 'Nuclear', 'Complementar'].includes(rawType)
            ? (rawType as CourseType)
            : 'Nuclear';
          const prereqs = (cols[6] || '').split('|').map((p) => p.trim()).filter(Boolean);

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
        setNewCoursePlanItems(parsed);
        setNewCoursePlanSource(file.name);
        setNotice(`Plano curricular carregado (${parsed.length} cadeiras) para o novo curso.`);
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
        throw new Error(json.error || 'Erro ao extrair plano do documento.');
      }
      const entries = Array.isArray(json.entries) ? json.entries : [];
      if (entries.length === 0) {
        throw new Error('Nenhuma disciplina extraída do documento.');
      }
      const parsed: StoredCoursePlanItem[] = entries.map((item: any, i: number) => ({
        code: (item.courseCode || `CAD${String(i + 1).padStart(2, '0')}`).trim().toUpperCase().slice(0, 30),
        name: (item.courseName || `Disciplina ${i + 1}`).trim().slice(0, 160),
        semesterNumber: Math.max(1, Math.min(20, item.semesterNumber || (item.level ? item.level * 2 - 1 : 1))),
        credits: 5,
        workloadHours: 60,
        courseType: 'Nuclear',
        prerequisites: [],
      }));
      setNewCoursePlanItems(parsed);
      setNewCoursePlanSource(file.name);
      setNotice(`Plano curricular importado com sucesso (${parsed.length} cadeiras).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar plano.');
    } finally {
      setUploadingNewCoursePlan(false);
    }
  };

  const handleSelectNewCourseTemplate = (key: keyof typeof CURRICULUM_TEMPLATES) => {
    const tpl = CURRICULUM_TEMPLATES[key];
    const filtered = tpl.courses.filter((c) => c.semesterNumber <= newCourseSemesters);
    setNewCoursePlanItems(filtered);
    setNewCoursePlanSource(tpl.label);
    setNotice(`Modelo "${tpl.label}" (${filtered.length} cadeiras) seleccionado para o novo curso.`);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    clearBanners();
    const effUnivId = courseTargetUniv?.id;
    const effFacId = courseTargetFacId || courseTargetUniv?.faculties[0]?.id;
    if (!effUnivId || !effFacId) {
      setError('Seleccione uma instituição que possua pelo menos uma faculdade registada.');
      return;
    }
    if (newCourseName.trim().length < 2) {
      setError('Indique o nome do curso.');
      return;
    }
    setCreatingCourse(true);
    try {
      const created = await createCourse(effUnivId, effFacId, {
        name: newCourseName.trim(),
        academicDegree: newCourseDegree.trim() || 'Licenciatura',
        durationYears: Number(newCourseYears) || 4,
        totalSemesters: Number(newCourseSemesters) || 8,
        regime: newCourseRegime,
      });

      let planToSave = newCoursePlanItems;
      let sourceName = newCoursePlanSource;
      if (!planToSave || planToSave.length === 0) {
        const norm = created.name.toLowerCase();
        if (norm.includes('informática aplicada') || norm.includes('informatica aplicada')) {
          planToSave = CURRICULUM_TEMPLATES.informatica_aplicada.courses.filter(c => c.semesterNumber <= created.totalSemesters);
          sourceName = CURRICULUM_TEMPLATES.informatica_aplicada.label;
        } else if (norm.includes('informática') || norm.includes('informatica') || norm.includes('computação') || norm.includes('software')) {
          planToSave = CURRICULUM_TEMPLATES.informatica.courses.filter(c => c.semesterNumber <= created.totalSemesters);
          sourceName = CURRICULUM_TEMPLATES.informatica.label;
        } else if (norm.includes('gestão') || norm.includes('gestao') || norm.includes('economia')) {
          planToSave = CURRICULUM_TEMPLATES.gestao.courses.filter(c => c.semesterNumber <= created.totalSemesters);
          sourceName = CURRICULUM_TEMPLATES.gestao.label;
        }
      }

      if (planToSave && planToSave.length > 0) {
        saveCourseCurriculumPlan(created.id, created.name, planToSave, {
          universityAcronym: courseTargetUniv?.acronym,
          sourceFileName: sourceName || 'Registo do Curso',
        });
      }

      setPlanTargetUnivId(effUnivId);
      setPlanTargetFacId(effFacId);
      setPlanTargetCourseId(created.id);
      setNewCourseName('');
      setNewCoursePlanItems(null);
      setNewCoursePlanSource('');
      setNotice(
        `Curso "${created.name}" (${created.regime}) registado com sucesso em ${courseTargetUniv?.acronym} com plano de ${planToSave?.length || 0} cadeiras.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar curso.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return allCourses;
    return allCourses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.universityName.toLowerCase().includes(q) ||
        c.universityAcronym.toLowerCase().includes(q) ||
        c.facultyName.toLowerCase().includes(q)
    );
  }, [allCourses, courseSearch]);

  // --- Tab 5: Carregar Plano do Curso State ---
  const [planTargetUnivId, setPlanTargetUnivId] = useState(universities[0]?.id || '');
  const planTargetUniv = useMemo(
    () => universities.find((u) => u.id === planTargetUnivId) || universities[0] || null,
    [universities, planTargetUnivId]
  );
  const [planTargetFacId, setPlanTargetFacId] = useState(planTargetUniv?.faculties[0]?.id || '');
  const planTargetFac = useMemo(
    () =>
      planTargetUniv?.faculties.find((f) => f.id === planTargetFacId) ||
      planTargetUniv?.faculties[0] ||
      null,
    [planTargetUniv, planTargetFacId]
  );
  const [planTargetCourseId, setPlanTargetCourseId] = useState(
    planTargetFac?.courses[0]?.id || ''
  );
  const planTargetCourse = useMemo(
    () =>
      planTargetFac?.courses.find((c) => c.id === planTargetCourseId) ||
      planTargetFac?.courses[0] ||
      null,
    [planTargetFac, planTargetCourseId]
  );

  const activeCoursePlan = useMemo(() => {
    if (!planTargetCourse) return null;
    return getCourseCurriculumPlan(planTargetCourse.id, planTargetCourse.name);
  }, [planTargetCourse, getCourseCurriculumPlan]);

  const effectiveCourseSubjects = useMemo<StoredCoursePlanItem[]>(() => {
    if (activeCoursePlan) return activeCoursePlan.courses;
    if (!planTargetCourse) return [];
    if (isCurriculumPlanDisabled(planTargetCourse.id, planTargetCourse.name)) {
      return [];
    }
    const norm = planTargetCourse.name.toLowerCase();
    if (norm.includes('informática aplicada') || norm.includes('informatica aplicada')) {
      return CURRICULUM_TEMPLATES.informatica_aplicada.courses;
    }
    if (
      norm.includes('informática') ||
      norm.includes('informatica') ||
      norm.includes('computação') ||
      norm.includes('software')
    ) {
      return CURRICULUM_TEMPLATES.informatica.courses;
    }
    if (norm.includes('gestão') || norm.includes('gestao') || norm.includes('economia')) {
      return CURRICULUM_TEMPLATES.gestao.courses;
    }
    return [];
  }, [activeCoursePlan, planTargetCourse, isCurriculumPlanDisabled]);

  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjSemester, setSubjSemester] = useState(1);
  const [subjCredits, setSubjCredits] = useState(6);
  const [subjHours, setSubjHours] = useState(64);
  const [subjType, setSubjType] = useState<CourseType>('Nuclear');
  const [subjPrereqs, setSubjPrereqs] = useState('');
  const [uploadingPlanFile, setUploadingPlanFile] = useState(false);

  const handleAddSubjectToPlan = (e: React.FormEvent) => {
    e.preventDefault();
    clearBanners();
    if (!planTargetCourse) {
      setError('Seleccione um curso primeiro.');
      return;
    }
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

    const existing = effectiveCourseSubjects.filter(
      (s) =>
        !(s.code.toUpperCase() === newItem.code && s.semesterNumber === newItem.semesterNumber)
    );
    const updated = [...existing, newItem].sort(
      (a, b) => a.semesterNumber - b.semesterNumber || a.code.localeCompare(b.code)
    );

    saveCourseCurriculumPlan(planTargetCourse.id, planTargetCourse.name, updated, {
      universityAcronym: planTargetUniv?.acronym,
      sourceFileName: activeCoursePlan?.sourceFileName || 'Edição Manual do Administrador',
    });

    setSubjCode('');
    setSubjName('');
    setSubjPrereqs('');
    setNotice(
      `Disciplina "${newItem.code} — ${newItem.name}" adicionada ao plano do curso "${planTargetCourse.name}".`
    );
  };

  const handleRemoveSubjectFromPlan = (code: string, semesterNumber: number) => {
    if (!planTargetCourse) return;
    clearBanners();
    const updated = effectiveCourseSubjects.filter(
      (s) => !(s.code === code && s.semesterNumber === semesterNumber)
    );
    saveCourseCurriculumPlan(planTargetCourse.id, planTargetCourse.name, updated, {
      universityAcronym: planTargetUniv?.acronym,
      sourceFileName: activeCoursePlan?.sourceFileName || 'Edição Manual do Administrador',
    });
    setNotice(`Disciplina "${code}" removida do plano do curso.`);
  };

  const handleApplyTemplateToPlan = (templateKey: keyof typeof CURRICULUM_TEMPLATES) => {
    if (!planTargetCourse) return;
    clearBanners();
    const tpl = CURRICULUM_TEMPLATES[templateKey];
    const filtered = tpl.courses.filter((c) => c.semesterNumber <= planTargetCourse.totalSemesters);
    saveCourseCurriculumPlan(planTargetCourse.id, planTargetCourse.name, filtered, {
      universityAcronym: planTargetUniv?.acronym,
      sourceFileName: tpl.label,
    });
    setNotice(
      `Modelo "${tpl.label}" (${filtered.length} cadeiras) carregado para "${planTargetCourse.name}".`
    );
  };

  const handleUploadPlanFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !planTargetCourse) return;
    clearBanners();
    setUploadingPlanFile(true);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
        const text = await file.text();
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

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
          const validType: CourseType = ['Obrigatória', 'Optativa', 'Nuclear', 'Complementar'].includes(
            rawType
          )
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
          throw new Error(
            'Nenhuma disciplina reconhecida no ficheiro. Utilize o formato: Código;Nome;Semestre;Créditos;Horas;Tipo'
          );
        }

        saveCourseCurriculumPlan(planTargetCourse.id, planTargetCourse.name, parsed, {
          universityAcronym: planTargetUniv?.acronym,
          sourceFileName: file.name,
        });
        setNotice(
          `Plano curricular carregado a partir de "${file.name}" com ${parsed.length} cadeiras para "${planTargetCourse.name}".`
        );
        return;
      }

      // PDF or Image upload via server extraction endpoint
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
        throw new Error(json.error || 'Não foi possível extrair disciplinas do documento.');
      }

      const entries = Array.isArray(json.entries) ? json.entries : [];
      if (entries.length === 0) {
        throw new Error(
          'Nenhuma disciplina extraída do PDF/imagem. Experimente o formato CSV estruturado ou adicione manualmente abaixo.'
        );
      }

      const parsed: StoredCoursePlanItem[] = entries.map(
        (
          item: {
            courseCode?: string;
            courseName?: string;
            semesterNumber?: number | null;
            level?: number | null;
          },
          i: number
        ) => {
          const sem =
            typeof item.semesterNumber === 'number' && item.semesterNumber > 0
              ? item.semesterNumber
              : typeof item.level === 'number' && item.level > 0
                ? item.level * 2 - 1
                : 1;
          return {
            code: (item.courseCode || `CAD${String(i + 1).padStart(2, '0')}`)
              .trim()
              .toUpperCase()
              .slice(0, 30),
            name: (item.courseName || `Disciplina ${i + 1}`).trim().slice(0, 160),
            semesterNumber: Math.max(1, Math.min(20, sem)),
            credits: 5,
            workloadHours: 60,
            courseType: 'Nuclear',
            prerequisites: [],
          };
        }
      );

      saveCourseCurriculumPlan(planTargetCourse.id, planTargetCourse.name, parsed, {
        universityAcronym: planTargetUniv?.acronym,
        sourceFileName: file.name,
      });
      setNotice(
        `Plano curricular importado de "${file.name}" com ${parsed.length} cadeiras para "${planTargetCourse.name}".`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar plano curricular.');
    } finally {
      setUploadingPlanFile(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const csv = [
      'Código;Nome da Disciplina;Semestre;Créditos;Carga Horária;Tipo;Pré-requisitos',
      'MAT101;Matemática I;1;6;72;Obrigatória;',
      'INF101;Introdução à Informática;1;6;64;Nuclear;',
      'INF102;Programação I;2;6;72;Nuclear;INF101',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo_plano_curricular_sigpa.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSystemReportCsv = () => {
    const lines: string[] = [
      'Secção;Identificador;Nome;Detalhe;Estado/Extra',
      `Admin;${SYSTEM_ADMIN_PROFILE.nuit};${SYSTEM_ADMIN_PROFILE.fullName};${SYSTEM_ADMIN_PROFILE.email};Administrador do Sistema`,
    ];
    universities.forEach((u) => {
      lines.push(
        `Instituição;${u.acronym};${u.name};${u.faculties.length} faculdades;${u.faculties.reduce((acc, f) => acc + f.courses.length, 0)} cursos`
      );
    });
    allCourses.forEach((c) => {
      const hasCustomPlan = Boolean(getCourseCurriculumPlan(c.id, c.name));
      lines.push(
        `Curso;${c.universityAcronym};${c.name};${c.academicDegree} (${c.totalSemesters} semestres);${hasCustomPlan ? 'Plano Carregado' : c.regime || 'Laboral'}`
      );
    });
    registeredDirectors.forEach((d) => {
      lines.push(
        `Diretor;${d.nuit || '—'};${d.fullName};${d.courseName};${d.email}`
      );
    });
    studentsList.forEach((s) => {
      lines.push(
        `Estudante;${s.studentNumber};${s.fullName};${s.courseName} (${s.universityAcronym});${s.email}`
      );
    });

    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_sistema_sigpa_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    description: string;
  }> = [
    {
      id: 'admin_reports',
      label: 'Relatórios do Sistema',
      icon: BarChart3,
      description: 'Indicadores globais, IES, cursos e contas',
    },
    {
      id: 'admin_directors',
      label: 'Registar Diretores do Curso',
      icon: UserPlus,
      description: `${registeredDirectors.length} diretores registados por NUIT`,
    },
    {
      id: 'admin_institutions',
      label: 'Registar Instituições',
      icon: Building2,
      description: `${universities.length} IES · ${allFaculties.length} faculdades`,
    },
    {
      id: 'admin_courses',
      label: 'Registar Cursos',
      icon: GraduationCap,
      description: `${allCourses.length} cursos configurados`,
    },
    {
      id: 'admin_curriculum',
      label: 'Carregar Plano do Curso',
      icon: BookOpen,
      description: `${Object.keys(customCoursePlans).length} planos carregados`,
    },
    {
      id: 'admin_ies_directory',
      label: 'Directório IES Moçambique',
      icon: Globe,
      description: `${MOZAMBIQUE_IES_CANONICAL.length} instituições mapeadas`,
    },
  ];

  const totalPlanCredits = useMemo(
    () => effectiveCourseSubjects.reduce((sum, s) => sum + Number(s.credits || 0), 0),
    [effectiveCourseSubjects]
  );

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      {/* Cabeçalho Oficial do Administrador do Sistema */}
      <header className="sticky top-0 z-40 bg-[#040b1d] text-white border-b border-slate-800/80 pl-1.5 pr-3 lg:pl-2 lg:pr-4 py-2 shadow-md print:hidden">
        <div className="w-full flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <InstitutionLogo
              logoUrl="/assets/aistudio/SIGPA_517fff9d.png"
              size="md"
              shape="rounded"
              className="border-amber-400 bg-white shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold tracking-wide text-white whitespace-nowrap">
                  SIGPA
                </span>
                <span className="hidden xl:inline text-[11px] font-medium text-blue-200/90 whitespace-nowrap">
                  · Sistema de Gestão do Percurso Académico
                </span>
              </div>
              <h1 className="text-xs sm:text-sm font-bold text-white truncate leading-tight mt-0.5 max-w-[210px] xl:max-w-[280px]">
                Consola de Administração Institucional
              </h1>
              <p className="text-[10px] text-slate-300 truncate hidden lg:block max-w-[240px] xl:max-w-[300px]">
                Instituições, Cursos, Planos Curriculares, Diretores e Relatórios
              </p>
            </div>
          </div>

          {/* Centro: Retângulo Oficial de Hora, Data e Clima */}
          <div className="hidden md:flex items-center justify-center shrink-0">
            <LiveWeatherPill compact />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" className="hidden xl:inline-flex" />

            {/* Cápsula do Administrador — Ao clicar abre todos os dados pessoais e foto para editar */}
            <button
              type="button"
              onClick={() => setIsEditPersonalDataOpen(true)}
              title="Clique para abrir e editar todos os dados pessoais e fotografia do Administrador"
              aria-label="Editar dados pessoais e fotografia do Administrador"
              className="hidden sm:flex items-center gap-2.5 rounded-full bg-[#091630] hover:bg-[#0e1f42] border border-slate-700/80 hover:border-amber-400/80 pl-1.5 pr-3 py-1 transition-all cursor-pointer group"
            >
              <div className="relative w-8 h-8 rounded-full bg-[#11254d] border border-blue-400/60 group-hover:border-amber-400 text-white flex items-center justify-center shrink-0 overflow-hidden">
                {adminProfile.avatarUrl ? (
                  <img
                    src={adminProfile.avatarUrl}
                    alt={adminProfile.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] font-extrabold tracking-tight">AD</span>
                )}
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#091630]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0 text-left leading-tight">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-white group-hover:text-amber-300 transition-colors truncate max-w-[130px] xl:max-w-[165px]">
                  {adminProfile.fullName}
                </p>
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-400 whitespace-nowrap">
                  ADMIN · NUIT {adminProfile.nuit}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-400 shrink-0" />
            </button>

            {/* Barra Unificada de Acções */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-700/75 bg-[#081329] p-1">
              <button
                type="button"
                disabled={dbSyncing}
                onClick={async () => {
                  clearBanners();
                  try {
                    if (!dbConnected) {
                      await signInWithGoogle();
                    }
                    const res = await syncAllDataToFirestore();
                    setNotice(
                      `Base de dados sincronizada com sucesso (${res.syncedCount} registos gravados directamente na nuvem).`
                    );
                  } catch (err) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : 'Não foi possível ligar ou sincronizar com a base de dados.'
                    );
                  }
                }}
                title={
                  dbSyncing
                    ? 'A sincronizar...'
                    : dbConnected
                      ? 'Sincronizar Base de Dados'
                      : 'Ligar e Sincronizar Base de Dados'
                }
                aria-label="Sincronizar Base de Dados"
                className="w-8 h-8 rounded-lg border border-blue-500/55 bg-blue-950/40 text-blue-400 hover:bg-blue-900/50 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${dbSyncing ? 'animate-spin text-amber-300' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => handleNavigateTab('admin_ies_directory')}
                title="Base de Dados e Directório IES"
                aria-label="Base de Dados e Directório IES"
                className="w-8 h-8 rounded-lg border border-sky-500/50 bg-sky-950/40 text-sky-300 hover:bg-sky-900/50 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Database className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsSidebarMinimized((prev) => !prev)}
                title={isSidebarMinimized ? 'Expandir menu lateral' : 'Minimizar menu lateral'}
                aria-label="Minimizar menu lateral"
                className="hidden sm:flex w-8 h-8 rounded-lg border border-amber-500/55 bg-amber-950/35 text-amber-400 hover:bg-amber-900/50 items-center justify-center transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
                      await document.documentElement.requestFullscreen();
                      return;
                    }
                    if (document.fullscreenElement && document.exitFullscreen) {
                      await document.exitFullscreen();
                      return;
                    }
                  } catch {
                    // Fallback
                  }
                  setIsSidebarMinimized((prev) => !prev);
                }}
                title="Expandir ecrã de trabalho"
                aria-label="Expandir ecrã de trabalho"
                className="hidden sm:flex w-8 h-8 rounded-lg border border-emerald-500/55 bg-emerald-950/35 text-emerald-400 hover:bg-emerald-900/50 items-center justify-center transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>

              {/* Sobre o Sistema e Suporte Técnico */}
              <button
                type="button"
                onClick={() => setIsAboutSupportOpen(true)}
                title="Sobre o Sistema e Suporte Técnico"
                aria-label="Sobre o Sistema e Suporte Técnico"
                className="w-8 h-8 rounded-lg border border-purple-500/55 bg-purple-950/35 text-purple-300 hover:bg-purple-900/50 hover:text-purple-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={logoutAdmin}
                title="Terminar Sessão"
                aria-label="Terminar Sessão"
                className="w-8 h-8 rounded-lg border border-red-500/60 bg-red-950/35 text-red-400 hover:bg-red-900/60 hover:text-red-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 lg:px-8 py-6 gap-6">
        {/* Menu Lateral do Administrador */}
        <aside
          className={`shrink-0 transition-all duration-200 print:hidden ${
            isSidebarMinimized ? 'w-16' : 'w-64 lg:w-72'
          }`}
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm sticky top-20 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              {!isSidebarMinimized && (
                <div>
                  <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Menu do Administrador
                  </h2>
                  <p className="text-[11px] text-slate-500">Administração Central SIGPA</p>
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsSidebarMinimized(!isSidebarMinimized)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer mx-auto"
                title={isSidebarMinimized ? 'Expandir Menu' : 'Minimizar Menu'}
              >
                {isSidebarMinimized ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>

            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigateTab(item.id)}
                    className={`w-full text-left p-3 rounded-xl transition-all cursor-pointer flex items-center gap-3 ${
                      isActive
                        ? 'bg-[#0b4b75] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`}
                    />
                    {!isSidebarMinimized && (
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight truncate">{item.label}</p>
                        <p
                          className={`text-[10px] mt-0.5 truncate ${
                            isActive ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {item.description}
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </nav>

            {!isSidebarMinimized && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">{SYSTEM_ADMIN_PROFILE.fullName}</p>
                <p className="font-mono text-[10px]">NUIT: {SYSTEM_ADMIN_PROFILE.nuit}</p>
                <p className="font-mono text-[10px] truncate">{SYSTEM_ADMIN_PROFILE.email}</p>
              </div>
            )}
          </div>
        </aside>

        {/* Área Principal do Administrador */}
        <main className="flex-1 min-w-0 space-y-5">
          {showAdminBackButton && (
            <PageBackButton
              onBack={handleBackTab}
              previousLabel={previousAdminTab ? ADMIN_TAB_LABELS[previousAdminTab] : undefined}
              currentLabel={ADMIN_TAB_LABELS[activeTab]}
              className="mb-0"
            />
          )}
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-800 print:hidden">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2 print:hidden">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {/* 1. RELATÓRIOS DO SISTEMA */}
          {activeTab === 'admin_reports' && (
            <div ref={adminReportPrintRef} className="space-y-6 printable-document">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Relatório Geral do Sistema · SIGPA
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Consolidação de instituições registadas, cursos, planos curriculares, diretores e utilizadores.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 print:hidden no-print">
                  <button
                    type="button"
                    onClick={() => {
                      clearBanners();
                      setResetAllModalError(null);
                      setShowResetAllModal(true);
                    }}
                    disabled={isResettingAllData}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer shadow-xs disabled:opacity-60"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Limpar Todos os Dados de Teste</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSystemReportCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#0b4b75]" />
                    <span>Exportar CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openPdfFromElement(adminReportPrintRef.current, {
                        title: 'Relatório Geral do Sistema · SIGPA',
                        subtitle: `Consolidação Institucional (${universities.length} IES · ${allCourses.length} cursos · ${registeredDirectors.length} diretores · ${studentsList.length} estudantes)`,
                        fileName: `relatorio_geral_sigpa_${new Date().toISOString().slice(0, 10)}.pdf`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0b4b75] hover:bg-[#083858] rounded-xl cursor-pointer shadow-xs"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir Relatório</span>
                  </button>
                </div>
              </div>

              {/* Estado de Prontidão para Dados Reais */}
              {(() => {
                const customUnivCount = universities.filter((u) => u.isCustom).length;
                const customPlansCount = Object.keys(customCoursePlans).length;
                const totalOperationalRecords =
                  studentsList.length +
                  registeredDirectors.length +
                  lecturers.length +
                  subjectAssignments.length +
                  customPlansCount +
                  customUnivCount;

                if (totalOperationalRecords === 0) {
                  return (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs text-emerald-950">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          <strong>Sistema Limpo e Pronto para Dados Reais:</strong> nenhum registo de teste ou conta operacional activa neste momento (Memória Descritiva e acesso do Administrador preservados).
                        </span>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        {isSystemOwnerConnected ? 'BD Nuvem + Local Limpos' : 'Ambiente Local Limpo'}
                      </span>
                    </div>
                  );
                }

                return (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden no-print">
                    <div className="flex items-center gap-2.5 text-xs text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        Existem <strong>{totalOperationalRecords}</strong> registo(s) operacional(is) carregado(s) ({studentsList.length} estudantes, {registeredDirectors.length} diretores, {lecturers.length} docentes, {customPlansCount} planos personalizados, {customUnivCount} IES personalizadas). Se ainda forem dados de teste, utilize <strong>Limpar Todos os Dados de Teste</strong> acima.
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* KPIs Reais do Sistema (Interactivos) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => handleToggleKpiDetail('institutions')}
                  aria-expanded={activeKpiDetail === 'institutions'}
                  className={`text-left rounded-2xl p-4 shadow-xs border transition-all cursor-pointer ${
                    activeKpiDetail === 'institutions'
                      ? 'bg-blue-50/70 border-[#0b4b75] ring-2 ring-[#0b4b75]/25'
                      : 'bg-white border-slate-200 hover:border-[#0b4b75]/60 hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Instituições (IES)</span>
                    <Building2 className="w-4 h-4 text-[#0b4b75]" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-2">{universities.length}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {allFaculties.length} faculdades · {MOZAMBIQUE_IES_CANONICAL.length} IES no directório nacional
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-[#0b4b75] print:hidden">
                    <span>{activeKpiDetail === 'institutions' ? 'Ocultar lista' : 'Ver lista de IES'}</span>
                    {activeKpiDetail === 'institutions' ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleKpiDetail('courses')}
                  aria-expanded={activeKpiDetail === 'courses'}
                  className={`text-left rounded-2xl p-4 shadow-xs border transition-all cursor-pointer ${
                    activeKpiDetail === 'courses'
                      ? 'bg-emerald-50/70 border-emerald-700 ring-2 ring-emerald-700/20'
                      : 'bg-white border-slate-200 hover:border-emerald-600/60 hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Cursos & Regimes</span>
                    <GraduationCap className="w-4 h-4 text-emerald-700" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-2">{allCourses.length}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Laboral: {regimeBreakdown.Laboral} · Pós: {regimeBreakdown['Pós-laboral']} · EAD: {regimeBreakdown.EAD}
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-emerald-700 print:hidden">
                    <span>{activeKpiDetail === 'courses' ? 'Ocultar lista' : 'Ver lista de cursos'}</span>
                    {activeKpiDetail === 'courses' ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleKpiDetail('curricula')}
                  aria-expanded={activeKpiDetail === 'curricula'}
                  className={`text-left rounded-2xl p-4 shadow-xs border transition-all cursor-pointer ${
                    activeKpiDetail === 'curricula'
                      ? 'bg-indigo-50/70 border-indigo-700 ring-2 ring-indigo-700/20'
                      : 'bg-white border-slate-200 hover:border-indigo-600/60 hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Planos Curriculares</span>
                    <BookOpen className="w-4 h-4 text-indigo-700" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-2">
                    {Object.keys(CURRICULUM_TEMPLATES).length + Object.keys(customCoursePlans).length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {Object.keys(customCoursePlans).length} personalizados pelo Admin + {Object.keys(CURRICULUM_TEMPLATES).length} base
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-indigo-700 print:hidden">
                    <span>{activeKpiDetail === 'curricula' ? 'Ocultar lista' : 'Ver lista de planos'}</span>
                    {activeKpiDetail === 'curricula' ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleKpiDetail('people')}
                  aria-expanded={activeKpiDetail === 'people'}
                  className={`text-left rounded-2xl p-4 shadow-xs border transition-all cursor-pointer ${
                    activeKpiDetail === 'people'
                      ? 'bg-amber-50/70 border-amber-600 ring-2 ring-amber-600/20'
                      : 'bg-white border-slate-200 hover:border-amber-500/60 hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Diretores & Estudantes</span>
                    <Users className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-2xl font-extrabold text-slate-900 mt-2">
                    {registeredDirectors.length} / {studentsList.length}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {lecturers.length} docentes · {subjectAssignments.length} cadeiras atribuídas
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold text-amber-700 print:hidden">
                    <span>{activeKpiDetail === 'people' ? 'Ocultar lista' : 'Ver diretores e estudantes'}</span>
                    {activeKpiDetail === 'people' ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </div>
                </button>
              </div>

              {/* Painel Interactivo de Detalhes do Rectângulo Seleccionado */}
              {activeKpiDetail && (
                <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {activeKpiDetail === 'institutions' &&
                          `Lista de Instituições de Ensino Superior (${universities.length})`}
                        {activeKpiDetail === 'courses' &&
                          `Lista de Cursos & Regimes (${allCourses.length})`}
                        {activeKpiDetail === 'curricula' &&
                          `Planos Curriculares do Sistema (${Object.keys(customCoursePlans).length} personalizados + ${Object.keys(CURRICULUM_TEMPLATES).length} modelos base)`}
                        {activeKpiDetail === 'people' &&
                          `Diretores (${registeredDirectors.length}), Estudantes (${studentsList.length}) e Docentes (${lecturers.length})`}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {activeKpiDetail === 'institutions' &&
                          'Consulte todas as instituições activas no catálogo, navegue para os respectivos cursos ou exclua instituições.'}
                        {activeKpiDetail === 'courses' &&
                          'Filtre por regime de frequência, abra o plano curricular de cada curso ou exclua cursos.'}
                        {activeKpiDetail === 'curricula' &&
                          'Visualize todos os planos carregados pelo Administrador e os modelos curriculares base disponíveis.'}
                        {activeKpiDetail === 'people' &&
                          'Consulte rapidamente os diretores de curso e estudantes registados na plataforma.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                      <div className="relative w-56">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={kpiSearchQuery}
                          onChange={(e) => setKpiSearchQuery(e.target.value)}
                          placeholder="Filtrar lista..."
                          className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                        />
                      </div>
                      {activeKpiDetail === 'institutions' && (
                        <button
                          type="button"
                          onClick={() => handleNavigateTab('admin_institutions')}
                          className="px-3 py-1.5 text-xs font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                        >
                          Gerir Instituições →
                        </button>
                      )}
                      {activeKpiDetail === 'courses' && (
                        <button
                          type="button"
                          onClick={() => handleNavigateTab('admin_courses')}
                          className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                        >
                          Gerir Cursos →
                        </button>
                      )}
                      {activeKpiDetail === 'curricula' && (
                        <button
                          type="button"
                          onClick={() => handleNavigateTab('admin_curriculum')}
                          className="px-3 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                        >
                          Gerir Planos →
                        </button>
                      )}
                      {activeKpiDetail === 'people' && (
                        <button
                          type="button"
                          onClick={() => handleNavigateTab('admin_directors')}
                          className="px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg cursor-pointer"
                        >
                          Gerir Diretores →
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveKpiDetail(null)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                        title="Fechar lista"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Detalhe 1: Instituições (IES) */}
                  {activeKpiDetail === 'institutions' && (() => {
                    const q = kpiSearchQuery.trim().toLowerCase();
                    const list = universities.filter(
                      (u) =>
                        !q ||
                        u.name.toLowerCase().includes(q) ||
                        u.acronym.toLowerCase().includes(q)
                    );
                    return list.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        Nenhuma instituição encontrada para o filtro indicado.
                      </p>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto max-h-[480px] overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <tr>
                              <th className="py-2 px-3">Sigla</th>
                              <th className="py-2 px-3">Instituição</th>
                              <th className="py-2 px-3">Faculdades</th>
                              <th className="py-2 px-3">Cursos</th>
                              <th className="py-2 px-3 text-right">Acções</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {list.map((u) => {
                              const cCount = u.faculties.reduce((acc, f) => acc + f.courses.length, 0);
                              const isExpanded = expandedUnivIds.has(u.id);
                              return (
                                <React.Fragment key={u.id}>
                                  <tr className="hover:bg-slate-50">
                                    <td className="py-2 px-3 font-mono font-bold text-[#0b4b75] whitespace-nowrap">
                                      {u.acronym}
                                    </td>
                                    <td className="py-2 px-3">
                                      <button
                                        type="button"
                                        onClick={() => toggleExpandUniv(u.id)}
                                        aria-expanded={isExpanded}
                                        title="Clique para ver a lista de faculdades e cursos"
                                        className="inline-flex items-center gap-1.5 text-left font-semibold text-blue-950 hover:text-[#0b4b75] hover:underline cursor-pointer"
                                      >
                                        <span>{u.name}</span>
                                        {isExpanded ? (
                                          <ChevronUp className="w-3.5 h-3.5 text-[#0b4b75] shrink-0" />
                                        ) : (
                                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        )}
                                      </button>
                                    </td>
                                    <td className="py-2 px-3 text-slate-700">{u.faculties.length}</td>
                                    <td className="py-2 px-3 text-slate-700">{cCount}</td>
                                    <td className="py-2 px-3 text-right whitespace-nowrap space-x-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCourseTargetUnivId(u.id);
                                          setCourseTargetFacId(u.faculties[0]?.id || '');
                                          handleNavigateTab('admin_courses');
                                        }}
                                        className="px-2 py-1 text-[11px] font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                                      >
                                        Ver Cursos
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCatalogDeleteError(null);
                                          setPendingCatalogDelete({
                                            kind: 'university',
                                            universityId: u.id,
                                            name: u.name,
                                            acronym: u.acronym,
                                            facultiesCount: u.faculties.length,
                                            coursesCount: cCount,
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>Excluir</span>
                                      </button>
                                    </td>
                                  </tr>
                                  {isExpanded && (
                                    <tr className="bg-slate-50/80">
                                      <td colSpan={5} className="px-4 py-3">
                                        {u.faculties.length === 0 ? (
                                          <p className="text-[11px] text-slate-500">
                                            Esta instituição ainda não tem faculdades registadas.
                                          </p>
                                        ) : (
                                          <div className="space-y-2">
                                            <p className="text-[11px] font-bold text-slate-800">
                                              Faculdades e Cursos de {u.acronym} ({u.faculties.length} faculdade(s) · {cCount} curso(s)):
                                            </p>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                              {u.faculties.map((f) => (
                                                <div
                                                  key={f.id}
                                                  className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1.5"
                                                >
                                                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                                                    <span className="font-semibold text-slate-900 text-[11px]">
                                                      {f.name}
                                                    </span>
                                                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                                      {f.courses.length} curso(s)
                                                    </span>
                                                  </div>
                                                  {f.courses.length === 0 ? (
                                                    <p className="text-[10px] text-slate-500">
                                                      Sem cursos registados nesta faculdade.
                                                    </p>
                                                  ) : (
                                                    <ul className="space-y-1">
                                                      {f.courses.map((c) => (
                                                        <li
                                                          key={c.id}
                                                          className="flex items-center justify-between gap-2 text-[11px] bg-slate-50 border border-slate-100 rounded px-2 py-1"
                                                        >
                                                          <span className="font-medium text-slate-800 truncate">
                                                            {c.name}
                                                          </span>
                                                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                                            {c.academicDegree} · {c.regime || 'Laboral'} · {c.totalSemesters}s
                                                          </span>
                                                        </li>
                                                      ))}
                                                    </ul>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}

                  {/* Detalhe 2: Cursos & Regimes */}
                  {activeKpiDetail === 'courses' && (() => {
                    const q = kpiSearchQuery.trim().toLowerCase();
                    const list = allCourses.filter((c) => {
                      const reg = c.regime || 'Laboral';
                      if (kpiCourseRegimeFilter !== 'Todos' && reg !== kpiCourseRegimeFilter) {
                        return false;
                      }
                      if (!q) return true;
                      return (
                        c.name.toLowerCase().includes(q) ||
                        c.universityAcronym.toLowerCase().includes(q) ||
                        c.facultyName.toLowerCase().includes(q)
                      );
                    });
                    return (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {(['Todos', 'Laboral', 'Pós-laboral', 'EAD'] as const).map((reg) => (
                            <button
                              key={reg}
                              type="button"
                              onClick={() => setKpiCourseRegimeFilter(reg)}
                              className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
                                kpiCourseRegimeFilter === reg
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {reg}{' '}
                              {reg === 'Todos'
                                ? `(${allCourses.length})`
                                : `(${regimeBreakdown[reg]})`}
                            </button>
                          ))}
                        </div>
                        {list.length === 0 ? (
                          <p className="text-xs text-slate-500 py-4 text-center">
                            Nenhum curso encontrado para este filtro.
                          </p>
                        ) : (
                          <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto max-h-80 overflow-y-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                                <tr>
                                  <th className="py-2 px-3">IES</th>
                                  <th className="py-2 px-3">Faculdade</th>
                                  <th className="py-2 px-3">Curso</th>
                                  <th className="py-2 px-3">Regime</th>
                                  <th className="py-2 px-3">Plano</th>
                                  <th className="py-2 px-3 text-right">Acções</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {list.map((c) => {
                                  const customPlan = getCourseCurriculumPlan(c.id, c.name);
                                  const disabledPlan = !customPlan && isCurriculumPlanDisabled(c.id, c.name);
                                  return (
                                    <tr key={`${c.universityId}_${c.id}`} className="hover:bg-slate-50">
                                      <td className="py-2 px-3 font-mono font-bold text-[#0b4b75]">
                                        {c.universityAcronym}
                                      </td>
                                      <td className="py-2 px-3 text-slate-600">{c.facultyName}</td>
                                      <td className="py-2 px-3 font-semibold text-slate-900">
                                        {c.name}{' '}
                                        <span className="text-[10px] font-normal text-slate-500">
                                          ({c.academicDegree} · {c.totalSemesters}s)
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                        {c.regime || 'Laboral'}
                                      </td>
                                      <td className="py-2 px-3 whitespace-nowrap">
                                        {customPlan ? (
                                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-semibold text-[10px]">
                                            {customPlan.courses.length} cad.
                                          </span>
                                        ) : disabledPlan ? (
                                          <span className="text-[11px] text-amber-700">Sem plano</span>
                                        ) : (
                                          <span className="text-[11px] text-slate-500">Modelo base</span>
                                        )}
                                      </td>
                                      <td className="py-2 px-3 text-right whitespace-nowrap space-x-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPlanTargetUnivId(c.universityId);
                                            setPlanTargetFacId(c.facultyId);
                                            setPlanTargetCourseId(c.id);
                                            handleNavigateTab('admin_curriculum');
                                          }}
                                          className="px-2 py-1 text-[11px] font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                                        >
                                          Plano
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setCatalogDeleteError(null);
                                            setPendingCatalogDelete({
                                              kind: 'course',
                                              universityId: c.universityId,
                                              universityAcronym: c.universityAcronym,
                                              facultyId: c.facultyId,
                                              facultyName: c.facultyName,
                                              courseId: c.id,
                                              name: c.name,
                                            });
                                          }}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                          <span>Excluir</span>
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Detalhe 3: Planos Curriculares */}
                  {activeKpiDetail === 'curricula' && (() => {
                    const q = kpiSearchQuery.trim().toLowerCase();
                    const customPlans = Object.values(customCoursePlans).filter(
                      (p) =>
                        !q ||
                        p.courseName.toLowerCase().includes(q) ||
                        (p.universityAcronym || '').toLowerCase().includes(q) ||
                        (p.sourceFileName || '').toLowerCase().includes(q)
                    );
                    const baseTemplates = Object.entries(CURRICULUM_TEMPLATES).filter(
                      ([key, tpl]) =>
                        !q ||
                        tpl.label.toLowerCase().includes(q) ||
                        key.toLowerCase().includes(q)
                    );
                    return (
                      <div className="space-y-4">
                        <div>
                          <h4 className="text-xs font-bold text-slate-800 mb-2">
                            Planos Personalizados pelo Administrador ({customPlans.length})
                          </h4>
                          {customPlans.length === 0 ? (
                            <p className="text-xs text-slate-500 py-3 px-4 border border-dashed border-slate-200 rounded-xl">
                              Nenhum plano curricular personalizado carregado ainda.
                            </p>
                          ) : (
                            <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto max-h-64 overflow-y-auto">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                                  <tr>
                                    <th className="py-2 px-3">Curso</th>
                                    <th className="py-2 px-3">IES</th>
                                    <th className="py-2 px-3">Cadeiras / Créditos</th>
                                    <th className="py-2 px-3">Origem</th>
                                    <th className="py-2 px-3 text-right">Acções</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {customPlans.map((plan) => {
                                    const creditsSum = plan.courses.reduce(
                                      (acc, item) => acc + (Number(item.credits) || 0),
                                      0
                                    );
                                    const matchedCourse = allCourses.find(
                                      (c) =>
                                        c.id === plan.courseKey ||
                                        c.name.trim().toLowerCase() === plan.courseName.trim().toLowerCase()
                                    );
                                    return (
                                      <tr key={plan.courseKey} className="hover:bg-slate-50">
                                        <td className="py-2 px-3 font-semibold text-slate-900">
                                          {plan.courseName}
                                        </td>
                                        <td className="py-2 px-3 font-mono text-[#0b4b75]">
                                          {plan.universityAcronym || matchedCourse?.universityAcronym || '—'}
                                        </td>
                                        <td className="py-2 px-3 font-mono text-slate-700">
                                          {plan.courses.length} cad. · {creditsSum} cr.
                                        </td>
                                        <td className="py-2 px-3 text-slate-600">
                                          {plan.sourceFileName || 'Carregado pelo Admin'}
                                        </td>
                                        <td className="py-2 px-3 text-right whitespace-nowrap space-x-1.5">
                                          {matchedCourse && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setPlanTargetUnivId(matchedCourse.universityId);
                                                setPlanTargetFacId(matchedCourse.facultyId);
                                                setPlanTargetCourseId(matchedCourse.id);
                                                handleNavigateTab('admin_curriculum');
                                              }}
                                              className="px-2 py-1 text-[11px] font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                                            >
                                              Editar
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setCatalogDeleteError(null);
                                              setPendingCatalogDelete({
                                                kind: 'curriculum',
                                                courseKey: plan.courseKey,
                                                courseName: plan.courseName,
                                                universityAcronym: plan.universityAcronym,
                                                subjectsCount: plan.courses.length,
                                              });
                                            }}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            <span>Excluir Plano</span>
                                          </button>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        <div>
                          <h4 className="text-xs font-bold text-slate-800 mb-2">
                            Modelos Curriculares Base de Referência ({baseTemplates.length})
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {baseTemplates.map(([key, tpl]) => {
                              const creditsSum = tpl.courses.reduce(
                                (acc, item) => acc + (Number(item.credits) || 0),
                                0
                              );
                              return (
                                <div
                                  key={key}
                                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-2 text-xs"
                                >
                                  <div>
                                    <p className="font-bold text-slate-900">{tpl.label}</p>
                                    <p className="text-[11px] text-slate-600 mt-0.5">
                                      {tpl.courses.length} disciplinas · {creditsSum} créditos
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleNavigateTab('admin_curriculum')}
                                    className="self-start text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                                  >
                                    Aplicar a um curso →
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Detalhe 4: Diretores & Estudantes */}
                  {activeKpiDetail === 'people' && (() => {
                    const q = kpiSearchQuery.trim().toLowerCase();
                    const dirList = registeredDirectors.filter(
                      (d) =>
                        !q ||
                        d.fullName.toLowerCase().includes(q) ||
                        (d.nuit || '').toLowerCase().includes(q) ||
                        d.courseName.toLowerCase().includes(q) ||
                        d.universityAcronym.toLowerCase().includes(q)
                    );
                    const stuList = studentsList.filter(
                      (s) =>
                        !q ||
                        s.fullName.toLowerCase().includes(q) ||
                        s.studentNumber.toLowerCase().includes(q) ||
                        s.courseName.toLowerCase().includes(q) ||
                        s.universityAcronym.toLowerCase().includes(q) ||
                        s.email.toLowerCase().includes(q)
                    );
                    return (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-slate-900">
                              Diretores de Curso ({dirList.length})
                            </h4>
                            <span className="text-[11px] text-slate-500">
                              {lecturers.length} docentes registados
                            </span>
                          </div>
                          {dirList.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4 text-center">
                              Nenhum diretor de curso encontrado.
                            </p>
                          ) : (
                            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
                              {dirList.map((d) => (
                                <div key={d.id} className="py-2 flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 truncate">
                                      {d.fullName}{' '}
                                      <span className="font-normal text-slate-500">({d.title})</span>
                                    </p>
                                    <p className="text-[11px] text-slate-600 truncate">
                                      {d.universityAcronym} · {d.courseName}
                                    </p>
                                    <p className="text-[10px] font-mono text-slate-500">
                                      NUIT: {d.nuit || '—'} · {d.email}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-slate-900">
                              Estudantes Registados ({stuList.length})
                            </h4>
                            <span className="text-[11px] text-slate-500">
                              {subjectAssignments.length} cadeiras atribuídas
                            </span>
                          </div>
                          {stuList.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4 text-center">
                              Nenhum estudante registado encontrado.
                            </p>
                          ) : (
                            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
                              {stuList.map((s) => (
                                <div key={s.uid} className="py-2 flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 truncate">
                                      {s.fullName}{' '}
                                      <span className="font-mono text-[11px] text-[#0b4b75]">
                                        ({s.studentNumber})
                                      </span>
                                    </p>
                                    <p className="text-[11px] text-slate-600 truncate">
                                      {s.universityAcronym} · {s.courseName} ({s.currentSemester}º sem.)
                                    </p>
                                    <p className="text-[10px] font-mono text-slate-500 truncate">
                                      {s.email}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCatalogDeleteError(null);
                                      setPendingDeleteTargets([s]);
                                    }}
                                    className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer shrink-0"
                                    title="Excluir estudante"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Resumo de Diretores de Curso */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Diretores de Curso Activos ({registeredDirectors.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('admin_directors')}
                    className="text-xs font-semibold text-[#0b4b75] hover:underline cursor-pointer print:hidden"
                  >
                    Gerir Diretores →
                  </button>
                </div>
                {registeredDirectors.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    Nenhum diretor de curso registado no sistema.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">NUIT</th>
                          <th className="py-2.5 px-3">Nome / Título</th>
                          <th className="py-2.5 px-3">Instituição</th>
                          <th className="py-2.5 px-3">Curso</th>
                          <th className="py-2.5 px-3">E-mail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {registeredDirectors.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2.5 px-3 font-mono font-bold text-blue-900">{d.nuit || '—'}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {d.fullName} <span className="text-slate-500 font-normal">({d.title})</span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">{d.universityAcronym}</td>
                            <td className="py-2.5 px-3 text-slate-700">{d.courseName}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{d.email}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Estudantes Registados (Base de Dados + Terminal) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Estudantes Registados ({studentsList.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Seleccione os estudantes a excluir. Apenas o Administrador e o proprietário do sistema ({SYSTEM_ADMIN_PROFILE.email}) podem eliminar dados da base de dados; a Memória Descritiva é mantida intacta.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 print:hidden no-print">
                    <button
                      type="button"
                      onClick={() => setStudentsRefreshNonce((prev) => prev + 1)}
                      disabled={loadingStudents}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingStudents ? 'animate-spin' : ''}`} />
                      <span>Actualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearBanners();
                        if (selectedStudents.length === 0) {
                          setError('Seleccione pelo menos um estudante na tabela abaixo para excluir.');
                          return;
                        }
                        setPendingDeleteTargets(selectedStudents);
                      }}
                      disabled={isDeletingStudents || selectedStudents.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        Excluir Selecionado{selectedStudents.length > 1 ? 's' : ''} ({selectedStudents.length})
                      </span>
                    </button>
                  </div>
                </div>

                {studentActionNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                    {studentActionNotice}
                  </div>
                )}

                {studentActionError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {studentActionError}
                  </div>
                )}

                {!studentsCloudLoaded && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-amber-900">
                      {studentsCloudError ||
                        `Ligue a conta Google do proprietário (${SYSTEM_ADMIN_PROFILE.email}) para ver e excluir estudantes da base de dados na nuvem.`}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        clearBanners();
                        try {
                          await signInWithGoogle();
                          setStudentsRefreshNonce((prev) => prev + 1);
                        } catch (err) {
                          setError((err as Error)?.message || 'Não foi possível autenticar a conta do proprietário.');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer print:hidden no-print"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Ligar Conta do Proprietário</span>
                    </button>
                  </div>
                )}

                {studentsList.length > 0 && (
                  <div className="relative max-w-sm print:hidden no-print">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Pesquisar por código, nome, curso ou e-mail..."
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                )}

                {loadingStudents ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>A carregar lista de estudantes...</span>
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    {studentsList.length === 0
                      ? 'Não existem contas de estudante encontradas nesta lista.'
                      : 'Nenhum estudante corresponde à pesquisa.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3 w-10 print:hidden no-print">
                            <input
                              type="checkbox"
                              checked={allFilteredSelected}
                              onChange={toggleSelectAllFiltered}
                              aria-label="Seleccionar todos os estudantes"
                              className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                            />
                          </th>
                          <th className="py-2.5 px-3">Código</th>
                          <th className="py-2.5 px-3">Nome Completo</th>
                          <th className="py-2.5 px-3">IES</th>
                          <th className="py-2.5 px-3">Curso</th>
                          <th className="py-2.5 px-3">E-mail</th>
                          <th className="py-2.5 px-3">Origem</th>
                          <th className="py-2.5 px-3 text-right print:hidden no-print">Acção</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredStudents.map((st) => {
                          const isChecked = selectedStudentKeys.has(st.uid);
                          return (
                            <tr
                              key={st.uid}
                              className={isChecked ? 'bg-red-50/40' : 'hover:bg-slate-50/70'}
                            >
                              <td className="py-2.5 px-3 print:hidden no-print">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelectStudent(st.uid)}
                                  aria-label={`Seleccionar ${st.fullName}`}
                                  className="w-4 h-4 accent-red-600 rounded cursor-pointer"
                                />
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-[#0b4b75]">
                                {st.studentNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900">{st.fullName}</td>
                              <td className="py-2.5 px-3 text-slate-700">{st.universityAcronym}</td>
                              <td className="py-2.5 px-3 text-slate-700">{st.courseName}</td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                {st.email || '—'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    st.source === 'both'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : st.source === 'cloud'
                                        ? 'bg-blue-100 text-blue-800'
                                        : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {st.source === 'both'
                                    ? 'BD + Local'
                                    : st.source === 'cloud'
                                      ? 'BD Nuvem'
                                      : 'Local'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right print:hidden no-print">
                                <button
                                  type="button"
                                  onClick={() => {
                                    clearBanners();
                                    setPendingDeleteTargets([st]);
                                  }}
                                  disabled={isDeletingStudents}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                                  title={`Excluir ${st.fullName}`}
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Excluir</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. REGISTAR DIRETORES DO CURSO */}
          {activeTab === 'admin_directors' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-amber-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Diretores de Curso Registados ({registeredDirectors.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Autenticam-se na capa inicial utilizando o NUIT de 9 dígitos e a respectiva senha.
                    </p>
                  </div>
                </div>

                {registeredDirectors.length === 0 ? (
                  <p className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-200 rounded-xl">
                    Nenhum diretor de curso registado. Utilize o formulário abaixo para registar o primeiro diretor.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">NUIT (Login)</th>
                          <th className="py-2.5 px-3">Senha</th>
                          <th className="py-2.5 px-3">Nome / Título</th>
                          <th className="py-2.5 px-3">IES / Curso</th>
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
                            <td className="py-2.5 px-3 text-slate-700">
                              <span className="font-semibold">{dir.universityAcronym}</span> · {dir.courseName}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                              {dir.email}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={async () => {
                                  if (dir.nuit) {
                                    logoutAdmin();
                                    await loginAsDirector(dir.nuit, dir.password);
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

              <form
                onSubmit={handleRegisterDirector}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 text-xs"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#0b4b75]" />
                  <span>Registar Novo Diretor do Curso</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Instituição *</label>
                    <select
                      value={dirUniv?.id || ''}
                      onChange={(e) => {
                        const u = universities.find((item) => item.id === e.target.value);
                        setDirUnivId(e.target.value);
                        const firstFac = u?.faculties[0];
                        setDirFacId(firstFac?.id || '');
                        setDirCourseId(firstFac?.courses[0]?.id || '');
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.acronym} — {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Faculdade *</label>
                    <select
                      value={dirFac?.id || ''}
                      onChange={(e) => {
                        const f = dirUniv?.faculties.find((item) => item.id === e.target.value);
                        setDirFacId(e.target.value);
                        setDirCourseId(f?.courses[0]?.id || '');
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {(dirUniv?.faculties || []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Curso *</label>
                    <select
                      value={dirCourse?.id || ''}
                      onChange={(e) => setDirCourseId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {(dirFac?.courses || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.regime || 'Laboral'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NUIT (9 dígitos — Login) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={9}
                      value={dirNuit}
                      onChange={(e) => setDirNuit(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      placeholder="Ex: 102938475"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Senha de Acesso *</label>
                    <input
                      type="password"
                      required
                      value={dirPassword}
                      onChange={(e) => setDirPassword(e.target.value)}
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
                      value={dirFullName}
                      onChange={(e) => setDirFullName(e.target.value)}
                      placeholder="Ex: Prof. Doutor Armando Manuel Cossa"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Título Académico</label>
                    <input
                      type="text"
                      value={dirTitle}
                      onChange={(e) => setDirTitle(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">E-mail Institucional *</label>
                    <input
                      type="email"
                      required
                      value={dirEmail}
                      onChange={(e) => setDirEmail(e.target.value)}
                      placeholder="diretor@instituicao.ac.mz"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Telefone</label>
                    <input
                      type="text"
                      value={dirPhone}
                      onChange={(e) => setDirPhone(e.target.value)}
                      placeholder="+258 84 000 0000"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Departamento</label>
                    <input
                      type="text"
                      value={dirDept}
                      onChange={(e) => setDirDept(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 font-bold text-white bg-[#0b4b75] hover:bg-[#083858] rounded-xl cursor-pointer shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Registar Diretor de Curso</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 3. REGISTAR INSTITUIÇÕES & FACULDADES */}
          {activeTab === 'admin_institutions' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Formulário de Nova Instituição */}
                <form
                  onSubmit={handleCreateInstitution}
                  className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 text-xs"
                >
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#0b4b75]" />
                    <span>Registar Nova Instituição (IES)</span>
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nome da Instituição *
                      </label>
                      <input
                        type="text"
                        required
                        value={newUnivName}
                        onChange={(e) => setNewUnivName(e.target.value)}
                        placeholder="Ex: Instituto Superior Politécnico de Tete"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Sigla *</label>
                      <input
                        type="text"
                        required
                        value={newUnivAcronym}
                        onChange={(e) => setNewUnivAcronym(e.target.value.toUpperCase())}
                        placeholder="ISPT"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono uppercase"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Província</label>
                      <select
                        value={newUnivProvId}
                        onChange={(e) => {
                          setNewUnivProvId(e.target.value);
                          setNewUnivDistId('');
                        }}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="">— Seleccione a província —</option>
                        {MOZAMBIQUE_PROVINCES_DISTRICTS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Distrito</label>
                      <select
                        value={newUnivDistId}
                        onChange={(e) => setNewUnivDistId(e.target.value)}
                        disabled={!selectedInstProvince}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white disabled:bg-slate-100"
                      >
                        <option value="">
                          {selectedInstProvince ? '— Seleccione o distrito —' : '— Escolha a província —'}
                        </option>
                        {(selectedInstProvince?.districts || []).map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Emblema / Logótipo da Instituição (opcional)
                    </label>
                    <div className="flex items-center gap-3">
                      {newUnivLogoUrl && (
                        <img
                          src={newUnivLogoUrl}
                          alt="Logótipo"
                          className="w-10 h-10 rounded-lg border border-slate-200 object-contain bg-white"
                        />
                      )}
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer font-semibold text-slate-700">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Carregar Imagem</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleUploadInstLogo}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={creatingUniv}
                    className="w-full py-2.5 px-4 font-bold text-white bg-[#0b4b75] hover:bg-[#083858] rounded-xl cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{creatingUniv ? 'A registar...' : 'Registar Instituição'}</span>
                  </button>
                </form>

                {/* Formulário de Nova Faculdade */}
                <form
                  onSubmit={handleCreateFaculty}
                  className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-700" />
                      <span>Adicionar Faculdade / Escola Orgânica</span>
                    </h2>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Instituição de Ensino Superior *
                      </label>
                      <select
                        value={facTargetUnivId}
                        onChange={(e) => setFacTargetUnivId(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                      >
                        {universities.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.acronym} — {u.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nome da Faculdade / Escola *
                      </label>
                      <input
                        type="text"
                        required
                        value={newFacName}
                        onChange={(e) => setNewFacName(e.target.value)}
                        placeholder="Ex: Faculdade de Engenharias e Tecnologias"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={creatingFac}
                    className="w-full py-2.5 px-4 font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{creatingFac ? 'A adicionar...' : 'Adicionar Faculdade'}</span>
                  </button>
                </form>
              </div>

              {/* Lista de Instituições Registadas */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Instituições Registadas ({filteredUniversities.length})
                  </h3>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={instSearch}
                      onChange={(e) => setInstSearch(e.target.value)}
                      placeholder="Pesquisar instituição ou sigla..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3">Sigla</th>
                        <th className="py-2.5 px-3">Instituição</th>
                        <th className="py-2.5 px-3">Faculdades</th>
                        <th className="py-2.5 px-3">Cursos</th>
                        <th className="py-2.5 px-3 text-right">Acção</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredUniversities.map((u) => {
                        const courseCount = u.faculties.reduce(
                          (acc, f) => acc + f.courses.length,
                          0
                        );
                        const isExpanded = expandedUnivIds.has(u.id);
                        return (
                          <React.Fragment key={u.id}>
                            <tr className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-mono font-bold text-[#0b4b75] whitespace-nowrap">
                                {u.acronym}
                              </td>
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() => toggleExpandUniv(u.id)}
                                  aria-expanded={isExpanded}
                                  title="Clique para ver a lista de faculdades e cursos"
                                  className="inline-flex items-center gap-1.5 text-left font-semibold text-blue-950 hover:text-[#0b4b75] hover:underline cursor-pointer"
                                >
                                  <span>{u.name}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5 text-[#0b4b75] shrink-0" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">{u.faculties.length}</td>
                              <td className="py-2.5 px-3 text-slate-700">{courseCount}</td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleExpandUniv(u.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg cursor-pointer"
                                >
                                  <span>{isExpanded ? 'Ocultar Faculdades e Cursos' : 'Faculdades & Cursos'}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCourseTargetUnivId(u.id);
                                    setCourseTargetFacId(u.faculties[0]?.id || '');
                                    handleNavigateTab('admin_courses');
                                  }}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                                >
                                  Gerir Cursos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCatalogDeleteError(null);
                                    setPendingCatalogDelete({
                                      kind: 'university',
                                      universityId: u.id,
                                      name: u.name,
                                      acronym: u.acronym,
                                      facultiesCount: u.faculties.length,
                                      coursesCount: courseCount,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                                  title="Excluir instituição"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Excluir</span>
                                </button>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-slate-50/70">
                                <td colSpan={5} className="px-4 py-3">
                                  {u.faculties.length === 0 ? (
                                    <p className="text-[11px] text-slate-500">
                                      Esta instituição ainda não tem faculdades registadas.
                                    </p>
                                  ) : (
                                    <div className="space-y-2.5">
                                      <p className="text-[11px] font-bold text-slate-800">
                                        Faculdades e Cursos de {u.acronym} — {u.name}:
                                      </p>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {u.faculties.map((f) => (
                                          <div
                                            key={f.id}
                                            className="p-3 bg-white border border-slate-200 rounded-xl space-y-2"
                                          >
                                            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                                              <div className="min-w-0">
                                                <p className="font-bold text-slate-900 truncate">
                                                  {f.name}
                                                </p>
                                                <p className="text-[10px] text-slate-500">
                                                  {f.courses.length} curso(s) registado(s)
                                                </p>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setCatalogDeleteError(null);
                                                  setPendingCatalogDelete({
                                                    kind: 'faculty',
                                                    universityId: u.id,
                                                    universityAcronym: u.acronym,
                                                    facultyId: f.id,
                                                    name: f.name,
                                                    coursesCount: f.courses.length,
                                                  });
                                                }}
                                                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer shrink-0"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                                <span>Excluir</span>
                                              </button>
                                            </div>

                                            {f.courses.length === 0 ? (
                                              <p className="text-[11px] text-slate-500">
                                                Nenhum curso registado nesta faculdade.
                                              </p>
                                            ) : (
                                              <ul className="space-y-1.5">
                                                {f.courses.map((c) => (
                                                  <li
                                                    key={c.id}
                                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-100 rounded-lg text-[11px]"
                                                  >
                                                    <div className="min-w-0">
                                                      <p className="font-semibold text-slate-800 truncate">
                                                        {c.name}
                                                      </p>
                                                      <p className="text-[10px] text-slate-500">
                                                        {c.academicDegree} · {c.regime || 'Laboral'} · {c.totalSemesters} semestres
                                                      </p>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          setPlanTargetUnivId(u.id);
                                                          setPlanTargetFacId(f.id);
                                                          setPlanTargetCourseId(c.id);
                                                          handleNavigateTab('admin_curriculum');
                                                        }}
                                                        className="px-2 py-0.5 text-[10px] font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                                                      >
                                                        Plano
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => {
                                                          setCatalogDeleteError(null);
                                                          setPendingCatalogDelete({
                                                            kind: 'course',
                                                            universityId: u.id,
                                                            universityAcronym: u.acronym,
                                                            facultyId: f.id,
                                                            facultyName: f.name,
                                                            courseId: c.id,
                                                            name: c.name,
                                                          });
                                                        }}
                                                        className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                                        title={`Excluir ${c.name}`}
                                                      >
                                                        <Trash2 className="w-3 h-3" />
                                                      </button>
                                                    </div>
                                                  </li>
                                                ))}
                                              </ul>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 4. REGISTAR CURSOS */}
          {activeTab === 'admin_courses' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateCourse}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 text-xs"
              >
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#0b4b75]" />
                  <span>Registar Novo Curso</span>
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Instituição *</label>
                    <select
                      value={courseTargetUniv?.id || ''}
                      onChange={(e) => {
                        const u = universities.find((x) => x.id === e.target.value);
                        setCourseTargetUnivId(e.target.value);
                        setCourseTargetFacId(u?.faculties[0]?.id || '');
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.acronym} — {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Faculdade *</label>
                    <select
                      value={courseTargetFacId}
                      onChange={(e) => setCourseTargetFacId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {(courseTargetUniv?.faculties || []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nome do Curso *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCourseName}
                      onChange={(e) => setNewCourseName(e.target.value)}
                      placeholder="Ex: Licenciatura em Engenharia Informática"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Grau Académico</label>
                    <select
                      value={newCourseDegree}
                      onChange={(e) => setNewCourseDegree(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Licenciatura">Licenciatura</option>
                      <option value="Bacharelato">Bacharelato</option>
                      <option value="Mestrado">Mestrado</option>
                      <option value="Doutoramento">Doutoramento</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Regime</label>
                    <select
                      value={newCourseRegime}
                      onChange={(e) => setNewCourseRegime(e.target.value as StudyRegime)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="Laboral">Laboral</option>
                      <option value="Pós-laboral">Pós-laboral</option>
                      <option value="EAD">EAD</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Anos</label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={newCourseYears}
                        onChange={(e) => {
                          const y = Math.max(1, Number(e.target.value) || 4);
                          setNewCourseYears(y);
                          setNewCourseSemesters(y * 2);
                        }}
                        className="w-full px-2.5 py-2 border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Sem.</label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={newCourseSemesters}
                        onChange={(e) => setNewCourseSemesters(Math.max(1, Number(e.target.value) || 8))}
                        className="w-full px-2.5 py-2 border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Carregamento do Plano Curricular Específico do Curso */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-[#0b4b75]" />
                        <span>Plano Curricular Específico do Curso</span>
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Cada curso tem o seu próprio plano curricular. Carregue um ficheiro (CSV, TXT, PDF) ou aplique um modelo de referência para este curso.
                      </p>
                    </div>
                    {newCoursePlanItems && newCoursePlanItems.length > 0 && (
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg font-semibold text-[11px]">
                        ✓ {newCoursePlanItems.length} cadeiras carregadas ({newCoursePlanSource || 'Personalizado'})
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <p className="font-semibold text-slate-800 text-[11px]">
                        Carregar Ficheiro (CSV, TXT ou PDF/Imagem)
                      </p>
                      <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#0b4b75] hover:bg-[#083858] text-white font-semibold rounded-lg cursor-pointer text-xs shadow-xs">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingNewCoursePlan ? 'A processar...' : 'Carregar Plano (Ficheiro)'}</span>
                        <input
                          type="file"
                          accept=".csv,.txt,.pdf,image/png,image/jpeg"
                          disabled={uploadingNewCoursePlan}
                          onChange={handleUploadNewCoursePlanFile}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <p className="font-semibold text-slate-800 text-[11px]">
                        Ou Aplicar Modelo Curricular
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectNewCourseTemplate('informatica_aplicada')}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded font-medium text-[11px] text-slate-700 cursor-pointer"
                        >
                          Inf. Aplicada
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectNewCourseTemplate('informatica')}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded font-medium text-[11px] text-slate-700 cursor-pointer"
                        >
                          Eng. Informática
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectNewCourseTemplate('gestao')}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded font-medium text-[11px] text-slate-700 cursor-pointer"
                        >
                          Gestão
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={creatingCourse}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 font-bold text-white bg-[#0b4b75] hover:bg-[#083858] rounded-xl cursor-pointer disabled:opacity-60 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{creatingCourse ? 'A registar...' : 'Registar Curso'}</span>
                  </button>
                </div>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    Cursos do Catálogo ({filteredCourses.length})
                  </h3>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder="Pesquisar curso ou instituição..."
                      className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2.5 px-3">IES</th>
                        <th className="py-2.5 px-3">Faculdade</th>
                        <th className="py-2.5 px-3">Curso</th>
                        <th className="py-2.5 px-3">Regime / Duração</th>
                        <th className="py-2.5 px-3">Plano</th>
                        <th className="py-2.5 px-3 text-right">Acção</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredCourses.map((c) => {
                        const customPlan = getCourseCurriculumPlan(c.id, c.name);
                        const disabledPlan = !customPlan && isCurriculumPlanDisabled(c.id, c.name);
                        return (
                          <tr key={`${c.universityId}_${c.id}`} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-bold text-[#0b4b75]">
                              {c.universityAcronym}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">{c.facultyName}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {c.name}{' '}
                              <span className="text-[11px] text-slate-500 font-normal">
                                ({c.academicDegree})
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                              {c.regime || 'Laboral'} · {c.durationYears}a ({c.totalSemesters}s)
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {customPlan ? (
                                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-semibold text-[10px]">
                                  {customPlan.courses.length} cadeiras
                                </span>
                              ) : disabledPlan ? (
                                <span className="text-[11px] text-amber-700 font-medium">Sem plano</span>
                              ) : (
                                <span className="text-[11px] text-slate-400">Modelo / Padrão</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setPlanTargetUnivId(c.universityId);
                                  setPlanTargetFacId(c.facultyId);
                                  setPlanTargetCourseId(c.id);
                                  handleNavigateTab('admin_curriculum');
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-[#0b4b75] bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                              >
                                Carregar Plano
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCatalogDeleteError(null);
                                  setPendingCatalogDelete({
                                    kind: 'course',
                                    universityId: c.universityId,
                                    universityAcronym: c.universityAcronym,
                                    facultyId: c.facultyId,
                                    facultyName: c.facultyName,
                                    courseId: c.id,
                                    name: c.name,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                                title="Excluir curso"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Excluir</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5. CARREGAR PLANO DO CURSO */}
          {activeTab === 'admin_curriculum' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-[#0b4b75]" />
                      <span>Carregar Plano Curricular do Curso</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Os planos carregados aqui são atribuídos automaticamente aos estudantes que se inscreverem no curso seleccionado.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg font-semibold text-slate-700 cursor-pointer self-start"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    <span>Descarregar Modelo CSV</span>
                  </button>
                </div>

                {/* Selector de IES -> Faculdade -> Curso */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Instituição *</label>
                    <select
                      value={planTargetUniv?.id || ''}
                      onChange={(e) => {
                        const u = universities.find((x) => x.id === e.target.value);
                        setPlanTargetUnivId(e.target.value);
                        const f = u?.faculties[0];
                        setPlanTargetFacId(f?.id || '');
                        setPlanTargetCourseId(f?.courses[0]?.id || '');
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {universities.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.acronym} — {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Faculdade *</label>
                    <select
                      value={planTargetFac?.id || ''}
                      onChange={(e) => {
                        const f = planTargetUniv?.faculties.find((x) => x.id === e.target.value);
                        setPlanTargetFacId(e.target.value);
                        setPlanTargetCourseId(f?.courses[0]?.id || '');
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {(planTargetUniv?.faculties || []).map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Curso *</label>
                    <select
                      value={planTargetCourse?.id || ''}
                      onChange={(e) => setPlanTargetCourseId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                    >
                      {(planTargetFac?.courses || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.regime || 'Laboral'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Acções Rápidas de Importação */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2.5">
                    <p className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#0b4b75]" />
                      <span>Importar de Ficheiro (CSV, TXT, PDF ou Imagem)</span>
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Carregue um ficheiro CSV (`Código;Nome;Semestre;Créditos;Horas;Tipo`) ou documento PDF oficial para preencher o plano curricular.
                    </p>
                    <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#0b4b75] hover:bg-[#083858] text-white font-bold rounded-lg cursor-pointer shadow-xs">
                      <Upload className="w-4 h-4" />
                      <span>
                        {uploadingPlanFile ? 'A processar ficheiro...' : 'Carregar Plano (Ficheiro)'}
                      </span>
                      <input
                        type="file"
                        accept=".csv,.txt,.pdf,image/png,image/jpeg"
                        disabled={uploadingPlanFile || !planTargetCourse}
                        onChange={handleUploadPlanFile}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                    <p className="font-bold text-slate-900">
                      Aplicar Modelo Curricular de Referência
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Inicialize rapidamente o curso seleccionado com um modelo completo e personalize as cadeiras abaixo.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleApplyTemplateToPlan('informatica_aplicada')}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-800 cursor-pointer"
                      >
                        Informática Aplicada
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyTemplateToPlan('informatica')}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-800 cursor-pointer"
                      >
                        Eng. Informática
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyTemplateToPlan('gestao')}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-800 cursor-pointer"
                      >
                        Gestão & Economia
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Adicionar Cadeira Manualmente ao Plano */}
              <form
                onSubmit={handleAddSubjectToPlan}
                className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4 text-xs"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#0b4b75]" />
                  <span>Adicionar Disciplina ao Plano ({planTargetCourse?.name || '—'})</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Código *</label>
                    <input
                      type="text"
                      required
                      value={subjCode}
                      onChange={(e) => setSubjCode(e.target.value.toUpperCase())}
                      placeholder="INF101"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono uppercase"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nome da Disciplina *
                    </label>
                    <input
                      type="text"
                      required
                      value={subjName}
                      onChange={(e) => setSubjName(e.target.value)}
                      placeholder="Ex: Estrutura de Dados e Algoritmos"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Semestre</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={subjSemester}
                      onChange={(e) => setSubjSemester(Math.max(1, Number(e.target.value) || 1))}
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
                      onChange={(e) => setSubjCredits(Math.max(1, Number(e.target.value) || 5))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Horas</label>
                    <input
                      type="number"
                      min={10}
                      max={400}
                      value={subjHours}
                      onChange={(e) => setSubjHours(Math.max(10, Number(e.target.value) || 60))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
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
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pré-requisitos (separados por vírgula)
                    </label>
                    <input
                      type="text"
                      value={subjPrereqs}
                      onChange={(e) => setSubjPrereqs(e.target.value)}
                      placeholder="Ex: Matemática I"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="py-2 px-4 font-bold text-white bg-[#0b4b75] hover:bg-[#083858] rounded-xl cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Cadeira</span>
                  </button>
                </div>
              </form>

              {/* Tabela de Disciplinas do Plano Curricular */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Disciplinas do Plano ({effectiveCourseSubjects.length} cadeiras · {totalPlanCredits} créditos)
                    </h3>
                    {activeCoursePlan?.sourceFileName && (
                      <p className="text-[11px] text-emerald-700 font-medium">
                        Origem guardada: {activeCoursePlan.sourceFileName}
                      </p>
                    )}
                  </div>
                  {planTargetCourse && (activeCoursePlan !== null || effectiveCourseSubjects.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCatalogDeleteError(null);
                        setPendingCatalogDelete({
                          kind: 'curriculum',
                          courseKey: activeCoursePlan?.courseKey || planTargetCourse.id,
                          courseName: planTargetCourse.name,
                          universityAcronym: planTargetUniv?.acronym,
                          subjectsCount: effectiveCourseSubjects.length,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer self-start"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir Plano do Curso</span>
                    </button>
                  )}
                </div>

                {effectiveCourseSubjects.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                    Este curso ainda não possui plano curricular carregado. Importe um ficheiro CSV/PDF, aplique um modelo ou adicione cadeiras acima.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">Sem.</th>
                          <th className="py-2.5 px-3">Código</th>
                          <th className="py-2.5 px-3">Disciplina</th>
                          <th className="py-2.5 px-3">Tipo</th>
                          <th className="py-2.5 px-3">Créd. / Horas</th>
                          <th className="py-2.5 px-3 text-right">Remover</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {effectiveCourseSubjects.map((s) => (
                          <tr key={`${s.semesterNumber}_${s.code}`} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono font-bold text-[#0b4b75]">
                              {s.semesterNumber}º
                            </td>
                            <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                              {s.code}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900">{s.name}</td>
                            <td className="py-2 px-3 text-slate-600">{s.courseType}</td>
                            <td className="py-2 px-3 font-mono text-slate-700">
                              {s.credits} cr · {s.workloadHours}h
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveSubjectFromPlan(s.code, s.semesterNumber)
                                }
                                className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                                title="Remover disciplina"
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
            </div>
          )}

          {/* 6. DIRECTÓRIO IES DE MOÇAMBIQUE */}
          {activeTab === 'admin_ies_directory' && <MozambiqueIesDirectoryPanel asPage />}
        </main>
      </div>

      {/* Modal de confirmação para excluir estudante(s) seleccionado(s) */}
      {pendingDeleteTargets && pendingDeleteTargets.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-selected-students-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-red-100 text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-selected-students-title" className="text-sm font-bold text-red-950">
                  Tem a certeza que deseja excluir {pendingDeleteTargets.length} estudante{pendingDeleteTargets.length > 1 ? 's' : ''}?
                </h3>
                <p className="text-xs text-red-800 mt-1">
                  Se confirmar, todos os dados dos estudantes abaixo serão excluídos permanentemente da base de dados.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-36 overflow-y-auto space-y-1">
                <p className="font-bold text-slate-900 text-[11px] uppercase tracking-wide mb-1">
                  Estudante(s) seleccionado(s):
                </p>
                {pendingDeleteTargets.map((st) => (
                  <div key={st.uid} className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 truncate">{st.fullName}</span>
                    <span className="font-mono text-[11px] text-[#0b4b75] shrink-0">
                      {st.studentNumber}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 space-y-1">
                <p className="font-bold text-red-900">O que será EXCLUÍDO:</p>
                <p className="text-red-800">
                  Perfil, matrículas, semestres, notas, históricos académicos, documentos e comprovativos, avaliações de docentes, mensagens de chat, índice de login na base de dados e registos locais.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                <p className="font-bold text-emerald-900">O que será MANTIDO intacto:</p>
                <p className="text-emerald-800">
                  Memória Descritiva, restantes estudantes não seleccionados, Conta do Administrador, Diretores de Curso, Docentes, Instituições (IES), Faculdades, Cursos e Planos Curriculares.
                </p>
              </div>

              {deleteModalError && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-red-900 font-semibold">
                  {deleteModalError}
                </div>
              )}

              {!isSystemOwnerConnected && pendingDeleteTargets.some(isCloudStudentTarget) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                  <p className="text-amber-900 font-semibold">
                    Autenticação do proprietário necessária
                  </p>
                  <p className="text-amber-800">
                    Para excluir dados na nuvem, ligue a conta Google do proprietário do sistema ({SYSTEM_ADMIN_PROFILE.email}).
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      setDeleteModalError(null);
                      try {
                        await signInWithGoogle();
                      } catch (err) {
                        setDeleteModalError(
                          (err as Error)?.message || 'Não foi possível ligar a conta do proprietário.'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Ligar Conta do Proprietário</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingDeleteTargets(null);
                  setDeleteModalError(null);
                }}
                disabled={isDeletingStudents}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Não, Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSelectedStudents}
                disabled={
                  isDeletingStudents ||
                  (!isSystemOwnerConnected && pendingDeleteTargets.some(isCloudStudentTarget))
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isDeletingStudents ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>A excluir...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sim, Confirmar e Excluir</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmação para limpar TODOS os dados de teste do sistema */}
      {showResetAllModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-all-system-data-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-red-100 text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="reset-all-system-data-title" className="text-sm font-bold text-red-950">
                  Limpar TODOS os Dados de Teste do Sistema?
                </h3>
                <p className="text-xs text-red-800 mt-1">
                  Esta acção remove todos os registos de teste e deixa o sistema completamente vazio para utilização em produção.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 space-y-1">
                <p className="font-bold text-red-900">O que será EXCLUÍDO (Base de Dados + Navegador):</p>
                <p className="text-red-800">
                  Todos os estudantes, matrículas, semestres, notas, históricos, documentos, chats, diretores de curso, docentes, atribuições, configurações de curso, planos personalizados e instituições/cursos personalizados.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                <p className="font-bold text-emerald-900">O que será MANTIDO intacto:</p>
                <p className="text-emerald-800">
                  Acesso do Administrador do Sistema ({SYSTEM_ADMIN_PROFILE.email}), Memória Descritiva e catálogos base de referência das IES de Moçambique.
                </p>
              </div>

              {resetAllModalError && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-red-900 font-semibold">
                  {resetAllModalError}
                </div>
              )}

              {!isSystemOwnerConnected && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                  <p className="text-amber-900 font-semibold">
                    Conta Google do proprietário não ligada
                  </p>
                  <p className="text-amber-800">
                    Para limpar também quaisquer dados guardados na base de dados na nuvem, ligue a conta {SYSTEM_ADMIN_PROFILE.email}. Sem esta ligação, apenas os dados locais deste navegador serão limpos.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      setResetAllModalError(null);
                      try {
                        await signInWithGoogle();
                      } catch (err) {
                        setResetAllModalError(
                          (err as Error)?.message || 'Não foi possível ligar a conta do proprietário.'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Ligar Conta do Proprietário</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowResetAllModal(false);
                  setResetAllModalError(null);
                }}
                disabled={isResettingAllData}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Não, Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmResetAllSystemData}
                disabled={isResettingAllData}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isResettingAllData ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>A limpar sistema...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      {isSystemOwnerConnected
                        ? 'Sim, Limpar Tudo (BD + Local)'
                        : 'Sim, Limpar Dados Locais'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmação para excluir Instituição, Faculdade, Curso ou Plano Curricular */}
      {pendingCatalogDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-catalog-item-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-red-100 text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-catalog-item-title" className="text-sm font-bold text-red-950">
                  {pendingCatalogDelete.kind === 'university' &&
                    `Excluir Instituição "${pendingCatalogDelete.acronym} — ${pendingCatalogDelete.name}"?`}
                  {pendingCatalogDelete.kind === 'faculty' &&
                    `Excluir Faculdade "${pendingCatalogDelete.name}"?`}
                  {pendingCatalogDelete.kind === 'course' &&
                    `Excluir Curso "${pendingCatalogDelete.name}"?`}
                  {pendingCatalogDelete.kind === 'curriculum' &&
                    `Excluir Plano Curricular de "${pendingCatalogDelete.courseName}"?`}
                </h3>
                <p className="text-xs text-red-800 mt-1">
                  {pendingCatalogDelete.kind === 'university' &&
                    `Esta acção remove a instituição e as suas ${pendingCatalogDelete.facultiesCount} faculdade(s) e ${pendingCatalogDelete.coursesCount} curso(s) do catálogo activo.`}
                  {pendingCatalogDelete.kind === 'faculty' &&
                    `Esta acção remove a faculdade de ${pendingCatalogDelete.universityAcronym} e os seus ${pendingCatalogDelete.coursesCount} curso(s).`}
                  {pendingCatalogDelete.kind === 'course' &&
                    `O curso deixará de estar disponível em ${pendingCatalogDelete.universityAcronym} (${pendingCatalogDelete.facultyName}).`}
                  {pendingCatalogDelete.kind === 'curriculum' &&
                    `As ${pendingCatalogDelete.subjectsCount} disciplina(s) associadas a este plano curricular serão removidas do curso.`}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                <p className="font-bold text-emerald-900">O que permanece intacto:</p>
                <p className="text-emerald-800">
                  Memória Descritiva, conta do Administrador, históricos já lançados de estudantes existentes e restantes itens do catálogo.
                </p>
              </div>

              {catalogDeleteError && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-red-900 font-semibold">
                  {catalogDeleteError}
                </div>
              )}

              {!isSystemOwnerConnected && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                  <p className="text-amber-900 font-semibold">
                    Conta Google do proprietário não ligada
                  </p>
                  <p className="text-amber-800">
                    Para sincronizar esta exclusão na base de dados na nuvem, ligue a conta {SYSTEM_ADMIN_PROFILE.email}. Sem esta ligação, a exclusão será aplicada localmente neste navegador.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      setCatalogDeleteError(null);
                      try {
                        await signInWithGoogle();
                      } catch (err) {
                        setCatalogDeleteError(
                          (err as Error)?.message || 'Não foi possível ligar a conta do proprietário.'
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Ligar Conta do Proprietário</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingCatalogDelete(null);
                  setCatalogDeleteError(null);
                }}
                disabled={isDeletingCatalogItem}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Não, Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmCatalogDelete}
                disabled={isDeletingCatalogItem}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isDeletingCatalogItem ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>A excluir...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sim, Confirmar e Excluir</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Editar Todos os Dados Pessoais do Administrador e Fotografia */}
      <AdminPersonalDataModal
        isOpen={isEditPersonalDataOpen}
        onClose={() => setIsEditPersonalDataOpen(false)}
        onProfileUpdated={(updated) => setAdminProfile(updated)}
      />

      {/* Modal Sobre o Sistema e Suporte Técnico */}
      <AboutAndSupportModal
        isOpen={isAboutSupportOpen}
        onClose={() => setIsAboutSupportOpen(false)}
      />
    </div>
  );
}
