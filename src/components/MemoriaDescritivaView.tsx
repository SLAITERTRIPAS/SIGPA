import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  FileText,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import {
  MOZAMBIQUE_IES_CANONICAL,
  MOZAMBIQUE_IES_PROVINCE_ORDER,
  MOZAMBIQUE_IES_UNITS,
} from '../data/mozambiqueIesDirectory';
import { InstitutionLogo } from './InstitutionLogo';

interface MemoriaMetadata {
  institutionName: string;
  courseName: string;
  facultyName: string;
  departmentName: string;
  title: string;
  scientificArea: string;
  principalInvestigator: string;
  coInvestigators: string;
  natureAndPurpose: string;
  executionPeriod: string;
  city: string;
  year: string;
}

type SectionFilter =
  | 'all'
  | 'pre_textuais'
  | 'cap1'
  | 'cap2'
  | 'cap3'
  | 'cap4'
  | 'cap5'
  | 'cap6'
  | 'cap7'
  | 'pos_textuais'
  | 'resumo_sgu';

const FILTER_TABS: Array<{ id: SectionFilter; label: string }> = [
  { id: 'all', label: 'Todas as Páginas (30 + Capas)' },
  { id: 'pre_textuais', label: 'I. Pré-Textuais (Capas + p. 1–4)' },
  { id: 'cap1', label: 'Cap. I (p. 5–10)' },
  { id: 'cap2', label: 'Cap. II (p. 11–12)' },
  { id: 'cap3', label: 'Cap. III (p. 13–15)' },
  { id: 'cap4', label: 'Cap. IV (p. 16–18)' },
  { id: 'cap5', label: 'Cap. V (p. 19–21)' },
  { id: 'cap6', label: 'Cap. VI (p. 22)' },
  { id: 'cap7', label: 'Cap. VII (p. 23–24)' },
  { id: 'pos_textuais', label: 'III. Pós-Textuais (p. 25–29)' },
  { id: 'resumo_sgu', label: 'IV. Estrutura SGU (p. 30)' },
];

const TOTAL_PAGES = 30;

interface A4PageProps {
  pageNumber?: number;
  sheetId?: string;
  runningTitle: string;
  footerText: string;
  hideNumber?: boolean;
  children: React.ReactNode;
}

function A4Page({
  pageNumber,
  sheetId,
  runningTitle,
  footerText,
  hideNumber = false,
  children,
}: A4PageProps) {
  return (
    <article
      id={sheetId || (pageNumber ? `memoria-page-${pageNumber}` : undefined)}
      className="a4-page rounded-sm border border-slate-300 shadow-[0_6px_28px_rgba(15,23,42,0.12)]"
    >
      {/* Running header on numbered pages only (excluded from Capa & Contra-capa) */}
      {!hideNumber && (
        <header className="flex items-center justify-between gap-4 pb-2 mb-3.5 border-b border-slate-200 text-[10pt] uppercase tracking-wider text-slate-500">
          <span className="truncate font-medium">{runningTitle}</span>
          <span className="font-bold text-slate-800 shrink-0">
            {pageNumber}
          </span>
        </header>
      )}

      <div className="flex-1 text-[12pt] leading-[1.5] text-slate-900 text-justify space-y-2.5">
        {children}
      </div>

      {/* Footer with developer name, course, institution, year (and page count except Capa & Contra-capa) */}
      <footer className="pt-2 mt-3 border-t border-slate-200 flex items-center justify-between gap-3 text-[10pt] text-slate-600">
        <span className="truncate font-medium">
          {footerText}
        </span>
        {!hideNumber && pageNumber !== undefined && (
          <span className="font-semibold text-slate-800 shrink-0">
            Página {pageNumber} de {TOTAL_PAGES}
          </span>
        )}
      </footer>
    </article>
  );
}

function ChapterHeading({ label, title }: { label: string; title: string }) {
  return (
    <div className="border-b-2 border-[#163178] pb-1 mb-2.5 text-left">
      <p className="text-[12pt] font-bold uppercase tracking-wider text-[#163178] leading-[1.5]">
        {label}
      </p>
      <h2 className="text-[14pt] font-bold text-slate-900 uppercase leading-[1.5]">
        {title}
      </h2>
    </div>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[12pt] font-bold text-slate-900 mt-2 mb-0.5 leading-[1.5] text-left">
      {children}
    </h3>
  );
}

