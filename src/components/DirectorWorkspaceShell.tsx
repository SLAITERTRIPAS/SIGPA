import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Globe,
  GraduationCap,
  LogOut,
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

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      {/* Top Header Oficial da Direção */}
      <header className="sticky top-0 z-40 bg-slate-900 text-white border-b border-amber-500/40 px-4 lg:px-8 py-3 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Logo e Identificação Institucional */}
          <div className="flex items-center gap-3.5 min-w-0">
            <InstitutionLogo
              logoUrl="/assets/unipungue_seal.png"
              size="md"
              shape="circle"
              className="border-amber-400 bg-white shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Docente / Diretor do Curso
                </span>
                {directorProfile.nuit && (
                  <span className="text-[11px] font-mono text-amber-200 font-semibold hidden sm:inline">
                    NUIT: {directorProfile.nuit}
                  </span>
                )}
              </div>
              <h1 className="text-base font-bold text-white truncate leading-tight mt-0.5">
                {courseManagement.courseName}
              </h1>
              <p className="text-[11px] text-slate-300 truncate hidden md:block">
                {courseManagement.universityName} · {courseManagement.facultyName}
              </p>
            </div>
          </div>

          {/* Dados do Diretor e Ações */}
          <div className="flex items-center gap-3 shrink-0">
            <LiveWeatherPill compact className="hidden md:inline-flex" />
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                dbConnected
                  ? 'bg-emerald-600/90 hover:bg-emerald-700 text-white'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>
                {dbSyncing
                  ? 'A sincronizar...'
                  : dbConnected
                    ? 'Sincronizar DB'
                    : 'Ligar Base de Dados'}
              </span>
            </button>
            <PWAInstallButton variant="header" className="hidden sm:inline-flex" />

            <div className="hidden lg:flex flex-col text-right">
              <span className="text-xs font-bold text-slate-100">{directorProfile.fullName}</span>
              <span className="text-[11px] font-mono text-amber-300/90">{directorProfile.email}</span>
            </div>

            <button
              type="button"
              onClick={logoutDirector}
              title="Terminar Sessão"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Terminar Sessão</span>
            </button>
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
    </div>
  );
}
