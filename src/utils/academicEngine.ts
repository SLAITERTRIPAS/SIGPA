import {
  AcademicAlert,
  AcademicHistoryEntry,
  AcademicIndicators,
  CurriculumCourse,
  SemesterRecord,
  SemesterSubject,
  StudentProfile,
  SubjectResult,
} from '../types/academic';

export const ALLOWED_PROOF_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;

export function isAllowedProofFile(file: File): boolean {
  const mimeOk = (ALLOWED_PROOF_MIME_TYPES as readonly string[]).includes(file.type);
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const extOk = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext);
  return mimeOk || extOk;
}

export function normalizeProofMimeType(file: File): 'application/pdf' | 'image/jpeg' | 'image/png' {
  if (file.type === 'application/pdf') return 'application/pdf';
  if (file.type === 'image/png') return 'image/png';
  if (file.type === 'image/jpeg') return 'image/jpeg';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  return 'image/jpeg';
}

export function sanitizeId(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 100);
}

/**
 * Rounds a subject's final grade (0-20 scale) to the nearest whole number (half-up).
 * Uses floating-point-safe epsilon so values like 12.499999999999998 (12.5) round to 13,
 * while 12.1–12.4 round to 12.
 */
export function roundFinalGrade(val: number | null | undefined): number | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const num = Number(val);
  return Math.min(20, Math.max(0, Math.floor(num + 0.5 + 1e-9)));
}

/**
 * Computes continuous frequency grade (0-20), exam grade (0-20), final grade (0-20, rounded integer), and academic result.
 * Weighting: Frequency = average of filled continuous assessments; Final = round(40% Frequency + 60% Exam).
 * If Recurrence Exam grade is recorded, it replaces/supersedes Normal Exam grade for Final calculation.
 */
export function computeSubjectGrades(params: {
  test1: number | null;
  test2: number | null;
  assignment: number | null;
  seminar: number | null;
  practice: number | null;
  manualFrequencyGrade: number | null;
  normalExamGrade: number | null;
  recurrenceExamGrade: number | null;
  isBacklog?: boolean;
}): {
  frequencyGrade: number | null;
  examGrade: number | null;
  finalGrade: number | null;
  result: SubjectResult;
} {
  // Exam grade: recurrence overrides if provided, otherwise normal exam
  const examGrade =
    params.recurrenceExamGrade !== null
      ? params.recurrenceExamGrade
      : params.normalExamGrade;

  // Backlog subject ("cadeira em atraso"): NO frequency grade; exam grade equals final grade (100%)
  if (params.isBacklog) {
    if (examGrade === null || Number.isNaN(examGrade)) {
      return {
        frequencyGrade: null,
        examGrade: null,
        finalGrade: null,
        result: 'Pendente',
      };
    }
    const roundedExam = Math.round(examGrade * 10) / 10;
    const finalGrade = roundFinalGrade(examGrade)!;
    const result: SubjectResult =
      finalGrade >= 10
        ? 'Aprovado'
        : params.recurrenceExamGrade === null && finalGrade >= 7
          ? 'Admitido a recorrência'
          : 'Reprovado';
    return {
      frequencyGrade: null,
      examGrade: roundedExam,
      finalGrade,
      result,
    };
  }

  const caValues = [params.test1, params.test2, params.assignment, params.seminar, params.practice].filter(
    (v): v is number => v !== null && !Number.isNaN(v)
  );

  const frequencyGrade =
    caValues.length > 0
      ? Math.round((caValues.reduce((acc, v) => acc + v, 0) / caValues.length) * 10) / 10
      : params.manualFrequencyGrade;

  if (frequencyGrade === null && examGrade === null) {
    return {
      frequencyGrade: null,
      examGrade: null,
      finalGrade: null,
      result: 'Pendente',
    };
  }

  // If frequency < 7 (exclusion threshold) and no recurrence, student may still have final computed if exam exists
  if (frequencyGrade !== null && examGrade === null) {
    if (frequencyGrade >= 14 && params.normalExamGrade === null) {
      // Optional dispensation display still waits for exam or explicit confirmation; keep pending until exam or final grade
      return {
        frequencyGrade,
        examGrade: null,
        finalGrade: null,
        result: 'Pendente',
      };
    }
    return {
      frequencyGrade,
      examGrade: null,
      finalGrade: null,
      result: 'Pendente',
    };
  }

  if (frequencyGrade !== null && examGrade !== null) {
    const rawFinal = frequencyGrade * 0.4 + examGrade * 0.6;
    const finalGrade = roundFinalGrade(rawFinal)!;

    let result: SubjectResult = 'Reprovado';
    if (finalGrade >= 10) {
      result = 'Aprovado';
    } else if (params.recurrenceExamGrade === null && finalGrade >= 7) {
      result = 'Admitido a recorrência';
    } else {
      result = 'Reprovado';
    }

    return {
      frequencyGrade,
      examGrade,
      finalGrade,
      result,
    };
  }

  // Only examGrade entered without continuous assessments
  if (examGrade !== null) {
    const finalGrade = roundFinalGrade(examGrade)!;
    const result: SubjectResult =
      finalGrade >= 10
        ? 'Aprovado'
        : params.recurrenceExamGrade === null && finalGrade >= 7
          ? 'Admitido a recorrência'
          : 'Reprovado';
    return {
      frequencyGrade: null,
      examGrade,
      finalGrade,
      result,
    };
  }

  return {
    frequencyGrade,
    examGrade,
    finalGrade: null,
    result: 'Pendente',
  };
}

