import {
  CurriculumCourse,
  EnrollmentSlipData,
  ProofDocumentMeta,
  SubjectResult,
} from '../types/academic';
import { computeSubjectGrades, roundFinalGrade } from './academicEngine';
import {
  extractSlipEnrollmentYear,
  resolveSlipLevelAndSemester,
} from './enrollmentYearValidation';

export interface ParsedGradeStatementEntry {
  courseCode: string;
  courseName: string;
  level: number | null;
  semesterNumber: number | null;
  academicYear: string;
  frequencyGrade: number | null;
  normalExamGrade: number | null;
  recurrenceExamGrade: number | null;
  finalGrade: number | null;
  observation: string;
  result: string;
}

export interface ParsedGradeStatementResponse {
  detectedAcademicYear: string;
  entries: ParsedGradeStatementEntry[];
}

export interface ParsedExamCalendarEntry {
  courseCode: string;
  courseName: string;
  level: number | null;
  semesterNumber: number | null;
  examType: 'normal' | 'recurrence';
  examDate: string;
  examTime: string;
  examRoom: string;
  lecturerName: string;
  lecturerCategory: string;
  lecturerContact: string;
}

export interface ParsedExamCalendarResponse {
  detectedAcademicYear: string;
  entries: ParsedExamCalendarEntry[];
}

const ALLOWED_IMPORT_EXTS = ['pdf', 'jpg', 'jpeg', 'png', 'csv', 'txt'];

export function isAllowedImportDocument(file: File): boolean {
  const mime = file.type.toLowerCase();
  if (
    [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'text/csv',
      'text/plain',
      'application/vnd.ms-excel',
    ].includes(mime)
  ) {
    return true;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return ALLOWED_IMPORT_EXTS.includes(ext);
}

export function normalizeImportMimeType(file: File): ProofDocumentMeta['fileType'] {
  const mime = file.type.toLowerCase();
  if (mime === 'application/pdf') return 'application/pdf';
  if (mime === 'image/png') return 'image/png';
  if (mime === 'image/jpeg') return 'image/jpeg';
  if (mime === 'text/csv' || mime === 'application/vnd.ms-excel') return 'text/csv';
  if (mime === 'text/plain') return 'text/plain';

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'csv') return 'text/csv';
  if (ext === 'txt') return 'text/plain';
  return 'image/jpeg';
}

