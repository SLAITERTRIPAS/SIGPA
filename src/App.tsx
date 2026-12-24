import { AcademicProvider, useAcademic } from './context/AcademicContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { StudentOnboarding } from './components/StudentOnboarding';
import { WorkspaceShell } from './components/WorkspaceShell';
import { DirectorWorkspaceShell } from './components/DirectorWorkspaceShell';
import { OfflineIndicator } from './components/OfflineIndicator';

function AcademicRouter() {
  const {
    authReady,
    user,
    loadingData,
    profile,
    isCredentialsConfirmed,
    isRegisteringProfile,
    currentRole,
    isDirectorAuthenticated,
  } = useAcademic();

  if (!authReady || (user && loadingData)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-3.5 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-3.5 w-3/4 bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  // 1. Área Totalmente Separada: Direção do Curso
  if (currentRole === 'director' && isDirectorAuthenticated) {
    return <DirectorWorkspaceShell />;
  }

  // 2. Área do Estudante
  if (!user) {
    return <LoginScreen />;
  }

  if (!profile || isRegisteringProfile) {
    return <StudentOnboarding />;
  }

  if (profile.passwordHash && !isCredentialsConfirmed) {
    return <LoginScreen />;
  }

  return <WorkspaceShell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AcademicProvider>
        <AcademicRouter />
        <OfflineIndicator />
      </AcademicProvider>
    </ErrorBoundary>
  );
}