/**
 * Official EAD exam time slots: Saturday & Sunday, starting at 08:30,
 * each exam lasting 2 hours (120 min) with a 10-minute interval between exams.
 */
export const EAD_EXAM_TIME_SLOTS = [
  '08:30 - 10:30',
  '10:40 - 12:40',
  '12:50 - 14:50',
] as const;

export const REGULAR_EXAM_TIME_SLOTS = [
  '08:30 - 10:30',
  '11:00 - 13:00',
  '14:30 - 16:30',
] as const;

function parseTimeRangeToMinutes(timeStr: string): { start: number; end: number } | null {
  const clean = timeStr.trim();
  const rangeMatch = clean.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]) * 60 + Number(rangeMatch[2]);
    const end = Number(rangeMatch[3]) * 60 + Number(rangeMatch[4]);
    if (start >= 0 && start < 24 * 60 && end > start && end <= 24 * 60) {
      return { start, end };
    }
    return null;
  }
  const singleMatch = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (singleMatch) {
    const start = Number(singleMatch[1]) * 60 + Number(singleMatch[2]);
    if (start >= 0 && start < 24 * 60) {
      // Assume default 2h (120 min) exam duration
      return { start, end: start + 120 };
    }
  }
  return null;
}

export const RECURRENCE_DELAY_DAYS = 15;

function formatDateYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Adds a calendar day offset to a YYYY-MM-DD date string using midday local time
 * to prevent timezone/DST off-by-one shifts.
 */
export function addDaysToYMD(dateStr: string, days: number): string {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  if (Number.isNaN(dt.getTime())) return '';
  dt.setDate(dt.getDate() + days);
  return formatDateYMD(dt);
}

/**
 * Computes exact calendar day difference (endDate - startDate) between two YYYY-MM-DD dates.
 */
