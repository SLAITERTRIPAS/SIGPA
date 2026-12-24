import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderArchive,
  Loader2,
  Lock,
  Receipt,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { UploadedDocumentCategory, UploadedDocumentRecord } from '../types/academic';
import {
  downloadStoredFile,
  loadArchivedFileLocally,
  loadProofBlobLocally,
  readFileAsDataUrl,
  saveProofBlobLocally,
} from '../utils/fileStorage';
import { normalizeProofMimeType } from '../utils/academicEngine';
import { StoredDocumentViewer } from './StoredDocumentViewer';

const CATEGORY_LABELS: Record<UploadedDocumentCategory, string> = {
  grade_declaration: 'Declaração de Notas',
  enrollment_slip: 'Ficha de Inscrição',
  payment_proof: 'Comprovativo de Pagamento',
  exam_calendar: 'Calendário de Exames',
  curriculum_plan: 'Plano Curricular',
  other: 'Outro Documento',
};

const CATEGORY_BADGE_CLASSES: Record<UploadedDocumentCategory, string> = {
  grade_declaration: 'bg-blue-50 text-blue-900 border-blue-200',
  enrollment_slip: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  payment_proof: 'bg-amber-50 text-amber-900 border-amber-200',
  exam_calendar: 'bg-slate-100 text-slate-800 border-slate-200',
  curriculum_plan: 'bg-slate-100 text-slate-800 border-slate-200',
  other: 'bg-slate-100 text-slate-700 border-slate-200',
};

function CategoryIcon({ category }: { category: UploadedDocumentCategory }) {
  switch (category) {
    case 'grade_declaration':
      return <FileSpreadsheet className="w-4 h-4 text-blue-900 shrink-0" />;
    case 'enrollment_slip':
      return <FileCheck2 className="w-4 h-4 text-emerald-800 shrink-0" />;
    case 'payment_proof':
      return <Receipt className="w-4 h-4 text-amber-800 shrink-0" />;
    case 'exam_calendar':
      return <Calendar className="w-4 h-4 text-slate-700 shrink-0" />;
    default:
      return <FileText className="w-4 h-4 text-slate-600 shrink-0" />;
  }
}

function formatSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface PreviewState {
  record: UploadedDocumentRecord;
  dataUrl: string | null;
}

