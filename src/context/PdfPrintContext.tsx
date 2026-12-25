import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Download, FileText, Loader2, Printer, X } from 'lucide-react';
import {
  generatePdfBlobFromElement,
  GeneratePdfOptions,
} from '../utils/pdfPrintGenerator';

interface PdfPreviewState {
  blobUrl: string;
  title: string;
  fileName: string;
  pageCount: number;
}

interface PdfPrintContextValue {
  isGeneratingPdf: boolean;
  openPdfFromElement: (
    element: HTMLElement | null,
    options: GeneratePdfOptions
  ) => Promise<void>;
}

const PdfPrintContext = createContext<PdfPrintContextValue | null>(null);

export function PdfPrintProvider({ children }: { children: React.ReactNode }) {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PdfPreviewState | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const closePreview = useCallback(() => {
    setPreview((prev) => {
      if (prev?.blobUrl) {
        URL.revokeObjectURL(prev.blobUrl);
      }
      return null;
    });
    setPdfError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (preview?.blobUrl) {
        URL.revokeObjectURL(preview.blobUrl);
      }
    };
  }, [preview?.blobUrl]);

  const openPdfFromElement = useCallback(
    async (element: HTMLElement | null, options: GeneratePdfOptions) => {
      if (!element) return;
      setPdfError(null);
      setIsGeneratingPdf(true);
      try {
        const result = await generatePdfBlobFromElement(element, options);
        const blobUrl = URL.createObjectURL(result.blob);
        setPreview((prev) => {
          if (prev?.blobUrl) {
            URL.revokeObjectURL(prev.blobUrl);
          }
          return {
            blobUrl,
            title: options.title,
            fileName: result.fileName,
            pageCount: result.pageCount,
          };
        });
      } catch (err) {
        console.error('Erro ao gerar PDF:', err);
        setPdfError(
          err instanceof Error
            ? `Não foi possível preparar o ficheiro PDF: ${err.message}`
            : 'Não foi possível gerar o ficheiro PDF para impressão.'
        );
      } finally {
        setIsGeneratingPdf(false);
      }
    },
    []
  );

  const handlePrintPdf = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        return;
      }
    } catch {
      // Fallback caso o visor de PDF bloqueie print() cross-frame
    }
    window.print();
  };

  const value = useMemo<PdfPrintContextValue>(
    () => ({
      isGeneratingPdf,
      openPdfFromElement,
    }),
    [isGeneratingPdf, openPdfFromElement]
  );

  return (
    <PdfPrintContext.Provider value={value}>
      {children}

      {/* Indicador de Geração do PDF */}
      {isGeneratingPdf && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print print:hidden"
          role="status"
          aria-live="polite"
        >
          <div className="bg-white border border-slate-200 rounded-2xl px-6 py-5 shadow-2xl flex items-center gap-3.5 max-w-sm w-full">
            <Loader2 className="w-6 h-6 text-[#0b4b75] animate-spin shrink-0" />
            <div>
              <p className="text-sm font-bold text-slate-900">A gerar ficheiro PDF...</p>
              <p className="text-xs text-slate-500 mt-0.5">
                A formatar documento A4 justificado pronto para impressão.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Erro de geração caso ocorra */}
      {pdfError && !preview && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/60 flex items-center justify-center p-4 no-print print:hidden"
          role="alertdialog"
        >
          <div className="bg-white border border-red-200 rounded-2xl p-5 max-w-md w-full shadow-2xl space-y-3">
            <p className="text-sm font-bold text-red-900">Erro ao gerar PDF</p>
            <p className="text-xs text-red-800">{pdfError}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPdfError(null)}
                className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Pré-Visualização & Impressão do Ficheiro PDF */}
      {preview && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/75 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-5 no-print print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-preview-modal-title"
        >
          <div className="bg-white border border-slate-300 rounded-2xl w-full max-w-6xl h-[94vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-6 py-3 bg-[#05122b] text-white border-b border-blue-900 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-white/10 text-amber-300 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="pdf-preview-modal-title"
                    className="text-sm font-bold text-white truncate"
                  >
                    {preview.title}
                  </h3>
                  <p className="text-[11px] text-slate-300 font-mono truncate">
                    {preview.fileName} · {preview.pageCount}{' '}
                    {preview.pageCount === 1 ? 'página A4' : 'páginas A4'} · Documento Justificado
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer shadow-xs"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir PDF</span>
                </button>
                <a
                  href={preview.blobUrl}
                  download={preview.fileName}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-700 rounded-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>Descarregar PDF</span>
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Fechar visor PDF"
                  className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-200 relative overflow-hidden">
              <iframe
                ref={iframeRef}
                src={`${preview.blobUrl}#view=FitH`}
                title={preview.title}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </PdfPrintContext.Provider>
  );
}

export function usePdfPrint(): PdfPrintContextValue {
  const ctx = useContext(PdfPrintContext);
  if (!ctx) {
    throw new Error('usePdfPrint deve ser usado dentro de PdfPrintProvider');
  }
  return ctx;
}
