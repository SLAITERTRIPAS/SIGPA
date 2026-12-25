import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  LocateFixed,
  Loader2,
  MapPin,
  Search,
  Sun,
  X,
} from 'lucide-react';
import {
  MOZAMBIQUE_PROVINCES_DISTRICTS,
  MozDistrict,
  MozProvinceEntry,
} from '../data/mozambiqueProvinces';

export interface WeatherInfo {
  temp: number;
  max: number;
  min: number;
}

export interface LiveLocationInfo {
  province: string;
  district: string;
  lat: number;
  lon: number;
  source: 'gps' | 'ip' | 'profile' | 'manual';
  accuracy?: number;
  updatedAt?: number;
}

interface CoordPoint {
  lat: number;
  lon: number;
}

const DISTRICT_COORDS_CACHE_KEY = 'sigpa_mz_district_coords_v1';

// Coordenadas oficiais das capitais provinciais de Moçambique
export const PROVINCE_CAPITAL_COORDS: Record<string, CoordPoint> = {
  prov_maputo_cidade: { lat: -25.9692, lon: 32.5732 },
  prov_maputo_prov: { lat: -25.9622, lon: 32.4589 },
  prov_gaza: { lat: -25.0519, lon: 33.6442 },
  prov_inhambane: { lat: -23.865, lon: 35.3833 },
  prov_sofala: { lat: -19.8436, lon: 34.8389 },
  prov_manica: { lat: -19.1164, lon: 33.4833 },
  prov_tete: { lat: -16.1564, lon: 33.5867 },
  prov_zambezia: { lat: -17.8786, lon: 36.8883 },
  prov_nampula: { lat: -15.1165, lon: 39.2666 },
  prov_niassa: { lat: -13.3128, lon: 35.2406 },
  prov_cabo_delgado: { lat: -12.974, lon: 40.5178 },
};

// Coordenadas de distritos mais frequentes para carregamento instantâneo sem geocoding extra
export const KNOWN_DISTRICT_COORDS: Record<string, CoordPoint> = {
  dist_mpm_ka_mubukwana: { lat: -25.885, lon: 32.565 },
  dist_mpm_ka_mpfumu: { lat: -25.968, lon: 32.583 },
  dist_mpm_nhlamankulu: { lat: -25.943, lon: 32.561 },
  dist_mpm_ka_mavota: { lat: -25.913, lon: 32.616 },
  dist_mpm_ka_tembe: { lat: -26.021, lon: 32.555 },
  dist_mpm_ka_nyaka: { lat: -26.022, lon: 32.917 },
  dist_matola: { lat: -25.9622, lon: 32.4589 },
  dist_marracuene: { lat: -25.7393, lon: 32.6744 },
  dist_boane: { lat: -26.0445, lon: 32.3302 },
  dist_manhica: { lat: -25.4052, lon: 32.8047 },
  dist_magude: { lat: -25.0273, lon: 32.6426 },
  dist_moamba: { lat: -25.6033, lon: 32.2389 },
  dist_namaacha: { lat: -25.9922, lon: 32.0225 },
  dist_matutuine: { lat: -26.4333, lon: 32.65 },
  dist_xai_xai: { lat: -25.0519, lon: 33.6442 },
  dist_chokwe: { lat: -24.5333, lon: 32.9833 },
  dist_bilene: { lat: -25.2833, lon: 33.25 },
  dist_chibuto: { lat: -24.6867, lon: 33.5306 },
  dist_inhambane_cid: { lat: -23.865, lon: 35.3833 },
  dist_maxixe: { lat: -23.8597, lon: 35.3472 },
  dist_vilankulo: { lat: -22.0014, lon: 35.3189 },
  dist_beira: { lat: -19.8436, lon: 34.8389 },
  dist_dondo: { lat: -19.6094, lon: 34.7431 },
  dist_gorongosa: { lat: -18.6789, lon: 34.0697 },
  dist_nhamatanda: { lat: -19.2667, lon: 34.2 },
  dist_caia: { lat: -17.8333, lon: 35.35 },
  dist_marromeu: { lat: -18.2833, lon: 35.95 },
  dist_chimoio: { lat: -19.1164, lon: 33.4833 },
  dist_manica_dist: { lat: -18.9389, lon: 32.8756 },
  dist_gondola: { lat: -19.0833, lon: 33.65 },
  dist_sussundenga: { lat: -19.3333, lon: 33.2333 },
  dist_tete_cid: { lat: -16.1564, lon: 33.5867 },
  dist_moatize: { lat: -16.1167, lon: 33.7333 },
  dist_cahora_bassa: { lat: -15.6167, lon: 32.7833 },
  dist_angonia: { lat: -14.7667, lon: 34.1833 },
  dist_changara: { lat: -16.4333, lon: 33.2 },
  dist_mutarara: { lat: -17.3833, lon: 35.0667 },
  dist_zumbo: { lat: -15.6167, lon: 30.4333 },
  dist_quelimane: { lat: -17.8786, lon: 36.8883 },
  dist_mocuba: { lat: -16.8392, lon: 36.9856 },
  dist_gurue: { lat: -15.4636, lon: 36.9822 },
  dist_alto_molocue: { lat: -15.6167, lon: 37.65 },
  dist_milange: { lat: -16.0989, lon: 35.7717 },
  dist_nampula_cid: { lat: -15.1165, lon: 39.2666 },
  dist_nacala: { lat: -14.5428, lon: 40.6728 },
  dist_ilh_mocambike: { lat: -15.0342, lon: 40.7358 },
  dist_monapo: { lat: -14.9167, lon: 40.3 },
  dist_angoche: { lat: -16.2333, lon: 39.9 },
  dist_lichinga: { lat: -13.3128, lon: 35.2406 },
  dist_cuamba: { lat: -14.8031, lon: 36.5372 },
  dist_mandimba: { lat: -14.3556, lon: 35.6508 },
  dist_pemba: { lat: -12.974, lon: 40.5178 },
  dist_montepuez: { lat: -13.1256, lon: 38.9997 },
  dist_palma: { lat: -10.7833, lon: 40.4833 },
  dist_mocimboa_da_praia: { lat: -11.3167, lon: 40.35 },
  dist_chiure: { lat: -13.4667, lon: 39.7 },
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .trim();
}