export function MemoriaDescritivaView() {
  const {
    user,
    profile,
    curriculum,
    semesters,
    subjects,
    history,
    lecturers,
    subjectAssignments,
    uploadedDocuments,
    courseManagement,
    directorProfile,
  } = useAcademic();

  const defaultMeta = useMemo<MemoriaMetadata>(
    () => ({
      institutionName:
        profile?.universityName ||
        'Instituição de Ensino Superior de Moçambique',
      courseName:
        profile?.courseName ||
        courseManagement.courseName ||
        'Licenciatura em Informática',
      facultyName:
        profile?.facultyName ||
        courseManagement.facultyName ||
        'Faculdade / Escola / Unidade Orgânica',
      departmentName:
        directorProfile.department ||
        'Departamento de Informática e Tecnologias de Informação',
      title:
        'Sistema de Gestão do Percurso Académico (SIGPA): Modelo Multi-Institucional para o Ensino Superior em Moçambique',
      scientificArea:
        'Ciências Exactas e Engenharia · Engenharia de Software e Sistemas de Informação Educacionais',
      principalInvestigator:
        profile?.fullName || directorProfile.fullName || 'Nome do Desenvolvedor',
      coInvestigators:
        'Equipa de Docentes, Diretores de Curso e Técnicos de Registo Académico',
      natureAndPurpose:
        'Trabalho de final de curso / projecto de investigação aplicada orientado para a concepção, desenvolvimento e validação de uma plataforma multi-institucional resiliente (Web e PWA instalável para Android) de apoio à monitorização preventiva do percurso académico, gestão de créditos, detecção antecipada de irregularidades e calendarização de exames no ensino superior.',
      executionPeriod: 'Janeiro de 2026 – Dezembro de 2026 (12 meses)',
      city: profile?.districtName || profile?.provinceName || '',
      year: String(new Date().getFullYear()),
    }),
    [
      profile,
      courseManagement.courseName,
      courseManagement.facultyName,
      directorProfile.department,
      directorProfile.fullName,
    ]
  );

  const storageKey = user
    ? `sgaea_memoria_meta_a4_v1_${user.uid}`
    : 'sgaea_memoria_meta_a4_v1_guest';

  const [meta, setMeta] = useState<MemoriaMetadata>(defaultMeta);
  const [activeFilter, setActiveFilter] = useState<SectionFilter>('all');
  const [editing, setEditing] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MemoriaMetadata>;
        setMeta({ ...defaultMeta, ...parsed });
      } else {
        setMeta(defaultMeta);
      }
    } catch {
      setMeta(defaultMeta);
    }
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    getDoc(doc(db, 'students', uid, 'memoriaMetadata', 'config'))
      .then((snap) => {
        if (!snap.exists()) return;
        const payload = snap.data()?.data as Partial<MemoriaMetadata> | undefined;
        if (payload && typeof payload === 'object') {
          const merged = { ...defaultMeta, ...payload };
          setMeta(merged);
          try {
            localStorage.setItem(storageKey, JSON.stringify(merged));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, [storageKey, defaultMeta]);

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(storageKey, JSON.stringify(meta));
    } catch {
      // ignore storage errors
    }
    if (auth.currentUser) {
      const uid = auth.currentUser.uid;
      setDoc(doc(db, 'students', uid, 'memoriaMetadata', 'config'), {
        uid,
        data: meta,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    setEditing(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const handleResetMeta = () => {
    setMeta(defaultMeta);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  };

  const iesStats = useMemo(() => {
    const publicCount = MOZAMBIQUE_IES_CANONICAL.filter(
      (i) => i.legalNature === 'Pública'
    ).length;
    const privateCount = MOZAMBIQUE_IES_CANONICAL.filter(
      (i) => i.legalNature === 'Privada'
    ).length;
    const byProvince = MOZAMBIQUE_IES_PROVINCE_ORDER.map((prov) => {
      const units = MOZAMBIQUE_IES_UNITS.filter((u) => u.provinceId === prov.id);
      const uniqueCanonical = new Set(units.map((u) => u.canonicalId)).size;
      const publicUnits = units.filter((u) => u.legalNature === 'Pública').length;
      const privateUnits = units.filter((u) => u.legalNature === 'Privada').length;
      return {
        id: prov.id,
        order: prov.order,
        name: prov.name.replace(/^Província d[aeo]\s+/i, ''),
        totalUnits: units.length,
        uniqueCanonical,
        publicUnits,
        privateUnits,
      };
    });
    return {
      provinces: MOZAMBIQUE_IES_PROVINCE_ORDER.length,
      canonical: MOZAMBIQUE_IES_CANONICAL.length,
      publicCount,
      privateCount,
      units: MOZAMBIQUE_IES_UNITS.length,
      byProvince,
    };
  }, []);

  const show = (key: SectionFilter) =>
    activeFilter === 'all' || activeFilter === key;

  const runningTitle = 'SIGPA — Memória Descritiva do Projecto de Pesquisa Científica';
  const footerText = `${meta.principalInvestigator} · ${meta.courseName} · ${meta.institutionName} · ${meta.year}`;

  const tocEntries: Array<{ label: string; page: number; indent?: boolean; bold?: boolean }> = [
    { label: 'I. ELEMENTOS PRÉ-TEXTUAIS', page: 1, bold: true },
    { label: '1. Resumo e 2. Palavras-chave', page: 1, indent: true },
    { label: '3. Abstract e Keywords', page: 2, indent: true },
    { label: '4. Índice', page: 3, indent: true },
    { label: '5. Lista de abreviaturas e siglas', page: 4, indent: true },
    { label: 'II. ELEMENTOS TEXTUAIS', page: 5, bold: true },
    { label: 'CAPÍTULO I. INTRODUÇÃO', page: 5, bold: true },
    { label: '1.1 Contextualização e 1.2 Problematização', page: 5, indent: true },
    { label: '1.3 Pergunta central e 1.4 Perguntas específicas', page: 6, indent: true },
    { label: '1.5 Hipóteses de investigação e 1.6 Justificativa', page: 7, indent: true },
    { label: '1.7 Objectivos da Investigação (1.7.1 – 1.7.2)', page: 8, indent: true },
    { label: '1.7.2 Objectivos Específicos (6–10) e Coerência Metodológica', page: 9, indent: true },
    { label: '1.8 Delimitação do problema e 1.9 Organização do trabalho', page: 10, indent: true },
    { label: 'CAPÍTULO II. FUNDAMENTAÇÃO TEÓRICA', page: 11, bold: true },
    { label: '2.1 Revisão da literatura e 2.2 Fundamentação conceptual', page: 11, indent: true },
    { label: '2.3 Fundamentação teórica, 2.4 Estado da arte e 2.5 Enquadramento legal', page: 12, indent: true },
    { label: 'CAPÍTULO III. METODOLOGIA DA INVESTIGAÇÃO', page: 13, bold: true },
    { label: '3.1 Abordagem, 3.2 Tipo, 3.3 Métodos e 3.4 População e amostra', page: 13, indent: true },
    { label: '3.5 Técnicas de recolha, 3.6 Instrumentos e 3.7 Procedimentos', page: 14, indent: true },
    { label: '3.8 Técnicas de análise, 3.9 Ética e 3.10 Limitações', page: 15, indent: true },
    { label: 'CAPÍTULO IV. PLANO DE EXECUÇÃO DO PROJECTO', page: 16, bold: true },
    { label: '4.1 Actividades previstas e 4.2 Etapas e entregáveis', page: 16, indent: true },
    { label: '4.3 Cronograma de actividades e 4.4 Equipa e papéis', page: 17, indent: true },
    { label: '4.5 Recursos, arquitectura tecnológica e 4.6 Gestão de riscos', page: 18, indent: true },
    { label: 'CAPÍTULO V. RESULTADOS E IMPACTOS ESPERADOS', page: 19, bold: true },
    { label: '5.1 Resultados científicos e 5.2 Produtos verificados no sistema', page: 19, indent: true },
    { label: '5.3 Impacto académico, 5.4 Institucional e 5.5 Social', page: 20, indent: true },
    { label: '5.6 Sustentabilidade, disseminação e 5.7 Matriz de alinhamento', page: 21, indent: true },
    { label: 'CAPÍTULO VI. MONITORIA E AVALIAÇÃO (6.1 – 6.5)', page: 22, bold: true },
    { label: 'CAPÍTULO VII. CONCLUSÃO E CONSIDERAÇÕES FINAIS', page: 23, bold: true },
    { label: '7.1 Síntese de cumprimento e 7.2 Viabilidade técnica e institucional', page: 23, indent: true },
    { label: '7.3 Considerações finais e 7.4 Recomendações de adopção', page: 24, indent: true },
    { label: 'III. ELEMENTOS PÓS-TEXTUAIS', page: 25, bold: true },
    { label: '1. Referências bibliográficas (Norma APA 7.ª edição)', page: 25, indent: true },
    { label: '2. Apêndices (A–D: instrumentos, regras RG01–RG16 e rotas)', page: 26, indent: true },
    { label: '3. Anexos técnicos e cobertura provincial das IES', page: 28, indent: true },
    { label: '4. Declarações, autorizações e depósito institucional', page: 29, indent: true },
    { label: 'IV. ESTRUTURA RESUMIDA PARA SISTEMA DE GESTÃO UNIVERSITÁRIA', page: 30, bold: true },
  ];

  const jumpToPage = (pageNum: number) => {
    setActiveFilter('all');
    setTimeout(() => {
      const el = document.getElementById(`memoria-page-${pageNum}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="space-y-5">
      {/* Control Toolbar (hidden when printing) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#163178] text-white shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 tracking-tight">
                Memória Descritiva do Projecto de Pesquisa Científica
              </h1>
              <p className="text-xs text-slate-600">
                Capa e contra-capa sem numeração seguidas de <strong>{TOTAL_PAGES} folhas A4 numeradas</strong> (Times New Roman · 14pt títulos / 12pt subtítulos e corpo · entrelinha 1,5).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditing(!editing)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editing ? 'Fechar Edição' : 'Editar Capa / Dados'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveFilter('all');
                setTimeout(() => {
                  openPdfFromElement(printableRef.current, {
                    title: 'Memória Descritiva do Projecto de Pesquisa Científica — SIGPA',
                    fileName: 'memoria_descritiva_sigpa.pdf',
                    justifyText: true,
                  });
                }, 150);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#163178] hover:bg-[#10255d] rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir / Exportar PDF (A4)</span>
            </button>
          </div>
        </div>

        {savedToast && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>Metadados da Memória Descritiva guardados com sucesso.</span>
          </div>
        )}

        {/* Editable Metadata Form */}
        {editing && (
          <form
            onSubmit={handleSaveMeta}
            className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"
          >
            <div>
              <label className="block font-medium text-slate-700 mb-1">Instituição de Ensino Superior</label>
              <input
                type="text"
                value={meta.institutionName}
                onChange={(e) => setMeta({ ...meta, institutionName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Faculdade / Escola / Unidade Orgânica</label>
              <input
                type="text"
                value={meta.facultyName}
                onChange={(e) => setMeta({ ...meta, facultyName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Departamento / Centro de Investigação</label>
              <input
                type="text"
                value={meta.departmentName}
                onChange={(e) => setMeta({ ...meta, departmentName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Título do Projecto de Pesquisa</label>
              <input
                type="text"
                value={meta.title}
                onChange={(e) => setMeta({ ...meta, title: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Área Científica</label>
              <input
                type="text"
                value={meta.scientificArea}
                onChange={(e) => setMeta({ ...meta, scientificArea: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Curso</label>
              <input
                type="text"
                value={meta.courseName}
                onChange={(e) => setMeta({ ...meta, courseName: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nome do Desenvolvedor / Autor</label>
              <input
                type="text"
                value={meta.principalInvestigator}
                onChange={(e) => setMeta({ ...meta, principalInvestigator: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Co-investigadores</label>
              <input
                type="text"
                value={meta.coInvestigators}
                onChange={(e) => setMeta({ ...meta, coInvestigators: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Período Previsto de Execução</label>
              <input
                type="text"
                value={meta.executionPeriod}
                onChange={(e) => setMeta({ ...meta, executionPeriod: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Local (Cidade / Província)</label>
              <input
                type="text"
                value={meta.city}
                onChange={(e) => setMeta({ ...meta, city: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Ano de Apresentação</label>
              <input
                type="text"
                value={meta.year}
                onChange={(e) => setMeta({ ...meta, year: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetMeta}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Repor Padrão</span>
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold text-white bg-[#163178] hover:bg-[#10255d] rounded-lg cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Guardar Dados</span>
              </button>
            </div>
          </form>
        )}

        {/* Section Filter Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeFilter === tab.id
                  ? 'bg-[#163178] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Desk surface displaying physically separated A4 paper pages */}
      <div
        ref={printableRef}
        className="a4-desk bg-slate-200/80 border border-slate-300 rounded-xl p-4 sm:p-8 flex flex-col items-center gap-8 printable-document"
      >
        {/* ==================== CAPA (SEM NUMERAÇÃO, FORA DO ÍNDICE) ==================== */}
        {show('pre_textuais') && (
          <A4Page sheetId="memoria-cover-1" runningTitle={runningTitle} footerText={footerText} hideNumber>
            <div className="h-full min-h-[240mm] flex flex-col justify-between items-center text-center py-5 border border-slate-300 px-8">
              <div className="space-y-1.5">
                <div className="flex justify-center mb-2">
                  <InstitutionLogo size="lg" shape="circle" />
                </div>
                <p className="text-[12pt] font-bold uppercase tracking-wider text-slate-900 leading-[1.5]">
                  {meta.institutionName}
                </p>
                <p className="text-[12pt] font-semibold uppercase text-slate-700 leading-[1.5]">
                  {meta.facultyName}
                </p>
                <p className="text-[12pt] text-slate-600 leading-[1.5]">
                  {meta.departmentName}
                </p>
              </div>

              <div className="space-y-4 max-w-[148mm] my-auto py-4">
                <p className="text-[12pt] font-bold uppercase tracking-wider text-[#163178] border-y border-[#163178]/30 py-1 inline-block px-4 leading-[1.5]">
                  Memória Descritiva de Projecto de Pesquisa Científica
                </p>
                <h1 className="text-[14pt] font-bold text-slate-950 uppercase leading-[1.5]">
                  {meta.title}
                </h1>
                <p className="text-[12pt] text-slate-700 leading-[1.5]">
                  <strong>Área Científica:</strong> {meta.scientificArea}
                </p>
              </div>

              <div className="w-full space-y-3 text-[12pt] leading-[1.5]">
                <div className="space-y-1 border-t border-slate-200 pt-3">
                  <p>
                    <strong>Investigador Principal:</strong> {meta.principalInvestigator}
                  </p>
                  <p className="text-slate-700">
                    <strong>Co-investigadores:</strong> {meta.coInvestigators}
                  </p>
                </div>
                <p className="text-[12pt] font-bold uppercase tracking-widest text-slate-900 pt-2">
                  {meta.city}, {meta.year}
                </p>
              </div>
            </div>
          </A4Page>
        )}

        {/* ==================== CONTRA-CAPA / FOLHA DE ROSTO (SEM NUMERAÇÃO, FORA DO ÍNDICE) ==================== */}
        {show('pre_textuais') && (
          <A4Page sheetId="memoria-cover-2" runningTitle={runningTitle} footerText={footerText} hideNumber>
            <div className="min-h-[235mm] flex flex-col justify-between py-2">
              <div className="text-center space-y-1">
                <p className="text-[12pt] font-bold uppercase tracking-wider text-[#163178] leading-[1.5]">
                  I. Elementos Pré-Textuais · Folha de Rosto
                </p>
                <h2 className="text-[14pt] font-bold text-slate-950 uppercase leading-[1.5] max-w-[155mm] mx-auto pt-1">
                  {meta.title}
                </h2>
              </div>

              <div className="ml-auto w-[74%] border-l-2 border-[#163178] pl-3.5 py-1.5 space-y-1.5 text-[12pt] leading-[1.5] text-slate-800 bg-slate-50/70 pr-3 rounded-r">
                <p>
                  <strong>Natureza e finalidade:</strong> {meta.natureAndPurpose}
                </p>
              </div>

              <div className="border border-slate-200 rounded p-3 space-y-1.5 text-[11pt] leading-[1.4] bg-white">
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-1">
                  <span className="font-semibold text-slate-600">Investigador</span>
                  <span className="col-span-2 text-slate-900 font-medium">{meta.principalInvestigator}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-1">
                  <span className="font-semibold text-slate-600">Co-investigadores</span>
                  <span className="col-span-2 text-slate-800">{meta.coInvestigators}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-1">
                  <span className="font-semibold text-slate-600">Instituição</span>
                  <span className="col-span-2 text-slate-900 font-medium">{meta.institutionName}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-1">
                  <span className="font-semibold text-slate-600">Unidade Orgânica</span>
                  <span className="col-span-2 text-slate-800">{meta.facultyName}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-1">
                  <span className="font-semibold text-slate-600">Departamento</span>
                  <span className="col-span-2 text-slate-800">{meta.departmentName}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 border-b border-slate-100 pb-1">
                  <span className="font-semibold text-slate-600">Curso</span>
                  <span className="col-span-2 text-slate-800">{meta.courseName}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Período</span>
                  <span className="col-span-2 text-slate-900">{meta.executionPeriod}</span>
                </div>
              </div>

              <div className="text-center text-[12pt] font-bold uppercase tracking-widest text-slate-900 leading-[1.5]">
                {meta.city}, {meta.year}
              </div>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 1: RESUMO & PALAVRAS-CHAVE ==================== */}
        {show('pre_textuais') && (
          <A4Page pageNumber={1} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="I. Elementos Pré-Textuais" title="1. Resumo e 2. Palavras-Chave" />

            <SectionHeading>1. Resumo</SectionHeading>
            <p>
              No quotidiano das Instituições de Ensino Superior (IES) moçambicanas, acompanhar o percurso académico torna-se difícil quando fichas de inscrição, declarações de notas e horários se encontram dispersos ou temporariamente inacessíveis por pendências administrativas. Consequentemente, muitos estudantes só descobrem na recta final do curso a ausência de classificações lançadas ou cadeiras em atraso por regularizar.
            </p>
            <p>
              Para responder a este desafio, desenvolveu-se o <em>Sistema de Gestão do Percurso Académico (SIGPA)</em>. A entrada unificada separa automaticamente o acesso do estudante (código ou conta Google com recuperação multifactor) do docente ou director de curso (NUIT de 9 dígitos). O motor calcula médias ponderadas (40% frequência e 60% exame; 100% exame em cadeiras em atraso), emite alertas preventivos automáticos, disponibiliza o Chat do Curso por disciplina e gera horários sem conflitos nos regimes Laboral, Pós-laboral e EAD, marcando a recorrência exactamente 15 dias após o exame normal.
            </p>
            <p>
              Metodologicamente, seguiu-se o <em>Design Science Research</em> com codificação das regras RG01–RG16 em React, TypeScript, Express e Firebase Firestore, leitura documental assistida no servidor com fallback multi-modelo e revisão humana, abrangendo {iesStats.canonical} IES canónicas ({iesStats.units} unidades em {iesStats.provinces} províncias) e empacotamento PWA offline.
            </p>

            <div className="pt-2 border-t border-slate-200">
              <SectionHeading>2. Palavras-chave</SectionHeading>
              <p className="font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded px-3.5 py-2">
                Acompanhamento académico preventivo; Gestão universitária; Ensino superior em Moçambique; Calendário de exames; Aplicação web progressiva (PWA).
              </p>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 2: ABSTRACT & KEYWORDS ==================== */}
        {show('pre_textuais') && (
          <A4Page pageNumber={2} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="I. Elementos Pré-Textuais" title="3. Abstract and Keywords" />

            <SectionHeading>3. Abstract</SectionHeading>
            <p>
              In daily academic administration across higher education institutions (HEIs) in Mozambique, tracking student progression becomes fragile when enrolment slips, grade transcripts, and timetables remain scattered or temporarily restricted due to financial holds. Consequently, students frequently reach their final year before noticing unrecorded grades or unresolved backlog courses.
            </p>
            <p>
              Addressing this gap, this project designs and implements the <em>Academic Path Management System (SIGPA)</em>. A unified entry screen enforces role isolation between students (student code or Google account with multi-factor recovery) and lecturers or course directors (9-digit NUIT). The engine calculates weighted averages (40% coursework + 60% exam; 100% exam for backlog courses), raises automatic preventive alerts, supports a per-subject Course Chat, and produces conflict-free schedules across regular, backlog, distance learning (EAD) weekends, and <em>recorrência</em> exams strictly 15 days apart.
            </p>
            <p>
              Built using <em>Design Science Research</em> with React, TypeScript, Express, and Firebase Firestore enforcing business rules RG01–RG16, the platform incorporates server-side AI document parsing with multi-model fallback, a directory of {iesStats.canonical} canonical HEIs ({iesStats.units} units across {iesStats.provinces} provinces), and offline-ready PWA packaging.
            </p>

            <div className="pt-2 border-t border-slate-200">
              <SectionHeading>Keywords</SectionHeading>
              <p className="font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded px-3.5 py-2">
                Preventive academic tracking; Higher education management; Mozambique; Exam timetabling; Progressive Web App (PWA).
              </p>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 3: ÍNDICE ==================== */}
        {show('pre_textuais') && (
          <A4Page pageNumber={3} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="I. Elementos Pré-Textuais" title="4. Índice" />

            <div className="space-y-0.5 text-[10.5pt] leading-[1.32]">
              {tocEntries.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => jumpToPage(item.page)}
                  className={`w-full flex items-baseline gap-1.5 text-left hover:text-[#163178] cursor-pointer ${
                    item.indent ? 'pl-4 text-slate-800' : 'text-slate-950'
                  } ${item.bold ? 'font-bold pt-0.5' : ''}`}
                >
                  <span className="shrink-0">{item.label}</span>
                  <span className="flex-1 border-b border-dotted border-slate-300 mx-1" />
                  <span className="font-semibold shrink-0">{item.page}</span>
                </button>
              ))}
            </div>

            <div className="mt-2 bg-slate-50 border border-slate-200 rounded p-2.5 text-[10.5pt] leading-[1.38] text-slate-700">
              <p className="font-bold text-[#163178] uppercase">
                Nota de Estruturação e Paginação Académica
              </p>
              <p>
                A Capa e a Contra-capa antecedem os elementos numerados e não figuram na contagem do Índice. A numeração sequencial inicia no Resumo (Página 1) e percorre as {TOTAL_PAGES} páginas em Times New Roman (14pt títulos, 12pt subtítulos/texto, entrelinha 1,5).
              </p>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 4: LISTA DE ABREVIATURAS E SIGLAS ==================== */}
        {show('pre_textuais') && (
          <A4Page pageNumber={4} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="I. Elementos Pré-Textuais" title="5. Lista de Abreviaturas e Siglas" />

            <p className="text-[11pt] leading-[1.4] text-slate-700">
              Relação por ordem alfabética das siglas e acrónimos técnicos e institucionais utilizados nesta Memória Descritiva e no SIGPA:
            </p>
            <table className="w-full border-collapse text-[10pt] leading-[1.32]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2.5 w-24 font-bold">Sigla</th>
                  <th className="py-1 px-2.5 font-bold">Significado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                {[
                  ['API', 'Application Programming Interface (Interface de Programação de Aplicações)'],
                  ['CNAQ', 'Conselho Nacional de Avaliação de Qualidade do Ensino Superior'],
                  ['CSV', 'Comma-Separated Values (formato tabular para planos curriculares e pautas)'],
                  ['EAD', 'Ensino a Distância (regime com exames ao sábado e domingo)'],
                  ['ERP', 'Enterprise Resource Planning (sistema de gestão integrada institucional)'],
                  ['HTTPS', 'HyperText Transfer Protocol Secure (comunicação web encriptada)'],
                  ['IA', 'Inteligência Artificial (leitura assistida de documentos académicos)'],
                  ['IES', 'Instituição de Ensino Superior'],
                  ['JSON', 'JavaScript Object Notation (formato de troca estruturada de dados)'],
                  ['MCTES', 'Ministério da Ciência, Tecnologia e Ensino Superior'],
                  ['MFA', 'Autenticação Multifactor (recuperação segura da conta do estudante)'],
                  ['NUIT', 'Número Único de Identificação Tributária (9 dígitos para Docente / Director)'],
                  ['OCR', 'Reconhecimento Óptico de Caracteres'],
                  ['PDF', 'Portable Document Format'],
                  ['PWA', 'Progressive Web App (Aplicação Web Progressiva instalável com suporte offline)'],
                  ['RBAC', 'Controlo de Acesso Baseado em Perfis (Estudante / Diretor / Administrador)'],
                  ['RG', 'Regra de Negócio / Regulamento Académico (matriz RG01–RG16)'],
                  ['SGU', 'Sistema de Gestão Universitária'],
                  ['SIGPA', 'Sistema de Gestão do Percurso Académico'],
                  ['SMS', 'Alertas prioritários e mensagens no Chat do Curso'],
                  ['TWA', 'Trusted Web Activity (empacotamento oficial para Google Play Store)'],
                  ['UID', 'Unique Identifier (identificador único do utilizador na base de dados)'],
                ].map(([sigla, meaning]) => (
                  <tr key={sigla}>
                    <td className="py-0.5 px-2.5 font-bold text-[#163178] border-r border-slate-200">
                      {sigla}
                    </td>
                    <td className="py-0.5 px-2.5 text-slate-800">{meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="text-[10.5pt] leading-[1.4] text-slate-700 bg-slate-50 border border-slate-200 rounded p-2">
              <strong>Convenção terminológica:</strong> Designa-se por <em>cadeira em atraso</em> a disciplina reprovada ou inscrita fora do semestre de origem e por <em>recorrência</em> a segunda chamada realizada 15 dias após o exame normal.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 5: CAPÍTULO I (1.1 – 1.2) ==================== */}
        {show('cap1') && (
          <A4Page pageNumber={5} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="II. Elementos Textuais · Capítulo I" title="Introdução" />

            <SectionHeading>1.1. Contextualização</SectionHeading>
            <p>
              Nas últimas duas décadas, o ensino superior em Moçambique expandiu-se para além das capitais provinciais. O directório integrado neste sistema contabiliza <strong>{iesStats.canonical} IES canónicas</strong> ({iesStats.publicCount} públicas e {iesStats.privateCount} privadas), em <strong>{iesStats.units} unidades e delegações</strong> nas <strong>{iesStats.provinces} províncias</strong>, operando em regimes Laboral, Pós-laboral e EAD. Por isso, uma plataforma móvel em modo PWA responde directamente às necessidades dos estudantes e das direcções de curso.
            </p>

            <SectionHeading>1.2. Problematização</SectionHeading>
            <p>
              Nas Instituições de Ensino Superior (IES) moçambicanas, as dificuldades no acompanhamento do percurso académico dos estudantes, associadas à dispersão de informações, à ausência ou ao atraso no lançamento de classificações, às restrições de acesso aos resultados académicos por motivos financeiros e à insuficiência de mecanismos de monitorização e alerta, podem comprometer a progressão académica e a conclusão dos cursos dentro dos prazos previstos.
            </p>
            <p>
              Estas dificuldades tornam-se particularmente preocupantes quando os estudantes chegam à fase final da formação e descobrem a existência de disciplinas sem classificações registadas, apesar de terem frequentado as aulas e realizado as avaliações correspondentes. A identificação tardia destas irregularidades pode resultar na necessidade de repetir disciplinas, solicitar exames especiais ou regularizar cadeiras em atraso, ocasionando custos adicionais, prolongamento do período de formação e atrasos na graduação.
            </p>
            <p>
              Adicionalmente, a ausência de ferramentas integradas que permitam acompanhar os créditos académicos, identificar disciplinas pendentes, verificar o cumprimento dos requisitos curriculares e detectar conflitos nos calendários de avaliação dificulta a tomada de decisões atempadas pelos estudantes e pelos serviços académicos.
            </p>
            <p>
              Perante esta realidade, identifica-se como problema central da investigação a insuficiência de mecanismos tecnológicos integrados, acessíveis e preventivos para o acompanhamento contínuo do percurso académico dos estudantes, capazes de identificar antecipadamente irregularidades e apoiar a sua resolução antes que comprometam a progressão e a conclusão dos cursos.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 6: CAPÍTULO I (1.3 – 1.4) ==================== */}
        {show('cap1') && (
          <A4Page pageNumber={6} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo I (Continuação)" title="Perguntas de Investigação" />

            <SectionHeading>1.3. Pergunta central de investigação</SectionHeading>
            <p className="italic font-medium text-slate-900 bg-blue-50/70 border-l-4 border-[#163178] px-3.5 py-2">
              De que forma o desenvolvimento e a implementação de um sistema inteligente de acompanhamento do percurso académico podem contribuir para a identificação antecipada de disciplinas sem classificações registadas, a monitorização de cadeiras em atraso, o controlo dos créditos académicos, a prevenção de conflitos nos calendários de avaliação e a melhoria do acesso à informação académica dos estudantes nas Instituições de Ensino Superior moçambicanas?
            </p>

            <SectionHeading>1.4. Perguntas específicas de investigação</SectionHeading>
            <ol className="list-decimal pl-6 space-y-1.5">
              <li>Quais são as principais dificuldades enfrentadas pelos estudantes no acompanhamento do seu percurso académico nas Instituições de Ensino Superior moçambicanas?</li>
              <li>Quais são os factores que contribuem para a ausência, o atraso ou a omissão do lançamento de classificações nos sistemas de gestão académica?</li>
              <li>De que forma as restrições de acesso às informações académicas, incluindo as relacionadas com situações financeiras pendentes, influenciam a capacidade dos estudantes de identificar e regularizar irregularidades?</li>
              <li>Quais são as consequências académicas, financeiras e administrativas da identificação tardia de disciplinas sem classificações registadas?</li>
              <li>Como podem os mecanismos automatizados de monitorização e notificação contribuir para a identificação antecipada de disciplinas sem notas, cadeiras em atraso e inconsistências nos créditos académicos?</li>
              <li>De que forma um sistema inteligente pode apoiar a organização dos calendários de avaliação, prevenindo sobreposições de exames e identificando situações de incumprimento dos intervalos regulamentares?</li>
              <li>Que funcionalidades e requisitos tecnológicos são necessários para desenvolver uma plataforma integrada, segura e acessível de acompanhamento do percurso académico?</li>
              <li>Em que medida a utilização de uma plataforma de acompanhamento académico pode contribuir para melhorar a autonomia dos estudantes, a transparência dos processos e a eficiência dos serviços académicos?</li>
            </ol>
          </A4Page>
        )}

        {/* ==================== PÁGINA 7: CAPÍTULO I (1.5 – 1.6) ==================== */}
        {show('cap1') && (
          <A4Page pageNumber={7} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo I (Continuação)" title="Hipóteses e Justificativa" />

            <SectionHeading>1.5. Hipóteses de investigação</SectionHeading>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>
                <strong>H1 — Centralização e perfis separados:</strong> Reunir o percurso académico num repositório protegido que distingue automaticamente Estudante (por código ou conta Google) e Docente/Director (por NUIT de 9 dígitos) garante acesso contínuo ao histórico e evita misturas de permissões.
              </li>
              <li>
                <strong>H2 — Monitorização preventiva e comunicação de ocorrências:</strong> Alertas automáticos sobre disciplinas sem nota final, cadeiras sem docente ou reprovações pendentes — aliados ao Chat do Curso por disciplina, ao arquivo documental e ao registo auditável — permitem identificar irregularidades antes da fase final do curso.
              </li>
              <li>
                <strong>H3 — Calendário multi-regime sem choques:</strong> Reunir todos os níveis e cadeiras em atraso no mesmo mapa, aplicando exactamente +15 dias até à recorrência e respeitando as janelas Laboral, Pós-laboral e fins-de-semana EAD, elimina datas sobrepostas.
              </li>
              <li>
                <strong>H4 — Resiliência móvel e leitura assistida tolerante a falhas:</strong> Disponibilizar a plataforma como PWA offline e processar declarações, fichas e calendários no servidor com cadeia multi-modelo e validação humana assegura fiabilidade sob rede instável.
              </li>
            </ul>

            <SectionHeading>1.6. Justificativa</SectionHeading>
            <ul className="list-disc pl-6 space-y-1.5">
              <li>
                <strong>No plano científico:</strong> demonstra como articular regras determinísticas (RG01–RG16, cálculo de médias, intervalo +15 dias e auditoria) com extracção documental assistida no servidor sob revisão humana.
              </li>
              <li>
                <strong>No plano académico e preventivo:</strong> devolve ao estudante o controlo contínuo de créditos, média global, caderneta por nível e alertas imediatos de disciplinas sem classificação ou em atraso.
              </li>
              <li>
                <strong>No plano institucional:</strong> apoia a Direção do Curso no plano curricular, homologação de docentes e relatórios estatísticos por nível com análise de risco por disciplina.
              </li>
              <li>
                <strong>No plano social e nacional:</strong> funcionando em telemóveis em modo PWA nas 11 províncias sem vínculo exclusivo a uma universidade, ajuda a prevenir atrasos dispendiosos na graduação.
              </li>
            </ul>
          </A4Page>
        )}

        {/* ==================== PÁGINA 8: CAPÍTULO I (1.7 – 1.7.2 p.1) ==================== */}
        {show('cap1') && (
          <A4Page pageNumber={8} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo I (Continuação)" title="Objectivos da Investigação" />

            <SectionHeading>1.7. Objectivos da Investigação</SectionHeading>
            <p>
              Considerando as dificuldades identificadas no acompanhamento do percurso académico dos estudantes das Instituições de Ensino Superior (IES) moçambicanas, nomeadamente a ausência de classificações, as cadeiras em atraso, as limitações no acesso à informação académica e os conflitos nos calendários de avaliação, a presente investigação estabelece os seguintes objectivos:
            </p>

            <h4 className="text-[12pt] font-bold text-[#163178] mt-1.5 mb-0.5 leading-[1.5] text-left">
              1.7.1. Objectivo Geral
            </h4>
            <p>
              Desenvolver e avaliar um sistema inteligente de acompanhamento do percurso académico dos estudantes das Instituições de Ensino Superior moçambicanas, que permita monitorizar o desempenho académico, identificar antecipadamente irregularidades, apoiar a planificação das actividades académicas e contribuir para a prevenção de situações que comprometam a progressão e a conclusão dos cursos.
            </p>

            <h4 className="text-[12pt] font-bold text-[#163178] mt-1.5 mb-0.5 leading-[1.5] text-left">
              1.7.2. Objectivos Específicos
            </h4>
            <ol className="list-decimal pl-6 space-y-1">
              <li>
                Identificar as principais dificuldades enfrentadas pelos estudantes no acompanhamento do seu percurso académico, com particular atenção ao acesso às classificações, à gestão das disciplinas em atraso, ao controlo dos créditos académicos e à organização das avaliações.
              </li>
              <li>
                Analisar os factores académicos, administrativos, tecnológicos e financeiros que contribuem para a ausência, o atraso ou a omissão do lançamento de classificações, bem como as suas consequências para a progressão académica e a conclusão dos cursos.
              </li>
              <li>
                Examinar os procedimentos utilizados pelas Instituições de Ensino Superior para o registo, a validação, a disponibilização e a regularização das classificações, identificando limitações nos mecanismos de acompanhamento, comunicação e controlo.
              </li>
              <li>
                Levantar e especificar os requisitos funcionais e não funcionais necessários ao desenvolvimento de um sistema inteligente de acompanhamento académico, considerando as necessidades dos estudantes, os regulamentos académicos e os princípios de segurança, privacidade e acessibilidade da informação.
              </li>
              <li>
                Conceber uma arquitectura tecnológica que permita organizar e acompanhar individualmente o percurso académico dos estudantes, incluindo disciplinas frequentadas, classificações, créditos acumulados, cadeiras em atraso, requisitos curriculares e calendários de avaliação.
              </li>
            </ol>
          </A4Page>
        )}

        {/* ==================== PÁGINA 9: CAPÍTULO I (1.7.2 Cont. & Coerência) ==================== */}
        {show('cap1') && (
          <A4Page pageNumber={9} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo I (Continuação)" title="Objectivos Específicos (6–10) e Coerência Metodológica" />

            <h4 className="text-[12pt] font-bold text-[#163178] mt-1 mb-0.5 leading-[1.5] text-left">
              1.7.2. Objectivos Específicos (Continuação)
            </h4>
            <ol start={6} className="list-decimal pl-6 space-y-1.5">
              <li>
                Desenvolver um protótipo funcional do sistema, incorporando mecanismos automatizados de identificação de classificações em falta, monitorização de disciplinas pendentes, controlo de créditos académicos e emissão de alertas preventivos sobre possíveis irregularidades.
              </li>
              <li>
                Implementar funcionalidades de apoio à planificação académica que permitam identificar possíveis sobreposições de exames, acompanhar datas de avaliações e verificar o cumprimento dos intervalos regulamentares aplicáveis entre exames normais e de recorrência.
              </li>
              <li>
                Integrar mecanismos de notificação e acompanhamento de ocorrências académicas, permitindo aos estudantes identificar situações pendentes, registar solicitações de esclarecimento ou regularização e acompanhar o respectivo estado, sem substituir os procedimentos oficiais de validação institucional.
              </li>
              <li>
                Avaliar a funcionalidade, a usabilidade, a segurança e a eficácia do protótipo na identificação de irregularidades e no apoio à gestão individual do percurso académico, mediante testes e recolha de opiniões dos potenciais utilizadores.
              </li>
              <li>
                Propor recomendações para a adopção e utilização do sistema nas Instituições de Ensino Superior moçambicanas, considerando a sua viabilidade técnica, a possibilidade de integração com os sistemas académicos existentes e o seu potencial contributo para a melhoria do acompanhamento estudantil.
              </li>
            </ol>

            <h4 className="text-[12pt] font-bold text-[#163178] mt-2 mb-0.5 leading-[1.5] text-left">
              Coerência metodológica dos objectivos
            </h4>
            <p>
              Os objectivos específicos seguem uma sequência lógica de investigação e desenvolvimento:
            </p>
            <ul className="list-disc pl-6 space-y-0.5">
              <li><strong>Diagnóstico:</strong> identificar e analisar os problemas existentes.</li>
              <li><strong>Análise institucional:</strong> compreender os procedimentos e as limitações dos sistemas actuais.</li>
              <li><strong>Especificação:</strong> definir os requisitos da solução.</li>
              <li><strong>Concepção:</strong> estabelecer a arquitectura do sistema.</li>
              <li><strong>Desenvolvimento e Implementação:</strong> construir o protótipo com prevenção e acompanhamento.</li>
              <li><strong>Avaliação e Recomendações:</strong> validar a utilidade e propor orientações de adopção.</li>
            </ul>
          </A4Page>
        )}

        {/* ==================== PÁGINA 10: CAPÍTULO I (1.8 & 1.9) ==================== */}
        {show('cap1') && (
          <A4Page pageNumber={10} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo I (Conclusão)" title="Delimitação do Problema e Organização do Trabalho" />

            <SectionHeading>1.8. Delimitação do problema</SectionHeading>
            <p>
              A investigação concentra-se no acompanhamento individualizado do percurso académico dos estudantes do ensino superior, com particular atenção à monitorização das classificações, disciplinas em atraso, créditos académicos, inscrições e calendários de avaliação.
            </p>
            <p>
              O estudo não pretende substituir os sistemas oficiais de gestão académica nem os procedimentos institucionais de validação das classificações, mas investigar uma solução tecnológica complementar que facilite a consulta, a organização, a identificação de irregularidades e o acompanhamento da sua regularização.
            </p>
            <p>
              A formulação foi estruturada para estabelecer uma ligação directa entre os problemas identificados, as suas consequências e a solução tecnológica a investigar, sem pressupor antecipadamente que a implementação do sistema resolverá todas as dificuldades.
            </p>

            <div className="grid grid-cols-3 gap-2 pt-1 text-[10.5pt] leading-[1.35]">
              <div className="bg-slate-50 border border-slate-200 rounded p-2">
                <p className="font-bold text-[#163178] uppercase">Âmbito Geográfico</p>
                <p className="text-slate-700 mt-0.5">{iesStats.provinces} províncias de Moçambique ({iesStats.canonical} IES / {iesStats.units} unidades).</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2">
                <p className="font-bold text-[#163178] uppercase">Âmbito Temporal</p>
                <p className="text-slate-700 mt-0.5">Ciclo lectivo de 2026 (1.º e 2.º semestres).</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2">
                <p className="font-bold text-[#163178] uppercase">Âmbito Funcional</p>
                <p className="text-slate-700 mt-0.5">Alertas preventivos, créditos, exames, chat e relatórios.</p>
              </div>
            </div>

            <SectionHeading>1.9. Estrutura da Memória Descritiva</SectionHeading>
            <p>
              Para além deste Capítulo I introdutório, o documento organiza-se nos seguintes capítulos: o <strong>Capítulo II</strong> expõe a fundamentação teórica, conceptual e legal; o <strong>Capítulo III</strong> detalha a metodologia, os instrumentos e os cuidados éticos; o <strong>Capítulo IV</strong> apresenta o plano de execução, a arquitectura e a gestão de riscos; o <strong>Capítulo V</strong> documenta os produtos verificados e impactos esperados; o <strong>Capítulo VI</strong> estabelece os indicadores e testes funcionais; e o <strong>Capítulo VII</strong> sintetiza as conclusões e recomendações finais, seguidos dos elementos pós-textuais.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 11: CAPÍTULO II (2.1 – 2.2) ==================== */}
        {show('cap2') && (
          <A4Page pageNumber={11} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo II" title="Fundamentação Teórica (2.1 – 2.2)" />

            <SectionHeading>2.1. Revisão da literatura</SectionHeading>
            <p>
              Autores de referência em engenharia de software (Pressman & Maxim, 2021; Sommerville, 2019) sublinham que os sistemas de informação académica ganham valor efectivo quando conferem coerência aos dados entre múltiplos polos e faculdades. Em contextos com acesso predominantemente móvel e conectividade irregular, soluções pesadas falham se exigirem hardware avançado ou formação complexa para tarefas simples.
            </p>
            <p>
              Na literatura sobre sistemas de alerta precoce (<em>early-warning</em>) e analítica educacional (Siemens & Long, 2011), destaca-se que a monitorização contínua de créditos e avaliações omissas permite intervir antes da desistência ou do atraso na graduação. No escalonamento de exames, Carter e Laporte (1996) demonstram que mapas livres de conflitos evitam sobreposições críticas entre cadeiras regulares e em atraso.
            </p>

            <SectionHeading>2.2. Fundamentação conceptual</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 w-44 font-bold">Conceito</th>
                  <th className="py-1 px-2 font-bold">Definição Operacional no SIGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Percurso Académico</td>
                  <td className="py-1 px-2">Trajectória completa do estudante: inscrições, avaliações, aprovações, cadeiras em atraso, créditos acumulados e média ponderada.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Alerta Preventivo</td>
                  <td className="py-1 px-2">Notificação em tempo real para cadeiras sem nota final, sem docente, comprovativos pendentes, exames próximos ou reprovações.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Registo Canónico de IES</td>
                  <td className="py-1 px-2">Ficha única por instituição que agrega sede e polos/delegações, evitando duplicações estatísticas nas 11 províncias.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Cadeira em Atraso</td>
                  <td className="py-1 px-2">Disciplina reprovada ou inscrita fora do semestre de origem; avaliada a 100% pelo exame e integrada no mapa global de provas.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Recorrência (+15 dias)</td>
                  <td className="py-1 px-2">Segunda chamada de exame (admissão 7–9 valores) agendada exactamente 15 dias após o exame normal.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Segregação RBAC</td>
                  <td className="py-1 px-2">Separação entre Área do Estudante (código/Google), Docente/Director (NUIT de 9 dígitos) e Administrador.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">PWA / Android TWA</td>
                  <td className="py-1 px-2">Aplicação web instalável com cache offline Workbox e empacotamento compatível com a Google Play Store.</td>
                </tr>
              </tbody>
            </table>
          </A4Page>
        )}

        {/* ==================== PÁGINA 12: CAPÍTULO II (2.3 – 2.5) ==================== */}
        {show('cap2') && (
          <A4Page pageNumber={12} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo II (Conclusão)" title="Fundamentação Teórica, Estado da Arte e Enquadramento Legal" />

            <SectionHeading>2.3. Fundamentação teórica</SectionHeading>
            <p>
              Três eixos teóricos sustentam o SIGPA. Pela <strong>Teoria Geral dos Sistemas</strong> (Bertalanffy, 1968), currículo, inscrição, docência, avaliações, exames e histórico formam um todo interdependente: validar o semestre desbloqueia disciplinas e provas, enquanto o encerramento aplica bloqueio irreversível (<code>isLocked</code>) e grava registos imutáveis de auditoria.
            </p>
            <p>
              Pela <strong>Engenharia Orientada a Regras (RG01–RG16)</strong>, a média final combina 40% da frequência e 60% do exame (ou 100% em cadeiras em atraso) com arredondamento oficial inteiro (<em>half-up</em>, 12,5 → 13), e o regime EAD cumpre blocos de 2 horas aos fins-de-semana entre 08:30 e 14:30 com intervalo mínimo de 10 minutos.
            </p>

            <SectionHeading>2.4. Estado da arte e análise comparativa</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.32]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-36">Dimensão</th>
                  <th className="py-1 px-2 font-bold">Portais Tradicionais</th>
                  <th className="py-1 px-2 font-bold text-[#163178]">Abordagem no SIGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Cobertura</td>
                  <td className="py-1 px-2 border-r border-slate-200">Uma única instituição</td>
                  <td className="py-1 px-2">Multi-institucional ({iesStats.canonical} IES / 11 províncias)</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Notas & Atrasos</td>
                  <td className="py-1 px-2 border-r border-slate-200">Descoberta tardia no fim do curso</td>
                  <td className="py-1 px-2">Alertas preventivos em tempo real + Caderneta</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Exames</td>
                  <td className="py-1 px-2 border-r border-slate-200">Mapas manuais com choques</td>
                  <td className="py-1 px-2">Gerador sem conflitos (Normal, Atraso, EAD, +15d)</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Documentos</td>
                  <td className="py-1 px-2 border-r border-slate-200">Digitação manual lenta</td>
                  <td className="py-1 px-2">IA no servidor (3 rotas + fallback) com revisão humana</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Mobilidade</td>
                  <td className="py-1 px-2 border-r border-slate-200">Dependente de rede estável</td>
                  <td className="py-1 px-2">PWA instalável com cache offline Workbox</td>
                </tr>
              </tbody>
            </table>

            <SectionHeading>2.5. Enquadramento legal e institucional</SectionHeading>
            <p>
              O sistema respeita a Lei do Ensino Superior e as directrizes do MCTES/CNAQ, a escala nacional de 0 a 20 valores (aprovação ≥ 10; admissão à recorrência 7–9) e a privacidade estrita de dados pessoais (isolamento por utilizador no Firestore e processamento documental sem retenção externa, <code>store: false</code>).
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 13: CAPÍTULO III (3.1 – 3.4) ==================== */}
        {show('cap3') && (
          <A4Page pageNumber={13} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo III" title="Metodologia da Investigação (3.1 – 3.4)" />

            <SectionHeading>3.1. Abordagem metodológica</SectionHeading>
            <p>
              Adoptou-se uma <strong>abordagem mista</strong>. Na vertente qualitativa, analisaram-se os regulamentos académicos, os fluxos das secretarias e as dificuldades reais de estudantes e directores de curso. Na vertente quantitativa, mediram-se indicadores objectivos: ausência de sobreposições nos exames, cumprimento exacto dos 15 dias na recorrência, estabilidade da extracção documental e cobertura provincial do directório nacional.
            </p>

            <SectionHeading>3.2. Tipo de investigação</SectionHeading>
            <p>
              A investigação é <strong>aplicada e descritiva-exploratória</strong>, seguindo o paradigma de <em>Design Science Research</em> (Hevner et al., 2004): parte de um problema recorrente no ensino superior e constrói um artefacto tecnológico validável.
            </p>

            <SectionHeading>3.3. Métodos de investigação</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Método dedutivo:</strong> formalização das regras pedagógicas nacionais na matriz RG01–RG16 do motor de cálculo, da agenda de exames e das regras de segurança Firestore.</li>
              <li><strong>Análise e síntese:</strong> decomposição do percurso académico em módulos integrados desde a inscrição até ao histórico imutável.</li>
              <li><strong>Desenvolvimento iterativo:</strong> verificação contínua de compilação e tipagem estrita TypeScript (<code>tsc --noEmit</code>).</li>
            </ul>

            <SectionHeading>3.4. População, amostra e cobertura institucional</SectionHeading>
            <p>
              O universo abrange estudantes, docentes, directores de curso e serviços académicos de Moçambique, testando percursos nos regimes Laboral, Pós-laboral e EAD sobre o directório integrado:
            </p>
            <div className="grid grid-cols-4 gap-2 text-center text-[10pt] leading-[1.3]">
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{iesStats.canonical}</p>
                <p className="text-slate-700">IES Canónicas</p>
              </div>
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{iesStats.publicCount} / {iesStats.privateCount}</p>
                <p className="text-slate-700">Púb. / Privadas</p>
              </div>
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{iesStats.units}</p>
                <p className="text-slate-700">Unidades / Polos</p>
              </div>
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{iesStats.provinces}</p>
                <p className="text-slate-700">Províncias</p>
              </div>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 14: CAPÍTULO III (3.5 – 3.7) ==================== */}
        {show('cap3') && (
          <A4Page pageNumber={14} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo III (Continuação)" title="Técnicas, Instrumentos e Procedimentos (3.5 – 3.7)" />

            <SectionHeading>3.5. Técnicas de recolha de dados</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Análise documental:</strong> levantamento dos campos reais em fichas de inscrição (referências de propinas e credenciais EAD), declarações de notas e calendários de exames.</li>
              <li><strong>Observação estruturada:</strong> rastreio ponta-a-ponta desde a inscrição semestral e emissão de alertas preventivos até ao encerramento e relatório por nível.</li>
              <li><strong>Entrevistas e inquéritos previstos em campo:</strong> recolha de percepções de estudantes e directores sobre clareza, prevenção de irregularidades e usabilidade móvel.</li>
              <li><strong>Testes funcionais e de resiliência:</strong> validação de conflitos horários, intervalo +15 dias, bloqueio pós-fecho e tolerância a falhas externas (erro 503).</li>
            </ul>

            <SectionHeading>3.6. Instrumentos de recolha de dados</SectionHeading>
            <p>
              Empregaram-se uma grelha de extracção documental (esquema JSON para declarações, fichas de inscrição e calendários), a matriz regulamentar <strong>RG01 a RG16</strong>, o guião de entrevista semi-estruturada para directores de curso e o questionário breve de usabilidade (Apêndices A e B).
            </p>

            <SectionHeading>3.7. Procedimentos de recolha de dados</SectionHeading>
            <ol className="list-decimal pl-6 space-y-1">
              <li>Comparação de modelos documentais correntes nas IES moçambicanas.</li>
              <li>Estruturação do directório nacional das IES por província, distrito e natureza jurídica.</li>
              <li>Implementação do motor académico e das três rotas Express de leitura assistida no servidor.</li>
              <li>Simulação completa de semestres, incluindo notas em falta, cadeiras em atraso, Chat do Curso, geração de horários e auditoria final.</li>
            </ol>
          </A4Page>
        )}

        {/* ==================== PÁGINA 15: CAPÍTULO III (3.8 – 3.10) ==================== */}
        {show('cap3') && (
          <A4Page pageNumber={15} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo III (Conclusão)" title="Análise, Ética e Limitações (3.8 – 3.10)" />

            <SectionHeading>3.8. Técnicas de análise e matriz de verificação</SectionHeading>
            <p>
              Os registos simulados e as saídas do motor académico foram examinados segundo três eixos verificáveis directamente no protótipo:
            </p>
            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold">Dimensão Analisada</th>
                  <th className="py-1 px-2 font-bold">Fonte no Sistema</th>
                  <th className="py-1 px-2 font-bold">Evidência Verificada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Regularidade de Notas</td>
                  <td className="py-1 px-2 border-r border-slate-200">Avaliações & Alertas</td>
                  <td className="py-1 px-2">Sinalização automática de notas omissas antes do fecho</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Conformidade de Exames</td>
                  <td className="py-1 px-2 border-r border-slate-200">Horários (Normal/Atraso/EAD)</td>
                  <td className="py-1 px-2">Zero sobreposições e intervalo exacto de +15 dias na recorrência</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Risco Académico</td>
                  <td className="py-1 px-2 border-r border-slate-200">Relatório do Diretor</td>
                  <td className="py-1 px-2">Taxa de aprovação, escalões 0–20 e risco por cadeira</td>
                </tr>
              </tbody>
            </table>

            <SectionHeading>3.9. Considerações éticas</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Consentimento informado:</strong> qualquer participação de estudantes ou directores é voluntária.</li>
              <li><strong>Privacidade e isolamento:</strong> cada conta acede apenas aos seus dados no Firestore (<code>uid</code>), sem exposição de chaves no cliente nem retenção externa pela IA (<code>store: false</code>).</li>
              <li><strong>Transparência institucional:</strong> a ferramenta complementa, sem substituir, os actos oficiais das IES.</li>
            </ul>

            <SectionHeading>3.10. Limitações metodológicas</SectionHeading>
            <p>
              Assinalam-se três limitações: (i) algumas IES privadas, militares e policiais aguardam confirmação oficial adicional em Dezembro de 2026; (ii) imagens desfocadas reduzem a precisão da leitura automática, exigindo validação humana; e (iii) a avaliação longitudinal depende da adopção em piloto institucional.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 16: CAPÍTULO IV (4.1 – 4.2) ==================== */}
        {show('cap4') && (
          <A4Page pageNumber={16} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo IV" title="Plano de Execução do Projecto (4.1 – 4.2)" />

            <SectionHeading>4.1. Actividades previstas</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>A1:</strong> Levantamento das regras pedagógicas (RG01–RG16) e modelos documentais das IES.</li>
              <li><strong>A2:</strong> Modelação do Firestore com isolamento, trilha de auditoria e directório nacional de IES.</li>
              <li><strong>A3:</strong> Entrada única (Código de Estudante/Google/MFA ou NUIT de 9 dígitos) com segregação de perfis.</li>
              <li><strong>A4:</strong> Módulos do Estudante (14 vistas, incluindo Caderneta, Alertas e Chat do Curso) e da Direção do Curso (5 módulos e Relatórios por Nível).</li>
              <li><strong>A5:</strong> Motor de exames multi-regime (+15 dias e EAD) e rotas Express de leitura assistida com fallback.</li>
              <li><strong>A6:</strong> Empacotamento PWA offline, monitorização de conectividade, barreira segura de erros e preparação TWA para a Play Store.</li>
              <li><strong>A7:</strong> Testes integrados, revisão desta Memória Descritiva em A4 e defesa pública.</li>
            </ul>

            <SectionHeading>4.2. Etapas e entregáveis de execução</SectionHeading>
            <div className="grid grid-cols-2 gap-2.5 text-[10.5pt] leading-[1.38] pt-1">
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <p className="font-bold text-[#163178]">Fase 1 · Concepção (Meses 1–2)</p>
                <p className="text-slate-700 mt-0.5">Mapeamento de regulamentos, esquemas JSON documentais e matriz RG01–RG16.</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <p className="font-bold text-[#163178]">Fase 2 · Núcleo & Perfis (Meses 3–6)</p>
                <p className="text-slate-700 mt-0.5">Firestore, directório de {iesStats.canonical} IES, entrada Estudante/NUIT e módulos base.</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <p className="font-bold text-[#163178]">Fase 3 · Motor & PWA (Meses 7–9)</p>
                <p className="text-slate-700 mt-0.5">Exames (+15d/EAD), leitura assistida multi-modelo, Chat do Curso e PWA offline.</p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                <p className="font-bold text-[#163178]">Fase 4 · Validação & Defesa (Meses 10–12)</p>
                <p className="text-slate-700 mt-0.5">Testes de regressão, preparação Play Store (TWA) e Memória Descritiva final.</p>
              </div>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 17: CAPÍTULO IV (4.3 – 4.4) ==================== */}
        {show('cap4') && (
          <A4Page pageNumber={17} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo IV (Continuação)" title="Cronograma e Equipa do Projecto (4.3 – 4.4)" />

            <SectionHeading>4.3. Cronograma de actividades (12 meses)</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.32]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300">
                  <th className="py-1 px-2 text-left border-r border-slate-300">Actividade</th>
                  {['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12'].map((m) => (
                    <th key={m} className="py-1 px-0.5 text-center w-7">{m}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                {[
                  ['A1. Levantamento e Requisitos (RG01–RG16)', [1, 2]],
                  ['A2. Firestore, Auditoria & Directório IES', [2, 3, 4]],
                  ['A3. Login Unificado, MFA & RBAC', [3, 4, 5]],
                  ['A4. Módulos Estudante / Diretor / Alertas', [4, 5, 6, 7]],
                  ['A5. Exames (+15d/EAD) & Leitura IA', [6, 7, 8, 9]],
                  ['A6. PWA Offline & Preparação Play Store', [8, 9, 10]],
                  ['A7. Testes, A4 & Disseminação', [10, 11, 12]],
                ].map(([label, months]) => (
                  <tr key={label as string}>
                    <td className="py-1 px-2 font-medium text-slate-800 border-r border-slate-200">
                      {label as string}
                    </td>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                      <td key={m} className="p-0.5 text-center border-r border-slate-100">
                        {(months as number[]).includes(m) ? (
                          <div className="h-3 rounded-[2px] bg-[#163178]" />
                        ) : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <SectionHeading>4.4. Equipa e papéis no projecto</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2.5 font-bold w-44">Função</th>
                  <th className="py-1 px-2.5 font-bold">Responsabilidades Principais</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2.5 font-semibold border-r border-slate-200">Investigador Principal</td>
                  <td className="py-1 px-2.5">Coordenação científica, arquitectura do sistema, desenvolvimento full-stack e redacção técnica.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2.5 font-semibold border-r border-slate-200">Diretor de Curso / Orientador</td>
                  <td className="py-1 px-2.5">Validação de planos curriculares, regras de avaliação, homologação docente e relatórios por nível.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2.5 font-semibold border-r border-slate-200">Administrador Institucional</td>
                  <td className="py-1 px-2.5">Cadastro autorizado de docentes e directores por NUIT (9 dígitos) e manutenção do catálogo.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2.5 font-semibold border-r border-slate-200">Estudantes-Piloto</td>
                  <td className="py-1 px-2.5">Testes funcionais e de usabilidade em computador e Android (PWA), submissão de fichas e feedback.</td>
                </tr>
              </tbody>
            </table>

            <p>
              A distribuição de papéis espelha exactamente o modelo de governação implementado no SIGPA, garantindo separação clara entre utilização estudantil, coordenação pedagógica e administração institucional.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 18: CAPÍTULO IV (4.5 – 4.6) ==================== */}
        {show('cap4') && (
          <A4Page pageNumber={18} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo IV (Conclusão)" title="Recursos, Arquitectura Tecnológica e Gestão de Riscos" />

            <SectionHeading>4.5. Recursos necessários e arquitectura por camadas</SectionHeading>
            <p>
              Desenvolvido como trabalho de final de curso sem previsão orçamental própria, o projecto assenta em recursos académicos acessíveis (computador portátil, smartphones Android/iOS e impressora A4) e numa arquitectura modular em cinco camadas:
            </p>
            <table className="w-full border-collapse text-[10pt] leading-[1.32]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-40">Camada</th>
                  <th className="py-1 px-2 font-bold">Tecnologias e Responsabilidade Real no SIGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Apresentação Web & A4</td>
                  <td className="py-1 px-2">React 19, TypeScript, Tailwind CSS v4, Lucide Icons — interfaces responsivas e exportação A4.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Motor Académico</td>
                  <td className="py-1 px-2">Cálculo 40/60 e 100% atraso, arredondamento oficial, alertas preventivos e horários (+15d/EAD).</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Persistência & Segurança</td>
                  <td className="py-1 px-2">Firebase Auth + Firestore com isolamento por <code>uid</code>, bloqueio <code>isLocked</code> e auditoria imutável (RG01–RG16).</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Serviços & Leitura IA</td>
                  <td className="py-1 px-2">Express / Node.js com 3 rotas JSON estritas, <code>store: false</code> e fallback entre 3 modelos.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Mobilidade & Offline</td>
                  <td className="py-1 px-2">Manifesto PWA, Service Worker Workbox e pacote Android TWA (Google Play Store).</td>
                </tr>
              </tbody>
            </table>

            <SectionHeading>4.6. Gestão de riscos e resiliência operacional</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.32]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold">Risco Identificado</th>
                  <th className="py-1 px-2 font-bold w-16 text-center">Impacto</th>
                  <th className="py-1 px-2 font-bold">Medida de Mitigação Implementada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2">Sobrecarga (429/503/504) na IA</td>
                  <td className="py-1 px-2 text-center font-semibold text-amber-800">Médio</td>
                  <td className="py-1 px-2">Cadeia automática de 3 modelos, retentativas e introdução manual sempre disponível.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Falha de rede ou interface</td>
                  <td className="py-1 px-2 text-center font-semibold text-amber-800">Médio</td>
                  <td className="py-1 px-2">Cache offline Workbox, indicador de conectividade e barreira segura contra erros de renderização.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Imprecisão em leituras OCR/IA</td>
                  <td className="py-1 px-2 text-center font-semibold text-amber-800">Médio</td>
                  <td className="py-1 px-2">Schema JSON estrito, limite de 20 MB, revisão humana obrigatória e arquivo do documento original.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Registos de IES privadas</td>
                  <td className="py-1 px-2 text-center font-semibold text-blue-900">Baixo</td>
                  <td className="py-1 px-2">Notas de verificação distrital explícitas e cadastro controlado no catálogo institucional.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Alteração indevida de notas</td>
                  <td className="py-1 px-2 text-center font-semibold text-red-800">Alto</td>
                  <td className="py-1 px-2">Segregação Estudante/NUIT, regras Firestore, bloqueio <code>isLocked</code> e histórico imutável (RG16).</td>
                </tr>
              </tbody>
            </table>
          </A4Page>
        )}

        {/* ==================== PÁGINA 19: CAPÍTULO V (5.1 – 5.2) ==================== */}
        {show('cap5') && (
          <A4Page pageNumber={19} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo V" title="Resultados e Impactos Esperados (5.1 – 5.2)" />

            <SectionHeading>5.1. Resultados científicos esperados</SectionHeading>
            <p>
              Consolida-se uma arquitectura de referência de engenharia de software aplicada ao ensino superior moçambicano, demonstrando como combinar: (i) motor preventivo de detecção de irregularidades (notas em falta, cadeiras sem docente e cadeiras em atraso); (ii) escalonamento multi-regime sem choques com intervalo determinístico de +15 dias na recorrência; e (iii) leitura documental resiliente no servidor com revisão humana.
            </p>

            <SectionHeading>5.2. Produtos da investigação (estado actual verificado no sistema)</SectionHeading>
            <div className="grid grid-cols-4 gap-2 text-center text-[10pt] leading-[1.3]">
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{iesStats.canonical}</p>
                <p className="text-slate-700">IES ({iesStats.publicCount}P / {iesStats.privateCount}Pr)</p>
              </div>
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{iesStats.units}</p>
                <p className="text-slate-700">Polos ({iesStats.provinces} Prov.)</p>
              </div>
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{curriculum.length}</p>
                <p className="text-slate-700">Cadeiras Plano</p>
              </div>
              <div className="border border-slate-200 rounded p-1.5 bg-slate-50">
                <p className="text-[13pt] font-bold text-[#163178]">{semesters.length}</p>
                <p className="text-slate-700">Semestres</p>
              </div>
            </div>

            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-40">Área do Sistema</th>
                  <th className="py-1 px-2 font-bold">Módulos Reais Verificados na Plataforma</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Espaço do Estudante (14)</td>
                  <td className="py-1 px-2">Painel Geral com Alertas, Caderneta do Nível, Perfil do Estudante, Perfil da Instituição, Plano Curricular, Inscrição Semestral, Cadeiras & Docentes, Horários de Exames, Avaliações & Notas, Cadeiras Já Feitas, Chat do Curso (SMS), Memória Descritiva A4, Encerramento e Histórico Académico.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Direção do Curso (5)</td>
                  <td className="py-1 px-2">Gestão do Curso (parâmetros e nota mínima), Cadeiras do Plano Curricular, Docentes & Atribuição ({lecturers.length} docentes / {subjectAssignments.length} atribuições), Relatório por Nível (5 escalões e risco) e Directório IES de Moçambique.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Registos na Conta</td>
                  <td className="py-1 px-2">{subjects.length} registos semestrais de cadeiras · {history.length} entradas de histórico imutável · {uploadedDocuments.length} documentos arquivados.</td>
                </tr>
              </tbody>
            </table>
          </A4Page>
        )}

        {/* ==================== PÁGINA 20: CAPÍTULO V (5.3 – 5.5) ==================== */}
        {show('cap5') && (
          <A4Page pageNumber={20} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo V (Continuação)" title="Impactos Académico, Institucional e Social (5.3 – 5.5)" />

            <SectionHeading>5.3. Impacto académico</SectionHeading>
            <p>
              O estudante passa a dispor de um painel contínuo e autónomo com créditos acumulados, média global ponderada, cadeiras em atraso e alertas imediatos sempre que alguma disciplina fica sem classificação registada — evitando surpresas tardias na véspera da graduação. Paralelamente, os directores de curso identificam disciplinas críticas logo nos relatórios por nível e escalão de notas.
            </p>

            <SectionHeading>5.4. Impacto institucional</SectionHeading>
            <p>
              Ao padronizar planos curriculares, fichas de inscrição (com referências de propinas), homologação de docentes e esclarecimentos por disciplina no Chat do Curso, o sistema reduz sobrecargas nas secretarias e apoia relatórios institucionais fiáveis sem alterar os procedimentos legais de validação das pautas oficiais.
            </p>

            <SectionHeading>5.5. Impacto social e económico</SectionHeading>
            <p>
              Por estar aberta a qualquer IES e instalada no telemóvel em modo PWA, a plataforma reduz a assimetria entre estudantes dos grandes centros urbanos e os dos polos distritais. Evitar deslocações desnecessárias apenas para conferir classificações, bem como prevenir reprovações ou exames especiais originados por falhas de acompanhamento, representa uma poupança real para as famílias moçambicanas.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 21: CAPÍTULO V (5.6 – 5.7) ==================== */}
        {show('cap5') && (
          <A4Page pageNumber={21} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo V (Conclusão)" title="Sustentabilidade, Disseminação e Matriz de Solução" />

            <SectionHeading>5.6. Sustentabilidade e disseminação dos resultados</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Sustentabilidade técnica e institucional:</strong> construída com tecnologias web abertas, actualização automática via service worker e isolamento por instituição no catálogo, dispensando licenças dispendiosas.</li>
              <li><strong>Disseminação pública e científica:</strong> distribuição via HTTPS e pacote Android TWA na Google Play Store, demonstrações práticas com direcções de curso e reutilização da estrutura resumida para SGU (p. 30).</li>
            </ul>

            <SectionHeading>5.7. Matriz de alinhamento entre problemas e soluções</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.34]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-44">Problema Identificado</th>
                  <th className="py-1 px-2 font-bold">Mecanismo Real Implementado no SIGPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Disciplinas sem notas</td>
                  <td className="py-1 px-2">Alertas preventivos automáticos (RG09/RG10) e bloqueio de fecho sem notas (RG11).</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Acesso restrito / papel</td>
                  <td className="py-1 px-2">Caderneta do Nível, arquivo documental permanente e histórico imutável na conta (RG16).</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Cadeiras em atraso</td>
                  <td className="py-1 px-2">Indicadores em tempo real, detecção automática de atrasos (100% exame) e plano curricular.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Choques de calendário</td>
                  <td className="py-1 px-2">Gerador sem conflitos Normal/Atraso, validação EAD e regra exacta de +15 dias na recorrência.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Esclarecimento de casos</td>
                  <td className="py-1 px-2">Chat do Curso (SMS) por disciplina com Estudantes, Docentes e Diretor + auditoria.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Visão de risco pedagógico</td>
                  <td className="py-1 px-2">Relatório por Nível do Diretor com distribuição 0–20 e estado de risco por cadeira.</td>
                </tr>
              </tbody>
            </table>
          </A4Page>
        )}

        {/* ==================== PÁGINA 22: CAPÍTULO VI (6.1 – 6.5) ==================== */}
        {show('cap6') && (
          <A4Page pageNumber={22} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo VI" title="Monitoria, Avaliação e Protocolo de Verificação" />

            <SectionHeading>6.1. Mecanismos de acompanhamento</SectionHeading>
            <p>
              O progresso é verificado em ciclos mensais comparando as entregas com o cronograma (p. 17), auditando as transacções académicas registadas no Firestore e executando verificações contínuas de compilação e tipagem estrita.
            </p>

            <SectionHeading>6.2. Indicadores de desempenho verificados</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.3]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold">Indicador</th>
                  <th className="py-1 px-2 font-bold">Métrica Observada</th>
                  <th className="py-1 px-2 font-bold text-right w-28">Meta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2">Alertas de irregularidades</td>
                  <td className="py-1 px-2">Cadeiras sem nota, sem docente ou reprovadas</td>
                  <td className="py-1 px-2 text-right font-bold">100% real</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Conflitos de exames</td>
                  <td className="py-1 px-2">Sobreposições data/hora (Laboral, Pós-laboral, EAD)</td>
                  <td className="py-1 px-2 text-right font-bold">0 conflitos</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Recorrência e atrasos</td>
                  <td className="py-1 px-2">Intervalo Normal → Recorrência / 100% exame</td>
                  <td className="py-1 px-2 text-right font-bold">+15 dias</td>
                </tr>
                <tr>
                  <td className="py-1 px-2">Resiliência IA documentos</td>
                  <td className="py-1 px-2">Cadeia multi-modelo no servidor + revisão humana</td>
                  <td className="py-1 px-2 text-right font-bold">3 modelos</td>
                </tr>
              </tbody>
            </table>

            <SectionHeading>6.3. Metas e protocolo de testes funcionais (6.4)</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.3]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-36">Cenário Testado</th>
                  <th className="py-1 px-2 font-bold">Comportamento Esperado e Confirmado no Protótipo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Autenticação Híbrida</td>
                  <td className="py-1 px-2">Código/Google abre área discente; NUIT de 9 dígitos abre Direção; dígitos inválidos rejeitados.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Cálculo de Médias</td>
                  <td className="py-1 px-2">Regular aplica 40% freq. + 60% exame (12,5 → 13); atraso aplica 100% exame.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Regime EAD & +15d</td>
                  <td className="py-1 px-2">Bloco 2h (08:30–14:30) ao fim-de-semana, intervalo ≥ 10 min; recorrência +15 dias.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">Resiliência API (503)</td>
                  <td className="py-1 px-2">Fallback automático entre 3 modelos sem perder dados preenchidos pelo utilizador.</td>
                </tr>
              </tbody>
            </table>

            <SectionHeading>6.5. Acompanhamento académico e prestação de contas</SectionHeading>
            <p>
              O progresso é partilhado com o orientador e a coordenação mediante demonstrações do protótipo, revisão desta Memória Descritiva e entrega final para defesa pública.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 23: CAPÍTULO VII (7.1 – 7.2) ==================== */}
        {show('cap7') && (
          <A4Page pageNumber={23} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo VII" title="Conclusão e Viabilidade (7.1 – 7.2)" />

            <SectionHeading>7.1. Conclusão e síntese de cumprimento dos objectivos</SectionHeading>
            <p>
              Concluído o ciclo de concepção, desenvolvimento e verificação técnica, o estudo responde afirmativamente à pergunta central de investigação. O <em>SIGPA</em> demonstra que uma plataforma integrada, preventiva e acessível em dispositivos móveis mitiga os principais bloqueios no acompanhamento estudantil nas IES moçambicanas — confirmando as hipóteses <strong>H1 a H4</strong> sem substituir os processos oficiais de homologação institucional:
            </p>
            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-40">Objectivos (1–10)</th>
                  <th className="py-1 px-2 font-bold">Evidência de Cumprimento Verificada no Sistema</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">1–3 · Diagnóstico & Regras</td>
                  <td className="py-1 px-2">Levantamento das falhas de notas, atrasos, restrições e formalização da matriz RG01–RG16.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">4–5 · Arquitectura</td>
                  <td className="py-1 px-2">Arquitectura multi-institucional ({iesStats.canonical} IES), RBAC Estudante/NUIT e esquema documental estrito.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">6–8 · Protótipo & Chat</td>
                  <td className="py-1 px-2">Alertas de notas em falta, créditos, exames +15d/EAD, Chat do Curso (SMS) e arquivo/auditoria.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold border-r border-slate-200">9–10 · Avaliação</td>
                  <td className="py-1 px-2">Compilação e tipagem sem erros, testes funcionais e directrizes de implantação em IES.</td>
                </tr>
              </tbody>
            </table>

            <SectionHeading>7.2. Viabilidade técnica, operacional e institucional</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Viabilidade técnica:</strong> protótipo funcional com tipagem estrita TypeScript, regras Firestore auditáveis (RG01–RG16), rotas Express com fallback multi-modelo e conformidade PWA/TWA.</li>
              <li><strong>Viabilidade operacional:</strong> interface intuitiva em telemóvel e computador que dispensa formação complexa, reduz deslocações presenciais e entrega relatórios estatísticos ao director de curso.</li>
              <li><strong>Viabilidade institucional:</strong> modelo multi-institucional neutro ({iesStats.canonical} IES em {iesStats.units} unidades) adaptável ao plano curricular de cada instituição.</li>
            </ul>
          </A4Page>
        )}

        {/* ==================== PÁGINA 24: CAPÍTULO VII (7.3 – 7.4) ==================== */}
        {show('cap7') && (
          <A4Page pageNumber={24} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="Capítulo VII (Conclusão)" title="Considerações Finais e Recomendações (7.3 – 7.4)" />

            <SectionHeading>7.3. Considerações finais</SectionHeading>
            <p>
              A experiência obtida ao longo da concepção e validação do SIGPA confirma que a prevenção de irregularidades académicas depende tanto da clareza das regras pedagógicas quanto da acessibilidade tecnológica. Ao colocar nas mãos do estudante uma visão consolidada de notas, créditos, pendências e exames — e ao oferecer à Direção do Curso indicadores precoces de risco por disciplina — o sistema promove transparência, responsabilidade partilhada e conclusão atempada da formação superior.
            </p>

            <SectionHeading>7.4. Recomendações para adopção e trabalhos futuros</SectionHeading>
            <ol className="list-decimal pl-6 space-y-1.5">
              <li>
                <strong>Pilotos semestrais acompanhados:</strong> conduzir projectos-piloto durante um a dois semestres com turmas de graduação e direcções de curso para medir quantitativamente a redução de irregularidades descobertas tardiamente.
              </li>
              <li>
                <strong>Actualização contínua do directório nacional:</strong> confirmar junto das entidades competentes (MCTES/CNAQ) os registos ainda pendentes de instituições privadas, militares e policiais.
              </li>
              <li>
                <strong>Distribuição pública em loja Android:</strong> concluir a publicação formal do pacote TWA na Google Play Store com o ficheiro <code>assetlinks.json</code> verificado em domínio institucional.
              </li>
              <li>
                <strong>Interoperabilidade institucional:</strong> desenvolver pontes opcionais de importação e exportação com portais académicos já existentes, preservando a soberania e a privacidade dos dados.
              </li>
            </ol>
          </A4Page>
        )}

        {/* ==================== PÁGINA 25: REFERÊNCIAS BIBLIOGRÁFICAS ==================== */}
        {show('pos_textuais') && (
          <A4Page pageNumber={25} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="III. Elementos Pós-Textuais" title="1. Referências Bibliográficas" />
            <p className="text-[11pt] leading-[1.4] text-slate-600 italic">
              Elaboradas segundo a norma APA (7.ª edição):
            </p>
            <div className="space-y-1.5 text-[10.8pt] leading-[1.42] pl-6 -indent-6">
              <p>Bertalanffy, L. von. (1968). <em>General system theory: Foundations, development, applications</em>. George Braziller.</p>
              <p>Carter, M. W., & Laporte, G. (1996). Recent developments in practical examination timetabling. Em <em>Practice and Theory of Automated Timetabling</em> (pp. 3–21). Springer.</p>
              <p>Conselho Nacional de Avaliação de Qualidade do Ensino Superior [CNAQ]. (2024). <em>Normas e procedimentos de avaliação e acreditação no ensino superior em Moçambique</em>. CNAQ.</p>
              <p>Firebase Documentation. (2025). <em>Cloud Firestore security rules and data modeling</em>. Google Cloud.</p>
              <p>Google Developers. (2025). <em>Trusted Web Activity & Progressive Web Apps: Publishing to Google Play</em>. Chrome Developers.</p>
              <p>Hevner, A. R., March, S. T., Park, J., & Ram, S. (2004). Design science in information systems research. <em>MIS Quarterly</em>, 28(1), 75–105.</p>
              <p>International Organization for Standardization [ISO]. (2023). <em>ISO/IEC 25010: Systems and software Quality Requirements and Evaluation</em>. ISO.</p>
              <p>Lakatos, E. M., & Marconi, M. A. (2017). <em>Fundamentos de metodologia científica</em> (8.ª ed.). Atlas.</p>
              <p>Ministério da Ciência, Tecnologia e Ensino Superior [MCTES]. (2023). <em>Directrizes do subsistema de ensino superior em Moçambique</em>. Governo de Moçambique.</p>
              <p>Pressman, R. S., & Maxim, B. R. (2021). <em>Engenharia de software: Uma abordagem profissional</em> (9.ª ed.). AMGH.</p>
              <p>República de Moçambique. (2023). <em>Lei do Ensino Superior</em>. Boletim da República, Maputo.</p>
              <p>Siemens, G., & Long, P. (2011). Penetrating the fog: Analytics in learning and education. <em>EDUCAUSE Review</em>, 46(5), 30–40.</p>
              <p>Sommerville, I. (2019). <em>Engenharia de software</em> (10.ª ed.). Pearson Education.</p>
              <p>World Wide Web Consortium [W3C]. (2024). <em>Web Application Manifest Specification</em>. W3C.</p>
            </div>
            <p className="text-[10.5pt] leading-[1.38] text-slate-700 bg-slate-50 border border-slate-200 rounded p-2">
              <strong>Nota sobre fontes do sistema:</strong> O directório nacional de IES compila registos públicos moçambicanos e assinala unidades que aguardam confirmação regulamentar adicional em Dezembro de 2026.
            </p>
          </A4Page>
        )}

        {/* ==================== PÁGINA 26: APÊNDICES A & B ==================== */}
        {show('pos_textuais') && (
          <A4Page pageNumber={26} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="III. Elementos Pós-Textuais" title="2. Apêndices (Instrumentos de Recolha)" />

            <SectionHeading>Apêndice A — Guião de Entrevista para Directores de Curso</SectionHeading>
            <ol className="list-decimal pl-6 space-y-1">
              <li>No início de cada semestre, que dificuldades surgem ao carregar o plano curricular e homologar docentes por cadeira?</li>
              <li>Com que frequência ocorrem choques de datas entre exames normais e provas de cadeiras em atraso ou regimes EAD?</li>
              <li>Como verificam o cumprimento do intervalo mínimo de 15 dias até à recorrência e o lançamento atempado das notas?</li>
              <li>Que indicadores por nível e que canal de comunicação com estudantes mais facilitam a detecção de irregularidades?</li>
            </ol>

            <SectionHeading>Apêndice B — Questionário Breve de Usabilidade (Escala 1–5)</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300">
                  <th className="py-1 px-2 text-left">Afirmação Avaliada</th>
                  <th className="py-1 px-1 text-center w-7">1</th>
                  <th className="py-1 px-1 text-center w-7">2</th>
                  <th className="py-1 px-1 text-center w-7">3</th>
                  <th className="py-1 px-1 text-center w-7">4</th>
                  <th className="py-1 px-1 text-center w-7">5</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                {[
                  'O acesso unificado (código de estudante / Google / NUIT) é claro e seguro.',
                  'Os alertas preventivos ajudam a detectar cedo cadeiras sem nota ou em atraso.',
                  'O acompanhamento de créditos e média global facilita a planificação do curso.',
                  'O mapa de exames (Normal, Atraso, EAD e Recorrência +15 dias) evita choques.',
                  'A importação assistida de declarações e fichas em PDF/imagem poupa tempo.',
                  'O Chat do Curso (SMS) e a instalação PWA no telemóvel respondem às necessidades.',
                ].map((q) => (
                  <tr key={q}>
                    <td className="py-1 px-2">{q}</td>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <td key={n} className="py-1 px-1 text-center text-slate-400">○</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </A4Page>
        )}

        {/* ==================== PÁGINA 27: APÊNDICES C & D ==================== */}
        {show('pos_textuais') && (
          <A4Page pageNumber={27} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="III. Elementos Pós-Textuais" title="2. Apêndices (Regras RG01–RG16 e Rotas Express)" />

            <SectionHeading>Apêndice C — Quadro Real de Regras de Negócio Aplicadas (RG01–RG16)</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>RG01 / RG02:</strong> Semestre só entra em validação com comprovativos de inscrição e pagamento (ou importação oficial).</li>
              <li><strong>RG03:</strong> Edição de docentes, notas e horários permitida apenas com semestre <code>validated</code> e bloqueada após <code>closed</code>.</li>
              <li><strong>RG04 / RG05:</strong> Toda a disciplina activa requer docente associado e homologação pela Direção do Curso.</li>
              <li><strong>RG06 / RG07 / RG08:</strong> Exames sem conflitos entre níveis e atrasos; recorrência a +15 dias; regras EAD (fim-de-semana, 2h, ≥ 10 min).</li>
              <li><strong>RG09 / RG10 / RG11:</strong> Alertas preventivos para cadeiras sem notas e bloqueio irreversível (<code>isLocked</code>) no encerramento.</li>
              <li><strong>RG16:</strong> Histórico académico, arquivo documental e trilha de auditoria imutáveis no Firestore.</li>
            </ul>

            <SectionHeading>Apêndice D — Rotas de Extracção Documental no Servidor Express (store: false)</SectionHeading>
            <table className="w-full border-collapse text-[10pt] leading-[1.35]">
              <thead>
                <tr className="bg-slate-100 border border-slate-300 text-left">
                  <th className="py-1 px-2 font-bold w-56">Endpoint Express</th>
                  <th className="py-1 px-2 font-bold">Campos Estruturados Extraídos (JSON)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                <tr>
                  <td className="py-1 px-2 font-semibold text-[#163178] border-r border-slate-200">/api/documents/parse-grade-statement</td>
                  <td className="py-1 px-2">Código/nome da cadeira, nível, semestre, ano, frequência, normal, recorrência, média final e resultado.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold text-[#163178] border-r border-slate-200">/api/documents/parse-exam-calendar</td>
                  <td className="py-1 px-2">Tipo (normal/recorrência), data YYYY-MM-DD, hora HH:MM, sala e docente atribuído.</td>
                </tr>
                <tr>
                  <td className="py-1 px-2 font-semibold text-[#163178] border-r border-slate-200">/api/documents/parse-enrollment-proof</td>
                  <td className="py-1 px-2">N.º inscrição, ano lectivo, nível, turmas, parcelas de propinas (entidade/referência/prazo) e portal EAD.</td>
                </tr>
              </tbody>
            </table>
          </A4Page>
        )}

        {/* ==================== PÁGINA 28: ANEXOS TÉCNICOS ==================== */}
        {show('pos_textuais') && (
          <A4Page pageNumber={28} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="III. Elementos Pós-Textuais" title="3. Anexos Técnicos e Cobertura Provincial" />

            <SectionHeading>3.1. Anexos técnicos integrados na plataforma</SectionHeading>
            <ul className="list-disc pl-6 space-y-1">
              <li>
                <strong>Anexo 1 — Directório Nacional de IES:</strong> {iesStats.canonical} IES canónicas ({iesStats.publicCount} públicas e {iesStats.privateCount} privadas) em {iesStats.units} unidades nas {iesStats.provinces} províncias. <em>Instituições militares/policiais e alguns polos privados requerem confirmação oficial em Dezembro de 2026.</em>
              </li>
              <li>
                <strong>Anexo 2 — Ficha Técnica PWA / Play Store:</strong> Manifesto web, service worker Workbox offline, ícones 192×192, 512×512 e maskable, e modelo <code>.well-known/assetlinks.json</code> para empacotamento TWA.
              </li>
              <li>
                <strong>Anexo 3 — Modelos Documentais:</strong> Ficha de Inscrição Semestral, Declaração de Notas e Calendário Oficial usados nos testes de leitura assistida.
              </li>
            </ul>

            <SectionHeading>3.2. Anexo 4 — Cobertura provincial verificada ({iesStats.units} unidades)</SectionHeading>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[10pt] leading-[1.35] border border-slate-200 rounded p-2.5 bg-slate-50/70">
              {iesStats.byProvince.map((p) => (
                <div key={p.id} className="flex items-center justify-between border-b border-slate-200/70 py-0.5">
                  <span className="font-medium text-slate-800 truncate">{p.order}. {p.name}</span>
                  <span className="font-semibold text-slate-700 shrink-0">
                    {p.totalUnits} unid. ({p.publicUnits}P / {p.privateUnits}Pr)
                  </span>
                </div>
              ))}
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 29: DECLARAÇÕES E AUTORIZAÇÕES ==================== */}
        {show('pos_textuais') && (
          <A4Page pageNumber={29} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading label="III. Elementos Pós-Textuais" title="4. Declarações e Autorizações" />

            <div className="space-y-3 pt-1">
              <div className="border border-slate-300 rounded p-3 space-y-2">
                <p className="font-bold text-slate-900 uppercase text-[12pt] leading-[1.5]">
                  4.1. Declaração de Compromisso do Investigador Principal
                </p>
                <p>
                  Declaro que o presente projecto de pesquisa científica é original, respeita as normas éticas de investigação e protecção de dados académicos e foi executado em conformidade com os objectivos e especificações descritos nesta Memória Descritiva.
                </p>
                <div className="pt-4 flex justify-between text-[11pt] text-slate-700">
                  <span>{meta.city}, ____ / ____ / {meta.year}</span>
                  <span className="border-t border-slate-400 px-8 pt-1">Assinatura ({meta.principalInvestigator})</span>
                </div>
              </div>

              <div className="border border-slate-300 rounded p-3 space-y-2">
                <p className="font-bold text-slate-900 uppercase text-[12pt] leading-[1.5]">
                  4.2. Autorização Institucional / Parecer Ético / Termo de Parceria
                </p>
                <p>
                  Espaço reservado ao despacho de autorização da unidade orgânica proponente, parecer da comissão de ética em investigação, termos de consentimento informado e eventuais acordos de parceria institucional.
                </p>
                <div className="pt-4 grid grid-cols-2 gap-6 text-[11pt] text-slate-700">
                  <span className="border-t border-slate-400 pt-1 text-center">Direção / Coordenação Científica</span>
                  <span className="border-t border-slate-400 pt-1 text-center">Comissão de Ética / Registo Académico</span>
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50 rounded p-2.5 text-[11pt] leading-[1.4]">
                <p className="font-bold text-[#163178] uppercase">4.3. Registo de Depósito Documental</p>
                <p className="text-slate-700">
                  Instituição: {meta.institutionName} · Curso: {meta.courseName} · Ano: {meta.year}.
                </p>
              </div>
            </div>
          </A4Page>
        )}

        {/* ==================== PÁGINA 30: IV. ESTRUTURA RESUMIDA PARA SGU ==================== */}
        {show('resumo_sgu') && (
          <A4Page pageNumber={30} runningTitle={runningTitle} footerText={footerText}>
            <ChapterHeading
              label="IV. Estrutura Resumida"
              title="Utilização num Sistema de Gestão Universitária (SGU)"
            />
            <p className="text-[11pt] leading-[1.4]">
              Para incorporar esta estrutura num Sistema de Gestão Universitária (como o SIGPA), sugere-se organizar o módulo de trabalhos de final de curso nas 13 secções abaixo:
            </p>

            <table className="w-full border-collapse text-[9.8pt] leading-[1.28]">
              <thead>
                <tr className="bg-[#163178] text-white text-left">
                  <th className="py-1 px-2 w-10 text-center">N.º</th>
                  <th className="py-1 px-2 w-40">Secção</th>
                  <th className="py-1 px-2">Conteúdo principal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 border border-slate-200">
                {[
                  ['1', 'Identificação', 'Instituição, título, investigadores, curso e área científica'],
                  ['2', 'Resumo e Abstract', 'Síntese em português e inglês com palavras-chave'],
                  ['3', 'Introdução', 'Contextualização, problematização, perguntas, hipóteses e justificativa'],
                  ['4', 'Objectivos', 'Objectivo geral, objectivos específicos e coerência metodológica'],
                  ['5', 'Fundamentação teórica', 'Revisão da literatura, conceitos e enquadramento legal'],
                  ['6', 'Metodologia', 'Métodos, amostra, instrumentos, ética e limitações'],
                  ['7', 'Plano de execução', 'Actividades, etapas e cronograma'],
                  ['8', 'Recursos e riscos', 'Equipa, arquitectura tecnológica, materiais e mitigação'],
                  ['9', 'Resultados esperados', 'Produtos verificados, matriz de solução e impactos'],
                  ['10', 'Monitoria e avaliação', 'Indicadores, metas, protocolo de testes e prestação de contas'],
                  ['11', 'Conclusão', 'Síntese de cumprimento, viabilidade e recomendações'],
                  ['12', 'Referências', 'Bibliografia em norma APA 7.ª edição'],
                  ['13', 'Complementares', 'Apêndices, anexos técnicos, cobertura provincial e autorizações'],
                ].map(([num, sec, cont]) => (
                  <tr key={num} className={Number(num) % 2 === 0 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="py-0.5 px-2 text-center font-bold text-[#163178] border-r border-slate-200">
                      {num}
                    </td>
                    <td className="py-0.5 px-2 font-semibold text-slate-900 border-r border-slate-200">
                      {sec}
                    </td>
                    <td className="py-0.5 px-2 text-slate-700">{cont}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="bg-blue-50/70 border border-[#163178]/30 rounded p-2 text-[10.2pt] leading-[1.35] space-y-0.5">
              <h3 className="font-bold uppercase text-[#163178]">
                Recomendação Institucional — Distinção Documental e Fluxo SGU
              </h3>
              <p>
                <strong>Projecto de pesquisa:</strong> proposta prévia do estudo. <strong>Memória descritiva:</strong> fundamentação técnica e arquitectural (exportada em A4 com capa, folha de rosto sem numeração e rodapé institucional). <strong>Relatório final:</strong> actividades executadas e conclusões finais.
              </p>
            </div>
          </A4Page>
        )}
      </div>
    </div>
  );
}