export function DocumentArchivePanel({
  defaultCategory = 'all',
  onUploadDeclarationClick,
  compact = false,
}: {
  defaultCategory?: 'all' | UploadedDocumentCategory;
  onUploadDeclarationClick?: () => void;
  compact?: boolean;
}) {
  const { user, semesters, uploadedDocuments, recordUploadedDocument } = useAcademic();

  const [categoryFilter, setCategoryFilter] = useState<'all' | UploadedDocumentCategory>(
    defaultCategory
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  // Estados do Modal de Carregamento em Lote / Histórico
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchCategory, setBatchCategory] = useState<'auto' | UploadedDocumentCategory>('auto');
  const [batchSemester, setBatchSemester] = useState<number>(0);
  const [batchAcademicYear, setBatchAcademicYear] = useState<string>('');
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchSuccessMsg, setBatchSuccessMsg] = useState<string | null>(null);
  const [batchErrorMsg, setBatchErrorMsg] = useState<string | null>(null);

  // Merge preserved archive records with any legacy semester proof metadata not yet in uploadedDocuments
  const combinedRecords = useMemo<UploadedDocumentRecord[]>(() => {
    const existingKeys = new Set(
      uploadedDocuments.map((d) => `${d.category}|${d.referenceCode}|${d.fileName}`)
    );
    const legacy: UploadedDocumentRecord[] = [];
    if (user) {
      for (const sem of semesters) {
        if (sem.enrollmentProof) {
          const sig = `enrollment_slip|${sem.enrollmentProof.referenceCode}|${sem.enrollmentProof.fileName}`;
          if (!existingKeys.has(sig)) {
            legacy.push({
              id: `legacy_${sem.id}_enrollment`,
              uid: user.uid,
              category: 'enrollment_slip',
              fileName: sem.enrollmentProof.fileName,
              fileType: sem.enrollmentProof.fileType,
              fileSize: sem.enrollmentProof.fileSize,
              referenceCode: sem.enrollmentProof.referenceCode,
              semesterNumber: sem.semesterNumber,
              academicYear: sem.academicYear,
              localStorageKey: `${user.uid}_${sem.id}_enrollment`,
              summary: `Ficha de Inscrição (${sem.semesterNumber}º Sem. · registo anterior)`,
              uploadedAt: sem.enrollmentProof.uploadedAt,
            });
          }
        }
        if (sem.paymentProof) {
          const sig = `payment_proof|${sem.paymentProof.referenceCode}|${sem.paymentProof.fileName}`;
          if (!existingKeys.has(sig)) {
            legacy.push({
              id: `legacy_${sem.id}_payment`,
              uid: user.uid,
              category: 'payment_proof',
              fileName: sem.paymentProof.fileName,
              fileType: sem.paymentProof.fileType,
              fileSize: sem.paymentProof.fileSize,
              referenceCode: sem.paymentProof.referenceCode,
              semesterNumber: sem.semesterNumber,
              academicYear: sem.academicYear,
              localStorageKey: `${user.uid}_${sem.id}_payment`,
              summary: `Comprovativo de pagamento (${sem.semesterNumber}º Sem. · registo anterior)`,
              uploadedAt: sem.paymentProof.uploadedAt,
            });
          }
        }
        if (sem.officialImportProof) {
          const isCal = (sem.officialImportProof.referenceCode || '').startsWith('CAL');
          const cat: UploadedDocumentCategory = isCal ? 'exam_calendar' : 'grade_declaration';
          const sig = `${cat}|${sem.officialImportProof.referenceCode}|${sem.officialImportProof.fileName}`;
          if (!existingKeys.has(sig)) {
            legacy.push({
              id: `legacy_${sem.id}_official`,
              uid: user.uid,
              category: cat,
              fileName: sem.officialImportProof.fileName,
              fileType: sem.officialImportProof.fileType,
              fileSize: sem.officialImportProof.fileSize,
              referenceCode: sem.officialImportProof.referenceCode,
              semesterNumber: sem.semesterNumber,
              academicYear: sem.academicYear,
              localStorageKey: `${user.uid}_${sem.id}_official`,
              summary: isCal
                ? `Calendário importado (${sem.semesterNumber}º Sem. · registo anterior)`
                : `Declaração de Notas importada (${sem.semesterNumber}º Sem. · registo anterior)`,
              uploadedAt: sem.officialImportProof.uploadedAt,
            });
          }
        }
      }
    }

    return [...uploadedDocuments, ...legacy].sort((a, b) =>
      (b.uploadedAt || '').localeCompare(a.uploadedAt || '')
    );
  }, [uploadedDocuments, semesters, user]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return combinedRecords.filter((docItem) => {
      if (categoryFilter !== 'all' && docItem.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        docItem.fileName.toLowerCase().includes(q) ||
        docItem.referenceCode.toLowerCase().includes(q) ||
        docItem.summary.toLowerCase().includes(q) ||
        docItem.academicYear.toLowerCase().includes(q)
      );
    });
  }, [combinedRecords, categoryFilter, searchTerm]);

  const declarationCount = combinedRecords.filter(
    (d) => d.category === 'grade_declaration'
  ).length;

  const resolveBlob = async (rec: UploadedDocumentRecord): Promise<string | null> => {
    const direct = await loadArchivedFileLocally(rec.localStorageKey);
    if (direct?.dataUrl) return direct.dataUrl;
    // Fallback to legacy proof keys if applicable
    if (user && rec.semesterNumber > 0) {
      if (rec.category === 'enrollment_slip') {
        const legacy = await loadProofBlobLocally(`${user.uid}_sem_${rec.semesterNumber}_enrollment`);
        if (legacy?.dataUrl && legacy.fileName === rec.fileName) return legacy.dataUrl;
      }
      if (rec.category === 'payment_proof') {
        const legacy = await loadProofBlobLocally(`${user.uid}_sem_${rec.semesterNumber}_payment`);
        if (legacy?.dataUrl && legacy.fileName === rec.fileName) return legacy.dataUrl;
      }
    }
    return null;
  };

  const handlePreview = async (rec: UploadedDocumentRecord) => {
    setLoadingId(rec.id);
    try {
      const dataUrl = await resolveBlob(rec);
      setPreview({ record: rec, dataUrl });
    } finally {
      setLoadingId(null);
    }
  };

  const handleDownload = async (rec: UploadedDocumentRecord) => {
    setLoadingId(rec.id);
    try {
      const dataUrl = await resolveBlob(rec);
      if (dataUrl) {
        downloadStoredFile(dataUrl, rec.fileName);
      } else {
        setPreview({ record: rec, dataUrl: null });
      }
    } finally {
      setLoadingId(null);
    }
  };

  const handleProcessBatchUpload = async () => {
    if (batchFiles.length === 0 || !user) return;
    setBatchBusy(true);
    setBatchProgress({ current: 0, total: batchFiles.length });
    setBatchErrorMsg(null);
    setBatchSuccessMsg(null);

    let count = 0;
    for (let i = 0; i < batchFiles.length; i++) {
      const file = batchFiles[i];
      setBatchProgress({ current: i + 1, total: batchFiles.length });
      try {
        const dataUrl = await readFileAsDataUrl(file);
        let category: UploadedDocumentCategory = 'other';
        if (batchCategory !== 'auto') {
          category = batchCategory;
        } else {
          const lower = file.name.toLowerCase();
          if (
            lower.includes('declar') ||
            lower.includes('nota') ||
            file.name.endsWith('.csv') ||
            file.name.endsWith('.txt')
          ) {
            category = 'grade_declaration';
          } else if (
            lower.includes('insc') ||
            lower.includes('matric') ||
            lower.includes('talao') ||
            lower.includes('ficha')
          ) {
            category = 'enrollment_slip';
          } else if (
            lower.includes('pag') ||
            lower.includes('dep') ||
            lower.includes('recib') ||
            lower.includes('banc')
          ) {
            category = 'payment_proof';
          } else if (lower.includes('calen') || lower.includes('horar') || lower.includes('exame')) {
            category = 'exam_calendar';
          }
        }

        const mimeType = normalizeProofMimeType(file);
        const refCode = `HIST-${category.slice(0, 3).toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${i + 1}`;
        const semNum = batchSemester > 0 ? batchSemester : 0;
        const year = batchAcademicYear.trim() || '2026';

        const meta = {
          fileName: file.name.slice(0, 180),
          fileType: mimeType,
          fileSize: file.size,
          referenceCode: refCode,
          uploadedAt: new Date().toISOString(),
        };

        const targetSem = semesters.find((s) => s.semesterNumber === semNum);
        const semId = targetSem ? targetSem.id : `sem_${semNum || 'gen'}`;
        await saveProofBlobLocally(`${user.uid}_${semId}_${category}_${i}`, file.name, mimeType, dataUrl);

        await recordUploadedDocument({
          category,
          proofMeta: meta,
          dataUrl,
          semesterNumber: semNum,
          academicYear: year,
          summary: `Ficheiro histórico arquivado em lote (${file.name} · ${CATEGORY_LABELS[category]}).`,
        });
        count++;
      } catch (err) {
        console.warn('Erro ao processar ficheiro em lote:', err);
      }
    }

    setBatchBusy(false);
    setBatchProgress(null);
    setBatchFiles([]);
    setBatchSuccessMsg(`${count} ficheiro(s) histórico(s) preservado(s) com sucesso no arquivo permanente!`);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-blue-900 flex items-center justify-center shrink-0">
            <FolderArchive className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Arquivo de Documentos Oficiais Preservados
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Todos os ficheiros carregados são preservados sem substituição para consulta e conferência da realidade académica.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
            <Lock className="w-3 h-3" />
            <span>{combinedRecords.length} ficheiro(s) preservado(s)</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setBatchFiles([]);
              setBatchSuccessMsg(null);
              setBatchErrorMsg(null);
              setShowBatchModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Carregar Vários Ficheiros</span>
          </button>
          {onUploadDeclarationClick && (
            <button
              type="button"
              onClick={onUploadDeclarationClick}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Carregar Declaração
            </button>
          )}
        </div>
      </div>

      {/* Filtros */}
      <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {(
            [
              ['all', `Todos (${combinedRecords.length})`],
              ['grade_declaration', `Declarações (${declarationCount})`],
              ['enrollment_slip', 'Inscrições'],
              ['payment_proof', 'Pagamentos'],
              ['exam_calendar', 'Calendários'],
            ] as Array<['all' | UploadedDocumentCategory, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCategoryFilter(key)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar por nome, código ou ano..."
            className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg w-full md:w-64"
          />
        </div>
      </div>

      {filteredRecords.length === 0 ? (
        <div className={`${compact ? 'p-8' : 'p-12'} text-center space-y-2.5`}>
          <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-800">
            {combinedRecords.length === 0
              ? 'Ainda não existem ficheiros arquivados'
              : 'Nenhum ficheiro encontrado para o filtro seleccionado'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {combinedRecords.length === 0
              ? 'Assim que carregar uma Declaração de Notas, Ficha de Inscrição, Comprovativo de Pagamento ou Calendário de Exames, o ficheiro original fica preservado aqui permanentemente.'
              : 'Altere o filtro de categoria ou limpe a pesquisa para ver todos os documentos preservados.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {filteredRecords.map((rec) => {
            const semLabel =
              rec.semesterNumber > 0
                ? `${Math.ceil(rec.semesterNumber / 2)}º Nível · ${
                    rec.semesterNumber % 2 === 1 ? '1º' : '2º'
                  } Sem. (${rec.semesterNumber}º)`
                : 'Vários / Geral';
            return (
              <div
                key={rec.id}
                className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                    <CategoryIcon category={rec.category} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate max-w-md">
                        {rec.fileName}
                      </p>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium border rounded ${
                          CATEGORY_BADGE_CLASSES[rec.category]
                        }`}
                      >
                        {CATEGORY_LABELS[rec.category]}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-500 tabular-nums">
                      Ref: {rec.referenceCode} · {semLabel}
                      {rec.academicYear ? ` · Ano ${rec.academicYear}` : ''} · {formatSize(rec.fileSize)} ·{' '}
                      {formatDateTime(rec.uploadedAt)}
                    </p>
                    {rec.summary && (
                      <p className="text-xs text-slate-600">{rec.summary}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={loadingId === rec.id}
                    onClick={() => handlePreview(rec)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 hover:bg-blue-100 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Consultar</span>
                  </button>
                  <button
                    type="button"
                    disabled={loadingId === rec.id}
                    onClick={() => handleDownload(rec)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Carregamento em Lote — Arquivo Histórico */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Carregamento de Múltiplos Ficheiros — Arquivo Histórico
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permite carregar várias Fichas de Inscrição, Comprovativos de Pagamento e Declarações de Notas de uma só vez.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (batchBusy) return;
                  setShowBatchModal(false);
                }}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Categoria dos Ficheiros
                  </label>
                  <select
                    value={batchCategory}
                    disabled={batchBusy}
                    onChange={(e) => setBatchCategory(e.target.value as typeof batchCategory)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value="auto">Detecção Automática pelo nome do ficheiro</option>
                    <option value="enrollment_slip">Fichas de Inscrição Semestral</option>
                    <option value="payment_proof">Comprovativos de Pagamento / Depósito</option>
                    <option value="grade_declaration">Declarações Oficiais de Notas</option>
                    <option value="exam_calendar">Calendários de Exames</option>
                    <option value="other">Outros Documentos Oficiais</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Semestre Associado
                  </label>
                  <select
                    value={batchSemester}
                    disabled={batchBusy}
                    onChange={(e) => setBatchSemester(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    <option value={0}>Todos / Multi-semestre (Geral)</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.semesterNumber}>
                        {Math.ceil(s.semesterNumber / 2)}º Nível · {s.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem. ({s.semesterNumber}º · {s.status === 'closed' ? 'Concluído' : s.status})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Zona de Drop / Selecção com multiple */}
              <label className="block border border-dashed border-slate-300 hover:border-blue-900/50 bg-slate-50/70 rounded-xl p-6 text-center cursor-pointer transition-colors">
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.csv,.txt,application/pdf,image/jpeg,image/png"
                  disabled={batchBusy}
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    if (selected.length > 0) {
                      setBatchFiles((prev) => [...prev, ...selected]);
                      setBatchSuccessMsg(null);
                      setBatchErrorMsg(null);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <div className="flex flex-col items-center gap-2">
                  <FileUp className="w-6 h-6 text-blue-900" />
                  <p className="text-sm font-medium text-slate-800">
                    Clique aqui ou arraste para seleccionar vários ficheiros em lote
                  </p>
                  <p className="text-xs text-slate-500">
                    Suporta PDFs, JPGs, PNGs, CSVs e TXTs · Máximo 10 MB por ficheiro.
                  </p>
                </div>
              </label>

              {/* Lista de Ficheiros Seleccionados */}
              {batchFiles.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>{batchFiles.length} ficheiro(s) seleccionado(s) para carregar:</span>
                    <button
                      type="button"
                      disabled={batchBusy}
                      onClick={() => setBatchFiles([])}
                      className="text-red-600 hover:underline cursor-pointer"
                    >
                      Limpar lista
                    </button>
                  </div>
                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                    {batchFiles.map((f, idx) => (
                      <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-blue-900 shrink-0" />
                          <span className="truncate font-medium text-slate-800">{f.name}</span>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                            {formatSize(f.size)}
                          </span>
                        </div>
                        {!batchBusy && (
                          <button
                            type="button"
                            onClick={() =>
                              setBatchFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-400 hover:text-red-600 p-0.5"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {batchBusy && batchProgress && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-2.5 text-xs text-blue-900">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>
                    A arquivar ficheiro {batchProgress.current} de {batchProgress.total}...
                  </span>
                </div>
              )}

              {batchSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{batchSuccessMsg}</span>
                </div>
              )}

              {batchErrorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  <span>{batchErrorMsg}</span>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Os ficheiros serão preservados permanentemente na nuvem e no armazenamento local.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={batchBusy}
                  onClick={() => setShowBatchModal(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={batchBusy || batchFiles.length === 0}
                  onClick={handleProcessBatchUpload}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {batchBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {batchBusy
                      ? 'A arquivar...'
                      : `Arquivar ${batchFiles.length} Ficheiro(s)`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Consulta / Pré-visualização */}
      {preview && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  {CATEGORY_LABELS[preview.record.category]} — {preview.record.fileName}
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                  Ref: {preview.record.referenceCode} · Carregado em{' '}
                  {formatDateTime(preview.record.uploadedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {preview.dataUrl && (
                  <button
                    type="button"
                    onClick={() => downloadStoredFile(preview.dataUrl!, preview.record.fileName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-auto flex-1 bg-slate-100 flex items-center justify-center min-h-[360px]">
              <StoredDocumentViewer
                dataUrl={preview.dataUrl}
                fileName={preview.record.fileName}
                fileType={preview.record.fileType}
                referenceCode={preview.record.referenceCode}
                emptyTitle="Registo de metadados preservado na nuvem"
                emptyDescription={`Este ficheiro (${preview.record.fileName}, ref. ${preview.record.referenceCode}) foi carregado anteriormente num outro navegador/dispositivo. O conteúdo original permanece disponível no dispositivo onde foi carregado.`}
                heightClass="h-[70vh]"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
