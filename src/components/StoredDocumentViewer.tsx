import { useEffect, useMemo } from 'react';
import { Download, FileText } from 'lucide-react';
import {
  dataUrlToBlobUrl,
  downloadStoredFile,
  inferMimeFromFileName,
} from '../utils/fileStorage';

function decodeTextPreview(dataUrl: string): string {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return '';
    const meta = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    if (meta.includes(';base64')) {
      const bin = atob(body.replace(/\s+/g, ''));
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(body);
  } catch {
    return '';
  }
}

export function StoredDocumentViewer({
  dataUrl,
  fileName,
  fileType,
  referenceCode,
  emptyTitle,
  emptyDescription,
  heightClass = 'h-[70vh]',
}: {
  dataUrl: string | null;
  fileName: string;
  fileType?: string;
  referenceCode?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  heightClass?: string;
}) {
  const effectiveMime = useMemo(() => {
    if (dataUrl?.startsWith('data:')) {
      const headerMime = dataUrl.slice(5, dataUrl.indexOf(',')).split(';')[0]?.trim();
      if (headerMime && headerMime !== 'application/octet-stream') {
        return headerMime;
      }
    }
    if (fileType && fileType !== 'application/octet-stream') {
      return fileType;
    }
    return inferMimeFromFileName(fileName);
  }, [dataUrl, fileType, fileName]);

  const isImage = effectiveMime.startsWith('image/');
  const isPdf = effectiveMime === 'application/pdf';
  const isText = effectiveMime.startsWith('text/') || effectiveMime === 'application/csv';

  const blobUrl = useMemo(() => {
    if (!dataUrl || isText) return null;
    if (dataUrl.startsWith('data:')) {
      return dataUrlToBlobUrl(dataUrl, effectiveMime);
    }
    return dataUrl;
  }, [dataUrl, effectiveMime, isText]);

  useEffect(() => {
    if (!blobUrl || !blobUrl.startsWith('blob:')) return;
    return () => {
      URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  if (!dataUrl) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-md space-y-2.5 shadow-sm">
        <div className="w-14 h-14 bg-slate-100 text-slate-500 rounded-2xl flex items-center justify-center mx-auto border border-slate-200">
          <FileText className="w-7 h-7" />
        </div>
        <p className="text-sm font-semibold text-slate-900">
          {emptyTitle || 'Registo preservado na nuvem'}
        </p>
        <p className="text-xs text-slate-600 leading-relaxed">
          {emptyDescription ||
            `O ficheiro "${fileName}"${
              referenceCode ? ` (ref. ${referenceCode})` : ''
            } está registado no sistema, mas o ficheiro original não está em cache neste navegador/dispositivo. Carregue-o novamente neste equipamento se precisar de o visualizar ou descarregar.`}
        </p>
      </div>
    );
  }

  if (isImage) {
    return (
      <img
        src={blobUrl || dataUrl}
        alt={fileName}
        className="max-w-full max-h-[72vh] rounded-lg border border-slate-200 bg-white shadow-sm object-contain"
      />
    );
  }

  if (isPdf) {
    return (
      <div className="w-full flex flex-col gap-2">
        {blobUrl ? (
          <iframe
            title={fileName}
            src={blobUrl}
            className={`w-full ${heightClass} rounded-lg border border-slate-200 bg-white shadow-sm`}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
            <FileText className="w-8 h-8 text-blue-900 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">{fileName}</p>
            <p className="text-xs text-slate-600">
              Não foi possível renderizar a pré-visualização inline do PDF. Descarregue o ficheiro para o consultar.
            </p>
            <button
              type="button"
              onClick={() => downloadStoredFile(dataUrl, fileName, effectiveMime)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descarregar PDF</span>
            </button>
          </div>
        )}
        <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
          <span className="truncate font-mono">{fileName}</span>
          <button
            type="button"
            onClick={() => downloadStoredFile(dataUrl, fileName, effectiveMime)}
            className="inline-flex items-center gap-1 font-medium text-blue-900 hover:underline shrink-0 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>Descarregar PDF</span>
          </button>
        </div>
      </div>
    );
  }

  if (isText) {
    return (
      <pre className="w-full max-h-[72vh] overflow-auto bg-white border border-slate-200 rounded-lg p-4 text-xs font-mono text-slate-800 whitespace-pre-wrap">
        {decodeTextPreview(dataUrl) || 'Sem conteúdo textual para pré-visualizar.'}
      </pre>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-md space-y-3 shadow-sm">
      <FileText className="w-8 h-8 text-blue-900 mx-auto" />
      <p className="text-sm font-semibold text-slate-900">{fileName}</p>
      <p className="text-xs text-slate-600">
        Pré-visualização directa não suportada para este tipo de ficheiro ({effectiveMime}).
      </p>
      <button
        type="button"
        onClick={() => downloadStoredFile(dataUrl, fileName, effectiveMime)}
        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Descarregar Ficheiro</span>
      </button>
    </div>
  );
}