export function buildImportProofMeta(file: File, prefix: 'DECL' | 'CAL'): ProofDocumentMeta {
  return {
    fileName: file.name.slice(0, 180),
    fileType: normalizeImportMimeType(file),
    fileSize: Math.max(1, Math.min(file.size || 1, 10485760)),
    referenceCode: `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`,
    uploadedAt: new Date().toISOString(),
  };
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o ficheiro seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export async function parseGradeStatementDocument(
  file: File,
  curriculumCourses: CurriculumCourse[]
): Promise<ParsedGradeStatementResponse> {
  const base64Data = await fileToBase64(file);
  const mimeType = normalizeImportMimeType(file);

  const response = await fetch('/api/documents/parse-grade-statement', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType,
      base64Data,
      curriculumCourses: curriculumCourses.map((c) => ({
        code: c.code,
        name: c.name,
        semesterNumber: c.semesterNumber,
      })),
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao analisar a declaração de notas.');
  }
  return {
    detectedAcademicYear: payload.detectedAcademicYear || '',
    entries: Array.isArray(payload.entries) ? payload.entries : [],
  };
}

export async function parseExamCalendarDocument(
  file: File,
  curriculumCourses: CurriculumCourse[]
): Promise<ParsedExamCalendarResponse> {
  const base64Data = await fileToBase64(file);
  const mimeType = normalizeImportMimeType(file);

  const response = await fetch('/api/documents/parse-exam-calendar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType,
      base64Data,
      curriculumCourses: curriculumCourses.map((c) => ({
        code: c.code,
        name: c.name,
        semesterNumber: c.semesterNumber,
      })),
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao analisar o calendário de exames.');
  }
  return {
    detectedAcademicYear: payload.detectedAcademicYear || '',
    entries: Array.isArray(payload.entries) ? payload.entries : [],
  };
}

export async function parseEnrollmentProofDocument(
  file: File,
  curriculumCourses: CurriculumCourse[]
): Promise<EnrollmentSlipData> {
  const base64Data = await fileToBase64(file);
  const mimeType = normalizeImportMimeType(file);

  const response = await fetch('/api/documents/parse-enrollment-proof', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType,
      base64Data,
      curriculumCourses: curriculumCourses.map((c) => ({
        code: c.code,
        name: c.name,
        semesterNumber: c.semesterNumber,
      })),
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Erro ao extrair a Ficha de Inscrição Semestral.');
  }

  const rawSubjects = Array.isArray(payload.enrolledSubjects) ? payload.enrolledSubjects : [];
  const rawInstallments = Array.isArray(payload.tuitionInstallments)
    ? payload.tuitionInstallments
    : [];

  const enrolledSubjects = rawSubjects
    .slice(0, 30)
    .map((s: Record<string, unknown>, idx: number) => {
      const courseName = String(s.courseName || '').slice(0, 160);
      const lvl =
        typeof s.level === 'number' && s.level >= 1 && s.level <= 10 ? Math.round(s.level) : null;
      const semInL =
        typeof s.semesterInLevel === 'number' &&
        (s.semesterInLevel === 1 || s.semesterInLevel === 2)
          ? s.semesterInLevel
          : null;
      const matched = matchCourseToCurriculum(
        {
          courseName,
          level: lvl,
          semesterNumber: lvl && semInL ? (lvl - 1) * 2 + semInL : null,
        },
        curriculumCourses
      );
      return {
        order: typeof s.order === 'number' ? s.order : idx + 1,
        courseName,
        level: lvl,
        semesterInLevel: semInL,
        turma: String(s.turma || '').slice(0, 24),
        matchedCourseCode: matched?.code || '',
      };
    });

  const tuitionInstallments = rawInstallments
    .slice(0, 24)
    .map((t: Record<string, unknown>) => ({
      label: String(t.label || '').slice(0, 80),
      entity: String(t.entity || '').slice(0, 30),
      reference: String(t.reference || '').slice(0, 60),
      amount: String(t.amount || '').slice(0, 30),
      dueDate: String(t.dueDate || '').slice(0, 30),
    }));

  const rawSlip: EnrollmentSlipData = {
    inscriptionNumber: String(payload.inscriptionNumber || '').slice(0, 60),
    copyLabel: String(payload.copyLabel || '').slice(0, 40),
    issuedAt: String(payload.issuedAt || '').slice(0, 60),
    academicYear: String(payload.academicYear || '').slice(0, 20),
    level:
      typeof payload.level === 'number' && payload.level >= 1 && payload.level <= 10
        ? Math.round(payload.level)
        : null,
    semesterInLevel:
      typeof payload.semesterInLevel === 'number' &&
      (payload.semesterInLevel === 1 || payload.semesterInLevel === 2)
        ? payload.semesterInLevel
        : null,
    studentName: String(payload.studentName || '').slice(0, 140),
    studentNumber: String(payload.studentNumber || '').slice(0, 60),
    courseName: String(payload.courseName || '').slice(0, 180),
    extensionName: String(payload.extensionName || '').slice(0, 180),
    campusName: String(payload.campusName || '').slice(0, 120),
    eadPortalUrl: String(payload.eadPortalUrl || '').slice(0, 180),
    eadUsername: String(payload.eadUsername || '').slice(0, 80),
    paymentNetworks: String(payload.paymentNetworks || '').slice(0, 120),
    enrolledSubjects,
    tuitionInstallments,
  };

  const { year: normalizedYear } = extractSlipEnrollmentYear(rawSlip);
  const { level: inferredLevel, semesterInLevel: inferredSem } =
    resolveSlipLevelAndSemester(rawSlip);

  return {
    ...rawSlip,
    academicYear: normalizedYear || rawSlip.academicYear,
    level: inferredLevel,
    semesterInLevel: inferredSem,
  };
}

const PT_STOPWORDS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'a',
  'o',
  'ao',
  'na',
  'no',
  'para',
  'com',
]);

export function normalizePortugueseText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeCourseName(raw: string): string[] {
  return normalizePortugueseText(raw)
    .split(' ')
    .filter((t) => t.length > 0 && !PT_STOPWORDS.has(t));
}

