import type { User } from 'firebase/auth';
import {
  AcademicHistoryEntry,
  AuditLogEntry,
  CatalogUniversity,
  CurriculumCourse,
  SemesterRecord,
  SemesterSubject,
  StudentProfile,
  UploadedDocumentRecord,
} from '../types/academic';
import { sanitizeId } from './academicEngine';

export interface LocalStudentWorkspace {
  profile: StudentProfile | null;
  curriculum: CurriculumCourse[];
  semesters: SemesterRecord[];
  subjects: SemesterSubject[];
  history: AcademicHistoryEntry[];
  auditLogs: AuditLogEntry[];
  uploadedDocuments: UploadedDocumentRecord[];
  updatedAt: string;
}

const WORKSPACE_PREFIX = 'sigpa_local_workspace_v1_';
const ACTIVE_LOCAL_UID_KEY = 'sigpa_active_local_uid_v1';
const CUSTOM_UNIVS_KEY = 'sigpa_custom_universities_v1';

export function makeLocalStudentUid(studentNumber: string): string {
  const safe = sanitizeId(studentNumber || 'estudante') || 'estudante';
  return `local_${safe}`;
}

export function getActiveLocalStudentUid(): string | null {
  try {
    return sessionStorage.getItem(ACTIVE_LOCAL_UID_KEY) || localStorage.getItem(ACTIVE_LOCAL_UID_KEY);
  } catch {
    return null;
  }
}

export function setActiveLocalStudentUid(uid: string | null): void {
  try {
    if (uid) {
      sessionStorage.setItem(ACTIVE_LOCAL_UID_KEY, uid);
      localStorage.setItem(ACTIVE_LOCAL_UID_KEY, uid);
    } else {
      sessionStorage.removeItem(ACTIVE_LOCAL_UID_KEY);
      localStorage.removeItem(ACTIVE_LOCAL_UID_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalWorkspace(uid: string): LocalStudentWorkspace | null {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${WORKSPACE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalStudentWorkspace>;
    return {
      profile: parsed.profile ?? null,
      curriculum: Array.isArray(parsed.curriculum) ? parsed.curriculum : [],
      semesters: Array.isArray(parsed.semesters) ? parsed.semesters : [],
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      uploadedDocuments: Array.isArray(parsed.uploadedDocuments) ? parsed.uploadedDocuments : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveLocalWorkspace(uid: string, data: Omit<LocalStudentWorkspace, 'updatedAt'>): void {
  if (!uid) return;
  try {
    const payload: LocalStudentWorkspace = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(`${WORKSPACE_PREFIX}${uid}`, JSON.stringify(payload));
  } catch (err) {
    console.warn('Não foi possível gravar os dados locais do estudante:', err);
  }
}

export function loadCustomUniversitiesLocal(): CatalogUniversity[] {
  try {
    const raw = localStorage.getItem(CUSTOM_UNIVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomUniversitiesLocal(list: CatalogUniversity[]): void {
  try {
    localStorage.setItem(CUSTOM_UNIVS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function synthesizeLocalUser(uid: string, email: string, displayName: string): User {
  return {
    uid,
    email: email || null,
    displayName: displayName || null,
    emailVerified: true,
    isAnonymous: false,
    metadata: {},
    providerData: [],
    refreshToken: '',
    tenantId: null,
    phoneNumber: null,
    photoURL: null,
    providerId: 'password',
    delete: async () => {},
    getIdToken: async () => '',
    getIdTokenResult: async () => ({
      authTime: new Date().toISOString(),
      claims: {},
      expirationTime: new Date(Date.now() + 3600_000).toISOString(),
      issuedAtTime: new Date().toISOString(),
      signInProvider: 'password',
      signInSecondFactor: null,
      token: '',
    }),
    reload: async () => {},
    toJSON: () => ({ uid, email, displayName }),
  } as unknown as User;
}
