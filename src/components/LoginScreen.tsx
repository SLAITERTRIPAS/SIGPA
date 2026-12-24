import React, { useState } from 'react';
import { GraduationCap, Lock, UserPlus, X } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { formatAuthError, getLastUsedStudentNumber } from '../utils/studentAuth';
import { MfaResetModal } from './MfaResetModal';
import { DirectorOnboardingModal } from './DirectorOnboardingModal';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginScreen() {
  const {
    profile,
    authError,
    clearAuthError,
    signInWithGoogle,
    loginWithStudentCredentials,
    loginAsDirector,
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
  const [showCreateAccountModal, setShowCreateAccountModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);

  const displayedError = error || authError;

  const compactIdentifier = identifier.trim().replace(/\s+/g, '');
  const detectedType =
    compactIdentifier.toLowerCase() === 'admin'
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
      setError('Introduza o seu Código de Estudante ou NUIT.');
      return;
    }

    // 1. Acesso de Administrador para registar Diretores de Curso
    if (compactId.toLowerCase() === 'admin') {
      if (!password.trim() || password.trim() === 'admin') {
        setShowAdminModal(true);
        setPassword('');
        return;
      }
      setError('Senha de administrador incorrecta.');
      return;
    }

    if (!password) {
      setError('Introduza a sua senha de acesso.');
      return;
    }

    setLoading(true);
    try {
      // 2. Detecção automática por NUIT (9 dígitos numéricos) -> Docente / Diretor do Curso
      if (/^\d{9}$/.test(compactId)) {
        const ok = await loginAsDirector(compactId, password);
        if (!ok) {
          setError(
            'NUIT não registado pelo Administrador ou senha incorrecta.'
          );
        }
        return;
      }

      // 3. Apenas dígitos com tamanho inválido para NUIT
      if (/^\d+$/.test(compactId)) {
        setError(
          'Para acesso como Docente / Diretor do Curso, introduza um NUIT válido de 9 dígitos.'
        );
        return;
      }

      // 4. Caso contrário -> Código do Estudante (ex: 11.0588.2021)
      const success = await loginWithStudentCredentials(cleanId, password);
      if (!success) {
        setError(
          'Código de estudante ou senha incorrectos. Verifique os seus dados ou clique em "Esqueci a senha".'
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
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      setShowCreateAccountModal(false);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#e6e6e6] flex items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden">
      {/* Container com efeito de folhas de papel empilhadas idêntico ao anexo */}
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
            <h1 className="text-[20px] sm:text-[22px] font-bold text-[#4a5568] tracking-tight text-center leading-snug max-w-[340px]">
              Sistema de Gestão e Acompanhamento da Evolução Académica
            </h1>

            {/* Identificador neutro do sistema (sem logotipo de universidade específica) */}
            <div className="mt-5 mb-6 flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-full bg-[#e9f0fd] border border-[#cbd5e4] flex items-center justify-center text-[#0b4b75]">
                <GraduationCap className="w-7 h-7" />
              </div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748b]">
                Acesso Multi-Institucional
              </p>
            </div>

            {/* Mensagens de erro ou aviso */}
            {displayedError && (
              <div className="w-full mb-4 px-3 py-2 bg-red-50 border border-red-200 rounded text-[12px] text-red-700 text-center leading-snug">
                {displayedError}
              </div>
            )}

            {notice && (
              <div className="w-full mb-4 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded text-[12px] text-emerald-700 text-center leading-snug">
                {notice}
              </div>
            )}

            {/* Formulário unificado (Código de Estudante ou NUIT) */}
            <form onSubmit={handleUnifiedLogin} className="w-full max-w-[300px] space-y-3.5">
              <div>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Código de Estudante ou NUIT"
                  aria-label="Código de Estudante ou NUIT"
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
                    Administrador · Gestão de Diretores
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
                      setShowCreateAccountModal(true);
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
              onClick={() => setShowAdminModal(true)}
              title="Administração do Sistema — Registo de Diretores de Curso"
              className="mt-0.5 text-[12px] text-[#666666] hover:text-[#0b4b75] cursor-pointer"
            >
              © <span className="font-bold">SGAEA</span>
            </button>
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

      {/* Modal Recém-admitidos (Criar Conta de Estudante) */}
      {showCreateAccountModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full overflow-hidden shadow-xl flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-sky-400" />
                <h2 className="text-sm font-bold uppercase tracking-wider">
                  Recém-admitidos · Criar Conta
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateAccountModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Para criar o seu perfil académico na sua instituição de ensino superior e sincronizar semestres, notas e comprovativos na nuvem, conecte com a sua conta Google.
              </p>

              {error && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  {error}
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-700 space-y-2">
                <p className="font-semibold text-slate-900">Etapas do cadastro:</p>
                <ul className="list-disc pl-4 space-y-1 text-slate-600">
                  <li>Autorizar a ligação da conta Google</li>
                  <li>Preencher o Código do Estudante, Província e Distrito</li>
                  <li>Seleccionar a Instituição de Ensino Superior e Curso</li>
                  <li>Definir a Senha de Acesso com protecção MFA</li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleGoogleAction}
                  disabled={googleLoading}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#2392b8] hover:bg-[#1d81a3] rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2.5 shadow-xs disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {googleLoading
                      ? 'A abrir janela Google...'
                      : 'Conectar com Google e Iniciar Cadastro'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCreateAccountModal(false)}
                  className="w-full py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer text-center"
                >
                  Cancelar e Voltar ao Login
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal do Administrador para Registar Diretores de Curso por NUIT */}
      <DirectorOnboardingModal
        isOpen={showAdminModal}
        onClose={() => setShowAdminModal(false)}
      />
    </div>
  );
}
