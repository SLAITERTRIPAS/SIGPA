import React, { useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Building2,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  History,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessageSquare,
  Table2,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView } from '../types/academic';
import { AcademicHistoryView } from './AcademicHistoryView';
import { CurriculumView } from './CurriculumView';
import { ExamsScheduleView } from './ExamsScheduleView';
import { GradesAssessmentsView } from './GradesAssessmentsView';
import { InstitutionProfileView } from './InstitutionProfileView';
import { LevelCadernetaPanel } from './LevelCadernetaPanel';
import { LevelSemesterNavigator } from './LevelSemesterNavigator';
import { OverviewDashboard } from './OverviewDashboard';
import { SemesterClosureView } from './SemesterClosureView';
import { SemesterEnrollmentView } from './SemesterEnrollmentView';
import { StudentProfileView } from './StudentProfileView';
import { SubjectsLecturersView } from './SubjectsLecturersView';
import { TakenCoursesView } from './TakenCoursesView';
import { CourseChatView } from './CourseChatView';
import { MemoriaDescritivaView } from './MemoriaDescritivaView';
import { WorkspaceHeader } from './WorkspaceHeader';
import { InstitutionBackgroundWatermark, InstitutionLogo } from './InstitutionLogo';
import { PageBackButton } from './PageBackButton';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function WorkspaceShell() {
  const {
    profile,
    alerts,
    studentActiveMenu,
    setStudentActiveMenu,
    logout,
  } = useAcademic();
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [navHistory, setNavHistory] = useState<Array<{ view: AppView; studentMenu?: string }>>([
    { view: 'overview' },
  ]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isExpandedViewport, setIsExpandedViewport] = useState(false);

  if (!profile) return null;

  const criticalAlertCount = alerts.filter((a) => a.severity === 'error' || a.severity === 'warning').length;

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Painel Geral', icon: LayoutDashboard, badge: criticalAlertCount || undefined },
    { id: 'caderneta', label: 'Caderneta do Nível', icon: Table2 },
    { id: 'student_profile', label: 'Perfil do Estudante', icon: UserCircle2 },
    { id: 'institution_profile', label: 'Perfil da Instituição', icon: Building2 },
    { id: 'curriculum', label: 'Plano Curricular', icon: BookOpen },
    { id: 'enrollment', label: 'Inscrição Semestral', icon: FileCheck2 },
    { id: 'subjects', label: 'Cadeiras e Docentes', icon: Users },
    { id: 'exams', label: 'Horários de Exames', icon: Calendar },
    { id: 'grades', label: 'Avaliações e Notas', icon: ClipboardList },
    { id: 'taken_courses', label: 'Cadeiras Já Feitas', icon: ListChecks },
    { id: 'course_chat', label: 'Chat do Curso (SMS)', icon: MessageSquare },
    { id: 'memoria_descritiva', label: 'Memória Descritiva', icon: BookMarked },
    { id: 'closure', label: 'Encerramento', icon: CheckSquare },
    { id: 'history', label: 'Histórico Académico', icon: History },
  ];

  const studentSubMenuItems = [
    { id: 'portal', label: 'Portal do Estudante' },
    { id: 'frequencia', label: 'Notas de Frequência' },
    { id: 'exames', label: 'Exames' },
    { id: 'financeira', label: 'Situação Financeira' },
    { id: 'docentes', label: 'Avaliação Corpo Docente' },
    { id: 'inscricoes', label: 'Inscrições' },
    { id: 'horarios', label: 'Horários' },
    { id: 'material', label: 'Material Académico' },
    { id: 'emolumentos', label: 'Pagamento Emolumentos' },
    { id: 'dados', label: 'Visualizar Dados' },
    { id: 'curriculo', label: 'Ver Plano Curricular' },
    { id: 'calendario_exames', label: 'Calendário de Exames' },
  ];

  const getPageLabel = (entry: { view: AppView; studentMenu?: string }): string => {
    const baseLabel = navItems.find((n) => n.id === entry.view)?.label || 'Painel Geral';
    if (entry.view === 'student_profile' && entry.studentMenu && entry.studentMenu !== 'portal') {
      const subLabel = studentSubMenuItems.find((s) => s.id === entry.studentMenu)?.label;
      if (subLabel) return `${baseLabel} · ${subLabel}`;
    }
    return baseLabel;
  };

  const handleSelect = (view: AppView) => {
    setNavHistory((prev) => {
      const last = prev[prev.length - 1];
      const nextMenu = view === 'student_profile' ? studentActiveMenu : undefined;
      if (last && last.view === view && last.studentMenu === nextMenu) {
        return prev;
      }
      return [...prev.slice(-24), { view, studentMenu: nextMenu }];
    });
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const handleSelectStudentSubMenu = (subId: string) => {
    setNavHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.view === 'student_profile' && last.studentMenu === subId) {
        return prev;
      }
      return [...prev.slice(-24), { view: 'student_profile', studentMenu: subId }];
    });
    setActiveView('student_profile');
    setStudentActiveMenu(subId);
    setMobileMenuOpen(false);
  };

  const handleBack = () => {
    if (navHistory.length > 1) {
      const nextHistory = navHistory.slice(0, -1);
      const target = nextHistory[nextHistory.length - 1];
      setNavHistory(nextHistory);
      setActiveView(target.view);
      if (target.view === 'student_profile' && target.studentMenu) {
        setStudentActiveMenu(target.studentMenu);
      }
      return;
    }
    if (activeView === 'student_profile' && studentActiveMenu !== 'portal') {
      setStudentActiveMenu('portal');
      return;
    }
    setActiveView('overview');
    setNavHistory([{ view: 'overview' }]);
  };

  const showBackButton = activeView !== 'overview' || navHistory.length > 1;

  const currentEntry =
    activeView === 'student_profile'
      ? { view: activeView, studentMenu: studentActiveMenu }
      : { view: activeView };
  const previousEntry =
    navHistory.length > 1
      ? navHistory[navHistory.length - 2]
      : activeView !== 'overview'
        ? { view: 'overview' as AppView }
        : undefined;

  return (
    <div className="min-h-screen bg-slate-50 flex print:block print:bg-white print:min-h-0">
      {/* Sidebar Desktop (Fixo) */}
      {!isExpandedViewport && (
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-slate-900 text-slate-100 shrink-0 fixed inset-y-0 left-0 z-50 no-print overflow-y-auto">
        <div className="px-4 py-4 border-b border-slate-800 flex items-center gap-3">
          <InstitutionLogo
            size="sm"
            shape="circle"
            className="border-amber-400/50 bg-white shrink-0"
          />
          <div className="min-w-0 flex-1">
            <span
              className="block text-sm font-semibold tracking-tight text-white leading-tight line-clamp-2"
              title={profile.universityName}
            >
              {profile.universityName}
            </span>
            <span className="block text-[10px] font-mono text-amber-300/90 uppercase tracking-wider truncate mt-0.5">
              {profile.universityAcronym}
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const isStudentProfile = item.id === 'student_profile';
            return (
              <React.Fragment key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-blue-900 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="text-xs font-mono tabular-nums text-amber-300 font-semibold">
                      {item.badge}
                    </span>
                  )}
                </button>

                {isStudentProfile && activeView === 'student_profile' && (
                  <div className="pl-6 pr-2 py-1 space-y-1">
                    {studentSubMenuItems.map((sub) => {
                      const isSubActive = studentActiveMenu === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSelectStudentSubMenu(sub.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer truncate ${
                            isSubActive
                              ? 'bg-blue-800 text-white font-semibold'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                          }`}
                        >
                          · {sub.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <button
            type="button"
            onClick={() => {
              handleSelect('student_profile');
              setStudentActiveMenu('dados');
            }}
            title="Clique para ver e editar os dados pessoais do estudante"
            className="w-full flex items-center gap-2.5 text-left p-1.5 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer group"
          >
            <InstitutionLogo size="xs" shape="circle" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-white group-hover:text-amber-300 transition-colors truncate">
                {profile.fullName}
              </p>
              <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                {profile.universityAcronym} · {profile.studentNumber}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={logout}
            className="mt-3 w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Terminar Sessão</span>
          </button>
        </div>
      </aside>
      )}

      {/* Seta flutuante entre o submenu lateral esquerdo e a área principal para minimizar/ocultar ou mostrar */}
      <button
        type="button"
        onClick={() => setIsExpandedViewport((prev) => !prev)}
        title={isExpandedViewport ? 'Mostrar submenu lateral' : 'Minimizar / ocultar submenu lateral'}
        aria-label={isExpandedViewport ? 'Mostrar submenu lateral' : 'Minimizar / ocultar submenu lateral'}
        className={`hidden lg:flex items-center justify-center fixed top-24 z-50 w-6 h-12 bg-slate-900 hover:bg-blue-900 text-slate-100 border border-slate-700 shadow-md transition-all duration-200 cursor-pointer no-print ${
          isExpandedViewport
            ? 'left-0 rounded-r-lg border-l-0'
            : 'left-64 -translate-x-1/2 rounded-full'
        }`}
      >
        {isExpandedViewport ? (
          <ChevronRight className="w-4 h-4" />
        ) : (
          <ChevronLeft className="w-4 h-4" />
        )}
      </button>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-100 flex flex-col h-full">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                <InstitutionLogo
                  size="sm"
                  shape="circle"
                  className="border-amber-400/50 bg-white shrink-0"
                />
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-white leading-tight line-clamp-2">
                    {profile.universityName}
                  </span>
                  <span className="block text-[10px] font-mono text-amber-300/90 uppercase tracking-wider truncate">
                    {profile.universityAcronym}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const isStudentProfile = item.id === 'student_profile';
                return (
                  <React.Fragment key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-900 text-white'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="text-xs font-mono tabular-nums text-amber-300">
                          {item.badge}
                        </span>
                      )}
                    </button>

                    {isStudentProfile && activeView === 'student_profile' && (
                      <div className="pl-6 pr-2 py-1 space-y-1">
                        {studentSubMenuItems.map((sub) => {
                          const isSubActive = studentActiveMenu === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => handleSelectStudentSubMenu(sub.id)}
                              className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer truncate ${
                                isSubActive
                                  ? 'bg-blue-800 text-white font-semibold'
                                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                              }`}
                            >
                              · {sub.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                type="button"
                onClick={logout}
                className="w-full inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Terminar Sessão</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content (com margem esquerda para o sidebar fixo) */}
      <div className={`flex-1 flex flex-col min-w-0 relative transition-all duration-200 ${isExpandedViewport ? 'lg:pl-0' : 'lg:pl-64'} print:block print:pl-0`}>
        <InstitutionBackgroundWatermark mode="viewport" />
        <WorkspaceHeader
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={handleSelect}
          isExpandedViewport={isExpandedViewport}
          onToggleExpandedViewport={() => setIsExpandedViewport((prev) => !prev)}
        />

        <LevelSemesterNavigator />

        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 print:max-w-none print:px-0 print:py-0">
          {showBackButton && (
            <PageBackButton
              onBack={handleBack}
              previousLabel={previousEntry ? getPageLabel(previousEntry) : undefined}
              currentLabel={getPageLabel(currentEntry)}
            />
          )}
          {activeView === 'overview' && <OverviewDashboard onNavigate={handleSelect} />}
          {activeView === 'caderneta' && <LevelCadernetaPanel onNavigate={handleSelect} />}
          {activeView === 'student_profile' && <StudentProfileView onNavigate={handleSelect} />}
          {activeView === 'institution_profile' && <InstitutionProfileView onNavigate={handleSelect} />}
          {activeView === 'curriculum' && <CurriculumView onNavigate={handleSelect} />}
          {activeView === 'enrollment' && <SemesterEnrollmentView onNavigate={handleSelect} />}
          {activeView === 'subjects' && <SubjectsLecturersView onNavigate={handleSelect} />}
          {activeView === 'exams' && <ExamsScheduleView onNavigate={handleSelect} />}
          {activeView === 'grades' && <GradesAssessmentsView onNavigate={handleSelect} />}
          {activeView === 'taken_courses' && <TakenCoursesView onNavigate={handleSelect} />}
          {activeView === 'course_chat' && <CourseChatView />}
          {activeView === 'memoria_descritiva' && <MemoriaDescritivaView />}
          {activeView === 'closure' && <SemesterClosureView onNavigate={handleSelect} />}
          {activeView === 'history' && <AcademicHistoryView />}
        </main>
      </div>
    </div>
  );
}
