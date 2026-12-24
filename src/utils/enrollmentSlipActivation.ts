import { CurriculumCourse, EnrollmentSlipData, SemesterSubject } from '../types/academic';
import { normalizePortugueseText } from './documentImport';

export interface SlipSubjectMatch {
  order: number;
  slipCourseName: string;
  slipLevel: number | null;
  slipSemesterInLevel: number | null;
  turma: string;
  course: CurriculumCourse;
  originLevel: number;
  originSemInLevel: 1 | 2;
  classification: 'regular' | 'backlog' | 'advanced';
}

export interface EnrollmentSlipWorkloadEvaluation {
  valid: boolean;
  withinWorkloadLimit: boolean;
  withinCreditsLimit: boolean;
  isMultiLevel: boolean;
  distinctLevels: number[];
  matchedSubjects: SlipSubjectMatch[];
  regularSubjects: SlipSubjectMatch[];
  backlogSubjects: SlipSubjectMatch[];
  advancedSubjects: SlipSubjectMatch[];
  unmatchedNames: string[];
  acceptedSubjects: SlipSubjectMatch[];
  deferredSubjects: SlipSubjectMatch[];
  totalWorkloadHours: number;
  totalCredits: number;
  regularPlannedHours: number;
  regularPlannedCredits: number;
  maxWorkloadHours: number;
  maxCredits: number;
  message: string;
}

export const DEFAULT_MAX_SEMESTER_WORKLOAD_HOURS = 380;
export const DEFAULT_MAX_SEMESTER_CREDITS = 36;

export function matchSlipEntryToCurriculum(
  entry: EnrollmentSlipData['enrolledSubjects'][number],
  curriculum: CurriculumCourse[]
): CurriculumCourse | null {
  if (!curriculum.length) return null;

  if (entry.matchedCourseCode) {
    const byCode = curriculum.find(
      (c) => c.code.trim().toUpperCase() === entry.matchedCourseCode!.trim().toUpperCase()
    );
    if (byCode) return byCode;
  }

  const normName = normalizePortugueseText(entry.courseName || '');
  if (!normName) return null;

  const exact = curriculum.find((c) => normalizePortugueseText(c.name) === normName);
  if (exact) return exact;

  // Partial fallback match for slight wording differences in printed slips
  const partial = curriculum.find((c) => {
    const cn = normalizePortugueseText(c.name);
    return cn.length >= 6 && (normName.includes(cn) || cn.includes(normName));
  });
  return partial || null;
}

/**
 * Evaluates a parsed Enrollment Slip against the student's curriculum, identifying
 * regular and backlog ("em atraso") subjects across multiple levels and checking
 * compliance with the semester workload (hours & credits).
 */