export function diffDaysYMD(startDate: string, endDate: string): number | null {
  const m1 = startDate?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = endDate?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return null;
  const d1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const d2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

/**
 * Generates conflict-free Normal and Recurrence exam schedules combining all passed
 * subjects (all levels + arrears/backlog). Every subject's Recurrence exam is scheduled
 * strictly RECURRENCE_DELAY_DAYS (15) calendar days after its own Normal exam date.
 * For EAD regime: Normal exams strictly Saturday and Sunday, starting at 08:30
 * (window to 14:30), 2h duration per exam, 10-minute interval between exams.
 */
export function generateConflictFreeExamSchedule(
  subjects: SemesterSubject[],
  semesterEndDate: string,
  regime?: string
): Array<{
  subjectId: string;
  normalExamDate: string;
  normalExamTime: string;
  normalExamRoom: string;
  recurrenceExamDate: string;
  recurrenceExamTime: string;
  recurrenceExamRoom: string;
}> {
  const isEad = regime === 'EAD';
  const baseDate = semesterEndDate ? new Date(`${semesterEndDate}T12:00:00`) : new Date();
  if (Number.isNaN(baseDate.getTime())) {
    baseDate.setTime(Date.now());
  }

  // Start normal exams ~21 days before endDate
  const normalStart = new Date(baseDate);
  normalStart.setDate(normalStart.getDate() - 22);

  const timeSlots = isEad ? EAD_EXAM_TIME_SLOTS : REGULAR_EXAM_TIME_SLOTS;
  const rooms = isEad
    ? ['UnIP Sala/Inf.', 'Sala A-101', 'Sala A-102', 'Sala B-201', 'Anfiteatro C-1']
    : ['Sala A-101', 'Sala B-204', 'Anfiteatro C-1', 'Sala A-108', 'Laboratório L-2'];

  // Deterministic ordering: regular subjects first (by level/semester), backlog/failed after
  const orderedSubjects = [...subjects].sort((a, b) => {
    const aBacklog = a.result === 'Reprovado' ? 1 : 0;
    const bBacklog = b.result === 'Reprovado' ? 1 : 0;
    if (aBacklog !== bBacklog) return aBacklog - bBacklog;
    if (a.semesterNumber !== b.semesterNumber) return a.semesterNumber - b.semesterNumber;
    return a.courseName.localeCompare(b.courseName, 'pt');
  });

  const usedNormalSlots = new Set<string>();
  const usedRecurrenceSlots = new Set<string>();

  const nextWorkingDay = (start: Date, offsetDays: number): string => {
    const d = new Date(start);
    d.setDate(d.getDate() + offsetDays);
    while (d.getDay() === 0 || d.getDay() === 6) {
      d.setDate(d.getDate() + 1);
    }
    return formatDateYMD(d);
  };

  // Returns the N-th weekend day (Saturday or Sunday) starting from or after `start`
  const getWeekendDayByIndex = (start: Date, index: number): string => {
    const d = new Date(start);
    while (d.getDay() !== 0 && d.getDay() !== 6) {
      d.setDate(d.getDate() + 1);
    }
    let found = 0;
    while (found < index) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() === 0 || d.getDay() === 6) {
        found += 1;
      }
    }
    return formatDateYMD(d);
  };

  // First pass: assign conflict-free Normal exam dates & times for ALL subjects
  const normalAssignments = orderedSubjects.map((subj, idx) => {
    let normalDate = '';
    let normalTime = '';

    if (isEad) {
      // Pack up to 3 exams per weekend day (Sat 3 slots, Sun 3 slots, next Sat...)
      let slotCounter = idx;
      while (true) {
        const weekendDayIdx = Math.floor(slotCounter / timeSlots.length);
        const timeIdx = slotCounter % timeSlots.length;
        normalDate = getWeekendDayByIndex(normalStart, weekendDayIdx);
        normalTime = timeSlots[timeIdx];
        if (!usedNormalSlots.has(`${normalDate}_${normalTime}`)) break;
        slotCounter += 1;
      }
    } else {
      let dayOffset = idx;
      let timeIdx = idx % timeSlots.length;
      normalDate = nextWorkingDay(normalStart, dayOffset);
      normalTime = timeSlots[timeIdx];
      while (usedNormalSlots.has(`${normalDate}_${normalTime}`)) {
        timeIdx = (timeIdx + 1) % timeSlots.length;
        if (timeIdx === 0) dayOffset += 1;
        normalDate = nextWorkingDay(normalStart, dayOffset);
        normalTime = timeSlots[timeIdx];
      }
    }
    usedNormalSlots.add(`${normalDate}_${normalTime}`);

    return {
      subj,
      idx,
      normalDate,
      normalTime,
      normalRoom: rooms[idx % rooms.length],
    };
  });

  // Second pass: every Recurrence exam occurs EXACTLY 15 days after its own Normal exam
  return normalAssignments.map(({ subj, idx, normalDate, normalTime, normalRoom }) => {
    const recurrenceDate = addDaysToYMD(normalDate, RECURRENCE_DELAY_DAYS);
    let recurrenceTime = normalTime;

    if (
      usedRecurrenceSlots.has(`${recurrenceDate}_${recurrenceTime}`) ||
      usedNormalSlots.has(`${recurrenceDate}_${recurrenceTime}`)
    ) {
      const altSlot = timeSlots.find(
        (slot) =>
          !usedRecurrenceSlots.has(`${recurrenceDate}_${slot}`) &&
          !usedNormalSlots.has(`${recurrenceDate}_${slot}`)
      );
      if (altSlot) {
        recurrenceTime = altSlot;
      }
    }
    usedRecurrenceSlots.add(`${recurrenceDate}_${recurrenceTime}`);

    return {
      subjectId: subj.id,
      normalExamDate: normalDate,
      normalExamTime: normalTime,
      normalExamRoom: normalRoom,
      recurrenceExamDate: recurrenceDate,
      recurrenceExamTime: recurrenceTime,
      recurrenceExamRoom: rooms[(idx + 2) % rooms.length],
    };
  });
}

