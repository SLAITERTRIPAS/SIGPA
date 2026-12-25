import { useMemo, useRef, useState } from 'react';
import { History, Lock, Printer, Search, ShieldCheck } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { usePdfPrint } from '../context/PdfPrintContext';
import { getEnrolledSemesters, getLevelAndSemester } from '../utils/academicLevels';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionHierarchyBlock, InstitutionLogo } from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

export function AcademicHistoryView() {
  const {
    profile,
    semesters,
    subjects,
    history,
    auditLogs,
    indicators,
    selectedSemesterNumber,
    setSelectedSemesterNumber,
  } = useAcademic();
  const { openPdfFromElement } = usePdfPrint();
  const printableRef = useRef<HTMLDivElement | null>(null);

  const [tab, setTab] = useState<'transcript' | 'audit'>('transcript');
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<'selected' | 'all'>('selected');

  const levelInfo = getLevelAndSemester(selectedSemesterNumber, profile);

  const combinedTranscript = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        semesterNumber: number;
        academicYear: string;
        courseCode: string;
        courseName: string;
        lecturerName: string;
        credits: number;
        frequencyGrade: number | null;
        examGrade: number | null;
        finalGrade: number | null;
        result: string;
        source: 'closed' | 'declaration';
      }
    >();

    for (const h of history) {
      const key = `${h.semesterNumber}_${h.courseCode.toUpperCase()}`;
      map.set(key, {
        id: h.id,
        semesterNumber: h.semesterNumber,
        academicYear: h.academicYear,
        courseCode: h.courseCode,
        courseName: h.courseName,
        lecturerName: h.lecturerName,
        credits: h.credits,
        frequencyGrade: h.frequencyGrade,
        examGrade: h.examGrade,
        finalGrade: h.finalGrade,
        result: h.result,
        source: 'closed',
      });
    }

    const semMap = new Map(semesters.map((s) => [s.semesterNumber, s]));
    for (const s of subjects) {
      if (s.finalGrade === null && s.frequencyGrade === null && s.examGrade === null) continue;
      const sem = semMap.get(s.semesterNumber);
      if (!sem || (sem.status !== 'validated' && sem.status !== 'closed')) continue;
      const key = `${s.semesterNumber}_${s.courseCode.toUpperCase()}`;
      if (map.has(key)) continue;
      map.set(key, {
        id: `live_${s.id}`,
        semesterNumber: s.semesterNumber,
        academicYear: sem.academicYear,
        courseCode: s.courseCode,
        courseName: s.courseName,
        lecturerName: s.lecturerName,
        credits: s.credits,
        frequencyGrade: s.frequencyGrade,
        examGrade: s.examGrade,
        finalGrade: s.finalGrade,
        result: s.result,
        source: 'declaration',
      });
    }

    return Array.from(map.values()).sort(
      (a, b) => a.semesterNumber - b.semesterNumber || a.courseCode.localeCompare(b.courseCode)
    );
  }, [history, subjects, semesters]);

  const filteredHistory = useMemo(() => {
    return combinedTranscript.filter((entry) => {
      const matchesSem = scope === 'all' || entry.semesterNumber === selectedSemesterNumber;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        entry.courseName.toLowerCase().includes(q) ||
        entry.courseCode.toLowerCase().includes(q) ||
        entry.lecturerName.toLowerCase().includes(q);
      return matchesSem && matchesSearch;
    });
  }, [combinedTranscript, scope, selectedSemesterNumber, search]);

  const filteredAuditLogs = useMemo(() => {
    if (scope === 'all') return auditLogs;
    return auditLogs.filter((log) => log.semesterNumber === selectedSemesterNumber);
  }, [auditLogs, scope, selectedSemesterNumber]);

  if (!profile) return null;

  const hasValidatedOrClosedSem = semesters.some(
    (s) => s.status === 'validated' || s.status === 'closed'
  );
  const canGenerateReports = hasValidatedOrClosedSem && combinedTranscript.length > 0;

  return (
    <div ref={printableRef} className="space-y-8 printable-document">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Histórico Académico Permanente
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Registo definitivo e auditável de todas as cadeiras concluídas desde o ingresso até à conclusão do curso (Regras RG16 e RG17).
          </p>
        </div>

        <button
          type="button"
          disabled={!canGenerateReports}
          onClick={() =>
            openPdfFromElement(printableRef.current, {
              title: 'Boletim / Histórico Académico Permanente',
              subtitle: `Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · ${profile.courseName}`,
              fileName: `historico_academico_${profile.studentNumber || 'sigpa'}.pdf`,
              justifyText: true,
            })
          }
          title={
            !canGenerateReports
              ? 'Disponível após validar e encerrar pelo menos um semestre (RG03).'
              : 'Abrir Boletim Académico em PDF para impressão'
          }
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir Relatório / Boletim</span>
        </button>
      </div>

      {/* Cabeçalho de Impressão Oficial */}
      <DocumentHeader
        documentTitle="Boletim / Histórico Académico Permanente"
        metaLine={`Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · Média Geral: ${indicators.overallAverage ?? '—'} · Créditos: ${indicators.earnedCredits}/${indicators.totalCurriculumCredits}`}
      />

      {!hasValidatedOrClosedSem && history.length === 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 no-print">
          <Lock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900">
            <p className="font-semibold">Regra RG03 — Relatórios Académicos Bloqueados</p>
            <p className="mt-0.5">
              Os relatórios e lançamentos definitivos no histórico só ficam disponíveis após a validação e encerramento de cada semestre.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('transcript')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'transcript'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Boletim Histórico ({history.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'audit'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Registo de Auditoria ({auditLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setScope('selected')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'selected'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {levelInfo.level}º Nível · {levelInfo.semInLevel}º Sem.
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todo o Histórico
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
            <ShieldCheck className="w-4 h-4" />
            <span>Imutável · Nenhuma informação académica pode ser eliminada</span>
          </div>
        </div>
      </div>

      {tab === 'transcript' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex items-start justify-between gap-3 no-print">
            <div className="flex items-start gap-3 min-w-0">
              <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
              <InstitutionHierarchyBlock
                universityName={profile.universityName}
                universityAcronym={profile.universityAcronym}
                districtName={profile.districtName}
                facultyName={profile.facultyName}
                courseName={profile.courseName}
                regime={profile.regime}
                compact
              />
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
              Nº {profile.studentNumber}
            </span>
          </div>

          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 justify-between no-print">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar cadeira, código ou docente..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <select
              value={scope === 'all' ? 'all' : String(selectedSemesterNumber)}
              onChange={(e) => {
                if (e.target.value === 'all') {
                  setScope('all');
                } else {
                  setScope('selected');
                  setSelectedSemesterNumber(Number(e.target.value));
                }
              }}
              className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
            >
              <option value="all">Todos os semestres inscritos</option>
              {Array.from(
                new Set([
                  ...getEnrolledSemesters(semesters).map((s) => s.semesterNumber),
                  ...history.map((h) => h.semesterNumber),
                ])
              )
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={String(n)}>
                    {Math.ceil(n / 2)}º Nível · {n % 2 === 1 ? '1º' : '2º'} Sem. ({n}º)
                  </option>
                ))}
            </select>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <History className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-800">
                {scope === 'selected' && combinedTranscript.length > 0
                  ? `Sem registos com notas no ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre`
                  : 'Ainda não existem registos no histórico académico permanente'}
              </p>
              <p className="text-xs text-slate-500">
                Os registos são gravados automaticamente quando cada semestre é encerrado com todas as notas finais lançadas.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Nível / Semestre</th>
                    <th className="py-3 px-4">Cadeira</th>
                    <th className="py-3 px-4">Docente e Contacto</th>
                    <th className="py-3 px-4 text-right">Créd.</th>
                    <th className="py-3 px-4 text-right">Freq.</th>
                    <th className="py-3 px-4 text-right">Exame</th>
                    <th className="py-3 px-4 text-right">Nota Final</th>
                    <th className="py-3 px-4 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredHistory.map((h) => {
                    const matchedSubj = subjects.find(
                      (s) =>
                        s.semesterNumber === h.semesterNumber &&
                        (s.courseCode.toUpperCase() === h.courseCode.toUpperCase() ||
                          s.courseName.toLowerCase() === h.courseName.toLowerCase())
                    );
                    return (
                      <tr key={h.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700">
                          {Math.ceil(h.semesterNumber / 2)}º Nível · {h.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem. ({h.academicYear})
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{h.courseName}</p>
                          <p className="text-xs font-mono text-slate-500">{h.courseCode}</p>
                        </td>
                        <td className="py-3 px-4">
                          <LecturerContactInfo
                            lecturerName={h.lecturerName || matchedSubj?.lecturerName}
                            lecturerCategory={matchedSubj?.lecturerCategory}
                            lecturerContact={matchedSubj?.lecturerContact}
                            compact
                          />
                        </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {h.credits}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {h.frequencyGrade !== null ? h.frequencyGrade.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {h.examGrade !== null ? h.examGrade.toFixed(1) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {h.finalGrade !== null ? Math.round(h.finalGrade) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-semibold">
                        <span
                          className={
                            h.result === 'Aprovado'
                              ? 'text-emerald-700'
                              : h.result === 'Reprovado'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {h.result}
                        </span>
                        {h.source === 'declaration' && (
                          <p className="text-[10px] font-normal text-slate-500 mt-0.5">
                            Declaração Oficial
                          </p>
                        )}
                      </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredAuditLogs.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">
              {scope === 'selected' && auditLogs.length > 0
                ? `Nenhum evento registado para o ${levelInfo.level}º Nível · ${levelInfo.semInLevel}º Semestre.`
                : 'Nenhum evento registado ainda.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredAuditLogs.map((log) => (
                <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono font-semibold text-blue-900">{log.action}</p>
                    <p className="text-sm text-slate-800 mt-0.5">{log.details}</p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
                    {log.semesterNumber > 0
                      ? `${Math.ceil(log.semesterNumber / 2)}º Nível · ${log.semesterNumber % 2 === 1 ? '1º' : '2º'} Sem.`
                      : 'Conta'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
