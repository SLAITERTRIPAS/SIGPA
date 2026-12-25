import {
  CourseDirectorProfile,
  CourseManagementData,
  LecturerRecord,
  SubjectLecturerAssignment,
} from '../types/academic';

export interface SystemAdminProfile {
  nuit: string;
  password: string;
  fullName: string;
  email: string;
}

export const SYSTEM_ADMIN_PROFILE: SystemAdminProfile = {
  nuit: '108164611',
  password: '231383',
  fullName: 'SLAITER TRIPAS',
  email: 'slaitertripas@gmail.com',
};

export const EMPTY_DIRECTOR_PROFILE: CourseDirectorProfile = {
  id: '',
  fullName: '',
  title: '',
  nuit: '',
  password: '',
  email: '',
  phone: '',
  department: '',
  universityId: '',
  universityName: '',
  universityAcronym: '',
  facultyId: '',
  facultyName: '',
  courseId: '',
  courseName: '',
  academicDegree: '',
  officeRoom: '',
  consultationHours: '',
};

export const EMPTY_COURSE_MANAGEMENT: CourseManagementData = {
  courseId: '',
  courseName: '',
  degree: 'Licenciatura',
  durationYears: 4,
  totalSemesters: 8,
  regime: 'Laboral',
  universityName: '',
  universityAcronym: '',
  facultyName: '',
  directorName: '',
  directorTitle: '',
  directorEmail: '',
  directorPhone: '',
  academicCalendarYear: '',
  description: '',
  minimumPassingGrade: 10,
  recurrenceThreshold: 8,
  totalCurriculumCredits: 240,
};

export const DEFAULT_DIRECTOR_PROFILE: CourseDirectorProfile = EMPTY_DIRECTOR_PROFILE;
export const DEFAULT_COURSE_MANAGEMENT: CourseManagementData = EMPTY_COURSE_MANAGEMENT;
export const DEFAULT_LECTURERS: LecturerRecord[] = [];
export const DEFAULT_ASSIGNMENTS: SubjectLecturerAssignment[] = [];
