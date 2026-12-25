import { MapPin, Sun } from 'lucide-react';
import { useLiveWeather } from '../context/LiveWeatherContext';

interface LiveWeatherPillProps {
  compact?: boolean;
  className?: string;
}

export function LiveWeatherPill({ compact = false, className = '' }: LiveWeatherPillProps) {
  const {
    weather,
    detectingLocation,
    locationDisplayLabel,
    locationTitle,
    openWeatherModal,
  } = useLiveWeather();

  return (
    <button
      type="button"
      onClick={openWeatherModal}
      title={locationTitle}
      className={`inline-flex items-center gap-2 rounded-lg border border-blue-700/60 bg-[#0b214a] hover:bg-[#102d63] hover:border-amber-400/70 text-[11px] font-semibold text-white whitespace-nowrap transition-colors cursor-pointer ${
        compact ? 'px-2.5 py-1.5 max-w-[240px]' : 'px-3 py-1.5 max-w-[360px] shadow-sm'
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1 text-slate-100 min-w-0 truncate">
        <MapPin
          className={`w-3.5 h-3.5 shrink-0 ${
            detectingLocation ? 'text-amber-300 animate-pulse' : 'text-amber-400'
          }`}
        />
        <span className="truncate">{locationDisplayLabel}</span>
      </span>
      <span className="text-blue-400 shrink-0">|</span>
      <span className="inline-flex items-center gap-1 text-amber-300 tabular-nums shrink-0">
        <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>{weather ? `${weather.temp}°C` : '—'}</span>
      </span>
      {!compact && weather && (
        <>
          <span className="text-blue-400 hidden sm:inline shrink-0">|</span>
          <span className="hidden sm:inline text-amber-200 tabular-nums shrink-0">
            Máx {weather.max}° / Mín {weather.min}°
          </span>
        </>
      )}
    </button>
  );
}
