import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  Loader2,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { ProofDocumentMeta, SubjectResult } from '../types/academic';
import {
  buildImportProofMeta,
  isAllowedImportDocument,
  matchCourseToCurriculum,
  parseGradeStatementDocument,
  resolveDeclaredGrades,
} from '../utils/documentImport';
import { readFileAsDataUrl } from '../utils/fileStorage';

interface GradePreviewRow {
  rowId: string;
  selected: boolean;
  extractedCode: string;
  extractedName: string;
  extractedLevel: number | null;
  extractedSemesterNumber: number | null;
  academicYear: string;
  matchedCourseId: string;
  frequencyGrade: number | null;
  normalExamGrade: number | null;
  recurrenceExamGrade: number | null;
  examGrade: number | null;
  finalGrade: number | null;
  result: SubjectResult;
}

function fmtGrade(v: number | null): string {
  if (v === null || Number.isNaN(v)) return '—';
  return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2)));
}

export function GradeDeclarationImportModal({
  isOpen,
  onClose,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}) {
  const {
    curriculum,
    semesters,
    selectedSemesterNumber,
    importGradesFromDeclaration,
    recordUploadedDocument,
  } = useAcademic();

  const [proofMeta, setProofMeta] = useState<ProofDocumentMeta | null>(null);
  const [fileDataUrl, setFileDataUrl] = useState<string>('');
  const [detectedYear, setDetectedYear] = useState('');
  const [loadedDocs, setLoadedDocs] = useState<
    Array<{ meta: ProofDocumentMeta; dataUrl: string; year: string; fileName: string }>
  >([]);
  const [rows, setRows] = useState<GradePreviewRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const curriculumById = useMemo(
    () => new Map(curriculum.map((c) => [c.id, c])),
    [curriculum]
  );
  const semStatusByNumber = useMemo(
    () => new Map(semesters.map((s) => [s.semesterNumber, s.status])),
    [semesters]
  );

  const readyRows = useMemo(() => {
    return rows.filter((r) => {
      if (!r.selected || !r.matchedCourseId) return false;
      const course = curriculumById.get(r.matchedCourseId);
      if (!course) return false;
      return semStatusByNumber.get(course.semesterNumber) !== 'closed';
    });
  }, [rows, curriculumById, semStatusByNumber]);

  const targetSemestersSummary = useMemo(() => {
    const nums = new Set<number>();
    for (const r of readyRows) {
      const c = curriculumById.get(r.matchedCourseId);
      if (c) nums.add(c.semesterNumber);
    }
    return Array.from(nums)
      .sort((a, b) => a - b)
      .map((n) => `${Math.ceil(n / 2)}º Nível · ${n % 2 === 1 ? '1º' : '2º'} Sem.`);
  }, [readyRows, curriculumById]);

  if (!isOpen) return null;

  const resetState = () => {
    setProofMeta(null);
    setFileDataUrl('');
    setDetectedYear('');
    setLoadedDocs([]);
    setRows([]);
    setParsing(false);
    setSaving(false);
    setError(null);
  };

  const handleClose = () => {
    if (parsing || saving) return;
    resetState();
    onClose();
  };

  const handleFilesChange = async (files: File[]) => {
    if (!files || files.length === 0) return;
    setError(null);

    const validFiles: File[] = [];
    for (const file of files) {
      if (!isAllowedImportDocument(file)) {
        setError(`Formato inválido em "${file.name}". Carregue ficheiros PDF, JPG, PNG, CSV ou TXT.`);
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError(`O ficheiro "${file.name}" excede o tamanho máximo de 10 MB.`);
        return;
      }
      validFiles.push(file);
    }

    setParsing(true);
    try {
      const allDocs: Array<{ meta: ProofDocumentMeta; dataUrl: string; year: string; fileName: string }> = [];
      const combinedEntries: Array<{
        entry: ReturnType<typeof resolveDeclaredGrades> & {
          courseCode?: string;
          courseName?: string;
          level: number | null;
          semesterNumber: number | null;
          academicYear?: string;
        };
        detectedYear: string;
      }> = [];

      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        const meta = buildImportProofMeta(file, 'DECL');
        const dataUrl = await readFileAsDataUrl(file);
        const parsed = await parseGradeStatementDocument(file, curriculum);
        const docYear = parsed.detectedAcademicYear || '';

        allDocs.push({
          meta,
          dataUrl,
          year: docYear,
          fileName: file.name,
        });

        if (parsed.entries && parsed.entries.length > 0) {
          for (const rawEntry of parsed.entries) {
            const resolved = resolveDeclaredGrades(rawEntry);
            combinedEntries.push({
              entry: {
                ...resolved,
                courseCode: rawEntry.courseCode,
                courseName: rawEntry.courseName,
                level: rawEntry.level,
                semesterNumber: rawEntry.semesterNumber,
                academicYear: rawEntry.academicYear || docYear,
              },
              detectedYear: docYear,
            });
          }
        }
      }

      if (combinedEntries.length === 0) {
        setError('Não foram encontradas disciplinas nem notas legíveis nos documentos carregados.');
        setParsing(false);
        return;
      }

      const enrolledCoursesFirst = [
        ...curriculum.filter((c) => c.semesterNumber === selectedSemesterNumber),
        ...curriculum.filter((c) => c.semesterNumber !== selectedSemesterNumber),
      ];

      // Deduplicate by course code/name while preferring entries with final grades
      const seenCourses = new Map<string, typeof combinedEntries[0]>();
      for (const item of combinedEntries) {
        const key = (item.entry.courseCode || item.entry.courseName || '').trim().toUpperCase();
        if (!seenCourses.has(key) || item.entry.finalGrade !== null) {
          seenCourses.set(key, item);
        }
      }

      const uniqueEntries = Array.from(seenCourses.values());

      const previewRows: GradePreviewRow[] = uniqueEntries.map((item, idx) => {
        const entry = item.entry;
        const matched = matchCourseToCurriculum(
          {
            courseCode: entry.courseCode,
            courseName: entry.courseName || '',
            level: entry.level,
            semesterNumber: entry.semesterNumber ?? selectedSemesterNumber,
          },
          enrolledCoursesFirst
        );
        const isClosed = matched
          ? semStatusByNumber.get(matched.semesterNumber) === 'closed'
          : false;

        return {
          rowId: `decl_${idx}_${Date.now()}`,
          selected: Boolean(matched) && !isClosed,
          extractedCode: entry.courseCode || '',
          extractedName: entry.courseName || 'Disciplina sem nome',
          extractedLevel: entry.level,
          extractedSemesterNumber: entry.semesterNumber,
          academicYear: entry.academicYear || item.detectedYear || '',
          matchedCourseId: matched?.id || '',
          frequencyGrade: entry.frequencyGrade,
          normalExamGrade: entry.normalExamGrade,
          recurrenceExamGrade: entry.recurrenceExamGrade,
          examGrade: entry.examGrade,
          finalGrade: entry.finalGrade,
          result: entry.result,
        };
      });

      setLoadedDocs(allDocs);
      if (allDocs[0]) {
        setProofMeta(allDocs[0].meta);
        setFileDataUrl(allDocs[0].dataUrl);
        setDetectedYear(allDocs[0].year);
      }
      setRows(previewRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler as declarações de notas.');
    } finally {
      setParsing(false);
    }
  };

  const handleCourseOverride = (rowId: string, courseId: string) => {
    const course = curriculumById.get(courseId);
    const isClosed = course ? semStatusByNumber.get(course.semesterNumber) === 'closed' : false;
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              matchedCourseId: courseId,
              selected: Boolean(course) && !isClosed,
            }
          : r
      )
    );
  };

  const handleConfirmAllocation = async () => {
    if (!proofMeta || (readyRows.length === 0 && loadedDocs.length === 0)) return;
    setError(null);
    setSaving(true);
    try {
      const payloadEntries = readyRows
        .map((r) => {
          const course = curriculumById.get(r.matchedCourseId);
          if (!course) return null;
          return {
            curriculumCourse: course,
            academicYear: r.academicYear,
            frequencyGrade: r.frequencyGrade,
            normalExamGrade: r.normalExamGrade,
            recurrenceExamGrade: r.recurrenceExamGrade,
            examGrade: r.examGrade,
            finalGrade: r.finalGrade,
            result: r.result,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      let updatedCount = 0;
      let touchedSemesters: number[] = [];
      let skippedClosedCount = 0;

      if (payloadEntries.length > 0) {
        const res = await importGradesFromDeclaration({
          proofMeta,
          detectedAcademicYear: detectedYear,
          entries: payloadEntries,
        });
        updatedCount = res.updatedCount;
        touchedSemesters = res.touchedSemesters;
        skippedClosedCount = res.skippedClosedCount;
      }

      // Archive every uploaded declaration file permanently
      for (const docItem of loadedDocs) {
        const distinctSems = Array.from(
          new Set(payloadEntries.map((e) => e.curriculumCourse.semesterNumber))
        ).sort((a, b) => a - b);
        const primarySem = distinctSems.length === 1 ? distinctSems[0] : 0;

        await recordUploadedDocument({
          category: 'grade_declaration',
          proofMeta: docItem.meta,
          dataUrl: docItem.dataUrl,
          semesterNumber: primarySem,
          academicYear: docItem.year || detectedYear || '',
          summary: `Declaração de Notas arquivada (${docItem.fileName}) · ${readyRows.length} cadeira(s) processada(s).`,
        }).catch((err) => console.warn('Erro ao registar documento:', err));
      }

      const semMsg =
        touchedSemesters.length > 0
          ? ` e ${touchedSemesters.length} semestre(s) activado(s) (${touchedSemesters
              .map((n) => `${Math.ceil(n / 2)}º Nível · ${n % 2 === 1 ? '1º' : '2º'} Sem.`)
              .join(', ')})`
          : '';

      const msg = `${loadedDocs.length} declaração(ões) de notas arquivada(s) permanentemente: ${updatedCount} cadeira(s) actualizada(s)${semMsg}${
        skippedClosedCount > 0
          ? ` (${skippedClosedCount} cadeira(s) de semestres já encerrados preservadas em arquivo)`
          : ''
      }. Todos os módulos do percurso académico foram sincronizados.`;
      resetState();
      onSuccess?.(msg);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar notas importadas.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Importar Declaração de Notas (Sistema Universitário)
              </h2>
              <p className="text-xs text-slate-500">
                Extrai as classificações do documento e aloca automaticamente por Nível, Semestre e Cadeira para garantir conformidade.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={parsing || saving}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {curriculum.length === 0 && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                O seu Plano Curricular ainda não tem cadeiras registadas. Carregue o plano curricular primeiro para permitir a correspondência automática por nível e semestre.
              </span>
            </div>
          )}

          {/* Zona de Upload */}
          <label className="block border border-dashed border-slate-300 hover:border-blue-900/50 bg-slate-50/70 rounded-xl p-6 text-center cursor-pointer transition-colors">
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.csv,.txt"
              className="hidden"
              disabled={parsing || saving || curriculum.length === 0}
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                handleFilesChange(files);
                e.target.value = '';
              }}
            />
            {parsing ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="w-6 h-6 text-blue-900 animate-spin" />
                <p className="text-sm font-medium text-slate-800">
                  A analisar declarações de notas e verificar conformidade...
                </p>
                <p className="text-xs text-slate-500">
                  A identificar disciplinas, níveis, semestres e notas (Frequência, Normal, Recorrência, Final).
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <FileUp className="w-6 h-6 text-blue-900" />
                <p className="text-sm font-medium text-slate-800">
                  {loadedDocs.length > 0
                    ? `${loadedDocs.length} declaração(ões) carregada(s): ${loadedDocs
                        .map((d) => d.fileName)
                        .slice(0, 3)
                        .join(', ')}${loadedDocs.length > 3 ? ` (+${loadedDocs.length - 3})` : ''} (clique para substituir ou adicionar)`
                    : 'Clique para seleccionar uma ou várias Declarações de Notas (PDF, JPG, PNG, CSV ou TXT)'}
                </p>
                <p className="text-xs text-slate-500">
                  Permite carregar vários ficheiros em simultâneo · Máximo 10 MB por ficheiro.
                </p>
              </div>
            )}
          </label>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
              {error}
            </div>
          )}

          {/* Pré-visualização de Alocação */}
          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="font-medium text-slate-700">
                  {rows.length} disciplina(s) extraída(s) ·{' '}
                  <span className="text-emerald-700 font-semibold">
                    {readyRows.length} pronta(s) para aplicar
                  </span>
                  {detectedYear ? ` · Ano Lectivo detectado: ${detectedYear}` : ''}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRows((prev) => {
                      const allSelected = prev.every((r) => !r.matchedCourseId || r.selected);
                      return prev.map((r) => {
                        const c = curriculumById.get(r.matchedCourseId);
                        const closed = c ? semStatusByNumber.get(c.semesterNumber) === 'closed' : false;
                        return r.matchedCourseId && !closed
                          ? { ...r, selected: !allSelected }
                          : r;
                      });
                    })
                  }
                  className="text-blue-900 font-medium hover:underline cursor-pointer"
                >
                  Alternar selecção válida
                </button>
              </div>

              {targetSemestersSummary.length > 0 && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <p>
                    <strong>Semestre(s) a activar como inscrito(s):</strong>{' '}
                    {targetSemestersSummary.join(' · ')}. Ao confirmar, todas as notas e dados são aplicados imediatamente na Caderneta, Pauta Oficial, Cadeiras Já Feitas, Histórico e Painel Geral.
                  </p>
                </div>
              )}

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3 text-center">Alocar</th>
                      <th className="py-2.5 px-3">Disciplina na Declaração</th>
                      <th className="py-2.5 px-3">Correspondência (Nível · Semestre)</th>
                      <th className="py-2.5 px-2.5 text-center">Freq.</th>
                      <th className="py-2.5 px-2.5 text-center">Normal</th>
                      <th className="py-2.5 px-2.5 text-center">Recor.</th>
                      <th className="py-2.5 px-2.5 text-center">Final</th>
                      <th className="py-2.5 px-3">Resultado / Conformidade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((row) => {
                      const matchedCourse = curriculumById.get(row.matchedCourseId);
                      const isClosed = matchedCourse
                        ? semStatusByNumber.get(matchedCourse.semesterNumber) === 'closed'
                        : false;
                      const matchedLevel = matchedCourse
                        ? Math.ceil(matchedCourse.semesterNumber / 2)
                        : null;
                      const levelMismatch =
                        matchedLevel !== null &&
                        row.extractedLevel !== null &&
                        row.extractedLevel !== matchedLevel;

                      return (
                        <tr key={row.rowId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={!matchedCourse || isClosed}
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.rowId === row.rowId
                                      ? { ...r, selected: e.target.checked }
                                      : r
                                  )
                                )
                              }
                              className="rounded border-slate-300 text-blue-900 cursor-pointer"
                            />
                          </td>

                          <td className="py-2.5 px-3">
                            <p className="font-medium text-slate-900">{row.extractedName}</p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {row.extractedCode ? `${row.extractedCode} · ` : ''}
                              {row.extractedLevel ? `${row.extractedLevel}º Nível` : 'Nível n/d'}
                              {row.extractedSemesterNumber
                                ? ` · ${row.extractedSemesterNumber}º Sem.`
                                : ''}
                            </p>
                          </td>

                          <td className="py-2.5 px-3 min-w-[230px]">
                            <select
                              value={row.matchedCourseId}
                              onChange={(e) => handleCourseOverride(row.rowId, e.target.value)}
                              className={`w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg ${
                                !matchedCourse
                                  ? 'border-amber-300 text-amber-900'
                                  : 'border-slate-200 text-slate-800'
                              }`}
                            >
                              <option value="">-- Seleccionar cadeira do plano --</option>
                              {curriculum.map((c) => {
                                const lvl = Math.ceil(c.semesterNumber / 2);
                                const sInL = c.semesterNumber % 2 === 1 ? 1 : 2;
                                return (
                                  <option key={c.id} value={c.id}>
                                    {lvl}º Nível · {sInL}º Sem ({c.semesterNumber}º) — {c.name}
                                  </option>
                                );
                              })}
                            </select>
                          </td>

                          <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-800">
                            {fmtGrade(row.frequencyGrade)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-800">
                            {fmtGrade(row.normalExamGrade)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-800">
                            {fmtGrade(row.recurrenceExamGrade)}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono tabular-nums font-semibold text-slate-900">
                            {row.finalGrade !== null && !Number.isNaN(row.finalGrade)
                              ? String(Math.round(row.finalGrade))
                              : '—'}
                          </td>

                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-slate-900">{row.result}</p>
                            {!matchedCourse ? (
                              <p className="text-[11px] text-amber-700">
                                Sem correspondência automática
                              </p>
                            ) : isClosed ? (
                              <p className="text-[11px] text-red-700">
                                Semestre encerrado (imutável)
                              </p>
                            ) : levelMismatch ? (
                              <p className="text-[11px] text-amber-700">
                                Nível divergente (Doc: {row.extractedLevel}º vs Plano: {matchedLevel}º)
                              </p>
                            ) : (
                              <p className="text-[11px] text-emerald-700">
                                Conforme · {matchedLevel}º Nível · {matchedCourse.semesterNumber}º Sem.
                              </p>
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
        </div>

        {/* Rodapé */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Os semestres não iniciados das cadeiras alocadas serão validados automaticamente com referência da declaração oficial.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={parsing || saving}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={parsing || saving || readyRows.length === 0}
              onClick={handleConfirmAllocation}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {saving
                  ? 'A alocar notas...'
                  : `Confirmar Alocação (${readyRows.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