export function evaluateEnrollmentSlipWorkload(params: {
  slip: EnrollmentSlipData | null | undefined;
  curriculum: CurriculumCourse[];
  targetSemesterNumber: number;
}): EnrollmentSlipWorkloadEvaluation {
  const { slip, curriculum, targetSemesterNumber } = params;

  const regularPlannedCourses = curriculum.filter(
    (c) => c.semesterNumber === targetSemesterNumber
  );
  const regularPlannedHours = regularPlannedCourses.reduce(
    (sum, c) => sum + (Number(c.workloadHours) || 0),
    0
  );
  const regularPlannedCredits = regularPlannedCourses.reduce(
    (sum, c) => sum + (Number(c.credits) || 0),
    0
  );

  // Respect the semester's planned workload (at least 380h / 36 credits default ceiling)
  const maxWorkloadHours = Math.max(regularPlannedHours, DEFAULT_MAX_SEMESTER_WORKLOAD_HOURS);
  const maxCredits = Math.max(regularPlannedCredits, DEFAULT_MAX_SEMESTER_CREDITS);

  if (!slip || !slip.enrolledSubjects?.length) {
    return {
      valid: true,
      withinWorkloadLimit: true,
      withinCreditsLimit: true,
      isMultiLevel: false,
      distinctLevels: [],
      matchedSubjects: [],
      regularSubjects: [],
      backlogSubjects: [],
      advancedSubjects: [],
      unmatchedNames: [],
      acceptedSubjects: [],
      deferredSubjects: [],
      totalWorkloadHours: 0,
      totalCredits: 0,
      regularPlannedHours,
      regularPlannedCredits,
      maxWorkloadHours,
      maxCredits,
      message: '',
    };
  }

  const targetLevel = Math.ceil(targetSemesterNumber / 2);
  const seenCourseIds = new Set<string>();
  const matchedSubjects: SlipSubjectMatch[] = [];
  const unmatchedNames: string[] = [];

  for (const entry of slip.enrolledSubjects) {
    const course = matchSlipEntryToCurriculum(entry, curriculum);
    if (!course) {
      if (entry.courseName?.trim()) {
        unmatchedNames.push(entry.courseName.trim());
      }
      continue;
    }
    if (seenCourseIds.has(course.id)) continue;
    seenCourseIds.add(course.id);

    const originLevel = Math.ceil(course.semesterNumber / 2);
    const originSemInLevel: 1 | 2 = course.semesterNumber % 2 === 1 ? 1 : 2;
    let classification: SlipSubjectMatch['classification'] = 'regular';
    if (course.semesterNumber < targetSemesterNumber || originLevel < targetLevel) {
      classification = 'backlog';
    } else if (course.semesterNumber > targetSemesterNumber || originLevel > targetLevel) {
      classification = 'advanced';
    }

    matchedSubjects.push({
      order: entry.order,
      slipCourseName: entry.courseName,
      slipLevel: entry.level,
      slipSemesterInLevel: entry.semesterInLevel,
      turma: entry.turma || '1',
      course,
      originLevel,
      originSemInLevel,
      classification,
    });
  }

  const regularSubjects = matchedSubjects.filter((m) => m.classification === 'regular');
  const backlogSubjects = matchedSubjects.filter((m) => m.classification === 'backlog');
  const advancedSubjects = matchedSubjects.filter((m) => m.classification === 'advanced');

  const distinctLevels = Array.from(
    new Set(
      matchedSubjects.map((m) => m.originLevel).concat(
        slip.enrolledSubjects
          .map((e) => e.level)
          .filter((l): l is number => typeof l === 'number' && l >= 1 && l <= 10)
      )
    )
  ).sort((a, b) => a - b);

  const isMultiLevel = distinctLevels.length > 1 || backlogSubjects.length > 0 || advancedSubjects.length > 0;

  const totalWorkloadHours = matchedSubjects.reduce(
    (sum, m) => sum + (Number(m.course.workloadHours) || 0),
    0
  );
  const totalCredits = matchedSubjects.reduce(
    (sum, m) => sum + (Number(m.course.credits) || 0),
    0
  );

  // Prioritize backlog subjects first or regular subjects first when packing within workload limit
  const prioritized = [...regularSubjects, ...backlogSubjects, ...advancedSubjects];
  const acceptedSubjects: SlipSubjectMatch[] = [];
  const deferredSubjects: SlipSubjectMatch[] = [];
  let accHours = 0;
  let accCredits = 0;
  for (const item of prioritized) {
    const h = Number(item.course.workloadHours) || 0;
    const cr = Number(item.course.credits) || 0;
    if (accHours + h <= maxWorkloadHours && accCredits + cr <= maxCredits) {
      acceptedSubjects.push(item);
      accHours += h;
      accCredits += cr;
    } else {
      deferredSubjects.push(item);
    }
  }

  const withinWorkloadLimit = totalWorkloadHours <= maxWorkloadHours;
  const withinCreditsLimit = totalCredits <= maxCredits;
  const valid = withinWorkloadLimit && withinCreditsLimit;

  let message = '';
  if (!withinWorkloadLimit) {
    message = `Carga horária excedida: a ficha soma ${totalWorkloadHours}h, ultrapassando o limite máximo de ${maxWorkloadHours}h por semestre.`;
  } else if (!withinCreditsLimit) {
    message = `Limite de créditos excedido: a ficha soma ${totalCredits} créditos, ultrapassando o máximo de ${maxCredits} créditos por semestre.`;
  } else if (backlogSubjects.length > 0) {
    message = `Inscrição multi-nível válida: ${regularSubjects.length} cadeira(s) regular(es) + ${backlogSubjects.length} em atraso (${totalWorkloadHours}h / ${maxWorkloadHours}h · ${totalCredits} / ${maxCredits} créd.).`;
  } else if (matchedSubjects.length > 0) {
    message = `Carga horária válida: ${totalWorkloadHours}h / ${maxWorkloadHours}h · ${totalCredits} / ${maxCredits} créd.`;
  }

  return {
    valid,
    withinWorkloadLimit,
    withinCreditsLimit,
    isMultiLevel,
    distinctLevels,
    matchedSubjects,
    regularSubjects,
    backlogSubjects,
    advancedSubjects,
    unmatchedNames,
    acceptedSubjects,
    deferredSubjects,
    totalWorkloadHours,
    totalCredits,
    regularPlannedHours,
    regularPlannedCredits,
    maxWorkloadHours,
    maxCredits,
    message,
  };
}