/**
 * Checks if an exam date+time violates EAD weekend rules (Sat/Sun, start 08:30–14:30,
 * 2h duration, minimum 10-minute interval between exams on the same day).
 */
export function validateEadExamSchedule(
  allSemesterSubjects: SemesterSubject[],
  targetSubjectId: string,
  examType: 'normal' | 'recurrence',
  date: string,
  time: string
): string | null {
  if (!date || !time) return null;

  const targetSubj = allSemesterSubjects.find((s) => s.id === targetSubjectId);
  const isExactPlus15Recurrence =
    examType === 'recurrence' &&
    Boolean(targetSubj?.normalExamDate) &&
    addDaysToYMD(targetSubj!.normalExamDate, RECURRENCE_DELAY_DAYS) === date;

  const match = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match && !isExactPlus15Recurrence) {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
    const day = dt.getDay();
    if (day !== 0 && day !== 6) {
      return 'Regime EAD: Os exames realizam-se apenas no final de semana (Sábado e Domingo).';
    }
  }

  const parsed = parseTimeRangeToMinutes(time);
  if (!parsed) {
    return 'Formato de hora inválido. Utilize o formato HH:MM - HH:MM (ex: 08:30 - 10:30).';
  }

  const earliestStart = 8 * 60 + 30; // 08:30
  const latestStart = 14 * 60 + 30; // 14:30
  const duration = parsed.end - parsed.start;

  if (parsed.start < earliestStart || parsed.start > latestStart) {
    return 'Regime EAD: Os exames devem iniciar entre 08:30 e 14:30.';
  }
  if (duration !== 120) {
    return 'Regime EAD: Cada exame deve ter a duração exacta de 2 horas (ex: 08:30 - 10:30, 10:40 - 12:40 ou 12:50 - 14:50).';
  }

  for (const subj of allSemesterSubjects) {
    const slotsToCheck: Array<{ type: string; d: string; t: string }> = [];
    if (subj.id !== targetSubjectId) {
      if (subj.normalExamDate && subj.normalExamTime) {
        slotsToCheck.push({ type: 'Exame Normal', d: subj.normalExamDate, t: subj.normalExamTime });
      }
      if (subj.recurrenceExamDate && subj.recurrenceExamTime) {
        slotsToCheck.push({
          type: 'Exame de Recorrência',
          d: subj.recurrenceExamDate,
          t: subj.recurrenceExamTime,
        });
      }
    } else if (examType === 'normal' && subj.recurrenceExamDate && subj.recurrenceExamTime) {
      slotsToCheck.push({
        type: 'Exame de Recorrência',
        d: subj.recurrenceExamDate,
        t: subj.recurrenceExamTime,
      });
    } else if (examType === 'recurrence' && subj.normalExamDate && subj.normalExamTime) {
      slotsToCheck.push({ type: 'Exame Normal', d: subj.normalExamDate, t: subj.normalExamTime });
    }

    for (const slot of slotsToCheck) {
      if (slot.d !== date) continue;
      const other = parseTimeRangeToMinutes(slot.t);
      if (!other) continue;
      // Enforce >= 10 minutes interval between exams on the same day
      const separatedByAtLeast10 =
        parsed.end + 10 <= other.start || other.end + 10 <= parsed.start;
      if (!separatedByAtLeast10) {
        return `Regime EAD: Deve haver um intervalo mínimo de 10 minutos entre exames no mesmo dia (conflito com ${slot.type} de "${subj.courseName}" às ${slot.t}).`;
      }
    }
  }

  return null;
}

