import { useEffect, useState } from 'react';
import { Satellite, Sun } from 'lucide-react';
import { useLiveWeather } from '../context/LiveWeatherContext';
import {
  formatClockSpacedPt,
  formatUpperDatePt,
  formatWeekdayPtUpper,
} from '../utils/dateTimePt';

interface LiveWeatherPillProps {
  compact?: boolean;
  className?: string;
}

export function LiveWeatherPill({ compact = false, className = '' }: LiveWeatherPillProps) {
  const {
    liveLocation,
    weather,
    detectingLocation,
    locationDisplayLabel,
    locationTitle,
    openWeatherModal,
  } = useLiveWeather();

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const weekdayUpper = formatWeekdayPtUpper(now);
  const spacedTime = formatClockSpacedPt(now);
  const upperDate = formatUpperDatePt(now);

  const provinceDistrictUpper = (locationDisplayLabel || 'A LOCALIZAR GPS...').toUpperCase();

  const currentTempText = weather ? `${weather.temp}°C` : '—';
  const rangeText = weather
    ? `(MÁX: ${weather.max}°C / MÍN: ${weather.min}°C)`
    : detectingLocation
      ? '(A DETECTAR GPS...)'
      : '(TOQUE P/ ACTIVAR GPS)';

  const isGpsActive = liveLocation.source === 'gps';

  return (
    <button
      type="button"
      onClick={openWeatherModal}
      title={locationTitle}
      className={`inline-flex flex-col items-center justify-center rounded-2xl border border-slate-600/65 bg-[#07132a] hover:bg-[#0b1c3d] hover:border-amber-400/90 text-white transition-colors cursor-pointer text-center shadow-md ${
        compact ? 'px-4 py-1.5 gap-1' : 'px-5 py-2.5 gap-1.5 w-full max-w-[460px]'
      } ${className}`}
    >
      {/* Linha 1: Dia da Semana | Horas : Minutos : Segundos */}
      <div
        className={`flex items-center justify-center font-bold tracking-wider whitespace-nowrap ${
          compact ? 'text-[11px] gap-2' : 'text-[14px] sm:text-[15px] gap-2.5'
        }`}
      >
        <span className="text-amber-400">{weekdayUpper}</span>
        <span className="text-amber-400 font-extrabold" aria-hidden="true">
          |
        </span>
        <span className="text-white font-mono tabular-nums tracking-[0.14em]">
          {spacedTime}
        </span>
      </div>

      {/* Linha horizontal dourada */}
      <div className="w-full h-[2px] bg-amber-400 rounded-full" aria-hidden="true" />

      {/* Linha 2: Dia DE Mês DE Ano */}
      <div
        className={`font-bold text-white uppercase tracking-[0.12em] whitespace-nowrap ${
          compact ? 'text-[10.5px]' : 'text-[13px] sm:text-[14px]'
        }`}
      >
        {upperDate}
      </div>

      {/* Linha 3: Cápsula Clima: Província / Distrito Temperatura (MÁX / MÍN) com indicador GPS/Satélite */}
      <div
        className={`inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-400/85 bg-[#040d1c] text-amber-400 font-bold tracking-wide max-w-full ${
          compact ? 'px-2.5 py-0.5 text-[9.5px]' : 'px-3.5 py-0.5 text-[10.5px] sm:text-[11px]'
        }`}
      >
        {isGpsActive ? (
          <Satellite
            className={`shrink-0 text-emerald-400 ${
              compact ? 'w-2.5 h-2.5' : 'w-3 h-3'
            }`}
            aria-label="GPS / Satélite activo"
          />
        ) : (
          <Sun
            className={`shrink-0 text-amber-400 fill-amber-400 ${
              compact ? 'w-2.5 h-2.5' : 'w-3 h-3'
            } ${detectingLocation ? 'animate-spin' : ''}`}
          />
        )}
        <span className="truncate tabular-nums">
          CLIMA: {provinceDistrictUpper} {currentTempText} {rangeText}
        </span>
      </div>
    </button>
  );
}
