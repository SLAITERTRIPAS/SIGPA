import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FileText,
  GraduationCap,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { AppView, LevelPerformanceReport } from '../types/academic';
import { DocumentHeader } from './DocumentHeader';
import { InstitutionLogo } from './InstitutionLogo';

export function DirectorReportsView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const { getLevelPerformanceReport, courseManagement } = useAcademic();
  const [selectedLevel, setSelectedLevel] = useState<number>(1);

  const report: LevelPerformanceReport = getLevelPerformanceReport(selectedLevel);

  return (
    <div className="space-y-8">
      <DocumentHeader
        documentTitle={`Relatório de Aproveitamento Académico · ${selectedLevel === 0 ? 'Consolidado Global' : `${selectedLevel}º Nível`}`}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Relatório de Aproveitamento por Nível
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Análise estatística oficial do aproveitamento dos estudantes, taxas de aprovação, reprovação e distribuição de notas (Regras RG01–RG10).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 whitespace-nowrap">Nível de Análise:</label>
          <select
            value={selectedLevel}
            onChange={(e) => setSelectedLevel(Number(e.target.value))}
            className="px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg font-semibold text-blue-900"
          >
            <option value={1}>1º Nível (1º e 2º Semestre)</option>
            <option value={2}>2º Nível (3º e 4º Semestre)</option>
            <option value={3}>3º Nível (5º e 6º Semestre)</option>
            <option value={4}>4º Nível (7º e 8º Semestre)</option>
            <option value={0}>Consolidado Global (Todos os Níveis)</option>
          </select>
        </div>
      </div>

      {/* Cartões de Indicadores Chave */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Estudantes no Nível</span>
          <p className="text-2xl font-bold font-mono text-slate-900">{report.totalStudents}</p>
          <p className="text-xs text-slate-500">Cohorte activa em {report.academicYear}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Taxa Global de Aprovação</span>
          <p className="text-2xl font-bold font-mono text-emerald-700">{report.overallPassRate}%</p>
          <p className="text-xs text-slate-500">{report.passedEnrollments} de {report.totalEnrollments} inscrições aprovadas</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Taxa de Reprovação / Recorrência</span>
          <p className="text-2xl font-bold font-mono text-amber-700">
            {report.overallFailureRate}% <span className="text-xs font-normal text-slate-500">({report.recurrenceEnrollments} recorrências)</span>
          </p>
          <p className="text-xs text-slate-500">{report.failedEnrollments} reprovações definitivas</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Média Geral do Nível</span>
          <p className="text-2xl font-bold font-mono text-blue-900">
            {report.overallLevelAverage !== null ? `${report.overallLevelAverage} / 20` : '—'}
          </p>
          <p className="text-xs text-slate-500">Arredondamento oficial (12.5 &rarr; 13)</p>
        </div>
      </div>

      {/* Distribuição de Notas e Risco */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
            Distribuição de Notas do Nível ({report.totalEnrollments} avaliações)
          </h3>
          <div className="space-y-3">
            {[
              { label: 'Excelente (18 - 20)', count: report.gradeDistribution.excellent, color: 'bg-emerald-600' },
              { label: 'Muito Bom (16 - 17)', count: report.gradeDistribution.veryGood, color: 'bg-blue-700' },
              { label: 'Bom (14 - 15)', count: report.gradeDistribution.good, color: 'bg-blue-500' },
              { label: 'Suficiente (10 - 13)', count: report.gradeDistribution.sufficient, color: 'bg-amber-500' },
              { label: 'Reprovado (0 - 9)', count: report.gradeDistribution.reproved, color: 'bg-red-600' },
            ].map((item) => {
              const pct = report.totalEnrollments > 0 ? Math.round((item.count / report.totalEnrollments) * 100) : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{item.label}</span>
                    <span className="font-mono text-slate-600">{item.count} ({pct}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${item.color} rounded-full`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
            Sumário de Direção de Curso
          </h3>
          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            {report.totalEnrollments === 0 ? (
              <p>
                Ainda não existem avaliações reais registadas para o{' '}
                <span className="font-bold text-slate-900">
                  {selectedLevel === 0 ? 'Consolidado Global' : `${selectedLevel}º Nível`}
                </span>
                . Os indicadores serão apurados automaticamente a partir dos lançamentos reais.
              </p>
            ) : (
              <>
                <p>
                  O aproveitamento académico do{' '}
                  <span className="font-bold text-slate-900">
                    {selectedLevel === 0 ? 'Consolidado Global' : `${selectedLevel}º Nível`}
                  </span>{' '}
                  apresenta uma taxa de aprovação de{' '}
                  <span className="font-bold text-emerald-800">{report.overallPassRate}%</span>.
                </p>
                <p>
                  As disciplinas com taxas de aprovação inferiores a 65% são sinalizadas com o indicador de{' '}
                  <span className="font-bold text-amber-800">Atenção</span> para acompanhamento pedagógico.
                </p>
              </>
            )}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <p className="font-semibold text-slate-950">Diretor Responsável</p>
              <p className="text-slate-800">
                {courseManagement.directorName
                  ? `${courseManagement.directorName}${courseManagement.directorEmail ? ` (${courseManagement.directorEmail})` : ''}`
                  : 'Não atribuído'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabela de Aproveitamento por Cadeira */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Aproveitamento por Cadeira ({report.courses.length} disciplinas analisadas)
          </h3>
          <span className="text-xs font-mono text-slate-500">Ano Lectivo {report.academicYear}</span>
        </div>

        {report.courses.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">Nenhuma cadeira encontrada para este nível.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                  <th className="px-4 py-3">Código / Cadeira</th>
                  <th className="px-4 py-3">Docente Responsável</th>
                  <th className="px-4 py-3 text-center">Inscritos</th>
                  <th className="px-4 py-3 text-center">Aprovados</th>
                  <th className="px-4 py-3 text-center">Reprovados</th>
                  <th className="px-4 py-3 text-center">Taxa Aprov.</th>
                  <th className="px-4 py-3 text-center">Média Final</th>
                  <th className="px-4 py-3 text-center">Estado Risco</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.courses.map((c) => (
                  <tr key={c.courseCode} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{c.courseName}</p>
                      <p className="text-[11px] font-mono text-slate-500">{c.courseCode} · {c.credits} Créd.</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{c.lecturerName}</p>
                      <p className="text-[10px] text-slate-500">{c.lecturerCategory}</p>
                    </td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums">{c.enrolledCount}</td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums text-emerald-700 font-semibold">{c.passedCount}</td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums text-red-700">{c.failedCount}</td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums font-bold">
                      <span className={c.passRatePercentage >= 75 ? 'text-emerald-700' : c.passRatePercentage >= 60 ? 'text-blue-700' : 'text-amber-800'}>
                        {c.passRatePercentage}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-mono tabular-nums font-bold text-slate-900">
                      {c.averageGrade !== null ? `${c.averageGrade} v` : '—'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          c.riskStatus === 'Excelente'
                            ? 'bg-emerald-100 text-emerald-900'
                            : c.riskStatus === 'Normal'
                              ? 'bg-blue-100 text-blue-900'
                              : c.riskStatus === 'Atenção'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-red-100 text-red-900'
                        }`}
                      >
                        {c.riskStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
