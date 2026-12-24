import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { ProofDocumentMeta } from '../types/academic';
import {
  buildImportProofMeta,
  isAllowedImportDocument,
  matchCourseToCurriculum,
  parseExamCalendarDocument,
} from '../utils/documentImport';
import { readFileAsDataUrl } from '../utils/fileStorage';

interface CalendarPreviewRow {
  rowId: string;
  selected: boolean;
  extractedCode: string;
  extractedName: string;
  extractedLevel: number | null;
  extractedSemesterNumber: number | null;
  matchedCourseId: string;
  examType: 'normal' | 'recurrence';
  examDate: string;
  examTime: string;
  examRoom: string;
  lecturerName: string;
  lecturerCategory: string;
  lecturerContact: string;
}

export function ExamCalendarImportModal({
  isOpen,
  onClose,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}) {
  const { curriculum, semesters, subjects, importExamCalendar, recordUploadedDocument } = useAcademic();

  const [proofMeta, setProofMeta] = useState<ProofDocumentMeta | null>(null);
  const [fileDataUrl, setFileDataUrl] = useState<string>('');
  const [detectedYear, setDetectedYear] = useState('');
  const [rows, setRows] = useState<CalendarPreviewRow[]>([]);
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
  const subjByCourseId = useMemo(
    () => new Map(subjects.map((s) => [s.curriculumCourseId, s])),
    [subjects]
  );

  if (!isOpen) return null;

  const resetState = () => {
    setProofMeta(null);
    setFileDataUrl('');
    setDetectedYear('');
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

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setError(null);

    if (!isAllowedImportDocument(file)) {
      setError('Formato inválido. Carregue o calendário em PDF, JPG, PNG, CSV ou TXT.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('O ficheiro excede o tamanho máximo de 10 MB.');
      return;
    }

    setParsing(true);
    try {
      const meta = buildImportProofMeta(file, 'CAL');
      const dataUrl = await readFileAsDataUrl(file);
      const parsed = await parseExamCalendarDocument(file, curriculum);

      if (!parsed.entries || parsed.entries.length === 0) {
        setError('Não foram encontradas datas de exames nem docentes neste documento.');
        setParsing(false);
        return;
      }

      const previewRows: CalendarPreviewRow[] = parsed.entries.map((entry, idx) => {
        const matched = matchCourseToCurriculum(
          {
            courseCode: entry.courseCode,
            courseName: entry.courseName,
            level: entry.level,
            semesterNumber: entry.semesterNumber,
          },
          curriculum
        );
        const existingSubj = matched ? subjByCourseId.get(matched.id) : undefined;
        const isClosed = matched
          ? semStatusByNumber.get(matched.semesterNumber) === 'closed'
          : false;

        return {
          rowId: `cal_${idx}_${Date.now()}`,
          selected: Boolean(matched) && !isClosed,
          extractedCode: entry.courseCode || '',
          extractedName: entry.courseName || 'Cadeira sem nome',
          extractedLevel: entry.level,
          extractedSemesterNumber: entry.semesterNumber,
          matchedCourseId: matched?.id || '',
          examType: entry.examType === 'recurrence' ? 'recurrence' : 'normal',
          examDate: entry.examDate || '',
          examTime: entry.examTime || '',
          examRoom: entry.examRoom || '',
          lecturerName: entry.lecturerName || existingSubj?.lecturerName || '',
          lecturerCategory: entry.lecturerCategory || existingSubj?.lecturerCategory || '',
          lecturerContact: entry.lecturerContact || existingSubj?.lecturerContact || '',
        };
      });

      setProofMeta(meta);
      setFileDataUrl(dataUrl);
      setDetectedYear(parsed.detectedAcademicYear || '');
      setRows(previewRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao ler o calendário de exames.');
    } finally {
      setParsing(false);
    }
  };

  const handleCourseOverride = (rowId: string, courseId: string) => {
    const course = curriculumById.get(courseId);
    const existingSubj = course ? subjByCourseId.get(course.id) : undefined;
    const isClosed = course ? semStatusByNumber.get(course.semesterNumber) === 'closed' : false;
    setRows((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              matchedCourseId: courseId,
              lecturerName: r.lecturerName || existingSubj?.lecturerName || '',
              lecturerContact: r.lecturerContact || existingSubj?.lecturerContact || '',
              selected: Boolean(course) && !isClosed,
            }
          : r
      )
    );
  };

  const updateRowField = <K extends keyof CalendarPreviewRow>(
    rowId: string,
    field: K,
    value: CalendarPreviewRow[K]
  ) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r)));
  };

  const readyRows = rows.filter((r) => {
    if (!r.selected || !r.matchedCourseId) return false;
    const course = curriculumById.get(r.matchedCourseId);
    if (!course) return false;
    return semStatusByNumber.get(course.semesterNumber) !== 'closed';
  });

  const handleConfirmImport = async () => {
    if (!proofMeta || readyRows.length === 0) return;
    setError(null);
    setSaving(true);
    try {
      const payloadEntries = readyRows
        .map((r) => {
          const course = curriculumById.get(r.matchedCourseId);
          if (!course) return null;
          return {
            curriculumCourse: course,
            examType: r.examType,
            examDate: r.examDate,
            examTime: r.examTime,
            examRoom: r.examRoom,
            lecturerName: r.lecturerName,
            lecturerCategory: r.lecturerCategory,
            lecturerContact: r.lecturerContact,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const res = await importExamCalendar({
        proofMeta,
        detectedAcademicYear: detectedYear,
        entries: payloadEntries,
      });

      const distinctSems = Array.from(
        new Set(payloadEntries.map((e) => e.curriculumCourse.semesterNumber))
      ).sort((a, b) => a - b);

      await recordUploadedDocument({
        category: 'exam_calendar',
        proofMeta,
        dataUrl: fileDataUrl,
        semesterNumber: distinctSems.length === 1 ? distinctSems[0] : 0,
        academicYear: detectedYear || '',
        summary: `${res.updatedCount} exame(s) importado(s) e ${res.lecturersUpdated} docente(s) afixado(s).`,
      });

      const msg = `Calendário preservado e importado: ${res.updatedCount} cadeira(s) actualizada(s) e ${res.lecturersUpdated} docente(s) afixado(s).`;
      resetState();
      onSuccess?.(msg);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar o calendário de exames.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center shrink-0">
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Importar Calendário de Exames e Afixar Docentes
              </h2>
              <p className="text-xs text-slate-500">
                Carregue o calendário oficial de exames (Normal e Recorrência) para alocar datas, salas e afixar os docentes por cadeira.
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
                Carregue primeiro o Plano Curricular do seu curso para permitir a alocação automática do calendário de exames e docentes às cadeiras.
              </span>
            </div>
          )}

          {/* Upload */}
          <label className="block border border-dashed border-slate-300 hover:border-blue-900/50 bg-slate-50/70 rounded-xl p-6 text-center cursor-pointer transition-colors">
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.csv,.txt"
              className="hidden"
              disabled={parsing || saving || curriculum.length === 0}
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                handleFileChange(f);
                e.target.value = '';
              }}
            />
            {parsing ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="w-6 h-6 text-blue-900 animate-spin" />
                <p className="text-sm font-medium text-slate-800">
                  A extrair datas de exames, salas e docentes atribuídos...
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <FileUp className="w-6 h-6 text-blue-900" />
                <p className="text-sm font-medium text-slate-800">
                  {proofMeta
                    ? `Ficheiro carregado: ${proofMeta.fileName} (clique para substituir)`
                    : 'Clique para seleccionar o Calendário de Exames (PDF, JPG, PNG, CSV ou TXT)'}
                </p>
                <p className="text-xs text-slate-500">
                  Máximo 10 MB · Pode rever ou completar o nome do docente atribuído antes de confirmar.
                </p>
              </div>
            )}
          </label>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
              {error}
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="font-medium text-slate-700">
                  {rows.length} exame(s) detectado(s) ·{' '}
                  <span className="text-emerald-700 font-semibold">
                    {readyRows.length} pronto(s) para importar
                  </span>
                  {detectedYear ? ` · Ano Lectivo: ${detectedYear}` : ''}
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3 text-center">Usar</th>
                      <th className="py-2.5 px-3">Cadeira no Calendário</th>
                      <th className="py-2.5 px-3">Cadeira do Plano (Nível · Sem.)</th>
                      <th className="py-2.5 px-3">Época</th>
                      <th className="py-2.5 px-3">Data / Hora</th>
                      <th className="py-2.5 px-3">Sala</th>
                      <th className="py-2.5 px-3">Docente e Contacto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rows.map((row) => {
                      const matchedCourse = curriculumById.get(row.matchedCourseId);
                      const isClosed = matchedCourse
                        ? semStatusByNumber.get(matchedCourse.semesterNumber) === 'closed'
                        : false;

                      return (
                        <tr key={row.rowId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={!matchedCourse || isClosed}
                              onChange={(e) =>
                                updateRowField(row.rowId, 'selected', e.target.checked)
                              }
                              className="rounded border-slate-300 text-blue-900 cursor-pointer"
                            />
                          </td>

                          <td className="py-2.5 px-3">
                            <p className="font-medium text-slate-900">{row.extractedName}</p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {row.extractedCode ? `${row.extractedCode} · ` : ''}
                              {row.extractedLevel ? `${row.extractedLevel}º Nível` : 'Nível n/d'}
                            </p>
                          </td>

                          <td className="py-2.5 px-3 min-w-[220px]">
                            <select
                              value={row.matchedCourseId}
                              onChange={(e) => handleCourseOverride(row.rowId, e.target.value)}
                              className={`w-full px-2 py-1.5 text-xs bg-white border rounded-lg ${
                                !matchedCourse
                                  ? 'border-amber-300 text-amber-900'
                                  : 'border-slate-200 text-slate-800'
                              }`}
                            >
                              <option value="">-- Seleccionar cadeira --</option>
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
                            {isClosed && (
                              <p className="text-[11px] text-red-700 mt-1">
                                Semestre encerrado (imutável)
                              </p>
                            )}
                          </td>

                          <td className="py-2.5 px-3">
                            <select
                              value={row.examType}
                              onChange={(e) =>
                                updateRowField(
                                  row.rowId,
                                  'examType',
                                  e.target.value === 'recurrence' ? 'recurrence' : 'normal'
                                )
                              }
                              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                            >
                              <option value="normal">Normal</option>
                              <option value="recurrence">Recorrência</option>
                            </select>
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="date"
                                value={row.examDate}
                                onChange={(e) =>
                                  updateRowField(row.rowId, 'examDate', e.target.value)
                                }
                                className="px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded-lg w-[124px]"
                              />
                              <input
                                type="time"
                                value={row.examTime}
                                onChange={(e) =>
                                  updateRowField(row.rowId, 'examTime', e.target.value)
                                }
                                className="px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded-lg w-[84px]"
                              />
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              value={row.examRoom}
                              onChange={(e) =>
                                updateRowField(row.rowId, 'examRoom', e.target.value)
                              }
                              placeholder="Sala"
                              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg w-28"
                            />
                          </td>

                          <td className="py-2.5 px-3 min-w-[220px] space-y-1.5">
                            <input
                              type="text"
                              value={row.lecturerName}
                              onChange={(e) =>
                                updateRowField(row.rowId, 'lecturerName', e.target.value)
                              }
                              placeholder="Nome do docente atribuído"
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
                            />
                            <input
                              type="text"
                              value={row.lecturerContact}
                              onChange={(e) =>
                                updateRowField(row.rowId, 'lecturerContact', e.target.value)
                              }
                              placeholder="Contacto (Tel. ou E-mail)"
                              className="w-full px-2.5 py-1 text-[11px] font-mono bg-white border border-slate-200 rounded-lg text-slate-800"
                            />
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
            Ao confirmar, as datas de exame e os docentes atribuídos ficam imediatamente afixados no calendário e nas cadeiras.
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
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {saving
                  ? 'A importar calendário...'
                  : `Confirmar e Afixar Docentes (${readyRows.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
