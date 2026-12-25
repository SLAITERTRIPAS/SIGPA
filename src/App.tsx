import { AcademicProvider, useAcademic } from './context/AcademicContext';
import { LiveWeatherProvider } from './context/LiveWeatherContext';
import { PdfPrintProvider } from './context/PdfPrintContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { StudentOnboarding } from './components/StudentOnboarding';
import { WorkspaceShell } from './components/WorkspaceShell';
import { DirectorWorkspaceShell } from './components/DirectorWorkspaceShell';
import { AdminWorkspaceShell } from './components/AdminWorkspaceShell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MandatoryInstallGate } from './components/MandatoryInstallGate';
import { PWAInstallButton } from './components/PWAInstallButton';
import { usePWAInstall } from './hooks/usePWAInstall';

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
    isAdminAuthenticated,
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

  // 0. Área do Administrador do Sistema
  if (isAdminAuthenticated) {
    return <AdminWorkspaceShell />;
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
  const {
    isInstallable,
    isCheckingInstallPrompt,
    isInstalled,
    sessionAcknowledged,
    isIOS,
    isAndroid,
    isDesktop,
    desktopOS,
    isInIframe,
    install,
    acknowledgeManualInstall,
  } = usePWAInstall();

  return (
    <ErrorBoundary>
      <LiveWeatherProvider>
        {!isInstalled && !sessionAcknowledged ? (
          <MandatoryInstallGate
            isInstallable={isInstallable}
            isCheckingInstallPrompt={isCheckingInstallPrompt}
            isIOS={isIOS}
            isAndroid={isAndroid}
            isDesktop={isDesktop}
            desktopOS={desktopOS}
            isInIframe={isInIframe}
            onInstall={install}
            onAcknowledgeManualInstall={acknowledgeManualInstall}
          />
        ) : (
          <PdfPrintProvider>
            <AcademicProvider>
              <AcademicRouter />
              <PWAInstallButton
                variant="floating"
                isInstallable={isInstallable}
                isInstalled={isInstalled}
                isIOS={isIOS}
                isDesktop={isDesktop}
                desktopOS={desktopOS}
                onInstall={install}
              />
              <OfflineIndicator />
            </AcademicProvider>
          </PdfPrintProvider>
        )}
      </LiveWeatherProvider>
    </ErrorBoundary>
  );
}