export function matchCourseToCurriculum(
  params: {
    courseCode?: string;
    courseName: string;
    level?: number | null;
    semesterNumber?: number | null;
  },
  curriculum: CurriculumCourse[]
): CurriculumCourse | null {
  if (curriculum.length === 0) return null;

  const cleanCode = (params.courseCode || '').trim().toUpperCase();
  const cleanName = normalizePortugueseText(params.courseName || '');
  const entryLevel = params.level ?? (params.semesterNumber ? Math.ceil(params.semesterNumber / 2) : null);

  const scoreMatch = (c: CurriculumCourse): number => {
    let score = 0;
    if (cleanCode && c.code.trim().toUpperCase() === cleanCode) {
      score += 100;
    }

    const cNorm = normalizePortugueseText(c.name);
    if (cleanName && cNorm === cleanName) {
      score += 90;
    } else if (cleanName && cNorm) {
      if (cNorm.includes(cleanName) || cleanName.includes(cNorm)) {
        const minLen = Math.min(cNorm.length, cleanName.length);
        const maxLen = Math.max(cNorm.length, cleanName.length);
        score += 55 + (minLen / maxLen) * 20;
      } else {
        const t1 = tokenizeCourseName(cleanName);
        const t2 = tokenizeCourseName(c.name);
        if (t1.length > 0 && t2.length > 0) {
          const set2 = new Set(t2);
          const overlap = t1.filter((w) => set2.has(w)).length;
          const union = new Set([...t1, ...t2]).size;
          const jaccard = union > 0 ? overlap / union : 0;
          score += jaccard * 75;
        }
      }
    }

    if (params.semesterNumber && c.semesterNumber === params.semesterNumber) {
      score += 12;
    } else if (entryLevel && Math.ceil(c.semesterNumber / 2) === entryLevel) {
      score += 6;
    }

    return score;
  };

  let best: CurriculumCourse | null = null;
  let bestScore = 0;
  for (const c of curriculum) {
    const s = scoreMatch(c);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }

  return bestScore >= 42 ? best : null;
}

export function clampGrade(val: number | null | undefined): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const num = Number(val);
  return Math.min(20, Math.max(0, Math.round(num * 100) / 100));
}

export function resolveDeclaredGrades(entry: ParsedGradeStatementEntry): {
  frequencyGrade: number | null;
  normalExamGrade: number | null;
  recurrenceExamGrade: number | null;
  examGrade: number | null;
  finalGrade: number | null;
  result: SubjectResult;
} {
  const frequencyGrade = clampGrade(entry.frequencyGrade);
  const normalExamGrade = clampGrade(entry.normalExamGrade);
  const recurrenceExamGrade = clampGrade(entry.recurrenceExamGrade);
  const declaredFinal = clampGrade(entry.finalGrade);

  const examGrade = recurrenceExamGrade ?? normalExamGrade;

  const fallback = computeSubjectGrades({
    test1: null,
    test2: null,
    assignment: null,
    seminar: null,
    practice: null,
    manualFrequencyGrade: frequencyGrade,
    normalExamGrade,
    recurrenceExamGrade,
  });

  const rawFinal = declaredFinal ?? fallback.finalGrade;
  const finalGrade = roundFinalGrade(rawFinal);

  const rawText = `${entry.result || ''} ${entry.observation || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  let result: SubjectResult = 'Pendente';
  if (rawText.includes('aprov') || rawText.includes('dispens')) {
    result = 'Aprovado';
  } else if (rawText.includes('recorrenc')) {
    result = 'Admitido a recorrência';
  } else if (rawText.includes('reprov') || rawText.includes('exclu')) {
    result = 'Reprovado';
  } else if (finalGrade !== null) {
    if (finalGrade >= 10) {
      result = 'Aprovado';
    } else if (recurrenceExamGrade === null && finalGrade >= 7) {
      result = 'Admitido a recorrência';
    } else {
      result = 'Reprovado';
    }
  } else {
    result = fallback.result;
  }

  return {
    frequencyGrade,
    normalExamGrade,
    recurrenceExamGrade,
    examGrade,
    finalGrade,
    result,
  };
}
