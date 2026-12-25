import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  KNOWN_DISTRICT_COORDS,
  LiveLocationInfo,
  PROVINCE_CAPITAL_COORDS,
  WeatherInfo,
  WeatherLocationsModal,
} from '../components/WeatherLocationsModal';
import { MOZAMBIQUE_PROVINCES_DISTRICTS } from '../data/mozambiqueProvinces';

const LIVE_LOCATION_CACHE_KEY = 'sigpa_live_login_location_v5';
const LEGACY_CACHE_KEYS = [
  'sigpa_live_login_location_v1',
  'sigpa_live_login_location_v2',
  'sigpa_live_login_location_v3',
  'sigpa_live_login_location_v4',
];
const CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

interface FallbackCoordEntry {
  keywords: string[];
  lat: number;
  lon: number;
  fallback: WeatherInfo;
}

const PROVINCE_FALLBACK_COORDS: FallbackCoordEntry[] = [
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

function normalizeForMatch(val?: string): string {
  return (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .trim();
}

export function cleanAdminPrefix(val?: string, stripCity = false): string {
  if (!val) return '';
  let out = val
    .replace(/^(prov[íi]ncia|distrito|municipality|region|estado)\s+d[eoa]s?\s+/i, '')
    .trim();
  if (stripCity) {
    out = out.replace(/^cidade\s+d[eoa]s?\s+/i, '').trim();
  }
  return out;
}

export function formatProvinceDistrictLabel(province?: string, district?: string): string {
  const p = cleanAdminPrefix(province, true);
  const d = cleanAdminPrefix(district, false);
  if (p && d) {
    return `${p.toUpperCase()} / ${d.toUpperCase()}`;
  }
  return (p || d || '').toUpperCase();
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestMozDistrictByCoords(
  lat: number,
  lon: number
): { province: string; district: string } | null {
  // Apenas aplicar mapa moçambicano se as coordenadas estiverem dentro ou próximas de Moçambique
  if (lat < -27.5 || lat > -10.0 || lon < 29.8 || lon > 41.8) {
    return null;
  }

  let bestDistKm = Infinity;
  let bestMatch: { province: string; district: string } | null = null;

  for (const prov of MOZAMBIQUE_PROVINCES_DISTRICTS) {
    const provCoord = PROVINCE_CAPITAL_COORDS[prov.id];
    if (provCoord) {
      const distKm = haversineKm(lat, lon, provCoord.lat, provCoord.lon);
      if (distKm < bestDistKm) {
        bestDistKm = distKm;
        bestMatch = {
          province: cleanAdminPrefix(prov.name, true) || prov.name,
          district: prov.districts[0]?.name || prov.name,
        };
      }
    }
    for (const dist of prov.districts) {
      const coord = KNOWN_DISTRICT_COORDS[dist.id];
      if (!coord) continue;
      const distKm = haversineKm(lat, lon, coord.lat, coord.lon);
      if (distKm < bestDistKm) {
        bestDistKm = distKm;
        bestMatch = {
          province: cleanAdminPrefix(prov.name, true) || prov.name,
          district: dist.name,
        };
      }
    }
  }

  return bestMatch;
}

function resolveCoordsForProvinceDistrict(
  province?: string,
  district?: string,
  universityName?: string
): { lat: number; lon: number; fallback: WeatherInfo } | null {
  const normProv = normalizeForMatch(province);
  const normDist = normalizeForMatch(district);

  for (const prov of MOZAMBIQUE_PROVINCES_DISTRICTS) {
    const pNorm = normalizeForMatch(prov.name);
    const provMatches = normProv && (pNorm.includes(normProv) || normProv.includes(pNorm));
    for (const dist of prov.districts) {
      const dNorm = normalizeForMatch(dist.name);
      if (normDist && (dNorm === normDist || dNorm.includes(normDist) || normDist.includes(dNorm))) {
        const dc = KNOWN_DISTRICT_COORDS[dist.id] || PROVINCE_CAPITAL_COORDS[prov.id];
        if (dc) {
          return {
            lat: dc.lat,
            lon: dc.lon,
            fallback: { temp: 27, max: 31, min: 21 },
          };
        }
      }
    }
    if (provMatches && PROVINCE_CAPITAL_COORDS[prov.id]) {
      const pc = PROVINCE_CAPITAL_COORDS[prov.id];
      return {
        lat: pc.lat,
        lon: pc.lon,
        fallback: { temp: 27, max: 31, min: 21 },
      };
    }
  }

  const raw = [district, province, universityName].filter(Boolean).join(' ').toLowerCase();
  const matched = PROVINCE_FALLBACK_COORDS.find((p) =>
    p.keywords.some((kw) => raw.includes(kw))
  );
  return matched
    ? { lat: matched.lat, lon: matched.lon, fallback: matched.fallback }
    : null;
}

function clearLegacyLocationCaches(): void {
  try {
    for (const key of LEGACY_CACHE_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function readCachedLiveLocation(): { location: LiveLocationInfo; weather?: WeatherInfo } | null {
  try {
    clearLegacyLocationCaches();
    const raw = sessionStorage.getItem(LIVE_LOCATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      location?: Partial<LiveLocationInfo>;
      weather?: WeatherInfo;
      detectedAt?: number;
    };
    const loc = parsed?.location;
    if (
      loc &&
      typeof loc.lat === 'number' &&
      typeof loc.lon === 'number' &&
      Number.isFinite(loc.lat) &&
      Number.isFinite(loc.lon) &&
      (loc.source === 'gps' || loc.source === 'manual') &&
      (loc.province || loc.district) &&
      typeof parsed.detectedAt === 'number' &&
      Date.now() - parsed.detectedAt < CACHE_TTL_MS
    ) {
      return {
        location: {
          province: loc.province || '',
          district: loc.district || '',
          lat: loc.lat,
          lon: loc.lon,
          source: loc.source,
          accuracy: typeof loc.accuracy === 'number' ? loc.accuracy : undefined,
          updatedAt: typeof loc.updatedAt === 'number' ? loc.updatedAt : parsed.detectedAt,
        },
        weather:
          parsed.weather && typeof parsed.weather.temp === 'number'
            ? parsed.weather
            : undefined,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedLiveLocation(location: LiveLocationInfo, weather?: WeatherInfo | null): void {
  if (location.source !== 'gps' && location.source !== 'manual') return;
  try {
    sessionStorage.setItem(
      LIVE_LOCATION_CACHE_KEY,
      JSON.stringify({
        location,
        weather: weather || undefined,
        detectedAt: Date.now(),
      })
    );
  } catch {
    // ignore storage errors
  }
}

async function reverseGeocodeCoords(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<{ province: string; district: string } | null> {
  // 1. BigDataCloud free client-side reverse geocode (CORS-friendly, no key)
  try {
    const bdcRes = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=pt`,
      { signal }
    );
    if (bdcRes.ok) {
      const data = await bdcRes.json();
      const adminList: Array<{ name?: string; adminLevel?: number }> = Array.isArray(
        data.localityInfo?.administrative
      )
        ? data.localityInfo.administrative
        : [];
      const provinceEntry = adminList.find((a) => a.adminLevel === 4);
      const districtEntry =
        adminList.find((a) => a.adminLevel === 6) ||
        adminList.find((a) => a.adminLevel === 7) ||
        adminList.find((a) => a.adminLevel === 5);

      const province = cleanAdminPrefix(
        data.principalSubdivision || provinceEntry?.name || '',
        true
      );
      const district = cleanAdminPrefix(
        districtEntry?.name || data.locality || data.city || '',
        false
      );

      if (province && district) {
        return { province, district };
      }
      if (province || district) {
        const nearest = findNearestMozDistrictByCoords(lat, lon);
        return {
          province: province || nearest?.province || '',
          district: district || nearest?.district || province,
        };
      }
    }
  } catch {
    // Try secondary geocoder
  }

  // 2. OpenStreetMap Nominatim fallback (zoom=12 para capturar distrito com precisão)
  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=pt&zoom=12`,
      { signal }
    );
    if (nomRes.ok) {
      const data = await nomRes.json();
      const addr = data?.address || {};
      const province = cleanAdminPrefix(
        addr.state || addr.province || addr.region || '',
        true
      );
      const district = cleanAdminPrefix(
        addr.county ||
          addr.city_district ||
          addr.municipality ||
          addr.city ||
          addr.town ||
          addr.village ||
          '',
        false
      );
      if (province || district) {
        const nearest = findNearestMozDistrictByCoords(lat, lon);
        return {
          province: province || nearest?.province || '',
          district: district || nearest?.district || province,
        };
      }
    }
  } catch {
    // ignore
  }

  // 3. Fallback offline / local baseado nas coordenadas conhecidas de Moçambique
  const nearest = findNearestMozDistrictByCoords(lat, lon);
  if (nearest) {
    return nearest;
  }

  return {
    province: 'Local GPS',
    district: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
  };
}

async function fetchIpLocationFallback(
  signal?: AbortSignal
): Promise<LiveLocationInfo | null> {
  try {
    const res = await fetch('https://ipwho.is/?lang=pt', { signal });
    if (res.ok) {
      const data = await res.json();
      if (
        data?.success !== false &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number'
      ) {
        const province = cleanAdminPrefix(data.region || data.country || '', true);
        const district = cleanAdminPrefix(data.city || data.region || '', false);
        return {
          province: province || data.country || 'Local Actual',
          district: district || province || 'Sede',
          lat: data.latitude,
          lon: data.longitude,
          source: 'ip',
          updatedAt: Date.now(),
        };
      }
    }
  } catch {
    // ignore
  }

  try {
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal });
    if (res.ok) {
      const data = await res.json();
      const lat = Number(data?.latitude);
      const lon = Number(data?.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const province = cleanAdminPrefix(data.region || data.country || '', true);
        const district = cleanAdminPrefix(data.city || data.region || '', false);
        return {
          province: province || data.country || 'Local Actual',
          district: district || province || 'Sede',
          lat,
          lon,
          source: 'ip',
          updatedAt: Date.now(),
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

async function fetchOpenMeteoWeather(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<WeatherInfo | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m&current_weather=true&daily=temperature_2m_max,temperature_2m_min&timezone=auto`,
      { signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const curr =
      typeof data?.current?.temperature_2m === 'number'
        ? data.current.temperature_2m
        : data?.current_weather?.temperature;
    const max = data?.daily?.temperature_2m_max?.[0];
    const min = data?.daily?.temperature_2m_min?.[0];
    if (typeof curr !== 'number') return null;
    return {
      temp: Math.round(curr),
      max: typeof max === 'number' ? Math.round(max) : Math.round(curr + 4),
      min: typeof min === 'number' ? Math.round(min) : Math.round(curr - 5),
    };
  } catch {
    return null;
  }
}

interface LiveWeatherContextValue {
  liveLocation: LiveLocationInfo;
  weather: WeatherInfo | null;
  detectingLocation: boolean;
  locationNotice: string | null;
  locationDisplayLabel: string;
  locationTitle: string;
  openWeatherModal: () => void;
  closeWeatherModal: () => void;
  activateLocator: (options?: { showFeedback?: boolean; forceFresh?: boolean }) => void;
  selectLocation: (loc: LiveLocationInfo, weather?: WeatherInfo) => void;
  registerProfileFallback: (province?: string, district?: string, universityName?: string) => void;
}

const LiveWeatherContext = createContext<LiveWeatherContextValue | null>(null);

const EMPTY_LOCATION: LiveLocationInfo = {
  province: '',
  district: '',
  lat: Number.NaN,
  lon: Number.NaN,
  source: 'profile',
};

export function LiveWeatherProvider({ children }: { children: React.ReactNode }) {
  const cachedInit = useMemo(() => readCachedLiveLocation(), []);

  const [liveLocation, setLiveLocation] = useState<LiveLocationInfo>(
    () => cachedInit?.location || EMPTY_LOCATION
  );
  const [weather, setWeather] = useState<WeatherInfo | null>(() => cachedInit?.weather || null);
  const [detectingLocation, setDetectingLocation] = useState<boolean>(
    () => !cachedInit?.location
  );
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [showWeatherModal, setShowWeatherModal] = useState(false);

  const profileFallbackRef = useRef<{
    province: string;
    district: string;
    lat: number;
    lon: number;
    fallback: WeatherInfo;
  } | null>(null);

  const liveLocationRef = useRef<LiveLocationInfo>(liveLocation);
  liveLocationRef.current = liveLocation;

  const manualOverrideRef = useRef<boolean>(cachedInit?.location?.source === 'manual');
  const mountAbortRef = useRef<AbortController | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastGeoLookupRef = useRef<{ lat: number; lon: number; accuracy: number; at: number } | null>(null);

  const applyWeatherForCoords = useCallback(
    async (loc: LiveLocationInfo, signal?: AbortSignal) => {
      if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lon)) return;
      const w = await fetchOpenMeteoWeather(loc.lat, loc.lon, signal);
      if (signal?.aborted) return;
      if (w) {
        const stampedLoc: LiveLocationInfo = { ...loc, updatedAt: Date.now() };
        setWeather(w);
        setLiveLocation((prev) =>
          prev.lat === loc.lat && prev.lon === loc.lon
            ? { ...prev, updatedAt: stampedLoc.updatedAt }
            : prev
        );
        writeCachedLiveLocation(stampedLoc, w);
      } else {
        writeCachedLiveLocation(loc);
      }
    },
    []
  );

  const handleResolvedCoords = useCallback(
    async (
      lat: number,
      lon: number,
      accuracy: number | undefined,
      signal: AbortSignal,
      showFeedback: boolean
    ) => {
      if (signal.aborted || manualOverrideRef.current) return;

      // Evita chamadas redundantes se já tivermos feito lookup recente perto deste ponto com precisão igual ou melhor
      const prevLookup = lastGeoLookupRef.current;
      if (prevLookup) {
        const movedKm = haversineKm(prevLookup.lat, prevLookup.lon, lat, lon);
        const currentAcc = typeof accuracy === 'number' ? accuracy : 9999;
        const improvedAccuracy = currentAcc < prevLookup.accuracy * 0.55;
        if (movedKm < 0.35 && !improvedAccuracy && Date.now() - prevLookup.at < 90_000) {
          return;
        }
      }

      lastGeoLookupRef.current = {
        lat,
        lon,
        accuracy: typeof accuracy === 'number' ? accuracy : 9999,
        at: Date.now(),
      };

      const geo = await reverseGeocodeCoords(lat, lon, signal);
      if (signal.aborted || manualOverrideRef.current) return;

      const nextLoc: LiveLocationInfo = {
        province: geo?.province || '',
        district: geo?.district || '',
        lat,
        lon,
        source: 'gps',
        accuracy,
        updatedAt: Date.now(),
      };

      setLiveLocation(nextLoc);
      if (showFeedback) {
        const accLabel =
          typeof accuracy === 'number' && Number.isFinite(accuracy)
            ? ` (precisão ±${Math.round(accuracy)} m)`
            : '';
        setLocationNotice(
          `Localização detectada via GPS / Satélite${accLabel}: ${nextLoc.province || ''}${
            nextLoc.province && nextLoc.district ? ' · ' : ''
          }${nextLoc.district || ''}.`
        );
      }

      await applyWeatherForCoords(nextLoc, signal);
    },
    [applyWeatherForCoords]
  );

  const stopGpsWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const startGpsWatch = useCallback(
    (signal: AbortSignal) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return;
      stopGpsWatch();
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (signal.aborted || manualOverrideRef.current) return;
          void handleResolvedCoords(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy,
            signal,
            false
          );
        },
        () => {
          // Watch errors are silent; initial getCurrentPosition handles fallback
        },
        {
          enableHighAccuracy: true,
          timeout: 25000,
          maximumAge: 30_000,
        }
      );
    },
    [handleResolvedCoords, stopGpsWatch]
  );

  // Localização real automática por GPS/Satélite (com fallback de precisão normal -> Perfil -> Rede/IP)
  const runLiveDetection = useCallback(
    async (options?: {
      forceFresh?: boolean;
      showFeedback?: boolean;
      isStartup?: boolean;
    }) => {
      const {
        forceFresh = false,
        showFeedback = false,
        isStartup = false,
      } = options || {};

      if (!isStartup) {
        manualOverrideRef.current = false;
      } else if (manualOverrideRef.current) {
        return;
      }

      if (showFeedback) {
        setLocationNotice(null);
      }

      mountAbortRef.current?.abort();
      const controller = new AbortController();
      mountAbortRef.current = controller;
      const { signal } = controller;

      setDetectingLocation(true);

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const fb = profileFallbackRef.current;
        if (fb && !manualOverrideRef.current) {
          const fbLoc: LiveLocationInfo = {
            province: fb.province,
            district: fb.district,
            lat: fb.lat,
            lon: fb.lon,
            source: 'profile',
          };
          setLiveLocation(fbLoc);
          await applyWeatherForCoords(fbLoc, signal);
        } else if (!manualOverrideRef.current) {
          const ipLoc = await fetchIpLocationFallback(signal);
          if (ipLoc && !signal.aborted) {
            setLiveLocation(ipLoc);
            await applyWeatherForCoords(ipLoc, signal);
          }
        }
        if (!signal.aborted) {
          setDetectingLocation(false);
          if (showFeedback) {
            setLocationNotice(
              'O navegador não suporta GPS directo. A usar localização por rede/perfil — pode escolher manualmente abaixo.'
            );
          }
        }
        return;
      }

      const requestPosition = (highAcc: boolean) =>
        new Promise<{ pos: GeolocationPosition | null; denied: boolean; code: number }>(
          (resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) => resolve({ pos, denied: false, code: 0 }),
              (err) =>
                resolve({
                  pos: null,
                  denied: err.code === err.PERMISSION_DENIED,
                  code: err.code,
                }),
              {
                enableHighAccuracy: highAcc,
                timeout: highAcc ? 18000 : 10000,
                maximumAge: forceFresh ? 0 : 60_000,
              }
            );
          }
        );

      // Passo 1: Tentar GPS/Satélite de alta precisão
      let result = await requestPosition(true);

      // Passo 2: Se expirou ou sinal satélite fraco em interiores, tentar triangulação Wi-Fi/Rede do dispositivo
      if (!result.pos && !result.denied && !signal.aborted) {
        result = await requestPosition(false);
      }

      if (signal.aborted) return;

      if (result.pos && !manualOverrideRef.current) {
        await handleResolvedCoords(
          result.pos.coords.latitude,
          result.pos.coords.longitude,
          result.pos.coords.accuracy,
          signal,
          showFeedback
        );
        // Manter escuta contínua para melhorar precisão de satélite caso ainda esteja em refino
        startGpsWatch(signal);
        if (!signal.aborted) {
          setDetectingLocation(false);
        }
        return;
      }

      // Passo 3: Se GPS foi recusado ou bloqueado, usar perfil autenticado (com coordenadas exactas do distrito) OU Geo-IP para garantir temperatura em tempo real
      const fb = profileFallbackRef.current;
      if (fb && !manualOverrideRef.current) {
        const fbLoc: LiveLocationInfo = {
          province: fb.province,
          district: fb.district,
          lat: fb.lat,
          lon: fb.lon,
          source: 'profile',
        };
        setLiveLocation((prev) =>
          prev.source === 'gps' || prev.source === 'manual' ? prev : fbLoc
        );
        await applyWeatherForCoords(fbLoc, signal);
      } else if (!manualOverrideRef.current) {
        const ipLoc = await fetchIpLocationFallback(signal);
        if (ipLoc && !signal.aborted) {
          setLiveLocation((prev) =>
            prev.source === 'gps' || prev.source === 'manual' ? prev : ipLoc
          );
          await applyWeatherForCoords(ipLoc, signal);
        }
      }

      if (showFeedback && !signal.aborted) {
        setLocationNotice(
          result.denied
            ? 'Permissão de localização GPS recusada pelo navegador. Active a permissão de localização (GPS/Satélite) nas definições do navegador ou seleccione o distrito abaixo.'
            : 'Sinal GPS/Satélite indisponível neste dispositivo neste momento. A apresentar temperatura pela localização de rede/perfil — pode seleccionar o distrito abaixo.'
        );
      }

      if (!signal.aborted) {
        setDetectingLocation(false);
      }
    },
    [applyWeatherForCoords, handleResolvedCoords, startGpsWatch]
  );

  // Activa imediatamente o localizador GPS/Satélite ao abrir o sistema + actualização periódica em tempo real
  useEffect(() => {
    void runLiveDetection({
      forceFresh: false,
      showFeedback: false,
      isStartup: true,
    });

    let permStatus: PermissionStatus | null = null;
    const handlePermChange = () => {
      if (permStatus?.state === 'granted' && !manualOverrideRef.current) {
        void runLiveDetection({
          forceFresh: true,
          showFeedback: false,
        });
      }
    };
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => {
          permStatus = status;
          status.addEventListener('change', handlePermChange);
        })
        .catch(() => {
          // ignore unsupported browser API
        });
    }

    // Actualização contínua da temperatura em tempo real (a cada 5 minutos e ao regressar ao separador)
    const weatherTimer = window.setInterval(() => {
      const cur = liveLocationRef.current;
      if (Number.isFinite(cur.lat) && Number.isFinite(cur.lon)) {
        void applyWeatherForCoords(cur);
      }
    }, WEATHER_REFRESH_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const cur = liveLocationRef.current;
      const age = cur.updatedAt ? Date.now() - cur.updatedAt : Infinity;
      if (Number.isFinite(cur.lat) && Number.isFinite(cur.lon) && age > 3 * 60 * 1000) {
        void applyWeatherForCoords(cur);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mountAbortRef.current?.abort();
      stopGpsWatch();
      window.clearInterval(weatherTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (permStatus) {
        permStatus.removeEventListener('change', handlePermChange);
      }
    };
  }, [runLiveDetection, applyWeatherForCoords, stopGpsWatch]);

  // Se o utilizador autenticado tiver província/distrito registados e ainda não houver GPS ou escolha manual, usa as coordenadas exactas do distrito registado
  const registerProfileFallback = useCallback(
    (province?: string, district?: string, universityName?: string) => {
      const cleanProv = cleanAdminPrefix(province || '', true);
      const cleanDist = cleanAdminPrefix(district || '', false);
      if (!cleanProv && !cleanDist) return;

      const resolved = resolveCoordsForProvinceDistrict(cleanProv, cleanDist, universityName);
      if (!resolved) return;

      const nextFb = {
        province: cleanProv,
        district: cleanDist,
        lat: resolved.lat,
        lon: resolved.lon,
        fallback: resolved.fallback,
      };
      profileFallbackRef.current = nextFb;

      setLiveLocation((prev) => {
        if (prev.source === 'gps' || prev.source === 'manual') return prev;
        if (prev.province === nextFb.province && prev.district === nextFb.district && Number.isFinite(prev.lat)) {
          return prev;
        }
        const fbLoc: LiveLocationInfo = {
          province: nextFb.province,
          district: nextFb.district,
          lat: nextFb.lat,
          lon: nextFb.lon,
          source: 'profile',
        };
        void applyWeatherForCoords(fbLoc);
        return fbLoc;
      });
    },
    [applyWeatherForCoords]
  );

  const selectLocation = useCallback(
    (loc: LiveLocationInfo, selectedWeather?: WeatherInfo) => {
      manualOverrideRef.current = true;
      stopGpsWatch();
      const stamped: LiveLocationInfo = { ...loc, updatedAt: Date.now() };
      setLiveLocation(stamped);
      setLocationNotice(null);
      if (selectedWeather) {
        setWeather(selectedWeather);
        writeCachedLiveLocation(stamped, selectedWeather);
      } else {
        writeCachedLiveLocation(stamped);
        void applyWeatherForCoords(stamped);
      }
    },
    [applyWeatherForCoords, stopGpsWatch]
  );

  const activateLocator = useCallback(
    (options?: { showFeedback?: boolean; forceFresh?: boolean }) => {
      lastGeoLookupRef.current = null;
      void runLiveDetection({
        forceFresh: options?.forceFresh ?? true,
        showFeedback: options?.showFeedback ?? true,
        isStartup: false,
      });
    },
    [runLiveDetection]
  );

  const locationDisplayLabel = useMemo(() => {
    const formatted = formatProvinceDistrictLabel(liveLocation.province, liveLocation.district);
    if (formatted) return formatted;
    return detectingLocation ? 'A LOCALIZAR GPS / SATÉLITE...' : 'ESCOLHER LOCAL';
  }, [liveLocation.province, liveLocation.district, detectingLocation]);

  const locationTitle = useMemo(() => {
    const accPart =
      liveLocation.source === 'gps' &&
      typeof liveLocation.accuracy === 'number' &&
      Number.isFinite(liveLocation.accuracy)
        ? ` (±${Math.round(liveLocation.accuracy)} m)`
        : '';
    const srcText =
      liveLocation.source === 'gps'
        ? `Localização exacta em tempo real via GPS / Satélite${accPart}`
        : liveLocation.source === 'manual'
          ? 'Localização seleccionada manualmente'
          : liveLocation.source === 'ip'
            ? 'Localização aproximada por rede — clique para activar GPS / Satélite'
            : liveLocation.province || liveLocation.district
              ? 'Localização do perfil registado — clique para activar GPS / Satélite'
              : 'Clique para activar GPS / Satélite ou escolher província e distrito';
    const parts = [
      liveLocation.province ? `Província: ${liveLocation.province}` : '',
      liveLocation.district ? `Distrito: ${liveLocation.district}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return `${srcText}${parts ? ` — ${parts}` : ''}.`;
  }, [liveLocation]);

  const value = useMemo<LiveWeatherContextValue>(
    () => ({
      liveLocation,
      weather,
      detectingLocation,
      locationNotice,
      locationDisplayLabel,
      locationTitle,
      openWeatherModal: () => setShowWeatherModal(true),
      closeWeatherModal: () => setShowWeatherModal(false),
      activateLocator,
      selectLocation,
      registerProfileFallback,
    }),
    [
      liveLocation,
      weather,
      detectingLocation,
      locationNotice,
      locationDisplayLabel,
      locationTitle,
      activateLocator,
      selectLocation,
      registerProfileFallback,
    ]
  );

  return (
    <LiveWeatherContext.Provider value={value}>
      {children}
      <WeatherLocationsModal
        isOpen={showWeatherModal}
        onClose={() => setShowWeatherModal(false)}
        liveLocation={liveLocation}
        weather={weather}
        detectingLocation={detectingLocation}
        locationNotice={locationNotice}
        onActivateLocator={() => activateLocator({ showFeedback: true, forceFresh: true })}
        onSelectLocation={selectLocation}
      />
    </LiveWeatherContext.Provider>
  );
}

export function useLiveWeather(): LiveWeatherContextValue {
  const ctx = useContext(LiveWeatherContext);
  if (!ctx) {
    throw new Error('useLiveWeather deve ser usado dentro de LiveWeatherProvider');
  }
  return ctx;
}
