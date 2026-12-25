import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  buildQueryLookupIdentifiers,
  buildStudentLookupIdentifiers,
  clearAllStudentCredentials,
  computeAuthLookupToken,
  findStudentCredentialByIdentifier,
  getStudentCredential,
  hashPassword,
  isActiveSessionConfirmed,
  listRegisteredStudents,
  normalizeCompactCode,
  removeStudentCredentialsMatching,
  saveStudentCredential,
  setActiveSessionConfirmed,
  setLastUsedStudentNumber,
  verifyPassword,
} from '../utils/studentAuth';
import {
  clearAllLocalStudentWorkspaces,
  clearLocalWorkspacesForStudents,
  EMPTY_HIDDEN_CATALOG,
  findLocalWorkspaceByIdentifier,
  findLocalWorkspaceByStudentNumber,
  getActiveLocalStudentUid,
  HiddenCatalogConfig,
  listAllLocalWorkspaces,
  loadCustomCoursePlansLocal,
  loadCustomUniversitiesLocal,
  loadHiddenCatalogLocal,
  loadLocalWorkspace,
  makeLocalStudentUid,
  saveCustomCoursePlansLocal,
  saveCustomUniversitiesLocal,
  saveHiddenCatalogLocal,
  saveLocalWorkspace,
  setActiveLocalStudentUid,
  StoredCoursePlan,
  StoredCoursePlanItem,
  synthesizeLocalUser,
} from '../utils/localStudentWorkspace';
import { BUILTIN_UNIVERSITIES, CURRICULUM_TEMPLATES, CurriculumTemplateCourse } from '../data/institutionsCatalog';
import {
  AcademicAlert,
  AcademicHistoryEntry,
  AcademicIndicators,
  AuditLogEntry,
  CatalogCourse,
  CatalogFaculty,
  CatalogUniversity,
  CourseDirectorProfile,
  CourseManagementData,
  CourseType,
  CurriculumCourse,
  EnrollmentSlipData,
  LecturerRecord,
  LevelPerformanceReport,
  ProofDocumentMeta,
  SemesterRecord,
  SemesterSubject,
  StudentProfile,
  StudyRegime,
  SubjectLecturerAssignment,
  SubjectResult,
  UploadedDocumentCategory,
  UploadedDocumentRecord,
  UserRole,
} from '../types/academic';
import {
  DEFAULT_ASSIGNMENTS,
  DEFAULT_COURSE_MANAGEMENT,
  DEFAULT_DIRECTOR_PROFILE,
  DEFAULT_LECTURERS,
  EMPTY_COURSE_MANAGEMENT,
  EMPTY_DIRECTOR_PROFILE,
  SYSTEM_ADMIN_PROFILE,
} from '../data/defaultDirectorData';
import { generateLevelPerformanceReport } from '../utils/directorReportsEngine';
import {
  RECURRENCE_DELAY_DAYS,
  addDaysToYMD,
  buildAcademicAlerts,
  calculateAcademicIndicators,
  computeSubjectGrades,
  findExamScheduleConflict,
  generateConflictFreeExamSchedule,
  getUnresolvedFailedSubjects,
  isBacklogSubjectAttempt,
  roundFinalGrade,
  sanitizeId,
  validateEadExamSchedule,
} from '../utils/academicEngine';
import { validateEnrollmentSlipAgainstLevel } from '../utils/enrollmentYearValidation';
import { evaluateEnrollmentSlipWorkload } from '../utils/enrollmentSlipActivation';
import { clearAllProofBlobsLocally, clearProofBlobsByPrefixes, saveArchivedFileLocally } from '../utils/fileStorage';

export interface AdminStudentSummary {
  uid: string;
  studentNumber: string;
  fullName: string;
  email: string;
  phone?: string;
  courseName: string;
  universityAcronym: string;
  currentSemester?: number;
  source: 'cloud' | 'local' | 'both';
  cloudUid?: string;
  localUids: string[];
  lastActivityAt?: string;
}

