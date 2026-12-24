import React, { useState } from 'react';
import { ShieldCheck, X, CheckCircle2, ArrowRight, Mail, Phone, Lock, KeyRound } from 'lucide-react';
import {
  findStudentCredentialByIdentifier,
  saveStudentCredential,
  hashPassword,
  StudentCredentialRecord,
} from '../utils/studentAuth';
import { updateLocalWorkspacePasswordHash } from '../utils/localStudentWorkspace';
import { useAcademic } from '../context/AcademicContext';

interface MfaResetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (msg: string, studentNumber?: string) => void;
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const name = parts[0];
  const domain = parts[1];
  const maskedName = name.length <= 2 ? name[0] + '*' : name[0] + '•••' + name[name.length - 1];
  return `${maskedName}@${domain}`;
}

function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 4) return clean;
  return clean.slice(0, 4) + ' ••• ••' + clean.slice(-2);
}

export function MfaResetModal({ isOpen, onClose, onSuccess }: MfaResetModalProps) {
  const { user, profile, updateStudentProfile } = useAcademic();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [identifier, setIdentifier] = useState('');
  const [matchedRecord, setMatchedRecord] = useState<StudentCredentialRecord | null>(null);
  const [resetStudentCode, setResetStudentCode] = useState('');
  const [sentDestination, setSentDestination] = useState<{ type: 'email' | 'phone'; label: string }>({
    type: 'email',
    label: '',
  });

  const [simulatedToken, setSimulatedToken] = useState('');
  const [enteredToken, setEnteredToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleRequestMfa = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const input = identifier.trim();
    if (!input) {
      setError('Por favor, introduza o seu Email ou Número de Telefone registado.');
      return;
    }

    const isEmail = input.includes('@');
    const isPhone = /^[+\d\s()-]{6,}$/.test(input);

    let record = findStudentCredentialByIdentifier(input);
    if (!record && profile) {
      const norm = input.toLowerCase();
      const digits = norm.replace(/\D/g, '');
      const profDigits = (profile.phone || '').replace(/\D/g, '');
      const matchesProf =
        profile.studentNumber.trim().toLowerCase() === norm ||
        (profile.email || '').trim().toLowerCase() === norm ||
        (digits.length >= 6 && profDigits && (profDigits.includes(digits) || digits.includes(profDigits)));
      if (matchesProf) {
        record = {
          studentNumber: profile.studentNumber.trim().toUpperCase(),
          passwordHash: profile.passwordHash || '',
          fullName: profile.fullName,
          email: profile.email || user?.email || '',
          phone: profile.phone || '',
          uid: profile.uid,
          courseName: profile.courseName,
          universityAcronym: profile.universityAcronym,
          lastLoginAt: new Date().toISOString(),
        };
      }
    }

    if (record) {
      setMatchedRecord(record);
      setResetStudentCode(record.studentNumber);
      if (isPhone && (record.phone || isPhone)) {
        setSentDestination({
          type: 'phone',
          label: maskPhone(record.phone || input),
        });
      } else {
        setSentDestination({
          type: 'email',
          label: maskEmail(record.email || input),
        });
      }
    } else {
      if (!isEmail && !isPhone && input.length < 4) {
        setError(
          'Formato não reconhecido. Introduza um endereço de Email válido (ex.: aluno@unipungue.ac.mz), Número de Telefone (ex.: +258 84 123 4567) ou Código de Estudante.'
        );
        return;
      }

      setMatchedRecord(null);
      setResetStudentCode(!isEmail && !isPhone ? input.toUpperCase() : profile?.studentNumber?.toUpperCase() || '');
      setSentDestination({
        type: isPhone ? 'phone' : 'email',
        label: isPhone ? maskPhone(input) : isEmail ? maskEmail(input) : input.toUpperCase(),
      });
    }

    // Generate 6-digit MFA token
    const token = Math.floor(100000 + Math.random() * 900000).toString();
    setSimulatedToken(token);
    setEnteredToken('');
    setStep(2);
  };

  const handleVerifyMfa = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (enteredToken.trim() !== simulatedToken) {
      setError('Código MFA inválido. Introduza o código de 6 dígitos enviado por SMS/Email.');
      return;
    }
    setStep(3);
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem. Digite novamente.');
      return;
    }

    const studentNum = (matchedRecord?.studentNumber || resetStudentCode).trim().toUpperCase();
    if (!studentNum || studentNum.includes('@')) {
      setError('Indique o seu Código de Estudante para associar a nova senha.');
      return;
    }

    setBusy(true);
    try {
      const newHash = await hashPassword(studentNum, newPassword);

      if (matchedRecord) {
        saveStudentCredential({
          ...matchedRecord,
          studentNumber: studentNum,
          passwordHash: newHash,
        });
      } else {
        saveStudentCredential({
          studentNumber: studentNum,
          passwordHash: newHash,
          fullName: profile?.fullName || 'Estudante',
          email: sentDestination.type === 'email' ? identifier.trim() : profile?.email || `${studentNum.toLowerCase()}@unipungue.ac.mz`,
          phone: sentDestination.type === 'phone' ? identifier.trim() : profile?.phone || '',
          uid: profile?.uid || user?.uid || 'mfa_reset_' + Date.now(),
          courseName: profile?.courseName || 'Licenciatura em Informática Aplicada',
          universityAcronym: profile?.universityAcronym || 'UniPúnguè',
          lastLoginAt: new Date().toISOString(),
        });
      }

      updateLocalWorkspacePasswordHash(studentNum, newHash);

      if (user && profile && profile.studentNumber.trim().toUpperCase() === studentNum) {
        await updateStudentProfile({ passwordHash: newHash }).catch(() => {});
      }

      onSuccess(
        `Senha redefinida com sucesso com Autenticação Multifator (MFA) para ${sentDestination.label}. Pode agora entrar no sistema com o código ${studentNum}.`,
        studentNum
      );
      setStep(1);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao redefinir senha.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full overflow-hidden shadow-xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider">
              Recuperação de Senha — Multifator (MFA)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-medium leading-relaxed">
              {error}
            </div>
          )}

          {/* Passo 1: Informar Email ou Telefone Registado */}
          {step === 1 && (
            <form onSubmit={handleRequestMfa} className="space-y-4">
              <div className="text-xs text-slate-600 leading-relaxed">
                Pode utilizar o <strong>Email</strong> ou o <strong>Número de Telefone</strong> registado na instituição para receber o código de verificação por Multifator (MFA).
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Email ou Número de Telefone Registado *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Ex: estudante@unipungue.ac.mz ou +258 84 123 4567"
                    className="w-full px-3.5 py-2.5 pl-10 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                    {identifier.includes('@') ? (
                      <Mail className="w-4 h-4 text-blue-900" />
                    ) : (
                      <Phone className="w-4 h-4 text-slate-500" />
                    )}
                  </div>
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Também pode indicar o seu Código do Estudante (ex: 11.0588.2021).
                </span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <span>Enviar Código de Verificação MFA</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Passo 2: Verificação do Código de 6 Dígitos */}
          {step === 2 && (
            <form onSubmit={handleVerifyMfa} className="space-y-4">
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 space-y-1.5">
                <div className="flex items-center gap-2">
                  {sentDestination.type === 'phone' ? (
                    <Phone className="w-4 h-4 text-blue-700" />
                  ) : (
                    <Mail className="w-4 h-4 text-blue-700" />
                  )}
                  <p className="font-semibold">
                    Código enviado por {sentDestination.type === 'phone' ? 'SMS' : 'Email'} para:
                  </p>
                </div>
                <p className="font-mono text-sm font-bold text-blue-950 pl-6">
                  {sentDestination.label}
                </p>
                <div className="mt-2 pt-2 border-t border-blue-200/70">
                  <p className="text-[11px] text-blue-800">
                    Código MFA gerado: <strong className="font-mono text-base text-blue-950 tracking-wider ml-1">{simulatedToken}</strong>
                  </p>
                  <p className="text-[10px] text-blue-700 mt-0.5">
                    (Num ambiente de produção, este token de segurança é transmitido exclusivamente pela rede de telecomunicação ou correio eletrónico).
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Introduza o Código MFA de 6 Dígitos *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={enteredToken}
                  onChange={(e) => setEnteredToken(e.target.value)}
                  placeholder="Ex: 489201"
                  className="w-full px-3.5 py-2.5 text-center font-mono text-xl tracking-widest border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900 font-bold"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <span>Validar Código MFA</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* Passo 3: Definição da Nova Senha */}
          {step === 3 && (
            <form onSubmit={handleSaveNewPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>
                  Autenticação Multifator validada com sucesso para{' '}
                  <strong>{sentDestination.label}</strong>.
                </span>
              </div>

              {matchedRecord && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">{matchedRecord.fullName}</p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Código: {matchedRecord.studentNumber} · {matchedRecord.universityAcronym}
                  </p>
                </div>
              )}

              {!matchedRecord && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Código do Estudante *
                  </label>
                  <input
                    type="text"
                    required
                    value={resetStudentCode}
                    onChange={(e) => setResetStudentCode(e.target.value)}
                    placeholder="Ex: 20260419 ou 11.0588.2021"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Nova Senha de Acesso * (mínimo 6 caracteres)
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Confirmar Nova Senha *
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-900"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer disabled:opacity-50 transition-colors shadow-sm"
              >
                {busy ? 'A atualizar senha...' : 'Gravar Nova Senha de Acesso'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
