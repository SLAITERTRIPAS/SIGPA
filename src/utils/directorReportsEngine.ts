import {
  AcademicHistoryEntry,
  CurriculumCourse,
  LevelCourseReportItem,
  LevelPerformanceReport,
  SemesterSubject,
} from '../types/academic';
import { roundFinalGrade } from './academicEngine';

/**
 * Computes official academic performance metrics for a specific academic level (1 to 4)
 * or for all levels consolidated (level 0) strictly from real recorded evaluations.
 * Strictly applies roundFinalGrade (half-up whole number: 12.5-12.9 -> 13; 12.1-12.4 -> 12).
 */
export function generateLevelPerformanceReport(params: {
  level: number; // 0 for all, 1 for 1st Year, 2 for 2nd Year, 3 for 3rd Year, 4 for 4th Year
  academicYear?: string;
  curriculum: CurriculumCourse[];
  subjects: SemesterSubject[];
  history: AcademicHistoryEntry[];
  assignmentsMap: Map<string, { lecturerName: string; lecturerCategory: string }>;
}): LevelPerformanceReport {
  const {
    level,
    academicYear = String(new Date().getFullYear()),
    curriculum,
    subjects,
    history,
    assignmentsMap,
  } = params;

  const targetSemesters =
    level === 0
      ? [1, 2, 3, 4, 5, 6, 7, 8]
      : [level * 2 - 1, level * 2];

  const targetCourses = curriculum.filter((c) => targetSemesters.includes(c.semesterNumber));

  const realGradesForDistribution: number[] = [];

  const reportCourses: LevelCourseReportItem[] = targetCourses.map((c) => {
    const codeUpper = c.code.toUpperCase();
    const matchingSubjects = subjects.filter(
      (s) => s.curriculumCourseId === c.id || s.courseCode.toUpperCase() === codeUpper
    );
    const matchingHistory = history.filter(
      (h) => h.courseCode.toUpperCase() === codeUpper
    );

    const asg = assignmentsMap.get(codeUpper);
    const firstSubj = matchingSubjects[0];
    const lecturerName = asg?.lecturerName || firstSubj?.lecturerName || 'Docente a Atribuir';
    const lecturerCategory = asg?.lecturerCategory || firstSubj?.lecturerCategory || 'Corpo Docente';

    const records =
      matchingSubjects.length > 0
        ? matchingSubjects.map((s) => ({ finalGrade: s.finalGrade, result: s.result }))
        : matchingHistory.map((h) => ({ finalGrade: h.finalGrade, result: h.result }));

    const enrolledCount = records.length;
    let passedCount = 0;
    let failedCount = 0;
    let recurrenceCount = 0;
    const grades: number[] = [];

    for (const rec of records) {
      if (rec.result === 'Aprovado') {
        passedCount += 1;
      } else if (rec.result === 'Admitido a recorrência') {
        recurrenceCount += 1;
      } else if (rec.result === 'Reprovado') {
        failedCount += 1;
      }
      if (typeof rec.finalGrade === 'number' && Number.isFinite(rec.finalGrade)) {
        grades.push(rec.finalGrade);
        realGradesForDistribution.push(rec.finalGrade);
      }
    }

    const rawAvg = grades.length > 0 ? grades.reduce((a, b) => a + b, 0) / grades.length : null;
    const averageGrade = roundFinalGrade(rawAvg);
    const passRatePercentage =
      enrolledCount > 0 ? Math.round((passedCount / enrolledCount) * 100) : 0;

    let riskStatus: 'Excelente' | 'Normal' | 'Atenção' | 'Crítico' = 'Normal';
    if (enrolledCount > 0) {
      if (passRatePercentage >= 85) riskStatus = 'Excelente';
      else if (passRatePercentage >= 65) riskStatus = 'Normal';
      else if (passRatePercentage >= 50) riskStatus = 'Atenção';
      else riskStatus = 'Crítico';
    }

    return {
      courseCode: c.code,
      courseName: c.name,
      semesterNumber: c.semesterNumber,
      credits: c.credits,
      lecturerName,
      lecturerCategory,
      enrolledCount,
      passedCount,
      failedCount,
      recurrenceCount,
      averageGrade,
      passRatePercentage,
      riskStatus,
    };
  });

  const totalEnrollments = reportCourses.reduce((sum, c) => sum + c.enrolledCount, 0);
  const passedEnrollments = reportCourses.reduce((sum, c) => sum + c.passedCount, 0);
  const failedEnrollments = reportCourses.reduce((sum, c) => sum + c.failedCount, 0);
  const recurrenceEnrollments = reportCourses.reduce((sum, c) => sum + c.recurrenceCount, 0);

  const overallPassRate =
    totalEnrollments > 0 ? Math.round((passedEnrollments / totalEnrollments) * 100) : 0;
  const overallFailureRate =
    totalEnrollments > 0 ? Math.round((failedEnrollments / totalEnrollments) * 100) : 0;

  let totalWeighted = 0;
  let totalCredits = 0;
  reportCourses.forEach((c) => {
    if (c.averageGrade !== null) {
      totalWeighted += c.averageGrade * c.credits;
      totalCredits += c.credits;
    }
  });

  const rawLevelAverage = totalCredits > 0 ? totalWeighted / totalCredits : null;
  const overallLevelAverage = roundFinalGrade(rawLevelAverage);

  let reproved = 0;
  let sufficient = 0;
  let good = 0;
  let veryGood = 0;
  let excellent = 0;

  for (const g of realGradesForDistribution) {
    const rounded = roundFinalGrade(g) ?? 0;
    if (rounded >= 18) excellent += 1;
    else if (rounded >= 16) veryGood += 1;
    else if (rounded >= 14) good += 1;
    else if (rounded >= 10) sufficient += 1;
    else reproved += 1;
  }

  const totalStudents = totalEnrollments > 0 ? 1 : 0;

  return {
    level,
    academicYear,
    totalStudents,
    totalEnrollments,
    passedEnrollments,
    failedEnrollments,
    recurrenceEnrollments,
    overallPassRate,
    overallFailureRate,
    overallLevelAverage,
    gradeDistribution: {
      reproved,
      sufficient,
      good,
      veryGood,
      excellent,
    },
    courses: reportCourses,
  };
}