interface AcademicContextValue {
  authReady: boolean;
  user: User | null;
  isLocalSession: boolean;
  loadingData: boolean;
  profile: StudentProfile | null;
  curriculum: CurriculumCourse[];
  semesters: SemesterRecord[];
  subjects: SemesterSubject[];
  history: AcademicHistoryEntry[];
  auditLogs: AuditLogEntry[];
  uploadedDocuments: UploadedDocumentRecord[];
  universities: CatalogUniversity[];
  indicators: AcademicIndicators;
  alerts: AcademicAlert[];
  selectedSemesterNumber: number;
  setSelectedSemesterNumber: (num: number) => void;
  studentActiveMenu: string;
  setStudentActiveMenu: (menu: string) => void;
  newEnrollmentRequestId: number;
  requestNewEnrollment: (targetSemesterNumber?: number) => void;
  isCredentialsConfirmed: boolean;
  setIsCredentialsConfirmed: (val: boolean) => void;
  isRegisteringProfile: boolean;
  setIsRegisteringProfile: (val: boolean) => void;
  awaitingRegistrationConfirm: boolean;
  setAwaitingRegistrationConfirm: (val: boolean) => void;
  authError: string | null;
  clearAuthError: () => void;
  confirmCredentials: (studentNumber: string, password: string) => Promise<boolean>;
  loginWithStudentCredentials: (studentNumber: string, password: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  createUniversity: (
    name: string,
    acronym: string,
    options?: { provinceId?: string; districtId?: string; logoUrl?: string }
  ) => Promise<CatalogUniversity>;
  updateUniversityLogo: (universityId: string, logoUrl: string) => Promise<void>;
  deleteUniversity: (universityId: string) => Promise<void>;
  createFaculty: (universityId: string, name: string) => Promise<CatalogFaculty>;
  deleteFaculty: (universityId: string, facultyId: string) => Promise<void>;
  createCourse: (
    universityId: string,
    facultyId: string,
    data: { name: string; academicDegree: string; durationYears: number; totalSemesters: number; regime?: StudyRegime }
  ) => Promise<CatalogCourse>;
  deleteCourse: (universityId: string, facultyId: string, courseId: string) => Promise<void>;
  registerStudentProfile: (
    input: Omit<StudentProfile, 'uid' | 'currentSemester' | 'curriculumLoaded' | 'courseCompleted' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  createStudentAccountFromCover: (
    input: Omit<StudentProfile, 'uid' | 'currentSemester' | 'curriculumLoaded' | 'courseCompleted' | 'createdAt' | 'updatedAt'>,
    rawPassword: string
  ) => Promise<{ mode: 'firebase' | 'local'; uid: string }>;
  updateStudentProfile: (
    updates: Partial<
      Pick<
        StudentProfile,
        | 'fullName'
        | 'idDocumentNumber'
        | 'birthDate'
        | 'gender'
        | 'phone'
        | 'address'
        | 'photoUrl'
        | 'universityId'
        | 'universityName'
        | 'universityAcronym'
        | 'universityLogoUrl'
        | 'provinceId'
        | 'provinceName'
        | 'districtId'
        | 'districtName'
        | 'facultyId'
        | 'facultyName'
        | 'courseId'
        | 'courseName'
        | 'academicDegree'
        | 'courseDurationYears'
        | 'totalSemesters'
        | 'admissionYear'
        | 'studentNumber'
        | 'regime'
        | 'passwordHash'
      >
    >
  ) => Promise<void>;
  addCurriculumCourse: (course: {
    code: string;
    name: string;
    semesterNumber: number;
    credits: number;
    workloadHours: number;
    courseType: CourseType;
    prerequisites: string[];
  }) => Promise<void>;
  loadCurriculumTemplate: (templateKey: string) => Promise<void>;
  removeCurriculumCourse: (courseId: string) => Promise<void>;
  generateSemestersFromCurriculum: () => Promise<void>;
  submitSemesterEnrollment: (params: {
    semesterId: string;
    academicYear: string;
    startDate: string;
    endDate: string;
    enrollmentProof: ProofDocumentMeta;
    paymentProof: ProofDocumentMeta;
    enrollmentSlip?: EnrollmentSlipData | null;
  }) => Promise<void>;
  saveSemesterEnrollmentSlip: (
    semesterId: string,
    enrollmentSlip: EnrollmentSlipData,
    enrollmentProof?: ProofDocumentMeta | null
  ) => Promise<void>;
  validateSemester: (semesterId: string) => Promise<void>;
  rejectSemester: (semesterId: string, reason: string) => Promise<void>;
  updateSubjectLecturer: (
    subjectId: string,
    lecturerName: string,
    lecturerCategory: string,
    lecturerContact: string
  ) => Promise<void>;
  updateSubjectExamSchedule: (
    subjectId: string,
    examType: 'normal' | 'recurrence',
    date: string,
    time: string,
    room: string
  ) => Promise<void>;
  regenerateSemesterExams: (semesterId: string) => Promise<void>;
  generateAllExamsSchedule: () => Promise<{
    scheduledCount: number;
    backlogCount: number;
    levelCount: number;
  }>;
  updateSubjectAssessments: (
    subjectId: string,
    scores: {
      test1: number | null;
      test2: number | null;
      assignment: number | null;
      seminar: number | null;
      practice: number | null;
      manualFrequencyGrade: number | null;
      normalExamGrade: number | null;
      recurrenceExamGrade: number | null;
    }
  ) => Promise<void>;
  closeSemester: (semesterId: string) => Promise<void>;
  importGradesFromDeclaration: (params: {
    proofMeta: ProofDocumentMeta;
    detectedAcademicYear?: string;
    entries: Array<{
      curriculumCourse: CurriculumCourse;
      academicYear?: string;
      frequencyGrade: number | null;
      normalExamGrade: number | null;
      recurrenceExamGrade: number | null;
      examGrade: number | null;
      finalGrade: number | null;
      result: SubjectResult;
    }>;
  }) => Promise<{ updatedCount: number; skippedClosedCount: number; semestersActivated: number; touchedSemesters: number[] }>;
  importExamCalendar: (params: {
    proofMeta: ProofDocumentMeta;
    detectedAcademicYear?: string;
    entries: Array<{
      curriculumCourse: CurriculumCourse;
      examType: 'normal' | 'recurrence';
      examDate: string;
      examTime: string;
      examRoom: string;
      lecturerName: string;
      lecturerCategory: string;
      lecturerContact: string;
    }>;
  }) => Promise<{ updatedCount: number; skippedClosedCount: number; lecturersUpdated: number }>;
  recordUploadedDocument: (params: {
    category: UploadedDocumentCategory;
    proofMeta: ProofDocumentMeta;
    dataUrl: string;
    semesterNumber?: number;
    academicYear?: string;
    summary?: string;
  }) => Promise<UploadedDocumentRecord | null>;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  switchRole: (role: UserRole) => void;
  directorProfile: CourseDirectorProfile;
  updateDirectorProfile: (updates: Partial<CourseDirectorProfile>) => void;
  registeredDirectors: CourseDirectorProfile[];
  registerDirectorByAdmin: (director: Omit<CourseDirectorProfile, 'id'> & { id?: string }) => CourseDirectorProfile;
  deleteDirectorByAdmin: (id: string) => void;
  courseManagement: CourseManagementData;
  updateCourseManagement: (updates: Partial<CourseManagementData>) => void;
  lecturers: LecturerRecord[];
  addLecturer: (lecturer: Omit<LecturerRecord, 'id' | 'assignedCourseCodes'>) => Promise<LecturerRecord>;
  updateLecturer: (id: string, updates: Partial<LecturerRecord>) => Promise<void>;
  deleteLecturer: (id: string) => Promise<void>;
  subjectAssignments: SubjectLecturerAssignment[];
  assignLecturerToSubject: (params: {
    courseCode: string;
    courseName: string;
    semesterNumber: number;
    lecturerId: string;
    lecturerName: string;
    lecturerCategory: string;
    lecturerContact: string;
    turma?: string;
    assistantLecturerName?: string;
  }) => Promise<void>;
  loginAsDirector: (identifier: string, password?: string, courseId?: string) => Promise<boolean>;
  logoutDirector: () => void;
  isDirectorAuthenticated: boolean;
  isAdminAuthenticated: boolean;
  loginAsAdmin: (identifier: string, password: string) => boolean;
  logoutAdmin: () => void;
  customCoursePlans: Record<string, StoredCoursePlan>;
  saveCourseCurriculumPlan: (
    courseKey: string,
    courseName: string,
    courses: StoredCoursePlanItem[],
    options?: { universityAcronym?: string; sourceFileName?: string }
  ) => void;
  deleteCourseCurriculumPlan: (courseKey: string, courseName?: string) => Promise<void>;
  isCurriculumPlanDisabled: (courseId?: string, courseName?: string) => boolean;
  getCourseCurriculumPlan: (courseId?: string, courseName?: string) => StoredCoursePlan | null;
  getLevelPerformanceReport: (level: number) => LevelPerformanceReport;
  dbConnected: boolean;
  dbSyncing: boolean;
  isSystemOwnerConnected: boolean;
  syncAllDataToFirestore: () => Promise<{ syncedCount: number }>;
  listAllStudentsForAdmin: () => Promise<{
    students: AdminStudentSummary[];
    firestoreConnected: boolean;
    cloudError?: string;
  }>;
  deleteSelectedStudents: (targets: AdminStudentSummary[]) => Promise<{
    firestoreDeleted: number;
    localCleared: number;
    firestoreConnected: boolean;
    deletedStudentsCount: number;
  }>;
  clearAllTestDataFromSystem: () => Promise<{
    firestoreDeleted: number;
    localCleared: number;
    firestoreConnected: boolean;
  }>;
}

const TEST_DATA_CLEARED_FLAG = 'sigpa_test_data_cleared_v1';
let legacyTestCleanupRanThisBoot = false;

function runOneTimeTestDataCleanup(): void {
  if (legacyTestCleanupRanThisBoot) return;
  legacyTestCleanupRanThisBoot = true;
  try {
    if (localStorage.getItem(TEST_DATA_CLEARED_FLAG) === 'true') return;
    // Clear all legacy test/demo local data once while preserving Admin session and Memória Descritiva
    clearAllStudentCredentials();
    clearAllLocalStudentWorkspaces();
    void clearAllProofBlobsLocally();
    const keysToWipe = [
      'academic_lecturers_v1',
      'academic_subject_assignments_v1',
      'academic_course_management_v1',
      'academic_director_profile_v1',
      'academic_registered_directors_v1',
      'academic_director_authenticated_v1',
      'sigpa_custom_universities_v1',
      'sigpa_custom_course_plans_v1',
    ];
    keysToWipe.forEach((key) => localStorage.removeItem(key));
    if (localStorage.getItem('academic_user_role_v1') !== 'admin') {
      localStorage.removeItem('academic_user_role_v1');
    }
    localStorage.setItem(TEST_DATA_CLEARED_FLAG, 'true');
  } catch {
    // ignore storage errors
  }
}

const AcademicContext = createContext<AcademicContextValue | null>(null);

export function AcademicProvider({ children }: { children: React.ReactNode }) {
  runOneTimeTestDataCleanup();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [localStudentUid, setLocalStudentUid] = useState<string | null>(() => getActiveLocalStudentUid());
  const [loadingData, setLoadingData] = useState(true);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [curriculum, setCurriculum] = useState<CurriculumCourse[]>([]);
  const [semesters, setSemesters] = useState<SemesterRecord[]>([]);
  const [subjects, setSubjects] = useState<SemesterSubject[]>([]);
  const [history, setHistory] = useState<AcademicHistoryEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [uploadedDocuments, setUploadedDocuments] = useState<UploadedDocumentRecord[]>([]);
  const [customUniversities, setCustomUniversities] = useState<CatalogUniversity[]>(() =>
    loadCustomUniversitiesLocal()
  );
  const [selectedSemesterNumber, setSelectedSemesterNumber] = useState<number>(1);
  const [studentActiveMenu, setStudentActiveMenu] = useState<string>('portal');
  const [newEnrollmentRequestId, setNewEnrollmentRequestId] = useState<number>(0);
  const requestNewEnrollment = useCallback((targetSemesterNumber?: number) => {
    if (typeof targetSemesterNumber === 'number' && targetSemesterNumber > 0) {
      setSelectedSemesterNumber(targetSemesterNumber);
    }
    setNewEnrollmentRequestId((prev) => prev + 1);
  }, []);
  const [isCredentialsConfirmed, setIsCredentialsConfirmed] = useState<boolean>(() => isActiveSessionConfirmed());
  const [isRegisteringProfile, setIsRegisteringProfile] = useState<boolean>(false);
  const [awaitingRegistrationConfirm, setAwaitingRegistrationConfirm] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingLoginRef = useRef<{ code: string; password: string } | null>(null);

  const isLocalSession = !firebaseUser && Boolean(localStudentUid);
  const user: User | null = useMemo(() => {
    if (firebaseUser) return firebaseUser;
    if (localStudentUid) {
      return synthesizeLocalUser(
        localStudentUid,
        profile?.email || '',
        profile?.fullName || ''
      );
    }
    return null;
  }, [firebaseUser, localStudentUid, profile?.email, profile?.fullName]);

  const ROLE_STORAGE_KEY = 'academic_user_role_v1';
  const LECTURERS_STORAGE_KEY = 'academic_lecturers_v1';
  const ASSIGNMENTS_STORAGE_KEY = 'academic_subject_assignments_v1';
  const COURSE_MGMT_STORAGE_KEY = 'academic_course_management_v1';
  const DIRECTOR_PROFILE_STORAGE_KEY = 'academic_director_profile_v1';
  const REGISTERED_DIRECTORS_STORAGE_KEY = 'academic_registered_directors_v1';

  const DIRECTOR_AUTH_KEY = 'academic_director_authenticated_v1';
  const ADMIN_AUTH_KEY = 'academic_admin_authenticated_v1';

  const [currentRole, setCurrentRole] = useState<UserRole>(() => {
    try {
      const saved = localStorage.getItem(ROLE_STORAGE_KEY);
      if (saved === 'director' || saved === 'admin') return saved;
      return 'student';
    } catch {
      return 'student';
    }
  });

  const [isDirectorAuthenticated, setIsDirectorAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DIRECTOR_AUTH_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ADMIN_AUTH_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [customCoursePlans, setCustomCoursePlans] = useState<Record<string, StoredCoursePlan>>(() =>
    loadCustomCoursePlansLocal()
  );

  const [hiddenCatalog, setHiddenCatalog] = useState<HiddenCatalogConfig>(() =>
    loadHiddenCatalogLocal()
  );
  const hiddenCatalogRef = useRef<HiddenCatalogConfig>(hiddenCatalog);
  hiddenCatalogRef.current = hiddenCatalog;

  const [registeredDirectors, setRegisteredDirectors] = useState<CourseDirectorProfile[]>(() => {
    try {
      const saved = localStorage.getItem(REGISTERED_DIRECTORS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (d: Partial<CourseDirectorProfile>) =>
              Boolean(d && (d.fullName?.trim() || d.nuit?.trim()))
          );
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const [directorProfile, setDirectorProfile] = useState<CourseDirectorProfile>(() => {
    try {
      const saved = localStorage.getItem(DIRECTOR_PROFILE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<CourseDirectorProfile>;
        return {
          ...EMPTY_DIRECTOR_PROFILE,
          ...parsed,
          nuit: parsed.nuit || DEFAULT_DIRECTOR_PROFILE.nuit,
        };
      }
      return EMPTY_DIRECTOR_PROFILE;
    } catch {
      return EMPTY_DIRECTOR_PROFILE;
    }
  });

  const [courseManagement, setCourseManagement] = useState<CourseManagementData>(() => {
    try {
      const saved = localStorage.getItem(COURSE_MGMT_STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_COURSE_MANAGEMENT;
    } catch {
      return DEFAULT_COURSE_MANAGEMENT;
    }
  });

  const [lecturers, setLecturers] = useState<LecturerRecord[]>(() => {
    try {
      const saved = localStorage.getItem(LECTURERS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_LECTURERS;
    } catch {
      return DEFAULT_LECTURERS;
    }
  });

  const [subjectAssignments, setSubjectAssignments] = useState<SubjectLecturerAssignment[]>(() => {
    try {
      const saved = localStorage.getItem(ASSIGNMENTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
      return DEFAULT_ASSIGNMENTS;
    } catch {
      return DEFAULT_ASSIGNMENTS;
    }
  });

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const [dbSyncing, setDbSyncing] = useState(false);
  const dbConnected = Boolean(firebaseUser);

  const maskEmailForHint = useCallback((emailValue: string): string => {
    const parts = (emailValue || '').trim().split('@');
    if (parts.length !== 2) return emailValue;
    const localPart = parts[0];
    const domain = parts[1];
    const masked =
      localPart.length <= 2
        ? `${localPart[0] || '*'}*`
        : `${localPart[0]}•••${localPart[localPart.length - 1]}`;
    return `${masked}@${domain}`;
  }, []);

  const reconcileLocalRegistryFromWorkspaces = useCallback(() => {
    const workspaces = listAllLocalWorkspaces();
    for (const item of workspaces) {
      const p = item.workspace.profile;
      if (!p || !p.studentNumber) continue;
      const normCode = p.studentNumber.trim().toUpperCase();
      if (!normCode) continue;
      saveStudentCredential({
        studentNumber: normCode,
        passwordHash: p.passwordHash || '',
        fullName: p.fullName || '',
        email: p.email || '',
        phone: p.phone || '',
        idDocumentNumber: p.idDocumentNumber || '',
        uid: p.uid || item.uid,
        courseName: p.courseName || '',
        universityAcronym: p.universityAcronym || '',
        lastLoginAt: item.workspace.updatedAt || new Date().toISOString(),
      });
    }
  }, []);

  const publishStudentAuthIndex = useCallback(
    async (
      ownerUid: string,
      student: {
        studentNumber: string;
        email: string;
        phone?: string;
        idDocumentNumber?: string;
        courseName?: string;
        universityAcronym?: string;
      },
      rawPassword: string,
      authProvider: 'password' | 'google'
    ) => {
      if (!ownerUid || !rawPassword || !student.email || !student.email.includes('@')) return;
      const cleanCode = (student.studentNumber || '').trim().toUpperCase().slice(0, 40);
      if (cleanCode.length < 2) return;
      const lookupKeys = buildStudentLookupIdentifiers(student);
      await Promise.all(
        lookupKeys.map(async (key) => {
          try {
            const tokenId = await computeAuthLookupToken(key, rawPassword);
            await setDoc(doc(db, 'studentAuthIndex', tokenId), {
              ownerUid,
              studentNumber: cleanCode,
              loginEmail: student.email.trim().toLowerCase().slice(0, 150),
              authProvider,
              courseName: (student.courseName || '').trim().slice(0, 180),
              universityAcronym: (student.universityAcronym || '').trim().slice(0, 24),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-blocking best-effort cross-device index write
          }
        })
      );
    },
    []
  );

  useEffect(() => {
    reconcileLocalRegistryFromWorkspaces();
  }, [reconcileLocalRegistryFromWorkspaces]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        setLocalStudentUid(null);
        setActiveLocalStudentUid(null);
      } else {
        const activeLocalUid = getActiveLocalStudentUid();
        const localWs = activeLocalUid ? loadLocalWorkspace(activeLocalUid) : null;
        if (activeLocalUid && localWs?.profile) {
          setLocalStudentUid(activeLocalUid);
          setProfile(localWs.profile);
          setCurriculum(localWs.curriculum);
          setSemesters(localWs.semesters);
          setSubjects(localWs.subjects);
          setHistory(localWs.history);
          setAuditLogs(localWs.auditLogs);
          setUploadedDocuments(localWs.uploadedDocuments);
          setSelectedSemesterNumber((prev) =>
            prev === 1 && localWs.profile && localWs.profile.currentSemester > 1
              ? localWs.profile.currentSemester
              : prev
          );
          setLoadingData(false);
        } else {
          setLocalStudentUid(null);
          setActiveLocalStudentUid(null);
          setProfile(null);
          setCurriculum([]);
          setSemesters([]);
          setSubjects([]);
          setHistory([]);
          setAuditLogs([]);
          setUploadedDocuments([]);
          setLoadingData(false);
          setIsCredentialsConfirmed(false);
          setIsRegisteringProfile(false);
          setAwaitingRegistrationConfirm(false);
          setActiveSessionConfirmed(false);
        }
      }
    });
    return unsub;
  }, []);

  // Persist local workspace automatically whenever local OR Firebase session state is loaded
  useEffect(() => {
    if (!profile) return;
    if (isLocalSession && localStudentUid) {
      saveLocalWorkspace(localStudentUid, {
        profile,
        curriculum,
        semesters,
        subjects,
        history,
        auditLogs,
        uploadedDocuments,
      });
      return;
    }
    if (firebaseUser && !loadingData) {
      saveLocalWorkspace(firebaseUser.uid, {
        profile,
        curriculum,
        semesters,
        subjects,
        history,
        auditLogs,
        uploadedDocuments,
      });
    }
  }, [
    isLocalSession,
    localStudentUid,
    firebaseUser,
    loadingData,
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    auditLogs,
    uploadedDocuments,
  ]);

  const persistHiddenCatalogToDb = useCallback(async (cfg: HiddenCatalogConfig, ownerUid: string) => {
    await setDoc(doc(db, 'systemCatalogConfig', 'hidden_catalog'), {
      configId: 'hidden_catalog',
      hiddenUniversityIds: cfg.universityIds.slice(0, 200),
      hiddenFacultyIds: cfg.facultyIds.slice(0, 500),
      hiddenCourseIds: cfg.courseIds.slice(0, 1000),
      disabledCurriculumCourseKeys: cfg.disabledCurriculumKeys.slice(0, 1000),
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    });
  }, []);

  const loadCustomCatalog = useCallback(async () => {
    const localUnivs = loadCustomUniversitiesLocal();
    try {
      const [univSnap, hiddenSnap] = await Promise.all([
        getDocs(query(collection(db, 'universities'), where('isActive', '==', true), limit(100))),
        getDoc(doc(db, 'systemCatalogConfig', 'hidden_catalog')).catch(() => null),
      ]);

      if (hiddenSnap && hiddenSnap.exists()) {
        const hData = hiddenSnap.data();
        const cloudHidden: HiddenCatalogConfig = {
          universityIds: Array.isArray(hData.hiddenUniversityIds) ? hData.hiddenUniversityIds.map(String) : [],
          facultyIds: Array.isArray(hData.hiddenFacultyIds) ? hData.hiddenFacultyIds.map(String) : [],
          courseIds: Array.isArray(hData.hiddenCourseIds) ? hData.hiddenCourseIds.map(String) : [],
          disabledCurriculumKeys: Array.isArray(hData.disabledCurriculumCourseKeys)
            ? hData.disabledCurriculumCourseKeys.map(String)
            : [],
        };
        hiddenCatalogRef.current = cloudHidden;
        setHiddenCatalog(cloudHidden);
        saveHiddenCatalogLocal(cloudHidden);
      }

      const univList: CatalogUniversity[] = [];
      for (const uDoc of univSnap.docs) {
        const uData = uDoc.data();
        const facSnap = await getDocs(
          query(
            collection(db, 'universities', uDoc.id, 'faculties'),
            where('isActive', '==', true),
            limit(100)
          )
        );
        const faculties: CatalogFaculty[] = [];
        for (const fDoc of facSnap.docs) {
          const fData = fDoc.data();
          const crsSnap = await getDocs(
            query(
              collection(db, 'universities', uDoc.id, 'faculties', fDoc.id, 'courses'),
              where('isActive', '==', true),
              limit(100)
            )
          );
          const courses: CatalogCourse[] = crsSnap.docs.map((cDoc) => {
            const cData = cDoc.data();
            return {
              id: cDoc.id,
              universityId: uDoc.id,
              facultyId: fDoc.id,
              name: cData.name,
              academicDegree: cData.academicDegree,
              durationYears: cData.durationYears,
              totalSemesters: cData.totalSemesters,
              regime: cData.regime,
              isCustom: true,
            };
          });
          faculties.push({
            id: fDoc.id,
            universityId: uDoc.id,
            name: fData.name,
            courses,
            isCustom: true,
          });
        }
        univList.push({
          id: uDoc.id,
          name: uData.name,
          acronym: uData.acronym,
          logoUrl: typeof uData.logoUrl === 'string' ? uData.logoUrl : undefined,
          provinceId: uData.provinceId,
          districtId: uData.districtId,
          faculties,
          isCustom: true,
        });
      }
      const merged = [...univList];
      for (const lu of localUnivs) {
        if (!merged.some((m) => m.id === lu.id)) {
          merged.push(lu);
        }
      }
      setCustomUniversities(merged);
    } catch (err) {
      console.warn('Universities catalog read issue:', err);
      setCustomUniversities(localUnivs);
    }
  }, []);

  const loadCurriculumPlansFromFirestore = useCallback(async () => {
    try {
      const snap = await getDocs(
        query(collection(db, 'curriculumPlans'), where('isActive', '==', true), limit(100))
      );
      if (snap.empty) return;
      const fromDb: Record<string, StoredCoursePlan> = {};
      snap.forEach((d) => {
        const data = d.data();
        const key = sanitizeId(String(data.courseKey || d.id));
        if (!key) return;
        fromDb[key] = {
          courseKey: key,
          courseName: String(data.courseName || ''),
          universityAcronym: data.universityAcronym ? String(data.universityAcronym) : undefined,
          sourceFileName: data.sourceFileName ? String(data.sourceFileName) : undefined,
          updatedAt:
            (data.updatedAt as { toDate?: () => Date } | undefined)?.toDate?.().toISOString() ||
            new Date().toISOString(),
          courses: Array.isArray(data.courses) ? (data.courses as StoredCoursePlanItem[]) : [],
        };
      });
      setCustomCoursePlans((prev) => {
        const merged = { ...prev, ...fromDb };
        saveCustomCoursePlansLocal(merged);
        return merged;
      });
    } catch (err) {
      console.warn('Curriculum plans read issue:', err);
    }
  }, []);

  const persistCurriculumPlanToDb = useCallback(
    async (entry: StoredCoursePlan, ownerUid: string) => {
      const safeKey = sanitizeId(entry.courseKey || entry.courseName) || 'custom_course';
      const payload: Record<string, unknown> = {
        courseKey: safeKey,
        courseName: (entry.courseName || 'Curso').trim().slice(0, 180),
        courses: (entry.courses || []).slice(0, 120),
        isActive: true,
        createdBy: ownerUid,
        updatedAt: serverTimestamp(),
      };
      if (entry.universityAcronym) {
        payload.universityAcronym = String(entry.universityAcronym).trim().slice(0, 24);
      }
      if (entry.sourceFileName) {
        payload.sourceFileName = String(entry.sourceFileName).trim().slice(0, 180);
      }
      await setDoc(doc(db, 'curriculumPlans', safeKey), payload);
    },
    []
  );

  const persistDirectorToDb = useCallback(
    async (director: CourseDirectorProfile, ownerUid: string) => {
      const safeId = sanitizeId(director.id || `dir_${director.nuit || Date.now()}`);
      const payload: Record<string, unknown> = {
        id: safeId,
        fullName: (director.fullName || 'Diretor de Curso').trim().slice(0, 160),
        nuit: (director.nuit || '').replace(/\s+/g, '').slice(0, 30),
        email: (director.email || '').trim().slice(0, 150),
        createdBy: ownerUid,
        updatedAt: serverTimestamp(),
      };
      if (director.title) payload.title = director.title.trim().slice(0, 100);
      if (director.phone) payload.phone = director.phone.trim().slice(0, 40);
      if (director.department) payload.department = director.department.trim().slice(0, 160);
      if (director.universityId) payload.universityId = sanitizeId(director.universityId);
      if (director.universityName) payload.universityName = director.universityName.trim().slice(0, 180);
      if (director.universityAcronym) payload.universityAcronym = director.universityAcronym.trim().slice(0, 24);
      if (director.facultyId) payload.facultyId = sanitizeId(director.facultyId);
      if (director.facultyName) payload.facultyName = director.facultyName.trim().slice(0, 180);
      if (director.courseId) payload.courseId = sanitizeId(director.courseId);
      if (director.courseName) payload.courseName = director.courseName.trim().slice(0, 180);
      if (director.academicDegree) payload.academicDegree = director.academicDegree.trim().slice(0, 60);
      await setDoc(doc(db, 'directors', safeId), payload);
    },
    []
  );

  const persistLecturerToDb = useCallback(
    async (lecturer: LecturerRecord, ownerUid: string) => {
      const safeId = sanitizeId(lecturer.id || `lec_${Date.now()}`);
      const payload: Record<string, unknown> = {
        id: safeId,
        fullName: (lecturer.fullName || 'Docente').trim().slice(0, 160),
        createdBy: ownerUid,
        updatedAt: serverTimestamp(),
      };
      if (lecturer.nuit) payload.nuit = lecturer.nuit.trim().slice(0, 30);
      if (lecturer.academicTitle) payload.academicTitle = lecturer.academicTitle.trim().slice(0, 80);
      if (lecturer.category) payload.category = lecturer.category.trim().slice(0, 80);
      if (lecturer.email) payload.email = lecturer.email.trim().slice(0, 150);
      if (lecturer.phone) payload.phone = lecturer.phone.trim().slice(0, 40);
      if (lecturer.department) payload.department = lecturer.department.trim().slice(0, 160);
      if (Array.isArray(lecturer.assignedCourseCodes)) {
        payload.assignedCourseCodes = lecturer.assignedCourseCodes.slice(0, 50);
      }
      await setDoc(doc(db, 'lecturers', safeId), payload);
    },
    []
  );

  const persistAssignmentToDb = useCallback(
    async (assignment: SubjectLecturerAssignment, ownerUid: string) => {
      const safeId = sanitizeId(assignment.id || `asg_${assignment.courseCode}`);
      const payload: Record<string, unknown> = {
        id: safeId,
        courseCode: (assignment.courseCode || 'DISC').trim().toUpperCase().slice(0, 40),
        courseName: (assignment.courseName || 'Disciplina').trim().slice(0, 180),
        semesterNumber: Math.min(20, Math.max(1, Math.round(Number(assignment.semesterNumber) || 1))),
        primaryLecturerName: (assignment.primaryLecturerName || 'Docente').trim().slice(0, 160),
        createdBy: ownerUid,
        updatedAt: serverTimestamp(),
      };
      if (assignment.academicYear) payload.academicYear = assignment.academicYear.trim().slice(0, 30);
      if (assignment.turma) payload.turma = assignment.turma.trim().slice(0, 60);
      if (assignment.primaryLecturerId) payload.primaryLecturerId = sanitizeId(assignment.primaryLecturerId);
      if (assignment.primaryLecturerCategory) payload.primaryLecturerCategory = assignment.primaryLecturerCategory.trim().slice(0, 80);
      if (assignment.primaryLecturerContact) payload.primaryLecturerContact = assignment.primaryLecturerContact.trim().slice(0, 120);
      if (assignment.assistantLecturerName) payload.assistantLecturerName = assignment.assistantLecturerName.trim().slice(0, 160);
      if (typeof assignment.isLockedByDirector === 'boolean') payload.isLockedByDirector = assignment.isLockedByDirector;
      if (assignment.assignedByDirector) payload.assignedByDirector = assignment.assignedByDirector.trim().slice(0, 160);
      await setDoc(doc(db, 'subjectAssignments', safeId), payload);
    },
    []
  );

  const persistCourseSettingsToDb = useCallback(
    async (settings: CourseManagementData, ownerUid: string) => {
      const safeCourseId = sanitizeId(settings.courseId || settings.courseName || 'default_course');
      const payload: Record<string, unknown> = {
        courseId: safeCourseId,
        createdBy: ownerUid,
        updatedAt: serverTimestamp(),
      };
      if (settings.courseName) payload.courseName = settings.courseName.trim().slice(0, 180);
      if (settings.degree) payload.degree = settings.degree.trim().slice(0, 80);
      if (settings.universityName) payload.universityName = settings.universityName.trim().slice(0, 180);
      if (settings.universityAcronym) payload.universityAcronym = settings.universityAcronym.trim().slice(0, 24);
      if (settings.facultyName) payload.facultyName = settings.facultyName.trim().slice(0, 180);
      if (settings.directorName) payload.directorName = settings.directorName.trim().slice(0, 160);
      if (settings.directorTitle) payload.directorTitle = settings.directorTitle.trim().slice(0, 100);
      if (settings.directorEmail) payload.directorEmail = settings.directorEmail.trim().slice(0, 150);
      if (settings.directorPhone) payload.directorPhone = settings.directorPhone.trim().slice(0, 40);
      if (settings.academicCalendarYear) payload.academicCalendarYear = settings.academicCalendarYear.trim().slice(0, 30);
      await setDoc(doc(db, 'courseSettings', safeCourseId), payload);
    },
    []
  );

  const loadInstitutionalDataFromFirestore = useCallback(async (ownerUid: string) => {
    const isAdminEmail =
      auth.currentUser?.emailVerified &&
      auth.currentUser?.email?.toLowerCase() === 'slaitertripas@gmail.com';
    try {
      const dirQ = isAdminEmail
        ? query(collection(db, 'directors'), limit(100))
        : query(collection(db, 'directors'), where('createdBy', '==', ownerUid), limit(100));
      const dirSnap = await getDocs(dirQ);
      if (!dirSnap.empty) {
        const dbDirs: CourseDirectorProfile[] = dirSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fullName: String(data.fullName || ''),
            title: String(data.title || 'Diretor de Curso'),
            nuit: String(data.nuit || ''),
            email: String(data.email || ''),
            phone: String(data.phone || ''),
            department: String(data.department || ''),
            universityId: data.universityId ? String(data.universityId) : '',
            universityName: data.universityName ? String(data.universityName) : '',
            universityAcronym: data.universityAcronym ? String(data.universityAcronym) : '',
            facultyId: data.facultyId ? String(data.facultyId) : '',
            facultyName: data.facultyName ? String(data.facultyName) : '',
            courseId: data.courseId ? String(data.courseId) : '',
            courseName: data.courseName ? String(data.courseName) : '',
            academicDegree: data.academicDegree ? String(data.academicDegree) : '',
          };
        });
        setRegisteredDirectors((prev) => {
          const merged = [...dbDirs];
          for (const localDir of prev) {
            if (!merged.some((d) => d.id === localDir.id || (localDir.nuit && d.nuit === localDir.nuit))) {
              merged.push(localDir);
            }
          }
          try {
            localStorage.setItem(REGISTERED_DIRECTORS_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      }
    } catch (err) {
      console.warn('Directors read issue:', err);
    }

    try {
      const lecQ = isAdminEmail
        ? query(collection(db, 'lecturers'), limit(150))
        : query(collection(db, 'lecturers'), where('createdBy', '==', ownerUid), limit(150));
      const lecSnap = await getDocs(lecQ);
      if (!lecSnap.empty) {
        const dbLecs: LecturerRecord[] = lecSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fullName: String(data.fullName || ''),
            nuit: String(data.nuit || ''),
            academicTitle: (data.academicTitle ? String(data.academicTitle) : 'Mestre') as LecturerRecord['academicTitle'],
            category: (data.category ? String(data.category) : 'Assistente') as LecturerRecord['category'],
            email: String(data.email || ''),
            phone: String(data.phone || ''),
            department: String(data.department || ''),
            specialtyArea: String(data.specialtyArea || data.department || ''),
            assignedCourseCodes: Array.isArray(data.assignedCourseCodes) ? (data.assignedCourseCodes as string[]) : [],
            status: 'Ativo',
          };
        });
        setLecturers((prev) => {
          const merged = [...dbLecs];
          for (const localLec of prev) {
            if (!merged.some((l) => l.id === localLec.id)) merged.push(localLec);
          }
          try {
            localStorage.setItem(LECTURERS_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      }
    } catch (err) {
      console.warn('Lecturers read issue:', err);
    }

    try {
      const asgQ = isAdminEmail
        ? query(collection(db, 'subjectAssignments'), limit(200))
        : query(collection(db, 'subjectAssignments'), where('createdBy', '==', ownerUid), limit(200));
      const asgSnap = await getDocs(asgQ);
      if (!asgSnap.empty) {
        const dbAsgs: SubjectLecturerAssignment[] = asgSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            courseCode: String(data.courseCode || ''),
            courseName: String(data.courseName || ''),
            semesterNumber: Number(data.semesterNumber || 1),
            academicYear: String(data.academicYear || '2025'),
            turma: String(data.turma || 'Turma A'),
            primaryLecturerId: String(data.primaryLecturerId || ''),
            primaryLecturerName: String(data.primaryLecturerName || ''),
            primaryLecturerCategory: String(data.primaryLecturerCategory || ''),
            primaryLecturerContact: String(data.primaryLecturerContact || ''),
            assistantLecturerName: data.assistantLecturerName ? String(data.assistantLecturerName) : undefined,
            isLockedByDirector: Boolean(data.isLockedByDirector),
            assignedAt: new Date().toISOString(),
            assignedByDirector: String(data.assignedByDirector || ''),
          };
        });
        setSubjectAssignments((prev) => {
          const merged = [...dbAsgs];
          for (const localAsg of prev) {
            if (!merged.some((a) => a.courseCode.toUpperCase() === localAsg.courseCode.toUpperCase())) {
              merged.push(localAsg);
            }
          }
          try {
            localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      }
    } catch (err) {
      console.warn('Subject assignments read issue:', err);
    }

    try {
      const setQ = isAdminEmail
        ? query(collection(db, 'courseSettings'), limit(50))
        : query(collection(db, 'courseSettings'), where('createdBy', '==', ownerUid), limit(50));
      const setSnap = await getDocs(setQ);
      if (!setSnap.empty) {
        const d = setSnap.docs[0].data();
        setCourseManagement((prev) => {
          const next: CourseManagementData = {
            ...prev,
            courseId: d.courseId ? String(d.courseId) : prev.courseId,
            courseName: d.courseName ? String(d.courseName) : prev.courseName,
            degree: d.degree ? String(d.degree) : prev.degree,
            universityName: d.universityName ? String(d.universityName) : prev.universityName,
            universityAcronym: d.universityAcronym ? String(d.universityAcronym) : prev.universityAcronym,
            facultyName: d.facultyName ? String(d.facultyName) : prev.facultyName,
            directorName: d.directorName ? String(d.directorName) : prev.directorName,
            directorTitle: d.directorTitle ? String(d.directorTitle) : prev.directorTitle,
            directorEmail: d.directorEmail ? String(d.directorEmail) : prev.directorEmail,
            directorPhone: d.directorPhone ? String(d.directorPhone) : prev.directorPhone,
            academicCalendarYear: d.academicCalendarYear ? String(d.academicCalendarYear) : prev.academicCalendarYear,
          };
          try {
            localStorage.setItem(COURSE_MGMT_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    } catch (err) {
      console.warn('Course settings read issue:', err);
    }
  }, []);

  const syncAllDataToFirestore = useCallback(async (): Promise<{ syncedCount: number }> => {
    const fbUser = auth.currentUser;
    if (!fbUser) return { syncedCount: 0 };
    const uid = fbUser.uid;
    setDbSyncing(true);
    let syncedCount = 0;
    try {
      // 1. Custom universities / faculties / courses
      const localUnivs = loadCustomUniversitiesLocal();
      for (const u of localUnivs) {
        try {
          const uRef = doc(db, 'universities', sanitizeId(u.id));
          const uSnap = await getDoc(uRef);
          if (!uSnap.exists()) {
            const uData: Record<string, unknown> = {
              name: u.name.trim().slice(0, 180),
              acronym: u.acronym.trim().toUpperCase().slice(0, 24),
              isActive: true,
              createdBy: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (u.provinceId) uData.provinceId = u.provinceId.slice(0, 80);
            if (u.districtId) uData.districtId = u.districtId.slice(0, 80);
            if (u.logoUrl) uData.logoUrl = u.logoUrl.slice(0, 120000);
            await setDoc(uRef, uData);
            syncedCount++;
          }
          for (const f of u.faculties || []) {
            const fRef = doc(db, 'universities', sanitizeId(u.id), 'faculties', sanitizeId(f.id));
            const fSnap = await getDoc(fRef);
            if (!fSnap.exists()) {
              await setDoc(fRef, {
                universityId: sanitizeId(u.id),
                name: f.name.trim().slice(0, 180),
                isActive: true,
                createdBy: uid,
                createdAt: serverTimestamp(),
              });
              syncedCount++;
            }
            for (const c of f.courses || []) {
              const cRef = doc(
                db,
                'universities',
                sanitizeId(u.id),
                'faculties',
                sanitizeId(f.id),
                'courses',
                sanitizeId(c.id)
              );
              const cSnap = await getDoc(cRef);
              if (!cSnap.exists()) {
                await setDoc(cRef, {
                  universityId: sanitizeId(u.id),
                  facultyId: sanitizeId(f.id),
                  name: c.name.trim().slice(0, 180),
                  academicDegree: (c.academicDegree || 'Licenciatura').slice(0, 60),
                  durationYears: Math.min(10, Math.max(1, Math.round(Number(c.durationYears) || 4))),
                  totalSemesters: Math.min(20, Math.max(1, Math.round(Number(c.totalSemesters) || 8))),
                  isActive: true,
                  createdBy: uid,
                  createdAt: serverTimestamp(),
                });
                syncedCount++;
              }
            }
          }
        } catch {
          // continue migrating remaining docs
        }
      }

      // 2. Curriculum plans
      const plans = loadCustomCoursePlansLocal();
      for (const plan of Object.values(plans)) {
        try {
          await persistCurriculumPlanToDb(plan, uid);
          syncedCount++;
        } catch {
          // ignore individual failure
        }
      }

      // 3. Directors
      for (const d of registeredDirectors) {
        try {
          await persistDirectorToDb(d, uid);
          syncedCount++;
        } catch {
          // ignore
        }
      }

      // 4. Lecturers
      for (const l of lecturers) {
        try {
          await persistLecturerToDb(l, uid);
          syncedCount++;
        } catch {
          // ignore
        }
      }

      // 5. Subject assignments
      for (const a of subjectAssignments) {
        try {
          await persistAssignmentToDb(a, uid);
          syncedCount++;
        } catch {
          // ignore
        }
      }

      // 6. Course settings
      try {
        await persistCourseSettingsToDb(courseManagement, uid);
        syncedCount++;
      } catch {
        // ignore
      }

      // 7. Hidden catalog config (if owner connected)
      const currentHidden = hiddenCatalogRef.current;
      if (
        fbUser.email?.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase() &&
        (currentHidden.universityIds.length > 0 ||
          currentHidden.facultyIds.length > 0 ||
          currentHidden.courseIds.length > 0 ||
          currentHidden.disabledCurriculumKeys.length > 0)
      ) {
        try {
          await persistHiddenCatalogToDb(currentHidden, uid);
          syncedCount++;
        } catch {
          // ignore
        }
      }

      await loadCustomCatalog();
      await loadCurriculumPlansFromFirestore();
      await loadInstitutionalDataFromFirestore(uid);
      return { syncedCount };
    } finally {
      setDbSyncing(false);
    }
  }, [
    registeredDirectors,
    lecturers,
    subjectAssignments,
    courseManagement,
    persistCurriculumPlanToDb,
    persistDirectorToDb,
    persistLecturerToDb,
    persistAssignmentToDb,
    persistCourseSettingsToDb,
    persistHiddenCatalogToDb,
    loadCustomCatalog,
    loadCurriculumPlansFromFirestore,
    loadInstitutionalDataFromFirestore,
  ]);

  const isSystemOwnerConnected = useMemo(
    () =>
      Boolean(
        firebaseUser?.email &&
          firebaseUser.email.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
      ),
    [firebaseUser]
  );

  const listAllStudentsForAdmin = useCallback(async (): Promise<{
    students: AdminStudentSummary[];
    firestoreConnected: boolean;
    cloudError?: string;
  }> => {
    if (!isAdminAuthenticated) {
      return { students: [], firestoreConnected: false, cloudError: 'Apenas o Administrador pode listar estudantes.' };
    }

    const byKey = new Map<string, AdminStudentSummary>();
    const makeMergeKey = (studentNumber: string, email: string, uid: string): string => {
      const compactCode = normalizeCompactCode(studentNumber || '');
      if (compactCode.length >= 2) return `code:${compactCode}`;
      const cleanEmail = (email || '').trim().toLowerCase();
      if (cleanEmail.includes('@')) return `email:${cleanEmail}`;
      return `uid:${uid}`;
    };

    const mergeLocalStudent = (item: {
      uid: string;
      studentNumber: string;
      fullName: string;
      email: string;
      phone?: string;
      courseName: string;
      universityAcronym: string;
      currentSemester?: number;
      lastActivityAt?: string;
    }) => {
      const key = makeMergeKey(item.studentNumber, item.email, item.uid);
      const existing = byKey.get(key);
      if (existing) {
        if (item.uid && !existing.localUids.includes(item.uid)) {
          existing.localUids.push(item.uid);
        }
        existing.source = existing.cloudUid ? 'both' : 'local';
        if (!existing.fullName && item.fullName) existing.fullName = item.fullName;
        if (!existing.phone && item.phone) existing.phone = item.phone;
        if (!existing.courseName && item.courseName) existing.courseName = item.courseName;
        if (!existing.universityAcronym && item.universityAcronym) existing.universityAcronym = item.universityAcronym;
        if (!existing.lastActivityAt && item.lastActivityAt) existing.lastActivityAt = item.lastActivityAt;
      } else {
        byKey.set(key, {
          uid: item.uid || makeLocalStudentUid(item.studentNumber || item.email || 'estudante'),
          studentNumber: item.studentNumber || '—',
          fullName: item.fullName || 'Sem nome',
          email: item.email || '',
          phone: item.phone || '',
          courseName: item.courseName || '—',
          universityAcronym: item.universityAcronym || '—',
          currentSemester: item.currentSemester,
          source: 'local',
          localUids: item.uid ? [item.uid] : [],
          lastActivityAt: item.lastActivityAt,
        });
      }
    };

    // 1. Collect local device students (registry + local workspaces)
    listRegisteredStudents().forEach((r) => {
      mergeLocalStudent({
        uid: r.uid || makeLocalStudentUid(r.studentNumber || ''),
        studentNumber: r.studentNumber || '',
        fullName: r.fullName || '',
        email: r.email || '',
        phone: r.phone || '',
        courseName: r.courseName || '',
        universityAcronym: r.universityAcronym || '',
        lastActivityAt: r.lastLoginAt,
      });
    });

    listAllLocalWorkspaces().forEach(({ uid, workspace }) => {
      const p = workspace.profile;
      if (!p) return;
      mergeLocalStudent({
        uid,
        studentNumber: p.studentNumber || '',
        fullName: p.fullName || '',
        email: p.email || '',
        phone: p.phone || '',
        courseName: p.courseName || '',
        universityAcronym: p.universityAcronym || '',
        currentSemester: p.currentSemester,
        lastActivityAt: workspace.updatedAt,
      });
    });

    // 2. Collect cloud Firestore students if system owner is connected
    const fbUser = auth.currentUser;
    if (!fbUser) {
      const students = Array.from(byKey.values()).sort((a, b) =>
        (a.fullName || a.studentNumber).localeCompare(b.fullName || b.studentNumber)
      );
      return { students, firestoreConnected: false };
    }

    if ((fbUser.email || '').toLowerCase() !== SYSTEM_ADMIN_PROFILE.email.toLowerCase()) {
      const students = Array.from(byKey.values()).sort((a, b) =>
        (a.fullName || a.studentNumber).localeCompare(b.fullName || b.studentNumber)
      );
      return {
        students,
        firestoreConnected: false,
        cloudError: `A conta Google ligada (${fbUser.email || 'desconhecida'}) não é a conta do proprietário do sistema (${SYSTEM_ADMIN_PROFILE.email}).`,
      };
    }

    try {
      const snap = await getDocs(query(collection(db, 'students'), limit(500)));
      snap.docs.forEach((studentDoc) => {
        const d = studentDoc.data() as Partial<StudentProfile> & {
          updatedAt?: { toDate?: () => Date } | string;
        };
        const cloudUid = studentDoc.id;
        const studentNumber = String(d.studentNumber || '');
        const email = String(d.email || '');
        const updatedIso =
          typeof d.updatedAt === 'string'
            ? d.updatedAt
            : d.updatedAt && typeof d.updatedAt.toDate === 'function'
              ? d.updatedAt.toDate().toISOString()
              : undefined;
        const key = makeMergeKey(studentNumber, email, cloudUid);
        const existing = byKey.get(key);
        if (existing) {
          existing.uid = cloudUid;
          existing.cloudUid = cloudUid;
          existing.source = 'both';
          existing.studentNumber = studentNumber || existing.studentNumber;
          existing.fullName = String(d.fullName || existing.fullName);
          existing.email = email || existing.email;
          existing.phone = String(d.phone || existing.phone || '');
          existing.courseName = String(d.courseName || existing.courseName);
          existing.universityAcronym = String(d.universityAcronym || existing.universityAcronym);
          if (typeof d.currentSemester === 'number') existing.currentSemester = d.currentSemester;
          if (updatedIso) existing.lastActivityAt = updatedIso;
        } else {
          byKey.set(key, {
            uid: cloudUid,
            studentNumber: studentNumber || '—',
            fullName: String(d.fullName || 'Sem nome'),
            email,
            phone: String(d.phone || ''),
            courseName: String(d.courseName || '—'),
            universityAcronym: String(d.universityAcronym || '—'),
            currentSemester: typeof d.currentSemester === 'number' ? d.currentSemester : undefined,
            source: 'cloud',
            cloudUid,
            localUids: [],
            lastActivityAt: updatedIso,
          });
        }
      });

      const students = Array.from(byKey.values()).sort((a, b) =>
        (a.fullName || a.studentNumber).localeCompare(b.fullName || b.studentNumber)
      );
      return { students, firestoreConnected: true };
    } catch (err) {
      const students = Array.from(byKey.values()).sort((a, b) =>
        (a.fullName || a.studentNumber).localeCompare(b.fullName || b.studentNumber)
      );
      return {
        students,
        firestoreConnected: false,
        cloudError: (err as Error)?.message || 'Não foi possível carregar os estudantes da base de dados.',
      };
    }
  }, [isAdminAuthenticated]);

  const deleteSelectedStudents = useCallback(async (targets: AdminStudentSummary[]): Promise<{
    firestoreDeleted: number;
    localCleared: number;
    firestoreConnected: boolean;
    deletedStudentsCount: number;
  }> => {
    if (!isAdminAuthenticated || currentRole !== 'admin') {
      throw new Error('Apenas o Administrador e o proprietário do sistema podem excluir estudantes.');
    }
    if (!Array.isArray(targets) || targets.length === 0) {
      throw new Error('Seleccione pelo menos um estudante para excluir.');
    }

    const fbUser = auth.currentUser;
    const isOwnerSignedIn = Boolean(
      fbUser?.email && fbUser.email.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
    );
    const cloudUidsToDelete = Array.from(
      new Set(
        targets
          .filter((t) => t.source === 'cloud' || t.source === 'both' || Boolean(t.cloudUid))
          .map((t) => t.cloudUid || t.uid)
          .filter((uid) => Boolean(uid) && !uid.startsWith('local_'))
      )
    );

    if (cloudUidsToDelete.length > 0 && !isOwnerSignedIn) {
      throw new Error(
        `Para excluir dados na base de dados na nuvem, ligue a conta do proprietário do sistema (${SYSTEM_ADMIN_PROFILE.email}).`
      );
    }

    // 1. Delete selected students and all their related records from Firestore FIRST (keeping memoriaMetadata!)
    let firestoreDeleted = 0;
    let firestoreConnected = false;
    if (isOwnerSignedIn && fbUser && cloudUidsToDelete.length > 0) {
      firestoreConnected = true;
      setDbSyncing(true);
      try {
        const deleteQueryInChunks = async (
          colRef: ReturnType<typeof collection>,
          constraint?: ReturnType<typeof where>
        ): Promise<number> => {
          let total = 0;
          while (true) {
            const q = constraint
              ? query(colRef, constraint, limit(200))
              : query(colRef, limit(200));
            const snap = await getDocs(q);
            if (snap.empty) break;
            const batch = writeBatch(db);
            snap.docs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
            total += snap.size;
            if (snap.size < 200) break;
          }
          return total;
        };

        const studentSubcollectionsToDelete = [
          'curriculumCourses',
          'semesters',
          'semesterSubjects',
          'academicHistory',
          'auditLogs',
          'uploadedDocuments',
          'lecturerEvaluations',
        ];

        for (const studentUid of cloudUidsToDelete) {
          // Delete student subcollections (Memória Descritiva / memoriaMetadata is preserved!)
          for (const sub of studentSubcollectionsToDelete) {
            firestoreDeleted += await deleteQueryInChunks(collection(db, 'students', studentUid, sub));
          }

          // Delete studentAuthIndex entries owned by this student
          firestoreDeleted += await deleteQueryInChunks(
            collection(db, 'studentAuthIndex'),
            where('ownerUid', '==', studentUid)
          );

          // Delete course chat messages authored by this student
          const roomsSnap = await getDocs(query(collection(db, 'courseChats'), limit(200)));
          for (const roomDoc of roomsSnap.docs) {
            firestoreDeleted += await deleteQueryInChunks(
              collection(db, 'courseChats', roomDoc.id, 'messages'),
              where('uid', '==', studentUid)
            );
          }

          // Delete main student profile document
          const studentRef = doc(db, 'students', studentUid);
          const studentSnap = await getDoc(studentRef);
          if (studentSnap.exists()) {
            await deleteDoc(studentRef);
            firestoreDeleted += 1;
          }
        }
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'permission-denied' || String(err).toLowerCase().includes('permission')) {
          throw new Error(
            `Apenas o proprietário do sistema (${SYSTEM_ADMIN_PROFILE.email}) tem permissão para excluir estudantes na base de dados.`
          );
        }
        throw err;
      } finally {
        setDbSyncing(false);
      }
    }

    // 2. Delete local records for ONLY the selected students (Memória Descritiva preserved!)
    const localTargets = targets.flatMap((t) => {
      const uids = new Set<string>([t.uid, ...t.localUids]);
      if (t.cloudUid) uids.add(t.cloudUid);
      return Array.from(uids)
        .filter(Boolean)
        .map((uid) => ({ uid, studentNumber: t.studentNumber, email: t.email }));
    });
    const credsCleared = removeStudentCredentialsMatching(localTargets);
    const { cleared: wsCleared, removedUids } = clearLocalWorkspacesForStudents(localTargets);
    const blobPrefixes = removedUids.map((uid) => `${uid}_`);
    const blobsCleared = await clearProofBlobsByPrefixes(blobPrefixes);
    const localCleared = credsCleared + wsCleared + blobsCleared;

    // Reset in-memory student state only if the currently loaded student was deleted
    const deletedUidSet = new Set(removedUids);
    if (
      (profile?.uid && deletedUidSet.has(profile.uid)) ||
      (localStudentUid && deletedUidSet.has(localStudentUid))
    ) {
      pendingLoginRef.current = null;
      setLocalStudentUid(null);
      setIsCredentialsConfirmed(false);
      setIsRegisteringProfile(false);
      setAwaitingRegistrationConfirm(false);
      setProfile(null);
      setCurriculum([]);
      setSemesters([]);
      setSubjects([]);
      setHistory([]);
      setAuditLogs([]);
      setUploadedDocuments([]);
    }

    return {
      firestoreDeleted,
      localCleared,
      firestoreConnected,
      deletedStudentsCount: targets.length,
    };
  }, [isAdminAuthenticated, currentRole, profile?.uid, localStudentUid]);

  const clearAllTestDataFromSystem = useCallback(async (): Promise<{
    firestoreDeleted: number;
    localCleared: number;
    firestoreConnected: boolean;
  }> => {
    if (!isAdminAuthenticated || currentRole !== 'admin') {
      throw new Error('Apenas o Administrador do Sistema pode executar a limpeza total.');
    }

    const fbUser = auth.currentUser;
    const isOwnerSignedIn = Boolean(
      fbUser?.email && fbUser.email.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
    );

    let firestoreDeleted = 0;
    if (isOwnerSignedIn && fbUser) {
      setDbSyncing(true);
      try {
        const deleteQueryInChunks = async (
          colRef: ReturnType<typeof collection>
        ): Promise<number> => {
          let total = 0;
          while (true) {
            const snap = await getDocs(query(colRef, limit(200)));
            if (snap.empty) break;
            const batch = writeBatch(db);
            snap.docs.forEach((d) => batch.delete(d.ref));
            await batch.commit();
            total += snap.size;
            if (snap.size < 200) break;
          }
          return total;
        };

        // 1. Delete all students + all student subcollections (Memória Descritiva / memoriaMetadata is NEVER deleted!)
        const studentSubcollections = [
          'curriculumCourses',
          'semesters',
          'semesterSubjects',
          'academicHistory',
          'auditLogs',
          'uploadedDocuments',
          'lecturerEvaluations',
        ];
        while (true) {
          const studentsSnap = await getDocs(query(collection(db, 'students'), limit(100)));
          if (studentsSnap.empty) break;
          for (const studentDoc of studentsSnap.docs) {
            for (const sub of studentSubcollections) {
              firestoreDeleted += await deleteQueryInChunks(
                collection(db, 'students', studentDoc.id, sub)
              );
            }
            await deleteDoc(studentDoc.ref);
            firestoreDeleted += 1;
          }
          if (studentsSnap.size < 100) break;
        }

        // 2. Delete all cross-device auth index tokens
        firestoreDeleted += await deleteQueryInChunks(collection(db, 'studentAuthIndex'));

        // 3. Delete all course chat rooms and their messages
        while (true) {
          const roomsSnap = await getDocs(query(collection(db, 'courseChats'), limit(100)));
          if (roomsSnap.empty) break;
          for (const roomDoc of roomsSnap.docs) {
            firestoreDeleted += await deleteQueryInChunks(
              collection(db, 'courseChats', roomDoc.id, 'messages')
            );
            await deleteDoc(roomDoc.ref);
            firestoreDeleted += 1;
          }
          if (roomsSnap.size < 100) break;
        }

        // 4. Delete institutional test/user collections
        const topCollections = [
          'directors',
          'lecturers',
          'subjectAssignments',
          'courseSettings',
          'curriculumPlans',
        ];
        for (const colName of topCollections) {
          firestoreDeleted += await deleteQueryInChunks(collection(db, colName));
        }

        // 5. Delete custom universities, faculties and courses
        while (true) {
          const univSnap = await getDocs(query(collection(db, 'universities'), limit(100)));
          if (univSnap.empty) break;
          for (const uDoc of univSnap.docs) {
            while (true) {
              const facSnap = await getDocs(
                query(collection(db, 'universities', uDoc.id, 'faculties'), limit(100))
              );
              if (facSnap.empty) break;
              for (const fDoc of facSnap.docs) {
                firestoreDeleted += await deleteQueryInChunks(
                  collection(db, 'universities', uDoc.id, 'faculties', fDoc.id, 'courses')
                );
                await deleteDoc(fDoc.ref);
                firestoreDeleted += 1;
              }
              if (facSnap.size < 100) break;
            }
            await deleteDoc(uDoc.ref);
            firestoreDeleted += 1;
          }
          if (univSnap.size < 100) break;
        }
        // 6. Delete hidden catalog configuration doc if present
        try {
          await deleteDoc(doc(db, 'systemCatalogConfig', 'hidden_catalog'));
          firestoreDeleted += 1;
        } catch {
          // ignore if not present
        }
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'permission-denied' || String(err).toLowerCase().includes('permission')) {
          throw new Error(
            `Apenas o proprietário do sistema (${SYSTEM_ADMIN_PROFILE.email}) tem permissão para limpar todos os dados na base de dados.`
          );
        }
        throw err;
      } finally {
        setDbSyncing(false);
      }
    }

    // 7. Clear all local browser data (preserving Admin auth & Memória Descritiva!)
    let localCleared = 0;
    localCleared += clearAllStudentCredentials();
    localCleared += clearAllLocalStudentWorkspaces();
    localCleared += await clearAllProofBlobsLocally();

    const localKeysToRemove = [
      LECTURERS_STORAGE_KEY,
      ASSIGNMENTS_STORAGE_KEY,
      COURSE_MGMT_STORAGE_KEY,
      DIRECTOR_PROFILE_STORAGE_KEY,
      REGISTERED_DIRECTORS_STORAGE_KEY,
      DIRECTOR_AUTH_KEY,
      'sigpa_custom_universities_v1',
      'sigpa_custom_course_plans_v1',
      'sigpa_hidden_catalog_v1',
    ];
    try {
      localKeysToRemove.forEach((key) => {
        if (localStorage.getItem(key) !== null) {
          localStorage.removeItem(key);
          localCleared += 1;
        }
      });
      localStorage.setItem(TEST_DATA_CLEARED_FLAG, 'true');
    } catch {
      // ignore
    }

    // 8. Reset in-memory application state while keeping Admin authenticated
    pendingLoginRef.current = null;
    setLocalStudentUid(null);
    setIsCredentialsConfirmed(false);
    setIsRegisteringProfile(false);
    setAwaitingRegistrationConfirm(false);
    setActiveSessionConfirmed(false);
    setProfile(null);
    setCurriculum([]);
    setSemesters([]);
    setSubjects([]);
    setHistory([]);
    setAuditLogs([]);
    setUploadedDocuments([]);
    setRegisteredDirectors([]);
    setDirectorProfile(EMPTY_DIRECTOR_PROFILE);
    setCourseManagement(EMPTY_COURSE_MANAGEMENT);
    setLecturers([]);
    setSubjectAssignments([]);
    setCustomUniversities([]);
    setCustomCoursePlans({});
    hiddenCatalogRef.current = { ...EMPTY_HIDDEN_CATALOG };
    setHiddenCatalog({ ...EMPTY_HIDDEN_CATALOG });
    setIsDirectorAuthenticated(false);

    return {
      firestoreDeleted,
      localCleared,
      firestoreConnected: isOwnerSignedIn,
    };
  }, [isAdminAuthenticated, currentRole]);

  // Load public non-PII catalog and curriculum plans immediately on startup from Firestore
  useEffect(() => {
    if (!authReady) return;
    loadCustomCatalog().catch(() => {});
    loadCurriculumPlansFromFirestore().catch(() => {});
  }, [authReady, loadCustomCatalog, loadCurriculumPlansFromFirestore]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    setLoadingData(true);
    const uid = firebaseUser.uid;
    loadInstitutionalDataFromFirestore(uid).catch(() => {});

    loadCustomCatalog().catch(() => {
      // handled inside
    });

    const unsubProfile = onSnapshot(
      doc(db, 'students', uid),
      async (snap) => {
        if (snap.exists()) {
          const data = snap.data() as StudentProfile;
          setProfile(data);
          setSelectedSemesterNumber((prev) => (prev === 1 && data.currentSemester > 1 ? data.currentSemester : prev));

          // Always sync/merge Firestore profile credentials into local cache so stale entries are healed
          if (data.studentNumber) {
            const normNum = data.studentNumber.trim().toUpperCase();
            saveStudentCredential({
              studentNumber: normNum,
              passwordHash: data.passwordHash || '',
              fullName: data.fullName || '',
              email: data.email || auth.currentUser?.email || '',
              phone: data.phone || '',
              idDocumentNumber: data.idDocumentNumber || '',
              uid: data.uid,
              courseName: data.courseName || '',
              universityAcronym: data.universityAcronym || '',
              lastLoginAt: new Date().toISOString(),
            });
          }

          // Complete pending login submitted before Google or Email/Password sign-in
          const pending = pendingLoginRef.current;
          if (pending) {
            pendingLoginRef.current = null;
            const normProfile = (data.studentNumber || '').trim().toUpperCase();
            const compactPending = normalizeCompactCode(pending.code);
            const compactProfile = normalizeCompactCode(normProfile);
            if (
              pending.code !== normProfile &&
              !(compactPending.length >= 4 && compactPending === compactProfile)
            ) {
              setIsCredentialsConfirmed(false);
              setActiveSessionConfirmed(false);
              setAuthError(
                `O código de estudante "${pending.code}" não corresponde ao perfil ligado à conta Google (${data.email || auth.currentUser?.email}). O código registado nesta conta é "${data.studentNumber}".`
              );
            } else {
              const localCred = getStudentCredential(normProfile);
              const matchedFirestore = data.passwordHash
                ? await verifyPassword(normProfile, pending.password, data.passwordHash)
                : true;
              const matchedLocal = localCred
                ? await verifyPassword(normProfile, pending.password, localCred.passwordHash)
                : false;

              if (matchedFirestore || matchedLocal) {
                setAuthError(null);
                setIsCredentialsConfirmed(true);
                setActiveSessionConfirmed(true);
                setLastUsedStudentNumber(normProfile);
                const providerId = auth.currentUser?.providerData?.[0]?.providerId;
                const authMode: 'password' | 'google' =
                  providerId === 'google.com' ? 'google' : 'password';
                publishStudentAuthIndex(
                  uid,
                  {
                    studentNumber: normProfile,
                    email: data.email || auth.currentUser?.email || '',
                    phone: data.phone,
                    idDocumentNumber: data.idDocumentNumber,
                    courseName: data.courseName,
                    universityAcronym: data.universityAcronym,
                  },
                  pending.password,
                  authMode
                ).catch(() => {});
              } else {
                setIsCredentialsConfirmed(false);
                setActiveSessionConfirmed(false);
                setAuthError(
                  `Senha incorrecta para o código ${normProfile}. Verifique a senha ou clique em "Esqueceu-se da Senha? (Recuperação MFA)".`
                );
              }
            }
          }
        } else {
          pendingLoginRef.current = null;
          setProfile(null);
        }
        setLoadingData(false);
      },
      (error) => {
        pendingLoginRef.current = null;
        setLoadingData(false);
        console.warn('Profile read quota or permission issue:', error);
      }
    );

    const unsubCurriculum = onSnapshot(
      query(
        collection(db, 'students', uid, 'curriculumCourses'),
        where('uid', '==', uid),
        limit(120)
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<CurriculumCourse, 'id'>), id: d.id }))
          .sort((a, b) => a.semesterNumber - b.semesterNumber || a.code.localeCompare(b.code));
        setCurriculum(items);
      },
      (error) => {
        console.warn('Curriculum read quota or permission issue:', error);
      }
    );

    const unsubSemesters = onSnapshot(
      query(
        collection(db, 'students', uid, 'semesters'),
        where('uid', '==', uid),
        limit(30)
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<SemesterRecord, 'id'>), id: d.id }))
          .sort((a, b) => a.semesterNumber - b.semesterNumber);
        setSemesters(items);
      },
      (error) => {
        console.warn('Semesters read quota or permission issue:', error);
      }
    );

    const unsubSubjects = onSnapshot(
      query(
        collection(db, 'students', uid, 'semesterSubjects'),
        where('uid', '==', uid),
        limit(200)
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<SemesterSubject, 'id'>), id: d.id }))
          .sort((a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode));
        setSubjects(items);
      },
      (error) => {
        console.warn('Subjects read quota or permission issue:', error);
      }
    );

    const unsubHistory = onSnapshot(
      query(
        collection(db, 'students', uid, 'academicHistory'),
        where('uid', '==', uid),
        limit(200)
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<AcademicHistoryEntry, 'id'>), id: d.id }))
          .sort((a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode));
        setHistory(items);
      },
      (error) => {
        console.warn('History read quota or permission issue:', error);
      }
    );

    const unsubAudit = onSnapshot(
      query(
        collection(db, 'students', uid, 'auditLogs'),
        where('uid', '==', uid),
        limit(50)
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<AuditLogEntry, 'id'>), id: d.id }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            return tb - ta;
          });
        setAuditLogs(items);
      },
      (error) => {
        console.warn('Audit logs read quota or permission issue:', error);
      }
    );

    const unsubUploadedDocs = onSnapshot(
      query(
        collection(db, 'students', uid, 'uploadedDocuments'),
        where('uid', '==', uid),
        limit(200)
      ),
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<UploadedDocumentRecord, 'id'>), id: d.id }))
          .sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
        setUploadedDocuments(items);
      },
      (error) => {
        console.warn('Uploaded documents read quota or permission issue:', error);
      }
    );

    return () => {
      unsubProfile();
      unsubCurriculum();
      unsubSemesters();
      unsubSubjects();
      unsubHistory();
      unsubAudit();
      unsubUploadedDocs();
    };
  }, [authReady, firebaseUser, loadCustomCatalog]);

  const universities = useMemo(() => {
    const hiddenUnivs = new Set(hiddenCatalog.universityIds);
    const hiddenFacs = new Set(hiddenCatalog.facultyIds);
    const hiddenCourses = new Set(hiddenCatalog.courseIds);

    const map = new Map<string, CatalogUniversity>();
    for (const u of BUILTIN_UNIVERSITIES) {
      if (hiddenUnivs.has(u.id)) continue;
      map.set(u.id, {
        ...u,
        faculties: u.faculties
          .filter((f) => !hiddenFacs.has(f.id))
          .map((f) => ({
            ...f,
            courses: f.courses.filter((c) => !hiddenCourses.has(c.id)),
          })),
      });
    }
    for (const cu of customUniversities) {
      if (hiddenUnivs.has(cu.id)) continue;
      const filteredFaculties = cu.faculties
        .filter((f) => !hiddenFacs.has(f.id))
        .map((f) => ({
          ...f,
          courses: f.courses.filter((c) => !hiddenCourses.has(c.id)),
        }));
      const existing = map.get(cu.id);
      if (!existing) {
        map.set(cu.id, { ...cu, faculties: filteredFaculties });
      } else {
        if (cu.logoUrl) {
          existing.logoUrl = cu.logoUrl;
        }
        for (const cf of filteredFaculties) {
          const ef = existing.faculties.find((f) => f.id === cf.id);
          if (!ef) {
            existing.faculties.push(cf);
          } else {
            for (const cc of cf.courses) {
              if (!ef.courses.some((c) => c.id === cc.id)) {
                ef.courses.push(cc);
              }
            }
          }
        }
      }
    }
    return Array.from(map.values());
  }, [customUniversities, hiddenCatalog]);

  const writeAuditLog = useCallback(
    async (action: string, details: string, semesterNumber: number) => {
      if (!user) return;
      const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const entryData = {
        uid: user.uid,
        action: action.slice(0, 80),
        details: details.slice(0, 400),
        semesterNumber,
      };
      if (!firebaseUser) {
        const localEntry: AuditLogEntry = {
          id: logId,
          ...entryData,
          createdAt: { seconds: Math.floor(Date.now() / 1000) },
        };
        setAuditLogs((prev) => [localEntry, ...prev].slice(0, 80));
        return;
      }
      const path = `students/${user.uid}/auditLogs/${logId}`;
      try {
        await setDoc(doc(db, 'students', user.uid, 'auditLogs', logId), {
          ...entryData,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, firebaseUser]
  );

  const recordUploadedDocument: AcademicContextValue['recordUploadedDocument'] = useCallback(
    async ({ category, proofMeta, dataUrl, semesterNumber = 0, academicYear = '', summary = '' }) => {
      if (!user) return null;
      const uid = user.uid;
      const safeDocId = sanitizeId(
        `doc_${category}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
      );
      const localStorageKey = `archive_${uid}_${safeDocId}`;
      if (dataUrl) {
        await saveArchivedFileLocally(localStorageKey, proofMeta.fileName, proofMeta.fileType, dataUrl);
      }
      const allowedTypes: UploadedDocumentRecord['fileType'][] = [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'text/csv',
        'text/plain',
      ];
      const safeFileType: UploadedDocumentRecord['fileType'] = allowedTypes.includes(proofMeta.fileType)
        ? proofMeta.fileType
        : 'application/pdf';
      const safeSemester = Math.min(20, Math.max(0, Math.round(Number(semesterNumber) || 0)));
      const safeYear = (academicYear || '').trim().slice(0, 20);
      const safeRef = (proofMeta.referenceCode || `DOC-${Date.now().toString(36).toUpperCase()}`)
        .trim()
        .slice(0, 80);
      const safeFileName = (proofMeta.fileName || 'documento').trim().slice(0, 180);
      const safeFileSize = Math.min(10485760, Math.max(1, Math.round(Number(proofMeta.fileSize) || 1)));
      const safeUploadedAt = (proofMeta.uploadedAt || new Date().toISOString()).slice(0, 40);
      const safeSummary = (summary || '').trim().slice(0, 300);

      const recordData = {
        uid,
        category,
        fileName: safeFileName,
        fileType: safeFileType,
        fileSize: safeFileSize,
        referenceCode: safeRef,
        semesterNumber: safeSemester,
        academicYear: safeYear,
        localStorageKey,
        summary: safeSummary,
        uploadedAt: safeUploadedAt,
      };
      const finalRecord: UploadedDocumentRecord = { id: safeDocId, ...recordData };
      if (!firebaseUser) {
        setUploadedDocuments((prev) => [finalRecord, ...prev]);
        return finalRecord;
      }

      const path = `students/${uid}/uploadedDocuments/${safeDocId}`;
      try {
        await setDoc(doc(db, 'students', uid, 'uploadedDocuments', safeDocId), {
          ...recordData,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
      return finalRecord;
    },
    [user, firebaseUser]
  );

  const confirmCredentials = useCallback(
    async (studentNumber: string, password: string): Promise<boolean> => {
      const normCode = studentNumber.trim().toUpperCase();
      const compactInput = normalizeCompactCode(studentNumber);
      // 1. Check if profile matches and has passwordHash
      if (profile?.passwordHash) {
        const normProfile = profile.studentNumber.trim().toUpperCase();
        const compactProfile = normalizeCompactCode(profile.studentNumber);
        if (normCode === normProfile || (compactInput && compactInput === compactProfile)) {
          const match = await verifyPassword(normProfile, password, profile.passwordHash);
          if (match) {
            setIsCredentialsConfirmed(true);
            setIsRegisteringProfile(false);
            setAwaitingRegistrationConfirm(false);
            setActiveSessionConfirmed(true);
            setLastUsedStudentNumber(normProfile);
            saveStudentCredential({
              studentNumber: normProfile,
              passwordHash: profile.passwordHash,
              fullName: profile.fullName,
              email: profile.email || user?.email || '',
              phone: profile.phone || '',
              idDocumentNumber: profile.idDocumentNumber || '',
              uid: profile.uid,
              courseName: profile.courseName,
              universityAcronym: profile.universityAcronym,
              lastLoginAt: new Date().toISOString(),
            });
            if (firebaseUser) {
              const providerId = firebaseUser.providerData?.[0]?.providerId;
              publishStudentAuthIndex(
                firebaseUser.uid,
                {
                  studentNumber: normProfile,
                  email: profile.email || firebaseUser.email || '',
                  phone: profile.phone,
                  idDocumentNumber: profile.idDocumentNumber,
                  courseName: profile.courseName,
                  universityAcronym: profile.universityAcronym,
                },
                password,
                providerId === 'google.com' ? 'google' : 'password'
              ).catch(() => {});
            }
            return true;
          }
        }
      }
      // 2. Check local credentials cache (after reconciling workspaces)
      reconcileLocalRegistryFromWorkspaces();
      const local = getStudentCredential(normCode) || findStudentCredentialByIdentifier(studentNumber);
      if (local) {
        const match = await verifyPassword(local.studentNumber, password, local.passwordHash);
        if (match) {
          setIsCredentialsConfirmed(true);
          setIsRegisteringProfile(false);
          setAwaitingRegistrationConfirm(false);
          setActiveSessionConfirmed(true);
          setLastUsedStudentNumber(local.studentNumber);
          return true;
        }
      }
      return false;
    },
    [profile, user, firebaseUser, publishStudentAuthIndex, reconcileLocalRegistryFromWorkspaces]
  );

  const loginWithStudentCredentials = useCallback(
    async (studentNumber: string, password: string): Promise<boolean> => {
      const rawIdentifier = studentNumber.trim();
      const normCode = rawIdentifier.toUpperCase();
      const compactInput = normalizeCompactCode(rawIdentifier);
      const digitsInput = rawIdentifier.replace(/\D/g, '');
      const last9Input = digitsInput.length >= 9 ? digitsInput.slice(-9) : '';
      setAuthError(null);

      // Heal/backfill local credential registry from all saved student workspaces first
      reconcileLocalRegistryFromWorkspaces();

      // 1. If an active session with profile is already loaded in state
      if (user && profile) {
        const normProfile = profile.studentNumber.trim().toUpperCase();
        const compactProfile = normalizeCompactCode(profile.studentNumber);
        const profilePhoneDigits = (profile.phone || '').replace(/\D/g, '');
        const profilePhoneLast9 = profilePhoneDigits.length >= 9 ? profilePhoneDigits.slice(-9) : '';
        const profileDoc = (profile.idDocumentNumber || '').trim().toLowerCase();
        const profileDocCompact = normalizeCompactCode(profile.idDocumentNumber || '');

        const codeMatches =
          normCode === normProfile ||
          (compactInput.length >= 4 && compactInput === compactProfile);
        const emailMatches =
          Boolean(profile.email) &&
          profile.email.trim().toLowerCase() === rawIdentifier.toLowerCase();
        const docMatches =
          (Boolean(profileDoc) && profileDoc === rawIdentifier.toLowerCase()) ||
          (compactInput.length >= 5 && Boolean(profileDocCompact) && profileDocCompact === compactInput);
        const phoneMatches =
          digitsInput.length >= 6 &&
          Boolean(profilePhoneDigits) &&
          (profilePhoneDigits.includes(digitsInput) ||
            digitsInput.includes(profilePhoneDigits) ||
            (Boolean(last9Input) && Boolean(profilePhoneLast9) && last9Input === profilePhoneLast9));

        if (codeMatches || emailMatches || phoneMatches || docMatches) {
          const effectiveCode = normProfile;
          const local = getStudentCredential(effectiveCode);
          const matchesFirestore = profile.passwordHash
            ? await verifyPassword(effectiveCode, password, profile.passwordHash)
            : true;
          const matchesLocal = local?.passwordHash
            ? await verifyPassword(effectiveCode, password, local.passwordHash)
            : false;

          if (matchesFirestore || matchesLocal) {
            setIsCredentialsConfirmed(true);
            setActiveSessionConfirmed(true);
            setLastUsedStudentNumber(effectiveCode);
            saveStudentCredential({
              studentNumber: effectiveCode,
              passwordHash: local?.passwordHash || profile.passwordHash || '',
              fullName: profile.fullName,
              email: profile.email || user.email || '',
              phone: profile.phone || '',
              idDocumentNumber: profile.idDocumentNumber || '',
              uid: profile.uid,
              courseName: profile.courseName,
              universityAcronym: profile.universityAcronym,
              lastLoginAt: new Date().toISOString(),
            });
            if (firebaseUser) {
              const providerId = firebaseUser.providerData?.[0]?.providerId;
              publishStudentAuthIndex(
                firebaseUser.uid,
                {
                  studentNumber: effectiveCode,
                  email: profile.email || firebaseUser.email || '',
                  phone: profile.phone,
                  idDocumentNumber: profile.idDocumentNumber,
                  courseName: profile.courseName,
                  universityAcronym: profile.universityAcronym,
                },
                password,
                providerId === 'google.com' ? 'google' : 'password'
              ).catch(() => {});
            }
            if (!matchesFirestore && matchesLocal && local && firebaseUser) {
              updateDoc(doc(db, 'students', firebaseUser.uid), {
                passwordHash: local.passwordHash,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
            return true;
          }
          throw new Error(
            `Senha incorrecta para a conta "${profile.studentNumber}". Verifique a senha ou clique em "• Esqueci a senha" para recuperar via MFA.`
          );
        }

        // Switching to a different registered account from an unconfirmed session
        const otherWs = findLocalWorkspaceByIdentifier(rawIdentifier);
        const otherLocal =
          getStudentCredential(normCode) ||
          findStudentCredentialByIdentifier(rawIdentifier) ||
          (otherWs?.workspace.profile
            ? {
                studentNumber: otherWs.workspace.profile.studentNumber.trim().toUpperCase(),
                passwordHash: otherWs.workspace.profile.passwordHash || '',
                fullName: otherWs.workspace.profile.fullName || '',
                email: otherWs.workspace.profile.email || '',
                phone: otherWs.workspace.profile.phone || '',
                idDocumentNumber: otherWs.workspace.profile.idDocumentNumber || '',
                uid: otherWs.workspace.profile.uid || otherWs.uid,
                courseName: otherWs.workspace.profile.courseName || '',
                universityAcronym: otherWs.workspace.profile.universityAcronym || '',
                lastLoginAt: otherWs.workspace.updatedAt || new Date().toISOString(),
              }
            : null);
        if (otherLocal) {
          if (otherLocal.passwordHash) {
            const otherMatch = await verifyPassword(
              otherLocal.studentNumber,
              password,
              otherLocal.passwordHash
            );
            if (!otherMatch) {
              throw new Error(
                `Senha incorrecta para a conta "${otherLocal.studentNumber}". Verifique a senha ou clique em "• Esqueci a senha" para recuperar via MFA.`
              );
            }
          }
          if (firebaseUser) {
            await signOut(auth).catch(() => {});
          }
          setLocalStudentUid(null);
          setActiveLocalStudentUid(null);
        } else if (!rawIdentifier.includes('@')) {
          throw new Error(
            `O identificador "${rawIdentifier}" não corresponde à conta actualmente ligada (${profile.studentNumber} / ${profile.email || user.email}). Utilize o código "${profile.studentNumber}" ou clique em "Criar Conta de Estudante".`
          );
        }
      }

      // 2. Look up registered credentials by Student Code (exact/compact), Email, Phone, or BI/Passaporte
      let local =
        getStudentCredential(normCode) || findStudentCredentialByIdentifier(rawIdentifier);

      // 2b. Fallback direct scan over all stored local workspaces in case registry was cleared or outdated
      if (!local) {
        const wsHit = findLocalWorkspaceByIdentifier(rawIdentifier);
        if (wsHit?.workspace.profile) {
          const p = wsHit.workspace.profile;
          local = {
            studentNumber: p.studentNumber.trim().toUpperCase(),
            passwordHash: p.passwordHash || '',
            fullName: p.fullName || '',
            email: p.email || '',
            phone: p.phone || '',
            idDocumentNumber: p.idDocumentNumber || '',
            uid: p.uid || wsHit.uid,
            courseName: p.courseName || '',
            universityAcronym: p.universityAcronym || '',
            lastLoginAt: wsHit.workspace.updatedAt || new Date().toISOString(),
          };
          saveStudentCredential(local);
        }
      }

      if (local) {
        if (local.passwordHash) {
          const match = await verifyPassword(local.studentNumber, password, local.passwordHash);
          if (!match) {
            // In case password was changed on another device via Firebase Auth, verify remotely when email is known
            let cloudSignedIn = false;
            if (local.email && local.email.includes('@')) {
              try {
                pendingLoginRef.current = { code: local.studentNumber, password };
                setLastUsedStudentNumber(local.studentNumber);
                const cred = await signInWithEmailAndPassword(auth, local.email.trim(), password);
                const newHash = await hashPassword(local.studentNumber, password);
                saveStudentCredential({ ...local, passwordHash: newHash });
                publishStudentAuthIndex(
                  cred.user.uid,
                  local,
                  password,
                  'password'
                ).catch(() => {});
                setIsCredentialsConfirmed(true);
                setActiveSessionConfirmed(true);
                cloudSignedIn = true;
              } catch {
                pendingLoginRef.current = null;
              }
            }
            if (cloudSignedIn) return true;
            throw new Error(
              `Senha incorrecta para a conta "${local.studentNumber}". Verifique a senha ou clique em "• Esqueci a senha" para recuperar via MFA.`
            );
          }
        }

        // Try Firebase Email/Password sign-in if email is available (never force Google popup)
        if (local.email && local.email.includes('@')) {
          try {
            pendingLoginRef.current = { code: local.studentNumber, password };
            setLastUsedStudentNumber(local.studentNumber);
            const cred = await signInWithEmailAndPassword(auth, local.email.trim(), password);
            publishStudentAuthIndex(cred.user.uid, local, password, 'password').catch(() => {});
            setIsCredentialsConfirmed(true);
            setActiveSessionConfirmed(true);
            return true;
          } catch {
            pendingLoginRef.current = null;
          }
        }

        // Hydrate from existing local workspace (uid match, local_<code> match, or scan by studentNumber/identifier)
        const candidateUids = [local.uid, makeLocalStudentUid(local.studentNumber)].filter(Boolean);
        let resolvedUid: string | null = null;
        let resolvedWs = null as ReturnType<typeof loadLocalWorkspace>;

        for (const candUid of candidateUids) {
          const ws = loadLocalWorkspace(candUid);
          if (ws?.profile) {
            resolvedUid = candUid;
            resolvedWs = ws;
            break;
          }
        }

        if (!resolvedWs) {
          const byNum =
            findLocalWorkspaceByStudentNumber(local.studentNumber) ||
            findLocalWorkspaceByIdentifier(local.email || local.studentNumber);
          if (byNum) {
            resolvedUid = byNum.uid;
            resolvedWs = byNum.workspace;
          }
        }

        // Legacy accounts without a local workspace mirror yet: synthesize a complete workspace from the credential record.
        if (!resolvedWs || !resolvedWs.profile) {
          const fallbackUid = local.uid || makeLocalStudentUid(local.studentNumber);
          const normCourse = (local.courseName || '').toLowerCase();
          let matchedTpl = null;
          if (normCourse.includes('informática aplicada') || normCourse.includes('informatica aplicada')) {
            matchedTpl = CURRICULUM_TEMPLATES.informatica_aplicada;
          } else if (
            normCourse.includes('informática') ||
            normCourse.includes('informatica') ||
            normCourse.includes('computação') ||
            normCourse.includes('computacao') ||
            normCourse.includes('software')
          ) {
            matchedTpl = CURRICULUM_TEMPLATES.informatica;
          } else if (
            normCourse.includes('gestão') ||
            normCourse.includes('gestao') ||
            normCourse.includes('economia') ||
            normCourse.includes('administração') ||
            normCourse.includes('administracao')
          ) {
            matchedTpl = CURRICULUM_TEMPLATES.gestao;
          }

          const synthesizedProfile: StudentProfile = {
            uid: fallbackUid,
            email: local.email || `${local.studentNumber.toLowerCase()}@estudante.ac.mz`,
            fullName: local.fullName || 'Estudante SIGPA',
            studentNumber: local.studentNumber,
            passwordHash: local.passwordHash || (await hashPassword(local.studentNumber, password)),
            idDocumentNumber: local.idDocumentNumber || 'A actualizar no Perfil',
            birthDate: '2000-01-01',
            gender: 'Outro',
            phone: local.phone || '+258 84 000 0000',
            address: 'Moçambique',
            photoUrl: '',
            universityId: 'univ_sigpa',
            universityName: local.universityAcronym || 'Instituição de Ensino Superior',
            universityAcronym: local.universityAcronym || 'IES',
            facultyId: 'fac_sigpa',
            facultyName: 'Faculdade Académica',
            courseId: 'crs_sigpa',
            courseName: local.courseName || 'Licenciatura em Informática Aplicada',
            academicDegree: 'Licenciatura',
            courseDurationYears: 4,
            totalSemesters: 8,
            admissionYear: new Date().getFullYear(),
            regime: 'Laboral',
            currentSemester: 1,
            curriculumLoaded: Boolean(matchedTpl),
            courseCompleted: false,
          };

          const seededCurriculum: CurriculumCourse[] = matchedTpl
            ? matchedTpl.courses.map((c) => ({
                id: sanitizeId(`cc_${c.semesterNumber}_${c.code}`),
                uid: fallbackUid,
                code: c.code.slice(0, 30),
                name: c.name.slice(0, 160),
                semesterNumber: Math.round(c.semesterNumber),
                credits: Number(c.credits),
                workloadHours: Math.round(c.workloadHours),
                courseType: c.courseType,
                prerequisites: c.prerequisites.slice(0, 10),
              }))
            : [];

          resolvedUid = fallbackUid;
          resolvedWs = {
            profile: synthesizedProfile,
            curriculum: seededCurriculum,
            semesters: [],
            subjects: [],
            history: [],
            auditLogs: [
              {
                id: `log_${Date.now()}_hydrate`,
                uid: fallbackUid,
                action: 'SESSAO_RESTAURADA',
                details: `Área de trabalho restaurada para ${synthesizedProfile.fullName} (${synthesizedProfile.studentNumber}).`,
                semesterNumber: 1,
                createdAt: { seconds: Math.floor(Date.now() / 1000) },
              },
            ],
            uploadedDocuments: [],
            updatedAt: new Date().toISOString(),
          };
          saveLocalWorkspace(fallbackUid, resolvedWs);
        }

        const effectiveProfile: StudentProfile = {
          ...resolvedWs.profile!,
          passwordHash: local.passwordHash || resolvedWs.profile!.passwordHash,
        };
        const targetLocalUid = resolvedUid || makeLocalStudentUid(local.studentNumber);

        setProfile(effectiveProfile);
        setCurriculum(resolvedWs.curriculum);
        setSemesters(resolvedWs.semesters);
        setSubjects(resolvedWs.subjects);
        setHistory(resolvedWs.history);
        setAuditLogs(resolvedWs.auditLogs);
        setUploadedDocuments(resolvedWs.uploadedDocuments);
        setLocalStudentUid(targetLocalUid);
        setActiveLocalStudentUid(targetLocalUid);
        setSelectedSemesterNumber(effectiveProfile.currentSemester || 1);
        setIsCredentialsConfirmed(true);
        setIsRegisteringProfile(false);
        setAwaitingRegistrationConfirm(false);
        setActiveSessionConfirmed(true);
        setLastUsedStudentNumber(local.studentNumber);
        setLoadingData(false);
        return true;
      }

      // 3. Direct Email + Password Firebase Sign-In (cross-browser / cross-device / APK)
      let emailInvalidCred = false;
      if (rawIdentifier.includes('@')) {
        try {
          const cred = await signInWithEmailAndPassword(auth, rawIdentifier, password);
          if (cred.user) {
            setIsCredentialsConfirmed(true);
            setActiveSessionConfirmed(true);
            // Publish cross-device lookup index once profile snapshot arrives
            try {
              const pSnap = await getDoc(doc(db, 'students', cred.user.uid));
              if (pSnap.exists()) {
                const pData = pSnap.data() as StudentProfile;
                publishStudentAuthIndex(
                  cred.user.uid,
                  {
                    studentNumber: pData.studentNumber,
                    email: pData.email || rawIdentifier,
                    phone: pData.phone,
                    idDocumentNumber: pData.idDocumentNumber,
                    courseName: pData.courseName,
                    universityAcronym: pData.universityAcronym,
                  },
                  password,
                  'password'
                ).catch(() => {});
              }
            } catch {
              // ignore
            }
            return true;
          }
        } catch (err) {
          const errCode = (err as { code?: string })?.code || '';
          if (errCode === 'auth/wrong-password') {
            throw new Error(
              `Senha incorrecta para o e-mail "${rawIdentifier}". Verifique a senha ou clique em "• Esqueci a senha".`
            );
          }
          if (errCode === 'auth/invalid-credential') {
            emailInvalidCred = true;
          } else if (
            errCode !== 'auth/user-not-found' &&
            errCode !== 'auth/operation-not-allowed' &&
            errCode !== 'auth/unauthorized-domain' &&
            errCode !== 'auth/network-request-failed'
          ) {
            throw err;
          }
        }
      }

      // 4. Cross-Device Non-Enumerable SHA-256 Auth Index Lookup (Code / Email / Phone / BI + Password)
      const queryKeys = buildQueryLookupIdentifiers(rawIdentifier);
      for (const qKey of queryKeys) {
        try {
          const tokenId = await computeAuthLookupToken(qKey, password);
          const idxSnap = await getDoc(doc(db, 'studentAuthIndex', tokenId));
          if (!idxSnap.exists()) continue;
          const idxData = idxSnap.data() as {
            ownerUid?: string;
            studentNumber?: string;
            loginEmail?: string;
            authProvider?: 'password' | 'google';
            courseName?: string;
            universityAcronym?: string;
          };
          if (!idxData.loginEmail || !idxData.studentNumber) continue;

          try {
            pendingLoginRef.current = { code: idxData.studentNumber, password };
            setLastUsedStudentNumber(idxData.studentNumber);
            const cred = await signInWithEmailAndPassword(
              auth,
              idxData.loginEmail.trim(),
              password
            );
            publishStudentAuthIndex(
              cred.user.uid,
              {
                studentNumber: idxData.studentNumber,
                email: idxData.loginEmail,
                courseName: idxData.courseName,
                universityAcronym: idxData.universityAcronym,
              },
              password,
              'password'
            ).catch(() => {});
            setIsCredentialsConfirmed(true);
            setActiveSessionConfirmed(true);
            return true;
          } catch {
            pendingLoginRef.current = null;
            if (idxData.authProvider === 'google') {
              throw new Error(
                `A conta do estudante "${idxData.studentNumber}" (${maskEmailForHint(idxData.loginEmail)}) está ligada à autenticação Google. Clique em "Entrar com Conta Google" abaixo para sincronizar os seus dados neste dispositivo.`
              );
            }
            throw new Error(
              `A sua conta "${idxData.studentNumber}" foi localizada (${maskEmailForHint(idxData.loginEmail)}), mas o acesso automático por senha está temporariamente indisponível neste ambiente. Utilize "Entrar com Conta Google" ou confirme a sua senha.`
            );
          }
        } catch (err) {
          // Re-throw user-facing Auth errors we explicitly constructed above
          if (err instanceof Error && err.message.includes('A conta do estudante')) throw err;
          if (err instanceof Error && err.message.includes('A sua conta')) throw err;
          // Ignore network / permission errors and continue checking remaining keys
        }
      }

      if (emailInvalidCred) {
        throw new Error(
          `E-mail ou senha incorrectos para "${rawIdentifier}". Se criou a conta com Google, clique em "Entrar com Conta Google" abaixo.`
        );
      }

      return false;
    },
    [
      user,
      firebaseUser,
      profile,
      reconcileLocalRegistryFromWorkspaces,
      publishStudentAuthIndex,
      maskEmailForHint,
    ]
  );

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('A janela de autenticação Google foi fechada antes de concluir o processo. Utilize "Criar Conta" ou Código de Estudante e Senha.');
      }
      if (code === 'auth/popup-blocked') {
        throw new Error('O navegador bloqueou a janela pop-up do Google. Autorize janelas pop-up ou utilize "Criar Conta" abaixo.');
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        throw new Error(
          `A autenticação Google está temporariamente indisponível para este domínio (${host || 'preview'}). Utilize o formulário "Criar Conta" na capa ou entre com o seu Código de Estudante e Senha.`
        );
      }
      throw err;
    }
  };

  const logout = async () => {
    pendingLoginRef.current = null;
    setIsCredentialsConfirmed(false);
    setIsRegisteringProfile(false);
    setAwaitingRegistrationConfirm(false);
    setActiveSessionConfirmed(false);
    setIsDirectorAuthenticated(false);
    setCurrentRole('student');
    setLocalStudentUid(null);
    setActiveLocalStudentUid(null);
    setProfile(null);
    setCurriculum([]);
    setSemesters([]);
    setSubjects([]);
    setHistory([]);
    setAuditLogs([]);
    setUploadedDocuments([]);
    try {
      localStorage.removeItem(ROLE_STORAGE_KEY);
      localStorage.removeItem(DIRECTOR_AUTH_KEY);
    } catch {
      // ignore
    }
    if (firebaseUser) {
      await signOut(auth);
    }
  };

  const switchRole = useCallback((role: UserRole) => {
    setCurrentRole(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // ignore
    }
  }, []);

  const updateDirectorProfile = useCallback((updates: Partial<CourseDirectorProfile>) => {
    setDirectorProfile((prev) => {
      const updated = { ...prev, ...updates };
      try {
        localStorage.setItem(DIRECTOR_PROFILE_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      setRegisteredDirectors((list) => {
        const nextList = list.some((d) => d.id === updated.id || (updated.nuit && d.nuit === updated.nuit))
          ? list.map((d) => (d.id === updated.id || (updated.nuit && d.nuit === updated.nuit) ? { ...d, ...updated } : d))
          : [updated, ...list];
        try {
          localStorage.setItem(REGISTERED_DIRECTORS_STORAGE_KEY, JSON.stringify(nextList));
        } catch {
          // ignore
        }
        return nextList;
      });
      if (auth.currentUser) {
        persistDirectorToDb(updated, auth.currentUser.uid).catch(() => {});
      }
      return updated;
    });
  }, [persistDirectorToDb]);

  const registerDirectorByAdmin = useCallback(
    (director: Omit<CourseDirectorProfile, 'id'> & { id?: string }): CourseDirectorProfile => {
      const cleanNuit = (director.nuit || '').replace(/\s+/g, '');
      const record: CourseDirectorProfile = {
        ...director,
        id: director.id || `dir_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        nuit: cleanNuit,
      };
      setRegisteredDirectors((prev) => {
        const existsIdx = prev.findIndex(
          (d) => d.id === record.id || (cleanNuit && (d.nuit || '').replace(/\s+/g, '') === cleanNuit)
        );
        const next =
          existsIdx >= 0
            ? prev.map((d, idx) => (idx === existsIdx ? { ...d, ...record } : d))
            : [record, ...prev];
        try {
          localStorage.setItem(REGISTERED_DIRECTORS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (auth.currentUser) {
        persistDirectorToDb(record, auth.currentUser.uid).catch(() => {});
      }
      return record;
    },
    [persistDirectorToDb]
  );

  const deleteDirectorByAdmin = useCallback((id: string) => {
    setRegisteredDirectors((prev) => {
      const next = prev.filter((d) => d.id !== id);
      try {
        localStorage.setItem(REGISTERED_DIRECTORS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (auth.currentUser) {
      deleteDoc(doc(db, 'directors', sanitizeId(id))).catch(() => {});
    }
  }, []);

  const updateCourseManagement = useCallback((updates: Partial<CourseManagementData>) => {
    setCourseManagement((prev) => {
      const updated = { ...prev, ...updates };
      try {
        localStorage.setItem(COURSE_MGMT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      if (auth.currentUser) {
        persistCourseSettingsToDb(updated, auth.currentUser.uid).catch(() => {});
      }
      return updated;
    });
  }, [persistCourseSettingsToDb]);

  const addLecturer = useCallback(
    async (input: Omit<LecturerRecord, 'id' | 'assignedCourseCodes'>): Promise<LecturerRecord> => {
      const newLec: LecturerRecord = {
        ...input,
        id: `lec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        assignedCourseCodes: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setLecturers((prev) => {
        const next = [newLec, ...prev];
        try {
          localStorage.setItem(LECTURERS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (auth.currentUser) {
        await persistLecturerToDb(newLec, auth.currentUser.uid).catch(() => {});
      }
      return newLec;
    },
    [persistLecturerToDb]
  );

  const updateLecturer = useCallback(async (id: string, updates: Partial<LecturerRecord>) => {
    let updatedLec: LecturerRecord | null = null;
    setLecturers((prev) => {
      const next = prev.map((l) => {
        if (l.id !== id) return l;
        updatedLec = { ...l, ...updates, updatedAt: new Date().toISOString() };
        return updatedLec;
      });
      try {
        localStorage.setItem(LECTURERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (auth.currentUser && updatedLec) {
      await persistLecturerToDb(updatedLec, auth.currentUser.uid).catch(() => {});
    }
  }, [persistLecturerToDb]);

  const deleteLecturer = useCallback(async (id: string) => {
    setLecturers((prev) => {
      const next = prev.filter((l) => l.id !== id);
      try {
        localStorage.setItem(LECTURERS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    let removedIds: string[] = [];
    setSubjectAssignments((prev) => {
      removedIds = prev.filter((a) => a.primaryLecturerId === id).map((a) => a.id);
      const next = prev.filter((a) => a.primaryLecturerId !== id);
      try {
        localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (auth.currentUser) {
      await deleteDoc(doc(db, 'lecturers', sanitizeId(id))).catch(() => {});
      for (const asgId of removedIds) {
        await deleteDoc(doc(db, 'subjectAssignments', sanitizeId(asgId))).catch(() => {});
      }
    }
  }, []);

  const assignLecturerToSubject = useCallback(
    async (params: {
      courseCode: string;
      courseName: string;
      semesterNumber: number;
      lecturerId: string;
      lecturerName: string;
      lecturerCategory: string;
      lecturerContact: string;
      turma?: string;
      assistantLecturerName?: string;
    }) => {
      const {
        courseCode,
        courseName,
        semesterNumber,
        lecturerId,
        lecturerName,
        lecturerCategory,
        lecturerContact,
        turma = 'Turma A',
        assistantLecturerName = '',
      } = params;

      const codeNorm = courseCode.trim().toUpperCase();

      const newAssignment: SubjectLecturerAssignment = {
        id: `asg_${codeNorm}_${Date.now()}`,
        courseCode: codeNorm,
        courseName: courseName.trim(),
        semesterNumber,
        academicYear: courseManagement.academicCalendarYear || String(new Date().getFullYear()),
        turma: turma.trim() || 'Turma A',
        primaryLecturerId: lecturerId,
        primaryLecturerName: lecturerName.trim(),
        primaryLecturerCategory: lecturerCategory.trim(),
        primaryLecturerContact: lecturerContact.trim(),
        assistantLecturerName: assistantLecturerName.trim() || undefined,
        isLockedByDirector: true,
        assignedAt: new Date().toISOString(),
        assignedByDirector: directorProfile.fullName,
      };

      setSubjectAssignments((prev) => {
        const filtered = prev.filter((a) => a.courseCode.toUpperCase() !== codeNorm);
        const next = [newAssignment, ...filtered];
        try {
          localStorage.setItem(ASSIGNMENTS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      setLecturers((prev) => {
        const next = prev.map((l) => {
          const codes = new Set(l.assignedCourseCodes.map((c) => c.toUpperCase()));
          if (l.id === lecturerId) {
            codes.add(codeNorm);
          } else {
            codes.delete(codeNorm);
          }
          return { ...l, assignedCourseCodes: Array.from(codes) };
        });
        try {
          localStorage.setItem(LECTURERS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      setSubjects((prev) => {
        return prev.map((s) => {
          if (s.courseCode.toUpperCase() === codeNorm || s.courseName.toLowerCase() === courseName.toLowerCase()) {
            return {
              ...s,
              lecturerName: lecturerName.trim(),
              lecturerCategory: lecturerCategory.trim(),
              lecturerContact: lecturerContact.trim(),
              lecturerLockedByDirector: true,
            };
          }
          return s;
        });
      });

      if (auth.currentUser) {
        const uid = auth.currentUser.uid;
        await persistAssignmentToDb(newAssignment, uid).catch(() => {});
        try {
          const matchSubj = subjects.find(
            (s) => s.courseCode.toUpperCase() === codeNorm || s.courseName.toLowerCase() === courseName.toLowerCase()
          );
          if (matchSubj) {
            await updateDoc(doc(db, 'students', uid, 'semesterSubjects', matchSubj.id), {
              lecturerName: lecturerName.trim(),
              lecturerCategory: lecturerCategory.trim(),
              lecturerContact: lecturerContact.trim(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // non-blocking
        }
      }
    },
    [courseManagement.academicCalendarYear, directorProfile.fullName, subjects, persistAssignmentToDb]
  );

  const loadCurriculumTemplate = useCallback(async (templateKey: string) => {
    if (!user || !profile) throw new Error('Perfil não encontrado.');
    const tpl = CURRICULUM_TEMPLATES[templateKey];
    if (!tpl) return;
    const uid = user.uid;
    const maxSem = profile.totalSemesters;

    const existingCodes = new Set(curriculum.map((c) => c.code.toUpperCase()));
    const coursesToAdd: CurriculumTemplateCourse[] = tpl.courses.filter(
      (c) => c.semesterNumber <= maxSem && !existingCodes.has(c.code.toUpperCase())
    );

    if (!firebaseUser) {
      const localAdded: CurriculumCourse[] = coursesToAdd.map((c) => ({
        id: sanitizeId(`cc_${c.semesterNumber}_${c.code}`),
        uid,
        code: c.code,
        name: c.name,
        semesterNumber: c.semesterNumber,
        credits: c.credits,
        workloadHours: c.workloadHours,
        courseType: c.courseType,
        prerequisites: c.prerequisites,
      }));
      setCurriculum((prev) =>
        [...prev, ...localAdded].sort(
          (a, b) => a.semesterNumber - b.semesterNumber || a.code.localeCompare(b.code)
        )
      );
      await writeAuditLog(
        'PLANO_CURRICULAR_CARREGADO',
        `Carregado modelo curricular "${tpl.label}" (${coursesToAdd.length} cadeiras).`,
        profile.currentSemester
      );
      return;
    }

    const batch = writeBatch(db);
    for (const c of coursesToAdd) {
      const cid = sanitizeId(`cc_${c.semesterNumber}_${c.code}`);
      batch.set(doc(db, 'students', uid, 'curriculumCourses', cid), {
        uid,
        code: c.code,
        name: c.name,
        semesterNumber: c.semesterNumber,
        credits: c.credits,
        workloadHours: c.workloadHours,
        courseType: c.courseType,
        prerequisites: c.prerequisites,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await writeAuditLog(
        'PLANO_CURRICULAR_CARREGADO',
        `Carregado modelo curricular "${tpl.label}" (${coursesToAdd.length} cadeiras).`,
        profile.currentSemester
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/curriculumCourses`);
    }
  }, [user, firebaseUser, profile, curriculum, writeAuditLog]);

  const loginAsDirector = useCallback(
    async (identifier: string, password?: string): Promise<boolean> => {
      const cleanId = identifier.trim().replace(/\s+/g, '');
      const cleanPwd = (password || '').trim();
      if (!cleanId) return false;

      // 1. Procurar nos Diretores de Curso registados pelo Administrador (por NUIT ou e-mail)
      const matchedDirector = registeredDirectors.find((d) => {
        const dNuit = (d.nuit || '').replace(/\s+/g, '');
        return (
          (dNuit && dNuit === cleanId) ||
          d.email.trim().toLowerCase() === cleanId.toLowerCase()
        );
      });

      if (matchedDirector) {
        if (matchedDirector.password && cleanPwd !== matchedDirector.password) {
          return false;
        }
        setDirectorProfile(matchedDirector);
        setCourseManagement((prev) => {
          const updated: CourseManagementData = {
            ...prev,
            courseId: matchedDirector.courseId || prev.courseId,
            courseName: matchedDirector.courseName || prev.courseName,
            degree: matchedDirector.academicDegree || prev.degree,
            universityName: matchedDirector.universityName || prev.universityName,
            universityAcronym: matchedDirector.universityAcronym || prev.universityAcronym,
            facultyName: matchedDirector.facultyName || prev.facultyName,
            directorName: matchedDirector.fullName || prev.directorName,
            directorTitle: matchedDirector.title || prev.directorTitle,
            directorEmail: matchedDirector.email || prev.directorEmail,
            directorPhone: matchedDirector.phone || prev.directorPhone,
          };
          try {
            localStorage.setItem(COURSE_MGMT_STORAGE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
        try {
          localStorage.setItem(DIRECTOR_PROFILE_STORAGE_KEY, JSON.stringify(matchedDirector));
        } catch {
          // ignore
        }
      } else {
        // 2. Procurar nos Docentes registados com NUIT
        const matchedLecturer = lecturers.find((l) => {
          const lNuit = (l.nuit || '').replace(/\s+/g, '');
          return lNuit && lNuit === cleanId;
        });
        if (!matchedLecturer) {
          return false;
        }
        if (matchedLecturer.password && cleanPwd !== matchedLecturer.password) {
          return false;
        }
        const lecturerAsDirector: CourseDirectorProfile = {
          ...directorProfile,
          id: matchedLecturer.id,
          fullName: matchedLecturer.fullName,
          title: matchedLecturer.academicTitle,
          nuit: matchedLecturer.nuit,
          email: matchedLecturer.email,
          phone: matchedLecturer.phone,
          department: matchedLecturer.department,
        };
        setDirectorProfile(lecturerAsDirector);
        try {
          localStorage.setItem(DIRECTOR_PROFILE_STORAGE_KEY, JSON.stringify(lecturerAsDirector));
        } catch {
          // ignore
        }
      }

      setCurrentRole('director');
      setIsDirectorAuthenticated(true);
      try {
        localStorage.setItem(ROLE_STORAGE_KEY, 'director');
        localStorage.setItem(DIRECTOR_AUTH_KEY, 'true');
      } catch {
        // ignore
      }

      if (curriculum.length === 0 && user && profile) {
        try {
          await loadCurriculumTemplate('informatica_aplicada');
        } catch {
          // non-blocking
        }
      }
      return true;
    },
    [curriculum.length, directorProfile, lecturers, loadCurriculumTemplate, profile, registeredDirectors, user]
  );

  const logoutDirector = useCallback(() => {
    setIsDirectorAuthenticated(false);
    setCurrentRole('student');
    try {
      localStorage.removeItem(DIRECTOR_AUTH_KEY);
      localStorage.setItem(ROLE_STORAGE_KEY, 'student');
    } catch {
      // ignore
    }
  }, []);

  const loginAsAdmin = useCallback((identifier: string, password: string): boolean => {
    const cleanId = identifier.trim();
    const compactId = cleanId.replace(/\s+/g, '');
    const cleanPwd = password.trim();

    const matchesId =
      compactId === SYSTEM_ADMIN_PROFILE.nuit ||
      compactId.toLowerCase() === 'admin' ||
      cleanId.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase();

    if (!matchesId || cleanPwd !== SYSTEM_ADMIN_PROFILE.password) {
      return false;
    }

    setIsAdminAuthenticated(true);
    setIsDirectorAuthenticated(false);
    setCurrentRole('admin');
    try {
      localStorage.setItem(ADMIN_AUTH_KEY, 'true');
      localStorage.removeItem(DIRECTOR_AUTH_KEY);
      localStorage.setItem(ROLE_STORAGE_KEY, 'admin');
    } catch {
      // ignore
    }
    return true;
  }, []);

  const logoutAdmin = useCallback(() => {
    setIsAdminAuthenticated(false);
    setCurrentRole('student');
    try {
      localStorage.removeItem(ADMIN_AUTH_KEY);
      localStorage.setItem(ROLE_STORAGE_KEY, 'student');
    } catch {
      // ignore
    }
  }, []);

  const isCurriculumPlanDisabled = useCallback(
    (courseId?: string, courseName?: string): boolean => {
      const disabled = new Set(hiddenCatalog.disabledCurriculumKeys);
      if (disabled.size === 0) return false;
      if (courseId && (disabled.has(courseId) || disabled.has(sanitizeId(courseId)))) {
        return true;
      }
      if (courseName) {
        const sName = sanitizeId(courseName);
        if (sName && disabled.has(sName)) return true;
      }
      return false;
    },
    [hiddenCatalog.disabledCurriculumKeys]
  );

  const saveCourseCurriculumPlan = useCallback(
    (
      courseKey: string,
      courseName: string,
      courses: StoredCoursePlanItem[],
      options?: { universityAcronym?: string; sourceFileName?: string }
    ) => {
      const safeKey = sanitizeId(courseKey) || sanitizeId(courseName) || 'custom_course';
      const safeNameKey = sanitizeId(courseName);
      const entry: StoredCoursePlan = {
        courseKey: safeKey,
        courseName: courseName.trim(),
        universityAcronym: options?.universityAcronym,
        sourceFileName: options?.sourceFileName,
        updatedAt: new Date().toISOString(),
        courses,
      };
      setCustomCoursePlans((prev) => {
        const next = { ...prev, [safeKey]: entry };
        saveCustomCoursePlansLocal(next);
        return next;
      });
      // Re-enable if this course plan was previously deleted/disabled
      const keysToClear = new Set([courseKey, safeKey, safeNameKey].filter(Boolean));
      if (hiddenCatalogRef.current.disabledCurriculumKeys.some((k) => keysToClear.has(k))) {
        const nextHidden: HiddenCatalogConfig = {
          ...hiddenCatalogRef.current,
          disabledCurriculumKeys: hiddenCatalogRef.current.disabledCurriculumKeys.filter(
            (k) => !keysToClear.has(k)
          ),
        };
        hiddenCatalogRef.current = nextHidden;
        setHiddenCatalog(nextHidden);
        saveHiddenCatalogLocal(nextHidden);
        const fbUser = auth.currentUser;
        if (
          fbUser?.emailVerified &&
          fbUser.email?.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
        ) {
          persistHiddenCatalogToDb(nextHidden, fbUser.uid).catch(() => {});
        }
      }
      if (auth.currentUser) {
        persistCurriculumPlanToDb(entry, auth.currentUser.uid).catch(() => {});
      }
    },
    [persistCurriculumPlanToDb, persistHiddenCatalogToDb]
  );

  const deleteCourseCurriculumPlan = useCallback(
    async (courseKey: string, courseName?: string): Promise<void> => {
      if (!isAdminAuthenticated || currentRole !== 'admin') {
        throw new Error('Apenas o Administrador do Sistema pode excluir planos curriculares.');
      }
      const safeKey = sanitizeId(courseKey);
      const safeNameKey = courseName ? sanitizeId(courseName) : '';
      const normName = (courseName || '').trim().toLowerCase();

      const keysToDelete = new Set<string>();
      if (courseKey) keysToDelete.add(courseKey);
      if (safeKey) keysToDelete.add(safeKey);
      if (safeNameKey) keysToDelete.add(safeNameKey);

      setCustomCoursePlans((prev) => {
        const next: Record<string, StoredCoursePlan> = {};
        for (const [k, plan] of Object.entries(prev)) {
          const matchesKey = keysToDelete.has(k) || keysToDelete.has(plan.courseKey);
          const matchesName = normName && plan.courseName.trim().toLowerCase() === normName;
          if (matchesKey || matchesName) {
            keysToDelete.add(k);
            if (plan.courseKey) keysToDelete.add(plan.courseKey);
          } else {
            next[k] = plan;
          }
        }
        saveCustomCoursePlansLocal(next);
        return next;
      });

      const keysToDisable = Array.from(keysToDelete).filter(Boolean);
      const nextDisabled = Array.from(
        new Set([...hiddenCatalogRef.current.disabledCurriculumKeys, ...keysToDisable])
      );
      const nextHidden: HiddenCatalogConfig = {
        ...hiddenCatalogRef.current,
        disabledCurriculumKeys: nextDisabled,
      };
      hiddenCatalogRef.current = nextHidden;
      setHiddenCatalog(nextHidden);
      saveHiddenCatalogLocal(nextHidden);

      const fbUser = auth.currentUser;
      const isOwnerSignedIn = Boolean(
        fbUser?.emailVerified &&
          fbUser.email?.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
      );
      if (isOwnerSignedIn && fbUser) {
        for (const key of keysToDisable) {
          const sKey = sanitizeId(key);
          if (!sKey) continue;
          try {
            await deleteDoc(doc(db, 'curriculumPlans', sKey));
          } catch {
            // ignore missing doc
          }
        }
        await persistHiddenCatalogToDb(nextHidden, fbUser.uid);
      }
    },
    [isAdminAuthenticated, currentRole, persistHiddenCatalogToDb]
  );

  const getCourseCurriculumPlan = useCallback(
    (courseId?: string, courseName?: string): StoredCoursePlan | null => {
      if (courseId) {
        const byId = customCoursePlans[courseId] || customCoursePlans[sanitizeId(courseId)];
        if (byId) return byId;
      }
      if (courseName) {
        const normName = courseName.trim().toLowerCase();
        const found = Object.values(customCoursePlans).find(
          (p) => p.courseName.trim().toLowerCase() === normName
        );
        if (found) return found;
      }
      return null;
    },
    [customCoursePlans]
  );

  const getLevelPerformanceReport = useCallback(
    (level: number): LevelPerformanceReport => {
      const assignmentsMap = new Map<string, { lecturerName: string; lecturerCategory: string }>();
      subjectAssignments.forEach((a) => {
        assignmentsMap.set(a.courseCode.toUpperCase(), {
          lecturerName: a.primaryLecturerName,
          lecturerCategory: a.primaryLecturerCategory,
        });
      });

      return generateLevelPerformanceReport({
        level,
        academicYear: courseManagement.academicCalendarYear || String(new Date().getFullYear()),
        curriculum,
        subjects,
        history,
        assignmentsMap,
      });
    },
    [courseManagement.academicCalendarYear, curriculum, history, subjectAssignments, subjects]
  );

  const createUniversity = async (
    name: string,
    acronym: string,
    options?: { provinceId?: string; districtId?: string; logoUrl?: string }
  ): Promise<CatalogUniversity> => {
    const univId = sanitizeId(`univ_${acronym}_${Date.now().toString(36)}`);
    const cleanLogo = options?.logoUrl ? options.logoUrl.slice(0, 120000) : '';
    const created: CatalogUniversity = {
      id: univId,
      name: name.trim(),
      acronym: acronym.trim().toUpperCase(),
      logoUrl: cleanLogo || undefined,
      provinceId: options?.provinceId,
      districtId: options?.districtId,
      faculties: [],
      isCustom: true,
    };

    if (!firebaseUser) {
      setCustomUniversities((prev) => {
        const next = [...prev, created];
        saveCustomUniversitiesLocal(next);
        return next;
      });
      return created;
    }

    const path = `universities/${univId}`;
    try {
      const docData: Record<string, unknown> = {
        name: name.trim().slice(0, 180),
        acronym: acronym.trim().toUpperCase().slice(0, 24),
        isActive: true,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (options?.provinceId) docData.provinceId = options.provinceId.slice(0, 80);
      if (options?.districtId) docData.districtId = options.districtId.slice(0, 80);
      if (cleanLogo) docData.logoUrl = cleanLogo;

      await setDoc(doc(db, 'universities', univId), docData);
      setCustomUniversities((prev) => {
        const next = [...prev, created];
        saveCustomUniversitiesLocal(next);
        return next;
      });
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateUniversityLogo = async (universityId: string, logoUrl: string): Promise<void> => {
    if (!user) throw new Error('Sessão não iniciada.');
    const cleanLogo = logoUrl.slice(0, 120000);
    setCustomUniversities((prev) => {
      const next = prev.map((u) => (u.id === universityId ? { ...u, logoUrl: cleanLogo } : u));
      saveCustomUniversitiesLocal(next);
      return next;
    });

    if (!firebaseUser) {
      if (profile && profile.universityId === universityId) {
        setProfile((prev) => (prev ? { ...prev, universityLogoUrl: cleanLogo } : prev));
      }
      return;
    }

    // Update the shared catalog university if user owns it (best-effort)
    try {
      await updateDoc(doc(db, 'universities', universityId), {
        logoUrl: cleanLogo,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Built-in or owned by another user; still apply to student's enrolled profile below
    }

    if (profile && profile.universityId === universityId) {
      const path = `students/${firebaseUser.uid}`;
      try {
        await updateDoc(doc(db, 'students', firebaseUser.uid), {
          universityLogoUrl: cleanLogo,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    }
  };

  const deleteUniversity = async (universityId: string): Promise<void> => {
    if (!isAdminAuthenticated || currentRole !== 'admin') {
      throw new Error('Apenas o Administrador do Sistema pode excluir instituições.');
    }
    const cleanUnivId = sanitizeId(universityId);
    if (!cleanUnivId) throw new Error('Identificador de instituição inválido.');

    const targetFromView = universities.find((u) => u.id === cleanUnivId);
    const targetFromBuiltin = BUILTIN_UNIVERSITIES.find((u) => u.id === cleanUnivId);
    const facultyIdsToClean = Array.from(
      new Set([
        ...(targetFromView?.faculties.map((f) => f.id) || []),
        ...(targetFromBuiltin?.faculties.map((f) => f.id) || []),
      ])
    );

    // Remove from local custom universities
    setCustomUniversities((prev) => {
      const next = prev.filter((u) => u.id !== cleanUnivId);
      saveCustomUniversitiesLocal(next);
      return next;
    });

    // If it exists in built-in catalog, record in hiddenCatalog so it stays excluded
    let nextHidden = hiddenCatalogRef.current;
    if (targetFromBuiltin && !nextHidden.universityIds.includes(cleanUnivId)) {
      nextHidden = {
        ...nextHidden,
        universityIds: [...nextHidden.universityIds, cleanUnivId],
      };
      hiddenCatalogRef.current = nextHidden;
      setHiddenCatalog(nextHidden);
      saveHiddenCatalogLocal(nextHidden);
    }

    const fbUser = auth.currentUser;
    const isOwnerSignedIn = Boolean(
      fbUser?.emailVerified &&
        fbUser.email?.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
    );
    if (isOwnerSignedIn && fbUser) {
      try {
        const facSnap = await getDocs(query(collection(db, 'universities', cleanUnivId, 'faculties'), limit(100)));
        const allFacIds = new Set([...facultyIdsToClean, ...facSnap.docs.map((d) => d.id)]);
        for (const facId of allFacIds) {
          const crsSnap = await getDocs(
            query(collection(db, 'universities', cleanUnivId, 'faculties', facId, 'courses'), limit(100))
          );
          for (const cDoc of crsSnap.docs) {
            await deleteDoc(cDoc.ref);
          }
          await deleteDoc(doc(db, 'universities', cleanUnivId, 'faculties', facId)).catch(() => {});
        }
        await deleteDoc(doc(db, 'universities', cleanUnivId)).catch(() => {});
        if (targetFromBuiltin) {
          await persistHiddenCatalogToDb(nextHidden, fbUser.uid);
        }
        await loadCustomCatalog();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `universities/${cleanUnivId}`);
      }
    }
  };

  const createFaculty = async (universityId: string, name: string): Promise<CatalogFaculty> => {
    const facultyId = sanitizeId(`fac_${name}_${Date.now().toString(36)}`);
    const created: CatalogFaculty = {
      id: facultyId,
      universityId,
      name: name.trim(),
      courses: [],
      isCustom: true,
    };

    if (!firebaseUser) {
      setCustomUniversities((prev) => {
        const builtinUniv = BUILTIN_UNIVERSITIES.find((u) => u.id === universityId);
        let next: CatalogUniversity[];
        if (prev.some((u) => u.id === universityId)) {
          next = prev.map((u) =>
            u.id === universityId ? { ...u, faculties: [...u.faculties, created] } : u
          );
        } else if (builtinUniv) {
          next = [
            ...prev,
            {
              ...builtinUniv,
              faculties: [...builtinUniv.faculties, created],
              isCustom: true,
            },
          ];
        } else {
          next = prev;
        }
        saveCustomUniversitiesLocal(next);
        return next;
      });
      return created;
    }

    // Ensure parent university exists in Firestore if it came from builtin catalog
    const builtinUniv = BUILTIN_UNIVERSITIES.find((u) => u.id === universityId);
    if (builtinUniv) {
      const uRef = doc(db, 'universities', universityId);
      const uSnap = await getDoc(uRef).catch(() => null);
      if (!uSnap || !uSnap.exists()) {
        await setDoc(uRef, {
          name: builtinUniv.name,
          acronym: builtinUniv.acronym,
          isActive: true,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    const path = `universities/${universityId}/faculties/${facultyId}`;
    try {
      await setDoc(doc(db, 'universities', universityId, 'faculties', facultyId), {
        universityId,
        name: name.trim().slice(0, 180),
        isActive: true,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await loadCustomCatalog();
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const deleteFaculty = async (universityId: string, facultyId: string): Promise<void> => {
    if (!isAdminAuthenticated || currentRole !== 'admin') {
      throw new Error('Apenas o Administrador do Sistema pode excluir faculdades.');
    }
    const cleanUnivId = sanitizeId(universityId);
    const cleanFacId = sanitizeId(facultyId);
    if (!cleanUnivId || !cleanFacId) throw new Error('Identificador de faculdade inválido.');

    setCustomUniversities((prev) => {
      const next = prev.map((u) =>
        u.id === cleanUnivId
          ? { ...u, faculties: u.faculties.filter((f) => f.id !== cleanFacId) }
          : u
      );
      saveCustomUniversitiesLocal(next);
      return next;
    });

    const isBuiltinFaculty = BUILTIN_UNIVERSITIES.some(
      (u) => u.id === cleanUnivId && u.faculties.some((f) => f.id === cleanFacId)
    );
    let nextHidden = hiddenCatalogRef.current;
    if (isBuiltinFaculty && !nextHidden.facultyIds.includes(cleanFacId)) {
      nextHidden = {
        ...nextHidden,
        facultyIds: [...nextHidden.facultyIds, cleanFacId],
      };
      hiddenCatalogRef.current = nextHidden;
      setHiddenCatalog(nextHidden);
      saveHiddenCatalogLocal(nextHidden);
    }

    const fbUser = auth.currentUser;
    const isOwnerSignedIn = Boolean(
      fbUser?.emailVerified &&
        fbUser.email?.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
    );
    if (isOwnerSignedIn && fbUser) {
      try {
        const crsSnap = await getDocs(
          query(collection(db, 'universities', cleanUnivId, 'faculties', cleanFacId, 'courses'), limit(100))
        );
        for (const cDoc of crsSnap.docs) {
          await deleteDoc(cDoc.ref);
        }
        await deleteDoc(doc(db, 'universities', cleanUnivId, 'faculties', cleanFacId)).catch(() => {});
        if (isBuiltinFaculty) {
          await persistHiddenCatalogToDb(nextHidden, fbUser.uid);
        }
        await loadCustomCatalog();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `universities/${cleanUnivId}/faculties/${cleanFacId}`);
      }
    }
  };

  const createCourse = async (
    universityId: string,
    facultyId: string,
    data: { name: string; academicDegree: string; durationYears: number; totalSemesters: number; regime?: StudyRegime }
  ): Promise<CatalogCourse> => {
    const courseId = sanitizeId(`crs_${data.name}_${Date.now().toString(36)}`);
    const created: CatalogCourse = {
      id: courseId,
      universityId,
      facultyId,
      name: data.name.trim(),
      academicDegree: data.academicDegree.trim(),
      durationYears: Number(data.durationYears),
      totalSemesters: Number(data.totalSemesters),
      regime: data.regime || 'Laboral',
      isCustom: true,
    };

    if (!firebaseUser) {
      setCustomUniversities((prev) => {
        const builtinUniv = BUILTIN_UNIVERSITIES.find((u) => u.id === universityId);
        let next = [...prev];
        if (!next.some((u) => u.id === universityId) && builtinUniv) {
          next.push({
            ...builtinUniv,
            faculties: builtinUniv.faculties.map((f) => ({ ...f, courses: [...f.courses] })),
            isCustom: true,
          });
        }
        next = next.map((u) => {
          if (u.id !== universityId) return u;
          const facExists = u.faculties.some((f) => f.id === facultyId);
          if (!facExists) {
            const bFac = builtinUniv?.faculties.find((f) => f.id === facultyId);
            if (!bFac) return u;
            return {
              ...u,
              faculties: [...u.faculties, { ...bFac, courses: [...bFac.courses, created], isCustom: true }],
            };
          }
          return {
            ...u,
            faculties: u.faculties.map((f) =>
              f.id === facultyId ? { ...f, courses: [...f.courses, created] } : f
            ),
          };
        });
        saveCustomUniversitiesLocal(next);
        return next;
      });
      return created;
    }

    // Ensure parent university & faculty exist in Firestore if from builtin catalog
    const builtinUniv = BUILTIN_UNIVERSITIES.find((u) => u.id === universityId);
    if (builtinUniv) {
      const uRef = doc(db, 'universities', universityId);
      const uSnap = await getDoc(uRef).catch(() => null);
      if (!uSnap || !uSnap.exists()) {
        await setDoc(uRef, {
          name: builtinUniv.name,
          acronym: builtinUniv.acronym,
          isActive: true,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      const builtinFac = builtinUniv.faculties.find((f) => f.id === facultyId);
      if (builtinFac) {
        const fRef = doc(db, 'universities', universityId, 'faculties', facultyId);
        const fSnap = await getDoc(fRef).catch(() => null);
        if (!fSnap || !fSnap.exists()) {
          await setDoc(fRef, {
            universityId,
            name: builtinFac.name,
            isActive: true,
            createdBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    }

    const path = `universities/${universityId}/faculties/${facultyId}/courses/${courseId}`;
    try {
      await setDoc(doc(db, 'universities', universityId, 'faculties', facultyId, 'courses', courseId), {
        universityId,
        facultyId,
        name: data.name.trim().slice(0, 180),
        academicDegree: data.academicDegree.trim().slice(0, 60),
        durationYears: Number(data.durationYears),
        totalSemesters: Number(data.totalSemesters),
        regime: data.regime || 'Laboral',
        isActive: true,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await loadCustomCatalog();
      return created;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const deleteCourse = async (
    universityId: string,
    facultyId: string,
    courseId: string
  ): Promise<void> => {
    if (!isAdminAuthenticated || currentRole !== 'admin') {
      throw new Error('Apenas o Administrador do Sistema pode excluir cursos.');
    }
    const cleanUnivId = sanitizeId(universityId);
    const cleanFacId = sanitizeId(facultyId);
    const cleanCourseId = sanitizeId(courseId);
    if (!cleanUnivId || !cleanFacId || !cleanCourseId) {
      throw new Error('Identificador de curso inválido.');
    }

    setCustomUniversities((prev) => {
      const next = prev.map((u) =>
        u.id === cleanUnivId
          ? {
              ...u,
              faculties: u.faculties.map((f) =>
                f.id === cleanFacId
                  ? { ...f, courses: f.courses.filter((c) => c.id !== cleanCourseId) }
                  : f
              ),
            }
          : u
      );
      saveCustomUniversitiesLocal(next);
      return next;
    });

    // Clean any custom curriculum plan strictly keyed by this courseId
    setCustomCoursePlans((prev) => {
      if (!prev[cleanCourseId]) return prev;
      const next = { ...prev };
      delete next[cleanCourseId];
      saveCustomCoursePlansLocal(next);
      return next;
    });

    const isBuiltinCourse = BUILTIN_UNIVERSITIES.some(
      (u) =>
        u.id === cleanUnivId &&
        u.faculties.some(
          (f) => f.id === cleanFacId && f.courses.some((c) => c.id === cleanCourseId)
        )
    );
    let nextHidden = hiddenCatalogRef.current;
    if (isBuiltinCourse && !nextHidden.courseIds.includes(cleanCourseId)) {
      nextHidden = {
        ...nextHidden,
        courseIds: [...nextHidden.courseIds, cleanCourseId],
      };
      hiddenCatalogRef.current = nextHidden;
      setHiddenCatalog(nextHidden);
      saveHiddenCatalogLocal(nextHidden);
    }

    const fbUser = auth.currentUser;
    const isOwnerSignedIn = Boolean(
      fbUser?.emailVerified &&
        fbUser.email?.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase()
    );
    if (isOwnerSignedIn && fbUser) {
      try {
        await deleteDoc(
          doc(db, 'universities', cleanUnivId, 'faculties', cleanFacId, 'courses', cleanCourseId)
        ).catch(() => {});
        await deleteDoc(doc(db, 'curriculumPlans', cleanCourseId)).catch(() => {});
        if (isBuiltinCourse) {
          await persistHiddenCatalogToDb(nextHidden, fbUser.uid);
        }
        await loadCustomCatalog();
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `universities/${cleanUnivId}/faculties/${cleanFacId}/courses/${cleanCourseId}`
        );
      }
    }
  };

  const registerStudentProfileForTarget = async (
    targetUid: string,
    targetMode: 'firebase' | 'local',
    input: Omit<StudentProfile, 'uid' | 'currentSemester' | 'curriculumLoaded' | 'courseCompleted' | 'createdAt' | 'updatedAt'>
  ) => {
    const uid = targetUid;
    const path = `students/${uid}`;

    const fullName = (input.fullName || '').trim().slice(0, 140);
    const studentNumber = (input.studentNumber || '').trim().toUpperCase().slice(0, 40);
    const idDocumentNumber = (input.idDocumentNumber || '').trim().slice(0, 40);
    const rawBirthDate = (input.birthDate || '').trim();
    const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(rawBirthDate) ? rawBirthDate : '2000-01-01';
    const gender = (['Masculino', 'Feminino', 'Outro'].includes(input.gender) ? input.gender : 'Outro') as StudentProfile['gender'];
    const phone = (input.phone || '').trim().slice(0, 30);
    const email = (input.email || firebaseUser?.email || '').trim().slice(0, 150);
    const address = (input.address || '').trim().slice(0, 250);
    const photoUrl = typeof input.photoUrl === 'string' && input.photoUrl.length <= 120000 ? input.photoUrl : '';
    const universityId = sanitizeId(input.universityId || 'univ_custom') || 'univ_custom';
    const universityName = (input.universityName || '').trim().slice(0, 180);
    const universityAcronym = (input.universityAcronym || '').trim().slice(0, 24);
    const facultyId = sanitizeId(input.facultyId || 'fac_custom') || 'fac_custom';
    const facultyName = (input.facultyName || '').trim().slice(0, 180);
    const courseId = sanitizeId(input.courseId || 'crs_custom') || 'crs_custom';
    const courseName = (input.courseName || '').trim().slice(0, 180);
    const academicDegree = (input.academicDegree || 'Licenciatura').trim().slice(0, 60);
    const courseDurationYears = Math.min(10, Math.max(1, Math.round(Number(input.courseDurationYears) || 4)));
    const totalSemesters = Math.min(20, Math.max(1, Math.round(Number(input.totalSemesters) || 8)));
    const admissionYear = Math.min(2100, Math.max(1980, Math.round(Number(input.admissionYear) || new Date().getFullYear())));

    if (fullName.length < 2) throw new Error('O nome completo deve ter pelo menos 2 caracteres.');
    if (studentNumber.length < 2) throw new Error('O código de estudante deve ter pelo menos 2 caracteres.');
    if (idDocumentNumber.length < 4) throw new Error('O número de BI/Passaporte deve ter pelo menos 4 caracteres.');
    if (phone.length < 6) throw new Error('O número de telefone deve ter pelo menos 6 dígitos.');
    if (email.length < 5 || !email.includes('@')) throw new Error('Introduza um endereço de e-mail válido.');
    if (address.length < 3) throw new Error('O endereço deve ter pelo menos 3 caracteres.');
    if (universityName.length < 2 || universityAcronym.length < 1) throw new Error('Dados da instituição inválidos.');
    if (facultyName.length < 2 || courseName.length < 2) throw new Error('Dados da faculdade ou curso inválidos.');

    const normalizedProfileFields: Record<string, unknown> = {
      fullName,
      studentNumber,
      idDocumentNumber,
      birthDate,
      gender,
      phone,
      address,
      photoUrl,
      universityId,
      universityName,
      universityAcronym,
      facultyId,
      facultyName,
      courseId,
      courseName,
      academicDegree,
      courseDurationYears,
      totalSemesters,
      admissionYear,
    };

    if (input.provinceId) normalizedProfileFields.provinceId = String(input.provinceId).trim().slice(0, 80);
    if (input.provinceName) normalizedProfileFields.provinceName = String(input.provinceName).trim().slice(0, 120);
    if (input.districtId) normalizedProfileFields.districtId = String(input.districtId).trim().slice(0, 80);
    if (input.districtName) normalizedProfileFields.districtName = String(input.districtName).trim().slice(0, 120);
    if (input.regime && ['Laboral', 'Pós-laboral', 'EAD'].includes(input.regime)) {
      normalizedProfileFields.regime = input.regime;
    }
    if (input.passwordHash) {
      normalizedProfileFields.passwordHash = String(input.passwordHash).trim().slice(0, 128);
    }
    if (typeof input.universityLogoUrl === 'string' && input.universityLogoUrl.length > 0 && input.universityLogoUrl.length <= 120000) {
      normalizedProfileFields.universityLogoUrl = input.universityLogoUrl;
    }
    if (input.curriculumPlanFileName) {
      normalizedProfileFields.curriculumPlanFileName = String(input.curriculumPlanFileName).trim().slice(0, 180);
    }
    if (input.curriculumPlanFileUploadedAt) {
      normalizedProfileFields.curriculumPlanFileUploadedAt = String(input.curriculumPlanFileUploadedAt).trim().slice(0, 40);
    }

    // Match custom admin-uploaded course plan first, then built-in curriculum template (unless deleted by Admin)
    const adminPlan = getCourseCurriculumPlan(courseId, courseName);
    const planDisabled = !adminPlan && isCurriculumPlanDisabled(courseId, courseName);
    const normCourse = courseName.toLowerCase();
    let matchedTpl: { courses: CurriculumTemplateCourse[] } | null = null;
    if (adminPlan && adminPlan.courses.length > 0) {
      matchedTpl = { courses: adminPlan.courses };
    } else if (!planDisabled && (normCourse.includes('informática aplicada') || normCourse.includes('informatica aplicada'))) {
      matchedTpl = CURRICULUM_TEMPLATES.informatica_aplicada;
    } else if (
      !planDisabled &&
      (normCourse.includes('informática') ||
        normCourse.includes('informatica') ||
        normCourse.includes('computação') ||
        normCourse.includes('computacao') ||
        normCourse.includes('software'))
    ) {
      matchedTpl = CURRICULUM_TEMPLATES.informatica;
    } else if (
      !planDisabled &&
      (normCourse.includes('gestão') ||
        normCourse.includes('gestao') ||
        normCourse.includes('economia') ||
        normCourse.includes('administração') ||
        normCourse.includes('administracao'))
    ) {
      matchedTpl = CURRICULUM_TEMPLATES.gestao;
    }

    if (targetMode === 'local') {
      const localProfile: StudentProfile = {
        uid,
        email,
        fullName,
        studentNumber,
        idDocumentNumber,
        birthDate,
        gender,
        phone,
        address,
        photoUrl,
        provinceId: input.provinceId,
        provinceName: input.provinceName,
        districtId: input.districtId,
        districtName: input.districtName,
        universityId,
        universityName,
        universityAcronym,
        universityLogoUrl: normalizedProfileFields.universityLogoUrl as string | undefined,
        facultyId,
        facultyName,
        courseId,
        courseName,
        academicDegree,
        courseDurationYears,
        totalSemesters,
        admissionYear,
        regime: (normalizedProfileFields.regime as StudyRegime | undefined) || 'Laboral',
        passwordHash: normalizedProfileFields.passwordHash as string | undefined,
        curriculumPlanFileName: normalizedProfileFields.curriculumPlanFileName as string | undefined,
        curriculumPlanFileUploadedAt: normalizedProfileFields.curriculumPlanFileUploadedAt as string | undefined,
        currentSemester: 1,
        curriculumLoaded: Boolean(matchedTpl),
        courseCompleted: false,
      };

      const seededCurriculum: CurriculumCourse[] = matchedTpl
        ? matchedTpl.courses
            .filter((c) => c.semesterNumber <= totalSemesters)
            .map((c) => ({
              id: sanitizeId(`cc_${c.semesterNumber}_${c.code}`),
              uid,
              code: c.code.slice(0, 30),
              name: c.name.slice(0, 160),
              semesterNumber: Math.round(c.semesterNumber),
              credits: Number(c.credits),
              workloadHours: Math.round(c.workloadHours),
              courseType: c.courseType,
              prerequisites: c.prerequisites.slice(0, 10),
            }))
        : [];

      const initialAudit: AuditLogEntry = {
        id: `log_${Date.now()}_reg`,
        uid,
        action: 'REGISTO_ESTUDANTE',
        details: `Conta académica criada para ${fullName} (${courseName} - ${universityAcronym}).`,
        semesterNumber: 1,
        createdAt: { seconds: Math.floor(Date.now() / 1000) },
      };

      saveStudentCredential({
        studentNumber,
        passwordHash: input.passwordHash ? String(input.passwordHash).trim().slice(0, 128) : '',
        fullName,
        email,
        phone,
        idDocumentNumber,
        uid,
        courseName,
        universityAcronym,
        lastLoginAt: new Date().toISOString(),
      });

      saveLocalWorkspace(uid, {
        profile: localProfile,
        curriculum: seededCurriculum,
        semesters: [],
        subjects: [],
        history: [],
        auditLogs: [initialAudit],
        uploadedDocuments: [],
      });

      setLocalStudentUid(uid);
      setActiveLocalStudentUid(uid);
      setProfile(localProfile);
      setCurriculum(seededCurriculum);
      setSemesters([]);
      setSubjects([]);
      setHistory([]);
      setAuditLogs([initialAudit]);
      setUploadedDocuments([]);
      setLoadingData(false);
      setAwaitingRegistrationConfirm(true);
      return;
    }

    // Firebase Firestore path
    const studentRef = doc(db, 'students', uid);
    let docAlreadyExists = false;
    try {
      const existingSnap = await getDoc(studentRef);
      docAlreadyExists = existingSnap.exists();
    } catch {
      docAlreadyExists = false;
    }

    try {
      if (docAlreadyExists) {
        await updateDoc(studentRef, {
          ...normalizedProfileFields,
          email,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(studentRef, {
          ...normalizedProfileFields,
          uid,
          email,
          currentSemester: 1,
          curriculumLoaded: false,
          courseCompleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, docAlreadyExists ? OperationType.UPDATE : OperationType.CREATE, path);
    }

    saveStudentCredential({
      studentNumber,
      passwordHash: input.passwordHash ? String(input.passwordHash).trim().slice(0, 128) : '',
      fullName,
      email,
      phone,
      idDocumentNumber,
      uid,
      courseName,
      universityAcronym,
      lastLoginAt: new Date().toISOString(),
    });

    if (matchedTpl) {
      const coursesPath = `students/${uid}/curriculumCourses`;
      try {
        const existingCurrSnap = await getDocs(
          query(collection(db, 'students', uid, 'curriculumCourses'), where('uid', '==', uid), limit(120))
        ).catch(() => null);
        const existingIds = new Set(existingCurrSnap ? existingCurrSnap.docs.map((d) => d.id) : []);

        const batch = writeBatch(db);
        const coursesToSeed = matchedTpl.courses.filter((c) => c.semesterNumber <= totalSemesters);
        let addedAny = false;
        for (const c of coursesToSeed) {
          const cid = sanitizeId(`cc_${c.semesterNumber}_${c.code}`);
          if (existingIds.has(cid)) continue;
          batch.set(doc(db, 'students', uid, 'curriculumCourses', cid), {
            uid,
            code: c.code.slice(0, 30),
            name: c.name.slice(0, 160),
            semesterNumber: Math.round(c.semesterNumber),
            credits: Number(c.credits),
            workloadHours: Math.round(c.workloadHours),
            courseType: c.courseType,
            prerequisites: c.prerequisites.slice(0, 10),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          addedAny = true;
        }
        if (addedAny) {
          await batch.commit();
        }
        await updateDoc(studentRef, {
          curriculumLoaded: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, coursesPath);
      }
    }

    const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'students', uid, 'auditLogs', logId), {
      uid,
      action: 'REGISTO_ESTUDANTE',
      details: `Conta académica criada para ${fullName} (${courseName} - ${universityAcronym}).`,
      semesterNumber: 1,
      createdAt: serverTimestamp(),
    }).catch(() => {});

    // Mirror registered Firebase profile + curriculum into local workspace cache for offline/fallback credential login
    const mirroredProfile: StudentProfile = {
      uid,
      email,
      fullName,
      studentNumber,
      idDocumentNumber,
      birthDate,
      gender,
      phone,
      address,
      photoUrl,
      provinceId: input.provinceId,
      provinceName: input.provinceName,
      districtId: input.districtId,
      districtName: input.districtName,
      universityId,
      universityName,
      universityAcronym,
      universityLogoUrl: normalizedProfileFields.universityLogoUrl as string | undefined,
      facultyId,
      facultyName,
      courseId,
      courseName,
      academicDegree,
      courseDurationYears,
      totalSemesters,
      admissionYear,
      regime: (normalizedProfileFields.regime as StudyRegime | undefined) || 'Laboral',
      passwordHash: normalizedProfileFields.passwordHash as string | undefined,
      curriculumPlanFileName: normalizedProfileFields.curriculumPlanFileName as string | undefined,
      curriculumPlanFileUploadedAt: normalizedProfileFields.curriculumPlanFileUploadedAt as string | undefined,
      currentSemester: 1,
      curriculumLoaded: Boolean(matchedTpl),
      courseCompleted: false,
    };
    const mirroredCurriculum: CurriculumCourse[] = matchedTpl
      ? matchedTpl.courses
          .filter((c) => c.semesterNumber <= totalSemesters)
          .map((c) => ({
            id: sanitizeId(`cc_${c.semesterNumber}_${c.code}`),
            uid,
            code: c.code.slice(0, 30),
            name: c.name.slice(0, 160),
            semesterNumber: Math.round(c.semesterNumber),
            credits: Number(c.credits),
            workloadHours: Math.round(c.workloadHours),
            courseType: c.courseType,
            prerequisites: c.prerequisites.slice(0, 10),
          }))
      : [];
    saveLocalWorkspace(uid, {
      profile: mirroredProfile,
      curriculum: mirroredCurriculum,
      semesters: [],
      subjects: [],
      history: [],
      auditLogs: [
        {
          id: logId,
          uid,
          action: 'REGISTO_ESTUDANTE',
          details: `Conta académica criada para ${fullName} (${courseName} - ${universityAcronym}).`,
          semesterNumber: 1,
          createdAt: { seconds: Math.floor(Date.now() / 1000) },
        },
      ],
      uploadedDocuments: [],
    });

    setAwaitingRegistrationConfirm(true);
  };

  const registerStudentProfile: AcademicContextValue['registerStudentProfile'] = async (input) => {
    if (!user) throw new Error('Sessão não iniciada.');
    await registerStudentProfileForTarget(
      user.uid,
      firebaseUser ? 'firebase' : 'local',
      input
    );
  };

  const createStudentAccountFromCover: AcademicContextValue['createStudentAccountFromCover'] = async (
    input,
    rawPassword
  ) => {
    const cleanEmail = (input.email || '').trim();
    const cleanCode = (input.studentNumber || '').trim().toUpperCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Introduza um endereço de e-mail válido para criar a conta.');
    }
    if (!rawPassword || rawPassword.length < 6) {
      throw new Error('A senha de acesso deve ter no mínimo 6 caracteres.');
    }

    const passwordHash = input.passwordHash || (await hashPassword(cleanCode, rawPassword));
    const enrichedInput = {
      ...input,
      email: cleanEmail,
      studentNumber: cleanCode,
      passwordHash,
    };

    setIsRegisteringProfile(true);
    setAwaitingRegistrationConfirm(true);

    // 1. Try Firebase Email/Password authentication when available on this project/domain
    try {
      let fbUid: string | null = null;
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, rawPassword);
        fbUid = cred.user.uid;
      } catch (err) {
        const errCode = (err as { code?: string })?.code || '';
        if (errCode === 'auth/email-already-in-use') {
          const signInCred = await signInWithEmailAndPassword(auth, cleanEmail, rawPassword);
          fbUid = signInCred.user.uid;
        } else if (
          errCode === 'auth/operation-not-allowed' ||
          errCode === 'auth/admin-restricted-operation' ||
          errCode === 'auth/unauthorized-domain' ||
          errCode === 'auth/network-request-failed'
        ) {
          fbUid = null;
        } else {
          throw err;
        }
      }

      if (fbUid) {
        await registerStudentProfileForTarget(fbUid, 'firebase', enrichedInput);
        await publishStudentAuthIndex(
          fbUid,
          {
            studentNumber: cleanCode,
            email: cleanEmail,
            phone: enrichedInput.phone,
            idDocumentNumber: enrichedInput.idDocumentNumber,
            courseName: enrichedInput.courseName,
            universityAcronym: enrichedInput.universityAcronym,
          },
          rawPassword,
          'password'
        ).catch(() => {});
        return { mode: 'firebase', uid: fbUid };
      }
    } catch (err) {
      const errCode = (err as { code?: string })?.code || '';
      if (
        errCode === 'auth/wrong-password' ||
        errCode === 'auth/invalid-credential'
      ) {
        setIsRegisteringProfile(false);
        setAwaitingRegistrationConfirm(false);
        throw new Error(
          'Este endereço de e-mail já está registado com outra senha. Utilize a senha correcta ou outro e-mail.'
        );
      }
      if (
        errCode &&
        !['auth/operation-not-allowed', 'auth/admin-restricted-operation', 'auth/unauthorized-domain', 'auth/network-request-failed'].includes(errCode)
      ) {
        setIsRegisteringProfile(false);
        setAwaitingRegistrationConfirm(false);
        throw err;
      }
    }

    // 2. Resilient Local Academic Account (persisted on device without Google OAuth domain dependency)
    const localUid = makeLocalStudentUid(cleanCode);
    await registerStudentProfileForTarget(localUid, 'local', enrichedInput);
    return { mode: 'local', uid: localUid };
  };

  const updateStudentProfile: AcademicContextValue['updateStudentProfile'] = async (updates) => {
    if (!user || !profile) throw new Error('Perfil não encontrado.');
    const uid = user.uid;
    const cleanUpdates: Record<string, unknown> = {};
    if (updates.fullName !== undefined) cleanUpdates.fullName = updates.fullName.trim().slice(0, 140);
    if (updates.idDocumentNumber !== undefined) cleanUpdates.idDocumentNumber = updates.idDocumentNumber.trim().slice(0, 40);
    if (updates.birthDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(updates.birthDate.trim())) {
      cleanUpdates.birthDate = updates.birthDate.trim();
    }
    if (updates.gender !== undefined) cleanUpdates.gender = updates.gender;
    if (updates.phone !== undefined) cleanUpdates.phone = updates.phone.trim().slice(0, 30);
    if (updates.address !== undefined) cleanUpdates.address = updates.address.trim().slice(0, 250);
    if (updates.photoUrl !== undefined) {
      cleanUpdates.photoUrl = updates.photoUrl.length <= 120000 ? updates.photoUrl : '';
    }
    if (updates.universityId !== undefined) cleanUpdates.universityId = sanitizeId(updates.universityId);
    if (updates.universityName !== undefined) cleanUpdates.universityName = updates.universityName.trim().slice(0, 180);
    if (updates.universityAcronym !== undefined) cleanUpdates.universityAcronym = updates.universityAcronym.trim().slice(0, 24);
    if (updates.universityLogoUrl !== undefined && updates.universityLogoUrl.length <= 120000) {
      cleanUpdates.universityLogoUrl = updates.universityLogoUrl;
    }
    if (updates.provinceId !== undefined) cleanUpdates.provinceId = updates.provinceId.trim().slice(0, 80);
    if (updates.provinceName !== undefined) cleanUpdates.provinceName = updates.provinceName.trim().slice(0, 120);
    if (updates.districtId !== undefined) cleanUpdates.districtId = updates.districtId.trim().slice(0, 80);
    if (updates.districtName !== undefined) cleanUpdates.districtName = updates.districtName.trim().slice(0, 120);
    if (updates.facultyId !== undefined) cleanUpdates.facultyId = sanitizeId(updates.facultyId);
    if (updates.facultyName !== undefined) cleanUpdates.facultyName = updates.facultyName.trim().slice(0, 180);
    if (updates.courseId !== undefined) cleanUpdates.courseId = sanitizeId(updates.courseId);
    if (updates.courseName !== undefined) cleanUpdates.courseName = updates.courseName.trim().slice(0, 180);
    if (updates.academicDegree !== undefined) cleanUpdates.academicDegree = updates.academicDegree.trim().slice(0, 60);
    if (updates.courseDurationYears !== undefined) {
      cleanUpdates.courseDurationYears = Math.min(10, Math.max(1, Math.round(Number(updates.courseDurationYears) || 4)));
    }
    if (updates.totalSemesters !== undefined) {
      cleanUpdates.totalSemesters = Math.min(20, Math.max(1, Math.round(Number(updates.totalSemesters) || 8)));
    }
    if (updates.admissionYear !== undefined) {
      cleanUpdates.admissionYear = Math.min(2100, Math.max(1980, Math.round(Number(updates.admissionYear) || new Date().getFullYear())));
    }
    if (updates.studentNumber !== undefined) cleanUpdates.studentNumber = updates.studentNumber.trim().toUpperCase().slice(0, 40);
    if (updates.regime !== undefined) cleanUpdates.regime = updates.regime;
    if (updates.passwordHash !== undefined) cleanUpdates.passwordHash = updates.passwordHash.trim().slice(0, 128);

    if (!firebaseUser) {
      setProfile((prev) => (prev ? ({ ...prev, ...cleanUpdates } as StudentProfile) : prev));
      return;
    }

    const path = `students/${uid}`;
    try {
      await updateDoc(doc(db, 'students', uid), {
        ...cleanUpdates,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const addCurriculumCourse: AcademicContextValue['addCurriculumCourse'] = async (course) => {
    if (!user || !profile) throw new Error('Perfil não encontrado.');
    const uid = user.uid;
    const courseId = sanitizeId(`cc_${course.semesterNumber}_${course.code}_${Date.now().toString(36)}`);
    const newCourse: CurriculumCourse = {
      id: courseId,
      uid,
      code: course.code.trim().toUpperCase().slice(0, 30),
      name: course.name.trim().slice(0, 160),
      semesterNumber: Number(course.semesterNumber),
      credits: Number(course.credits),
      workloadHours: Number(course.workloadHours),
      courseType: course.courseType,
      prerequisites: course.prerequisites.slice(0, 10),
    };

    if (!firebaseUser) {
      setCurriculum((prev) =>
        [...prev, newCourse].sort((a, b) => a.semesterNumber - b.semesterNumber || a.code.localeCompare(b.code))
      );
      if (profile.curriculumLoaded) {
        const semId = `sem_${course.semesterNumber}`;
        const existingSem = semesters.find((s) => s.id === semId);
        if (existingSem && existingSem.status !== 'closed') {
          const subjectId = sanitizeId(`sub_${course.semesterNumber}_${courseId}`);
          const newSubj: SemesterSubject = {
            id: subjectId,
            uid,
            semesterId: semId,
            semesterNumber: Number(course.semesterNumber),
            curriculumCourseId: courseId,
            courseCode: newCourse.code,
            courseName: newCourse.name,
            credits: newCourse.credits,
            workloadHours: newCourse.workloadHours,
            courseType: newCourse.courseType,
            lecturerName: '',
            lecturerCategory: '',
            lecturerContact: '',
            test1: null,
            test2: null,
            assignment: null,
            seminar: null,
            practice: null,
            frequencyGrade: null,
            normalExamDate: '',
            normalExamTime: '',
            normalExamRoom: '',
            normalExamGrade: null,
            recurrenceExamDate: '',
            recurrenceExamTime: '',
            recurrenceExamRoom: '',
            recurrenceExamGrade: null,
            examGrade: null,
            finalGrade: null,
            result: 'Pendente',
            isLocked: false,
          };
          setSubjects((prev) => [...prev, newSubj]);
        }
      }
      return;
    }

    const path = `students/${uid}/curriculumCourses/${courseId}`;
    try {
      await setDoc(doc(db, 'students', uid, 'curriculumCourses', courseId), {
        uid,
        code: newCourse.code,
        name: newCourse.name,
        semesterNumber: newCourse.semesterNumber,
        credits: newCourse.credits,
        workloadHours: newCourse.workloadHours,
        courseType: newCourse.courseType,
        prerequisites: newCourse.prerequisites,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // If curriculum was already generated, automatically add subject to that semester if semester is not closed
      if (profile.curriculumLoaded) {
        const semId = `sem_${course.semesterNumber}`;
        const existingSem = semesters.find((s) => s.id === semId);
        if (existingSem && existingSem.status !== 'closed') {
          const subjectId = sanitizeId(`sub_${course.semesterNumber}_${courseId}`);
          await setDoc(doc(db, 'students', uid, 'semesterSubjects', subjectId), {
            uid,
            semesterId: semId,
            semesterNumber: Number(course.semesterNumber),
            curriculumCourseId: courseId,
            courseCode: newCourse.code,
            courseName: newCourse.name,
            credits: newCourse.credits,
            workloadHours: newCourse.workloadHours,
            courseType: newCourse.courseType,
            lecturerName: '',
            lecturerCategory: '',
            lecturerContact: '',
            test1: null,
            test2: null,
            assignment: null,
            seminar: null,
            practice: null,
            frequencyGrade: null,
            normalExamDate: '',
            normalExamTime: '',
            normalExamRoom: '',
            normalExamGrade: null,
            recurrenceExamDate: '',
            recurrenceExamTime: '',
            recurrenceExamRoom: '',
            recurrenceExamGrade: null,
            examGrade: null,
            finalGrade: null,
            result: 'Pendente',
            isLocked: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const removeCurriculumCourse = async (courseId: string) => {
    if (!user) return;
    if (!firebaseUser) {
      setCurriculum((prev) => prev.filter((c) => c.id !== courseId));
      return;
    }
    const uid = user.uid;
    const path = `students/${uid}/curriculumCourses/${courseId}`;
    try {
      await deleteDoc(doc(db, 'students', uid, 'curriculumCourses', courseId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const generateSemestersFromCurriculum = async () => {
    if (!user || !profile) throw new Error('Perfil não encontrado.');
    const uid = user.uid;

    const existingSemIds = new Set(semesters.map((s) => s.id));
    const existingSubjCourseIds = new Set(subjects.map((s) => s.curriculumCourseId));

    const totalSems = Math.max(
      profile.totalSemesters,
      ...curriculum.map((c) => c.semesterNumber)
    );

    if (!firebaseUser) {
      const newSems: SemesterRecord[] = [];
      for (let semNum = 1; semNum <= totalSems; semNum++) {
        const semId = `sem_${semNum}`;
        if (!existingSemIds.has(semId)) {
          const yearOffset = Math.floor((semNum - 1) / 2);
          const acadYear = String(profile.admissionYear + yearOffset);
          const isFirstHalf = semNum % 2 === 1;
          newSems.push({
            id: semId,
            uid,
            semesterNumber: semNum,
            academicYear: acadYear,
            startDate: isFirstHalf ? `${acadYear}-02-01` : `${acadYear}-08-01`,
            endDate: isFirstHalf ? `${acadYear}-06-30` : `${acadYear}-12-31`,
            status: 'not_started',
            rejectionReason: '',
            enrollmentProof: null,
            paymentProof: null,
            examsGenerated: false,
            validatedAt: '',
            closedAt: '',
          });
        }
      }
      const newSubjs: SemesterSubject[] = [];
      for (const c of curriculum) {
        if (!existingSubjCourseIds.has(c.id)) {
          const semId = `sem_${c.semesterNumber}`;
          const subjId = sanitizeId(`sub_${c.semesterNumber}_${c.id}`);
          newSubjs.push({
            id: subjId,
            uid,
            semesterId: semId,
            semesterNumber: c.semesterNumber,
            curriculumCourseId: c.id,
            courseCode: c.code,
            courseName: c.name,
            credits: c.credits,
            workloadHours: c.workloadHours,
            courseType: c.courseType,
            lecturerName: '',
            lecturerCategory: '',
            lecturerContact: '',
            test1: null,
            test2: null,
            assignment: null,
            seminar: null,
            practice: null,
            frequencyGrade: null,
            normalExamDate: '',
            normalExamTime: '',
            normalExamRoom: '',
            normalExamGrade: null,
            recurrenceExamDate: '',
            recurrenceExamTime: '',
            recurrenceExamRoom: '',
            recurrenceExamGrade: null,
            examGrade: null,
            finalGrade: null,
            result: 'Pendente',
            isLocked: false,
          });
        }
      }
      setSemesters((prev) => [...prev, ...newSems].sort((a, b) => a.semesterNumber - b.semesterNumber));
      setSubjects((prev) =>
        [...prev, ...newSubjs].sort(
          (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
        )
      );
      setProfile((prev) => (prev ? { ...prev, curriculumLoaded: true } : prev));
      await writeAuditLog(
        'GERACAO_SEMESTRES',
        `Gerados automaticamente ${totalSems} semestres e organizadas ${curriculum.length} cadeiras.`,
        profile.currentSemester
      );
      return;
    }

    const batch = writeBatch(db);
    for (let semNum = 1; semNum <= totalSems; semNum++) {
      const semId = `sem_${semNum}`;
      if (!existingSemIds.has(semId)) {
        const yearOffset = Math.floor((semNum - 1) / 2);
        const acadYear = String(profile.admissionYear + yearOffset);
        const isFirstHalf = semNum % 2 === 1;
        const startDate = isFirstHalf ? `${acadYear}-02-01` : `${acadYear}-08-01`;
        const endDate = isFirstHalf ? `${acadYear}-06-30` : `${acadYear}-12-31`;

        batch.set(doc(db, 'students', uid, 'semesters', semId), {
          uid,
          semesterNumber: semNum,
          academicYear: acadYear,
          startDate,
          endDate,
          status: 'not_started',
          rejectionReason: '',
          enrollmentProof: null,
          paymentProof: null,
          examsGenerated: false,
          validatedAt: '',
          closedAt: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    for (const c of curriculum) {
      if (!existingSubjCourseIds.has(c.id)) {
        const semId = `sem_${c.semesterNumber}`;
        const subjId = sanitizeId(`sub_${c.semesterNumber}_${c.id}`);
        batch.set(doc(db, 'students', uid, 'semesterSubjects', subjId), {
          uid,
          semesterId: semId,
          semesterNumber: c.semesterNumber,
          curriculumCourseId: c.id,
          courseCode: c.code,
          courseName: c.name,
          credits: c.credits,
          workloadHours: c.workloadHours,
          courseType: c.courseType,
          lecturerName: '',
          lecturerCategory: '',
          lecturerContact: '',
          test1: null,
          test2: null,
          assignment: null,
          seminar: null,
          practice: null,
          frequencyGrade: null,
          normalExamDate: '',
          normalExamTime: '',
          normalExamRoom: '',
          normalExamGrade: null,
          recurrenceExamDate: '',
          recurrenceExamTime: '',
          recurrenceExamRoom: '',
          recurrenceExamGrade: null,
          examGrade: null,
          finalGrade: null,
          result: 'Pendente',
          isLocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'students', uid), {
      curriculumLoaded: true,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      await writeAuditLog(
        'GERACAO_SEMESTRES',
        `Gerados automaticamente ${totalSems} semestres e organizadas ${curriculum.length} cadeiras.`,
        profile.currentSemester
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/semesters`);
    }
  };

  const submitSemesterEnrollment: AcademicContextValue['submitSemesterEnrollment'] = async ({
    semesterId,
    academicYear,
    startDate,
    endDate,
    enrollmentProof,
    paymentProof,
    enrollmentSlip,
  }) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const uid = user.uid;
    const sem = semesters.find((s) => s.id === semesterId);
    if (!sem) throw new Error('Semestre não encontrado.');

    let resolvedYear = academicYear.trim();
    let resolvedStart = startDate;
    let resolvedEnd = endDate;

    if (enrollmentSlip) {
      const validation = validateEnrollmentSlipAgainstLevel({
        slip: enrollmentSlip,
        formAcademicYear: academicYear,
        targetSemesterNumber: sem.semesterNumber,
        profile,
        semesters,
      });
      if (!validation.valid) {
        throw new Error(validation.errors[0]);
      }
      if (validation.detectedYear) {
        resolvedYear = validation.detectedYear;
        const isFirstHalf = sem.semesterNumber % 2 === 1;
        if (!resolvedStart.startsWith(resolvedYear)) {
          resolvedStart = isFirstHalf ? `${resolvedYear}-02-01` : `${resolvedYear}-08-01`;
        }
        if (!resolvedEnd.startsWith(resolvedYear)) {
          resolvedEnd = isFirstHalf ? `${resolvedYear}-06-30` : `${resolvedYear}-12-31`;
        }
      }
    }

    const level = Math.ceil(sem.semesterNumber / 2);
    const siblingSemNumber = sem.semesterNumber % 2 === 1 ? sem.semesterNumber + 1 : sem.semesterNumber - 1;
    const siblingSem = semesters.find((s) => s.semesterNumber === siblingSemNumber);

    if (!firebaseUser) {
      setSemesters((prev) =>
        prev.map((s) => {
          if (s.id === semesterId) {
            return {
              ...s,
              academicYear: resolvedYear,
              startDate: resolvedStart,
              endDate: resolvedEnd,
              enrollmentProof,
              paymentProof,
              status: 'pending',
              rejectionReason: '',
              ...(enrollmentSlip !== undefined ? { enrollmentSlip } : {}),
            };
          }
          if (
            siblingSem &&
            s.id === siblingSem.id &&
            s.status === 'not_started' &&
            /^\d{4}$/.test(resolvedYear) &&
            s.academicYear !== resolvedYear
          ) {
            const isSiblingFirstHalf = s.semesterNumber % 2 === 1;
            return {
              ...s,
              academicYear: resolvedYear,
              startDate: isSiblingFirstHalf ? `${resolvedYear}-02-01` : `${resolvedYear}-08-01`,
              endDate: isSiblingFirstHalf ? `${resolvedYear}-06-30` : `${resolvedYear}-12-31`,
            };
          }
          return s;
        })
      );
      await writeAuditLog(
        'INSCRICAO_SEMESTRAL',
        `Submetidos comprovativos de inscrição e pagamento para o ${level}º Nível (${sem.semesterNumber}º Semestre · Ano Lectivo ${resolvedYear}).`,
        sem.semesterNumber
      );
      return;
    }

    const path = `students/${uid}/semesters/${semesterId}`;
    try {
      const batch = writeBatch(db);
      const payload: Record<string, unknown> = {
        academicYear: resolvedYear,
        startDate: resolvedStart,
        endDate: resolvedEnd,
        enrollmentProof,
        paymentProof,
        status: 'pending',
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      };
      if (enrollmentSlip !== undefined) {
        payload.enrollmentSlip = enrollmentSlip;
      }
      batch.update(doc(db, 'students', uid, 'semesters', semesterId), payload);

      // Garantir que o outro semestre do mesmo nível (se ainda não iniciado) acompanha o ano validado
      if (
        siblingSem &&
        siblingSem.status === 'not_started' &&
        /^\d{4}$/.test(resolvedYear) &&
        siblingSem.academicYear !== resolvedYear
      ) {
        const isSiblingFirstHalf = siblingSem.semesterNumber % 2 === 1;
        batch.update(doc(db, 'students', uid, 'semesters', siblingSem.id), {
          academicYear: resolvedYear,
          startDate: isSiblingFirstHalf ? `${resolvedYear}-02-01` : `${resolvedYear}-08-01`,
          endDate: isSiblingFirstHalf ? `${resolvedYear}-06-30` : `${resolvedYear}-12-31`,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await writeAuditLog(
        'INSCRICAO_SEMESTRAL',
        `Submetidos comprovativos de inscrição e pagamento para o ${level}º Nível (${sem.semesterNumber}º Semestre · Ano Lectivo ${resolvedYear}).`,
        sem.semesterNumber
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const saveSemesterEnrollmentSlip: AcademicContextValue['saveSemesterEnrollmentSlip'] = async (
    semesterId,
    enrollmentSlip,
    enrollmentProof
  ) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const uid = user.uid;
    const sem = semesters.find((s) => s.id === semesterId);
    if (!sem) throw new Error('Semestre não encontrado.');
    if (sem.status !== 'validated') {
      throw new Error('Apenas semestres validados permitem actualização directa da ficha.');
    }

    const slipYear = enrollmentSlip.academicYear?.trim();
    const validation = validateEnrollmentSlipAgainstLevel({
      slip: enrollmentSlip,
      formAcademicYear: slipYear || sem.academicYear,
      targetSemesterNumber: sem.semesterNumber,
      profile,
      semesters,
    });
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }

    const resolvedYear = validation.detectedYear || sem.academicYear;
    const workload = evaluateEnrollmentSlipWorkload({
      slip: enrollmentSlip,
      curriculum,
      targetSemesterNumber: sem.semesterNumber,
    });
    if (!workload.valid) {
      throw new Error(workload.message);
    }

    const isFirstHalf = sem.semesterNumber % 2 === 1;
    const resolvedStart = sem.startDate.startsWith(resolvedYear)
      ? sem.startDate
      : isFirstHalf
        ? `${resolvedYear}-02-01`
        : `${resolvedYear}-08-01`;
    const resolvedEnd = sem.endDate.startsWith(resolvedYear)
      ? sem.endDate
      : isFirstHalf
        ? `${resolvedYear}-06-30`
        : `${resolvedYear}-12-31`;

    const siblingSemNumber = sem.semesterNumber % 2 === 1 ? sem.semesterNumber + 1 : sem.semesterNumber - 1;
    const siblingSem = semesters.find((s) => s.semesterNumber === siblingSemNumber);

    const existingCourseIdsInSem = new Set(
      subjects.filter((s) => s.semesterId === semesterId).map((s) => s.curriculumCourseId)
    );
    const newlyActivatedBacklogs: string[] = [];

    if (!firebaseUser) {
      const addedSubjects: SemesterSubject[] = [];
      for (const item of workload.acceptedSubjects) {
        const c = item.course;
        if (existingCourseIdsInSem.has(c.id)) continue;
        const subjId = sanitizeId(`sub_${sem.semesterNumber}_${c.id}`);
        addedSubjects.push({
          id: subjId,
          uid,
          semesterId,
          semesterNumber: sem.semesterNumber,
          curriculumCourseId: c.id,
          courseCode: c.code,
          courseName: c.name,
          credits: c.credits,
          workloadHours: c.workloadHours,
          courseType: c.courseType,
          lecturerName: '',
          lecturerCategory: '',
          lecturerContact: '',
          test1: null,
          test2: null,
          assignment: null,
          seminar: null,
          practice: null,
          frequencyGrade: null,
          normalExamDate: '',
          normalExamTime: '',
          normalExamRoom: '',
          normalExamGrade: null,
          recurrenceExamDate: '',
          recurrenceExamTime: '',
          recurrenceExamRoom: '',
          recurrenceExamGrade: null,
          examGrade: null,
          finalGrade: null,
          result: 'Pendente',
          isLocked: false,
        });
        existingCourseIdsInSem.add(c.id);
        newlyActivatedBacklogs.push(c.name);
      }

      setSemesters((prev) =>
        prev.map((s) => {
          if (s.id === semesterId) {
            return {
              ...s,
              academicYear: resolvedYear,
              startDate: resolvedStart,
              endDate: resolvedEnd,
              enrollmentSlip,
              ...(enrollmentProof ? { enrollmentProof } : {}),
            };
          }
          if (
            siblingSem &&
            s.id === siblingSem.id &&
            s.status === 'not_started' &&
            /^\d{4}$/.test(resolvedYear) &&
            s.academicYear !== resolvedYear
          ) {
            const isSiblingFirstHalf = s.semesterNumber % 2 === 1;
            return {
              ...s,
              academicYear: resolvedYear,
              startDate: isSiblingFirstHalf ? `${resolvedYear}-02-01` : `${resolvedYear}-08-01`,
              endDate: isSiblingFirstHalf ? `${resolvedYear}-06-30` : `${resolvedYear}-12-31`,
            };
          }
          return s;
        })
      );
      if (addedSubjects.length > 0) {
        setSubjects((prev) =>
          [...prev, ...addedSubjects].sort(
            (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
          )
        );
      }
      await writeAuditLog(
        'VALIDACAO_ANO_INSCRICAO',
        `Ficha de inscrição actualizada e ano lectivo ${resolvedYear} confirmado para o ${Math.ceil(sem.semesterNumber / 2)}º Nível (${sem.semesterNumber}º Sem.).${
          newlyActivatedBacklogs.length > 0
            ? ` Activadas ${newlyActivatedBacklogs.length} cadeira(s) adicional(is) / em atraso respeitando a carga horária (${workload.totalWorkloadHours}h/${workload.maxWorkloadHours}h).`
            : ''
        }`,
        sem.semesterNumber
      );
      return;
    }

    const path = `students/${uid}/semesters/${semesterId}`;
    try {
      const batch = writeBatch(db);
      const payload: Record<string, unknown> = {
        academicYear: resolvedYear,
        startDate: resolvedStart,
        endDate: resolvedEnd,
        enrollmentSlip,
        updatedAt: serverTimestamp(),
      };
      if (enrollmentProof) {
        payload.enrollmentProof = enrollmentProof;
      }
      batch.update(doc(db, 'students', uid, 'semesters', semesterId), payload);

      // Activate matching subjects from multiple levels (backlog / regular) listed on the slip
      for (const item of workload.acceptedSubjects) {
        const c = item.course;
        if (existingCourseIdsInSem.has(c.id)) continue;
        const subjId = sanitizeId(`sub_${sem.semesterNumber}_${c.id}`);
        batch.set(doc(db, 'students', uid, 'semesterSubjects', subjId), {
          uid,
          semesterId,
          semesterNumber: sem.semesterNumber,
          curriculumCourseId: c.id,
          courseCode: c.code,
          courseName: c.name,
          credits: c.credits,
          workloadHours: c.workloadHours,
          courseType: c.courseType,
          lecturerName: '',
          lecturerCategory: '',
          lecturerContact: '',
          test1: null,
          test2: null,
          assignment: null,
          seminar: null,
          practice: null,
          frequencyGrade: null,
          normalExamDate: '',
          normalExamTime: '',
          normalExamRoom: '',
          normalExamGrade: null,
          recurrenceExamDate: '',
          recurrenceExamTime: '',
          recurrenceExamRoom: '',
          recurrenceExamGrade: null,
          examGrade: null,
          finalGrade: null,
          result: 'Pendente',
          isLocked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        existingCourseIdsInSem.add(c.id);
        newlyActivatedBacklogs.push(c.name);
      }

      if (
        siblingSem &&
        siblingSem.status === 'not_started' &&
        /^\d{4}$/.test(resolvedYear) &&
        siblingSem.academicYear !== resolvedYear
      ) {
        const isSiblingFirstHalf = siblingSem.semesterNumber % 2 === 1;
        batch.update(doc(db, 'students', uid, 'semesters', siblingSem.id), {
          academicYear: resolvedYear,
          startDate: isSiblingFirstHalf ? `${resolvedYear}-02-01` : `${resolvedYear}-08-01`,
          endDate: isSiblingFirstHalf ? `${resolvedYear}-06-30` : `${resolvedYear}-12-31`,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await writeAuditLog(
        'VALIDACAO_ANO_INSCRICAO',
        `Ficha de inscrição actualizada e ano lectivo ${resolvedYear} confirmado para o ${Math.ceil(sem.semesterNumber / 2)}º Nível (${sem.semesterNumber}º Sem.).${
          newlyActivatedBacklogs.length > 0
            ? ` Activadas ${newlyActivatedBacklogs.length} cadeira(s) adicional(is) / em atraso respeitando a carga horária (${workload.totalWorkloadHours}h/${workload.maxWorkloadHours}h).`
            : ''
        }`,
        sem.semesterNumber
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const validateSemester = async (semesterId: string) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const uid = user.uid;
    const sem = semesters.find((s) => s.id === semesterId);
    if (!sem) throw new Error('Semestre não encontrado.');

    if (!sem.enrollmentProof || !sem.paymentProof) {
      throw new Error(
        'Regra RG01/RG02: Nenhum semestre pode ser activado sem comprovativo de inscrição e comprovativo de pagamento.'
      );
    }

    if (sem.enrollmentSlip) {
      const validation = validateEnrollmentSlipAgainstLevel({
        slip: sem.enrollmentSlip,
        formAcademicYear: sem.academicYear,
        targetSemesterNumber: sem.semesterNumber,
        profile,
        semesters,
      });
      if (!validation.valid) {
        throw new Error(`Validação do ano da inscrição falhou: ${validation.errors[0]}`);
      }
    }

    const existingSemSubjects = subjects.filter((s) => s.semesterId === semesterId);
    const existingCourseIds = new Set(existingSemSubjects.map((s) => s.curriculumCourseId));
    const extraSubjectsToCreate: SemesterSubject[] = [];

    if (sem.enrollmentSlip) {
      const workload = evaluateEnrollmentSlipWorkload({
        slip: sem.enrollmentSlip,
        curriculum,
        targetSemesterNumber: sem.semesterNumber,
      });
      if (!workload.valid) {
        throw new Error(workload.message);
      }

      for (const item of workload.acceptedSubjects) {
        const c = item.course;
        if (existingCourseIds.has(c.id)) continue;
        const subjId = sanitizeId(`sub_${sem.semesterNumber}_${c.id}`);
        extraSubjectsToCreate.push({
          id: subjId,
          uid,
          semesterId,
          semesterNumber: sem.semesterNumber,
          curriculumCourseId: c.id,
          courseCode: c.code,
          courseName: c.name,
          credits: c.credits,
          workloadHours: c.workloadHours,
          courseType: c.courseType,
          lecturerName: '',
          lecturerCategory: '',
          lecturerContact: '',
          test1: null,
          test2: null,
          assignment: null,
          seminar: null,
          practice: null,
          frequencyGrade: null,
          normalExamDate: '',
          normalExamTime: '',
          normalExamRoom: '',
          normalExamGrade: null,
          recurrenceExamDate: '',
          recurrenceExamTime: '',
          recurrenceExamRoom: '',
          recurrenceExamGrade: null,
          examGrade: null,
          finalGrade: null,
          result: 'Pendente',
          isLocked: false,
        });
        existingCourseIds.add(c.id);
      }
    }

    const semSubjects = [...existingSemSubjects, ...extraSubjectsToCreate];
    const schedules = generateConflictFreeExamSchedule(semSubjects, sem.endDate, profile?.regime);
    const scheduleById = new Map(schedules.map((s) => [s.subjectId, s]));

    const siblingSemNumber = sem.semesterNumber % 2 === 1 ? sem.semesterNumber + 1 : sem.semesterNumber - 1;
    const siblingSem = semesters.find((s) => s.semesterNumber === siblingSemNumber);

    if (!firebaseUser) {
      const nowIso = new Date().toISOString();
      setSemesters((prev) =>
        prev.map((s) => {
          if (s.id === semesterId) {
            return {
              ...s,
              status: 'validated',
              rejectionReason: '',
              validatedAt: nowIso,
              examsGenerated: true,
            };
          }
          if (
            siblingSem &&
            s.id === siblingSem.id &&
            s.status === 'not_started' &&
            /^\d{4}$/.test(sem.academicYear) &&
            s.academicYear !== sem.academicYear
          ) {
            const isSiblingFirstHalf = s.semesterNumber % 2 === 1;
            return {
              ...s,
              academicYear: sem.academicYear,
              startDate: isSiblingFirstHalf ? `${sem.academicYear}-02-01` : `${sem.academicYear}-08-01`,
              endDate: isSiblingFirstHalf ? `${sem.academicYear}-06-30` : `${sem.academicYear}-12-31`,
            };
          }
          return s;
        })
      );
      setSubjects((prev) => {
        const updatedExisting = prev.map((s) => {
          const sched = scheduleById.get(s.id);
          return sched
            ? {
                ...s,
                normalExamDate: sched.normalExamDate,
                normalExamTime: sched.normalExamTime,
                normalExamRoom: sched.normalExamRoom,
                recurrenceExamDate: sched.recurrenceExamDate,
                recurrenceExamTime: sched.recurrenceExamTime,
                recurrenceExamRoom: sched.recurrenceExamRoom,
              }
            : s;
        });
        const extras = extraSubjectsToCreate.map((extra) => {
          const sched = scheduleById.get(extra.id);
          return {
            ...extra,
            normalExamDate: sched?.normalExamDate || '',
            normalExamTime: sched?.normalExamTime || '',
            normalExamRoom: sched?.normalExamRoom || '',
            recurrenceExamDate: sched?.recurrenceExamDate || '',
            recurrenceExamTime: sched?.recurrenceExamTime || '',
            recurrenceExamRoom: sched?.recurrenceExamRoom || '',
          };
        });
        return [...updatedExisting, ...extras].sort(
          (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
        );
      });
      await writeAuditLog(
        'VALIDACAO_SEMESTRE',
        `Semestre ${sem.semesterNumber}º (${Math.ceil(sem.semesterNumber / 2)}º Nível · Ano ${sem.academicYear}) validado com sucesso. Disponibilizadas ${semSubjects.length} cadeiras${
          extraSubjectsToCreate.length > 0
            ? ` (incluindo ${extraSubjectsToCreate.length} em atraso / multi-nível da ficha)`
            : ''
        } e gerados horários de exame sem conflitos.`,
        sem.semesterNumber
      );
      return;
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'students', uid, 'semesters', semesterId), {
      status: 'validated',
      rejectionReason: '',
      validatedAt: new Date().toISOString(),
      examsGenerated: true,
      updatedAt: serverTimestamp(),
    });

    if (
      siblingSem &&
      siblingSem.status === 'not_started' &&
      /^\d{4}$/.test(sem.academicYear) &&
      siblingSem.academicYear !== sem.academicYear
    ) {
      const isSiblingFirstHalf = siblingSem.semesterNumber % 2 === 1;
      batch.update(doc(db, 'students', uid, 'semesters', siblingSem.id), {
        academicYear: sem.academicYear,
        startDate: isSiblingFirstHalf ? `${sem.academicYear}-02-01` : `${sem.academicYear}-08-01`,
        endDate: isSiblingFirstHalf ? `${sem.academicYear}-06-30` : `${sem.academicYear}-12-31`,
        updatedAt: serverTimestamp(),
      });
    }

    for (const extra of extraSubjectsToCreate) {
      const sched = scheduleById.get(extra.id);
      batch.set(doc(db, 'students', uid, 'semesterSubjects', extra.id), {
        uid,
        semesterId: extra.semesterId,
        semesterNumber: extra.semesterNumber,
        curriculumCourseId: extra.curriculumCourseId,
        courseCode: extra.courseCode,
        courseName: extra.courseName,
        credits: extra.credits,
        workloadHours: extra.workloadHours,
        courseType: extra.courseType,
        lecturerName: '',
        lecturerCategory: '',
        lecturerContact: '',
        test1: null,
        test2: null,
        assignment: null,
        seminar: null,
        practice: null,
        frequencyGrade: null,
        normalExamDate: sched?.normalExamDate || '',
        normalExamTime: sched?.normalExamTime || '',
        normalExamRoom: sched?.normalExamRoom || '',
        normalExamGrade: null,
        recurrenceExamDate: sched?.recurrenceExamDate || '',
        recurrenceExamTime: sched?.recurrenceExamTime || '',
        recurrenceExamRoom: sched?.recurrenceExamRoom || '',
        recurrenceExamGrade: null,
        examGrade: null,
        finalGrade: null,
        result: 'Pendente',
        isLocked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const existing of existingSemSubjects) {
      const sched = scheduleById.get(existing.id);
      if (!sched) continue;
      batch.update(doc(db, 'students', uid, 'semesterSubjects', sched.subjectId), {
        normalExamDate: sched.normalExamDate,
        normalExamTime: sched.normalExamTime,
        normalExamRoom: sched.normalExamRoom,
        recurrenceExamDate: sched.recurrenceExamDate,
        recurrenceExamTime: sched.recurrenceExamTime,
        recurrenceExamRoom: sched.recurrenceExamRoom,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      await writeAuditLog(
        'VALIDACAO_SEMESTRE',
        `Semestre ${sem.semesterNumber}º (${Math.ceil(sem.semesterNumber / 2)}º Nível · Ano ${sem.academicYear}) validado com sucesso. Disponibilizadas ${semSubjects.length} cadeiras${
          extraSubjectsToCreate.length > 0
            ? ` (incluindo ${extraSubjectsToCreate.length} em atraso / multi-nível da ficha)`
            : ''
        } e gerados horários de exame sem conflitos.`,
        sem.semesterNumber
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/semesters/${semesterId}`);
    }
  };

  const rejectSemester = async (semesterId: string, reason: string) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const uid = user.uid;
    const sem = semesters.find((s) => s.id === semesterId);
    if (!sem) throw new Error('Semestre não encontrado.');

    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      throw new Error('Indique o motivo da rejeição documental (mínimo 3 caracteres).');
    }

    if (!firebaseUser) {
      setSemesters((prev) =>
        prev.map((s) =>
          s.id === semesterId ? { ...s, status: 'rejected', rejectionReason: cleanReason.slice(0, 400) } : s
        )
      );
      await writeAuditLog(
        'REJEICAO_INSCRICAO',
        `Inscrição do ${sem.semesterNumber}º Semestre rejeitada: ${cleanReason}`,
        sem.semesterNumber
      );
      return;
    }

    const path = `students/${uid}/semesters/${semesterId}`;
    try {
      await updateDoc(doc(db, 'students', uid, 'semesters', semesterId), {
        status: 'rejected',
        rejectionReason: cleanReason.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      await writeAuditLog(
        'REJEICAO_INSCRICAO',
        `Inscrição do ${sem.semesterNumber}º Semestre rejeitada: ${cleanReason}`,
        sem.semesterNumber
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateSubjectLecturer: AcademicContextValue['updateSubjectLecturer'] = async (
    subjectId,
    lecturerName,
    lecturerCategory,
    lecturerContact
  ) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const subj = subjects.find((s) => s.id === subjectId);
    if (!subj) throw new Error('Cadeira não encontrada.');
    const sem = semesters.find((s) => s.id === subj.semesterId);
    if (!sem || sem.status !== 'validated') {
      throw new Error('Regra RG03: Não é possível registar docentes enquanto o semestre não estiver validado.');
    }
    if (subj.lecturerLockedByDirector) {
      throw new Error('O docente desta cadeira foi oficialmente atribuído pelo Diretor do Curso. Os dados não podem ser alterados pelo estudante.');
    }
    if (lecturerName.trim().length < 2) {
      throw new Error('Regra RG04/RG05: Indique o nome completo do docente.');
    }
    const normalizedLecturerName = lecturerName.trim().toLowerCase();
    const otherSubjectsWithSameLecturer = subjects.filter(
      (s) => s.semesterNumber === subj.semesterNumber && s.id !== subjectId && s.lecturerName.trim().toLowerCase() === normalizedLecturerName
    );
    if (otherSubjectsWithSameLecturer.length >= 3) {
      throw new Error('Regra institucional: Um docente pode ser atribuído no máximo a 3 cadeiras por semestre.');
    }
    if (lecturerContact.trim().length < 3) {
      throw new Error(
        'Indique o contacto do docente (telefone ou e-mail) para garantir a comunicação entre estudante e docente.'
      );
    }

    if (!firebaseUser) {
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId
            ? {
                ...s,
                lecturerName: lecturerName.trim().slice(0, 140),
                lecturerCategory: lecturerCategory.trim().slice(0, 80),
                lecturerContact: lecturerContact.trim().slice(0, 120),
              }
            : s
        )
      );
      return;
    }

    const path = `students/${user.uid}/semesterSubjects/${subjectId}`;
    try {
      await updateDoc(doc(db, 'students', user.uid, 'semesterSubjects', subjectId), {
        lecturerName: lecturerName.trim().slice(0, 140),
        lecturerCategory: lecturerCategory.trim().slice(0, 80),
        lecturerContact: lecturerContact.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const updateSubjectExamSchedule: AcademicContextValue['updateSubjectExamSchedule'] = async (
    subjectId,
    examType,
    date,
    time,
    room
  ) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const subj = subjects.find((s) => s.id === subjectId);
    if (!subj) throw new Error('Cadeira não encontrada.');
    const sem = semesters.find((s) => s.id === subj.semesterId);
    if (!sem || sem.status !== 'validated') {
      throw new Error('Regra RG03: O semestre precisa estar validado para editar horários de exame.');
    }

    const semSubjects = subjects.filter((s) => s.semesterId === subj.semesterId);
    const conflict = findExamScheduleConflict(semSubjects, subjectId, examType, date, time);
    if (conflict) {
      throw new Error(conflict);
    }

    if (profile?.regime === 'EAD') {
      const eadError = validateEadExamSchedule(semSubjects, subjectId, examType, date, time);
      if (eadError) {
        throw new Error(eadError);
      }
    }

    if (!firebaseUser) {
      setSubjects((prev) =>
        prev.map((s) => {
          if (s.id !== subjectId) return s;
          if (examType === 'normal') {
            const cleanDate = date.slice(0, 10);
            const autoRecurrenceDate = addDaysToYMD(cleanDate, RECURRENCE_DELAY_DAYS);
            return {
              ...s,
              normalExamDate: cleanDate,
              normalExamTime: time.trim().slice(0, 25),
              normalExamRoom: room.trim().slice(0, 40),
              recurrenceExamDate: autoRecurrenceDate || s.recurrenceExamDate,
              recurrenceExamTime: s.recurrenceExamTime || time.trim().slice(0, 25),
              recurrenceExamRoom: s.recurrenceExamRoom || room.trim().slice(0, 40),
            };
          }
          return {
            ...s,
            recurrenceExamDate: date.slice(0, 10),
            recurrenceExamTime: time.trim().slice(0, 25),
            recurrenceExamRoom: room.trim().slice(0, 40),
          };
        })
      );
      return;
    }

    const path = `students/${user.uid}/semesterSubjects/${subjectId}`;
    try {
      if (examType === 'normal') {
        const cleanDate = date.slice(0, 10);
        const autoRecurrenceDate = addDaysToYMD(cleanDate, RECURRENCE_DELAY_DAYS);
        await updateDoc(doc(db, 'students', user.uid, 'semesterSubjects', subjectId), {
          normalExamDate: cleanDate,
          normalExamTime: time.trim().slice(0, 25),
          normalExamRoom: room.trim().slice(0, 40),
          recurrenceExamDate: autoRecurrenceDate || subj.recurrenceExamDate,
          recurrenceExamTime: subj.recurrenceExamTime || time.trim().slice(0, 25),
          recurrenceExamRoom: subj.recurrenceExamRoom || room.trim().slice(0, 40),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'students', user.uid, 'semesterSubjects', subjectId), {
          recurrenceExamDate: date.slice(0, 10),
          recurrenceExamTime: time.trim().slice(0, 25),
          recurrenceExamRoom: room.trim().slice(0, 40),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const regenerateSemesterExams = async (semesterId: string) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const sem = semesters.find((s) => s.id === semesterId);
    if (!sem || sem.status !== 'validated') {
      throw new Error('O semestre precisa estar validado.');
    }
    const semSubjects = subjects.filter((s) => s.semesterId === semesterId);
    const schedules = generateConflictFreeExamSchedule(semSubjects, sem.endDate, profile?.regime);

    if (!firebaseUser) {
      const schedMap = new Map(schedules.map((sc) => [sc.subjectId, sc]));
      setSubjects((prev) =>
        prev.map((s) => {
          const sched = schedMap.get(s.id);
          return sched
            ? {
                ...s,
                normalExamDate: sched.normalExamDate,
                normalExamTime: sched.normalExamTime,
                normalExamRoom: sched.normalExamRoom,
                recurrenceExamDate: sched.recurrenceExamDate,
                recurrenceExamTime: sched.recurrenceExamTime,
                recurrenceExamRoom: sched.recurrenceExamRoom,
              }
            : s;
        })
      );
      setSemesters((prev) =>
        prev.map((s) => (s.id === semesterId ? { ...s, examsGenerated: true } : s))
      );
      return;
    }

    const batch = writeBatch(db);
    for (const sched of schedules) {
      batch.update(doc(db, 'students', user.uid, 'semesterSubjects', sched.subjectId), {
        normalExamDate: sched.normalExamDate,
        normalExamTime: sched.normalExamTime,
        normalExamRoom: sched.normalExamRoom,
        recurrenceExamDate: sched.recurrenceExamDate,
        recurrenceExamTime: sched.recurrenceExamTime,
        recurrenceExamRoom: sched.recurrenceExamRoom,
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'students', user.uid, 'semesters', semesterId), {
      examsGenerated: true,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${user.uid}/semesterSubjects`);
    }
  };

  const generateAllExamsSchedule: AcademicContextValue['generateAllExamsSchedule'] = async () => {
    if (!user) throw new Error('Sessão não iniciada.');
    const uid = user.uid;

    // Collect all enrolled/active semesters (excluding rejected)
    const activeSemesters = semesters.filter((s) => {
      if (s.status === 'rejected') return false;
      const hasSubmittedDocs = Boolean(s.enrollmentSlip || (s.enrollmentProof && s.paymentProof));
      return (
        s.status === 'validated' ||
        s.status === 'closed' ||
        (s.status === 'pending' && hasSubmittedDocs)
      );
    });

    if (activeSemesters.length === 0) {
      throw new Error('Não existem semestres inscritos para gerar o horário de exames.');
    }

    const activeSemIds = new Set(activeSemesters.map((s) => s.id));
    const activeSemNums = new Set(activeSemesters.map((s) => s.semesterNumber));

    // Identify unresolved backlog (failed) subjects across all semesters & history
    const unresolvedKeys = new Set(getUnresolvedFailedSubjects(subjects, history).map((f) => f.key));
    const isUnresolvedBacklog = (s: SemesterSubject) => {
      if (s.result !== 'Reprovado') return false;
      const key = s.courseCode?.trim()
        ? `CODE:${s.courseCode.trim().toUpperCase()}`
        : `NAME:${s.courseName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim()}`;
      return unresolvedKeys.has(key);
    };

    // Gather ALL subjects from all active/enrolled levels + ALL unresolved arrears/backlog subjects
    const targetMap = new Map<string, SemesterSubject>();
    for (const s of subjects) {
      const inActiveSem = activeSemIds.has(s.semesterId) || activeSemNums.has(s.semesterNumber);
      const isBacklog = isUnresolvedBacklog(s);
      if (inActiveSem && s.result !== 'Aprovado') {
        targetMap.set(s.id, s);
      } else if (isBacklog) {
        targetMap.set(s.id, s);
      }
    }

    // Fallback: if all enrolled subjects are already marked approved, still schedule validated semester subjects
    if (targetMap.size === 0) {
      for (const s of subjects) {
        if (activeSemIds.has(s.semesterId) || activeSemNums.has(s.semesterNumber)) {
          targetMap.set(s.id, s);
        }
      }
    }

    const allToSchedule = Array.from(targetMap.values());
    if (allToSchedule.length === 0) {
      throw new Error('Ainda não existem cadeiras carregadas nos semestres inscritos.');
    }

    // Choose the latest semester end date as anchor for exam scheduling
    const sortedEndDates = activeSemesters
      .map((s) => s.endDate)
      .filter((d): d is string => Boolean(d))
      .sort();
    const anchorEndDate =
      sortedEndDates[sortedEndDates.length - 1] || new Date().toISOString().slice(0, 10);

    const schedules = generateConflictFreeExamSchedule(allToSchedule, anchorEndDate, profile?.regime);
    const backlogCount = allToSchedule.filter((s) => isUnresolvedBacklog(s)).length;
    const levelSet = new Set(allToSchedule.map((s) => Math.ceil(s.semesterNumber / 2)));

    if (!firebaseUser) {
      const schedMap = new Map(schedules.map((sc) => [sc.subjectId, sc]));
      const activeIdSet = new Set(activeSemesters.map((s) => s.id));
      setSubjects((prev) =>
        prev.map((s) => {
          const sched = schedMap.get(s.id);
          return sched
            ? {
                ...s,
                normalExamDate: sched.normalExamDate,
                normalExamTime: sched.normalExamTime,
                normalExamRoom: sched.normalExamRoom,
                recurrenceExamDate: sched.recurrenceExamDate,
                recurrenceExamTime: sched.recurrenceExamTime,
                recurrenceExamRoom: sched.recurrenceExamRoom,
              }
            : s;
        })
      );
      setSemesters((prev) =>
        prev.map((s) => (activeIdSet.has(s.id) ? { ...s, examsGenerated: true } : s))
      );
      const maxSemNum = Math.max(...activeSemesters.map((s) => s.semesterNumber));
      await writeAuditLog(
        'GERACAO_HORARIO_COMPLETO',
        `Horário completo gerado para ${schedules.length} cadeira(s) em ${levelSet.size} nível(is) (${backlogCount} em atraso). Recorrência agendada exactamente ${RECURRENCE_DELAY_DAYS} dias após cada Exame Normal.`,
        maxSemNum
      );
      return {
        scheduledCount: schedules.length,
        backlogCount,
        levelCount: levelSet.size,
      };
    }

    // Commit in safe chunks (< 450 ops per Firestore batch)
    const operations: Array<{ type: 'subject' | 'semester'; id: string; payload: Record<string, unknown> }> = [];
    for (const sched of schedules) {
      operations.push({
        type: 'subject',
        id: sched.subjectId,
        payload: {
          normalExamDate: sched.normalExamDate,
          normalExamTime: sched.normalExamTime,
          normalExamRoom: sched.normalExamRoom,
          recurrenceExamDate: sched.recurrenceExamDate,
          recurrenceExamTime: sched.recurrenceExamTime,
          recurrenceExamRoom: sched.recurrenceExamRoom,
          updatedAt: serverTimestamp(),
        },
      });
    }
    for (const sem of activeSemesters) {
      operations.push({
        type: 'semester',
        id: sem.id,
        payload: {
          examsGenerated: true,
          updatedAt: serverTimestamp(),
        },
      });
    }

    try {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const chunk = operations.slice(i, i + CHUNK_SIZE);
        for (const op of chunk) {
          if (op.type === 'subject') {
            batch.update(doc(db, 'students', uid, 'semesterSubjects', op.id), op.payload);
          } else {
            batch.update(doc(db, 'students', uid, 'semesters', op.id), op.payload);
          }
        }
        await batch.commit();
      }

      const maxSemNum = Math.max(...activeSemesters.map((s) => s.semesterNumber));
      await writeAuditLog(
        'GERACAO_HORARIO_COMPLETO',
        `Horário completo gerado para ${schedules.length} cadeira(s) em ${levelSet.size} nível(is) (${backlogCount} em atraso). Recorrência agendada exactamente ${RECURRENCE_DELAY_DAYS} dias após cada Exame Normal.`,
        maxSemNum
      );

      return {
        scheduledCount: schedules.length,
        backlogCount,
        levelCount: levelSet.size,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/semesterSubjects`);
      throw err;
    }
  };

  const updateSubjectAssessments: AcademicContextValue['updateSubjectAssessments'] = async (
    subjectId,
    scores
  ) => {
    if (!user) throw new Error('Sessão não iniciada.');
    const subj = subjects.find((s) => s.id === subjectId);
    if (!subj) throw new Error('Cadeira não encontrada.');
    const sem = semesters.find((s) => s.id === subj.semesterId);
    if (!sem || sem.status !== 'validated') {
      throw new Error('Regra RG03: Não é possível registar notas enquanto o semestre não estiver validado.');
    }

    const isBacklog = isBacklogSubjectAttempt(subj, curriculum, subjects, history);
    const computed = computeSubjectGrades({ ...scores, isBacklog });

    if (!firebaseUser) {
      setSubjects((prev) =>
        prev.map((s) =>
          s.id === subjectId
            ? {
                ...s,
                test1: isBacklog ? null : scores.test1,
                test2: isBacklog ? null : scores.test2,
                assignment: isBacklog ? null : scores.assignment,
                seminar: isBacklog ? null : scores.seminar,
                practice: isBacklog ? null : scores.practice,
                frequencyGrade: isBacklog ? null : computed.frequencyGrade,
                normalExamGrade: scores.normalExamGrade,
                recurrenceExamGrade: scores.recurrenceExamGrade,
                examGrade: computed.examGrade,
                finalGrade: computed.finalGrade,
                result: computed.result,
              }
            : s
        )
      );
      return;
    }

    const path = `students/${user.uid}/semesterSubjects/${subjectId}`;
    try {
      await updateDoc(doc(db, 'students', user.uid, 'semesterSubjects', subjectId), {
        test1: isBacklog ? null : scores.test1,
        test2: isBacklog ? null : scores.test2,
        assignment: isBacklog ? null : scores.assignment,
        seminar: isBacklog ? null : scores.seminar,
        practice: isBacklog ? null : scores.practice,
        frequencyGrade: isBacklog ? null : computed.frequencyGrade,
        normalExamGrade: scores.normalExamGrade,
        recurrenceExamGrade: scores.recurrenceExamGrade,
        examGrade: computed.examGrade,
        finalGrade: computed.finalGrade,
        result: computed.result,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const closeSemester = async (semesterId: string) => {
    if (!user || !profile) throw new Error('Sessão não iniciada.');
    const uid = user.uid;
    const sem = semesters.find((s) => s.id === semesterId);
    if (!sem) throw new Error('Semestre não encontrado.');
    if (sem.status !== 'validated') {
      throw new Error('Apenas semestres validados podem ser encerrados.');
    }

    const semSubjects = subjects.filter((s) => s.semesterId === semesterId);
    if (semSubjects.length === 0) {
      throw new Error('Não existem cadeiras associadas a este semestre.');
    }

    const missingGrades = semSubjects.filter((s) => s.finalGrade === null);
    if (missingGrades.length > 0) {
      throw new Error(
        `Regra RG11/RG14: Existem ${missingGrades.length} cadeira(s) sem nota final (${missingGrades.map((m) => m.courseName).join(', ')}).`
      );
    }

    const missingLecturers = semSubjects.filter((s) => s.lecturerName.trim().length < 2);
    if (missingLecturers.length > 0) {
      throw new Error(
        `Regra RG04/RG05: Existem cadeiras sem docente registado (${missingLecturers.map((m) => m.courseName).join(', ')}).`
      );
    }

    const nowIso = new Date().toISOString();
    const nextSemester = Math.min(profile.totalSemesters, sem.semesterNumber + 1);
    const closedCountAfter = semesters.filter((x) => x.status === 'closed' || x.id === semesterId).length;
    const courseCompleted = closedCountAfter >= profile.totalSemesters;

    if (!firebaseUser) {
      const semSubjIds = new Set(semSubjects.map((s) => s.id));
      const newHistEntries: AcademicHistoryEntry[] = semSubjects.map((s) => ({
        id: sanitizeId(`hist_${sem.semesterNumber}_${s.id}`),
        uid,
        semesterId,
        semesterNumber: sem.semesterNumber,
        academicYear: sem.academicYear,
        courseCode: s.courseCode,
        courseName: s.courseName,
        credits: s.credits,
        lecturerName: s.lecturerName,
        frequencyGrade: s.frequencyGrade ?? s.finalGrade ?? 0,
        examGrade: s.examGrade ?? s.finalGrade ?? 0,
        finalGrade: s.finalGrade ?? 0,
        result: s.result === 'Pendente' ? (s.finalGrade! >= 9.5 ? 'Aprovado' : 'Reprovado') : s.result,
      }));
      setSemesters((prev) =>
        prev.map((s) => (s.id === semesterId ? { ...s, status: 'closed', closedAt: nowIso } : s))
      );
      setSubjects((prev) =>
        prev.map((s) => (semSubjIds.has(s.id) ? { ...s, isLocked: true } : s))
      );
      setHistory((prev) => {
        const newIds = new Set(newHistEntries.map((h) => h.id));
        return [...prev.filter((h) => !newIds.has(h.id)), ...newHistEntries].sort(
          (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
        );
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              currentSemester: courseCompleted
                ? prev.totalSemesters
                : Math.max(prev.currentSemester, nextSemester),
              courseCompleted,
            }
          : prev
      );
      setSelectedSemesterNumber(courseCompleted ? profile.totalSemesters : nextSemester);
      await writeAuditLog(
        'ENCERRAMENTO_SEMESTRE',
        `${sem.semesterNumber}º Semestre (${sem.academicYear}) encerrado com ${semSubjects.length} cadeiras gravadas no histórico permanente.`,
        sem.semesterNumber
      );
      return;
    }

    const batch = writeBatch(db);

    // 1. Close semester
    batch.update(doc(db, 'students', uid, 'semesters', semesterId), {
      status: 'closed',
      closedAt: nowIso,
      updatedAt: serverTimestamp(),
    });

    // 2. Lock subjects & write immutable academicHistory entries
    for (const s of semSubjects) {
      batch.update(doc(db, 'students', uid, 'semesterSubjects', s.id), {
        isLocked: true,
        updatedAt: serverTimestamp(),
      });

      const historyId = sanitizeId(`hist_${sem.semesterNumber}_${s.id}`);
      const safeResult =
        s.result === 'Pendente' ? (s.finalGrade! >= 9.5 ? 'Aprovado' : 'Reprovado') : s.result;

      batch.set(doc(db, 'students', uid, 'academicHistory', historyId), {
        uid,
        semesterId,
        semesterNumber: sem.semesterNumber,
        academicYear: sem.academicYear,
        courseCode: s.courseCode,
        courseName: s.courseName,
        credits: s.credits,
        lecturerName: s.lecturerName,
        frequencyGrade: s.frequencyGrade ?? s.finalGrade ?? 0,
        examGrade: s.examGrade ?? s.finalGrade ?? 0,
        finalGrade: s.finalGrade ?? 0,
        result: safeResult,
        recordedAt: serverTimestamp(),
      });
    }

    // 3. Advance current semester or complete course
    batch.update(doc(db, 'students', uid), {
      currentSemester: courseCompleted ? profile.totalSemesters : Math.max(profile.currentSemester, nextSemester),
      courseCompleted,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setSelectedSemesterNumber(courseCompleted ? profile.totalSemesters : nextSemester);
      await writeAuditLog(
        'ENCERRAMENTO_SEMESTRE',
        `${sem.semesterNumber}º Semestre (${sem.academicYear}) encerrado com ${semSubjects.length} cadeiras gravadas no histórico permanente.`,
        sem.semesterNumber
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/semesters/${semesterId}`);
    }
  };

  const importGradesFromDeclaration: AcademicContextValue['importGradesFromDeclaration'] = async ({
    proofMeta,
    detectedAcademicYear,
    entries,
  }) => {
    if (!user || !profile) throw new Error('Sessão não iniciada.');
    if (entries.length === 0) {
      throw new Error('Nenhuma disciplina seleccionada para alocação.');
    }

    const uid = user.uid;
    const nowIso = new Date().toISOString();
    const semMap = new Map(semesters.map((s) => [s.id, s]));
    const subjByCourseId = new Map(subjects.map((s) => [s.curriculumCourseId, s]));

    // Group entries by target semesterNumber so each semester + its subjects stay in the same atomic WriteBatch
    const entriesBySemester = new Map<number, typeof entries>();
    for (const entry of entries) {
      const semNum = entry.curriculumCourse.semesterNumber;
      const list = entriesBySemester.get(semNum) || [];
      list.push(entry);
      entriesBySemester.set(semNum, list);
    }

    let updatedCount = 0;
    let skippedClosedCount = 0;
    let semestersActivated = 0;
    const touchedSemesters: number[] = [];

    if (!firebaseUser) {
      const nextSemMap = new Map(semesters.map((s) => [s.id, s]));
      const nextSubjMap = new Map(subjects.map((s) => [s.id, s]));

      for (const [semNum, semEntries] of Array.from(entriesBySemester.entries()).sort((a, b) => a[0] - b[0])) {
        const semId = `sem_${semNum}`;
        const existingSem = nextSemMap.get(semId);
        if (existingSem?.status === 'closed') {
          skippedClosedCount += semEntries.length;
          continue;
        }
        const yearOffset = Math.floor((semNum - 1) / 2);
        const fallbackYear = String(profile.admissionYear + yearOffset);
        const entryYear = semEntries.find((e) => e.academicYear && /^\d{4}/.test(e.academicYear.trim()))?.academicYear;
        const detectedYearValid =
          detectedAcademicYear && /^\d{4}/.test(detectedAcademicYear.trim())
            ? detectedAcademicYear.trim()
            : '';
        const resolvedYear = (
          entryYear ||
          detectedYearValid ||
          existingSem?.academicYear ||
          fallbackYear
        )
          .trim()
          .slice(0, 20);

        if (!existingSem) {
          const isFirstHalf = semNum % 2 === 1;
          const baseYear = /^\d{4}/.test(resolvedYear) ? resolvedYear.slice(0, 4) : fallbackYear;
          nextSemMap.set(semId, {
            id: semId,
            uid,
            semesterNumber: semNum,
            academicYear: resolvedYear,
            startDate: isFirstHalf ? `${baseYear}-02-01` : `${baseYear}-08-01`,
            endDate: isFirstHalf ? `${baseYear}-06-30` : `${baseYear}-12-31`,
            status: 'validated',
            rejectionReason: '',
            enrollmentProof: null,
            paymentProof: null,
            officialImportProof: proofMeta,
            examsGenerated: false,
            validatedAt: nowIso,
            closedAt: '',
          });
          semestersActivated += 1;
        } else {
          if (existingSem.status !== 'validated') semestersActivated += 1;
          nextSemMap.set(semId, {
            ...existingSem,
            academicYear: resolvedYear,
            status: 'validated',
            rejectionReason: '',
            officialImportProof: proofMeta,
            validatedAt: existingSem.validatedAt || nowIso,
          });
        }

        touchedSemesters.push(semNum);
        const importedCourseIds = new Set<string>();

        for (const entry of semEntries) {
          const c = entry.curriculumCourse;
          importedCourseIds.add(c.id);
          const existingSubj =
            subjByCourseId.get(c.id) ||
            subjects.find(
              (s) =>
                s.semesterNumber === semNum &&
                (s.courseCode.toUpperCase() === c.code.toUpperCase() ||
                  s.courseName.toLowerCase() === c.name.toLowerCase())
            );
          if (existingSubj) {
            if (existingSubj.isLocked) {
              skippedClosedCount += 1;
              continue;
            }
            nextSubjMap.set(existingSubj.id, {
              ...existingSubj,
              frequencyGrade: entry.frequencyGrade,
              normalExamGrade: entry.normalExamGrade,
              recurrenceExamGrade: entry.recurrenceExamGrade,
              examGrade: entry.examGrade,
              finalGrade: entry.finalGrade,
              result: entry.result,
            });
          } else {
            const subjId = sanitizeId(`sub_${semNum}_${c.id}`);
            nextSubjMap.set(subjId, {
              id: subjId,
              uid,
              semesterId: semId,
              semesterNumber: semNum,
              curriculumCourseId: c.id,
              courseCode: c.code,
              courseName: c.name,
              credits: c.credits,
              workloadHours: c.workloadHours,
              courseType: c.courseType,
              lecturerName: '',
              lecturerCategory: '',
              lecturerContact: '',
              test1: null,
              test2: null,
              assignment: null,
              seminar: null,
              practice: null,
              frequencyGrade: entry.frequencyGrade,
              normalExamDate: '',
              normalExamTime: '',
              normalExamRoom: '',
              normalExamGrade: entry.normalExamGrade,
              recurrenceExamDate: '',
              recurrenceExamTime: '',
              recurrenceExamRoom: '',
              recurrenceExamGrade: entry.recurrenceExamGrade,
              examGrade: entry.examGrade,
              finalGrade: entry.finalGrade,
              result: entry.result,
              isLocked: false,
            });
          }
          updatedCount += 1;
        }

        const siblingCourses = curriculum.filter(
          (c) => c.semesterNumber === semNum && !importedCourseIds.has(c.id)
        );
        for (const c of siblingCourses) {
          const alreadyExists =
            subjByCourseId.has(c.id) ||
            subjects.some(
              (s) =>
                s.semesterNumber === semNum &&
                (s.courseCode.toUpperCase() === c.code.toUpperCase() ||
                  s.courseName.toLowerCase() === c.name.toLowerCase())
            );
          if (alreadyExists) continue;
          const subjId = sanitizeId(`sub_${semNum}_${c.id}`);
          nextSubjMap.set(subjId, {
            id: subjId,
            uid,
            semesterId: semId,
            semesterNumber: semNum,
            curriculumCourseId: c.id,
            courseCode: c.code,
            courseName: c.name,
            credits: c.credits,
            workloadHours: c.workloadHours,
            courseType: c.courseType,
            lecturerName: '',
            lecturerCategory: '',
            lecturerContact: '',
            test1: null,
            test2: null,
            assignment: null,
            seminar: null,
            practice: null,
            frequencyGrade: null,
            normalExamDate: '',
            normalExamTime: '',
            normalExamRoom: '',
            normalExamGrade: null,
            recurrenceExamDate: '',
            recurrenceExamTime: '',
            recurrenceExamRoom: '',
            recurrenceExamGrade: null,
            examGrade: null,
            finalGrade: null,
            result: 'Pendente',
            isLocked: false,
          });
        }
      }

      setSemesters(Array.from(nextSemMap.values()).sort((a, b) => a.semesterNumber - b.semesterNumber));
      setSubjects(
        Array.from(nextSubjMap.values()).sort(
          (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
        )
      );
      if (touchedSemesters.length > 0) {
        const maxTouched = Math.max(...touchedSemesters);
        if (maxTouched > (profile.currentSemester || 1)) {
          setProfile((prev) =>
            prev ? { ...prev, currentSemester: Math.min(prev.totalSemesters, maxTouched) } : prev
          );
        }
        setSelectedSemesterNumber(maxTouched);
      }
      await writeAuditLog(
        'IMPORTACAO_DECLARACAO_NOTAS',
        `Declaração "${proofMeta.fileName}" alocada: ${updatedCount} cadeiras actualizadas em ${touchedSemesters.length} semestre(s) activado(s).`,
        touchedSemesters[touchedSemesters.length - 1] || selectedSemesterNumber
      );
      return { updatedCount, skippedClosedCount, semestersActivated, touchedSemesters };
    }

    let batch = writeBatch(db);
    let opsInBatch = 0;

    const commitIfNeeded = async () => {
      if (opsInBatch > 0) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    };

    try {
      for (const [semNum, semEntries] of Array.from(entriesBySemester.entries()).sort((a, b) => a[0] - b[0])) {
        if (opsInBatch + semEntries.length + 1 > 400) {
          await commitIfNeeded();
        }

        const semId = `sem_${semNum}`;
        const existingSem = semMap.get(semId);

        if (existingSem?.status === 'closed') {
          skippedClosedCount += semEntries.length;
          continue;
        }

        const yearOffset = Math.floor((semNum - 1) / 2);
        const fallbackYear = String(profile.admissionYear + yearOffset);
        const entryYear = semEntries.find((e) => e.academicYear && /^\d{4}/.test(e.academicYear.trim()))?.academicYear;
        const detectedYearValid =
          detectedAcademicYear && /^\d{4}/.test(detectedAcademicYear.trim())
            ? detectedAcademicYear.trim()
            : '';
        const resolvedYear = (
          entryYear ||
          detectedYearValid ||
          existingSem?.academicYear ||
          fallbackYear
        )
          .trim()
          .slice(0, 20);

        if (!existingSem) {
          const isFirstHalf = semNum % 2 === 1;
          const baseYear = /^\d{4}/.test(resolvedYear) ? resolvedYear.slice(0, 4) : fallbackYear;
          batch.set(doc(db, 'students', uid, 'semesters', semId), {
            uid,
            semesterNumber: semNum,
            academicYear: resolvedYear,
            startDate: isFirstHalf ? `${baseYear}-02-01` : `${baseYear}-08-01`,
            endDate: isFirstHalf ? `${baseYear}-06-30` : `${baseYear}-12-31`,
            status: 'validated',
            rejectionReason: '',
            enrollmentProof: null,
            paymentProof: null,
            officialImportProof: proofMeta,
            examsGenerated: false,
            validatedAt: nowIso,
            closedAt: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          semestersActivated += 1;
          opsInBatch += 1;
        } else {
          if (existingSem.status !== 'validated') {
            semestersActivated += 1;
          }
          batch.update(doc(db, 'students', uid, 'semesters', semId), {
            academicYear: resolvedYear,
            status: 'validated',
            rejectionReason: '',
            officialImportProof: proofMeta,
            validatedAt: existingSem.validatedAt || nowIso,
            examsGenerated: existingSem.examsGenerated,
            updatedAt: serverTimestamp(),
          });
          opsInBatch += 1;
        }

        touchedSemesters.push(semNum);
        const importedCourseIds = new Set<string>();

        for (const entry of semEntries) {
          const c = entry.curriculumCourse;
          importedCourseIds.add(c.id);
          const existingSubj =
            subjByCourseId.get(c.id) ||
            subjects.find(
              (s) =>
                s.semesterNumber === semNum &&
                (s.courseCode.toUpperCase() === c.code.toUpperCase() ||
                  s.courseName.toLowerCase() === c.name.toLowerCase())
            );

          if (existingSubj) {
            if (existingSubj.isLocked) {
              skippedClosedCount += 1;
              continue;
            }
            batch.update(doc(db, 'students', uid, 'semesterSubjects', existingSubj.id), {
              frequencyGrade: entry.frequencyGrade,
              normalExamGrade: entry.normalExamGrade,
              recurrenceExamGrade: entry.recurrenceExamGrade,
              examGrade: entry.examGrade,
              finalGrade: entry.finalGrade,
              result: entry.result,
              updatedAt: serverTimestamp(),
            });
          } else {
            const subjId = sanitizeId(`sub_${semNum}_${c.id}`);
            batch.set(doc(db, 'students', uid, 'semesterSubjects', subjId), {
              uid,
              semesterId: semId,
              semesterNumber: semNum,
              curriculumCourseId: c.id,
              courseCode: c.code,
              courseName: c.name,
              credits: c.credits,
              workloadHours: c.workloadHours,
              courseType: c.courseType,
              lecturerName: '',
              lecturerCategory: '',
              lecturerContact: '',
              test1: null,
              test2: null,
              assignment: null,
              seminar: null,
              practice: null,
              frequencyGrade: entry.frequencyGrade,
              normalExamDate: '',
              normalExamTime: '',
              normalExamRoom: '',
              normalExamGrade: entry.normalExamGrade,
              recurrenceExamDate: '',
              recurrenceExamTime: '',
              recurrenceExamRoom: '',
              recurrenceExamGrade: entry.recurrenceExamGrade,
              examGrade: entry.examGrade,
              finalGrade: entry.finalGrade,
              result: entry.result,
              isLocked: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          updatedCount += 1;
          opsInBatch += 1;
        }

        // Also ensure remaining curriculum courses for this enrolled semester exist so Caderneta/Docentes/Exames stay complete
        const siblingCourses = curriculum.filter(
          (c) => c.semesterNumber === semNum && !importedCourseIds.has(c.id)
        );
        for (const c of siblingCourses) {
          const alreadyExists =
            subjByCourseId.has(c.id) ||
            subjects.some(
              (s) =>
                s.semesterNumber === semNum &&
                (s.courseCode.toUpperCase() === c.code.toUpperCase() ||
                  s.courseName.toLowerCase() === c.name.toLowerCase())
            );
          if (alreadyExists) continue;
          if (opsInBatch + 1 > 400) {
            await commitIfNeeded();
          }
          const subjId = sanitizeId(`sub_${semNum}_${c.id}`);
          batch.set(doc(db, 'students', uid, 'semesterSubjects', subjId), {
            uid,
            semesterId: semId,
            semesterNumber: semNum,
            curriculumCourseId: c.id,
            courseCode: c.code,
            courseName: c.name,
            credits: c.credits,
            workloadHours: c.workloadHours,
            courseType: c.courseType,
            lecturerName: '',
            lecturerCategory: '',
            lecturerContact: '',
            test1: null,
            test2: null,
            assignment: null,
            seminar: null,
            practice: null,
            frequencyGrade: null,
            normalExamDate: '',
            normalExamTime: '',
            normalExamRoom: '',
            normalExamGrade: null,
            recurrenceExamDate: '',
            recurrenceExamTime: '',
            recurrenceExamRoom: '',
            recurrenceExamGrade: null,
            examGrade: null,
            finalGrade: null,
            result: 'Pendente',
            isLocked: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          opsInBatch += 1;
        }
      }

      if (touchedSemesters.length > 0) {
        const maxTouched = Math.max(...touchedSemesters);
        if (maxTouched > (profile.currentSemester || 1)) {
          if (opsInBatch + 1 > 400) {
            await commitIfNeeded();
          }
          batch.update(doc(db, 'students', uid), {
            currentSemester: Math.min(profile.totalSemesters, maxTouched),
            updatedAt: serverTimestamp(),
          });
          opsInBatch += 1;
        }
      }

      await commitIfNeeded();

      if (touchedSemesters.length > 0) {
        const focusSem = Math.max(...touchedSemesters);
        setSelectedSemesterNumber(focusSem);
      }

      await writeAuditLog(
        'IMPORTACAO_DECLARACAO_NOTAS',
        `Declaração "${proofMeta.fileName}" alocada: ${updatedCount} cadeiras actualizadas em ${touchedSemesters.length} semestre(s) activado(s).`,
        touchedSemesters[touchedSemesters.length - 1] || selectedSemesterNumber
      );

      return { updatedCount, skippedClosedCount, semestersActivated, touchedSemesters };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/semesterSubjects`);
    }
  };

  const importExamCalendar: AcademicContextValue['importExamCalendar'] = async ({
    proofMeta,
    detectedAcademicYear,
    entries,
  }) => {
    if (!user || !profile) throw new Error('Sessão não iniciada.');
    if (entries.length === 0) {
      throw new Error('Nenhuma linha de exame seleccionada para importação.');
    }

    const uid = user.uid;
    const nowIso = new Date().toISOString();
    const semMap = new Map(semesters.map((s) => [s.id, s]));
    const subjByCourseId = new Map(subjects.map((s) => [s.curriculumCourseId, s]));

    // Aggregate multiple exam rows (e.g., normal + recurrence) per curriculumCourse.id
    interface MergedCalendarCourse {
      curriculumCourse: CurriculumCourse;
      normalExamDate?: string;
      normalExamTime?: string;
      normalExamRoom?: string;
      recurrenceExamDate?: string;
      recurrenceExamTime?: string;
      recurrenceExamRoom?: string;
      lecturerName?: string;
      lecturerCategory?: string;
      lecturerContact?: string;
    }

    const mergedByCourse = new Map<string, MergedCalendarCourse>();
    for (const entry of entries) {
      const c = entry.curriculumCourse;
      const prev: MergedCalendarCourse = mergedByCourse.get(c.id) || { curriculumCourse: c };
      if (entry.examType === 'normal') {
        if (entry.examDate) prev.normalExamDate = entry.examDate.slice(0, 10);
        if (entry.examTime) prev.normalExamTime = entry.examTime.trim().slice(0, 25);
        if (entry.examRoom) prev.normalExamRoom = entry.examRoom.trim().slice(0, 40);
      } else {
        if (entry.examDate) prev.recurrenceExamDate = entry.examDate.slice(0, 10);
        if (entry.examTime) prev.recurrenceExamTime = entry.examTime.trim().slice(0, 25);
        if (entry.examRoom) prev.recurrenceExamRoom = entry.examRoom.trim().slice(0, 40);
      }
      if (entry.lecturerName.trim()) {
        prev.lecturerName = entry.lecturerName.trim().slice(0, 140);
      }
      if (entry.lecturerCategory.trim()) {
        prev.lecturerCategory = entry.lecturerCategory.trim().slice(0, 80);
      }
      if (entry.lecturerContact.trim()) {
        prev.lecturerContact = entry.lecturerContact.trim().slice(0, 120);
      }
      mergedByCourse.set(c.id, prev);
    }

    const bySemester = new Map<number, MergedCalendarCourse[]>();
    for (const item of mergedByCourse.values()) {
      const semNum = item.curriculumCourse.semesterNumber;
      const list = bySemester.get(semNum) || [];
      list.push(item);
      bySemester.set(semNum, list);
    }

    let updatedCount = 0;
    let skippedClosedCount = 0;
    let lecturersUpdated = 0;
    const touchedSemesters: number[] = [];

    if (!firebaseUser) {
      const nextSemMap = new Map(semesters.map((s) => [s.id, s]));
      const nextSubjMap = new Map(subjects.map((s) => [s.id, s]));

      for (const [semNum, semCourses] of Array.from(bySemester.entries()).sort((a, b) => a[0] - b[0])) {
        const semId = `sem_${semNum}`;
        const existingSem = nextSemMap.get(semId);
        if (existingSem?.status === 'closed') {
          skippedClosedCount += semCourses.length;
          continue;
        }
        const yearOffset = Math.floor((semNum - 1) / 2);
        const fallbackYear = String(profile.admissionYear + yearOffset);
        const resolvedYear = (
          existingSem?.academicYear ||
          (detectedAcademicYear && /^\d{4}/.test(detectedAcademicYear.trim()) ? detectedAcademicYear : '') ||
          fallbackYear
        )
          .trim()
          .slice(0, 20);

        if (!existingSem) {
          const isFirstHalf = semNum % 2 === 1;
          const baseYear = /^\d{4}/.test(resolvedYear) ? resolvedYear.slice(0, 4) : fallbackYear;
          nextSemMap.set(semId, {
            id: semId,
            uid,
            semesterNumber: semNum,
            academicYear: resolvedYear,
            startDate: isFirstHalf ? `${baseYear}-02-01` : `${baseYear}-08-01`,
            endDate: isFirstHalf ? `${baseYear}-06-30` : `${baseYear}-12-31`,
            status: 'validated',
            rejectionReason: '',
            enrollmentProof: null,
            paymentProof: null,
            officialImportProof: proofMeta,
            examsGenerated: true,
            validatedAt: nowIso,
            closedAt: '',
          });
        } else {
          nextSemMap.set(semId, {
            ...existingSem,
            academicYear: resolvedYear,
            status: 'validated',
            rejectionReason: '',
            officialImportProof: proofMeta,
            validatedAt: existingSem.validatedAt || nowIso,
            examsGenerated: true,
          });
        }

        touchedSemesters.push(semNum);
        for (const item of semCourses) {
          const c = item.curriculumCourse;
          const existingSubj =
            subjByCourseId.get(c.id) ||
            subjects.find(
              (s) =>
                s.semesterNumber === semNum &&
                (s.courseCode.toUpperCase() === c.code.toUpperCase() ||
                  s.courseName.toLowerCase() === c.name.toLowerCase())
            );
          if (existingSubj) {
            if (existingSubj.isLocked) {
              skippedClosedCount += 1;
              continue;
            }
            if (item.lecturerName) lecturersUpdated += 1;
            nextSubjMap.set(existingSubj.id, {
              ...existingSubj,
              lecturerName: item.lecturerName || existingSubj.lecturerName,
              lecturerCategory: item.lecturerCategory || existingSubj.lecturerCategory,
              lecturerContact: item.lecturerContact || existingSubj.lecturerContact,
              normalExamDate: item.normalExamDate || existingSubj.normalExamDate,
              normalExamTime: item.normalExamTime || existingSubj.normalExamTime,
              normalExamRoom: item.normalExamRoom || existingSubj.normalExamRoom,
              recurrenceExamDate: item.recurrenceExamDate || existingSubj.recurrenceExamDate,
              recurrenceExamTime: item.recurrenceExamTime || existingSubj.recurrenceExamTime,
              recurrenceExamRoom: item.recurrenceExamRoom || existingSubj.recurrenceExamRoom,
            });
          } else {
            const subjId = sanitizeId(`sub_${semNum}_${c.id}`);
            if (item.lecturerName) lecturersUpdated += 1;
            nextSubjMap.set(subjId, {
              id: subjId,
              uid,
              semesterId: semId,
              semesterNumber: semNum,
              curriculumCourseId: c.id,
              courseCode: c.code,
              courseName: c.name,
              credits: c.credits,
              workloadHours: c.workloadHours,
              courseType: c.courseType,
              lecturerName: item.lecturerName || '',
              lecturerCategory: item.lecturerCategory || '',
              lecturerContact: item.lecturerContact || '',
              test1: null,
              test2: null,
              assignment: null,
              seminar: null,
              practice: null,
              frequencyGrade: null,
              normalExamDate: item.normalExamDate || '',
              normalExamTime: item.normalExamTime || '',
              normalExamRoom: item.normalExamRoom || '',
              normalExamGrade: null,
              recurrenceExamDate: item.recurrenceExamDate || '',
              recurrenceExamTime: item.recurrenceExamTime || '',
              recurrenceExamRoom: item.recurrenceExamRoom || '',
              recurrenceExamGrade: null,
              examGrade: null,
              finalGrade: null,
              result: 'Pendente',
              isLocked: false,
            });
          }
          updatedCount += 1;
        }
      }

      setSemesters(Array.from(nextSemMap.values()).sort((a, b) => a.semesterNumber - b.semesterNumber));
      setSubjects(
        Array.from(nextSubjMap.values()).sort(
          (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
        )
      );
      await writeAuditLog(
        'IMPORTACAO_CALENDARIO_EXAMES',
        `Calendário "${proofMeta.fileName}" importado: ${updatedCount} cadeiras actualizadas e ${lecturersUpdated} docente(s) afixados.`,
        touchedSemesters[0] || selectedSemesterNumber
      );
      return { updatedCount, skippedClosedCount, lecturersUpdated };
    }

    let batch = writeBatch(db);
    let opsInBatch = 0;

    const commitIfNeeded = async () => {
      if (opsInBatch > 0) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    };

    try {
      for (const [semNum, semCourses] of Array.from(bySemester.entries()).sort((a, b) => a[0] - b[0])) {
        if (opsInBatch + semCourses.length + 1 > 400) {
          await commitIfNeeded();
        }

        const semId = `sem_${semNum}`;
        const existingSem = semMap.get(semId);

        if (existingSem?.status === 'closed') {
          skippedClosedCount += semCourses.length;
          continue;
        }

        const yearOffset = Math.floor((semNum - 1) / 2);
        const fallbackYear = String(profile.admissionYear + yearOffset);
        const resolvedYear = (
          existingSem?.academicYear ||
          (detectedAcademicYear && /^\d{4}/.test(detectedAcademicYear.trim()) ? detectedAcademicYear : '') ||
          fallbackYear
        )
          .trim()
          .slice(0, 20);

        if (!existingSem) {
          const isFirstHalf = semNum % 2 === 1;
          const baseYear = /^\d{4}/.test(resolvedYear) ? resolvedYear.slice(0, 4) : fallbackYear;
          batch.set(doc(db, 'students', uid, 'semesters', semId), {
            uid,
            semesterNumber: semNum,
            academicYear: resolvedYear,
            startDate: isFirstHalf ? `${baseYear}-02-01` : `${baseYear}-08-01`,
            endDate: isFirstHalf ? `${baseYear}-06-30` : `${baseYear}-12-31`,
            status: 'validated',
            rejectionReason: '',
            enrollmentProof: null,
            paymentProof: null,
            officialImportProof: proofMeta,
            examsGenerated: true,
            validatedAt: nowIso,
            closedAt: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          opsInBatch += 1;
        } else {
          batch.update(doc(db, 'students', uid, 'semesters', semId), {
            academicYear: resolvedYear,
            status: 'validated',
            rejectionReason: '',
            officialImportProof: proofMeta,
            validatedAt: existingSem.validatedAt || nowIso,
            examsGenerated: true,
            updatedAt: serverTimestamp(),
          });
          opsInBatch += 1;
        }

        touchedSemesters.push(semNum);

        for (const item of semCourses) {
          const c = item.curriculumCourse;
          const existingSubj =
            subjByCourseId.get(c.id) ||
            subjects.find(
              (s) =>
                s.semesterNumber === semNum &&
                (s.courseCode.toUpperCase() === c.code.toUpperCase() ||
                  s.courseName.toLowerCase() === c.name.toLowerCase())
            );

          if (existingSubj) {
            if (existingSubj.isLocked) {
              skippedClosedCount += 1;
              continue;
            }
            const nextLecturerName = item.lecturerName || existingSubj.lecturerName;
            if (item.lecturerName) lecturersUpdated += 1;
            batch.update(doc(db, 'students', uid, 'semesterSubjects', existingSubj.id), {
              lecturerName: nextLecturerName,
              lecturerCategory: item.lecturerCategory || existingSubj.lecturerCategory,
              lecturerContact: item.lecturerContact || existingSubj.lecturerContact,
              normalExamDate: item.normalExamDate || existingSubj.normalExamDate,
              normalExamTime: item.normalExamTime || existingSubj.normalExamTime,
              normalExamRoom: item.normalExamRoom || existingSubj.normalExamRoom,
              recurrenceExamDate: item.recurrenceExamDate || existingSubj.recurrenceExamDate,
              recurrenceExamTime: item.recurrenceExamTime || existingSubj.recurrenceExamTime,
              recurrenceExamRoom: item.recurrenceExamRoom || existingSubj.recurrenceExamRoom,
              updatedAt: serverTimestamp(),
            });
          } else {
            const subjId = sanitizeId(`sub_${semNum}_${c.id}`);
            if (item.lecturerName) lecturersUpdated += 1;
            batch.set(doc(db, 'students', uid, 'semesterSubjects', subjId), {
              uid,
              semesterId: semId,
              semesterNumber: semNum,
              curriculumCourseId: c.id,
              courseCode: c.code,
              courseName: c.name,
              credits: c.credits,
              workloadHours: c.workloadHours,
              courseType: c.courseType,
              lecturerName: item.lecturerName || '',
              lecturerCategory: item.lecturerCategory || '',
              lecturerContact: item.lecturerContact || '',
              test1: null,
              test2: null,
              assignment: null,
              seminar: null,
              practice: null,
              frequencyGrade: null,
              normalExamDate: item.normalExamDate || '',
              normalExamTime: item.normalExamTime || '',
              normalExamRoom: item.normalExamRoom || '',
              normalExamGrade: null,
              recurrenceExamDate: item.recurrenceExamDate || '',
              recurrenceExamTime: item.recurrenceExamTime || '',
              recurrenceExamRoom: item.recurrenceExamRoom || '',
              recurrenceExamGrade: null,
              examGrade: null,
              finalGrade: null,
              result: 'Pendente',
              isLocked: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          updatedCount += 1;
          opsInBatch += 1;
        }
      }

      await commitIfNeeded();
      await writeAuditLog(
        'IMPORTACAO_CALENDARIO_EXAMES',
        `Calendário "${proofMeta.fileName}" importado: ${updatedCount} cadeiras actualizadas e ${lecturersUpdated} docente(s) afixados.`,
        touchedSemesters[0] || selectedSemesterNumber
      );

      return { updatedCount, skippedClosedCount, lecturersUpdated };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `students/${uid}/semesterSubjects`);
    }
  };

  const indicators = useMemo(
    () => calculateAcademicIndicators(curriculum, subjects, history),
    [curriculum, subjects, history]
  );

  const currentSemesterRecord = useMemo(
    () => semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null,
    [semesters, selectedSemesterNumber]
  );

  const currentSubjects = useMemo(
    () => subjects.filter((s) => s.semesterNumber === selectedSemesterNumber),
    [subjects, selectedSemesterNumber]
  );

  const alerts = useMemo(
    () =>
      buildAcademicAlerts({
        profile,
        currentSemester: currentSemesterRecord,
        currentSubjects,
        allSubjects: subjects,
        history,
      }),
    [profile, currentSemesterRecord, currentSubjects, subjects, history]
  );

  const value: AcademicContextValue = {
    authReady,
    user,
    isLocalSession,
    loadingData,
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    auditLogs,
    uploadedDocuments,
    universities,
    indicators,
    alerts,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
    studentActiveMenu,
    setStudentActiveMenu,
    newEnrollmentRequestId,
    requestNewEnrollment,
    isCredentialsConfirmed,
    setIsCredentialsConfirmed,
    isRegisteringProfile,
    setIsRegisteringProfile,
    awaitingRegistrationConfirm,
    setAwaitingRegistrationConfirm,
    authError,
    clearAuthError,
    confirmCredentials,
    loginWithStudentCredentials,
    signInWithGoogle,
    logout,
    createUniversity,
    updateUniversityLogo,
    deleteUniversity,
    createFaculty,
    deleteFaculty,
    createCourse,
    deleteCourse,
    registerStudentProfile,
    createStudentAccountFromCover,
    updateStudentProfile,
    addCurriculumCourse,
    loadCurriculumTemplate,
    removeCurriculumCourse,
    generateSemestersFromCurriculum,
    submitSemesterEnrollment,
    saveSemesterEnrollmentSlip,
    validateSemester,
    rejectSemester,
    updateSubjectLecturer,
    updateSubjectExamSchedule,
    regenerateSemesterExams,
    generateAllExamsSchedule,
    updateSubjectAssessments,
    closeSemester,
    importGradesFromDeclaration,
    importExamCalendar,
    recordUploadedDocument,
    currentRole,
    setCurrentRole,
    switchRole,
    directorProfile,
    updateDirectorProfile,
    registeredDirectors,
    registerDirectorByAdmin,
    deleteDirectorByAdmin,
    courseManagement,
    updateCourseManagement,
    lecturers,
    addLecturer,
    updateLecturer,
    deleteLecturer,
    subjectAssignments,
    assignLecturerToSubject,
    loginAsDirector,
    logoutDirector,
    isDirectorAuthenticated,
    isAdminAuthenticated,
    loginAsAdmin,
    logoutAdmin,
    customCoursePlans,
    saveCourseCurriculumPlan,
    deleteCourseCurriculumPlan,
    isCurriculumPlanDisabled,
    getCourseCurriculumPlan,
    getLevelPerformanceReport,
    dbConnected,
    dbSyncing,
    isSystemOwnerConnected,
    syncAllDataToFirestore,
    listAllStudentsForAdmin,
    deleteSelectedStudents,
    clearAllTestDataFromSystem,
  };

  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>;
}

export function useAcademic() {
  const ctx = useContext(AcademicContext);
  if (!ctx) throw new Error('useAcademic deve ser utilizado dentro de AcademicProvider.');
  return ctx;
}
