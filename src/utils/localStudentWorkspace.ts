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

export function findLocalWorkspaceByStudentNumber(
  studentNumber: string
): { uid: string; workspace: LocalStudentWorkspace } | null {
  const norm = studentNumber.trim().toUpperCase();
  const compact = norm.replace(/[^A-Z0-9]/g, '');
  if (!norm) return null;

  const directUid = makeLocalStudentUid(norm);
  const directWs = loadLocalWorkspace(directUid);
  if (directWs?.profile) {
    return { uid: directUid, workspace: directWs };
  }

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(WORKSPACE_PREFIX)) continue;
      const uid = key.slice(WORKSPACE_PREFIX.length);
      const ws = loadLocalWorkspace(uid);
      if (!ws?.profile?.studentNumber) continue;
      const wsNum = ws.profile.studentNumber.trim().toUpperCase();
      const wsCompact = wsNum.replace(/[^A-Z0-9]/g, '');
      if (wsNum === norm || (compact && wsCompact === compact)) {
        return { uid, workspace: ws };
      }
    }
  } catch {
    // ignore storage access issues
  }
  return null;
}

export function listAllLocalWorkspaces(): Array<{ uid: string; workspace: LocalStudentWorkspace }> {
  const results: Array<{ uid: string; workspace: LocalStudentWorkspace }> = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(WORKSPACE_PREFIX)) continue;
      const uid = key.slice(WORKSPACE_PREFIX.length);
      const ws = loadLocalWorkspace(uid);
      if (ws?.profile?.studentNumber || ws?.profile?.email) {
        results.push({ uid, workspace: ws });
      }
    }
  } catch {
    // ignore storage access issues
  }
  results.sort((a, b) => (b.workspace.updatedAt || '').localeCompare(a.workspace.updatedAt || ''));
  return results;
}

export function findLocalWorkspaceByIdentifier(
  identifier: string
): { uid: string; workspace: LocalStudentWorkspace } | null {
  const raw = identifier.trim();
  if (!raw) return null;
  const norm = raw.toLowerCase();
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const digits = raw.replace(/\D/g, '');
  const last9 = digits.length >= 9 ? digits.slice(-9) : '';

  const all = listAllLocalWorkspaces();
  for (const item of all) {
    const p = item.workspace.profile;
    if (!p) continue;
    const pCode = (p.studentNumber || '').trim().toLowerCase();
    const pCompact = (p.studentNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const pEmail = (p.email || '').trim().toLowerCase();
    const pPhoneDigits = (p.phone || '').replace(/\D/g, '');
    const pPhoneLast9 = pPhoneDigits.length >= 9 ? pPhoneDigits.slice(-9) : '';
    const pDoc = (p.idDocumentNumber || '').trim().toLowerCase();
    const pDocCompact = (p.idDocumentNumber || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (pCode && pCode === norm) return item;
    if (compact.length >= 4 && pCompact && pCompact === compact) return item;
    if (pEmail && pEmail === norm) return item;
    if (pDoc && pDoc === norm) return item;
    if (compact.length >= 5 && pDocCompact && pDocCompact === compact) return item;
    if (digits.length >= 6 && pPhoneDigits) {
      if (pPhoneDigits.includes(digits) || digits.includes(pPhoneDigits)) return item;
      if (last9 && pPhoneLast9 && last9 === pPhoneLast9) return item;
    }
  }
  return null;
}

export function updateLocalWorkspacePasswordHash(studentNumber: string, passwordHash: string): void {
  const norm = studentNumber.trim().toUpperCase();
  const compact = norm.replace(/[^A-Z0-9]/g, '');
  if (!norm || !passwordHash) return;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(WORKSPACE_PREFIX)) continue;
      const uid = key.slice(WORKSPACE_PREFIX.length);
      const ws = loadLocalWorkspace(uid);
      if (!ws?.profile?.studentNumber) continue;
      const wsNum = ws.profile.studentNumber.trim().toUpperCase();
      const wsCompact = wsNum.replace(/[^A-Z0-9]/g, '');
      if (wsNum === norm || (compact && wsCompact === compact)) {
        saveLocalWorkspace(uid, {
          ...ws,
          profile: {
            ...ws.profile,
            passwordHash,
          },
        });
      }
    }
  } catch {
    // ignore
  }
}

export function clearAllLocalStudentWorkspaces(): number {
  let cleared = 0;
  const studentPrefixes = [
    WORKSPACE_PREFIX,
    'pa_lecturer_evals_',
    'sigpa_local_chat_v1_',
  ];
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (studentPrefixes.some((prefix) => key.startsWith(prefix))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => {
      localStorage.removeItem(key);
      cleared += 1;
    });
    if (localStorage.getItem(ACTIVE_LOCAL_UID_KEY) !== null) {
      localStorage.removeItem(ACTIVE_LOCAL_UID_KEY);
      cleared += 1;
    }
    if (sessionStorage.getItem(ACTIVE_LOCAL_UID_KEY) !== null) {
      sessionStorage.removeItem(ACTIVE_LOCAL_UID_KEY);
      cleared += 1;
    }
  } catch {
    // ignore
  }
  return cleared;
}

