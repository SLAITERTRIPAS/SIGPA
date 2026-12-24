import { SemesterRecord, SemesterStatus, StudentProfile } from '../types/academic';

export interface LevelSemesterInfo {
  globalSemester: number;
  level: number;
  semInLevel: 1 | 2;
  totalLevels: number;
  totalSemesters: number;
}

export function getLevelAndSemester(
  globalSemester: number,
  profile: Pick<StudentProfile, 'courseDurationYears' | 'totalSemesters'> | null
): LevelSemesterInfo {
  const totalSemesters = Math.max(1, profile?.totalSemesters || 8);
  const totalLevels = Math.max(
    1,
    profile?.courseDurationYears || Math.ceil(totalSemesters / 2)
  );
  const clamped = Math.min(totalSemesters, Math.max(1, globalSemester));
  const level = Math.ceil(clamped / 2);
  const semInLevel: 1 | 2 = clamped % 2 === 1 ? 1 : 2;

  return {
    globalSemester: clamped,
    level,
    semInLevel,
    totalLevels,
    totalSemesters,
  };
}

export function toGlobalSemester(
  level: number,
  semInLevel: 1 | 2,
  totalSemesters: number
): number {
  const raw = (Math.max(1, level) - 1) * 2 + semInLevel;
  return Math.min(Math.max(1, totalSemesters), Math.max(1, raw));
}

export function formatLevelSemesterTitle(
  globalSemester: number,
  profile: Pick<StudentProfile, 'courseDurationYears' | 'totalSemesters'> | null
): string {
  const info = getLevelAndSemester(globalSemester, profile);
  return `${info.level}º Nível (${info.level}º Ano) · ${info.semInLevel}º Semestre`;
}

export function getSemesterStatusBadge(status?: SemesterStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'validated':
      return {
        label: 'Validado',
        classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'pending':
      return {
        label: 'Pendente',
        classes: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'rejected':
      return {
        label: 'Rejeitado',
        classes: 'bg-red-50 text-red-700 border-red-200',
      };
    case 'closed':
      return {
        label: 'Encerrado',
        classes: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    case 'not_started':
      return {
        label: 'Por iniciar',
        classes: 'bg-slate-50 text-slate-600 border-slate-200',
      };
    default:
      return {
        label: 'Previsto no plano',
        classes: 'bg-blue-50 text-blue-800 border-blue-200',
      };
  }
}

export interface InstitutionHierarchyLines {
  universityLine: string;
  extensionLine: string;
  facultyLine: string;
  courseLine: string;
}

export function getInstitutionHierarchyLines(profile: {
  universityName: string;
  universityAcronym?: string;
  districtName?: string;
  facultyName: string;
  courseName: string;
  regime?: string;
}): InstitutionHierarchyLines {
  const rawUni = (profile.universityName || '').trim();
  let universityLine = rawUni;
  let extensionLine = '';

  const dashMatch = rawUni.match(/^(.+?)\s*[—–-]\s*(Extens[aã]o.+)$/i);
  if (dashMatch) {
    universityLine = dashMatch[1].trim();
    extensionLine = `— ${dashMatch[2].trim()}`;
  } else {
    const parenMatch = rawUni.match(/^(.+?)\s*\((Extens[aã]o[^)]+)\)\s*$/i);
    if (parenMatch) {
      universityLine = parenMatch[1].trim();
      extensionLine = `— ${parenMatch[2].trim()}`;
    } else if (profile.districtName && rawUni.toLowerCase().includes('púnguè')) {
      extensionLine = `— Extensão de ${profile.districtName}`;
    }
  }

  const facultyLine = (profile.facultyName || '').trim();
  let courseLine = (profile.courseName || '').trim();
  if (
    profile.regime === 'EAD' &&
    courseLine &&
    !/\(ead\)/i.test(courseLine)
  ) {
    courseLine = `${courseLine} (EAD)`;
  }

  return {
    universityLine,
    extensionLine,
    facultyLine,
    courseLine,
  };
}

/**
 * Official semester academic calendar periods:
 * - 1st semester (odd global semesterNumber): February 1 to June 30
 * - 2nd semester (even global semesterNumber): August 1 to December 31
 */
export function getDefaultSemesterDates(
  semesterNumber: number,
  academicYear: string | number
): { startDate: string; endDate: string } {
  const yearMatch = String(academicYear).trim().match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const isFirstHalf = semesterNumber % 2 === 1;
  return isFirstHalf
    ? { startDate: `${year}-02-01`, endDate: `${year}-06-30` }
    : { startDate: `${year}-08-01`, endDate: `${year}-12-31` };
}

export function getSemesterPeriodLabel(semesterNumber: number, short = false): string {
  const isFirstHalf = semesterNumber % 2 === 1;
  if (short) {
    return isFirstHalf ? 'Fev–Jun' : 'Ago–Dez';
  }
  return isFirstHalf ? 'Fevereiro – Junho' : 'Agosto – Dezembro';
}

/**
 * A semester is considered enrolled when validated, closed, or pending with submitted proof/slip.
 * Unenrolled semesters (not_started or rejected) must stay hidden outside enrollment/curriculum views.
 */
export function isSemesterEnrolled(sem: SemesterRecord | undefined | null): boolean {
  if (!sem) return false;
  if (sem.status === 'rejected') return false;
  const hasSubmittedDocs = Boolean(
    sem.enrollmentSlip || (sem.enrollmentProof && sem.paymentProof)
  );
  return (
    sem.status === 'validated' ||
    sem.status === 'closed' ||
    (sem.status === 'pending' && hasSubmittedDocs)
  );
}

export function getEnrolledSemesters(semesters: SemesterRecord[]): SemesterRecord[] {
  return semesters
    .filter(isSemesterEnrolled)
    .sort((a, b) => a.semesterNumber - b.semesterNumber);
}
