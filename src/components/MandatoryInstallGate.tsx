import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  Loader2,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import type { DesktopOS } from '../hooks/usePWAInstall';

interface MandatoryInstallGateProps {
  isInstallable: boolean;
  isCheckingInstallPrompt: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isDesktop: boolean;
  desktopOS: DesktopOS;
  isInIframe: boolean;
  onInstall: () => Promise<boolean>;
  onAcknowledgeManualInstall: () => void;
}

export const MandatoryInstallGate: React.FC<MandatoryInstallGateProps> = ({
  isInstallable,
  isCheckingInstallPrompt,
  isIOS,
  isAndroid,
  isDesktop,
  desktopOS,
  isInIframe,
  onInstall,
  onAcknowledgeManualInstall,
}) => {
  const [installing, setInstalling] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [confirmedManual, setConfirmedManual] = useState(false);

  const handleInstallClick = async () => {
    setInstallNotice(null);
    setInstalling(true);
    try {
      const accepted = await onInstall();
      if (!accepted) {
        setInstallNotice(
          'A instalação foi cancelada. É obrigatório instalar a aplicação SIGPA no seu dispositivo (computador ou telemóvel) para aceder ao sistema.'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const desktopLabel =
    desktopOS === 'windows'
      ? 'Computador Windows detectado'
      : desktopOS === 'mac'
        ? 'Computador macOS detectado'
        : desktopOS === 'linux'
          ? 'Computador Linux detectado'
          : 'Computador (Desktop) detectado';

  const deviceLabel = isAndroid
    ? 'Dispositivo Android detectado'
    : isIOS
      ? 'iPhone / iPad (iOS) detectado'
      : desktopLabel;

  const installButtonLabel = isAndroid
    ? 'Instalar Aplicação SIGPA (APK / WebAPK)'
    : isDesktop
      ? 'Instalar Aplicação SIGPA no Computador'
      : 'Instalar Aplicação SIGPA Agora';

  return (
    <div className="min-h-screen w-full bg-[#e6e6e6] flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="relative w-full max-w-[500px]">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#f9f9f9] border border-[#cfcfcf] shadow-sm -rotate-[1.6deg] origin-center pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#fcfcfc] border border-[#d4d4d4] shadow-sm rotate-[1.2deg] origin-center pointer-events-none"
        />

        <div className="relative bg-[#fbfbfb] border border-[#d0d0d0] shadow-md overflow-hidden">
          <div className="bg-[#0b4b75] text-white px-6 py-4 flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-xl bg-white border border-white/40 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
              <img
                src="/assets/aistudio/image_c8e2a82d.png"
                alt="Ícone SIGPA"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
                Instalação Obrigatória no 1.º Acesso · SIGPA
              </p>
              <h1 className="text-base sm:text-lg font-bold leading-snug">
                Instale a Aplicação do Sistema
              </h1>
            </div>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            <div className="flex items-start gap-3 p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-900">
                  Instalação obrigatória (Computador e Dispositivos Móveis)
                </p>
                <p className="mt-1">
                  No primeiro acesso ao <strong>SIGPA</strong>, todos os utilizadores devem instalar a aplicação no dispositivo (App de Ambiente de Trabalho no computador ou WebAPK no telemóvel) antes de iniciar sessão.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                {isDesktop ? (
                  <Laptop className="w-4 h-4 text-[#0b4b75]" />
                ) : (
                  <Smartphone className="w-4 h-4 text-[#0b4b75]" />
                )}
                {deviceLabel}
              </span>
              <span className="font-mono text-[11px] text-slate-500">v2026 · App/APK</span>
            </div>

            {installNotice && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 font-medium">
                {installNotice}
              </div>
            )}

            {isInstallable ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  disabled={installing}
                  className="w-full py-3.5 px-4 bg-gradient-to-b from-[#33add4] to-[#2392b8] hover:from-[#2da0c6] hover:to-[#1d81a3] border border-[#1d83a6] rounded-md text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 transition-all"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {installing ? 'A instalar aplicação...' : installButtonLabel}
                  </span>
                </button>
                <p className="text-[11px] text-slate-600 text-center leading-relaxed">
                  {isAndroid ? (
                    <>
                      No Android, esta acção instala o pacote <strong>WebAPK</strong> directamente no menu de aplicações do telemóvel e liberta o acesso imediato.
                    </>
                  ) : (
                    <>
                      No computador (Chrome / Edge), esta acção instala a aplicação <strong>SIGPA</strong> no Ambiente de Trabalho / Menu Iniciar e abre o acesso imediato.
                    </>
                  )}
                </p>
              </div>
            ) : isCheckingInstallPrompt ? (
              <div className="py-6 px-4 bg-white border border-slate-200 rounded-lg flex flex-col items-center justify-center gap-2.5 text-center">
                <Loader2 className="w-6 h-6 text-[#0b4b75] animate-spin" />
                <p className="text-xs font-semibold text-slate-800">
                  A preparar o instalador da aplicação para este {isDesktop ? 'computador' : 'dispositivo'}...
                </p>
                <p className="text-[11px] text-slate-500">
                  Aguarde um instante enquanto o navegador activa o pacote de instalação.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {isInIframe && (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 bg-[#0b4b75] hover:bg-[#083858] text-white text-xs font-bold rounded-md flex items-center justify-center gap-2 transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>Abrir Link Directo no Navegador para Instalar</span>
                  </a>
                )}

                <div className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-2.5 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">
                    Como concluir a instalação no seu {isDesktop ? 'computador' : 'dispositivo'}:
                  </p>
                  {isIOS ? (
                    <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                      <li>
                        Toque no botão <strong>Partilhar</strong> na barra inferior do Safari.
                      </li>
                      <li>
                        Deslize para baixo e seleccione <strong>Adicionar ao ecrã principal</strong>.
                      </li>
                      <li>
                        Toque em <strong>Adicionar</strong> e abra o SIGPA a partir do ícone instalado.
                      </li>
                    </ol>
                  ) : isAndroid ? (
                    <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                      <li>
                        Toque no menu <strong>⋮</strong> (três pontos) no canto superior direito do Chrome / Edge.
                      </li>
                      <li>
                        Seleccione <strong>Instalar aplicação</strong> (ou <strong>Adicionar ao ecrã principal</strong>) para instalar a app no telemóvel.
                      </li>
                      <li>
                        Confirme a instalação e abra o ícone <strong>SIGPA</strong> no menu de aplicações.
                      </li>
                    </ol>
                  ) : (
                    <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                      <li>
                        No Chrome ou Edge do computador, clique no ícone de <strong>Instalar SIGPA</strong> na barra de endereço (canto superior direito) ou em <strong>⋮ → Guardar e partilhar → Instalar</strong>.
                      </li>
                      <li>
                        Confirme em <strong>Instalar</strong> para criar o atalho no Ambiente de Trabalho / Menu de Aplicações e executar o SIGPA como aplicação própria.
                      </li>
                      <li>
                        Caso o navegador (ex.: Firefox / Safari desktop) não suporte instalação automática, adicione aos favoritos/Dock ou abra o link no Chrome/Edge.
                      </li>
                    </ol>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-3">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={confirmedManual}
                      onChange={(e) => setConfirmedManual(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0b4b75] focus:ring-[#0b4b75]"
                    />
                    <span>
                      Confirmo que concluí a instalação da aplicação <strong>SIGPA</strong> neste {isDesktop ? 'computador' : 'dispositivo'}.
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={!confirmedManual}
                    onClick={onAcknowledgeManualInstall}
                    className="w-full py-2.5 px-4 bg-[#163178] hover:bg-[#10255d] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Continuar para o SIGPA</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-[#f3f3f3] border-t border-[#e0e0e0] px-6 py-3 text-center text-[11px] text-slate-500">
            SIGPA · Sistema Inteligente de Gestão do Percurso Académico
          </div>
        </div>
      </div>
    </div>
  );
};
