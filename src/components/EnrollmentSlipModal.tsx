import { useRef } from 'react';
import { AlertTriangle, Printer, Upload, X } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import {
  CurriculumCourse,
  EnrollmentSlipData,
  StudentProfile,
} from '../types/academic';
import { normalizePortugueseText } from '../utils/documentImport';
import {
  InstitutionBackgroundWatermark,
  InstitutionHierarchyBlock,
  InstitutionLogo,
} from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

export function EnrollmentSlipModal({
  isOpen,
  onClose,
  slip,
  profile,
  semesterNumber,
  academicYear,
  plannedCourses,
  onUploadClick,
}: {
  isOpen: boolean;
  onClose: () => void;
  slip: EnrollmentSlipData | null;
  profile: StudentProfile | null;
  semesterNumber: number;
  academicYear: string;
  plannedCourses: CurriculumCourse[];
  onUploadClick?: () => void;
}) {
  const { subjects } = useAcademic();
  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLDivElement | null>(null);
  if (!isOpen || !profile) return null;

  const semSubjects = subjects.filter((s) => s.semesterNumber === semesterNumber);

  const level = slip?.level ?? Math.ceil(semesterNumber / 2);
  const semInLevel = slip?.semesterInLevel ?? (semesterNumber % 2 === 1 ? 1 : 2);

  const displaySlip: EnrollmentSlipData = slip ?? {
    inscriptionNumber: `000000000000${profile.admissionYear}${String(semesterNumber).padStart(2, '0')}`,
    copyLabel: 'Modelo Oficial',
    issuedAt: new Date().toLocaleString('pt-PT'),
    academicYear,
    level,
    semesterInLevel: semInLevel,
    studentName: profile.fullName.toUpperCase(),
    studentNumber: profile.studentNumber,
    courseName: profile.courseName,
    extensionName: `${profile.universityName.toUpperCase()}${
      profile.districtName ? ` — EXTENSÃO ${profile.districtName.toUpperCase()}` : ''
    }`,
    campusName: profile.districtName || profile.provinceName || 'Sede',
    eadPortalUrl: profile.regime === 'EAD' ? 'Plataforma EAD Institucional' : '',
    eadUsername: profile.regime === 'EAD' ? profile.studentNumber : '',
    paymentNetworks: 'BCI · SIMO rede / PONTO 24',
    enrolledSubjects: plannedCourses.map((c, idx) => ({
      order: idx + 1,
      courseName: c.name,
      level: Math.ceil(c.semesterNumber / 2),
      semesterInLevel: c.semesterNumber % 2 === 1 ? 1 : 2,
      turma: '1',
      matchedCourseCode: c.code,
    })),
    tuitionInstallments: [],
  };

  const todayPrintStr = new Date().toLocaleDateString('pt-PT');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 no-print">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Ficha de Inscrição Semestral (Modelo Oficial)
            </h3>
            <p className="text-xs text-slate-500">
              {slip
                ? `Dados extraídos do comprovativo carregado · Inscrição nº ${displaySlip.inscriptionNumber || '—'}`
                : 'Pré-visualização estruturada segundo o modelo oficial de inscrição semestral'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openPdfFromElement(printableRef.current, {
                  title: `Ficha de Inscrição Semestral — ${semesterNumber}º Semestre (${academicYear})`,
                  subtitle: `${profile.fullName} · Nº ${profile.studentNumber} · ${profile.courseName}`,
                  fileName: `ficha_inscricao_sem${semesterNumber}_${profile.studentNumber || 'sigpa'}.pdf`,
                  justifyText: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!slip && (
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex items-start gap-2 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p>
                <strong>Ficheiro oficial ainda não carregado:</strong> para activar esta inscrição é obrigatório carregar a Ficha de Inscrição oficial gerada pelo sistema da universidade (PDF, JPG ou PNG).
              </p>
            </div>
            {onUploadClick && (
              <button
                type="button"
                onClick={onUploadClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Carregar Ficheiro Oficial</span>
              </button>
            )}
          </div>
        )}

        <div
          ref={printableRef}
          className="p-6 overflow-y-auto bg-white text-slate-900 space-y-5 text-xs relative printable-document"
        >
          <InstitutionBackgroundWatermark mode="container" />
          {/* Cabeçalho Institucional com Logotipo */}
          <div className="text-center space-y-1.5">
            <InstitutionLogo
              logoUrl={profile.universityLogoUrl}
              acronym={profile.universityAcronym}
              name={profile.universityName}
              size="seal"
              shape="circle"
              className="mx-auto mb-1"
            />
            <InstitutionHierarchyBlock
              universityName={profile.universityName}
              universityAcronym={profile.universityAcronym}
              districtName={profile.districtName}
              facultyName={profile.facultyName}
              courseName={displaySlip.courseName || profile.courseName}
              regime={profile.regime}
              compact
              align="center"
            />
            <p className="text-sm font-bold tracking-wide text-slate-900 uppercase pt-1">
              DIRECÇÃO DE REGISTO ACADÉMICO
            </p>
            <div className="border-y-2 border-slate-900 py-1 mt-1">
              <p className="text-sm font-bold tracking-wide uppercase">
                FICHA DE INSCRIÇÃO SEMESTRAL
              </p>
            </div>
          </div>

          {/* Linha Inscrição / Via / Emitido em */}
          <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-sans font-semibold text-slate-700">Inscrição nº:</span>
              <span className="px-2.5 py-0.5 border border-slate-800 font-semibold tabular-nums">
                {displaySlip.inscriptionNumber || '—'}
              </span>
            </div>
            <span className="text-slate-700">{displaySlip.copyLabel || '1. Via'}</span>
            <span className="text-slate-700 tabular-nums">
              Emitido em: {displaySlip.issuedAt || '—'}
            </span>
          </div>

          {/* Dados do Estudante */}
          <div className="border-t border-b border-slate-400 py-2.5 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <span className="font-semibold text-slate-800">Dados do Estudante:</span>
              <span className="font-mono tabular-nums font-semibold">
                Ano Lectivo: {displaySlip.academicYear || academicYear} ·{' '}
                {displaySlip.semesterInLevel ?? semInLevel}.º Semestre
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-y-1 gap-x-4 font-mono text-[11px]">
              <div className="sm:col-span-7">
                <span className="font-sans text-slate-600">Estudante: </span>
                <strong className="text-slate-900">{displaySlip.studentName}</strong>
              </div>
              <div className="sm:col-span-5">
                <span className="font-sans text-slate-600">Nº: </span>
                <strong className="text-slate-900 tabular-nums">{displaySlip.studentNumber}</strong>
              </div>
              <div className="sm:col-span-12">
                <span className="font-sans text-slate-600">Curso: </span>
                <strong className="text-slate-900">{displaySlip.courseName}</strong>
              </div>
              <div className="sm:col-span-7">
                <span className="font-sans text-slate-600">Extensão: </span>
                <strong className="text-slate-900">{displaySlip.extensionName}</strong>
              </div>
              <div className="sm:col-span-5">
                <span className="font-sans text-slate-600">Campus: </span>
                <strong className="text-slate-900">{displaySlip.campusName || '—'}</strong>
              </div>
            </div>
          </div>

          {/* Tabela de Disciplinas Inscritas */}
          <div>
            <p className="text-[11px] font-medium text-slate-700 mb-1.5">
              Estudante inscrito nas seguintes disciplinas:
            </p>
            <table className="w-full border-collapse border border-slate-700 text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-700 font-semibold text-slate-900">
                  <th className="py-1.5 px-2 border-r border-slate-700 text-center w-12">Ord.</th>
                  <th className="py-1.5 px-3 border-r border-slate-700 text-left">
                    Nome da Disciplina / Docente e Contacto:
                  </th>
                  <th className="py-1.5 px-2 border-r border-slate-700 text-center w-16">Nível</th>
                  <th className="py-1.5 px-2 border-r border-slate-700 text-center w-16">Sem.</th>
                  <th className="py-1.5 px-2 text-center w-20">Turma</th>
                </tr>
              </thead>
              <tbody>
                {displaySlip.enrolledSubjects.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 px-3 text-center text-slate-500">
                      Nenhuma disciplina listada para este semestre.
                    </td>
                  </tr>
                ) : (
                  displaySlip.enrolledSubjects.map((item, idx) => {
                    const matchedSubj = semSubjects.find(
                      (s) =>
                        (item.matchedCourseCode &&
                          s.courseCode.toUpperCase() === item.matchedCourseCode.toUpperCase()) ||
                        normalizePortugueseText(s.courseName) ===
                          normalizePortugueseText(item.courseName)
                    );
                    return (
                      <tr key={`${item.order}_${idx}`} className="border-t border-slate-400">
                        <td className="py-1.5 px-2 border-r border-slate-400 text-center font-mono tabular-nums">
                          {item.order}
                        </td>
                        <td className="py-1.5 px-3 border-r border-slate-400 font-medium text-slate-900">
                          <p>{item.courseName}</p>
                          {matchedSubj && (
                            <LecturerContactInfo
                              lecturerName={matchedSubj.lecturerName}
                              lecturerCategory={matchedSubj.lecturerCategory}
                              lecturerContact={matchedSubj.lecturerContact}
                              compact
                              className="mt-0.5"
                            />
                          )}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-400 text-center font-mono tabular-nums">
                          {item.level ? `${item.level}º` : `${level}º`}
                        </td>
                        <td className="py-1.5 px-2 border-r border-slate-400 text-center font-mono tabular-nums">
                          {item.semesterInLevel ? `${item.semesterInLevel}º` : `${semInLevel}º`}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono tabular-nums">
                          {item.turma || '1'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Detalhes para o Pagamento das Propinas */}
          <div>
            <div className="border-t-2 border-b border-slate-800 py-1 text-center mb-3">
              <p className="font-bold tracking-wide uppercase text-slate-900">
                DETALHES PARA O PAGAMENTO DAS PROPINAS
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Instruções */}
              <div className="md:col-span-5 border border-slate-700 p-3 space-y-2 text-[11px] leading-relaxed">
                <p className="font-semibold underline">Instruções para pagamento:</p>
                <p className="font-mono text-[10.5px] text-slate-800">
                  Para proceder ao pagamento das propinas, dirija-se a qualquer ATM do BCI ou rede PONTO 24 e seleccione PAGAMENTO DE SERVIÇOS. Digite a ENTIDADE, REFERÊNCIA e o VALOR para cada mês conforme a sua ficha de inscrição.
                </p>
                <p className="font-semibold text-[10.5px] text-slate-900">
                  NB: SÓ SERÃO ACEITES PAGAMENTOS FEITOS NAS REDES INDICADAS ({displaySlip.paymentNetworks || 'BCI / SIMO rede'}).
                </p>
                {(displaySlip.eadPortalUrl || displaySlip.eadUsername) && (
                  <div className="pt-2 border-t border-slate-300 font-mono text-[10.5px]">
                    <p className="font-semibold text-slate-900">
                      Acesso à plataforma para estudantes EAD:
                    </p>
                    {displaySlip.eadPortalUrl && <p>Site: {displaySlip.eadPortalUrl}</p>}
                    {displaySlip.eadUsername && (
                      <p>Nome de utilizador: {displaySlip.eadUsername}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Tabelas Mensais de Propinas */}
              <div className="md:col-span-7 space-y-2.5">
                {displaySlip.tuitionInstallments.length === 0 ? (
                  <div className="border border-dashed border-slate-300 p-4 text-center text-slate-500">
                    Carregue o PDF ou imagem da Ficha de Inscrição Semestral para extrair automaticamente as referências bancárias (Entidade, Referência, Montante e Prazo de Pagamento).
                  </div>
                ) : (
                  displaySlip.tuitionInstallments.map((inst, idx) => (
                    <div key={`${inst.reference}_${idx}`} className="space-y-0.5">
                      <p className="font-mono text-[11px] font-semibold text-slate-900">
                        {inst.label || `Prestação ${idx + 1}`}
                      </p>
                      <table className="w-full border-collapse border border-slate-700 text-[11px]">
                        <thead>
                          <tr className="bg-slate-100 border-b border-slate-700 font-semibold">
                            <th className="py-1 px-2 border-r border-slate-700 text-center">
                              Entidade:
                            </th>
                            <th className="py-1 px-2 border-r border-slate-700 text-center">
                              Referência:
                            </th>
                            <th className="py-1 px-2 border-r border-slate-700 text-center">
                              Montante:
                            </th>
                            <th className="py-1 px-2 text-center">Prazo Pagto:</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="py-1 px-2 border-r border-slate-400 text-center font-mono tabular-nums">
                              {inst.entity || '—'}
                            </td>
                            <td className="py-1 px-2 border-r border-slate-400 text-center font-mono tabular-nums">
                              {inst.reference || '—'}
                            </td>
                            <td className="py-1 px-2 border-r border-slate-400 text-center font-mono tabular-nums font-medium">
                              {inst.amount || '—'}
                            </td>
                            <td className="py-1 px-2 text-center font-mono tabular-nums">
                              {inst.dueDate || '—'}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Rodapé de impressão */}
          <div className="pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>Impresso no dia {todayPrintStr}</span>
            <span>Redes: {displaySlip.paymentNetworks || 'BCI · SIMO rede / PONTO 24'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