function readCachedDistrictCoords(): Record<string, CoordPoint> {
  try {
    const raw = sessionStorage.getItem(DISTRICT_COORDS_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CoordPoint>;
  } catch {
    return {};
  }
}

function writeCachedDistrictCoords(map: Record<string, CoordPoint>): void {
  try {
    sessionStorage.setItem(DISTRICT_COORDS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function parseOpenMeteoResponse(payload: unknown): WeatherInfo[] {
  const toWeather = (entry: {
    current_weather?: { temperature?: number };
    daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
  }): WeatherInfo | null => {
    const curr = entry?.current_weather?.temperature;
    if (typeof curr !== 'number') return null;
    const max = entry?.daily?.temperature_2m_max?.[0];
    const min = entry?.daily?.temperature_2m_min?.[0];
    return {
      temp: Math.round(curr),
      max: typeof max === 'number' ? Math.round(max) : Math.round(curr + 4),
      min: typeof min === 'number' ? Math.round(min) : Math.round(curr - 5),
    };
  };

  if (Array.isArray(payload)) {
    return payload.map((item) => toWeather(item) || { temp: 0, max: 0, min: 0 });
  }
  const single = toWeather(payload as Record<string, unknown>);
  return single ? [single] : [];
}

async function fetchBatchWeather(
  points: CoordPoint[],
  signal?: AbortSignal
): Promise<Array<WeatherInfo | null>> {
  if (points.length === 0) return [];
  const lats = points.map((p) => p.lat.toFixed(4)).join(',');
  const lons = points.map((p) => p.lon.toFixed(4)).join(',');
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current_weather=true&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
  const res = await fetch(url, { signal });
  if (!res.ok) return points.map(() => null);
  const data = await res.json();
  return parseOpenMeteoResponse(data).map((item) =>
    item.temp === 0 && item.max === 0 && item.min === 0 ? null : item
  );
}

async function resolveDistrictCoord(
  district: MozDistrict,
  province: MozProvinceEntry,
  signal?: AbortSignal
): Promise<CoordPoint> {
  if (KNOWN_DISTRICT_COORDS[district.id]) {
    return KNOWN_DISTRICT_COORDS[district.id];
  }
  const cached = readCachedDistrictCoords();
  if (cached[district.id]) {
    return cached[district.id];
  }
  const fallback = PROVINCE_CAPITAL_COORDS[province.id] || { lat: -16.1564, lon: 33.5867 };
  try {
    const cleanName = district.name.replace(/\(.*?\)/g, '').trim();
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanName)}&count=1&language=pt&format=json&countryCode=MZ`,
      { signal }
    );
    if (res.ok) {
      const data = await res.json();
      const first = Array.isArray(data?.results) ? data.results[0] : null;
      if (typeof first?.latitude === 'number' && typeof first?.longitude === 'number') {
        const point = { lat: first.latitude, lon: first.longitude };
        cached[district.id] = point;
        writeCachedDistrictCoords(cached);
        return point;
      }
    }
  } catch {
    // Use province fallback if offline/aborted
  }
  return fallback;
}

interface WeatherLocationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  liveLocation: LiveLocationInfo;
  weather: WeatherInfo | null;
  detectingLocation: boolean;
  locationNotice: string | null;
  onActivateLocator: () => void;
  onSelectLocation: (loc: LiveLocationInfo, weather?: WeatherInfo) => void;
}

export function WeatherLocationsModal({
  isOpen,
  onClose,
  liveLocation,
  weather,
  detectingLocation,
  locationNotice,
  onActivateLocator,
  onSelectLocation,
}: WeatherLocationsModalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedProvinceId, setExpandedProvinceId] = useState<string | null>(null);
  const [provinceWeather, setProvinceWeather] = useState<Record<string, WeatherInfo>>({});
  const [loadingProvinces, setLoadingProvinces] = useState(false);

  const [districtWeather, setDistrictWeather] = useState<Record<string, WeatherInfo>>({});
  const [districtCoords, setDistrictCoords] = useState<Record<string, CoordPoint>>({});
  const [loadingDistrictProvId, setLoadingDistrictProvId] = useState<string | null>(null);

  // Fechar com tecla Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Expandir automaticamente a província activa quando o modal abre
  useEffect(() => {
    if (!isOpen) return;
    const normProv = normalizeText(liveLocation.province);
    const normDist = normalizeText(liveLocation.district);
    const matched = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => {
      const pNorm = normalizeText(p.name);
      if (normProv && (pNorm.includes(normProv) || normProv.includes(pNorm))) return true;
      if (
        normDist &&
        p.districts.some((d) => {
          const dNorm = normalizeText(d.name);
          return dNorm === normDist || dNorm.includes(normDist) || normDist.includes(dNorm);
        })
      ) {
        return true;
      }
      return false;
    });
    if (matched) {
      setExpandedProvinceId((prev) => prev || matched.id);
    }
  }, [isOpen, liveLocation.province, liveLocation.district]);

  // Carregar temperaturas reais de todas as 11 províncias em um único pedido Open-Meteo
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const controller = new AbortController();

    const loadProvincesWeather = async () => {
      setLoadingProvinces(true);
      try {
        const provs = MOZAMBIQUE_PROVINCES_DISTRICTS;
        const coords = provs.map(
          (p) => PROVINCE_CAPITAL_COORDS[p.id] || { lat: -16.1564, lon: 33.5867 }
        );
        const results = await fetchBatchWeather(coords, controller.signal);
        if (!active) return;
        const nextMap: Record<string, WeatherInfo> = {};
        provs.forEach((p, idx) => {
          const w = results[idx];
          if (w) nextMap[p.id] = w;
        });
        setProvinceWeather(nextMap);
      } catch {
        // ignore network errors when offline
      } finally {
        if (active) setLoadingProvinces(false);
      }
    };

    void loadProvincesWeather();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isOpen]);

  // Carregar temperaturas reais de todos os distritos da província expandida
  useEffect(() => {
    if (!isOpen || !expandedProvinceId) return;
    const province = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === expandedProvinceId);
    if (!province) return;

    // Se já carregámos todos os distritos desta província, não repetir imediatamente
    const allLoaded = province.districts.every((d) => Boolean(districtWeather[d.id]));
    if (allLoaded) return;

    let active = true;
    const controller = new AbortController();

    const loadDistrictsWeather = async () => {
      setLoadingDistrictProvId(province.id);
      try {
        const resolvedPoints = await Promise.all(
          province.districts.map((d) => resolveDistrictCoord(d, province, controller.signal))
        );
        if (!active) return;

        const nextCoords: Record<string, CoordPoint> = {};
        province.districts.forEach((d, idx) => {
          nextCoords[d.id] = resolvedPoints[idx];
        });
        setDistrictCoords((prev) => ({ ...prev, ...nextCoords }));

        const results = await fetchBatchWeather(resolvedPoints, controller.signal);
        if (!active) return;

        const nextWeather: Record<string, WeatherInfo> = {};
        province.districts.forEach((d, idx) => {
          const w = results[idx];
          if (w) nextWeather[d.id] = w;
        });
        setDistrictWeather((prev) => ({ ...prev, ...nextWeather }));
      } catch {
        // ignore network/abort errors
      } finally {
        if (active) setLoadingDistrictProvId(null);
      }
    };

    void loadDistrictsWeather();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isOpen, expandedProvinceId, districtWeather]);

  const filteredProvinces = useMemo(() => {
    const q = normalizeText(searchTerm);
    if (!q) return MOZAMBIQUE_PROVINCES_DISTRICTS;
    return MOZAMBIQUE_PROVINCES_DISTRICTS.map((p) => {
      const pMatch = normalizeText(p.name).includes(q);
      const matchingDistricts = pMatch
        ? p.districts
        : p.districts.filter((d) => normalizeText(d.name).includes(q));
      if (!pMatch && matchingDistricts.length === 0) return null;
      return { ...p, districts: matchingDistricts };
    }).filter((x): x is MozProvinceEntry => x !== null);
  }, [searchTerm]);

  if (!isOpen) return null;

  const sourceBadge =
    liveLocation.source === 'gps'
      ? { label: 'GPS / Satélite Activo', className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40' }
      : liveLocation.source === 'ip'
        ? { label: 'Rede / IP Aproximado', className: 'bg-sky-500/20 text-sky-200 border-sky-400/40' }
        : liveLocation.source === 'manual'
          ? { label: 'Seleccionado', className: 'bg-amber-400/20 text-amber-200 border-amber-400/40' }
          : { label: 'Offline / Perfil', className: 'bg-slate-500/20 text-slate-200 border-slate-400/40' };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho Escuro com Localização Activa e Activador GPS */}
        <div className="bg-[#05122b] text-white px-5 py-4 border-b border-blue-900/70 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Meteorologia por Província e Distrito</span>
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded border ${sourceBadge.className}`}
                >
                  {sourceBadge.label}
                </span>
              </div>
              <p className="text-xs text-blue-200/90 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="inline-flex items-center gap-1 font-semibold text-white">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  {liveLocation.province || 'Moçambique'}
                  {liveLocation.district ? ` · ${liveLocation.district}` : ''}
                </span>
                <span className="text-amber-300 font-mono font-bold tabular-nums">
                  {weather
                    ? `${weather.temp}°C (Máx ${weather.max}°C / Mín ${weather.min}°C)`
                    : 'A obter temperatura em tempo real...'}
                </span>
              </p>
              {Number.isFinite(liveLocation.lat) && Number.isFinite(liveLocation.lon) && (
                <p className="text-[11px] font-mono text-slate-300 mt-0.5 tabular-nums">
                  Coordenadas: {liveLocation.lat.toFixed(5)}, {liveLocation.lon.toFixed(5)}
                  {typeof liveLocation.accuracy === 'number' && Number.isFinite(liveLocation.accuracy)
                    ? ` · Precisão: ±${Math.round(liveLocation.accuracy)} m`
                    : ''}
                  {typeof liveLocation.updatedAt === 'number'
                    ? ` · Actualizado às ${new Date(liveLocation.updatedAt).toLocaleTimeString('pt-PT', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela de temperatura"
              className="p-1.5 text-slate-300 hover:text-white hover:bg-blue-900/70 rounded-lg cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onActivateLocator}
              disabled={detectingLocation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {detectingLocation ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              <span>
                {detectingLocation
                  ? 'A sincronizar GPS / Satélite...'
                  : 'Detectar Local Exacto (GPS / Satélite)'}
              </span>
            </button>

            <span className="text-[11px] text-blue-200/80">
              Ou escolha manualmente uma província e distrito abaixo.
            </span>
          </div>

          {locationNotice && (
            <div className="px-3 py-2 rounded-lg bg-blue-950/90 border border-blue-700/60 text-[11px] text-blue-100">
              {locationNotice}
            </div>
          )}
        </div>

        {/* Barra de Pesquisa */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar província ou distrito..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0b4b75]"
            />
          </div>
        </div>

        {/* Lista de Províncias -> Distritos com Temperaturas Reais */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loadingProvinces && Object.keys(provinceWeather).length === 0 && (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#0b4b75]" />
              <span>A carregar temperaturas reais das províncias...</span>
            </div>
          )}

          {filteredProvinces.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Nenhuma província ou distrito encontrado para &ldquo;{searchTerm}&rdquo;.
            </p>
          ) : (
            filteredProvinces.map((prov) => {
              const isExpanded = searchTerm.trim().length > 0 || expandedProvinceId === prov.id;
              const pWeather = provinceWeather[prov.id];
              const isLoadingDist = loadingDistrictProvId === prov.id;
              const normLiveProv = normalizeText(liveLocation.province);
              const normProvName = normalizeText(prov.name);
              const isCurrentProv =
                Boolean(normLiveProv) &&
                (normProvName.includes(normLiveProv) || normLiveProv.includes(normProvName));

              return (
                <div
                  key={prov.id}
                  className={`border rounded-xl overflow-hidden transition-colors ${
                    isCurrentProv ? 'border-[#0b4b75] bg-blue-50/30' : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedProvinceId((prev) => (prev === prov.id ? null : prov.id))
                    }
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-[#0b4b75] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-slate-900 truncate">
                            {prov.name}
                          </span>
                          {isCurrentProv && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#0b4b75] text-white rounded uppercase">
                              Actual
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {prov.districts.length} distritos
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {pWeather ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-sm font-mono font-bold text-slate-900 tabular-nums">
                            <Sun className="w-3.5 h-3.5 text-amber-500" />
                            {pWeather.temp}°C
                          </span>
                          <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                            Máx {pWeather.max}° / Mín {pWeather.min}°
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs font-mono text-slate-400">...</span>
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/70 p-3">
                      {isLoadingDist && (
                        <div className="flex items-center gap-2 px-2 py-2 text-[11px] text-slate-500">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0b4b75]" />
                          <span>A obter temperaturas reais dos distritos de {prov.name}...</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {prov.districts.map((dist) => {
                          const dWeather = districtWeather[dist.id] || pWeather;
                          const dCoord =
                            districtCoords[dist.id] ||
                            KNOWN_DISTRICT_COORDS[dist.id] ||
                            PROVINCE_CAPITAL_COORDS[prov.id];
                          const isCurrentDist =
                            isCurrentProv &&
                            normalizeText(liveLocation.district) === normalizeText(dist.name);

                          return (
                            <button
                              key={dist.id}
                              type="button"
                              onClick={() => {
                                if (!dCoord) return;
                                onSelectLocation(
                                  {
                                    province: prov.name,
                                    district: dist.name,
                                    lat: dCoord.lat,
                                    lon: dCoord.lon,
                                    source: 'manual',
                                  },
                                  districtWeather[dist.id] || pWeather
                                );
                                onClose();
                              }}
                              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                                isCurrentDist
                                  ? 'bg-[#0b4b75] text-white border-[#0b4b75]'
                                  : 'bg-white text-slate-800 border-slate-200 hover:border-[#0b4b75]/60 hover:bg-blue-50/40'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {isCurrentDist ? (
                                  <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                ) : (
                                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <span className="text-xs font-semibold truncate">{dist.name}</span>
                              </div>

                              {dWeather ? (
                                <div className="text-right shrink-0 font-mono tabular-nums">
                                  <span
                                    className={`text-xs font-bold ${
                                      isCurrentDist ? 'text-amber-300' : 'text-slate-900'
                                    }`}
                                  >
                                    {dWeather.temp}°C
                                  </span>
                                  <p
                                    className={`text-[10px] ${
                                      isCurrentDist ? 'text-blue-100' : 'text-slate-500'
                                    }`}
                                  >
                                    {dWeather.max}°/{dWeather.min}°
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[11px] font-mono text-slate-400">—</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