/**
 * Checks if an exam date+time collides with any other exam in the same semester.
 */
export function findExamScheduleConflict(
  allSemesterSubjects: SemesterSubject[],
  targetSubjectId: string,
  examType: 'normal' | 'recurrence',
  date: string,
  time: string
): string | null {
  if (!date || !time) return null;

  for (const subj of allSemesterSubjects) {
    if (subj.id !== targetSubjectId) {
      if (subj.normalExamDate === date && subj.normalExamTime === time) {
        return `Conflito de horário: Exame Normal de "${subj.courseName}" já está marcado para ${date} às ${time}.`;
      }
      if (subj.recurrenceExamDate === date && subj.recurrenceExamTime === time) {
        return `Conflito de horário: Exame de Recorrência de "${subj.courseName}" já está marcado para ${date} às ${time}.`;
      }
    } else {
      if (examType === 'normal' && subj.recurrenceExamDate === date && subj.recurrenceExamTime === time) {
        return `Conflito de horário: O Exame Normal e o de Recorrência da mesma cadeira não podem coincidir (${date} às ${time}).`;
      }
      if (examType === 'recurrence' && subj.normalExamDate === date && subj.normalExamTime === time) {
        return `Conflito de horário: O Exame de Recorrência não pode coincidir com o Exame Normal (${date} às ${time}).`;
      }
    }
  }
  return null;
}

export function calculateAcademicIndicators(
  curriculum: CurriculumCourse[],
  subjects: SemesterSubject[],
  history: AcademicHistoryEntry[]
): AcademicIndicators {
  const totalCurriculumCourses = curriculum.length;
  const totalCurriculumCredits = curriculum.reduce((sum, c) => sum + c.credits, 0);

  // Merge closed history + current validated/active subjects (avoid double counting if closed)
  const closedSemesterIds = new Set(history.map((h) => h.semesterId));
  const activeSubjects = subjects.filter((s) => !closedSemesterIds.has(s.semesterId));

  const gradedActive = activeSubjects.filter((s) => s.finalGrade !== null);

  const completedHistory = history.filter((h) => h.result === 'Aprovado');
  const completedActive = gradedActive.filter((s) => s.result === 'Aprovado');

  const failedHistory = history.filter((h) => h.result === 'Reprovado');
  const failedActive = gradedActive.filter((s) => s.result === 'Reprovado');

  const completedCoursesCount = completedHistory.length + completedActive.length;
  const failedCoursesCount = failedHistory.length + failedActive.length;
  const pendingCoursesCount = Math.max(0, totalCurriculumCourses - completedCoursesCount);

  const earnedCredits =
    completedHistory.reduce((sum, h) => sum + h.credits, 0) +
    completedActive.reduce((sum, s) => sum + s.credits, 0);

  const allGradedForAvg: Array<{ grade: number; credits: number }> = [
    ...history.map((h) => ({ grade: h.finalGrade, credits: h.credits })),
    ...gradedActive
      .filter((s): s is SemesterSubject & { finalGrade: number } => s.finalGrade !== null)
      .map((s) => ({ grade: s.finalGrade, credits: s.credits })),
  ];

  let overallAverage: number | null = null;
  if (allGradedForAvg.length > 0) {
    const totalWeights = allGradedForAvg.reduce((sum, item) => sum + item.credits, 0);
    const weightedSum = allGradedForAvg.reduce((sum, item) => sum + item.grade * item.credits, 0);
    const rawAverage = totalWeights > 0 ? weightedSum / totalWeights : null;
    overallAverage = roundFinalGrade(rawAverage);
  }

  const completionPercentage =
    totalCurriculumCourses > 0
      ? Math.min(100, Math.round((completedCoursesCount / totalCurriculumCourses) * 100))
      : 0;

  return {
    totalCurriculumCourses,
    enrolledSubjectsCount: subjects.length,
    completedCoursesCount,
    failedCoursesCount,
    pendingCoursesCount,
    totalCurriculumCredits,
    earnedCredits,
    overallAverage,
    completionPercentage,
  };
}

