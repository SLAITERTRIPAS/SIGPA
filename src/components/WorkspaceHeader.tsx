import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Database,
  Download,
  LogOut,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  RefreshCw,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView } from '../types/academic';
import { PWAInstallButton } from './PWAInstallButton';

interface WeatherInfo {
  temp: number;
  max: number;
  min: number;
}

const PROVINCE_COORDS: Array<{ keywords: string[]; lat: number; lon: number; fallback: WeatherInfo }> = [
  { keywords: ['tete', 'cahora', 'songo', 'moatize', 'changara'], lat: -16.1564, lon: 33.5867, fallback: { temp: 29, max: 33, min: 22 } },
  { keywords: ['maputo', 'matola', 'boane', 'marracuene'], lat: -25.9692, lon: 32.5732, fallback: { temp: 26, max: 29, min: 20 } },
  { keywords: ['beira', 'sofala', 'dondo', 'gorongosa'], lat: -19.8436, lon: 34.8389, fallback: { temp: 27, max: 30, min: 22 } },
  { keywords: ['nampula', 'nacala', 'monapo', 'ilha'], lat: -15.1165, lon: 39.2666, fallback: { temp: 28, max: 32, min: 21 } },
  { keywords: ['chimoio', 'manica', 'gondola', 'catandica'], lat: -19.1164, lon: 33.4833, fallback: { temp: 25, max: 28, min: 18 } },
  { keywords: ['quelimane', 'zambezia', 'zambézia', 'mocuba', 'gurué'], lat: -17.8786, lon: 36.8883, fallback: { temp: 28, max: 31, min: 22 } },
  { keywords: ['inhambane', 'maxixe', 'vilankulo'], lat: -23.865, lon: 35.3833, fallback: { temp: 26, max: 29, min: 21 } },
  { keywords: ['xai-xai', 'gaza', 'chokwe', 'chókwè'], lat: -25.0519, lon: 33.6442, fallback: { temp: 27, max: 30, min: 20 } },
  { keywords: ['pemba', 'cabo delgado', 'montepuez'], lat: -12.974, lon: 40.5178, fallback: { temp: 28, max: 31, min: 23 } },
  { keywords: ['lichinga', 'niassa', 'cuamba'], lat: -13.3128, lon: 35.2406, fallback: { temp: 22, max: 26, min: 15 } },
];

