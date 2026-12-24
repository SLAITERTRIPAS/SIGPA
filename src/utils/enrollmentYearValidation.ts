import { EnrollmentSlipData, SemesterRecord, StudentProfile } from '../types/academic';

export interface EnrollmentYearValidationResult {
  valid: boolean;
  detectedYear: string | null;
  sourceLabel: string;
  errors: string[];
  warnings: string[];
  summary: string;
}

function extractFourDigitYear(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const matches = raw.match(/\b(19\d{2}|20\d{2})\b/g);
  if (!matches || matches.length === 0) return null;
  const yr = Number(matches[0]);
  if (yr < 1980 || yr > 2100) return null;
  return String(yr);
}

export function extractSlipEnrollmentYear(
  slip: Pick<EnrollmentSlipData, 'academicYear' | 'issuedAt' | 'tuitionInstallments'> | null | undefined
): { year: string | null; sourceLabel: string } {
  if (!slip) return { year: null, sourceLabel: '' };

  const directYear = extractFourDigitYear(slip.academicYear);
  if (directYear) {
    return { year: directYear, sourceLabel: 'Ano Lectivo da Ficha' };
  }

  for (const inst of slip.tuitionInstallments || []) {
    const labelYear = extractFourDigitYear(inst.label);
    if (labelYear) {
      return { year: labelYear, sourceLabel: 'Tabela de Propinas da Ficha' };
    }
    const dueYear = extractFourDigitYear(inst.dueDate);
    if (dueYear) {
      return { year: dueYear, sourceLabel: 'Prazo das Propinas da Ficha' };
    }
  }

  const issuedYear = extractFourDigitYear(slip.issuedAt);
  if (issuedYear) {
    return { year: issuedYear, sourceLabel: 'Data de Emissão da Ficha' };
  }

  return { year: null, sourceLabel: '' };
}

export function resolveSlipLevelAndSemester(
  slip: EnrollmentSlipData | null | undefined
): { level: number | null; semesterInLevel: 1 | 2 | null } {
  if (!slip) return { level: null, semesterInLevel: null };

  const subjectLevels = slip.enrolledSubjects
    .map((s) => s.level)
    .filter((lvl): lvl is number => typeof lvl === 'number' && lvl >= 1 && lvl <= 10);

  // When a slip includes backlog subjects from lower levels, the primary level is the highest level
  const highestSubjLevel = subjectLevels.length > 0 ? Math.max(...subjectLevels) : null;

  const primarySubjects =
    highestSubjLevel !== null
      ? slip.enrolledSubjects.filter((s) => s.level === highestSubjLevel)
      : slip.enrolledSubjects;

  const subjSem =
    primarySubjects.find((s) => s.semesterInLevel === 1 || s.semesterInLevel === 2)
      ?.semesterInLevel ??
    slip.enrolledSubjects.find((s) => s.semesterInLevel === 1 || s.semesterInLevel === 2)
      ?.semesterInLevel ??
    null;

  const level = slip.level ?? highestSubjLevel;
  const rawSem = slip.semesterInLevel ?? subjSem;
  const semesterInLevel = rawSem === 1 || rawSem === 2 ? rawSem : null;

  return { level, semesterInLevel };
}

