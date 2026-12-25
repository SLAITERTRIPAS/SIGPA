import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Building2, Check, MapPin, Plus, Save, Upload } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { MozambiqueIesUnit } from '../data/mozambiqueIesDirectory';
import { MOZAMBIQUE_PROVINCES_DISTRICTS } from '../data/mozambiqueProvinces';
import { AppView, StudyRegime } from '../types/academic';
import { compressImageToLogoDataUrl } from '../utils/fileStorage';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionHierarchyBlock, InstitutionLogo } from './InstitutionLogo';
import { MozambiqueIesDirectoryPanel } from './MozambiqueIesDirectoryPanel';

export function InstitutionProfileView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    profile,
    universities,
    updateStudentProfile,
    updateUniversityLogo,
    createUniversity,
    createFaculty,
    createCourse,
  } = useAcademic();

  const [selectedProvinceId, setSelectedProvinceId] = useState(
    profile?.provinceId || ''
  );
  const selectedProvince = useMemo(
    () => MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === selectedProvinceId) || null,
    [selectedProvinceId]
  );

  const [selectedDistrictId, setSelectedDistrictId] = useState(
    profile?.districtId || ''
  );
  const selectedDistrict = useMemo(
    () => selectedProvince?.districts.find((d) => d.id === selectedDistrictId) || null,
    [selectedProvince, selectedDistrictId]
  );

  const [selectedUnivId, setSelectedUnivId] = useState(
    profile?.universityId || universities[0]?.id || ''
  );
  const selectedUniv = useMemo(
    () => universities.find((u) => u.id === selectedUnivId) || universities[0] || null,
    [universities, selectedUnivId]
  );

  const [selectedFacId, setSelectedFacId] = useState(
    profile?.facultyId || selectedUniv?.faculties[0]?.id || ''
  );
  const selectedFac = useMemo(
    () => selectedUniv?.faculties.find((f) => f.id === selectedFacId) || null,
    [selectedUniv, selectedFacId]
  );

  const [selectedRegime, setSelectedRegime] = useState<StudyRegime>(profile?.regime || 'Laboral');
  const [selectedCourseId, setSelectedCourseId] = useState(profile?.courseId || '');
  const [durationYears, setDurationYears] = useState<number>(profile?.courseDurationYears || 4);

  const [savingLink, setSavingLink] = useState(false);
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Cadastro no catálogo institucional
  const [univName, setUnivName] = useState('');
  const [univAcronym, setUnivAcronym] = useState('');
  const [newUnivLogoUrl, setNewUnivLogoUrl] = useState('');
  const [updatingLogo, setUpdatingLogo] = useState(false);
  const [newUnivProvinceId, setNewUnivProvinceId] = useState(
    profile?.provinceId || ''
  );
  const [newUnivDistrictId, setNewUnivDistrictId] = useState(
    profile?.districtId || ''
  );
  const [targetUnivId, setTargetUnivId] = useState(
    profile?.universityId || universities[0]?.id || ''
  );
  const [facName, setFacName] = useState('');
  const [targetFacId, setTargetFacId] = useState(
    profile?.facultyId || universities[0]?.faculties[0]?.id || ''
  );
  const [crsName, setCrsName] = useState('');
  const [crsDegree, setCrsDegree] = useState('Licenciatura');
  const [crsRegime, setCrsRegime] = useState<StudyRegime>('Laboral');
  const [crsYears, setCrsYears] = useState(4);
  const [crsSems, setCrsSems] = useState(8);
  const [catalogMsg, setCatalogMsg] = useState<string | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!profile) return;
    if (profile.provinceId) setSelectedProvinceId(profile.provinceId);
    if (profile.districtId) setSelectedDistrictId(profile.districtId);
    setSelectedUnivId(profile.universityId);
    setSelectedFacId(profile.facultyId);
    setSelectedRegime(profile.regime || 'Laboral');
    setSelectedCourseId(profile.courseId);
    setDurationYears(profile.courseDurationYears || 4);
  }, [profile]);

  if (!profile) return null;

  const districtUniversities = useMemo(() => {
    if (!selectedDistrictId) return universities;
    const direct = universities.filter((u) => u.districtId === selectedDistrictId);
    if (direct.length > 0) return direct;
    const provMatches = universities.filter(
      (u) => !u.provinceId || u.provinceId === selectedProvinceId
    );
    return provMatches.length > 0 ? provMatches : universities;
  }, [universities, selectedDistrictId, selectedProvinceId]);

  const facCourses = useMemo(() => {
    if (!selectedFac) return [];
    const matched = selectedFac.courses.filter(
      (c) => !c.regime || c.regime === selectedRegime
    );
    return matched.length > 0 ? matched : selectedFac.courses;
  }, [selectedFac, selectedRegime]);

  const activeSelectedCourse =
    facCourses.find((c) => c.id === selectedCourseId) || facCourses[0] || null;

  const newUnivProvince = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === newUnivProvinceId);

  const handleCurrentUnivLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setLinkMsg(null);
    setUpdatingLogo(true);
    try {
      const logoDataUrl = await compressImageToLogoDataUrl(file, 220);
      await updateUniversityLogo(profile.universityId, logoDataUrl);
      setLinkMsg('Logotipo da instituição aplicado com sucesso a todos os seus documentos.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar o logotipo seleccionado.'
      );
    } finally {
      setUpdatingLogo(false);
      e.target.value = '';
    }
  };

  const handleNewUnivLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const logoDataUrl = await compressImageToLogoDataUrl(file, 220);
      setNewUnivLogoUrl(logoDataUrl);
    } catch {
      setError('Não foi possível processar o ficheiro de logotipo. Use PNG, JPG ou WebP.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveInstitutionLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUniv || !selectedFac || !activeSelectedCourse) {
      setError('Seleccione a instituição, faculdade e curso válidos.');
      return;
    }
    setError(null);
    setLinkMsg(null);
    setSavingLink(true);
    try {
      const cleanYears = Math.max(1, Math.min(10, Number(durationYears) || activeSelectedCourse.durationYears));
      const resolvedLogo =
        selectedUniv.logoUrl ||
        (profile.universityId === selectedUniv.id ? profile.universityLogoUrl : '') ||
        '';
      await updateStudentProfile({
        universityId: selectedUniv.id,
        universityName: selectedUniv.name,
        universityAcronym: selectedUniv.acronym,
        universityLogoUrl: resolvedLogo,
        provinceId: selectedProvince?.id || '',
        provinceName: selectedProvince?.name || '',
        districtId: selectedDistrict?.id || '',
        districtName: selectedDistrict?.name || '',
        facultyId: selectedFac.id,
        facultyName: selectedFac.name,
        courseId: activeSelectedCourse.id,
        courseName: activeSelectedCourse.name,
        academicDegree: activeSelectedCourse.academicDegree,
        courseDurationYears: cleanYears,
        totalSemesters: cleanYears * 2,
        regime: selectedRegime,
      });
      setLinkMsg('Perfil da instituição e vínculo académico actualizados com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao actualizar dados da instituição.');
    } finally {
      setSavingLink(false);
    }
  };

  const handleAddUniv = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCatalogMsg(null);
    if (!univName.trim() || !univAcronym.trim()) {
      setError('Indique o nome e a sigla da instituição.');
      return;
    }
    if (!newUnivLogoUrl) {
      setError('Ao registar uma instituição, deve aplicar o logotipo oficial (PNG, JPG ou WebP).');
      return;
    }
    try {
      const u = await createUniversity(univName, univAcronym, {
        provinceId: newUnivProvinceId,
        districtId: newUnivDistrictId,
        logoUrl: newUnivLogoUrl,
      });
      setTargetUnivId(u.id);
      setTargetFacId('');
      setUnivName('');
      setUnivAcronym('');
      setNewUnivLogoUrl('');
      setCatalogMsg(
        `Instituição "${u.acronym} — ${u.name}" registada com o seu logotipo oficial.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar instituição.');
    }
  };

  const handleAddFac = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCatalogMsg(null);
    if (!targetUnivId || !facName.trim()) return;
    try {
      const f = await createFaculty(targetUnivId, facName);
      setTargetFacId(f.id);
      setFacName('');
      setCatalogMsg(`Faculdade / Extensão "${f.name}" registada com sucesso.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar faculdade.');
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCatalogMsg(null);
    if (!targetUnivId || !targetFacId || !crsName.trim()) return;
    try {
      const c = await createCourse(targetUnivId, targetFacId, {
        name: crsName,
        academicDegree: crsDegree,
        durationYears: crsYears,
        totalSemesters: crsSems,
        regime: crsRegime,
      });
      setCrsName('');
      setCatalogMsg(`Curso "${c.name}" (${c.totalSemesters} semestres) registado com sucesso.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registar curso.');
    }
  };

  const handleUseDirectoryUnit = (unit: MozambiqueIesUnit) => {
    setUnivName(unit.institutionName);
    setUnivAcronym(unit.acronym);
    const prov = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === unit.provinceId);
    if (prov) {
      setNewUnivProvinceId(prov.id);
      const distMatch = prov.districts.find((d) => d.id === unit.districtId);
      setNewUnivDistrictId(distMatch ? distMatch.id : prov.districts[0]?.id || '');
    }
    setCatalogMsg(
      `Dados de "${unit.acronym} — ${unit.institutionName}" pré-preenchidos. Aplique o logotipo oficial para concluir o registo.`
    );
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const targetCatalogUniv =
    universities.find((u) => u.id === targetUnivId) || universities[0] || null;

  const catalogUnivLocation = (() => {
    if (!selectedUniv?.provinceId) return 'Moçambique';
    const prov = MOZAMBIQUE_PROVINCES_DISTRICTS.find((p) => p.id === selectedUniv.provinceId);
    const dist = prov?.districts.find((d) => d.id === selectedUniv.districtId);
    if (prov && dist) return `${dist.name}, ${prov.name}`;
    return prov?.name || 'Moçambique';
  })();

  return (
    <div className="space-y-8">
      <DocumentHeader documentTitle="Perfil da Instituição e Vínculo Académico" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Perfil da Instituição
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Informação da instituição de ensino superior, localização, faculdades, cursos e cadastro institucional.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('student_profile')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Perfil do Estudante</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Ficha Resumo da Instituição Actual */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3.5">
            <InstitutionLogo size="lg" shape="circle" />
            <div>
              <InstitutionHierarchyBlock
                universityName={profile.universityName}
                universityAcronym={profile.universityAcronym}
                districtName={profile.districtName}
                facultyName={profile.facultyName}
                courseName={profile.courseName}
                regime={profile.regime}
              />
              <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {profile.districtName && profile.provinceName
                    ? `${profile.districtName}, ${profile.provinceName}`
                    : profile.provinceName || 'Moçambique'}
                </span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 hover:bg-blue-100 rounded-md cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {updatingLogo
                      ? 'A aplicar logotipo...'
                      : profile.universityLogoUrl
                        ? 'Alterar Logotipo Institucional'
                        : 'Aplicar Logotipo Institucional'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleCurrentUnivLogoUpload}
                    disabled={updatingLogo}
                    className="hidden"
                  />
                </label>
                <span className="text-[11px] text-slate-500">
                  Exibido automaticamente em todos os documentos emitidos.
                </span>
              </div>
            </div>
          </div>

          <div className="text-xs font-mono text-slate-600 tabular-nums">
            Regime {profile.regime || 'Laboral'} · {profile.courseDurationYears} anos ({profile.totalSemesters} semestres)
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-slate-500 block">Faculdade / Extensão</span>
            <span className="text-sm font-medium text-slate-900 mt-0.5 block">
              {profile.facultyName}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Curso Vinculado</span>
            <span className="text-sm font-medium text-slate-900 mt-0.5 block">
              {profile.courseName}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Grau Académico</span>
            <span className="text-sm font-medium text-slate-900 mt-0.5 block">
              {profile.academicDegree}
            </span>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
          {error}
        </div>
      )}

      {linkMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{linkMsg}</span>
        </div>
      )}

      {/* Actualizar Vinculação Institucional do Estudante */}
      <form
        onSubmit={handleSaveInstitutionLink}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="pb-3 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            Vínculo Institucional e Oferta Formativa
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Actualize a localização, instituição, faculdade, regime ou curso em caso de transferência ou ajuste de vínculo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Província</label>
            <select
              value={selectedProvinceId}
              onChange={(e) => {
                const nextProv = MOZAMBIQUE_PROVINCES_DISTRICTS.find(
                  (p) => p.id === e.target.value
                );
                setSelectedProvinceId(e.target.value);
                setSelectedDistrictId(nextProv?.districts[0]?.id || '');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">— Seleccione a província —</option>
              {MOZAMBIQUE_PROVINCES_DISTRICTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Distrito</label>
            <select
              value={selectedDistrictId}
              onChange={(e) => setSelectedDistrictId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              {selectedProvince?.districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Escola de Ensino Superior
            </label>
            <select
              value={selectedUniv?.id || ''}
              onChange={(e) => {
                const u = universities.find((x) => x.id === e.target.value);
                setSelectedUnivId(e.target.value);
                const firstFac = u?.faculties[0];
                setSelectedFacId(firstFac?.id || '');
                const firstCrs = firstFac?.courses[0];
                setSelectedCourseId(firstCrs?.id || '');
                if (firstCrs) setDurationYears(firstCrs.durationYears);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              {districtUniversities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.acronym} — {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Faculdade / Extensão
            </label>
            <select
              value={selectedFac?.id || ''}
              onChange={(e) => {
                const f = selectedUniv?.faculties.find((x) => x.id === e.target.value);
                setSelectedFacId(e.target.value);
                const firstCrs = f?.courses[0];
                setSelectedCourseId(firstCrs?.id || '');
                if (firstCrs) setDurationYears(firstCrs.durationYears);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              {selectedUniv?.faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Regime</label>
            <select
              value={selectedRegime}
              onChange={(e) => setSelectedRegime(e.target.value as StudyRegime)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="Laboral">Laboral</option>
              <option value="Pós-laboral">Pós-laboral</option>
              <option value="EAD">EAD (Ensino a Distância)</option>
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Curso</label>
              <select
                value={activeSelectedCourse?.id || ''}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value);
                  const c = facCourses.find((x) => x.id === e.target.value);
                  if (c) setDurationYears(c.durationYears);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {facCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Anos</label>
              <input
                type="number"
                min={1}
                max={10}
                value={durationYears}
                onChange={(e) => setDurationYears(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingLink}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{savingLink ? 'A guardar...' : 'Guardar Dados da Instituição'}</span>
          </button>
        </div>
      </form>

      {/* Estrutura de Faculdades e Cursos da Instituição Seleccionada */}
      {selectedUniv && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Oferta Formativa — {selectedUniv.acronym} ({selectedUniv.name})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Localização: {catalogUnivLocation} · {selectedUniv.faculties.length} faculdade(s) registada(s)
              </p>
            </div>
          </div>

          {selectedUniv.faculties.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Esta instituição ainda não tem faculdades ou cursos registados no catálogo.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Faculdade / Extensão</th>
                    <th className="py-2.5 px-3">Curso</th>
                    <th className="py-2.5 px-3">Grau</th>
                    <th className="py-2.5 px-3">Regime</th>
                    <th className="py-2.5 px-3 text-right">Duração</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedUniv.faculties.flatMap((fac) =>
                    fac.courses.length === 0
                      ? [
                          <tr key={fac.id}>
                            <td className="py-2.5 px-3 font-medium text-slate-900">{fac.name}</td>
                            <td colSpan={4} className="py-2.5 px-3 text-slate-500">
                              Sem cursos registados
                            </td>
                          </tr>,
                        ]
                      : fac.courses.map((c) => (
                          <tr key={c.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3 text-slate-700">{fac.name}</td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">{c.name}</td>
                            <td className="py-2.5 px-3 text-slate-600">{c.academicDegree}</td>
                            <td className="py-2.5 px-3 text-slate-600">{c.regime || 'Laboral'}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {c.durationYears} anos ({c.totalSemesters} sem.)
                            </td>
                          </tr>
                        ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Directório Nacional de IES de Moçambique */}
      <MozambiqueIesDirectoryPanel onUseInRegistration={handleUseDirectoryUnit} />

      {/* Cadastro de Novas Instituições, Faculdades e Cursos */}
      <section
        ref={catalogSectionRef}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 scroll-mt-20"
      >
        <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
          <Building2 className="w-5 h-5 text-blue-900" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cadastro de Instituições, Faculdades e Cursos
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Adicione novas escolas de ensino superior por distrito, faculdades ou cursos ao catálogo académico.
            </p>
          </div>
        </div>

        {catalogMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
            {catalogMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddUniv} className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">1. Nova Instituição</h3>
            <input
              type="text"
              required
              value={univName}
              onChange={(e) => setUnivName(e.target.value)}
              placeholder="Nome da universidade / instituto"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              required
              value={univAcronym}
              onChange={(e) => setUnivAcronym(e.target.value)}
              placeholder="Sigla (ex: UP)"
              className="w-full px-3 py-2 text-sm uppercase border border-slate-200 rounded-lg"
            />
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-3">
              <InstitutionLogo
                logoUrl={newUnivLogoUrl || null}
                acronym={univAcronym || 'IES'}
                name={univName || 'Nova Instituição'}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-800">
                  Logotipo da Instituição *
                </p>
                <p className="text-[11px] text-slate-500">
                  {newUnivLogoUrl
                    ? 'Logotipo aplicado e pronto para documentos.'
                    : 'Obrigatório para todos os documentos oficiais.'}
                </p>
                <label className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>{newUnivLogoUrl ? 'Alterar Logotipo' : 'Carregar Logotipo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleNewUnivLogoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newUnivProvinceId}
                onChange={(e) => {
                  const p = MOZAMBIQUE_PROVINCES_DISTRICTS.find((x) => x.id === e.target.value);
                  setNewUnivProvinceId(e.target.value);
                  setNewUnivDistrictId(p?.districts[0]?.id || '');
                }}
                className="px-2 py-2 text-xs border border-slate-200 rounded-lg"
              >
                <option value="">— Seleccione a província —</option>
                {MOZAMBIQUE_PROVINCES_DISTRICTS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={newUnivDistrictId}
                onChange={(e) => setNewUnivDistrictId(e.target.value)}
                disabled={!newUnivProvince}
                className="px-2 py-2 text-xs border border-slate-200 rounded-lg disabled:bg-slate-100"
              >
                <option value="">
                  {newUnivProvince ? '— Seleccione o distrito —' : '— Escolha a província —'}
                </option>
                {newUnivProvince?.districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registar Instituição</span>
            </button>
          </form>

          <form onSubmit={handleAddFac} className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">2. Nova Faculdade / Extensão</h3>
            <select
              value={targetCatalogUniv?.id || ''}
              onChange={(e) => {
                setTargetUnivId(e.target.value);
                const u = universities.find((x) => x.id === e.target.value);
                setTargetFacId(u?.faculties[0]?.id || '');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.acronym} — {u.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={facName}
              onChange={(e) => setFacName(e.target.value)}
              placeholder="Nome da faculdade ou extensão"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registar Faculdade</span>
            </button>
          </form>

          <form onSubmit={handleAddCourse} className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">3. Novo Curso</h3>
            <select
              value={targetFacId}
              onChange={(e) => setTargetFacId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="">Seleccione faculdade...</option>
              {targetCatalogUniv?.faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={crsName}
              onChange={(e) => setCrsName(e.target.value)}
              placeholder="Nome do curso"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={crsDegree}
                onChange={(e) => setCrsDegree(e.target.value)}
                className="px-2 py-2 text-xs border border-slate-200 rounded-lg"
              >
                <option value="Licenciatura">Licenciatura</option>
                <option value="Mestrado">Mestrado</option>
                <option value="Bacharelato">Bacharelato</option>
              </select>
              <select
                value={crsRegime}
                onChange={(e) => setCrsRegime(e.target.value as StudyRegime)}
                className="px-2 py-2 text-xs border border-slate-200 rounded-lg"
              >
                <option value="Laboral">Laboral</option>
                <option value="Pós-laboral">Pós-laboral</option>
                <option value="EAD">EAD</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                max={8}
                value={crsYears}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  setCrsYears(y);
                  setCrsSems(y * 2);
                }}
                title="Duração em anos"
                className="px-2 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min={1}
                max={16}
                value={crsSems}
                onChange={(e) => setCrsSems(Number(e.target.value))}
                title="Número de semestres"
                className="px-2 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registar Curso</span>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