export interface SlipSemesterCorrespondence {
  status: 'exact' | 'with_backlog' | 'partial' | 'mismatch' | 'empty_curriculum' | 'no_subjects';
  targetSemesterNumber: number;
  targetLevel: number;
  targetSemInLevel: 1 | 2;
  plannedCount: number;
  regularMatchedCount: number;
  backlogCount: number;
  wrongSemesterCount: number;
  unmatchedCount: number;
  missingPlannedCourses: CurriculumCourse[];
  suggestedSemesterNumber: number | null;
  suggestedSemesterLabel: string | null;
  matchPercentage: number;
  headline: string;
  details: string;
}

/**
 * Analyzes whether the subjects listed in an uploaded Ficha de Inscrição correspond
 * to the selected/attached semester based on the student's Plano de Estudo (curriculum).
 */
export function analyzeSlipSemesterCorrespondence(params: {
  slip: EnrollmentSlipData | null | undefined;
  curriculum: CurriculumCourse[];
  targetSemesterNumber: number;
  workloadEval?: EnrollmentSlipWorkloadEvaluation;
}): SlipSemesterCorrespondence {
  const { slip, curriculum, targetSemesterNumber } = params;
  const evalResult =
    params.workloadEval ||
    evaluateEnrollmentSlipWorkload({ slip, curriculum, targetSemesterNumber });

  const targetLevel = Math.ceil(targetSemesterNumber / 2);
  const targetSemInLevel: 1 | 2 = targetSemesterNumber % 2 === 1 ? 1 : 2;
  const plannedCourses = curriculum.filter((c) => c.semesterNumber === targetSemesterNumber);
  const plannedCount = plannedCourses.length;

  const matchedIds = new Set(evalResult.matchedSubjects.map((m) => m.course.id));
  const missingPlannedCourses = plannedCourses.filter((c) => !matchedIds.has(c.id));

  const regularMatchedCount = evalResult.regularSubjects.length;
  const backlogCount = evalResult.backlogSubjects.length;
  const wrongSemesterCount = evalResult.advancedSubjects.length;
  const unmatchedCount = evalResult.unmatchedNames.length;
  const matchPercentage =
    plannedCount > 0 ? Math.round((regularMatchedCount / plannedCount) * 100) : 0;

  // Determine the most frequent semesterNumber among matched subjects to suggest correction if mismatched
  const semCounts = new Map<number, number>();
  for (const m of evalResult.matchedSubjects) {
    semCounts.set(m.course.semesterNumber, (semCounts.get(m.course.semesterNumber) || 0) + 1);
  }
  let suggestedSemesterNumber: number | null = null;
  let maxCount = 0;
  for (const [semNum, cnt] of semCounts.entries()) {
    if (cnt > maxCount) {
      maxCount = cnt;
      suggestedSemesterNumber = semNum;
    }
  }
  const suggestedSemesterLabel =
    suggestedSemesterNumber !== null
      ? `${Math.ceil(suggestedSemesterNumber / 2)}º Nível · ${
          suggestedSemesterNumber % 2 === 1 ? '1º' : '2º'
        } Sem.`
      : null;

  if (!slip || !slip.enrolledSubjects?.length) {
    return {
      status: 'no_subjects',
      targetSemesterNumber,
      targetLevel,
      targetSemInLevel,
      plannedCount,
      regularMatchedCount: 0,
      backlogCount: 0,
      wrongSemesterCount: 0,
      unmatchedCount: 0,
      missingPlannedCourses: plannedCourses,
      suggestedSemesterNumber: null,
      suggestedSemesterLabel: null,
      matchPercentage: 0,
      headline: 'Sem disciplinas extraídas para comparar com o Plano de Estudo',
      details:
        'Não foi possível ler a lista de cadeiras deste ficheiro. Confirme visualmente no botão "Ver" se a ficha pertence ao semestre seleccionado.',
    };
  }

  if (plannedCount === 0) {
    return {
      status: 'empty_curriculum',
      targetSemesterNumber,
      targetLevel,
      targetSemInLevel,
      plannedCount: 0,
      regularMatchedCount,
      backlogCount,
      wrongSemesterCount,
      unmatchedCount,
      missingPlannedCourses: [],
      suggestedSemesterNumber,
      suggestedSemesterLabel,
      matchPercentage: 0,
      headline: `Plano de Estudo sem cadeiras registadas para o ${targetLevel}º Nível · ${targetSemInLevel}º Sem.`,
      details:
        'Registe as cadeiras deste semestre no Plano Curricular para permitir a verificação automática de correspondência.',
    };
  }

  if (regularMatchedCount === 0 && (wrongSemesterCount > 0 || backlogCount > 0)) {
    const sugText =
      suggestedSemesterNumber && suggestedSemesterNumber !== targetSemesterNumber
        ? ` No seu Plano de Estudo, estas cadeiras pertencem sobretudo ao ${suggestedSemesterLabel}.`
        : '';
    return {
      status: 'mismatch',
      targetSemesterNumber,
      targetLevel,
      targetSemInLevel,
      plannedCount,
      regularMatchedCount: 0,
      backlogCount,
      wrongSemesterCount,
      unmatchedCount,
      missingPlannedCourses,
      suggestedSemesterNumber:
        suggestedSemesterNumber !== targetSemesterNumber ? suggestedSemesterNumber : null,
      suggestedSemesterLabel:
        suggestedSemesterNumber !== targetSemesterNumber ? suggestedSemesterLabel : null,
      matchPercentage: 0,
      headline: `Incompatibilidade: as cadeiras desta ficha não correspondem ao ${targetLevel}º Nível · ${targetSemInLevel}º Sem.`,
      details: `0 de ${plannedCount} cadeira(s) previstas no Plano de Estudo coincidem com o semestre seleccionado.${sugText}`,
    };
  }

  if (
    regularMatchedCount === 0 &&
    backlogCount === 0 &&
    wrongSemesterCount === 0 &&
    unmatchedCount > 0
  ) {
    return {
      status: 'mismatch',
      targetSemesterNumber,
      targetLevel,
      targetSemInLevel,
      plannedCount,
      regularMatchedCount: 0,
      backlogCount: 0,
      wrongSemesterCount: 0,
      unmatchedCount,
      missingPlannedCourses,
      suggestedSemesterNumber: null,
      suggestedSemesterLabel: null,
      matchPercentage: 0,
      headline: 'Nenhuma cadeira da ficha corresponde ao Plano de Estudo',
      details: `${unmatchedCount} disciplina(s) lida(s) na ficha não foram encontradas no seu Plano de Estudo para o ${targetLevel}º Nível · ${targetSemInLevel}º Sem.`,
    };
  }

  if (
    regularMatchedCount === plannedCount &&
    wrongSemesterCount === 0 &&
    unmatchedCount === 0 &&
    backlogCount === 0
  ) {
    return {
      status: 'exact',
      targetSemesterNumber,
      targetLevel,
      targetSemInLevel,
      plannedCount,
      regularMatchedCount,
      backlogCount: 0,
      wrongSemesterCount: 0,
      unmatchedCount: 0,
      missingPlannedCourses: [],
      suggestedSemesterNumber: targetSemesterNumber,
      suggestedSemesterLabel,
      matchPercentage: 100,
      headline: `Correspondência total com o Plano de Estudo (${regularMatchedCount}/${plannedCount} cadeiras)`,
      details: `Todas as cadeiras da ficha pertencem exactamente ao ${targetLevel}º Nível · ${targetSemInLevel}º Semestre.`,
    };
  }

  if (
    regularMatchedCount > 0 &&
    backlogCount > 0 &&
    wrongSemesterCount === 0 &&
    unmatchedCount === 0 &&
    missingPlannedCourses.length === 0
  ) {
    return {
      status: 'with_backlog',
      targetSemesterNumber,
      targetLevel,
      targetSemInLevel,
      plannedCount,
      regularMatchedCount,
      backlogCount,
      wrongSemesterCount: 0,
      unmatchedCount: 0,
      missingPlannedCourses: [],
      suggestedSemesterNumber: targetSemesterNumber,
      suggestedSemesterLabel,
      matchPercentage: 100,
      headline: `Correspondente com cadeiras em atraso (${regularMatchedCount}/${plannedCount} regulares + ${backlogCount} em atraso)`,
      details: `Todas as cadeiras do ${targetLevel}º Nível · ${targetSemInLevel}º Sem. constam na ficha, acrescidas de ${backlogCount} cadeira(s) em atraso de níveis/semestres anteriores.`,
    };
  }

  const issues: string[] = [];
  if (missingPlannedCourses.length > 0) {
    issues.push(`${missingPlannedCourses.length} prevista(s) em falta na ficha`);
  }
  if (wrongSemesterCount > 0) {
    issues.push(`${wrongSemesterCount} de semestre posterior`);
  }
  if (backlogCount > 0) {
    issues.push(`${backlogCount} em atraso`);
  }
  if (unmatchedCount > 0) {
    issues.push(`${unmatchedCount} não encontrada(s) no plano`);
  }

  return {
    status: 'partial',
    targetSemesterNumber,
    targetLevel,
    targetSemInLevel,
    plannedCount,
    regularMatchedCount,
    backlogCount,
    wrongSemesterCount,
    unmatchedCount,
    missingPlannedCourses,
    suggestedSemesterNumber:
      suggestedSemesterNumber !== targetSemesterNumber ? suggestedSemesterNumber : null,
    suggestedSemesterLabel:
      suggestedSemesterNumber !== targetSemesterNumber ? suggestedSemesterLabel : null,
    matchPercentage,
    headline: `Correspondência parcial (${regularMatchedCount}/${plannedCount} cadeiras do semestre)`,
    details: `Resumo da análise com base no Plano de Estudo: ${issues.join(' · ')}.`,
  };
}

/**
 * Checks whether a SemesterSubject originates from an earlier semester/level
 * than the semester it is currently enrolled in (backlog / "em atraso").
 */
export function getSubjectOriginInfo(
  subj: Pick<SemesterSubject, 'curriculumCourseId' | 'semesterNumber' | 'result'>,
  curriculum: CurriculumCourse[]
): {
  isBacklog: boolean;
  originSemesterNumber: number;
  originLevel: number;
  originSemInLevel: 1 | 2;
} {
  const course = curriculum.find((c) => c.id === subj.curriculumCourseId);
  const originSemesterNumber = course ? course.semesterNumber : subj.semesterNumber;
  const originLevel = Math.ceil(originSemesterNumber / 2);
  const originSemInLevel: 1 | 2 = originSemesterNumber % 2 === 1 ? 1 : 2;
  const isBacklog =
    originSemesterNumber < subj.semesterNumber || subj.result === 'Reprovado';
  return {
    isBacklog,
    originSemesterNumber,
    originLevel,
    originSemInLevel,
  };
}
