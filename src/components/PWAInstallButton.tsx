import React, { useState } from 'react';
import { Download, Laptop, Smartphone, X } from 'lucide-react';
import { usePWAInstall, type DesktopOS } from '../hooks/usePWAInstall';

export interface PWAInstallButtonProps {
  variant?: 'header' | 'subtle' | 'floating';
  className?: string;
  isInstallable?: boolean;
  isInstalled?: boolean;
  isIOS?: boolean;
  isDesktop?: boolean;
  desktopOS?: DesktopOS;
  onInstall?: () => Promise<boolean>;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
  isInstallable: propInstallable,
  isInstalled: propInstalled,
  isIOS: propIOS,
  isDesktop: propDesktop,
  desktopOS: propDesktopOS,
  onInstall: propOnInstall,
}) => {
  const hook = usePWAInstall();
  const isInstallable = propInstallable ?? hook.isInstallable;
  const isInstalled = propInstalled ?? hook.isInstalled;
  const isIOS = propIOS ?? hook.isIOS;
  const isDesktop = propDesktop ?? hook.isDesktop;
  const desktopOS = propDesktopOS ?? hook.desktopOS;
  const onInstall = propOnInstall ?? hook.install;

  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label = isDesktop
    ? desktopOS === 'mac'
      ? 'Instalar no Mac'
      : 'Instalar no Computador'
    : 'Instalar App';

  if (isInstallable) {
    if (variant === 'floating') {
      return (
        <button
          type="button"
          onClick={() => {
            void onInstall();
          }}
          className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-[#0b4b75] hover:bg-[#083858] px-4 py-2.5 text-xs font-bold text-white shadow-lg border border-white/20 cursor-pointer transition-colors ${className}`}
        >
          {isDesktop ? <Laptop className="w-4 h-4 shrink-0" /> : <Download className="w-4 h-4 shrink-0" />}
          <span>{label}</span>
        </button>
      );
    }

    if (variant === 'subtle') {
      return (
        <button
          type="button"
          onClick={() => {
            void onInstall();
          }}
          className={`inline-flex items-center gap-1.5 rounded-md border border-[#1d83a6]/40 bg-[#e8f6fb] hover:bg-[#d8eff8] px-3 py-1.5 text-xs font-semibold text-[#0b4b75] cursor-pointer transition-colors ${className}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          void onInstall();
        }}
        className={`inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white border border-emerald-400/40 shadow-xs cursor-pointer transition-colors ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={
            variant === 'floating'
              ? `fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-lg bg-[#0b4b75] hover:bg-[#083858] px-3.5 py-2 text-xs font-bold text-white shadow-lg border border-white/20 cursor-pointer transition-colors ${className}`
              : variant === 'subtle'
                ? `inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer transition-colors ${className}`
                : `inline-flex items-center gap-1.5 rounded-lg bg-[#081a3d] hover:bg-blue-900/80 border border-blue-700/70 px-3 py-1.5 text-xs font-semibold text-slate-100 cursor-pointer transition-colors ${className}`
          }
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>Instalar no iPhone/iPad</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl border border-slate-200 text-left">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">
                  Instalar SIGPA no iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                1. Toque no botão <strong>Partilhar</strong> na barra do Safari.
                <br />
                2. Deslize e seleccione <strong>Adicionar ao ecrã principal</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#163178] hover:bg-[#10255d] py-2 text-xs font-bold text-white cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
