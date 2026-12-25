import React, { useState } from 'react';
import { HelpCircle, Lock, UserPlus } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { formatAuthError, getLastUsedStudentNumber } from '../utils/studentAuth';
import { MfaResetModal } from './MfaResetModal';
import { PWAInstallButton } from './PWAInstallButton';
import { StudentOnboarding } from './StudentOnboarding';
import { LiveWeatherPill } from './LiveWeatherPill';
import { SYSTEM_ADMIN_PROFILE } from '../data/defaultDirectorData';
import { AboutAndSupportModal } from './AboutAndSupportModal';

export function LoginScreen() {
  const {
    profile,
    authError,
    clearAuthError,
    signInWithGoogle,
    loginWithStudentCredentials,
    loginAsDirector,
    loginAsAdmin,
  } = useAcademic();

  const [identifier, setIdentifier] = useState(
    () => getLastUsedStudentNumber() || profile?.studentNumber || ''
  );
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showMfaModal, setShowMfaModal] = useState(false);
  const [showFullCreateAccount, setShowFullCreateAccount] = useState(false);
  const [showAboutSupport, setShowAboutSupport] = useState(false);

  if (showFullCreateAccount) {
    return (
      <StudentOnboarding
        coverMode
        onCancelCoverMode={() => {
          setShowFullCreateAccount(false);
          setError(null);
          clearAuthError();
        }}
      />
    );
  }

  const displayedError = error || authError;

  const compactIdentifier = identifier.trim().replace(/\s+/g, '');
  const detectedType = /^\d{9}$/.test(compactIdentifier) ? 'nuit' : null;

  const handleUnifiedLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    clearAuthError();

    const cleanId = identifier.trim();
    const compactId = cleanId.replace(/\s+/g, '');

    if (!cleanId) {
      setError('Introduza o seu Código de Estudante, E-mail ou NUIT.');
      return;
    }

    // 1. Acesso administrativo (verificação silenciosa sem expor dados na capa)
    const matchesAdminByCodeOrNuit =
      compactId === SYSTEM_ADMIN_PROFILE.nuit || compactId.toLowerCase() === 'admin';
    const matchesAdminByEmailAndPwd =
      cleanId.toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase() &&
      password.trim() === SYSTEM_ADMIN_PROFILE.password;

    if (matchesAdminByCodeOrNuit || matchesAdminByEmailAndPwd) {
      const okAdmin = loginAsAdmin(cleanId, password);
      if (okAdmin) {
        setPassword('');
        return;
      }
      setError('Credenciais de acesso inválidas ou senha incorrecta.');
      return;
    }

    if (!password) {
      setError('Introduza a sua senha de acesso.');
      return;
    }

    setLoading(true);
    try {
      // 2. Detecção automática por NUIT (9 dígitos numéricos) -> Docente / Diretor do Curso (com fallback para Estudante)
      if (/^\d{9}$/.test(compactId)) {
        const okDirector = await loginAsDirector(compactId, password);
        if (okDirector) return;

        const okStudent = await loginWithStudentCredentials(cleanId, password);
        if (!okStudent) {
          setError(
            'NUIT de Diretor ou Código de Estudante não encontrado, ou senha incorrecta.'
          );
        }
        return;
      }

      // 3. Código do Estudante (numérico ou alfanumérico, ex: 20260419 ou 11.0588.2021), E-mail, Telefone ou BI
      const success = await loginWithStudentCredentials(cleanId, password);
      if (!success) {
        setError(
          'Não foi possível localizar uma conta activa para o identificador e senha indicados. Tente entrar com o seu E-mail ou Google (se registado noutro dispositivo), ou clique em "Criar Conta de Estudante".'
        );
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAction = async () => {
    setError(null);
    clearAuthError();
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#e6e6e6] flex flex-col items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden">
      {/* Localização e Temperatura em tempo real + Data/Hora logo ao abrir o sistema */}
      <div className="relative z-10 w-full max-w-[460px] flex justify-center mb-4">
        <LiveWeatherPill />
      </div>

      {/* Container com efeito de folhas de papel empilhadas */}
      <div className="relative w-full max-w-[460px]">
        {/* Folha traseira inclinada à esquerda */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#f9f9f9] border border-[#cfcfcf] shadow-sm -rotate-[2deg] origin-center pointer-events-none"
        />
        {/* Folha traseira inclinada à direita */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#fcfcfc] border border-[#d4d4d4] shadow-sm rotate-[1.4deg] origin-center pointer-events-none"
        />

        {/* Cartão principal */}
        <div className="relative bg-[#fbfbfb] border border-[#d0d0d0] shadow-md flex flex-col">
          <div className="pl-3.5 pr-5 sm:pl-4 sm:pr-6 pt-5 pb-7 flex flex-col items-center">
            {/* Logotipo oficial e Nome do Sistema alinhados mais à esquerda */}
            <div className="w-full flex items-center gap-3 text-left pb-4 mb-5 border-b border-[#e5e7eb]">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white border border-[#d6deeb] shadow-xs p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                <img
                  src="/assets/aistudio/SIGPA_517fff9d.png"
                  alt="SIGPA — Sistema de Gestão do Percurso Académico"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-extrabold tracking-wider text-[#0b4b75] uppercase block">
                  SIGPA
                </span>
                <h1 className="text-[17px] sm:text-[19px] font-bold text-[#1e293b] tracking-tight leading-snug">
                  Sistema de Gestão do Percurso Académico
                </h1>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748b] mt-0.5">
                  Acesso Multi-Institucional
                </p>
              </div>
            </div>

            {/* Mensagens de erro ou aviso */}
            {displayedError && (
              <div className="w-full mb-4 px-3 py-2.5 bg-red-50 border border-red-200 rounded text-[12px] text-red-700 text-center leading-snug">
                {displayedError}
              </div>
            )}

            {notice && (
              <div className="w-full mb-4 px-3 py-2.5 bg-emerald-50 border border-emerald-200 rounded text-[12px] text-emerald-700 text-center leading-snug">
                {notice}
              </div>
            )}

            {/* Formulário unificado (Código de Estudante, E-mail ou NUIT) */}
            <form onSubmit={handleUnifiedLogin} className="w-full max-w-[300px] space-y-3.5">
              <div>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Código de Estudante, E-mail ou NUIT"
                  aria-label="Código de Estudante, E-mail ou NUIT"
                  autoComplete="username"
                  className="w-full px-4 py-3 bg-[#e9f0fd] border border-[#cbd5e4] rounded-[4px] text-[15px] text-[#111827] placeholder-[#64748b] shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus:outline-none focus:border-[#2a9fc4] focus:bg-[#f2f6fe] transition-colors"
                />
                {detectedType === 'nuit' && (
                  <p className="mt-1 text-[11px] font-semibold text-[#0c4a76] text-right">
                    NUIT detectado · Acesso por NUIT
                  </p>
                )}
              </div>

              <div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="••••••••••••••"
                  aria-label="Senha de acesso"
                  autoComplete="current-password"
                  className="w-full px-4 py-3 bg-[#e9f0fd] border border-[#cbd5e4] rounded-[4px] text-[15px] text-[#111827] placeholder-[#475569] shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus:outline-none focus:border-[#2a9fc4] focus:bg-[#f2f6fe] transition-colors"
                />
              </div>

              {/* Botão Autenticar + Links laterais */}
              <div className="pt-1.5 flex items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2.5 bg-gradient-to-b from-[#33add4] to-[#2392b8] hover:from-[#2da0c6] hover:to-[#1d81a3] border border-[#1d83a6] rounded-[5px] text-white text-[14px] font-bold shadow-[0_1px_2px_rgba(0,0,0,0.18)] cursor-pointer disabled:opacity-60 transition-all whitespace-nowrap"
                >
                  {loading ? 'A entrar...' : 'Autenticar'}
                </button>

                <div className="text-right space-y-1 text-[13px] leading-tight">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      clearAuthError();
                      setShowFullCreateAccount(true);
                    }}
                    className="block w-full text-right font-bold text-[#0b4b75] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    • Recém-admitidos
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setShowMfaModal(true);
                    }}
                    className="block w-full text-right font-normal text-[#0b4b75] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    • Esqueci a senha
                  </button>
                </div>
              </div>

              {/* Acção principal na capa: Criar Conta com formulário completo */}
              <div className="pt-3 border-t border-[#e2e8f0] space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    clearAuthError();
                    setShowFullCreateAccount(true);
                  }}
                  className="w-full py-2.5 px-4 bg-[#0b4b75] hover:bg-[#083858] text-white text-[13px] font-bold rounded-[5px] shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Criar Conta de Estudante</span>
                </button>

                <button
                  type="button"
                  onClick={handleGoogleAction}
                  disabled={googleLoading}
                  className="w-full py-2 px-3 bg-white hover:bg-slate-50 border border-[#cbd5e1] text-[#334155] text-[12px] font-semibold rounded-[5px] transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Lock className="w-3.5 h-3.5 text-[#0b4b75]" />
                  <span>
                    {googleLoading ? 'A conectar com Google...' : 'Entrar com Conta Google (opcional)'}
                  </span>
                </button>
              </div>
            </form>
          </div>

          {/* Rodapé do cartão */}
          <div className="bg-[#f3f3f3] border-t border-[#e0e0e0] px-6 py-4 text-center space-y-2">
            <div className="flex justify-center">
              <PWAInstallButton variant="subtle" />
            </div>
            {/* Botão de Sobre o Sistema e Suporte Técnico */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAboutSupport(true)}
                className="inline-flex items-center gap-1.5 text-xs text-[#0b4b75] hover:text-[#083858] font-bold hover:underline cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Sobre o Sistema & Suporte Técnico</span>
              </button>
            </div>

            <p className="text-[14px] text-[#222222]">
              © 2026 <span className="text-[#8a8a8a] mx-1">|</span>{' '}
              <span className="font-bold text-[#8a8a8a]">Ensino Superior de Moçambique</span>
            </p>
            <p className="mt-0.5 text-[12px] text-[#666666]">
              © <span className="font-bold">SIGPA</span> · Sistema de Gestão do Percurso Académico
            </p>
          </div>
        </div>
      </div>

      {/* Modal de Recuperação de Senha (MFA) */}
      <MfaResetModal
        isOpen={showMfaModal}
        onClose={() => setShowMfaModal(false)}
        onSuccess={(msg, resetCode) => {
          setError(null);
          clearAuthError();
          setNotice(msg);
          if (resetCode) {
            setIdentifier(resetCode);
            setPassword('');
          }
        }}
      />

      {/* Modal Sobre o Sistema e Suporte Técnico */}
      <AboutAndSupportModal
        isOpen={showAboutSupport}
        onClose={() => setShowAboutSupport(false)}
      />
    </div>
  );
}
