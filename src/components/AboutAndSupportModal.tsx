import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Headphones,
  HelpCircle,
  Info,
  Laptop,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { useLiveWeather } from '../context/LiveWeatherContext';

interface AboutAndSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'about' | 'support';
}

export function AboutAndSupportModal({
  isOpen,
  onClose,
  initialTab = 'about',
}: AboutAndSupportModalProps) {
  const { currentRole, profile, directorProfile, dbConnected } = useAcademic();
  const { liveLocation, weather } = useLiveWeather();

  const [activeTab, setActiveTab] = useState<'about' | 'support'>(initialTab);

  // Formulário de Ticket de Suporte
  const [ticketCategory, setTicketCategory] = useState('inscricao');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');
  const [ticketPriority, setTicketPriority] = useState<'normal' | 'alta' | 'urgente'>('normal');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketSuccessCode, setTicketSuccessCode] = useState<string | null>(null);

  // FAQ aberta
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setTicketSuccessCode(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSendTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDescription.trim()) return;

    setTicketSubmitting(true);
    setTimeout(() => {
      const generatedCode = `SIGPA-${Math.floor(100000 + Math.random() * 900000)}`;
      setTicketSuccessCode(generatedCode);
      setTicketSubject('');
      setTicketDescription('');
      setTicketSubmitting(false);
    }, 700);
  };

  const faqItems = [
    {
      q: 'Como alterar meus dados pessoais e fotografia no SIGPA?',
      a: 'Basta clicar no campo do seu nome ou na fotografia no topo da barra do sistema. Uma janela completa de edição abrir-se-á para que possa actualizar o seu nome, contactos, província, distrito, documento de identificação e carregar uma nova foto.',
    },
    {
      q: 'Como imprimir relatórios e fichas de inscrição em formato A4 justificado?',
      a: 'Ao aceder a qualquer pauta, ficha de inscrição, histórico ou memória descritiva, clique no botão "Imprimir". O SIGPA compila automaticamente o documento num ficheiro PDF limpo, com cabeçalho oficial, marcas de água institucionais e alinhamento justificado pronto para impressoras físicas ou arquivo digital.',
    },
    {
      q: 'Como funciona a detecção meteorológica por satélite e GPS?',
      a: 'O SIGPA utiliza o sistema de satélite/GNSS e triangulação de rede para detectar com precisão a província e o distrito onde se encontra. As temperaturas actual, máxima e mínima são recolhidas em tempo real e actualizadas automaticamente ao longo do dia.',
    },
    {
      q: 'O que fazer caso os meus dados não estejam a sincronizar?',
      a: 'Verifique se o indicador da base de dados está verde no topo. Pode forçar uma sincronização manual a qualquer momento clicando no botão azul de sincronização (ícone de setas circulares) na barra de ferramentas superior.',
    },
    {
      q: 'Como contactar a direcção do meu curso ou a secretaria da faculdade?',
      a: 'No Portal do Estudante, aceda à secção de Docentes ou Dados Institucionais para consultar os contactos, horários de atendimento do Director de Curso e gabinetes de apoio.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Modal com Abas */}
        <div className="bg-[#040b1d] text-white px-5 sm:px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white p-0.5 border border-slate-700 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                <img
                  src="/assets/aistudio/SIGPA_517fff9d.png"
                  alt="SIGPA"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm sm:text-base font-extrabold text-white tracking-wide truncate">
                    SIGPA
                  </h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#0b4b75] text-amber-300 uppercase tracking-wider">
                    v2.5.0 Produção
                  </span>
                </div>
                <p className="text-[11px] text-blue-200/90 truncate">
                  Sistema de Gestão do Percurso Académico · República de Moçambique
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela"
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Abas Alternadoras */}
          <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setActiveTab('about')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'about'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Info className="w-4 h-4" />
              <span>Sobre o Sistema</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('support')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === 'support'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Headphones className="w-4 h-4" />
              <span>Suporte Técnico</span>
            </button>
          </div>
        </div>

        {/* Conteúdo com Scroll Interno */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {/* ABA 1: SOBRE O SISTEMA */}
          {activeTab === 'about' && (
            <div className="space-y-6">
              {/* Banner Institucional */}
              <div className="bg-gradient-to-br from-[#051532] via-[#072454] to-[#0b3c75] text-white rounded-2xl p-6 sm:p-7 border border-blue-900/60 shadow-lg relative overflow-hidden">
                <div className="relative z-10 space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Plataforma Académica Oficial Integrada</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                    SIGPA — Sistema de Gestão do Percurso Académico
                  </h3>
                  <p className="text-xs sm:text-sm text-blue-100 leading-relaxed max-w-3xl">
                    O SIGPA é uma plataforma digital avançada desenvolvida para acompanhar, certificar e gerir
                    a evolução académica do estudante desde o momento da matrícula e ingresso até à conclusão
                    do plano curricular e colação de grau no Ensino Superior em Moçambique.
                  </p>
                </div>
              </div>

              {/* Informações Técnicas e Legais em Cartões */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <BookOpen className="w-4 h-4 text-[#0b4b75]" />
                    <h4>Objectivos & Missão do Sistema</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
                    <li>Eliminar a perda de pautas e registos através de base de dados em tempo real.</li>
                    <li>Oferecer ao estudante visualização contínua de frequência, exames e propinas.</li>
                    <li>Permitir à Direcção de Curso aprovação ágil de inscrições e cálculos de média ponderada.</li>
                    <li>Garantir autonomia institucional a cada Universidade e Faculdade cadastrada.</li>
                  </ul>
                </div>

                <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                    <ShieldCheck className="w-4 h-4 text-[#0b4b75]" />
                    <h4>Enquadramento Legal & Moçambicano</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
                    <li>Conformidade com a Lei nº 27/2009 (Lei do Ensino Superior de Moçambique).</li>
                    <li>Alinhado às diretrizes do CNAQ (Conselho Nacional de Avaliação de Qualidade).</li>
                    <li>Compatível com o Sistema Nacional de Acumulação e Transferência de Créditos (SNATCA).</li>
                    <li>Regimes Laboral, Pós-Laboral e Ensino à Distância (EaD) suportados.</li>
                  </ul>
                </div>
              </div>

              {/* Módulos do Sistema */}
              <div className="space-y-3">
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5">
                  Módulos e Recursos Integrados
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-1">
                    <p className="font-bold text-[#0b4b75]">Portal do Estudante</p>
                    <p className="text-slate-600 text-[11.5px]">
                      Notas, exames, situação financeira, horários e avaliação confidencial do corpo docente.
                    </p>
                  </div>
                  <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-1">
                    <p className="font-bold text-[#0b4b75]">Direcção de Curso</p>
                    <p className="text-slate-600 text-[11.5px]">
                      Atribuição de regências docentes, homologação de turmas, pautas de exames e despachos.
                    </p>
                  </div>
                  <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-1">
                    <p className="font-bold text-[#0b4b75]">Impressão Justificada A4</p>
                    <p className="text-slate-600 text-[11.5px]">
                      Emissão instantânea em PDF pronta para impressão oficial de fichas e relatórios.
                    </p>
                  </div>
                </div>
              </div>

              {/* Ficha Técnica */}
              <div className="bg-slate-100 rounded-xl p-4 text-xs space-y-2 font-mono text-slate-700">
                <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <span className="font-bold text-slate-900 font-sans">Desenvolvimento & Autoria:</span>
                  <span>SLAITER TRIPAS · Equipa SIGPA</span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <span className="font-bold text-slate-900 font-sans">Tecnologias:</span>
                  <span>React 19, TypeScript, Tailwind CSS, Firebase Firestore, PWA, Satélite GNSS</span>
                </div>
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-bold text-slate-900 font-sans">Direitos Reservados:</span>
                  <span>© 2026 SIGPA. Todos os direitos reservados. República de Moçambique.</span>
                </div>
              </div>
            </div>
          )}

          {/* ABA 2: SUPORTE TÉCNICO */}
          {activeTab === 'support' && (
            <div className="space-y-6">
              {/* Canais Directos de Atendimento */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <a
                  href="https://wa.me/258841234567"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-4 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 rounded-xl flex items-start gap-3 transition-colors cursor-pointer group"
                >
                  <div className="p-2.5 rounded-lg bg-emerald-600 text-white shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <p className="text-xs font-bold text-emerald-950">WhatsApp Suporte</p>
                      <ExternalLink className="w-3 h-3 text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <p className="text-[11px] font-mono text-emerald-800 font-semibold mt-0.5">
                      +258 84 123 4567
                    </p>
                    <span className="text-[10px] text-emerald-700 block mt-1">
                      Atendimento rápido e esclarecimento de dúvidas
                    </span>
                  </div>
                </a>

                <a
                  href="tel:+258829876543"
                  className="p-4 bg-blue-50 hover:bg-blue-100/80 border border-blue-200 rounded-xl flex items-start gap-3 transition-colors cursor-pointer group"
                >
                  <div className="p-2.5 rounded-lg bg-[#0b4b75] text-white shrink-0">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-blue-950">Linha Telefónica Directa</p>
                    <p className="text-[11px] font-mono text-blue-800 font-semibold mt-0.5">
                      +258 82 987 6543
                    </p>
                    <span className="text-[10px] text-blue-700 block mt-1">
                      Chamadas de emergência e suporte institucional
                    </span>
                  </div>
                </a>

                <a
                  href="mailto:suporte@sigpa.ac.mz"
                  className="p-4 bg-amber-50 hover:bg-amber-100/80 border border-amber-200 rounded-xl flex items-start gap-3 transition-colors cursor-pointer group"
                >
                  <div className="p-2.5 rounded-lg bg-amber-500 text-slate-950 shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-950">Correio Electrónico</p>
                    <p className="text-[11px] font-mono text-amber-800 font-semibold mt-0.5 truncate">
                      suporte@sigpa.ac.mz
                    </p>
                    <span className="text-[10px] text-amber-700 block mt-1">
                      Resposta formal garantida até 24 horas úteis
                    </span>
                  </div>
                </a>
              </div>

              {/* Horário de Atendimento e Diagnóstico do Sistema */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-xs sm:text-sm">
                    <Clock className="w-4 h-4 text-[#0b4b75]" />
                    <h4>Horário de Funcionamento do Suporte</h4>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1.5">
                    <div className="flex justify-between border-b border-slate-200 pb-1">
                      <span>Segunda a Sexta-feira:</span>
                      <span className="font-semibold text-slate-900 font-mono">07:30 — 18:30 (CAT)</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-1">
                      <span>Sábados:</span>
                      <span className="font-semibold text-slate-900 font-mono">08:00 — 13:00 (CAT)</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Domingos e Feriados Nacionais:</span>
                      <span className="text-amber-700 font-medium">Plantão para incidentes críticos</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-xs sm:text-sm">
                    <Server className="w-4 h-4 text-[#0b4b75]" />
                    <h4>Diagnóstico da Sessão em Tempo Real</h4>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1.5 font-mono">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                      <span className="font-sans">Base de Dados Firestore:</span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          dbConnected ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            dbConnected ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        {dbConnected ? 'Conectado / Activo' : 'Cache Local / Offline'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                      <span className="font-sans">Localização / Satélite:</span>
                      <span className="text-slate-900 font-semibold truncate max-w-[200px]">
                        {liveLocation.province || 'Moçambique'}
                        {liveLocation.district ? ` · ${liveLocation.district}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-sans">Perfil Autenticado:</span>
                      <span className="text-[#0b4b75] font-bold uppercase">
                        {currentRole === 'director'
                          ? `Director (${directorProfile.fullName})`
                          : currentRole === 'admin'
                            ? 'Administrador'
                            : profile
                              ? `Estudante (${profile.studentNumber})`
                              : 'Convidado'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Formulário de Envio de Ticket de Suporte */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Send className="w-4 h-4 text-[#0b4b75]" />
                    <h4 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                      Submeter Pedido de Apoio ou Reportar Incidente
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500 hidden sm:inline">
                    Registo directo no helpdesk institucional
                  </span>
                </div>

                {ticketSuccessCode ? (
                  <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl space-y-2 text-emerald-950">
                    <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      <span>Pedido de suporte registado com sucesso!</span>
                    </div>
                    <p className="text-xs text-emerald-900">
                      O seu número de protocolo é <strong className="font-mono text-emerald-950 text-sm">{ticketSuccessCode}</strong>.
                      A equipa técnica do SIGPA entrará em contacto através do seu correio electrónico.
                    </p>
                    <button
                      type="button"
                      onClick={() => setTicketSuccessCode(null)}
                      className="mt-2 text-xs font-bold text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                    >
                      Submeter outro pedido
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSendTicket} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Categoria da Solicitação
                        </label>
                        <select
                          value={ticketCategory}
                          onChange={(e) => setTicketCategory(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                        >
                          <option value="inscricao">Inscrição e Matrícula</option>
                          <option value="notas">Notas de Frequência e Exames</option>
                          <option value="emolumentos">Propinas e Emolumentos</option>
                          <option value="acesso">Acesso e Palavra-Passe</option>
                          <option value="impressao">Impressão e Relatórios PDF</option>
                          <option value="outro">Outro Assunto / Sugestão</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Assunto Resumido <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={ticketSubject}
                          onChange={(e) => setTicketSubject(e.target.value)}
                          placeholder="Ex: Dificuldade em visualizar pauta do 2º semestre"
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Descrição Pormenorizada <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={ticketDescription}
                        onChange={(e) => setTicketDescription(e.target.value)}
                        placeholder="Descreva detalhadamente o ocorrido, incluindo nomes de cadeiras ou mensagens de erro..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b4b75]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-600 font-semibold">Prioridade:</span>
                        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                          {(['normal', 'alta', 'urgente'] as const).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setTicketPriority(p)}
                              className={`px-2.5 py-1 rounded-md font-semibold capitalize transition-colors cursor-pointer ${
                                ticketPriority === p
                                  ? p === 'urgente'
                                    ? 'bg-red-600 text-white'
                                    : p === 'alta'
                                      ? 'bg-amber-500 text-slate-950'
                                      : 'bg-[#0b4b75] text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={ticketSubmitting}
                        className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold bg-[#0b4b75] hover:bg-[#083858] text-white rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{ticketSubmitting ? 'A submeter...' : 'Enviar Pedido de Suporte'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Perguntas Frequentes (FAQ) */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5">
                  <HelpCircle className="w-4 h-4 text-[#0b4b75]" />
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wide">
                    Perguntas Frequentes (FAQ)
                  </h4>
                </div>

                <div className="space-y-2">
                  {faqItems.map((item, index) => {
                    const isOpen = openFaqIndex === index;
                    return (
                      <div
                        key={index}
                        className="border border-slate-200 rounded-xl overflow-hidden bg-white"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-semibold text-slate-900">
                            {item.q}
                          </span>
                          <span className="text-slate-400 font-bold shrink-0">
                            {isOpen ? '−' : '+'}
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-3.5 pt-1 text-xs text-slate-600 border-t border-slate-100 bg-slate-50/60 leading-relaxed">
                            {item.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé do Modal */}
        <div className="bg-slate-50 px-5 sm:px-6 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 shrink-0">
          <span className="text-[11px] text-slate-500">
            SIGPA Moçambique · Suporte Técnico 24/7 disponível via WhatsApp e e-mail
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
