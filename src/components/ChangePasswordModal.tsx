import React, { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Globe,
  Key,
  Loader2,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ isOpen, onClose }: ChangePasswordModalProps) {
  const { profile, updateStudentProfile } = useAcademic();

  const [language, setLanguage] = useState<'pt' | 'en'>('en');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setSuccess(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!currentPassword) {
      setError('Por favor introduza a sua palavra-passe actual.');
      return;
    }
    if (newPassword.length < 4) {
      setError('A nova palavra-passe deve ter no mínimo 4 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('A confirmação da nova palavra-passe não coincide.');
      return;
    }

    setSaving(true);
    try {
      if (profile && updateStudentProfile) {
        await updateStudentProfile({ passwordHash: newPassword });
      }
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a palavra-passe.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho Escuro Oficial conforme Anexo image_d63e7571.png */}
        <div className="bg-[#0e1b3e] text-white px-5 py-4 border-b border-blue-900/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Key className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-extrabold tracking-wide text-white">
              Alterar Palavra-passe
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulário conforme Anexo image_d63e7571.png */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 flex items-center gap-2 font-semibold">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Palavra-passe actualizada com sucesso!</span>
            </div>
          )}

          {/* Idioma Preferido / Preferred Language */}
          <div className="space-y-1.5 pb-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#14224d] uppercase tracking-wide">
              <Globe className="w-3.5 h-3.5 text-[#2b4c80]" />
              <span>Idioma Preferido / Preferred Language</span>
            </div>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'pt' | 'en')}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#0e1b3e] font-medium"
            >
              <option value="en">English (Inglês)</option>
              <option value="pt">Português (Moçambique)</option>
            </select>

            <p className="text-[11px] text-slate-500 italic leading-snug">
              A preferência linguística é aplicada automaticamente ao sistema e associada ao seu perfil institucional.
            </p>
          </div>

          {/* Palavra-passe Atual */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              Palavra-passe Atual <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Introduza a sua palavra-passe atual"
                className="w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#0e1b3e]"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showCurrent ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Nova Palavra-passe */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              Nova Palavra-passe <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo de 4 caracteres"
                className="w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#0e1b3e]"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showNew ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Confirmar Nova Palavra-passe */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              Confirmar Nova Palavra-passe <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova palavra-passe"
                className="w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm bg-[#f8faff] border border-[#d5dfed] rounded-xl focus:outline-none focus:border-[#0e1b3e]"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showConfirm ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Botão de Submissão Full-Width */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 px-4 bg-[#0e1b3e] hover:bg-[#08122c] text-white font-extrabold text-xs sm:text-sm rounded-xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>A actualizar...</span>
                </>
              ) : (
                <span>Atualizar Palavra-passe</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
