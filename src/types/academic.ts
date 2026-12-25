export type GenderType = 'Masculino' | 'Feminino' | 'Outro';
export type StudyRegime = 'Laboral' | 'Pós-laboral' | 'EAD';
export type CourseType = 'Obrigatória' | 'Optativa' | 'Nuclear' | 'Complementar' | 'Transversal';
export type SemesterStatus = 'not_started' | 'pending' | 'validated' | 'rejected' | 'closed';
export type SubjectResult = 'Pendente' | 'Aprovado' | 'Reprovado' | 'Admitido a recorrência';

export interface ProofDocumentMeta {
  fileName: string;
  fileType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'text/csv' | 'text/plain';
  fileSize: number;
  referenceCode: string;
  uploadedAt: string;
}

export interface StudentProfile {
  uid: string;
  fullName: string;
  idDocumentNumber: string;
  birthDate: string;
  gender: GenderType;
  phone: string;
  email: string;
  address: string;
  photoUrl: string;
  universityId: string;
  universityName: string;
  universityAcronym: string;
  universityLogoUrl?: string;
  provinceId?: string;
  provinceName?: string;
  districtId?: string;
  districtName?: string;
  facultyId: string;
  facultyName: string;
  courseId: string;
  courseName: string;
  academicDegree: string;
  courseDurationYears: number;
  totalSemesters: number;
  admissionYear: number;
  studentNumber: string;
  regime: StudyRegime;
  passwordHash?: string;
  curriculumPlanFileName?: string;
  curriculumPlanFileUploadedAt?: string;
  currentSemester: number;
  curriculumLoaded: boolean;
  courseCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CurriculumCourse {
  id: string;
  uid: string;
  code: string;
  name: string;
  semesterNumber: number;
  credits: number;
  workloadHours: number;
  courseType: CourseType;
  prerequisites: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EnrollmentSlipSubject {
  order: number;
  courseName: string;
  level: number | null;
  semesterInLevel: number | null;
  turma: string;
  matchedCourseCode?: string;
}

export interface TuitionInstallment {
  label: string;
  entity: string;
  reference: string;
  amount: string;
  dueDate: string;
}

export interface EnrollmentSlipData {
  inscriptionNumber: string;
  copyLabel: string;
  issuedAt: string;
  academicYear: string;
  level: number | null;
  semesterInLevel: number | null;
  studentName: string;
  studentNumber: string;
  courseName: string;
  extensionName: string;
  campusName: string;
  eadPortalUrl: string;
  eadUsername: string;
  paymentNetworks: string;
  enrolledSubjects: EnrollmentSlipSubject[];
  tuitionInstallments: TuitionInstallment[];
}

export interface SemesterRecord {
  id: string;
  uid: string;
  semesterNumber: number;
  academicYear: string;
  startDate: string;
  endDate: string;
  status: SemesterStatus;
  rejectionReason: string;
  enrollmentProof: ProofDocumentMeta | null;
  paymentProof: ProofDocumentMeta | null;
  officialImportProof?: ProofDocumentMeta | null;
  enrollmentSlip?: EnrollmentSlipData | null;
  examsGenerated: boolean;
  validatedAt: string;
  closedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SemesterSubject {
  id: string;
  uid: string;
  semesterId: string;
  semesterNumber: number;
  curriculumCourseId: string;
  courseCode: string;
  courseName: string;
  credits: number;
  workloadHours: number;
  courseType: CourseType;
  lecturerName: string;
  lecturerCategory: string;
  lecturerContact: string;
  test1: number | null;
  test2: number | null;
  assignment: number | null;
  seminar: number | null;
  practice: number | null;
  frequencyGrade: number | null;
  normalExamDate: string;
  normalExamTime: string;
  normalExamRoom: string;
  normalExamGrade: number | null;
  recurrenceExamDate: string;
  recurrenceExamTime: string;
  recurrenceExamRoom: string;
  recurrenceExamGrade: number | null;
  examGrade: number | null;
  finalGrade: number | null;
  result: SubjectResult;
  isLocked: boolean;
  lecturerLockedByDirector?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AcademicHistoryEntry {
  id: string;
  uid: string;
  semesterId: string;
  semesterNumber: number;
  academicYear: string;
  courseCode: string;
  courseName: string;
  credits: number;
  lecturerName: string;
  frequencyGrade: number;
  examGrade: number;
  finalGrade: number;
  result: 'Aprovado' | 'Reprovado' | 'Admitido a recorrência';
  recordedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  uid: string;
  action: string;
  details: string;
  semesterNumber: number;
  createdAt?: unknown;
}

export type UploadedDocumentCategory =
  | 'grade_declaration'
  | 'enrollment_slip'
  | 'payment_proof'
  | 'exam_calendar'
  | 'curriculum_plan'
  | 'other';

export interface UploadedDocumentRecord {
  id: string;
  uid: string;
  category: UploadedDocumentCategory;
  fileName: string;
  fileType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'text/csv' | 'text/plain';
  fileSize: number;
  referenceCode: string;
  semesterNumber: number;
  academicYear: string;
  localStorageKey: string;
  summary: string;
  uploadedAt: string;
  createdAt?: unknown;
}

export interface CatalogCourse {
  id: string;
  universityId: string;
  facultyId: string;
  name: string;
  academicDegree: string;
  durationYears: number;
  totalSemesters: number;
  regime?: StudyRegime;
  isCustom?: boolean;
}

export interface CatalogFaculty {
  id: string;
  universityId: string;
  name: string;
  courses: CatalogCourse[];
  isCustom?: boolean;
}

export interface CatalogUniversity {
  id: string;
  name: string;
  acronym: string;
  logoUrl?: string;
  provinceId?: string;
  districtId?: string;
  faculties: CatalogFaculty[];
  isCustom?: boolean;
}

export interface AcademicIndicators {
  totalCurriculumCourses: number;
  enrolledSubjectsCount: number;
  completedCoursesCount: number;
  failedCoursesCount: number;
  pendingCoursesCount: number;
  totalCurriculumCredits: number;
  earnedCredits: number;
  overallAverage: number | null;
  completionPercentage: number;
}

export interface AcademicAlert {
  id: string;
  type: 'proofs' | 'lecturers' | 'grades' | 'exams' | 'failed' | 'end_of_semester';
  severity: 'error' | 'warning' | 'info';
  title: string;
  message: string;
  items: string[];
  targetView: AppView;
}

export type CourseChatRole = 'Estudante' | 'Docente' | 'Diretor de Curso';

export interface CourseChatMessage {
  id: string;
  roomId: string;
  uid: string;
  senderName: string;
  senderRole: CourseChatRole;
  senderCode: string;
  courseName: string;
  universityAcronym: string;
  channel: string;
  text: string;
  isSmsAlert: boolean;
  createdAt?: unknown;
}

export type UserRole = 'student' | 'director' | 'admin';

export interface CourseDirectorProfile {
  id: string;
  fullName: string;
  title: string;
  nuit?: string;
  password?: string;
  email: string;
  phone: string;
  department: string;
  universityId: string;
  universityName: string;
  universityAcronym: string;
  facultyId: string;
  facultyName: string;
  courseId: string;
  courseName: string;
  academicDegree: string;
  officeRoom?: string;
  consultationHours?: string;
  avatarUrl?: string;
}

export interface LecturerRecord {
  id: string;
  fullName: string;
  academicTitle: 'Doutor' | 'Mestre' | 'Licenciado' | 'Especialista' | 'Pós-Doutor';
  nuit?: string;
  password?: string;
  category:
    | 'Professor Catedrático'
    | 'Professor Associado'
    | 'Professor Auxiliar'
    | 'Assistente'
    | 'Assistente Estagiário'
    | 'Monitor';
  email: string;
  phone: string;
  department: string;
  specialtyArea: string;
  status: 'Ativo' | 'Licença' | 'Inativo';
  assignedCourseCodes: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SubjectLecturerAssignment {
  id: string;
  courseCode: string;
  courseName: string;
  semesterNumber: number;
  academicYear: string;
  turma: string;
  primaryLecturerId: string;
  primaryLecturerName: string;
  primaryLecturerCategory: string;
  primaryLecturerContact: string;
  assistantLecturerName?: string;
  isLockedByDirector: boolean;
  assignedAt: string;
  assignedByDirector: string;
}

export interface CourseManagementData {
  courseId: string;
  courseName: string;
  degree: string;
  durationYears: number;
  totalSemesters: number;
  regime: StudyRegime;
  universityName: string;
  universityAcronym: string;
  facultyName: string;
  directorName: string;
  directorTitle: string;
  directorEmail: string;
  directorPhone: string;
  academicCalendarYear: string;
  description: string;
  minimumPassingGrade: number;
  recurrenceThreshold: number;
  totalCurriculumCredits: number;
}

export interface LevelCourseReportItem {
  courseCode: string;
  courseName: string;
  semesterNumber: number;
  credits: number;
  lecturerName: string;
  lecturerCategory: string;
  enrolledCount: number;
  passedCount: number;
  failedCount: number;
  recurrenceCount: number;
  averageGrade: number | null;
  passRatePercentage: number;
  riskStatus: 'Excelente' | 'Normal' | 'Atenção' | 'Crítico';
}

export interface LevelPerformanceReport {
  level: number;
  academicYear: string;
  totalStudents: number;
  totalEnrollments: number;
  passedEnrollments: number;
  failedEnrollments: number;
  recurrenceEnrollments: number;
  overallPassRate: number;
  overallFailureRate: number;
  overallLevelAverage: number | null;
  gradeDistribution: {
    reproved: number; // 0 - 9
    sufficient: number; // 10 - 13
    good: number; // 14 - 15
    veryGood: number; // 16 - 17
    excellent: number; // 18 - 20
  };
  courses: LevelCourseReportItem[];
}

export type AppView =
  | 'overview'
  | 'caderneta'
  | 'student_profile'
  | 'institution_profile'
  | 'curriculum'
  | 'enrollment'
  | 'subjects'
  | 'exams'
  | 'grades'
  | 'taken_courses'
  | 'course_chat'
  | 'memoria_descritiva'
  | 'closure'
  | 'history'
  | 'director_course'
  | 'director_subjects'
  | 'director_curriculum'
  | 'director_lecturers'
  | 'director_reports'
  | 'director_ies';

