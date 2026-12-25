import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Database,
  Globe,
  GraduationCap,
  HelpCircle,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView } from '../types/academic';
import { DirectorCourseView } from './DirectorCourseView';
import { DirectorSubjectsView } from './DirectorSubjectsView';
import { DirectorCurriculumUploadView } from './DirectorCurriculumUploadView';
import { DirectorLecturersView } from './DirectorLecturersView';
import { DirectorReportsView } from './DirectorReportsView';
import { InstitutionLogo } from './InstitutionLogo';
import { MozambiqueIesDirectoryPanel } from './MozambiqueIesDirectoryPanel';
import { PageBackButton } from './PageBackButton';
import { PWAInstallButton } from './PWAInstallButton';
import { LiveWeatherPill } from './LiveWeatherPill';
import { DirectorPersonalDataModal } from './DirectorPersonalDataModal';
import { AboutAndSupportModal } from './AboutAndSupportModal';
import { CollaboratorProfileModal } from './CollaboratorProfileModal';
import { ChangePasswordModal } from './ChangePasswordModal';
import { ConnectedUserDropdown } from './ConnectedUserDropdown';

interface DirectorNavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

export function DirectorWorkspaceShell() {
  const {
    directorProfile,
    courseManagement,
    logoutDirector,
    switchRole,
    lecturers,
    subjectAssignments,
    curriculum,
    dbConnected,
    dbSyncing,
    signInWithGoogle,
    syncAllDataToFirestore,
  } = useAcademic();

  const [activeView, setActiveView] = useState<AppView>('director_course');
  const [viewHistory, setViewHistory] = useState<AppView[]>(['director_course']);
  const [isSidebarMinimized, setIsSidebarMinimized] = useState(false);

  const handleNavigate = (view: AppView) => {
    setViewHistory((prev) => {
      if (prev[prev.length - 1] === view) return prev;
      return [...prev.slice(-24), view];
    });
    setActiveView(view);
  };

  const handleBack = () => {
    if (viewHistory.length > 1) {
      const nextHistory = viewHistory.slice(0, -1);
      setViewHistory(nextHistory);
      setActiveView(nextHistory[nextHistory.length - 1]);
      return;
    }
    setActiveView('director_course');
    setViewHistory(['director_course']);
  };

  const navItems: DirectorNavItem[] = [
    {
      id: 'director_course',
      label: 'Gestão do Curso',
      icon: Building2,
      description: 'Regulamento, regime e parâmetros curriculares',
    },
    {
      id: 'director_subjects',
      label: 'Cadeiras do Plano Curricular',
      icon: BookOpen,
      description: `${curriculum.length} disciplinas cadastradas no plano`,
    },
    {
      id: 'director_curriculum',
      label: 'Carregar / Gerir Plano Curricular',
      icon: BookOpen,
      description: 'Importar CSV, TXT, PDF ou aplicar modelos',
    },
    {
      id: 'director_lecturers',
      label: 'Docentes & Atribuição de Cadeiras',
      icon: Users,
      description: `${lecturers.length} docentes · ${subjectAssignments.length} cadeiras atribuídas`,
    },
    {
      id: 'director_reports',
      label: 'Relatório por Nível',
      icon: BarChart3,
      description: 'Taxas de aprovação e notas oficiais por nível',
    },
    {
      id: 'director_ies',
      label: 'IES de Moçambique',
      icon: Globe,
      description: 'Directório por província, distrito e natureza',
    },
  ];

  const getDirectorLabel = (view: AppView): string =>
    navItems.find((n) => n.id === view)?.label || 'Gestão do Curso';
  const showBackButton = activeView !== 'director_course' || viewHistory.length > 1;
  const previousView =
    viewHistory.length > 1
      ? viewHistory[viewHistory.length - 2]
      : activeView !== 'director_course'
        ? 'director_course'
        : undefined;

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditPersonalDataOpen, setIsEditPersonalDataOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isCollaboratorModalOpen, setIsCollaboratorModalOpen] = useState(false);
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const [isAboutSupportOpen, setIsAboutSupportOpen] = useState(false);

  const directorInitials = (() => {
    const parts = (directorProfile.fullName || 'DC').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  })();

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
        return;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        return;
      }
    } catch {
      // Fallback for iframe environments
    }
    setIsSidebarMinimized((prev) => !prev);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      {/* Top Header Oficial da Direção */}
      <header className="sticky top-0 z-40 bg-[#040b1d] text-white border-b border-slate-800/80 pl-1.5 pr-3 lg:pl-2 lg:pr-4 py-2 shadow-md">
        <div className="w-full flex items-center justify-between gap-2.5">
          {/* Logo e Identificação Institucional mais à esquerda */}
          <div className="flex items-center gap-2 min-w-0">
            <InstitutionLogo
              logoUrl="/assets/aistudio/SIGPA_517fff9d.png"
              size="md"
              shape="rounded"
              className="border-amber-400 bg-white shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold tracking-wide text-white whitespace-nowrap">
                  SIGPA
                </span>
                <span className="hidden xl:inline text-[11px] font-medium text-blue-200/90 whitespace-nowrap">
                  · Sistema de Gestão do Percurso Académico
                </span>
              </div>
              <h1 className="text-xs sm:text-sm font-bold text-white truncate leading-tight mt-0.5 max-w-[200px] xl:max-w-[260px]">
                {courseManagement.courseName}
              </h1>
              <p className="text-[10px] text-slate-300 truncate hidden lg:block max-w-[220px] xl:max-w-[280px]">
                {courseManagement.universityName} · {courseManagement.facultyName}
              </p>
            </div>
          </div>

          {/* Centro: Rectângulo Oficial de Hora, Data e Clima */}
          <div className="hidden md:flex items-center justify-center shrink-0">
            <LiveWeatherPill compact />
          </div>

          {/* Direita: Cápsula do Diretor + Barra de Acções */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" className="hidden xl:inline-flex" />

            {/* Cápsula do Diretor — Ao clicar abre todos os dados pessoais e foto para editar */}
            <button
              type="button"
              onClick={() => setIsEditPersonalDataOpen(true)}
              title="Clique para abrir e editar todos os dados pessoais e fotografia do Diretor"
              aria-label="Editar dados pessoais e fotografia do Diretor"
              className="hidden sm:flex items-center gap-2.5 rounded-full bg-[#091630] hover:bg-[#0e1f42] border border-slate-700/80 hover:border-amber-400/80 pl-1.5 pr-3 py-1 transition-all cursor-pointer group"
            >
              <div className="relative w-8 h-8 rounded-full bg-[#11254d] border border-blue-400/60 group-hover:border-amber-400 text-white flex items-center justify-center shrink-0 overflow-hidden">
                {directorProfile.avatarUrl ? (
                  <img
                    src={directorProfile.avatarUrl}
                    alt={directorProfile.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] font-extrabold tracking-tight">{directorInitials}</span>
                )}
                <span
                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#091630]"
                  aria-hidden="true"
                />
              </div>
              <div className="min-w-0 text-left leading-tight">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-white group-hover:text-amber-300 transition-colors truncate max-w-[130px] xl:max-w-[165px]">
                  {directorProfile.fullName}
                </p>
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-400 whitespace-nowrap">
                  DIRETOR · NUIT {directorProfile.nuit || 'CURSO'}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-400 shrink-0" />
            </button>

            <div className="flex items-center gap-1 rounded-xl border border-slate-700/75 bg-[#081329] p-1">
              <button
                type="button"
                disabled={dbSyncing}
                onClick={async () => {
                  try {
                    if (!dbConnected) {
                      await signInWithGoogle();
                    }
                    await syncAllDataToFirestore();
                  } catch {
                    // handled by auth flow
                  }
                }}
                title={
                  dbSyncing
                    ? 'A sincronizar base de dados...'
                    : dbConnected
                      ? 'Sincronizar Base de Dados'
                      : 'Ligar e Sincronizar Base de Dados'
                }
                aria-label="Sincronizar Base de Dados"
                className="w-8 h-8 rounded-lg border border-blue-500/55 bg-blue-950/40 text-blue-400 hover:bg-blue-900/50 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${dbSyncing ? 'animate-spin text-amber-300' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => handleNavigate('director_ies')}
                title={dbConnected ? 'Base de Dados Ligada · Directório IES' : 'Directório IES / Base de Dados'}
                aria-label="Directório IES / Base de Dados"
                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                  dbConnected
                    ? 'border-sky-400/70 bg-sky-950/50 text-sky-300 hover:bg-sky-900/50'
                    : 'border-sky-500/45 bg-sky-950/35 text-sky-300 hover:bg-sky-900/50'
                }`}
              >
                <Database className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsSidebarMinimized((prev) => !prev)}
                title={isSidebarMinimized ? 'Expandir menu lateral' : 'Minimizar menu lateral'}
                aria-label="Minimizar menu lateral"
                className="hidden sm:flex w-8 h-8 rounded-lg border border-amber-500/55 bg-amber-950/35 text-amber-400 hover:bg-amber-900/50 items-center justify-center transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleFullscreen}
                title={isFullscreen ? 'Restaurar ecrã' : 'Expandir ecrã'}
                aria-label="Alternar ecrã inteiro"
                className="hidden sm:flex w-8 h-8 rounded-lg border border-emerald-500/55 bg-emerald-950/35 text-emerald-400 hover:bg-emerald-900/50 items-center justify-center transition-colors cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {/* Sobre o Sistema e Suporte Técnico */}
              <button
                type="button"
                onClick={() => setIsAboutSupportOpen(true)}
                title="Sobre o Sistema e Suporte Técnico"
                aria-label="Sobre o Sistema e Suporte Técnico"
                className="w-8 h-8 rounded-lg border border-purple-500/55 bg-purple-950/35 text-purple-300 hover:bg-purple-900/50 hover:text-purple-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={logoutDirector}
                title="Terminar Sessão"
                aria-label="Terminar Sessão"
                className="w-8 h-8 rounded-lg border border-red-500/60 bg-red-950/35 text-red-400 hover:bg-red-900/60 hover:text-red-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal com Sidebar da Direção */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto px-4 lg:px-8 py-6 gap-6">
        {/* Sidebar Exclusivo da Direção de Curso */}
        <aside
          className={`shrink-0 transition-all duration-200 ${
            isSidebarMinimized ? 'w-16' : 'w-64 lg:w-72'
          }`}
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm sticky top-20 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              {!isSidebarMinimized && (
                <div>
                  <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                    Menu da Direção
                  </h2>
                  <p className="text-[11px] text-slate-500">Gestão e Homologação</p>
                </div>
              )}
              <button
                type="button"
                onClick={() => setIsSidebarMinimized(!isSidebarMinimized)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer mx-auto"
                title={isSidebarMinimized ? 'Expandir Menu' : 'Minimizar Menu'}
              >
                {isSidebarMinimized ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>

            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full text-left p-3 rounded-xl transition-all cursor-pointer flex items-center gap-3 ${
                      isActive
                        ? 'bg-blue-900 text-white shadow-sm'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-500'}`} />
                    {!isSidebarMinimized && (
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight truncate">{item.label}</p>
                        <p className={`text-[10px] mt-0.5 truncate ${isActive ? 'text-blue-200' : 'text-slate-500'}`}>
                          {item.description}
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </nav>

            {!isSidebarMinimized && (
              <div className="pt-4 border-t border-slate-100 text-[11px] text-slate-500 space-y-2">
                <div className="p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl space-y-1 text-amber-950">
                  <p className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                    Regras RG04 / RG05
                  </p>
                  <p className="text-[10px] text-amber-900 leading-relaxed">
                    A atribuição de docentes pelo Diretor homologa as turmas e desbloqueia a inscrição semestral dos estudantes.
                  </p>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Área Central de Trabalho do Diretor */}
        <main className="flex-1 min-w-0">
          {showBackButton && (
            <PageBackButton
              onBack={handleBack}
              previousLabel={previousView ? getDirectorLabel(previousView) : undefined}
              currentLabel={getDirectorLabel(activeView)}
            />
          )}
          {activeView === 'director_course' && <DirectorCourseView onNavigate={handleNavigate} />}
          {activeView === 'director_subjects' && <DirectorSubjectsView onNavigate={handleNavigate} />}
          {activeView === 'director_curriculum' && <DirectorCurriculumUploadView onNavigate={handleNavigate} />}
          {activeView === 'director_lecturers' && <DirectorLecturersView onNavigate={handleNavigate} />}
          {activeView === 'director_reports' && <DirectorReportsView onNavigate={handleNavigate} />}
          {activeView === 'director_ies' && <MozambiqueIesDirectoryPanel asPage />}
        </main>
      </div>

      {/* Modal para Editar Todos os Dados Pessoais do Diretor e Fotografia */}
      <DirectorPersonalDataModal
        isOpen={isEditPersonalDataOpen}
        onClose={() => setIsEditPersonalDataOpen(false)}
      />

      {/* Modal Sobre o Sistema e Suporte Técnico */}
      <AboutAndSupportModal
        isOpen={isAboutSupportOpen}
        onClose={() => setIsAboutSupportOpen(false)}
      />
    </div>
  );
}
