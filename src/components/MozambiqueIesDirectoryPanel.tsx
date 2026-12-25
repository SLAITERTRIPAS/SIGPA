import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Globe,
  Landmark,
  Layers,
  MapPin,
  PlusCircle,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import {
  IesUnitType,
  LegalNature,
  MOZAMBIQUE_IES_CANONICAL,
  MOZAMBIQUE_IES_IMPORTANT_NOTES,
  MOZAMBIQUE_IES_PROVINCE_ORDER,
  MOZAMBIQUE_IES_UNITS,
  MozambiqueIesUnit,
} from '../data/mozambiqueIesDirectory';
import { CatalogUniversity } from '../types/academic';

interface MozambiqueIesDirectoryPanelProps {
  /** Optional handler to pre-fill the "Nova Instituição" registration form */
  onUseInRegistration?: (unit: MozambiqueIesUnit) => void;
  /** Compact standalone header for when mounted as its own view in Director area */
  asPage?: boolean;
}

type DirectoryViewMode = 'geography' | 'canonical';

export function MozambiqueIesDirectoryPanel({
  onUseInRegistration,
  asPage = false,
}: MozambiqueIesDirectoryPanelProps) {
  const { universities } = useAcademic();
  const [viewMode, setViewMode] = useState<DirectoryViewMode>('geography');
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [natureFilter, setNatureFilter] = useState<'all' | LegalNature>('all');
  const [unitTypeFilter, setUnitTypeFilter] = useState<'all' | IesUnitType>('all');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const toggleExpandInstitution = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const findCatalogUniversity = (
    catalogUniversityId?: string,
    acronym?: string,
    name?: string
  ): CatalogUniversity | undefined => {
    if (catalogUniversityId) {
      const byId = universities.find((u) => u.id === catalogUniversityId);
      if (byId) return byId;
    }
    const normAcr = (acronym || '').trim().toLowerCase();
    const normName = (name || '').trim().toLowerCase();
    return universities.find(
      (u) =>
        (normAcr && u.acronym.trim().toLowerCase() === normAcr) ||
        (normName && u.name.trim().toLowerCase() === normName)
    );
  };

  const canonicalById = useMemo(() => {
    const map = new Map<string, (typeof MOZAMBIQUE_IES_CANONICAL)[number]>();
    for (const c of MOZAMBIQUE_IES_CANONICAL) {
      map.set(c.canonicalId, c);
    }
    return map;
  }, []);

  const unitsCountByCanonical = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of MOZAMBIQUE_IES_UNITS) {
      counts.set(u.canonicalId, (counts.get(u.canonicalId) || 0) + 1);
    }
    return counts;
  }, []);

  // Districts available for the selected province
  const availableDistricts = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of MOZAMBIQUE_IES_UNITS) {
      if (provinceFilter === 'all' || u.provinceId === provinceFilter) {
        if (!map.has(u.districtId)) {
          map.set(u.districtId, u.districtName);
        }
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [provinceFilter]);

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MOZAMBIQUE_IES_UNITS.filter((unit) => {
      if (provinceFilter !== 'all' && unit.provinceId !== provinceFilter) return false;
      if (districtFilter !== 'all' && unit.districtId !== districtFilter) return false;
      if (natureFilter !== 'all' && unit.legalNature !== natureFilter) return false;
      if (unitTypeFilter !== 'all' && unit.unitType !== unitTypeFilter) return false;
      if (q) {
        const haystack = [
          unit.institutionName,
          unit.acronym,
          unit.unitLabel,
          unit.provinceName,
          unit.districtName,
          unit.legalNature,
          unit.category,
          unit.verificationNote || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [searchQuery, provinceFilter, districtFilter, natureFilter, unitTypeFilter]);

  // Dynamic summary stats (always reflects total national directory or filtered subset)
  const totals = useMemo(() => {
    const uniqueCanonicalAll = new Set(MOZAMBIQUE_IES_CANONICAL.map((c) => c.canonicalId));
    const publicCanonicalAll = MOZAMBIQUE_IES_CANONICAL.filter(
      (c) => c.legalNature === 'Pública'
    ).length;
    const privateCanonicalAll = MOZAMBIQUE_IES_CANONICAL.filter(
      (c) => c.legalNature === 'Privada'
    ).length;
    const filteredCanonicalIds = new Set(filteredUnits.map((u) => u.canonicalId));
    return {
      totalProvinces: MOZAMBIQUE_IES_PROVINCE_ORDER.length,
      totalUnits: MOZAMBIQUE_IES_UNITS.length,
      totalCanonical: uniqueCanonicalAll.size,
      publicCanonical: publicCanonicalAll,
      privateCanonical: privateCanonicalAll,
      filteredUnitsCount: filteredUnits.length,
      filteredCanonicalCount: filteredCanonicalIds.size,
    };
  }, [filteredUnits]);

  // Grouped by province -> district -> nature
  const geographyGroups = useMemo(() => {
    return MOZAMBIQUE_IES_PROVINCE_ORDER.map((provMeta) => {
      const provUnits = filteredUnits.filter((u) => u.provinceId === provMeta.id);
      if (provUnits.length === 0) return null;

      const districtMap = new Map<
        string,
        { districtId: string; districtName: string; units: MozambiqueIesUnit[] }
      >();
      for (const u of provUnits) {
        if (!districtMap.has(u.districtId)) {
          districtMap.set(u.districtId, {
            districtId: u.districtId,
            districtName: u.districtName,
            units: [],
          });
        }
        districtMap.get(u.districtId)!.units.push(u);
      }

      const districts = Array.from(districtMap.values()).map((d) => ({
        ...d,
        publicUnits: d.units.filter((u) => u.legalNature === 'Pública'),
        privateUnits: d.units.filter((u) => u.legalNature === 'Privada'),
      }));

      return {
        ...provMeta,
        unitCount: provUnits.length,
        districts,
      };
    }).filter((g): g is NonNullable<typeof g> => g !== null);
  }, [filteredUnits]);

  // Grouped by canonical institution (Sede + Polos linked under one identity)
  const canonicalGroups = useMemo(() => {
    const map = new Map<string, MozambiqueIesUnit[]>();
    for (const u of filteredUnits) {
      if (!map.has(u.canonicalId)) map.set(u.canonicalId, []);
      map.get(u.canonicalId)!.push(u);
    }

    return Array.from(map.entries())
      .map(([canonicalId, units]) => {
        const canonical = canonicalById.get(canonicalId);
        if (!canonical) return null;
        const sortedUnits = [...units].sort((a, b) => {
          if (a.unitType !== b.unitType) return a.unitType === 'Sede' ? -1 : 1;
          return a.provinceOrder - b.provinceOrder;
        });
        return {
          canonical,
          units: sortedUnits,
          totalRegisteredUnits: unitsCountByCanonical.get(canonicalId) || units.length,
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null)
      .sort((a, b) => {
        if (a.canonical.legalNature !== b.canonical.legalNature) {
          return a.canonical.legalNature === 'Pública' ? -1 : 1;
        }
        if (b.totalRegisteredUnits !== a.totalRegisteredUnits) {
          return b.totalRegisteredUnits - a.totalRegisteredUnits;
        }
        return a.canonical.name.localeCompare(b.canonical.name, 'pt');
      });
  }, [filteredUnits, canonicalById, unitsCountByCanonical]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    provinceFilter !== 'all' ||
    districtFilter !== 'all' ||
    natureFilter !== 'all' ||
    unitTypeFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setProvinceFilter('all');
    setDistrictFilter('all');
    setNatureFilter('all');
    setUnitTypeFilter('all');
  };

  const renderFacultiesAndCoursesDrawer = (matchedUniv: CatalogUniversity | undefined, institutionLabel: string) => {
    if (!matchedUniv || matchedUniv.faculties.length === 0) {
      return (
        <div className="mt-2.5 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
          Nenhuma faculdade ou curso registado no catálogo activo para <strong>{institutionLabel}</strong> até ao momento.
        </div>
      );
    }

    return (
      <div className="mt-2.5 pt-2.5 border-t border-slate-200 space-y-2">
        <p className="text-[11px] font-bold text-[#0b4b75]">
          Faculdades e Cursos ({matchedUniv.faculties.length} faculdade(s) ·{' '}
          {matchedUniv.faculties.reduce((acc, f) => acc + f.courses.length, 0)} curso(s)):
        </p>
        <div className="grid grid-cols-1 gap-2">
          {matchedUniv.faculties.map((fac) => (
            <div
              key={fac.id}
              className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-900">{fac.name}</span>
                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                  {fac.courses.length} curso(s)
                </span>
              </div>
              {fac.courses.length === 0 ? (
                <p className="text-[10px] text-slate-500">Sem cursos registados nesta faculdade.</p>
              ) : (
                <ul className="space-y-1 pl-1">
                  {fac.courses.map((course) => (
                    <li
                      key={course.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white border border-slate-200/70 rounded px-2.5 py-1"
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <BookOpen className="w-3 h-3 text-[#0b4b75] shrink-0" />
                        <span>{course.name}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {course.academicDegree} · {course.regime || 'Laboral'} · {course.totalSemesters} sem.
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderUnitRow = (unit: MozambiqueIesUnit) => {
    const totalLinked = unitsCountByCanonical.get(unit.canonicalId) || 1;
    const isMultiUnit = totalLinked > 1;
    const expandKey = `unit_${unit.id}`;
    const isExpanded = expandedKeys.has(expandKey);
    const matchedUniv = findCatalogUniversity(
      unit.catalogUniversityId,
      unit.acronym,
      unit.institutionName
    );
    return (
      <div
        key={unit.id}
        className="flex flex-col gap-1 px-3.5 py-2.5 bg-white border border-slate-200/90 rounded-lg hover:border-slate-300 transition-colors"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <button
                type="button"
                onClick={() => toggleExpandInstitution(expandKey)}
                aria-expanded={isExpanded}
                title="Clique para ver as faculdades e cursos desta instituição"
                className="inline-flex items-center gap-1 text-left text-sm font-semibold text-blue-950 hover:text-[#0b4b75] hover:underline cursor-pointer"
              >
                <span>{unit.institutionName}</span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#0b4b75] shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>
              <span className="text-xs font-mono text-slate-600">
                ({unit.acronym})
              </span>
              {unit.unitType === 'Polo / Delegação' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-900 bg-blue-50 px-2 py-0.5 rounded">
                  <GitBranch className="w-3 h-3 shrink-0" />
                  {unit.unitLabel}
                </span>
              )}
              {unit.unitType === 'Sede' && isMultiUnit && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                  Sede · {totalLinked} unidades ligadas
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
              <span>{unit.category}</span>
              <span>·</span>
              <span>{unit.legalNature}</span>
              {unit.unitType === 'Sede' && !isMultiUnit && (
                <>
                  <span>·</span>
                  <span>Unidade única</span>
                </>
              )}
              {matchedUniv && (
                <>
                  <span>·</span>
                  <span className="text-[#0b4b75] font-medium">
                    {matchedUniv.faculties.length} faculdade(s) ·{' '}
                    {matchedUniv.faculties.reduce((acc, f) => acc + f.courses.length, 0)} curso(s)
                  </span>
                </>
              )}
            </div>

            {unit.verificationNote && (
              <p className="text-[11px] text-amber-800 flex items-start gap-1.5 pt-0.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{unit.verificationNote}</span>
              </p>
            )}
          </div>

          {onUseInRegistration && (
            <button
              type="button"
              onClick={() => onUseInRegistration(unit)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-blue-900 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Usar no Cadastro</span>
            </button>
          )}
        </div>

        {isExpanded && renderFacultiesAndCoursesDrawer(matchedUniv, unit.institutionName)}
      </div>
    );
  };

  return (
    <section
      className={
        asPage
          ? 'space-y-6'
          : 'bg-white border border-slate-200 rounded-xl p-6 space-y-6'
      }
    >
      {/* Header */}
      <div
        className={
          asPage
            ? 'bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4'
            : 'pb-4 border-b border-slate-100 space-y-4'
        }
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-900 text-white shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2
                className={
                  asPage
                    ? 'text-xl font-bold text-slate-900 tracking-tight'
                    : 'text-base font-semibold text-slate-900'
                }
              >
                Instituições de Ensino Superior de Moçambique
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
                Organizadas por província, distrito e natureza jurídica (pública ou privada). Sedes e polos são associados ao mesmo registo institucional canónico.
              </p>
            </div>
          </div>

          {/* Toggle de visualização */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('geography')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'geography'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Por Província e Distrito</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('canonical')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'canonical'
                  ? 'bg-white text-blue-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Registo Único (Sede & Polos)</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <span className="text-[11px] font-medium text-slate-500 block">Províncias</span>
            <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
              {totals.totalProvinces}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
            <span className="text-[11px] font-medium text-slate-500 block">Instituições Únicas</span>
            <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
              {totals.totalCanonical}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200/70">
            <span className="text-[11px] font-medium text-blue-900 block">Públicas</span>
            <span className="text-lg font-bold font-mono tabular-nums text-blue-950">
              {totals.publicCanonical}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
            <span className="text-[11px] font-medium text-emerald-900 block">Privadas</span>
            <span className="text-lg font-bold font-mono tabular-nums text-emerald-950">
              {totals.privateCanonical}
            </span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-medium text-slate-500 block">Unidades / Polos</span>
            <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
              {totals.totalUnits}
            </span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div
        className={
          asPage
            ? 'bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3'
            : 'bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3'
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por instituição, sigla, distrito ou província..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <select
            value={provinceFilter}
            onChange={(e) => {
              setProvinceFilter(e.target.value);
              setDistrictFilter('all');
            }}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            aria-label="Filtrar por província"
          >
            <option value="all">Todas as províncias (11)</option>
            {MOZAMBIQUE_IES_PROVINCE_ORDER.map((p) => (
              <option key={p.id} value={p.id}>
                {p.order}. {p.name}
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            aria-label="Filtrar por distrito"
          >
            <option value="all">Todos os distritos</option>
            {availableDistricts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={natureFilter}
              onChange={(e) => setNatureFilter(e.target.value as 'all' | LegalNature)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              aria-label="Filtrar por natureza jurídica"
            >
              <option value="all">Natureza: Todas</option>
              <option value="Pública">Pública</option>
              <option value="Privada">Privada</option>
            </select>
            <select
              value={unitTypeFilter}
              onChange={(e) => setUnitTypeFilter(e.target.value as 'all' | IesUnitType)}
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              aria-label="Filtrar por tipo de unidade"
            >
              <option value="all">Tipo: Todas</option>
              <option value="Sede">Sede</option>
              <option value="Polo / Delegação">Polo</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span>
            A apresentar{' '}
            <strong className="font-mono text-slate-900">{totals.filteredUnitsCount}</strong>{' '}
            unidade(s) de{' '}
            <strong className="font-mono text-slate-900">{totals.filteredCanonicalCount}</strong>{' '}
            instituição(ões) única(s).
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-blue-900 hover:underline font-medium cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* Results Body */}
      {filteredUnits.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-8 text-center space-y-2">
          <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-700">
            Nenhuma instituição corresponde aos filtros seleccionados.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-medium text-blue-900 hover:underline cursor-pointer"
          >
            Repor filtros
          </button>
        </div>
      ) : viewMode === 'geography' ? (
        <div className="space-y-4">
          {geographyGroups.map((prov) => (
            <article
              key={prov.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
            >
              <header className="px-5 py-3.5 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-mono font-bold text-amber-300 shrink-0">
                    {prov.order}.
                  </span>
                  <h3 className="text-sm font-bold tracking-tight truncate">
                    {prov.name}
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-300 shrink-0">
                  {prov.districts.length} distrito(s) · {prov.unitCount} unidade(s)
                </span>
              </header>

              <div className="p-4 sm:p-5 space-y-5 divide-y divide-slate-100">
                {prov.districts.map((dist, distIdx) => (
                  <div
                    key={dist.districtId}
                    className={distIdx > 0 ? 'pt-5 space-y-3' : 'space-y-3'}
                  >
                    <div className="flex items-center gap-2 text-slate-800">
                      <MapPin className="w-4 h-4 text-blue-900 shrink-0" />
                      <h4 className="text-sm font-semibold">{dist.districtName}</h4>
                      <span className="text-[11px] font-mono text-slate-500">
                        ({dist.units.length})
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {dist.publicUnits.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-900">
                            <Landmark className="w-3.5 h-3.5" />
                            <span>Públicas ({dist.publicUnits.length})</span>
                          </div>
                          <div className="space-y-2">
                            {dist.publicUnits.map(renderUnitRow)}
                          </div>
                        </div>
                      )}

                      {dist.privateUnits.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                            <Building2 className="w-3.5 h-3.5" />
                            <span>Privadas ({dist.privateUnits.length})</span>
                          </div>
                          <div className="space-y-2">
                            {dist.privateUnits.map(renderUnitRow)}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {prov.sectionNote && (
                  <div className="pt-4">
                    <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200/70 rounded-lg px-3 py-2 flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      <span>{prov.sectionNote}</span>
                    </p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {canonicalGroups.map(({ canonical, units, totalRegisteredUnits }) => {
            const expandKey = `canon_${canonical.canonicalId}`;
            const isExpanded = expandedKeys.has(expandKey);
            const matchedUniv = findCatalogUniversity(
              canonical.catalogUniversityId,
              canonical.acronym,
              canonical.name
            );
            return (
              <article
                key={canonical.canonicalId}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpandInstitution(expandKey)}
                        aria-expanded={isExpanded}
                        title="Clique para ver as faculdades e cursos desta instituição"
                        className="inline-flex items-center gap-1 text-left text-sm font-bold text-blue-950 hover:text-[#0b4b75] hover:underline cursor-pointer"
                      >
                        <span>{canonical.name}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-[#0b4b75] shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                      </button>
                      <span className="text-xs font-mono text-slate-600">
                        ({canonical.acronym})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {canonical.category} · {canonical.legalNature} · Sede: {canonical.headquartersDistrictLabel}, {canonical.headquartersProvinceName}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-blue-900 bg-blue-50 px-2 py-0.5 rounded shrink-0">
                    {totalRegisteredUnits} {totalRegisteredUnits === 1 ? 'unidade' : 'unidades'}
                  </span>
                </div>

                {isExpanded && renderFacultiesAndCoursesDrawer(matchedUniv, canonical.name)}

                <div className="space-y-1.5">
                  {units.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-100 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">
                          {u.districtName}
                        </span>
                        <span className="text-slate-500"> — {u.provinceName}</span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-600 shrink-0">
                        {u.unitType === 'Sede' ? 'Sede' : u.unitLabel}
                      </span>
                    </div>
                  ))}
                </div>

                {canonical.notes && (
                  <p className="text-[11px] text-amber-800 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <span>{canonical.notes}</span>
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Observações Importantes */}
      <aside className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-2.5">
        <div className="flex items-center gap-2 text-slate-900">
          <AlertCircle className="w-4 h-4 text-blue-900 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider">
            Observações Importantes
          </h3>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-5">
          {MOZAMBIQUE_IES_IMPORTANT_NOTES.map((note, idx) => (
            <li key={idx} className="leading-relaxed">
              {note}
            </li>
          ))}
        </ul>
      </aside>
    </section>
  );
}
