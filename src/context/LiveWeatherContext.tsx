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
  LiveLocationInfo,
  WeatherInfo,
  WeatherLocationsModal,
} from '../components/WeatherLocationsModal';

const LIVE_LOCATION_CACHE_KEY = 'sigpa_live_login_location_v4';
const LEGACY_CACHE_KEYS = [
  'sigpa_live_login_location_v1',
  'sigpa_live_login_location_v2',
  'sigpa_live_login_location_v3',
];
const CACHE_TTL_MS = 15 * 60 * 1000;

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

export function cleanAdminPrefix(val?: string, stripCity = false): string {
  if (!val) return '';
  let out = val.replace(/^(prov[íi]ncia|distrito|region)\s+d[eoa]s?\s+/i, '').trim();
  if (stripCity) {
    out = out.replace(/^cidade\s+d[eoa]s?\s+/i, '').trim();
  }
  return out;
}

export function formatProvinceDistrictLabel(province?: string, district?: string): string {
  const p = cleanAdminPrefix(province, true);
  const d = cleanAdminPrefix(district, false);
  const dCore = cleanAdminPrefix(district, true);
  if (p && d) {
    if (p.toLowerCase() === d.toLowerCase()) {
      return p.toUpperCase();
    }
    if (p.toLowerCase() === dCore.toLowerCase()) {
      return `${p.toUpperCase()} · ${d.toUpperCase()}`;
    }
    return `${p.toUpperCase()} · ${d.toUpperCase()}`;
  }
  return (p || d || '').toUpperCase();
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
    // Apenas aceita cache de localização exacta (GPS real) ou escolha manual do utilizador — nunca IP (que em Moçambique devolve sempre Maputo)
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

      if (province || district) {
        return { province, district };
      }
    }
  } catch {
    // Try secondary geocoder
  }

  // 2. OpenStreetMap Nominatim fallback
  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=pt&zoom=10`,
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
        return { province, district };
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
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&daily=temperature_2m_max,temperature_2m_min&timezone=auto`,
      { signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const curr = data?.current_weather?.temperature;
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

  const manualOverrideRef = useRef<boolean>(cachedInit?.location?.source === 'manual');
  const mountAbortRef = useRef<AbortController | null>(null);

  const applyWeatherForCoords = useCallback(
    async (loc: LiveLocationInfo, signal?: AbortSignal) => {
      if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lon)) return;
      const w = await fetchOpenMeteoWeather(loc.lat, loc.lon, signal);
      if (signal?.aborted) return;
      if (w) {
        setWeather(w);
        writeCachedLiveLocation(loc, w);
      } else {
        writeCachedLiveLocation(loc);
      }
    },
    []
  );

  // Usa APENAS GPS/Localizador real do dispositivo (não usa IP porque em Moçambique as operadoras reportam sempre Maputo)
  const runLiveDetection = useCallback(
    async (options?: {
      highAccuracy?: boolean;
      forceFresh?: boolean;
      showFeedback?: boolean;
      isStartup?: boolean;
    }) => {
      const {
        highAccuracy = true,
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
        if (!signal.aborted) {
          setDetectingLocation(false);
          if (showFeedback) {
            setLocationNotice(
              'O seu navegador não suporta geolocalização GPS. Seleccione manualmente a sua província e distrito abaixo.'
            );
          }
        }
        return;
      }

      const result = await new Promise<{
        pos: GeolocationPosition | null;
        denied: boolean;
      }>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ pos, denied: false }),
          (err) => resolve({ pos: null, denied: err.code === err.PERMISSION_DENIED }),
          {
            enableHighAccuracy: highAccuracy,
            timeout: highAccuracy ? 12000 : 8000,
            maximumAge: forceFresh ? 0 : 2 * 60 * 1000,
          }
        );
      });

      if (signal.aborted) return;

      if (result.pos && !manualOverrideRef.current) {
        const lat = result.pos.coords.latitude;
        const lon = result.pos.coords.longitude;
        const geo = await reverseGeocodeCoords(lat, lon, signal);
        if (signal.aborted) return;

        if (geo && (geo.province || geo.district)) {
          const nextLoc: LiveLocationInfo = {
            province: geo.province || '',
            district: geo.district || '',
            lat,
            lon,
            source: 'gps',
          };
          setLiveLocation(nextLoc);
          if (showFeedback) {
            setLocationNotice(
              `Localização exacta detectada via GPS: ${nextLoc.province || ''}${
                nextLoc.province && nextLoc.district ? ' · ' : ''
              }${nextLoc.district || ''}.`
            );
          }
          await applyWeatherForCoords(nextLoc, signal);
          setDetectingLocation(false);
          return;
        }
      }

      // Se não houve GPS disponível: nunca assumir Maputo por IP.
      // Apenas usa a província/distrito registados no perfil do utilizador autenticado (se existir).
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
        void applyWeatherForCoords(fbLoc, signal);
      }

      if (showFeedback) {
        setLocationNotice(
          result.denied
            ? 'Permissão de localização GPS recusada pelo navegador. Para mostrar a província e distrito exactos (sem assumir Maputo), permita o GPS no navegador ou escolha o seu distrito abaixo.'
            : 'Não foi possível obter a localização GPS neste momento. Escolha a sua província e distrito abaixo para activar a temperatura real.'
        );
      }

      setDetectingLocation(false);
    },
    [applyWeatherForCoords]
  );

  // Activa imediatamente o localizador GPS ao abrir o sistema
  useEffect(() => {
    void runLiveDetection({
      highAccuracy: true,
      forceFresh: false,
      showFeedback: false,
      isStartup: true,
    });

    let permStatus: PermissionStatus | null = null;
    const handlePermChange = () => {
      if (permStatus?.state === 'granted' && !manualOverrideRef.current) {
        void runLiveDetection({
          highAccuracy: true,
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

    return () => {
      mountAbortRef.current?.abort();
      if (permStatus) {
        permStatus.removeEventListener('change', handlePermChange);
      }
    };
  }, [runLiveDetection]);

  // Se o utilizador autenticado tiver província/distrito registados e não houver GPS nem escolha manual, usa o perfil real do utilizador (sem nunca assumir Maputo)
  const registerProfileFallback = useCallback(
    (province?: string, district?: string, universityName?: string) => {
      const cleanProv = cleanAdminPrefix(province || '', true);
      const cleanDist = cleanAdminPrefix(district || '', false);
      if (!cleanProv && !cleanDist) return;

      const raw = [cleanDist, cleanProv, universityName].filter(Boolean).join(' ').toLowerCase();
      const matched = PROVINCE_FALLBACK_COORDS.find((p) =>
        p.keywords.some((kw) => raw.includes(kw))
      );
      if (!matched) return;

      const nextFb = {
        province: cleanProv,
        district: cleanDist,
        lat: matched.lat,
        lon: matched.lon,
        fallback: matched.fallback,
      };
      profileFallbackRef.current = nextFb;

      setLiveLocation((prev) => {
        if (prev.source === 'gps' || prev.source === 'manual') return prev;
        if (prev.province === nextFb.province && prev.district === nextFb.district) return prev;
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
      setLiveLocation(loc);
      setLocationNotice(null);
      if (selectedWeather) {
        setWeather(selectedWeather);
        writeCachedLiveLocation(loc, selectedWeather);
      } else {
        writeCachedLiveLocation(loc);
        void applyWeatherForCoords(loc);
      }
    },
    [applyWeatherForCoords]
  );

  const activateLocator = useCallback(
    (options?: { showFeedback?: boolean; forceFresh?: boolean }) => {
      void runLiveDetection({
        highAccuracy: true,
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
    return detectingLocation ? 'A LOCALIZAR GPS...' : 'ESCOLHER LOCAL';
  }, [liveLocation.province, liveLocation.district, detectingLocation]);

  const locationTitle = useMemo(() => {
    const srcText =
      liveLocation.source === 'gps'
        ? 'Localização exacta em tempo real (GPS)'
        : liveLocation.source === 'manual'
          ? 'Localização seleccionada manualmente'
          : liveLocation.province || liveLocation.district
            ? 'Localização do perfil registado (GPS inactivo)'
            : 'GPS inactivo — clique para activar o localizador ou escolher a sua província e distrito';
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
