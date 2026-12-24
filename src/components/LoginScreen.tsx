import React, { useState } from 'react';
import { Lock, UserPlus } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { formatAuthError, getLastUsedStudentNumber } from '../utils/studentAuth';
import { MfaResetModal } from './MfaResetModal';
import { PWAInstallButton } from './PWAInstallButton';
import { StudentOnboarding } from './StudentOnboarding';
import { SYSTEM_ADMIN_PROFILE } from '../data/defaultDirectorData';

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
  const isAdminIdentifier =
    compactIdentifier === SYSTEM_ADMIN_PROFILE.nuit ||
    compactIdentifier.toLowerCase() === 'admin' ||
    identifier.trim().toLowerCase() === SYSTEM_ADMIN_PROFILE.email.toLowerCase();

  const detectedType = isAdminIdentifier
    ? 'admin'
    : /^\d{9}$/.test(compactIdentifier)
      ? 'nuit'
      : null;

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

    // 1. Acesso de Administrador do Sistema (por NUIT 108164611, E-mail ou 'admin')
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
      setError(
        `Senha de administrador incorrecta para ${SYSTEM_ADMIN_PROFILE.fullName} (NUIT: ${SYSTEM_ADMIN_PROFILE.nuit}).`
      );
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

      // 3. Código do Estudante (numérico ou alfanumérico, ex: 20260419 ou 11.0588.2021), E-mail ou Telefone
      const success = await loginWithStudentCredentials(cleanId, password);
      if (!success) {
        setError(
          'Conta não encontrada neste navegador para o identificador indicado. Confirme o Código de Estudante / E-mail ou clique em "Criar Conta de Estudante" abaixo para efectuar o seu registo.'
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
    <div className="min-h-screen w-full bg-[#e6e6e6] flex items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden">
      {/* Container com efeito de folhas de papel empilhadas */}
      <div className="relative w-full max-w-[440px]">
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
          <div className="px-7 sm:px-10 pt-8 pb-7 flex flex-col items-center">
            {/* Título principal */}
            <h1 className="text-[20px] sm:text-[22px] font-bold text-[#4a5568] tracking-tight text-center leading-snug max-w-[360px]">
              Sistema Inteligente de Gestão do Percurso Académico
            </h1>

            {/* Logotipo oficial do sistema */}
            <div className="mt-4 mb-5 flex flex-col items-center gap-2">
              <div className="w-36 h-36 rounded-2xl bg-white border border-[#d6deeb] shadow-xs p-2 flex items-center justify-center overflow-hidden">
                <img
                  src="/assets/aistudio/image_c8e2a82d.png"
                  alt="SIGPA — Sistema Inteligente de Gestão do Percurso Académico"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748b]">
                Acesso Multi-Institucional
              </p>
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
                    NUIT detectado · Docente / Diretor do Curso
                  </p>
                )}
                {detectedType === 'admin' && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-800 text-right">
                    Administrador: {SYSTEM_ADMIN_PROFILE.fullName} · NUIT: {SYSTEM_ADMIN_PROFILE.nuit}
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
            <p className="text-[14px] text-[#222222]">
              © 2026 <span className="text-[#8a8a8a] mx-1">|</span>{' '}
              <span className="font-bold text-[#8a8a8a]">Ensino Superior de Moçambique</span>
            </p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setIdentifier(SYSTEM_ADMIN_PROFILE.nuit);
                setPassword('');
                setNotice(
                  `Administrador seleccionado (${SYSTEM_ADMIN_PROFILE.fullName}). Introduza a senha e clique em "Autenticar".`
                );
              }}
              title="Administração do Sistema — Consola SIGPA"
              className="mt-0.5 text-[12px] text-[#666666] hover:text-[#0b4b75] cursor-pointer block mx-auto"
            >
              © <span className="font-bold">SIGPA</span> · Administração do Sistema
            </button>
            <div className="text-[11px] text-[#64748b] font-mono space-y-0.5 leading-snug">
              <p>
                Admin: <strong className="text-[#0b4b75]">{SYSTEM_ADMIN_PROFILE.fullName}</strong> · NUIT:{' '}
                <strong className="text-[#0b4b75]">{SYSTEM_ADMIN_PROFILE.nuit}</strong> / Senha:{' '}
                <strong className="text-[#0b4b75]">{SYSTEM_ADMIN_PROFILE.password}</strong>
              </p>
              <p>
                E-mail: <strong className="text-[#0b4b75]">{SYSTEM_ADMIN_PROFILE.email}</strong> · Diretor NUIT:{' '}
                <strong className="text-[#0b4b75]">102938475</strong> / Senha:{' '}
                <strong className="text-[#0b4b75]">admin</strong>
              </p>
            </div>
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
    </div>
  );
}
