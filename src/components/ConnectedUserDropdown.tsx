import React, { useEffect, useRef } from 'react';
import {
  ChevronRight,
  Key,
  LogOut,
  UserCheck,
  UserCircle2,
  X,
} from 'lucide-react';

interface ConnectedUserDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  userRoleLabel: string;
  userPhotoUrl?: string;
  userInitials: string;
  onOpenCollaboratorData: () => void;
  onOpenChangePassword: () => void;
  onLogout: () => void;
}

export function ConnectedUserDropdown({
  isOpen,
  onClose,
  userName,
  userRoleLabel,
  userPhotoUrl,
  userInitials,
  onOpenCollaboratorData,
  onOpenChangePassword,
  onLogout,
}: ConnectedUserDropdownProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={menuRef}
      className="absolute right-0 top-12 w-72 sm:w-80 bg-white text-slate-900 border border-slate-200/90 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150 no-print"
    >
      {/* Cabeçalho do Menu: Utilizador Conectado */}
      <div className="bg-[#0f173a] text-white px-4 py-3.5 border-b border-blue-900/60 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-10 h-10 rounded-full bg-[#1b2b57] border border-blue-400/60 text-white flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
            {userPhotoUrl ? (
              <img
                src={userPhotoUrl}
                alt={userName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-black text-amber-300 font-mono tracking-tight">
                {userInitials}
              </span>
            )}
            <span
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0f173a]"
              aria-hidden="true"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                Utilizador Conectado
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <p className="text-xs font-bold text-white uppercase tracking-wide truncate max-w-[170px]">
              {userName}
            </p>
            <p className="text-[10px] font-mono text-blue-200/80 truncate">
              {userRoleLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar menu"
          className="p-1 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Itens do Menu Obrigatórios Conforme o Pedido do Usuário */}
      <div className="p-2 space-y-1">
        {/* 1. Atualizar Dados do Colaborador */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCollaboratorData();
          }}
          className="w-full p-2.5 rounded-xl hover:bg-slate-100/90 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-[#14224d] flex items-center justify-center shrink-0 group-hover:bg-[#14224d] group-hover:text-white transition-colors">
              <UserCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 group-hover:text-[#14224d] transition-colors">
                Atualizar Dados do Colaborador
              </p>
              <p className="text-[10.5px] text-slate-500 truncate">
                Processo individual e identificação
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 shrink-0" />
        </button>

        {/* 2. Alterar Palavra-passe */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenChangePassword();
          }}
          className="w-full p-2.5 rounded-xl hover:bg-slate-100/90 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors">
              <Key className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 group-hover:text-amber-800 transition-colors">
                Alterar Palavra-passe
              </p>
              <p className="text-[10.5px] text-slate-500 truncate">
                Credenciais de acesso e idioma
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 shrink-0" />
        </button>

        {/* Linha Divisória */}
        <div className="border-t border-slate-100 my-1" />

        {/* 3. Sair do Sistema */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onLogout();
          }}
          className="w-full p-2.5 rounded-xl hover:bg-red-50 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-100 border border-red-200 text-red-600 flex items-center justify-center shrink-0 group-hover:bg-red-600 group-hover:text-white transition-colors">
              <LogOut className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-red-700 group-hover:text-red-800 transition-colors">
                Sair do Sistema
              </p>
              <p className="text-[10.5px] text-red-500/90 truncate">
                Terminar sessão em segurança
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-red-400 group-hover:text-red-700 shrink-0" />
        </button>
      </div>
    </div>
  );
}