export function clearLocalWorkspacesForStudents(
  targets: Array<{ uid?: string; studentNumber?: string; email?: string }>
): { cleared: number; removedUids: string[] } {
  if (targets.length === 0) return { cleared: 0, removedUids: [] };
  let cleared = 0;
  const uidSet = new Set<string>();
  const codeSet = new Set<string>();
  const emailSet = new Set<string>();

  for (const t of targets) {
    if (t.uid?.trim()) uidSet.add(t.uid.trim());
    const compact = (t.studentNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (compact) {
      codeSet.add(compact);
      uidSet.add(makeLocalStudentUid(t.studentNumber || ''));
    }
    if (t.email?.trim()) emailSet.add(t.email.trim().toLowerCase());
  }

  const matchedUids = new Set<string>(uidSet);
  try {
    // Match workspaces by UID, studentNumber, or email
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith(WORKSPACE_PREFIX)) {
        const wsUid = key.slice(WORKSPACE_PREFIX.length);
        let shouldRemove = uidSet.has(wsUid);
        if (!shouldRemove) {
          const ws = loadLocalWorkspace(wsUid);
          const pCode = (ws?.profile?.studentNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
          const pEmail = (ws?.profile?.email || '').trim().toLowerCase();
          if ((pCode && codeSet.has(pCode)) || (pEmail && emailSet.has(pEmail))) {
            shouldRemove = true;
          }
        }
        if (shouldRemove) {
          matchedUids.add(wsUid);
          keysToRemove.push(key);
        }
      }
    }

    // Also remove lecturer evaluation caches for those exact student UIDs (NEVER touch Memória Descritiva!)
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith('pa_lecturer_evals_')) {
        const evalUid = key.slice('pa_lecturer_evals_'.length);
        if (matchedUids.has(evalUid)) {
          keysToRemove.push(key);
        }
      }
    }

    Array.from(new Set(keysToRemove)).forEach((key) => {
      localStorage.removeItem(key);
      cleared += 1;
    });

    const activeLocalUid = localStorage.getItem(ACTIVE_LOCAL_UID_KEY) || sessionStorage.getItem(ACTIVE_LOCAL_UID_KEY);
    if (activeLocalUid && matchedUids.has(activeLocalUid)) {
      localStorage.removeItem(ACTIVE_LOCAL_UID_KEY);
      sessionStorage.removeItem(ACTIVE_LOCAL_UID_KEY);
      cleared += 1;
    }
  } catch {
    // ignore
  }

  return { cleared, removedUids: Array.from(matchedUids) };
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

export interface StoredCoursePlanItem {
  code: string;
  name: string;
  semesterNumber: number;
  credits: number;
  workloadHours: number;
  courseType: 'Obrigatória' | 'Optativa' | 'Nuclear' | 'Complementar' | 'Transversal';
  prerequisites: string[];
}

export interface StoredCoursePlan {
  courseKey: string;
  courseName: string;
  universityAcronym?: string;
  sourceFileName?: string;
  updatedAt: string;
  courses: StoredCoursePlanItem[];
}

const CUSTOM_COURSE_PLANS_KEY = 'sigpa_custom_course_plans_v1';
const HIDDEN_CATALOG_KEY = 'sigpa_hidden_catalog_v1';

export interface HiddenCatalogConfig {
  universityIds: string[];
  facultyIds: string[];
  courseIds: string[];
  disabledCurriculumKeys: string[];
}

export const EMPTY_HIDDEN_CATALOG: HiddenCatalogConfig = {
  universityIds: [],
  facultyIds: [],
  courseIds: [],
  disabledCurriculumKeys: [],
};

export function loadHiddenCatalogLocal(): HiddenCatalogConfig {
  try {
    const raw = localStorage.getItem(HIDDEN_CATALOG_KEY);
    if (!raw) return { ...EMPTY_HIDDEN_CATALOG };
    const parsed = JSON.parse(raw) as Partial<HiddenCatalogConfig>;
    return {
      universityIds: Array.isArray(parsed.universityIds) ? parsed.universityIds.map(String) : [],
      facultyIds: Array.isArray(parsed.facultyIds) ? parsed.facultyIds.map(String) : [],
      courseIds: Array.isArray(parsed.courseIds) ? parsed.courseIds.map(String) : [],
      disabledCurriculumKeys: Array.isArray(parsed.disabledCurriculumKeys)
        ? parsed.disabledCurriculumKeys.map(String)
        : [],
    };
  } catch {
    return { ...EMPTY_HIDDEN_CATALOG };
  }
}

export function saveHiddenCatalogLocal(cfg: HiddenCatalogConfig): void {
  try {
    localStorage.setItem(HIDDEN_CATALOG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function loadCustomCoursePlansLocal(): Record<string, StoredCoursePlan> {
  try {
    const raw = localStorage.getItem(CUSTOM_COURSE_PLANS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredCoursePlan>) : {};
  } catch {
    return {};
  }
}

export function saveCustomCoursePlansLocal(plans: Record<string, StoredCoursePlan>): void {
  try {
    localStorage.setItem(CUSTOM_COURSE_PLANS_KEY, JSON.stringify(plans));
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