export function validateEnrollmentSlipAgainstLevel(params: {
  slip: EnrollmentSlipData | null | undefined;
  formAcademicYear: string;
  targetSemesterNumber: number;
  profile: Pick<StudentProfile, 'admissionYear' | 'studentNumber' | 'courseDurationYears' | 'totalSemesters'> | null;
  semesters: SemesterRecord[];
}): EnrollmentYearValidationResult {
  const { slip, formAcademicYear, targetSemesterNumber, profile, semesters } = params;
  const targetLevel = Math.ceil(targetSemesterNumber / 2);
  const targetSemInLevel: 1 | 2 = targetSemesterNumber % 2 === 1 ? 1 : 2;
  const errors: string[] = [];
  const warnings: string[] = [];

  const cleanFormYear = extractFourDigitYear(formAcademicYear);
  if (!cleanFormYear) {
    errors.push('Indique um Ano Académico válido (4 dígitos, ex: 2021) para o semestre.');
  }

  if (!slip) {
    return {
      valid: errors.length === 0,
      detectedYear: cleanFormYear,
      sourceLabel: 'Formulário',
      errors,
      warnings,
      summary: cleanFormYear
        ? `Ano académico definido: ${cleanFormYear}. Carregue a Ficha de Inscrição Semestral para validar o ano do ${targetLevel}º Nível.`
        : 'Ano académico em falta.',
    };
  }

  const { year: slipYear, sourceLabel } = extractSlipEnrollmentYear(slip);
  if (!slipYear) {
    errors.push(
      'O talão de inscrição carregado não apresenta um Ano Lectivo válido. Não é possível confirmar em que ano o nível foi frequentado.'
    );
    return {
      valid: false,
      detectedYear: null,
      sourceLabel,
      errors,
      warnings,
      summary: 'Ano lectivo não detectado no talão de inscrição.',
    };
  }

  const slipYearNum = Number(slipYear);



  // 2. Verificar nível e semestre constantes no talão (suporta fichas multi-nível com cadeiras em atraso)
  const { level: slipLevel, semesterInLevel: slipSemInLevel } = resolveSlipLevelAndSemester(slip);
  const subjectLevels = Array.from(
    new Set(
      slip.enrolledSubjects
        .map((s) => s.level)
        .filter((lvl): lvl is number => typeof lvl === 'number' && lvl >= 1 && lvl <= 10)
    )
  ).sort((a, b) => a - b);

  const hasTargetLevelInSubjects = subjectLevels.includes(targetLevel);
  const hasLowerBacklogLevels = subjectLevels.some((lvl) => lvl < targetLevel);

  if (slipLevel !== null && slipLevel !== targetLevel && !hasTargetLevelInSubjects) {
    errors.push(
      `O talão de inscrição refere-se ao ${slipLevel}º Nível, mas seleccionou o ${targetLevel}º Nível (${targetSemInLevel}º Sem.). Seleccione o nível correcto antes de activar.`
    );
  }
  if (hasTargetLevelInSubjects && hasLowerBacklogLevels) {
    warnings.push(
      `Inscrição multi-nível detectada (Níveis ${subjectLevels.map((l) => `${l}º`).join(', ')}): as cadeiras em atraso serão activadas neste semestre respeitando a carga horária.`
    );
  }
  const hasTargetSemInSubjects = slip.enrolledSubjects.some(
    (s) => s.level === targetLevel && s.semesterInLevel === targetSemInLevel
  );
  if (
    slipSemInLevel !== null &&
    slipSemInLevel !== targetSemInLevel &&
    !hasTargetSemInSubjects &&
    !hasLowerBacklogLevels
  ) {
    errors.push(
      `O talão de inscrição indica ${slipSemInLevel}º Semestre, mas seleccionou o ${targetSemInLevel}º Semestre do ${targetLevel}º Nível.`
    );
  }

  // 3. Verificar coerência com o ano de ingresso (aviso/erro se anterior ao ingresso, excepto se o estudante estiver a corrigir o 1º nível)
  if (profile && slipYearNum < profile.admissionYear) {
    errors.push(
      `O ano do talão (${slipYear}) é anterior ao ano de ingresso registado no perfil (${profile.admissionYear}). Verifique o ano de ingresso ou o comprovativo carregado.`
    );
  }

  // 4. Verificar coerência com o outro semestre do mesmo nível (se já estiver submetido/validado/encerrado)
  const siblingSemNumber = targetSemInLevel === 1 ? targetSemesterNumber + 1 : targetSemesterNumber - 1;
  const siblingSem = semesters.find((s) => s.semesterNumber === siblingSemNumber);
  if (siblingSem && siblingSem.status !== 'not_started') {
    const siblingYear = extractFourDigitYear(siblingSem.academicYear);
    if (siblingYear && siblingYear !== slipYear) {
      errors.push(
        `O ${siblingSemNumber % 2 === 1 ? '1º' : '2º'} Semestre do ${targetLevel}º Nível já está registado no ano lectivo ${siblingYear}, incompatível com o talão de ${slipYear}.`
      );
    }
  }

  // 5. Verificar coerência cronológica com níveis anteriores e posteriores já activos/encerrados
  for (const sem of semesters) {
    if (sem.status === 'not_started') continue;
    const semLevel = Math.ceil(sem.semesterNumber / 2);
    const semYearStr = extractFourDigitYear(sem.academicYear);
    if (!semYearStr) continue;
    const semYearNum = Number(semYearStr);

    if (semLevel < targetLevel && slipYearNum <= semYearNum) {
      errors.push(
        `O ${semLevel}º Nível foi frequentado em ${semYearNum}; o ${targetLevel}º Nível não pode ser activado com o ano ${slipYear}.`
      );
      break;
    }

    if (semLevel > targetLevel && slipYearNum >= semYearNum) {
      errors.push(
        `O ${semLevel}º Nível já está registado em ${semYearNum}; o ${targetLevel}º Nível deve corresponder a um ano lectivo anterior.`
      );
      break;
    }
  }

  // 6. Verificar número de estudante (aviso de conformidade)
  if (
    profile?.studentNumber &&
    slip.studentNumber &&
    slip.studentNumber.trim().toUpperCase() !== profile.studentNumber.trim().toUpperCase()
  ) {
    warnings.push(
      `O código do estudante no talão (${slip.studentNumber}) difere do perfil (${profile.studentNumber}).`
    );
  }

  const valid = errors.length === 0;
  return {
    valid,
    detectedYear: slipYear,
    sourceLabel,
    errors,
    warnings,
    summary: valid
      ? `Ano da inscrição validado (${slipYear}): garante que o ${targetLevel}º Nível (${targetSemInLevel}º Sem.) foi frequentado no ano lectivo de ${slipYear}.`
      : errors[0],
  };
}
