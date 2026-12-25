import { ArrowLeft } from 'lucide-react';

interface PageBackButtonProps {
  onBack: () => void;
  previousLabel?: string;
  currentLabel?: string;
  className?: string;
}

export function PageBackButton({
  onBack,
  previousLabel,
  currentLabel,
  className = '',
}: PageBackButtonProps) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 mb-5 no-print print:hidden ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label={previousLabel ? `Voltar para ${previousLabel}` : 'Voltar à página anterior'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 hover:border-slate-300 rounded-lg transition-colors cursor-pointer shadow-xs shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-600" />
          <span>Voltar</span>
        </button>

        {(previousLabel || currentLabel) && (
          <div className="flex items-center gap-1.5 text-xs text-slate-500 min-w-0 truncate">
            {previousLabel && (
              <>
                <span className="truncate max-w-[160px] sm:max-w-[220px]">{previousLabel}</span>
                {currentLabel && <span className="text-slate-300">/</span>}
              </>
            )}
            {currentLabel && (
              <span className="font-semibold text-slate-800 truncate max-w-[180px] sm:max-w-[260px]">
                {currentLabel}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
