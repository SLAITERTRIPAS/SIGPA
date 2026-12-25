import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  HelpCircle,
  Info,
  LogOut,
  Maximize2,
  Menu,
  Minimize2,
  Minus,
  RefreshCw,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { useLiveWeather } from '../context/LiveWeatherContext';
import { AppView } from '../types/academic';
import { LiveWeatherPill } from './LiveWeatherPill';
import { PWAInstallButton } from './PWAInstallButton';
import { StudentPersonalDataModal } from './StudentPersonalDataModal';
import { AboutAndSupportModal } from './AboutAndSupportModal';
import { CollaboratorProfileModal } from './CollaboratorProfileModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { ConnectedUserDropdown } from './ConnectedUserDropdown';

function getUserInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ES';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function WorkspaceHeader({
  onOpenMobileMenu,
  onNavigate,
  isExpandedViewport,
  onToggleExpandedViewport,
}: {
  onOpenMobileMenu: () => void;
  onNavigate: (view: AppView) => void;
  isExpandedViewport: boolean;
  onToggleExpandedViewport: () => void;
}) {
  const {
    profile,
    alerts,
    curriculum,
    semesters,
    subjects,
    history,
    dbConnected,
    logout,
  } = useAcademic();

  const {
    weather,
    locationTitle,
    openWeatherModal,
    activateLocator,
    registerProfileFallback,
  } = useLiveWeather();

  const [openPopover, setOpenPopover] = useState<'profile' | 'alerts' | 'database' | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditPersonalDataOpen, setIsEditPersonalDataOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isCollaboratorModalOpen, setIsCollaboratorModalOpen] = useState(false);
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const [isAboutSupportOpen, setIsAboutSupportOpen] = useState(false);
  const [aboutSupportTab, setAboutSupportTab] = useState<'about' | 'support'>('about');

  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Regista o perfil apenas como fallback offline caso GPS e IP estejam indisponíveis
  useEffect(() => {
    if (!profile) return;
    registerProfileFallback(
      profile.provinceName,
      profile.districtName,
      profile.universityName
    );
  }, [profile?.provinceName, profile?.districtName, profile?.universityName, profile, registerProfileFallback]);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  if (!profile) return null;

  const criticalAlerts = alerts.filter(
    (a) => a.severity === 'error' || a.severity === 'warning'
  );
  const initials = getUserInitials(profile.fullName);

  const handleSync = () => {
    setSyncing(true);
    activateLocator({ showFeedback: false, forceFresh: true });
    setTimeout(() => {
      setSyncing(false);
      setSyncNotice(true);
      setTimeout(() => setSyncNotice(false), 2200);
    }, 550);
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        return;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        return;
      }
    } catch {
      // Fallback for embedded iframe environments
    }
    onToggleExpandedViewport();
  };

  const handleExportDatabaseJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      student: {
        fullName: profile.fullName,
        studentNumber: profile.studentNumber,
        universityName: profile.universityName,
        universityAcronym: profile.universityAcronym,
        facultyName: profile.facultyName,
        courseName: profile.courseName,
        academicDegree: profile.academicDegree,
        currentSemester: profile.currentSemester,
      },
      curriculum,
      semesters,
      subjects,
      history,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `percurso_academico_${profile.studentNumber || 'dados'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setOpenPopover(null);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#040b1d] text-white border-b border-slate-800/80 pl-1.5 pr-3 sm:pl-2 sm:pr-4 py-2 no-print shadow-md">
      <div className="w-full flex items-center justify-between gap-2.5">
        {/* Esquerda: Menu móvel + Logotipo SIGPA e Nome do Sistema mais à esquerda */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-1.5 text-slate-200 hover:text-white hover:bg-slate-800/70 rounded-lg cursor-pointer shrink-0"
            aria-label="Abrir menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-700 p-0.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
              <img
                src="/assets/aistudio/SIGPA_517fff9d.png"
                alt="SIGPA"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-xs font-extrabold tracking-wide text-white whitespace-nowrap">
                SIGPA
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-blue-200/90 truncate max-w-[180px] xl:max-w-[235px]">
                Sistema de Gestão do Percurso Académico
              </span>
            </div>
            <button
              type="button"
              onClick={openWeatherModal}
              title={locationTitle}
              className="md:hidden inline-flex items-center gap-1 px-2 py-1 rounded-md border border-amber-400/70 bg-[#07132a] text-[11px] font-semibold text-amber-300 tabular-nums cursor-pointer"
            >
              <Sun className="w-3 h-3 text-amber-400 shrink-0" />
              <span>{weather ? `${weather.temp}°C` : '—'}</span>
            </button>

            {/* Botão de Perfil Rápido no Mobile */}
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((prev) => !prev)}
              title="Menu do Utilizador Conectado"
              aria-label="Menu do Utilizador Conectado"
              className="sm:hidden inline-flex items-center p-0.5 rounded-full bg-[#091630] border border-slate-700 text-white cursor-pointer"
            >
              <div className="relative w-7 h-7 rounded-full bg-[#11254d] border border-blue-400/60 text-white flex items-center justify-center shrink-0 overflow-hidden">
                {profile.photoUrl ? (
                  <img
                    src={profile.photoUrl}
                    alt={profile.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[10px] font-extrabold">{initials}</span>
                )}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#091630] ${
                    dbConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </div>
            </button>
          </div>
        </div>

        {/* Centro: Retângulo Oficial de Horas/Minutos/Segundos, Dia da Semana, Data e Clima (Máx/Mín) */}
        <div className="hidden md:flex items-center justify-center shrink-0">
          <LiveWeatherPill compact />
        </div>

        {/* Direita: Cápsula do Utilizador + Barra Unificada de Botões */}
        <div className="flex items-center gap-2 shrink-0 relative" ref={popoverRef}>
          {/* Cápsula de Perfil do Estudante — Ao clicar mostra menu Utilizador Conectado */}
          <button
            type="button"
            onClick={() => setIsUserMenuOpen((prev) => !prev)}
            title="Clique para ver o menu do Utilizador Conectado"
            aria-label="Abrir menu do Utilizador Conectado"
            aria-expanded={isUserMenuOpen}
            className="hidden sm:flex items-center gap-2.5 rounded-full bg-[#091630] hover:bg-[#0e1f42] border border-slate-700/80 hover:border-amber-400/80 pl-1.5 pr-3 py-1 transition-all cursor-pointer group"
          >
            <div className="relative w-8 h-8 rounded-full bg-[#11254d] border border-blue-400/60 group-hover:border-amber-400 text-white flex items-center justify-center shrink-0 overflow-hidden">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[11px] font-extrabold tracking-tight">{initials}</span>
              )}
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#091630] ${
                  dbConnected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0 text-left leading-tight">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-white group-hover:text-amber-300 transition-colors truncate max-w-[130px] xl:max-w-[165px]">
                {profile.fullName}
              </p>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-400 whitespace-nowrap">
                ON-LINE · EST. {profile.studentNumber}
              </p>
            </div>

            <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-400 shrink-0" />
          </button>

          {/* Menu Utilizador Conectado conforme solicitação do usuário */}
          <ConnectedUserDropdown
            isOpen={isUserMenuOpen}
            onClose={() => setIsUserMenuOpen(false)}
            userName={profile.fullName}
            userRoleLabel={`ESTUDANTE · CÓD. ${profile.studentNumber}`}
            userPhotoUrl={profile.photoUrl}
            userInitials={initials}
            onOpenCollaboratorData={() => setIsCollaboratorModalOpen(true)}
            onOpenChangePassword={() => setIsChangePasswordModalOpen(true)}
            onLogout={logout}
          />

          {/* Barra Unificada de Acções do Sistema */}
          <div className="flex items-center gap-1 rounded-xl border border-slate-700/75 bg-[#081329] p-1">
            {/* Alertas */}
            <button
              type="button"
              onClick={() =>
                setOpenPopover(openPopover === 'alerts' ? null : 'alerts')
              }
              title="Alertas e Notificações Académicas"
              aria-label="Alertas e Notificações Académicas"
              className={`relative w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                openPopover === 'alerts'
                  ? 'border-amber-400 bg-amber-900/50 text-amber-300'
                  : 'border-amber-500/45 bg-amber-950/30 text-amber-300 hover:bg-amber-900/50'
              }`}
            >
              <Bell className="w-4 h-4" />
              {criticalAlerts.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[15px] h-3.5 px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                  {criticalAlerts.length}
                </span>
              )}
            </button>

            <PWAInstallButton variant="header" className="hidden xl:inline-flex" />

            {/* Sincronizar */}
            <button
              type="button"
              onClick={handleSync}
              title={syncNotice ? 'Sincronizado com sucesso' : 'Sincronizar dados académicos'}
              aria-label="Sincronizar dados académicos"
              className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                syncNotice
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-300'
                  : 'border-blue-500/55 bg-blue-950/40 text-blue-400 hover:bg-blue-900/50'
              }`}
            >
              {syncNotice ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin text-amber-300' : ''}`} />
              )}
            </button>

            {/* Base de Dados / Exportação */}
            <button
              type="button"
              onClick={() =>
                setOpenPopover(openPopover === 'database' ? null : 'database')
              }
              title="Base de Dados e Exportação"
              aria-label="Base de Dados e Exportação"
              className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                openPopover === 'database'
                  ? 'border-sky-400 bg-sky-900/60 text-sky-200'
                  : 'border-sky-500/50 bg-sky-950/40 text-sky-300 hover:bg-sky-900/50'
              }`}
            >
              <Database className="w-4 h-4" />
            </button>

            {/* Compactar / Restaurar área */}
            <button
              type="button"
              onClick={onToggleExpandedViewport}
              title={
                isExpandedViewport
                  ? 'Restaurar largura padrão'
                  : 'Ajustar área de trabalho'
              }
              aria-label="Ajustar área de trabalho"
              className="hidden sm:flex w-8 h-8 rounded-lg border border-amber-500/55 bg-amber-950/35 text-amber-400 hover:bg-amber-900/50 items-center justify-center transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>

            {/* Expandir Ecrã Inteiro */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={
                isFullscreen || isExpandedViewport
                  ? 'Restaurar visualização padrão'
                  : 'Expandir ecrã de trabalho'
              }
              aria-label="Alternar ecrã inteiro"
              className="hidden sm:flex w-8 h-8 rounded-lg border border-emerald-500/55 bg-emerald-950/35 text-emerald-400 hover:bg-emerald-900/50 items-center justify-center transition-colors cursor-pointer"
            >
              {isFullscreen || isExpandedViewport ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {/* Sobre o Sistema e Suporte Técnico */}
            <button
              type="button"
              onClick={() => {
                setAboutSupportTab('about');
                setIsAboutSupportOpen(true);
              }}
              title="Sobre o Sistema e Suporte Técnico"
              aria-label="Sobre o Sistema e Suporte Técnico"
              className="w-8 h-8 rounded-lg border border-purple-500/55 bg-purple-950/35 text-purple-300 hover:bg-purple-900/50 hover:text-purple-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Terminar Sessão */}
            <button
              type="button"
              onClick={logout}
              title="Terminar Sessão"
              aria-label="Terminar Sessão"
              className="w-8 h-8 rounded-lg border border-red-500/60 bg-red-950/35 text-red-400 hover:bg-red-900/60 hover:text-red-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Popover: Perfil Rápido do Estudante */}
          {openPopover === 'profile' && (
            <div className="absolute right-0 top-12 w-80 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Perfil do Estudante
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenPopover(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900">{profile.fullName}</p>
                  <p className="text-[11px] font-mono text-[#0b4b75]">
                    Código: {profile.studentNumber} · {profile.regime}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {profile.universityAcronym} · {profile.courseName}
                  </p>
                </div>
                <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('student_profile');
                      setOpenPopover(null);
                    }}
                    className="w-full px-3 py-2 bg-[#0b4b75] hover:bg-[#083858] text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Editar Dados & Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('institution_profile');
                      setOpenPopover(null);
                    }}
                    className="w-full px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-lg cursor-pointer"
                  >
                    Perfil da Instituição
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Popover: Alertas Académicos */}
          {openPopover === 'alerts' && (
            <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Alertas Académicos ({alerts.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenPopover(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {alerts.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 text-center">
                    Sem alertas ou pendências activas no momento.
                  </p>
                ) : (
                  alerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        onNavigate(alert.targetView);
                        setOpenPopover(null);
                      }}
                      className="w-full text-left p-3.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 cursor-pointer"
                    >
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          alert.severity === 'error'
                            ? 'text-red-600'
                            : alert.severity === 'warning'
                              ? 'text-amber-600'
                              : 'text-blue-700'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{alert.title}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                          {alert.message}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Popover: Base de Dados e Exportação */}
          {openPopover === 'database' && (
            <div className="absolute right-0 top-12 w-80 bg-white text-slate-900 border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Registos da Base de Dados
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenPopover(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-[11px] text-slate-500">Plano Curricular</p>
                    <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                      {curriculum.length}
                    </p>
                  </div>
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-[11px] text-slate-500">Semestres</p>
                    <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                      {semesters.length}
                    </p>
                  </div>
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-[11px] text-slate-500">Cadeiras Feitas</p>
                    <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                      {subjects.length}
                    </p>
                  </div>
                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-[11px] text-slate-500">Histórico</p>
                    <p className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                      {history.length}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={handleExportDatabaseJson}
                    className="w-full px-3 py-2 bg-blue-900 hover:bg-blue-950 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar Cópia de Segurança (.JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('memoria_descritiva');
                      setOpenPopover(null);
                    }}
                    className="w-full px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-lg cursor-pointer"
                  >
                    Abrir Memória Descritiva
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal para Editar Todos os Dados Pessoais do Usuário Logado e Fotografia */}
      <StudentPersonalDataModal
        isOpen={isEditPersonalDataOpen}
        onClose={() => setIsEditPersonalDataOpen(false)}
      />

      {/* Modal Atualizar Dados do Colaborador (Conforme Anexo image_73e496be.png) */}
      <CollaboratorProfileModal
        isOpen={isCollaboratorModalOpen}
        onClose={() => setIsCollaboratorModalOpen(false)}
      />

      {/* Modal Alterar Palavra-passe (Conforme Anexo image_d63e7571.png) */}
      <ChangePasswordModal
        isOpen={isChangePasswordModalOpen}
        onClose={() => setIsChangePasswordModalOpen(false)}
      />

      {/* Modal Sobre o Sistema e Suporte Técnico */}
      <AboutAndSupportModal
        isOpen={isAboutSupportOpen}
        onClose={() => setIsAboutSupportOpen(false)}
        initialTab={aboutSupportTab}
      />
    </header>
  );
}
