import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'subtle' | 'header';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'primary',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'header'
      ? 'inline-flex items-center gap-1.5 rounded-lg border border-blue-900/20 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 text-xs font-semibold text-blue-950 transition-colors cursor-pointer whitespace-nowrap shrink-0'
      : variant === 'subtle'
        ? 'inline-flex items-center gap-1.5 rounded-md border border-[#cbd5e4] bg-white hover:bg-[#e9f0fd] px-3 py-1.5 text-xs font-semibold text-[#0b4b75] transition-colors cursor-pointer whitespace-nowrap shrink-0'
        : 'inline-flex items-center gap-2 rounded-lg bg-[#163178] hover:bg-[#10255d] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0';

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`${baseClass} ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Instalar Aplicação</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${baseClass} ${className}`}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Instalar no iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Instalar no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 space-y-2 list-decimal pl-5">
                <li>
                  Toque no botão <strong>Partilhar</strong> na barra inferior do Safari.
                </li>
                <li>
                  Deslize para baixo e escolha <strong>Adicionar ao ecrã principal</strong>.
                </li>
                <li>
                  Confirme tocando em <strong>Adicionar</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#163178] hover:bg-[#10255d] py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                Percebi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