const WEEKDAYS_PT = [
  'DOMINGO',
  'SEGUNDA',
  'TERÇA',
  'QUARTA',
  'QUINTA',
  'SEXTA',
  'SÁBADO',
];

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
    logout,
  } = useAcademic();

  const [now, setNow] = useState<Date>(() => new Date());
  const [openPopover, setOpenPopover] = useState<'alerts' | 'database' | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);

  const locationMeta = useMemo(() => {
    const rawLocation = [
      profile?.districtName,
      profile?.provinceName,
      profile?.universityName,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const matched =
      PROVINCE_COORDS.find((p) => p.keywords.some((kw) => rawLocation.includes(kw))) ||
      PROVINCE_COORDS[0];

    const displayLabel = (
      profile?.districtName ||
      profile?.provinceName ||
      'TETE'
    ).toUpperCase();

    return {
      ...matched,
      displayLabel,
    };
  }, [profile]);

  const [weather, setWeather] = useState<WeatherInfo>(locationMeta.fallback);

  useEffect(() => {
    setWeather(locationMeta.fallback);
    let active = true;
    const controller = new AbortController();

    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${locationMeta.lat}&longitude=${locationMeta.lon}&current_weather=true&daily=temperature_2m_max,temperature_2m_min&timezone=Africa%2FMaputo`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const curr = data.current_weather?.temperature;
        const max = data.daily?.temperature_2m_max?.[0];
        const min = data.daily?.temperature_2m_min?.[0];
        if (typeof curr === 'number') {
          setWeather({
            temp: Math.round(curr),
            max: typeof max === 'number' ? Math.round(max) : Math.round(curr + 4),
            min: typeof min === 'number' ? Math.round(min) : Math.round(curr - 5),
          });
        }
      })
      .catch(() => {
        // Silently keep province baseline when offline
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [locationMeta]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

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

  const weekdayLabel = WEEKDAYS_PT[now.getDay()];
  const dateLabel = now.toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const criticalAlerts = alerts.filter(
    (a) => a.severity === 'error' || a.severity === 'warning'
  );

  const handleSync = () => {
    setSyncing(true);
    setNow(new Date());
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
    <header className="sticky top-0 z-40 bg-[#05122b] text-white border-b border-blue-900/70 px-4 lg:px-6 py-2.5 no-print shadow-sm">
      <div className="flex items-center justify-between gap-4">
        {/* Esquerda: Botão de Menu para ecrãs móveis + Logotipo SIGPA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 -ml-1 text-slate-200 hover:text-white hover:bg-blue-900/60 rounded-lg cursor-pointer shrink-0"
            aria-label="Abrir menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-white border border-blue-700/60 p-0.5 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
              <img
                src="/assets/aistudio/image_c8e2a82d.png"
                alt="SIGPA"
                className="w-full h-full object-contain"
              />
            </div>
            <span className="hidden xl:inline text-xs font-bold tracking-wide text-slate-100">
              SIGPA
            </span>
          </div>
        </div>

        {/* Centro: Data, Relógio em Tempo Real & Localização/Clima */}
        <div className="hidden md:flex flex-col items-center justify-center rounded-xl border border-blue-800/70 bg-[#081a3d] px-4 py-1.5 gap-1 shrink-0">
          <div className="px-3 py-0.5 rounded-md border border-blue-700/60 bg-[#0b214a] flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-100">
            <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="tabular-nums whitespace-nowrap">
              {weekdayLabel} · {dateLabel}
            </span>
          </div>

          <div className="px-4 py-0.5 rounded-lg border border-amber-400/80 bg-[#0b2454] flex items-center gap-1.5 text-sm font-mono font-bold tabular-nums tracking-wider text-white">
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{timeLabel}</span>
          </div>

          <div className="px-3 py-0.5 rounded-md border border-blue-700/60 bg-[#0b214a] flex items-center gap-2 text-[11px] font-semibold whitespace-nowrap">
            <span className="inline-flex items-center gap-1 text-slate-100">
              <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
              <span>{locationMeta.displayLabel}</span>
            </span>
            <span className="text-blue-400">|</span>
            <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums">
              <Sun className="w-3 h-3 text-amber-400 shrink-0" />
              <span>{weather.temp}°C</span>
            </span>
            <span className="text-blue-400 hidden xl:inline">|</span>
            <span className="hidden xl:inline text-amber-300 tabular-nums">
              Máx: {weather.max}°C / Mín: {weather.min}°C
            </span>
          </div>
        </div>

        {/* Direita: Perfil do Utilizador + Botões Funcionais */}
        <div className="flex items-center gap-2.5 shrink-0 relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => onNavigate('student_profile')}
            title="Abrir Perfil do Estudante"
            className="hidden sm:flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 overflow-hidden border border-amber-300">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 stroke-[2.2]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate max-w-[130px] xl:max-w-[165px]">
                {profile.fullName}
              </p>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wide whitespace-nowrap">
                ESTUDANTE · {profile.studentNumber}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {/* 1. Notificações / Alertas */}
            <button
              type="button"
              onClick={() =>
                setOpenPopover(openPopover === 'alerts' ? null : 'alerts')
              }
              title="Alertas e Notificações Académicas"
              aria-label="Alertas e Notificações Académicas"
              className={`relative w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                openPopover === 'alerts'
                  ? 'bg-blue-900 border-amber-400 text-amber-300'
                  : 'bg-[#081a3d] border-amber-400/50 text-slate-100 hover:bg-blue-900/80'
              }`}
            >
              <Bell className="w-4 h-4" />
              {criticalAlerts.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {criticalAlerts.length}
                </span>
              )}
            </button>

            {/* 2. Sincronizar / Actualizar */}
            <PWAInstallButton variant="header" className="hidden sm:inline-flex" />

            <button
              type="button"
              onClick={handleSync}
              title={syncNotice ? 'Sincronizado com sucesso' : 'Sincronizar dados académicos'}
              aria-label="Sincronizar dados académicos"
              className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                syncNotice
                  ? 'bg-emerald-900/70 border-emerald-400 text-emerald-300'
                  : 'bg-[#081a3d] border-blue-700/70 text-slate-100 hover:bg-blue-900/80'
              }`}
            >
              {syncNotice ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin text-amber-300' : ''}`} />
              )}
            </button>

            {/* 3. Base de Dados / Exportação */}
            <button
              type="button"
              onClick={() =>
                setOpenPopover(openPopover === 'database' ? null : 'database')
              }
              title="Base de Dados e Exportação"
              aria-label="Base de Dados e Exportação"
              className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                openPopover === 'database'
                  ? 'bg-blue-900 border-amber-400 text-amber-300'
                  : 'bg-[#081a3d] border-blue-700/70 text-slate-100 hover:bg-blue-900/80'
              }`}
            >
              <Database className="w-4 h-4" />
            </button>

            {/* 4. Ecrã Inteiro / Expandir Área */}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={
                isFullscreen || isExpandedViewport
                  ? 'Restaurar visualização padrão'
                  : 'Expandir ecrã de trabalho'
              }
              aria-label="Alternar ecrã inteiro"
              className="hidden sm:flex w-9 h-9 rounded-lg border border-blue-700/70 bg-[#081a3d] text-slate-100 hover:bg-blue-900/80 items-center justify-center transition-colors cursor-pointer"
            >
              {isFullscreen || isExpandedViewport ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            {/* 5. Terminar Sessão */}
            <button
              type="button"
              onClick={logout}
              title="Terminar Sessão"
              aria-label="Terminar Sessão"
              className="w-9 h-9 rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer shadow-xs"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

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
    </header>
  );
}
