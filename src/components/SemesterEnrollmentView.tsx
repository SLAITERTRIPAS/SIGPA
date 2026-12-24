import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Lock,
  Plus,
  Printer,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, EnrollmentSlipData, ProofDocumentMeta } from '../types/academic';
import {
  getDefaultSemesterDates,
  getLevelAndSemester,
  getSemesterPeriodLabel,
} from '../utils/academicLevels';
import {
  getUnresolvedFailedSubjects,
  isAllowedProofFile,
  normalizeProofMimeType,
} from '../utils/academicEngine';
import {
  normalizePortugueseText,
  parseEnrollmentProofDocument,
} from '../utils/documentImport';
import { validateEnrollmentSlipAgainstLevel } from '../utils/enrollmentYearValidation';
import {
  analyzeSlipSemesterCorrespondence,
  evaluateEnrollmentSlipWorkload,
  matchSlipEntryToCurriculum,
} from '../utils/enrollmentSlipActivation';
import {
  downloadStoredFile,
  findProofDataUrl,
  readFileAsDataUrl,
  saveProofBlobLocally,
} from '../utils/fileStorage';
import { EnrollmentSlipModal } from './EnrollmentSlipModal';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';
import { StoredDocumentViewer } from './StoredDocumentViewer';

export function SemesterEnrollmentView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    user,
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    uploadedDocuments,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
    newEnrollmentRequestId,
    submitSemesterEnrollment,
    saveSemesterEnrollmentSlip,
    validateSemester,
    rejectSemester,
    recordUploadedDocument,
  } = useAcademic();

  const currentSem = semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null;
  const levelInfo = getLevelAndSemester(selectedSemesterNumber, profile);
  const plannedCourses = curriculum.filter((c) => c.semesterNumber === selectedSemesterNumber);
  const plannedCount = plannedCourses.length;

  const defaultDates = getDefaultSemesterDates(
    selectedSemesterNumber,
    currentSem?.academicYear || '2026'
  );
  const [academicYear, setAcademicYear] = useState(currentSem?.academicYear || '2026');
  const [startDate, setStartDate] = useState(currentSem?.startDate || defaultDates.startDate);
  const [endDate, setEndDate] = useState(currentSem?.endDate || defaultDates.endDate);

  const [enrollmentProof, setEnrollmentProof] = useState<ProofDocumentMeta | null>(
    currentSem?.enrollmentProof || null
  );
  const [paymentProof, setPaymentProof] = useState<ProofDocumentMeta | null>(
    currentSem?.paymentProof || null
  );
  const [enrollmentSlip, setEnrollmentSlip] = useState<EnrollmentSlipData | null>(
    currentSem?.enrollmentSlip || null
  );

  const [rejectionInput, setRejectionInput] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);

  const [previewModal, setPreviewModal] = useState<{
    title: string;
    fileName: string;
    fileType: string;
    referenceCode?: string;
    kind?: 'enrollment' | 'payment';
    dataUrl: string | null;
  } | null>(null);
  const [showSlipModal, setShowSlipModal] = useState(false);
  const [showNewEnrollmentModal, setShowNewEnrollmentModal] = useState(false);
  const [newEnrollError, setNewEnrollError] = useState<string | null>(null);
  const [enrollmentUploadError, setEnrollmentUploadError] = useState<string | null>(null);
  const [paymentUploadError, setPaymentUploadError] = useState<string | null>(null);
  const lastHandledRequestIdRef = useRef<number>(0);
  const skipNextResetSemIdRef = useRef<string | null>(null);

  const [parsingSlip, setParsingSlip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!currentSem) return;
    if (skipNextResetSemIdRef.current === currentSem.id) {
      skipNextResetSemIdRef.current = null;
      return;
    }
    setAcademicYear(currentSem.academicYear);
    const updatedDefaults = getDefaultSemesterDates(
      currentSem.semesterNumber,
      currentSem.academicYear
    );
    const usesLegacyStart =
      currentSem.status === 'not_started' && /-03-01$/.test(currentSem.startDate);
    const usesLegacyEnd =
      currentSem.status === 'not_started' &&
      (/-07-15$/.test(currentSem.endDate) || /-12-15$/.test(currentSem.endDate));
    setStartDate(usesLegacyStart ? updatedDefaults.startDate : currentSem.startDate);
    setEndDate(usesLegacyEnd ? updatedDefaults.endDate : currentSem.endDate);
    setEnrollmentProof(currentSem.enrollmentProof);
    setPaymentProof(currentSem.paymentProof);
    setEnrollmentSlip(currentSem.enrollmentSlip || null);
    setEnrollmentUploadError(null);
    setPaymentUploadError(null);
    setShowRejectBox(false);
    setError(null);
  }, [currentSem?.id, currentSem?.status, currentSem?.enrollmentSlip]);

  const openNewEnrollmentFlow = () => {
    setNewEnrollError(null);
    setError(null);
    setNotice(null);
    const nextUnenrolled = semesters.find(
      (s) => s.status === 'not_started' || s.status === 'rejected'
    );
    if (nextUnenrolled && currentSem && (currentSem.status === 'validated' || currentSem.status === 'closed')) {
      setSelectedSemesterNumber(nextUnenrolled.semesterNumber);
    }
    setShowNewEnrollmentModal(true);
  };

  useEffect(() => {
    if (newEnrollmentRequestId > 0 && newEnrollmentRequestId !== lastHandledRequestIdRef.current) {
      lastHandledRequestIdRef.current = newEnrollmentRequestId;
      if (semesters.length > 0) {
        openNewEnrollmentFlow();
      }
    }
  }, [newEnrollmentRequestId, semesters.length]);

  const unresolvedFailedSubjects = getUnresolvedFailedSubjects(subjects, history);

  if (!user) return null;

  if (semesters.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900">
          Semestres ainda não gerados
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Carregue primeiro o plano curricular do seu curso para gerar automaticamente os semestres e activar a inscrição semestral.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('curriculum')}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg cursor-pointer"
        >
          Ir para Plano Curricular
        </button>
      </div>
    );
  }

  const handleFileUpload = async (
    kind: 'enrollment' | 'payment',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setError(null);
    setNewEnrollError(null);
    setNotice(null);
    if (kind === 'enrollment') setEnrollmentUploadError(null);
    else setPaymentUploadError(null);

    const rawFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (rawFiles.length === 0 || !currentSem) return;

    const notifyUploadError = (msg: string) => {
      if (kind === 'enrollment') setEnrollmentUploadError(msg);
      else setPaymentUploadError(msg);
      setError(msg);
      setNewEnrollError(msg);
    };

    let processedCount = 0;
    const fileErrors: string[] = [];

    for (let i = 0; i < rawFiles.length; i++) {
      const file = rawFiles[i];
      const isPrimary = i === 0;

      if (!isAllowedProofFile(file)) {
        fileErrors.push(`"${file.name}": formato inválido (apenas PDF, JPG ou PNG).`);
        continue;
      }
      if (file.size === 0) {
        fileErrors.push(`"${file.name}": ficheiro vazio.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        fileErrors.push(`"${file.name}": excede 10 MB.`);
        continue;
      }

      let dataUrl = '';
      try {
        dataUrl = await readFileAsDataUrl(file);
        if (!dataUrl) throw new Error('Vazio');
      } catch {
        fileErrors.push(`"${file.name}": erro de leitura.`);
        continue;
      }

      const mimeType = normalizeProofMimeType(file);
      const isHistorical = currentSem.status === 'closed';
      const refSuffix = `${Date.now().toString(36).toUpperCase()}${rawFiles.length > 1 ? `-${i + 1}` : ''}`;
      let meta: ProofDocumentMeta = {
        fileName: file.name.slice(0, 180),
        fileType: mimeType,
        fileSize: file.size,
        referenceCode: `DOC-${currentSem.semesterNumber}-${kind === 'enrollment' ? 'INS' : 'DEP'}-${refSuffix}`,
        uploadedAt: new Date().toISOString(),
      };

      if (kind === 'payment') {
        const specificKey = `${user.uid}_${currentSem.id}_payment_${i}`;
        await saveProofBlobLocally(specificKey, file.name, mimeType, dataUrl);
        if (isPrimary) {
          await saveProofBlobLocally(`${user.uid}_${currentSem.id}_payment`, file.name, mimeType, dataUrl);
          setPaymentProof(meta);
        }

        await recordUploadedDocument({
          category: 'payment_proof',
          proofMeta: meta,
          dataUrl,
          semesterNumber: currentSem.semesterNumber,
          academicYear,
          summary: `Comprovativo de pagamento (${currentSem.semesterNumber}º Sem.${isHistorical ? ' · Histórico / Concluído' : ''}).`,
        }).catch((err) => console.warn('Erro ao registar comprovativo:', err));

        processedCount++;
      } else {
        // Enrollment slip
        setParsingSlip(true);
        let targetSem = currentSem;
        let parsedSlip: EnrollmentSlipData | null = null;
        try {
          parsedSlip = await parseEnrollmentProofDocument(file, curriculum);
          if (parsedSlip.inscriptionNumber) {
            meta = {
              ...meta,
              referenceCode: parsedSlip.inscriptionNumber.slice(0, 80),
            };
          }

          if (parsedSlip.level && parsedSlip.semesterInLevel) {
            const targetSemNum = (parsedSlip.level - 1) * 2 + parsedSlip.semesterInLevel;
            const foundSem = semesters.find((s) => s.semesterNumber === targetSemNum);
            if (foundSem) {
              targetSem = foundSem;
              if (foundSem.id !== currentSem.id && isPrimary) {
                skipNextResetSemIdRef.current = foundSem.id;
                setSelectedSemesterNumber(targetSemNum);
              }
            }
          }

          const slipYear = parsedSlip.academicYear?.trim();
          if (slipYear && /^\d{4}$/.test(slipYear) && isPrimary) {
            setAcademicYear(slipYear);
            const nextDates = getDefaultSemesterDates(targetSem.semesterNumber, slipYear);
            setStartDate(nextDates.startDate);
            setEndDate(nextDates.endDate);
          }
        } catch {
          // Slip parsing warning still archives file
        } finally {
          setParsingSlip(false);
        }

        const specificKey = `${user.uid}_${targetSem.id}_enrollment_${i}`;
        await saveProofBlobLocally(specificKey, file.name, mimeType, dataUrl);
        if (isPrimary || targetSem.id === currentSem.id) {
          await saveProofBlobLocally(`${user.uid}_${targetSem.id}_enrollment`, file.name, mimeType, dataUrl);
          setEnrollmentProof(meta);
          if (parsedSlip) {
            setEnrollmentSlip(parsedSlip);
            if (targetSem.status === 'validated') {
              await saveSemesterEnrollmentSlip(targetSem.id, parsedSlip, meta).catch(() => {});
            }
          }
        }

        await recordUploadedDocument({
          category: 'enrollment_slip',
          proofMeta: meta,
          dataUrl,
          semesterNumber: targetSem.semesterNumber,
          academicYear,
          summary: `Ficha de Inscrição (${targetSem.semesterNumber}º Sem.${targetSem.status === 'closed' ? ' · Histórico / Concluído' : ''})${parsedSlip ? ` · ${parsedSlip.enrolledSubjects.length} cadeira(s)` : ''}.`,
        }).catch((err) => console.warn('Erro ao registar ficha:', err));

        processedCount++;
      }
    }

    if (fileErrors.length > 0) {
      notifyUploadError(fileErrors.join(' '));
    }

    if (processedCount > 0) {
      const isHistorical = currentSem.status === 'closed';
      const histSuffix = isHistorical ? ' (Arquivo Histórico Concluído)' : '';
      if (rawFiles.length > 1) {
        setNotice(
          `${processedCount} ficheiro(s) de ${kind === 'enrollment' ? 'inscrição' : 'pagamento'} carregado(s) e preservado(s) com sucesso no arquivo permanente${histSuffix}.`
        );
      } else {
        setNotice(
          `Documento de ${kind === 'enrollment' ? 'inscrição' : 'pagamento'} carregado e preservado no arquivo permanente${histSuffix}.`
        );
      }
    }
  };

  const openPreview = async (kind: 'enrollment' | 'payment', meta: ProofDocumentMeta) => {
    if (!currentSem) return;
    const found = await findProofDataUrl({
      uid: user.uid,
      semId: currentSem.id,
      semesterNumber: currentSem.semesterNumber,
      kind,
      fileName: meta.fileName,
      fileType: meta.fileType,
      referenceCode: meta.referenceCode,
      uploadedDocuments,
    });
    setPreviewModal({
      title:
        kind === 'enrollment'
          ? 'Comprovativo de Inscrição (Ficha Semestral)'
          : 'Comprovativo de Depósito / Pagamento',
      fileName: found?.fileName || meta.fileName,
      fileType: found?.fileType || meta.fileType,
      referenceCode: meta.referenceCode,
      kind,
      dataUrl: found?.dataUrl || null,
    });
  };

  const yearValidation = validateEnrollmentSlipAgainstLevel({
    slip: enrollmentSlip,
    formAcademicYear: academicYear,
    targetSemesterNumber: selectedSemesterNumber,
    profile,
    semesters,
  });

  const workloadEval = evaluateEnrollmentSlipWorkload({
    slip: enrollmentSlip,
    curriculum,
    targetSemesterNumber: selectedSemesterNumber,
  });

  const correspondenceAnalysis = analyzeSlipSemesterCorrespondence({
    slip: enrollmentSlip,
    curriculum,
    targetSemesterNumber: selectedSemesterNumber,
    workloadEval,
  });

  const switchToSuggestedSemester = async (targetSemNum: number) => {
    const targetSem = semesters.find((s) => s.semesterNumber === targetSemNum);
    if (!targetSem || !currentSem || targetSem.id === currentSem.id) return;

    skipNextResetSemIdRef.current = targetSem.id;

    // Preserve already-uploaded blobs on the newly selected semester
    if (enrollmentProof) {
      const prevEnrollment = await findProofDataUrl({
        uid: user.uid,
        semId: currentSem.id,
        semesterNumber: currentSem.semesterNumber,
        kind: 'enrollment',
        fileName: enrollmentProof.fileName,
        fileType: enrollmentProof.fileType,
        referenceCode: enrollmentProof.referenceCode,
        uploadedDocuments,
      });
      if (prevEnrollment?.dataUrl) {
        await saveProofBlobLocally(
          `${user.uid}_${targetSem.id}_enrollment`,
          prevEnrollment.fileName,
          prevEnrollment.fileType,
          prevEnrollment.dataUrl
        );
      }
    }

    if (paymentProof) {
      const prevPayment = await findProofDataUrl({
        uid: user.uid,
        semId: currentSem.id,
        semesterNumber: currentSem.semesterNumber,
        kind: 'payment',
        fileName: paymentProof.fileName,
        fileType: paymentProof.fileType,
        referenceCode: paymentProof.referenceCode,
        uploadedDocuments,
      });
      if (prevPayment?.dataUrl) {
        await saveProofBlobLocally(
          `${user.uid}_${targetSem.id}_payment`,
          prevPayment.fileName,
          prevPayment.fileType,
          prevPayment.dataUrl
        );
      }
    }

    const nextDates = getDefaultSemesterDates(targetSemNum, academicYear);
    setStartDate(nextDates.startDate);
    setEndDate(nextDates.endDate);
    setEnrollmentUploadError(null);
    setError(null);
    setNewEnrollError(null);
    const targetLevelInfo = getLevelAndSemester(targetSemNum, profile);
    setNotice(
      `Semestre ajustado para ${targetLevelInfo.level}º Nível · ${targetLevelInfo.semInLevel}º Sem. com base no Plano de Estudo. Os ficheiros carregados foram mantidos.`
    );
    setSelectedSemesterNumber(targetSemNum);
  };

  const renderCorrespondenceCard = (compact = false) => {
    if (!enrollmentSlip) return null;

    const statusStyles: Record<
      typeof correspondenceAnalysis.status,
      { container: string; icon: React.ReactNode; badge: string; badgeText: string }
    > = {
      exact: {
        container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />,
        badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        badgeText: 'Correspondente',
      },
      with_backlog: {
        container: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />,
        badge: 'bg-amber-100 text-amber-800 border-amber-300',
        badgeText: 'Com atraso',
      },
      partial: {
        container: 'bg-amber-50 border-amber-200 text-amber-950',
        icon: <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />,
        badge: 'bg-amber-100 text-amber-800 border-amber-300',
        badgeText: 'Parcial',
      },
      mismatch: {
        container: 'bg-red-50 border-red-200 text-red-900',
        icon: <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />,
        badge: 'bg-red-100 text-red-800 border-red-300',
        badgeText: 'Incompatível',
      },
      empty_curriculum: {
        container: 'bg-slate-50 border-slate-200 text-slate-800',
        icon: <AlertTriangle className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />,
        badge: 'bg-slate-200 text-slate-700 border-slate-300',
        badgeText: 'Plano vazio',
      },
      no_subjects: {
        container: 'bg-amber-50/70 border-amber-200 text-amber-900',
        icon: <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />,
        badge: 'bg-amber-100 text-amber-800 border-amber-300',
        badgeText: 'Sem leitura',
      },
    };

    const st = statusStyles[correspondenceAnalysis.status];
    const showSwitchButton =
      correspondenceAnalysis.suggestedSemesterNumber !== null &&
      correspondenceAnalysis.suggestedSemesterNumber !== selectedSemesterNumber &&
      semesters.some(
        (s) => s.semesterNumber === correspondenceAnalysis.suggestedSemesterNumber
      );

    return (
      <div className={`rounded-xl border text-xs ${compact ? 'p-3' : 'p-3.5'} ${st.container}`}>
        <div className="flex items-start gap-2.5">
          {st.icon}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold leading-snug">{correspondenceAnalysis.headline}</p>
              <div className="flex items-center gap-1.5 shrink-0">
                {correspondenceAnalysis.plannedCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums opacity-85">
                    {correspondenceAnalysis.regularMatchedCount}/{correspondenceAnalysis.plannedCount} ·{' '}
                    {correspondenceAnalysis.matchPercentage}%
                  </span>
                )}
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${st.badge}`}
                >
                  {st.badgeText}
                </span>
              </div>
            </div>

            <p className="opacity-90 leading-relaxed">{correspondenceAnalysis.details}</p>

            {/* Detailed breakdown */}
            {(workloadEval.regularSubjects.length > 0 ||
              workloadEval.backlogSubjects.length > 0 ||
              workloadEval.advancedSubjects.length > 0 ||
              workloadEval.unmatchedNames.length > 0 ||
              correspondenceAnalysis.missingPlannedCourses.length > 0) && (
              <div className={`grid grid-cols-1 ${compact ? 'gap-1.5' : 'sm:grid-cols-2 gap-2'} pt-1`}>
                {workloadEval.regularSubjects.length > 0 && (
                  <div className="bg-white/75 border border-emerald-200 rounded-lg p-2 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                      Do semestre ({workloadEval.regularSubjects.length})
                    </p>
                    <p className="text-[11px] text-emerald-950 leading-snug">
                      {workloadEval.regularSubjects.map((m) => m.course.name).join(' · ')}
                    </p>
                  </div>
                )}

                {workloadEval.backlogSubjects.length > 0 && (
                  <div className="bg-white/75 border border-amber-200 rounded-lg p-2 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                      Em atraso ({workloadEval.backlogSubjects.length})
                    </p>
                    <p className="text-[11px] text-amber-950 leading-snug">
                      {workloadEval.backlogSubjects
                        .map((m) => `${m.course.name} (${m.originLevel}º Nív. · ${m.originSemInLevel}º Sem.)`)
                        .join(' · ')}
                    </p>
                  </div>
                )}

                {workloadEval.advancedSubjects.length > 0 && (
                  <div className="bg-white/75 border border-red-200 rounded-lg p-2 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-red-800">
                      De outro semestre ({workloadEval.advancedSubjects.length})
                    </p>
                    <p className="text-[11px] text-red-950 leading-snug">
                      {workloadEval.advancedSubjects
                        .map((m) => `${m.course.name} (${m.originLevel}º Nív. · ${m.originSemInLevel}º Sem.)`)
                        .join(' · ')}
                    </p>
                  </div>
                )}

                {workloadEval.unmatchedNames.length > 0 && (
                  <div className="bg-white/75 border border-red-200 rounded-lg p-2 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-red-800">
                      Não constam no Plano ({workloadEval.unmatchedNames.length})
                    </p>
                    <p className="text-[11px] text-red-950 leading-snug">
                      {workloadEval.unmatchedNames.join(' · ')}
                    </p>
                  </div>
                )}

                {correspondenceAnalysis.missingPlannedCourses.length > 0 &&
                  correspondenceAnalysis.status !== 'no_subjects' && (
                    <div className="bg-white/75 border border-slate-200 rounded-lg p-2 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                        Previstas no Plano em falta ({correspondenceAnalysis.missingPlannedCourses.length})
                      </p>
                      <p className="text-[11px] text-slate-800 leading-snug">
                        {correspondenceAnalysis.missingPlannedCourses.map((c) => c.name).join(' · ')}
                      </p>
                    </div>
                  )}
              </div>
            )}

            {showSwitchButton && correspondenceAnalysis.suggestedSemesterNumber !== null && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    switchToSuggestedSemester(correspondenceAnalysis.suggestedSemesterNumber!)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer transition-colors"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>
                    Mudar para {correspondenceAnalysis.suggestedSemesterLabel} (manter ficheiros)
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const handleSubmitEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSem) return;
    setError(null);
    setNotice(null);

    if (!enrollmentProof) {
      const msg = 'Regra RG01: O comprovativo de inscrição (PDF, JPG ou PNG) é obrigatório.';
      setEnrollmentUploadError(msg);
      setError(msg);
      setNewEnrollError(msg);
      return;
    }
    if (!paymentProof) {
      const msg = 'Regra RG02: O comprovativo de depósito ou pagamento (PDF, JPG ou PNG) é obrigatório.';
      setPaymentUploadError(msg);
      setError(msg);
      setNewEnrollError(msg);
      return;
    }
    if (!yearValidation.valid) {
      const msg = yearValidation.errors[0];
      setEnrollmentUploadError(msg);
      setError(msg);
      setNewEnrollError(msg);
      return;
    }
    if (enrollmentSlip && !workloadEval.valid) {
      setEnrollmentUploadError(workloadEval.message);
      setError(workloadEval.message);
      setNewEnrollError(workloadEval.message);
      return;
    }

    setBusy(true);
    try {
      await submitSemesterEnrollment({
        semesterId: currentSem.id,
        academicYear: yearValidation.detectedYear || academicYear,
        startDate,
        endDate,
        enrollmentProof,
        paymentProof,
        enrollmentSlip,
      });
      setShowNewEnrollmentModal(false);
      setNewEnrollError(null);
      setNotice(
        `Inscrição submetida com estado "Pendente" para o Ano Lectivo ${yearValidation.detectedYear || academicYear}.${
          workloadEval.backlogSubjects.length > 0
            ? ` Detectada(s) ${workloadEval.backlogSubjects.length} cadeira(s) em atraso (${workloadEval.totalWorkloadHours}h / ${workloadEval.maxWorkloadHours}h).`
            : ''
        } Aguarde a validação documental para activar o ${levelInfo.level}º Nível (${levelInfo.semInLevel}º Sem.).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao submeter inscrição.';
      setError(msg);
      setNewEnrollError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleValidate = async () => {
    if (!currentSem) return;
    setError(null);
    setNotice(null);
    if (!yearValidation.valid) {
      setError(yearValidation.errors[0]);
      return;
    }
    if (enrollmentSlip && !workloadEval.valid) {
      setError(workloadEval.message);
      return;
    }
    setBusy(true);
    try {
      await validateSemester(currentSem.id);
      setNotice(
        `Semestre ${currentSem.semesterNumber}º (${levelInfo.level}º Nível · Ano Lectivo ${currentSem.academicYear}) validado com sucesso.${
          workloadEval.backlogSubjects.length > 0
            ? ` Activadas cadeiras multi-nível incluindo ${workloadEval.backlogSubjects.length} em atraso respeitando a carga horária (${workloadEval.totalWorkloadHours}h / ${workloadEval.maxWorkloadHours}h).`
            : ' As cadeiras foram desbloqueadas e os horários de exame gerados.'
        }`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao validar semestre.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!currentSem) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await rejectSemester(currentSem.id, rejectionInput);
      setShowRejectBox(false);
      setRejectionInput('');
      setNotice('Inscrição marcada como Rejeitada. Corrija e reenvie os comprovativos.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao rejeitar inscrição.');
    } finally {
      setBusy(false);
    }
  };

  const isClosed = currentSem?.status === 'closed';
  const isValidated = currentSem?.status === 'validated';
  const isPending = currentSem?.status === 'pending';
  const isRejected = currentSem?.status === 'rejected';

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Inscrição Semestral — ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre`}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Inscrição Semestral e Validação Documental
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Carregue os dois comprovativos obrigatórios (PDF, JPG ou PNG) para activar o semestre (Regras RG01, RG02 e RG03).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openNewEnrollmentFlow}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Inscrição</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (enrollmentProof) {
                openPreview('enrollment', enrollmentProof);
              } else {
                setShowSlipModal(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {enrollmentProof ? <Eye className="w-3.5 h-3.5" /> : <Printer className="w-3.5 h-3.5" />}
            <span>Ver Ficha de Inscrição</span>
          </button>

          <select
            value={selectedSemesterNumber}
            onChange={(e) => setSelectedSemesterNumber(Number(e.target.value))}
            className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
          >
            {semesters.map((s) => (
              <option key={s.id} value={s.semesterNumber}>
                {Math.ceil(s.semesterNumber / 2)}º Nível · {s.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem. ({s.semesterNumber}º · {s.academicYear})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Alerta de Cadeiras Reprovadas — Nova Inscrição Necessária */}
      {unresolvedFailedSubjects.length > 0 && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div className="text-sm text-red-950 space-y-1.5">
            <p className="font-semibold">
              Atenção: Tem {unresolvedFailedSubjects.length} cadeira(s) reprovada(s) pendente(s) de nova inscrição
            </p>
            <p className="text-xs text-red-800">
              Para regularizar estas disciplinas, inclua-as na nova ficha de inscrição semestral (Fevereiro–Junho ou Agosto–Dezembro), respeitando a carga horária do semestre:
            </p>
            <ul className="flex flex-wrap gap-1.5 pt-0.5">
              {unresolvedFailedSubjects.map((f) => (
                <li
                  key={f.key}
                  className="px-2 py-0.5 text-[11px] font-medium bg-white border border-red-200 rounded text-red-900"
                >
                  {f.level}º Nível · {f.semInLevel}º Sem. — {f.courseName}{' '}
                  <span className="font-mono">
                    ({f.finalGrade !== null ? Math.round(f.finalGrade) : '—'})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Estado RG03 */}
      {currentSem && !isValidated && !isClosed && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-950">
            <p className="font-semibold">
              Regra Geral RG03 — Semestre Não Validado ({levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre ·{' '}
              {getSemesterPeriodLabel(selectedSemesterNumber)})
            </p>
            <p className="text-xs text-amber-800 mt-1">
              Enquanto o {currentSem.semesterNumber}º semestre ({plannedCount} cadeiras previstas) não estiver validado, as cadeiras permanecem bloqueadas e não é possível registar docentes, registar notas nem gerar relatórios académicos.
            </p>
          </div>
        </div>
      )}

      {isRejected && currentSem?.rejectionReason && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
          <XCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-900">
              Inscrição Rejeitada pela Secretaria
            </p>
            <p className="text-xs text-red-800 mt-1">
              Motivo: {currentSem.rejectionReason}. Carregue novos documentos válidos e submeta novamente.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          {isValidated && (
            <button
              type="button"
              onClick={() => onNavigate('subjects')}
              className="text-xs font-semibold text-emerald-900 underline cursor-pointer"
            >
              Registar Docentes nas Cadeiras
            </button>
          )}
        </div>
      )}

      {/* Formulário de Inscrição e Documentos */}
      {currentSem && (
        <form
          onSubmit={handleSubmitEnrollment}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dados da Inscrição — {levelInfo.level}º Nível · {levelInfo.semInLevel}º Semestre ({currentSem.semesterNumber}º Sem.)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Estado actual:{' '}
                <strong
                  className={
                    isValidated
                      ? 'text-emerald-700'
                      : isPending
                        ? 'text-amber-700'
                        : isRejected
                          ? 'text-red-700'
                          : 'text-slate-700'
                  }
                >
                  {currentSem.status === 'not_started' && 'Não iniciada'}
                  {currentSem.status === 'pending' && 'Pendente de validação'}
                  {currentSem.status === 'validated' && 'Validada'}
                  {currentSem.status === 'rejected' && 'Rejeitada'}
                  {currentSem.status === 'closed' && 'Encerrada'}
                </strong>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ano Académico *
              </label>
              <input
                type="text"
                required
                disabled={isValidated || isClosed}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="Ex: 2026"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data de Início *
              </label>
              <input
                type="date"
                required
                disabled={isValidated || isClosed}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data Prevista de Encerramento *
              </label>
              <input
                type="date"
                required
                disabled={isValidated || isClosed}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 -mt-3">
            Período oficial do {levelInfo.semInLevel}º semestre:{' '}
            <strong className="text-slate-700">
              {getSemesterPeriodLabel(selectedSemesterNumber)}
            </strong>{' '}
            (1º semestre: Fevereiro até Junho · 2º semestre: Agosto até Dezembro).
          </p>

          {enrollmentSlip && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                yearValidation.valid
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {yearValidation.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">
                  {yearValidation.valid
                    ? `Ano da Inscrição Validado (${yearValidation.detectedYear})`
                    : 'Inconsistência na Validação do Ano da Inscrição'}
                </p>
                {yearValidation.valid ? (
                  <p className="text-emerald-800">{yearValidation.summary}</p>
                ) : (
                  <ul className="list-disc pl-4 space-y-0.5 text-red-800">
                    {yearValidation.errors.map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                  </ul>
                )}
                {yearValidation.warnings.length > 0 && (
                  <p className="text-amber-800 font-medium">{yearValidation.warnings[0]}</p>
                )}
              </div>
            </div>
          )}

          {enrollmentSlip && renderCorrespondenceCard(false)}

          {/* Upload dos Dois Documentos Obrigatórios */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* Comprovativo de Inscrição (Modelo Ficha de Inscrição Semestral) */}
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    1. Ficha de Inscrição Semestral *
                  </h3>
                  <span className="text-xs font-mono text-slate-500">PDF · JPG · PNG</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Obrigatório para activação (RG01). Ao carregar a Ficha de Inscrição, o sistema lê as disciplinas, turma e referências de propina.
                </p>

                {parsingSlip && (
                  <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-2 text-xs text-blue-900">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>A extrair dados da Ficha de Inscrição Semestral...</span>
                  </div>
                )}

                {enrollmentProof ? (
                  <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {enrollmentProof.fileName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {Math.round(enrollmentProof.fileSize / 1024)} KB ·{' '}
                          {enrollmentProof.referenceCode}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPreview('enrollment', enrollmentProof)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Ver
                    </button>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-red-700 font-medium">
                    Nenhum ficheiro carregado
                  </p>
                )}

                {enrollmentUploadError && (
                  <div className="mt-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-800 flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{enrollmentUploadError}</span>
                  </div>
                )}
              </div>

              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isClosed
                    ? enrollmentProof
                      ? 'Adicionar / Substituir Ficha(s) (Histórico)'
                      : 'Carregar Ficha(s) de Inscrição (Histórico)'
                    : enrollmentProof
                      ? 'Substituir / Adicionar Ficha(s)'
                      : 'Carregar Ficha(s) de Inscrição'}
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  disabled={parsingSlip}
                  onChange={(e) => handleFileUpload('enrollment', e)}
                  className="hidden"
                />
              </label>
            </div>

            {/* Comprovativo de Depósito ou Pagamento */}
            <div className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    2. Comprovativo de Depósito / Pagamento *
                  </h3>
                  <span className="text-xs font-mono text-slate-500">PDF · JPG · PNG</span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Obrigatório para activação do semestre (Regra RG02).
                </p>

                {paymentProof ? (
                  <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {paymentProof.fileName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {Math.round(paymentProof.fileSize / 1024)} KB ·{' '}
                          {paymentProof.referenceCode}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPreview('payment', paymentProof)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Ver
                    </button>
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-red-700 font-medium">
                    Nenhum ficheiro carregado
                  </p>
                )}

                {paymentUploadError && (
                  <div className="mt-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-800 flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{paymentUploadError}</span>
                  </div>
                )}
              </div>

              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isClosed
                    ? paymentProof
                      ? 'Adicionar / Substituir Comprovativo(s) (Histórico)'
                      : 'Carregar Comprovativo(s) de Pagamento (Histórico)'
                    : paymentProof
                      ? 'Substituir / Adicionar Comprovativo(s)'
                      : 'Carregar Comprovativo(s) de Depósito'}
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={(e) => handleFileUpload('payment', e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {!isValidated && !isClosed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {(!enrollmentProof || !paymentProof) ? (
                <p className="text-xs text-amber-800 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Carregue o ficheiro oficial da Ficha de Inscrição e o Comprovativo de Depósito para activar a submissão.
                  </span>
                </p>
              ) : (
                <p className="text-xs text-emerald-700 inline-flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Ambos os ficheiros carregados. Submissão activada!</span>
                </p>
              )}
              <button
                type="submit"
                disabled={busy || parsingSlip || !enrollmentProof || !paymentProof}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>
                  {busy
                    ? 'A submeter...'
                    : isPending
                      ? 'Actualizar Comprovativos Submetidos'
                      : 'Submeter Inscrição Semestral'}
                </span>
              </button>
            </div>
          ) : (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs text-slate-700">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {isClosed
                    ? 'Semestre concluído e encerrado no Histórico Académico. Pode carregar múltiplos comprovativos e fichas adicionais a qualquer momento para preservar no arquivo permanente.'
                    : 'Inscrição semestral validada. Ficheiros adicionais carregados serão arquivados permanentemente para consulta.'}
                </span>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Dados Estruturados da Ficha de Inscrição Semestral & Pagamento de Propinas */}
      {currentSem && enrollmentSlip && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dados Extraídos da Ficha de Inscrição Semestral
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                Inscrição nº {enrollmentSlip.inscriptionNumber || '—'} ·{' '}
                {enrollmentSlip.extensionName || profile?.universityName} ·{' '}
                {enrollmentSlip.campusName || 'Campus'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSlipModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg cursor-pointer self-start"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Abrir Ficha Completa</span>
            </button>
          </div>

          {/* Verificação de Conformidade com o Perfil e Semestre Seleccionado */}
          {profile && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Estudante & Código</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {enrollmentSlip.studentName || profile.fullName}
                </p>
                <p className="font-mono text-slate-600 mt-0.5 tabular-nums">
                  Nº {enrollmentSlip.studentNumber || '—'}{' '}
                  {enrollmentSlip.studentNumber &&
                  enrollmentSlip.studentNumber.trim() !== profile.studentNumber.trim() ? (
                    <span className="text-amber-700 font-sans font-medium">
                      · Difere do perfil ({profile.studentNumber})
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-sans font-medium">· Conforme</span>
                  )}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Curso / Nível / Ano da Inscrição</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {enrollmentSlip.courseName || profile.courseName}
                </p>
                <p className="font-mono text-slate-600 mt-0.5 tabular-nums">
                  {enrollmentSlip.level ? `${enrollmentSlip.level}º Nível` : '—'} ·{' '}
                  {enrollmentSlip.semesterInLevel ? `${enrollmentSlip.semesterInLevel}º Sem.` : '—'} ·{' '}
                  Ano {yearValidation.detectedYear || enrollmentSlip.academicYear || '—'}
                  {yearValidation.valid ? (
                    <span className="text-emerald-700 font-sans font-medium"> · Ano validado</span>
                  ) : (
                    <span className="text-red-700 font-sans font-medium"> · Ano inválido/divergente</span>
                  )}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-slate-500">Emissão & Redes de Pagamento</p>
                <p className="font-semibold text-slate-900 mt-0.5 font-mono tabular-nums">
                  {enrollmentSlip.issuedAt || '—'}
                </p>
                <p className="text-slate-600 mt-0.5">
                  {enrollmentSlip.paymentNetworks || 'BCI · SIMO rede / PONTO 24'}
                </p>
              </div>
            </div>
          )}

          {/* Carga Horária Semestral & Cadeiras Multi-Nível / Em Atraso */}
          {enrollmentSlip.enrolledSubjects.length > 0 && workloadEval.matchedSubjects.length > 0 && (
            <div
              className={`p-4 rounded-xl border text-xs space-y-2.5 ${
                workloadEval.valid
                  ? workloadEval.isMultiLevel
                    ? 'bg-blue-50 border-blue-200 text-blue-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-red-50 border-red-200 text-red-950'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {workloadEval.isMultiLevel
                    ? `Inscrição Multi-Nível (Níveis ${workloadEval.distinctLevels.map((l) => `${l}º`).join(', ')})`
                    : 'Controlo de Carga Horária do Semestre'}
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {workloadEval.totalWorkloadHours}h / {workloadEval.maxWorkloadHours}h ·{' '}
                  {workloadEval.totalCredits} / {workloadEval.maxCredits} Créd.
                </span>
              </div>
              <div className="w-full h-2 bg-white/80 rounded-full overflow-hidden border border-black/10">
                <div
                  className={`h-full transition-all ${
                    workloadEval.valid
                      ? workloadEval.isMultiLevel
                        ? 'bg-blue-900'
                        : 'bg-emerald-600'
                      : 'bg-red-600'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (workloadEval.totalWorkloadHours / Math.max(1, workloadEval.maxWorkloadHours)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
              <p>{workloadEval.message}</p>
            </div>
          )}

          {/* Disciplinas Inscritas na Ficha */}
          {enrollmentSlip.enrolledSubjects.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                Disciplinas Inscritas ({enrollmentSlip.enrolledSubjects.length})
              </h3>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2 px-3 text-center w-12">Ord.</th>
                      <th className="py-2 px-3">Nome da Disciplina</th>
                      <th className="py-2 px-3 text-center">Nível</th>
                      <th className="py-2 px-3 text-center">Sem.</th>
                      <th className="py-2 px-3 text-center">Carga / Créd.</th>
                      <th className="py-2 px-3 text-center">Turma</th>
                      <th className="py-2 px-3">Correspondência no Plano</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {enrollmentSlip.enrolledSubjects.map((s, idx) => {
                      const matched = matchSlipEntryToCurriculum(s, curriculum);
                      const originLevel = matched ? Math.ceil(matched.semesterNumber / 2) : null;
                      const isBacklogMatch =
                        matched !== null && matched.semesterNumber < selectedSemesterNumber;
                      const isOtherLevelMatch =
                        matched !== null && matched.semesterNumber > selectedSemesterNumber;
                      const matchedSubj = subjects.find(
                        (sub) =>
                          sub.semesterNumber === selectedSemesterNumber &&
                          ((matched && sub.curriculumCourseId === matched.id) ||
                            (s.matchedCourseCode &&
                              sub.courseCode.toUpperCase() === s.matchedCourseCode.toUpperCase()) ||
                            normalizePortugueseText(sub.courseName) ===
                              normalizePortugueseText(s.courseName))
                      );
                      return (
                        <tr key={`${s.order}_${idx}`}>
                          <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-600">
                            {s.order}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            <p>{s.courseName}</p>
                            {matchedSubj && (
                              <LecturerContactInfo
                                lecturerName={matchedSubj.lecturerName}
                                lecturerCategory={matchedSubj.lecturerCategory}
                                lecturerContact={matchedSubj.lecturerContact}
                                compact
                                onAssignClick={() => onNavigate('subjects')}
                                className="mt-1"
                              />
                            )}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums">
                            {s.level ? `${s.level}º` : originLevel ? `${originLevel}º` : '—'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums">
                            {s.semesterInLevel ? `${s.semesterInLevel}º` : '—'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-600">
                            {matched ? `${matched.workloadHours}h · ${matched.credits}c` : '—'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono tabular-nums">
                            {s.turma || '1'}
                          </td>
                          <td className="py-2 px-3">
                            {matched ? (
                              isBacklogMatch ? (
                                <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-amber-100 text-amber-900 rounded">
                                  Em Atraso · {originLevel}º Nível ({matched.code})
                                </span>
                              ) : isOtherLevelMatch ? (
                                <span className="inline-block px-2 py-0.5 text-[11px] font-semibold bg-blue-100 text-blue-900 rounded">
                                  Multi-Nível · {originLevel}º Nível ({matched.code})
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-medium">
                                  Regular ({matched.code})
                                </span>
                              )
                            ) : s.matchedCourseCode ? (
                              <span className="text-slate-700 font-mono">
                                {s.matchedCourseCode}
                              </span>
                            ) : (
                              <span className="text-amber-700">Sem correspondência no plano</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Detalhes para o Pagamento das Propinas */}
          {enrollmentSlip.tuitionInstallments.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                Detalhes para o Pagamento das Propinas ({enrollmentSlip.tuitionInstallments.length})
              </h3>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2 px-3">Propina / Mês</th>
                      <th className="py-2 px-3 text-center">Entidade</th>
                      <th className="py-2 px-3 text-center">Referência</th>
                      <th className="py-2 px-3 text-right">Montante (MZN)</th>
                      <th className="py-2 px-3 text-center">Prazo Pagto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                    {enrollmentSlip.tuitionInstallments.map((t, idx) => (
                      <tr key={`${t.reference}_${idx}`}>
                        <td className="py-2 px-3 font-sans font-medium text-slate-900">
                          {t.label || `Prestação ${idx + 1}`}
                        </td>
                        <td className="py-2 px-3 text-center text-slate-800">{t.entity || '—'}</td>
                        <td className="py-2 px-3 text-center font-semibold text-blue-900">
                          {t.reference || '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-900">
                          {t.amount || '—'}
                        </td>
                        <td className="py-2 px-3 text-center text-slate-700">{t.dueDate || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Painel de Validação Documental (Secretaria Académica) */}
      {currentSem && isPending && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Validação do Semestre (Conferência Documental)
                </h2>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                  Os dois comprovativos obrigatórios foram recebidos. Confirme a validação para desbloquear automaticamente as cadeiras do {currentSem.semesterNumber}º semestre e gerar os horários de exames normais e de recorrência, ou rejeite caso existam inconsistências.
                </p>
              </div>
            </div>
          </div>

          {showRejectBox && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                Motivo da rejeição documental *
              </label>
              <input
                type="text"
                value={rejectionInput}
                onChange={(e) => setRejectionInput(e.target.value)}
                placeholder="Ex: Comprovativo de depósito ilegível ou referência divergente"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowRejectBox(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReject}
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg cursor-pointer"
                >
                  Confirmar Rejeição
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {!showRejectBox && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowRejectBox(true)}
                className="px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                Rejeitar Documentos
              </button>
            )}
            <button
              type="button"
              disabled={busy || (Boolean(enrollmentSlip) && !yearValidation.valid)}
              onClick={handleValidate}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Validar e Activar {currentSem.semesterNumber}º Semestre</span>
            </button>
          </div>
        </section>
      )}

      {/* Modal Obrigatório: Nova Inscrição — Carregar Ficheiro Oficial */}
      {showNewEnrollmentModal && currentSem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitEnrollment}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Nova Inscrição — Carregar Ficheiro Oficial
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Para activar a inscrição, é obrigatório carregar a Ficha de Inscrição oficial gerada pelo sistema da universidade e o comprovativo de depósito.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewEnrollmentModal(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Selecção do Semestre */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nível / Semestre a Inscrever *
                  </label>
                  <select
                    value={selectedSemesterNumber}
                    onChange={(e) => {
                      setNewEnrollError(null);
                      setSelectedSemesterNumber(Number(e.target.value));
                    }}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.semesterNumber}>
                        {Math.ceil(s.semesterNumber / 2)}º Nível · {s.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem. ({s.semesterNumber}º · {s.academicYear})
                        {s.status === 'validated' ? ' — Validado' : s.status === 'closed' ? ' — Encerrado' : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Período: {getSemesterPeriodLabel(selectedSemesterNumber)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ano Académico *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isValidated || isClosed}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="Ex: 2026"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg disabled:bg-slate-100"
                  />
                </div>
              </div>

              {(isValidated || isClosed) && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                  Este semestre já está {isValidated ? 'validado' : 'encerrado'}. Seleccione um semestre ainda não inscrito acima para activar uma nova inscrição.
                </div>
              )}

              {(newEnrollError || error) && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {newEnrollError || error}
                </div>
              )}

              {/* Passo 1: Ficha Oficial Obrigatória */}
              <div className={`border rounded-xl p-4 space-y-3 ${enrollmentProof ? 'border-emerald-300 bg-emerald-50/40' : 'border-amber-300 bg-amber-50/40'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      1. Ficha de Inscrição Oficial do Sistema da Universidade *
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Obrigatório (PDF, JPG ou PNG). O sistema valida o ano lectivo, as disciplinas (incluindo em atraso) e preserva o ficheiro.
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border shrink-0 ${enrollmentProof ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                    {enrollmentProof ? 'Carregado' : 'Obrigatório'}
                  </span>
                </div>

                {parsingSlip && (
                  <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-2 text-xs text-blue-900">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>A ler dados da Ficha de Inscrição oficial...</span>
                  </div>
                )}

                {enrollmentProof && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {enrollmentProof.fileName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {Math.round(enrollmentProof.fileSize / 1024)} KB · {enrollmentProof.referenceCode}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPreview('enrollment', enrollmentProof)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver</span>
                    </button>
                  </div>
                )}

                {enrollmentUploadError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-800 flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{enrollmentUploadError}</span>
                  </div>
                )}

                <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer transition-colors w-full sm:w-auto">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {enrollmentProof ? 'Substituir / Adicionar Ficheiro(s)' : 'Carregar Ficha(s) Oficial (PDF / JPG / PNG)'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    disabled={parsingSlip}
                    onChange={(e) => {
                      setNewEnrollError(null);
                      handleFileUpload('enrollment', e);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Passo 2: Comprovativo de Depósito / Pagamento Obrigatório */}
              <div className={`border rounded-xl p-4 space-y-3 ${paymentProof ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/60'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      2. Comprovativo de Depósito / Pagamento *
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Obrigatório para activar o semestre (PDF, JPG ou PNG).
                    </p>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border shrink-0 ${paymentProof ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-slate-200 text-slate-700 border-slate-300'}`}>
                    {paymentProof ? 'Carregado' : 'Obrigatório'}
                  </span>
                </div>

                {paymentProof && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-900 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">
                          {paymentProof.fileName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {Math.round(paymentProof.fileSize / 1024)} KB · {paymentProof.referenceCode}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPreview('payment', paymentProof)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline shrink-0 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver</span>
                    </button>
                  </div>
                )}

                {paymentUploadError && (
                  <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-800 flex items-start gap-2">
                    <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{paymentUploadError}</span>
                  </div>
                )}

                <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors w-full sm:w-auto">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {paymentProof ? 'Substituir / Adicionar Comprovativo(s)' : 'Carregar Comprovativo(s) de Depósito'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(e) => {
                      setNewEnrollError(null);
                      handleFileUpload('payment', e);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {enrollmentSlip && renderCorrespondenceCard(true)}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-slate-600">
                {!enrollmentProof || !paymentProof
                  ? 'Carregue ambos os ficheiros oficiais obrigatórios para habilitar a inscrição.'
                  : 'Documentos prontos. Submeta para activar o processo de inscrição.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewEnrollmentModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    parsingSlip ||
                    isValidated ||
                    isClosed ||
                    !enrollmentProof ||
                    !paymentProof
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>{busy ? 'A activar...' : 'Activar / Submeter Inscrição'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Pré-Visualização de Documento */}
      {previewModal && (
        <div className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">{previewModal.title}</h3>
                <p className="text-xs text-slate-500 font-mono truncate">
                  {previewModal.fileName}
                  {previewModal.referenceCode ? ` · Ref: ${previewModal.referenceCode}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewModal.kind === 'enrollment' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewModal(null);
                      setShowSlipModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Ver Dados Extraídos</span>
                  </button>
                )}
                {previewModal.dataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadStoredFile(
                        previewModal.dataUrl!,
                        previewModal.fileName,
                        previewModal.fileType
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewModal(null)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
            <div className="p-5 overflow-auto flex-1 bg-slate-100 flex items-center justify-center min-h-[360px]">
              <StoredDocumentViewer
                dataUrl={previewModal.dataUrl}
                fileName={previewModal.fileName}
                fileType={previewModal.fileType}
                referenceCode={previewModal.referenceCode}
                heightClass="h-[70vh]"
              />
            </div>
          </div>
        </div>
      )}

      <EnrollmentSlipModal
        isOpen={showSlipModal}
        onClose={() => setShowSlipModal(false)}
        slip={enrollmentSlip}
        profile={profile}
        semesterNumber={selectedSemesterNumber}
        academicYear={academicYear}
        plannedCourses={plannedCourses}
        onUploadClick={() => {
          setShowSlipModal(false);
          openNewEnrollmentFlow();
        }}
      />
    </div>
  );
}