export interface UnresolvedFailedSubject {
  key: string;
  semesterNumber: number;
  level: number;
  semInLevel: 1 | 2;
  courseCode: string;
  courseName: string;
  finalGrade: number | null;
}

function normalizeSubjectKey(code: string, name: string): string {
  const cleanCode = (code || '').trim().toUpperCase();
  if (cleanCode) return `CODE:${cleanCode}`;
  return `NAME:${(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()}`;
}

/**
 * Determines whether a subject attempt is a backlog ("cadeira em atraso"):
 * - Scheduled in a semester strictly later than its curriculum origin semester, OR
 * - Previously failed ('Reprovado') in an earlier semester (active subjects or closed history).
 * For backlog subjects, there is no frequency grade and the exam grade equals the final grade.
 */
export function isBacklogSubjectAttempt(
  subj: {
    semesterNumber: number;
    curriculumCourseId?: string;
    courseCode: string;
    courseName: string;
  },
  curriculum: CurriculumCourse[],
  allSubjects: SemesterSubject[],
  history: AcademicHistoryEntry[] = []
): boolean {
  const normName = (raw: string) =>
    (raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const targetCode = (subj.courseCode || '').trim().toUpperCase();
  const targetName = normName(subj.courseName);

  // 1. Check curriculum origin semester
  const originCourse = curriculum.find(
    (c) =>
      (subj.curriculumCourseId && c.id === subj.curriculumCourseId) ||
      (targetCode && c.code.trim().toUpperCase() === targetCode) ||
      (targetName && normName(c.name) === targetName)
  );
  if (originCourse && subj.semesterNumber > originCourse.semesterNumber) {
    return true;
  }

  // 2. Check if previously failed in any earlier semester (history or active subjects)
  for (const h of history) {
    if (h.result !== 'Reprovado' || h.semesterNumber >= subj.semesterNumber) continue;
    if (
      (targetCode && h.courseCode.trim().toUpperCase() === targetCode) ||
      (targetName && normName(h.courseName) === targetName)
    ) {
      return true;
    }
  }
  for (const other of allSubjects) {
    if (other.result !== 'Reprovado' || other.semesterNumber >= subj.semesterNumber) continue;
    if (
      (targetCode && other.courseCode.trim().toUpperCase() === targetCode) ||
      (targetName && normName(other.courseName) === targetName)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Returns failed subjects (from active semesters and closed history) that have NOT been
 * subsequently approved in any later attempt.
 */
export function getUnresolvedFailedSubjects(
  allSubjects: SemesterSubject[],
  history: AcademicHistoryEntry[] = []
): UnresolvedFailedSubject[] {
  const approvedKeys = new Set<string>();
  const approvedNames = new Set<string>();

  const registerApproved = (code: string, name: string) => {
    approvedKeys.add(normalizeSubjectKey(code, name));
    const normName = (name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    if (normName) approvedNames.add(normName);
  };

  for (const h of history) {
    if (h.result === 'Aprovado') registerApproved(h.courseCode, h.courseName);
  }
  for (const s of allSubjects) {
    if (s.result === 'Aprovado') registerApproved(s.courseCode, s.courseName);
  }

  const failedByKey = new Map<string, UnresolvedFailedSubject>();

  const considerFailed = (item: {
    semesterNumber: number;
    courseCode: string;
    courseName: string;
    finalGrade: number | null;
  }) => {
    const key = normalizeSubjectKey(item.courseCode, item.courseName);
    const normName = (item.courseName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

    if (approvedKeys.has(key) || (normName && approvedNames.has(normName))) {
      return;
    }

    const existing = failedByKey.get(key);
    if (!existing || item.semesterNumber >= existing.semesterNumber) {
      failedByKey.set(key, {
        key,
        semesterNumber: item.semesterNumber,
        level: Math.ceil(item.semesterNumber / 2),
        semInLevel: item.semesterNumber % 2 === 1 ? 1 : 2,
        courseCode: item.courseCode,
        courseName: item.courseName,
        finalGrade: item.finalGrade,
      });
    }
  };

  for (const h of history) {
    if (h.result === 'Reprovado') {
      considerFailed({
        semesterNumber: h.semesterNumber,
        courseCode: h.courseCode,
        courseName: h.courseName,
        finalGrade: h.finalGrade,
      });
    }
  }
  for (const s of allSubjects) {
    if (s.result === 'Reprovado') {
      considerFailed({
        semesterNumber: s.semesterNumber,
        courseCode: s.courseCode,
        courseName: s.courseName,
        finalGrade: s.finalGrade,
      });
    }
  }

  return Array.from(failedByKey.values()).sort(
    (a, b) => a.semesterNumber - b.semesterNumber || a.courseName.localeCompare(b.courseName)
  );
}

export function buildAcademicAlerts(params: {
  profile: StudentProfile | null;
  currentSemester: SemesterRecord | null;
  currentSubjects: SemesterSubject[];
  allSubjects: SemesterSubject[];
  history?: AcademicHistoryEntry[];
}): AcademicAlert[] {
  const alerts: AcademicAlert[] = [];
  const { currentSemester, currentSubjects, allSubjects, history = [] } = params;

  if (currentSemester) {
    if (
      currentSemester.status === 'not_started' ||
      currentSemester.status === 'rejected' ||
      !currentSemester.enrollmentProof ||
      !currentSemester.paymentProof
    ) {
      const missing: string[] = [];
      if (!currentSemester.enrollmentProof) missing.push('Comprovativo de Inscrição (PDF/JPG/PNG)');
      if (!currentSemester.paymentProof) missing.push('Comprovativo de Depósito ou Pagamento (PDF/JPG/PNG)');
      alerts.push({
        id: 'alert_proofs',
        type: 'proofs',
        severity: currentSemester.status === 'rejected' ? 'error' : 'warning',
        title:
          currentSemester.status === 'rejected'
            ? `Inscrição do ${currentSemester.semesterNumber}º Semestre Rejeitada`
            : `Falta de Comprovativos (${currentSemester.semesterNumber}º Semestre)`,
        message:
          currentSemester.status === 'rejected'
            ? `Motivo: ${currentSemester.rejectionReason || 'Documentos inválidos'}. Reenvie os documentos obrigatórios (RG01/RG02).`
            : 'Nenhum semestre pode ser activado sem comprovativo de inscrição e comprovativo de pagamento (RG01/RG02).',
        items: missing,
        targetView: 'enrollment',
      });
    } else if (currentSemester.status === 'pending') {
      alerts.push({
        id: 'alert_pending_val',
        type: 'proofs',
        severity: 'info',
        title: `Validação Pendente — ${currentSemester.semesterNumber}º Semestre`,
        message:
          'Os documentos foram carregados. Enquanto o semestre não estiver validado, as cadeiras, docentes e notas permanecem bloqueados (RG03).',
        items: [],
        targetView: 'enrollment',
      });
    }

    if (currentSemester.status === 'validated') {
      const withoutLecturers = currentSubjects.filter((s) => !s.lecturerName.trim());
      if (withoutLecturers.length > 0) {
        alerts.push({
          id: 'alert_lecturers',
          type: 'lecturers',
          severity: 'warning',
          title: `Cadeiras sem Docentes Registados (${currentSemester.semesterNumber}º Semestre)`,
          message:
            'Nenhuma cadeira pode permanecer activa sem docente associado (RG04/RG05).',
          items: withoutLecturers.map((s) => `${s.courseCode} — ${s.courseName}`),
          targetView: 'subjects',
        });
      }

      const withoutFinalGrades = currentSubjects.filter((s) => s.finalGrade === null);
      if (withoutFinalGrades.length > 0) {
        const todayStr = new Date().toISOString().slice(0, 10);
        const pastOrNearEnd = currentSemester.endDate && todayStr >= currentSemester.endDate;
        alerts.push({
          id: 'alert_grades',
          type: pastOrNearEnd ? 'end_of_semester' : 'grades',
          severity: 'error',
          title: `ALERTA ACADÉMICO — Cadeiras sem Notas (${currentSemester.semesterNumber}º Semestre)`,
          message: pastOrNearEnd
            ? 'O semestre atingiu a data de encerramento com cadeiras sem notas registadas. Actualize as notas antes do encerramento (RG09/RG11).'
            : 'Foram encontradas cadeiras sem nota final registada. Actualize as avaliações e notas antes do encerramento do semestre (RG09/RG10).',
          items: withoutFinalGrades.map((s) => s.courseName),
          targetView: 'grades',
        });
      }

      // Upcoming exams within 14 days
      const now = new Date();
      const in14Days = new Date();
      in14Days.setDate(now.getDate() + 14);
      const nowIso = now.toISOString().slice(0, 10);
      const limitIso = in14Days.toISOString().slice(0, 10);

      const upcoming: string[] = [];
      for (const s of currentSubjects) {
        if (s.normalExamDate && s.normalExamDate >= nowIso && s.normalExamDate <= limitIso) {
          upcoming.push(`${s.courseName} (Normal): ${s.normalExamDate} às ${s.normalExamTime} · ${s.normalExamRoom}`);
        }
        if (s.recurrenceExamDate && s.recurrenceExamDate >= nowIso && s.recurrenceExamDate <= limitIso) {
          upcoming.push(`${s.courseName} (Recorrência): ${s.recurrenceExamDate} às ${s.recurrenceExamTime} · ${s.recurrenceExamRoom}`);
        }
      }
      if (upcoming.length > 0) {
        alerts.push({
          id: 'alert_upcoming_exams',
          type: 'exams',
          severity: 'info',
          title: 'Exames Próximos (Próximos 14 Dias)',
          message: 'Consulte as datas, horários e salas agendadas para os próximos exames.',
          items: upcoming,
          targetView: 'exams',
        });
      }
    }
  }

  const failedSubjects = getUnresolvedFailedSubjects(allSubjects, history);
  if (failedSubjects.length > 0) {
    alerts.unshift({
      id: 'alert_failed',
      type: 'failed',
      severity: 'error',
      title: `Cadeiras Reprovadas (${failedSubjects.length}) — Nova Inscrição Necessária`,
      message:
        'Existe(m) cadeira(s) reprovada(s) no seu percurso académico que ainda não foi/foram regularizada(s). Efectue uma nova inscrição semestral (Fevereiro–Junho ou Agosto–Dezembro) para repetir estas disciplinas.',
      items: failedSubjects.map(
        (s) =>
          `${s.level}º Nível · ${s.semInLevel}º Sem. · ${s.courseName} (Nota: ${
            s.finalGrade !== null ? roundFinalGrade(s.finalGrade) : '—'
          })`
      ),
      targetView: 'enrollment',
    });
  }

  return alerts;
}

export function isTransversalSubject(
  courseCode?: string,
  courseName?: string,
  courseType?: string
): boolean {
  if (courseType === 'Transversal') return true;
  const name = (courseName || '').toLowerCase();
  return name.includes('transversal') || name.includes('tema transversal');
}
