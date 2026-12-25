import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  ClipboardList,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Plus,
  Printer,
  Save,
  Star,
  Upload,
  UserCircle2,
  Wallet,
  X,
} from 'lucide-react';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { useAcademic } from '../context/AcademicContext';
import { AppView, GenderType, SemesterRecord } from '../types/academic';
import { getEnrolledSemesters, getLevelAndSemester, getSemesterStatusBadge } from '../utils/academicLevels';
import { compressImageToAvatarDataUrl, downloadStoredFile, findProofDataUrl } from '../utils/fileStorage';
import { DocumentHeader } from './DocumentHeader';
import { DocumentArchivePanel } from './DocumentArchivePanel';
import { EnrollmentSlipModal } from './EnrollmentSlipModal';
import { ExamsScheduleView } from './ExamsScheduleView';
import { StoredDocumentViewer } from './StoredDocumentViewer';
import {
  InstitutionBackgroundWatermark,
  InstitutionHierarchyBlock,
  InstitutionLogo,
} from './InstitutionLogo';
import { LecturerContactInfo } from './LecturerContactInfo';

type SystemMenuKey =
  | 'portal'
  | 'frequencia'
  | 'exames'
  | 'financeira'
  | 'docentes'
  | 'inscricoes'
  | 'horarios'
  | 'material'
  | 'emolumentos'
  | 'dados'
  | 'curriculo'
  | 'calendario_exames';

interface SystemMenuItem {
  id: SystemMenuKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SYSTEM_MENU_ITEMS: SystemMenuItem[] = [
  { id: 'portal', label: 'Portal do Estudante', icon: LayoutDashboard },
  { id: 'frequencia', label: 'Notas de Frequência', icon: ClipboardList },
  { id: 'exames', label: 'Exames', icon: Award },
  { id: 'financeira', label: 'Situação Financeira', icon: Wallet },
  { id: 'docentes', label: 'Avaliação do Corpo Docente', icon: Star },
  { id: 'inscricoes', label: 'Inscrições', icon: FileCheck2 },
  { id: 'horarios', label: 'Horários', icon: Calendar },
  { id: 'material', label: 'Material Académico', icon: FolderOpen },
  { id: 'emolumentos', label: 'Pagamento de Emolumentos', icon: CreditCard },
  { id: 'dados', label: 'Visualizar Dados do Estudante', icon: UserCircle2 },
  { id: 'curriculo', label: 'Ver Plano Curricular', icon: BookOpen },
  { id: 'calendario_exames', label: 'Calendário de Exames', icon: Calendar },
];

interface LecturerEvaluation {
  rating: number;
  comment: string;
  updatedAt: string;
}

function getEvalStorageKey(uid: string): string {
  return `pa_lecturer_evals_${uid}`;
}

function loadLecturerEvaluations(uid: string): Record<string, LecturerEvaluation> {
  try {
    const raw = localStorage.getItem(getEvalStorageKey(uid));
    return raw ? (JSON.parse(raw) as Record<string, LecturerEvaluation>) : {};
  } catch {
    return {};
  }
}

export function StudentProfileView({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const {
    user,
    profile,
    curriculum,
    semesters,
    subjects,
    uploadedDocuments,
    indicators,
    selectedSemesterNumber,
    updateStudentProfile,
    setSelectedSemesterNumber,
    studentActiveMenu,
    setStudentActiveMenu,
    requestNewEnrollment,
  } = useAcademic();

  const activeMenu = studentActiveMenu as SystemMenuKey;
  const setActiveMenu = (menu: SystemMenuKey) => setStudentActiveMenu(menu);
  const [financeScope, setFinanceScope] = useState<'current' | 'all'>('current');

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [idDocumentNumber, setIdDocumentNumber] = useState(profile?.idDocumentNumber || '');
  const [birthDate, setBirthDate] = useState(profile?.birthDate || '');
  const [gender, setGender] = useState<GenderType>(profile?.gender || 'Masculino');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl || '');
  const [studentNumber, setStudentNumber] = useState(profile?.studentNumber || '');
  const [admissionYear, setAdmissionYear] = useState(
    profile?.admissionYear || new Date().getFullYear()
  );

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Avaliação do corpo docente (localStorage per student)
  const [lecturerEvals, setLecturerEvals] = useState<Record<string, LecturerEvaluation>>(() =>
    user ? loadLecturerEvaluations(user.uid) : {}
  );
  const [evalSavedSubjectId, setEvalSavedSubjectId] = useState<string | null>(null);

  // Modal Ficha de Inscrição
  const [slipModalSem, setSlipModalSem] = useState<SemesterRecord | null>(null);

  // Modal Pré-visualização de Documento (Material Académico / Comprovativos)
  const [docPreview, setDocPreview] = useState<{
    title: string;
    fileName: string;
    fileType: string;
    referenceCode?: string;
    dataUrl: string | null;
  } | null>(null);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setIdDocumentNumber(profile.idDocumentNumber);
    setBirthDate(profile.birthDate);
    setGender(profile.gender);
    setPhone(profile.phone);
    setAddress(profile.address);
    setPhotoUrl(profile.photoUrl);
    setStudentNumber(profile.studentNumber);
    setAdmissionYear(profile.admissionYear);
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    setLecturerEvals(loadLecturerEvaluations(user.uid));
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    getDocs(
      query(
        collection(db, 'students', uid, 'lecturerEvaluations'),
        where('uid', '==', uid),
        limit(200)
      )
    )
      .then((snap) => {
        if (snap.empty) return;
        const fromDb: Record<string, LecturerEvaluation> = {};
        snap.forEach((d) => {
          const data = d.data();
          fromDb[d.id] = {
            rating: Number(data.rating || 5),
            comment: String(data.comment || ''),
            updatedAt:
              (data.updatedAt as { toDate?: () => Date } | undefined)?.toDate?.().toISOString() ||
              new Date().toISOString(),
          };
        });
        setLecturerEvals((prev) => {
          const merged = { ...prev, ...fromDb };
          try {
            localStorage.setItem(getEvalStorageKey(uid), JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      })
      .catch(() => {});
  }, [user]);

  const currentLevelInfo = getLevelAndSemester(
    profile?.currentSemester || 1,
    profile
  );
  const selectedLevelInfo = getLevelAndSemester(selectedSemesterNumber, profile);

  const selectedSemesterRecord = useMemo(
    () => semesters.find((s) => s.semesterNumber === selectedSemesterNumber) || null,
    [semesters, selectedSemesterNumber]
  );

  const selectedSubjects = useMemo(
    () => subjects.filter((s) => s.semesterNumber === selectedSemesterNumber),
    [subjects, selectedSemesterNumber]
  );

  const selectedCurriculum = useMemo(
    () => curriculum.filter((c) => c.semesterNumber === selectedSemesterNumber),
    [curriculum, selectedSemesterNumber]
  );

  const allInstallments = useMemo(() => {
    const items: Array<{
      semesterNumber: number;
      academicYear: string;
      status: SemesterRecord['status'];
      hasPaymentProof: boolean;
      label: string;
      entity: string;
      reference: string;
      amount: string;
      dueDate: string;
    }> = [];
    for (const sem of semesters) {
      const list = sem.enrollmentSlip?.tuitionInstallments || [];
      for (const inst of list) {
        items.push({
          semesterNumber: sem.semesterNumber,
          academicYear: sem.academicYear,
          status: sem.status,
          hasPaymentProof: Boolean(sem.paymentProof),
          label: inst.label,
          entity: inst.entity,
          reference: inst.reference,
          amount: inst.amount,
          dueDate: inst.dueDate,
        });
      }
    }
    return items;
  }, [semesters]);

  if (!profile) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToAvatarDataUrl(file, 160);
      setPhotoUrl(compressed);
    } catch {
      setError('Falha ao processar a fotografia.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setSaving(true);
    try {
      await updateStudentProfile({
        fullName: fullName.trim(),
        idDocumentNumber: idDocumentNumber.trim(),
        birthDate,
        gender,
        phone: phone.trim(),
        address: address.trim(),
        photoUrl,
        studentNumber: studentNumber.trim(),
        admissionYear: Number(admissionYear),
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao actualizar perfil do estudante.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLecturerEval = (subjectId: string, rating: number, comment: string) => {
    if (!user) return;
    const cleanComment = comment.trim().slice(0, 1000);
    const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
    const next: Record<string, LecturerEvaluation> = {
      ...lecturerEvals,
      [subjectId]: {
        rating: cleanRating,
        comment: cleanComment,
        updatedAt: new Date().toISOString(),
      },
    };
    setLecturerEvals(next);
    try {
      localStorage.setItem(getEvalStorageKey(user.uid), JSON.stringify(next));
      setEvalSavedSubjectId(subjectId);
      setTimeout(() => setEvalSavedSubjectId(null), 2500);
    } catch {
      // ignore storage quota errors
    }
    if (auth.currentUser) {
      const uid = auth.currentUser.uid;
      const safeSubjectId = subjectId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      setDoc(doc(db, 'students', uid, 'lecturerEvaluations', safeSubjectId), {
        uid,
        subjectId: safeSubjectId,
        rating: cleanRating,
        comment: cleanComment,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleOpenProofPreview = async (
    sem: SemesterRecord,
    kind: 'enrollment' | 'payment'
  ) => {
    if (!user) return;
    const meta = kind === 'enrollment' ? sem.enrollmentProof : sem.paymentProof;
    if (!meta) return;
    const found = await findProofDataUrl({
      uid: user.uid,
      semId: sem.id,
      semesterNumber: sem.semesterNumber,
      kind,
      fileName: meta.fileName,
      fileType: meta.fileType,
      referenceCode: meta.referenceCode,
      uploadedDocuments,
    });
    setDocPreview({
      title:
        kind === 'enrollment'
          ? `Ficha de Inscrição · ${sem.semesterNumber}º Sem. (${sem.academicYear})`
          : `Comprovativo de Depósito · ${sem.semesterNumber}º Sem. (${sem.academicYear})`,
      fileName: found?.fileName || meta.fileName,
      fileType: found?.fileType || meta.fileType,
      referenceCode: meta.referenceCode,
      dataUrl: found?.dataUrl || null,
    });
  };

  const activeMenuLabel =
    SYSTEM_MENU_ITEMS.find((m) => m.id === activeMenu)?.label || 'Portal do Estudante';

  return (
    <div className="space-y-6">
      <DocumentHeader
        documentTitle={`Perfil do Estudante — ${activeMenuLabel}`}
        metaLine={`Estudante: ${profile.fullName} · Nº ${profile.studentNumber} · ${selectedLevelInfo.level}º Nível · ${selectedLevelInfo.semInLevel}º Semestre`}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3">
          <InstitutionLogo size="sm" shape="circle" className="mt-0.5" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Perfil do Estudante
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {profile.fullName} · Estudante Nº {profile.studentNumber} · {profile.universityAcronym}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('institution_profile')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Perfil da Instituição</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-6">
        {/* Área de Conteúdo do Item Seleccionado */}
        <div className="space-y-6">
          {/* 1. Portal do Estudante */}
          {activeMenu === 'portal' && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={profile.fullName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-lg font-semibold text-blue-900">
                        {profile.fullName
                          .split(' ')
                          .slice(0, 2)
                          .map((n) => n[0])
                          .join('')
                          .toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">{profile.fullName}</h2>
                    <InstitutionHierarchyBlock
                      universityName={profile.universityName}
                      universityAcronym={profile.universityAcronym}
                      districtName={profile.districtName}
                      facultyName={profile.facultyName}
                      courseName={profile.courseName}
                      regime={profile.regime}
                      compact
                      className="mt-1"
                    />
                    <p className="text-xs font-mono text-slate-500 mt-1.5 tabular-nums">
                      Código: {profile.studentNumber} · Regime {profile.regime || 'Laboral'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMenu('dados')}
                  className="px-3.5 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 hover:bg-blue-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Visualizar Dados do Estudante
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                <div className="p-4">
                  <p className="text-xs text-slate-500">Nível Actual</p>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {profile.courseCompleted
                      ? 'Concluído'
                      : `${currentLevelInfo.level}º Nível · ${currentLevelInfo.semInLevel}º Sem.`}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Média Geral</p>
                  <p className="text-base font-semibold font-mono tabular-nums text-blue-900 mt-1">
                    {indicators.overallAverage !== null ? `${indicators.overallAverage} / 20` : '—'}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Créditos Obtidos</p>
                  <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {indicators.earnedCredits} / {indicators.totalCurriculumCredits}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">Progresso</p>
                  <p className="text-base font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                    {indicators.completionPercentage}%
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveMenu('frequencia')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Consultar Notas de Frequência
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMenu('exames')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Consultar Exames
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMenu('inscricoes')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Consultar Inscrições
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMenu('emolumentos')}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Pagamento de Emolumentos
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('taken_courses')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 hover:bg-blue-100 rounded-lg cursor-pointer"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Cadeiras Já Feitas (Com/Sem Notas)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('course_chat')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat do Curso (SMS)</span>
                </button>
              </div>
            </section>
          )}

          {/* 2. Notas de Frequência */}
          {activeMenu === 'frequencia' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Notas de Frequência — {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {selectedSubjects.length} cadeira(s) no {selectedSemesterNumber}º semestre
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('grades')}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Carregar Declaração de Notas
                </button>
              </div>

              {selectedSubjects.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Nenhuma cadeira validada para este nível/semestre. Valide a inscrição ou importe a declaração de notas.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-3 px-4">Disciplina</th>
                        <th className="py-3 px-3 text-center">T1</th>
                        <th className="py-3 px-3 text-center">T2</th>
                        <th className="py-3 px-3 text-center">Trab.</th>
                        <th className="py-3 px-3 text-center">Sem.</th>
                        <th className="py-3 px-3 text-center">Prát.</th>
                        <th className="py-3 px-3 text-center">Média Freq.</th>
                        <th className="py-3 px-4">Observação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSubjects.map((s) => {
                        const obs =
                          s.frequencyGrade === null
                            ? 'Pendente'
                            : s.frequencyGrade >= 14
                              ? 'Dispensado'
                              : s.frequencyGrade < 7
                                ? 'Excluído'
                                : 'Admitido';
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <p className="font-medium text-slate-900">{s.courseName}</p>
                              <p className="text-[11px] font-mono text-slate-500">{s.courseCode}</p>
                              <LecturerContactInfo
                                lecturerName={s.lecturerName}
                                lecturerCategory={s.lecturerCategory}
                                lecturerContact={s.lecturerContact}
                                compact
                                onAssignClick={() => onNavigate('subjects')}
                                className="mt-1"
                              />
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {s.test1 ?? '—'}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {s.test2 ?? '—'}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {s.assignment ?? '—'}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {s.seminar ?? '—'}
                            </td>
                            <td className="py-3 px-3 text-center font-mono tabular-nums">
                              {s.practice ?? '—'}
                            </td>
                            <td
                              className={`py-3 px-3 text-center font-mono tabular-nums font-semibold ${
                                s.frequencyGrade !== null && s.frequencyGrade < 10
                                  ? 'text-red-600'
                                  : 'text-slate-900'
                              }`}
                            >
                              {s.frequencyGrade !== null ? s.frequencyGrade : '—'}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-700">{obs}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 3. Exames */}
          {activeMenu === 'exames' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Exames — {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Exame Normal, Exame de Recorrência, Média Final e Resultado
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('caderneta')}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Abrir Caderneta Completa
                </button>
              </div>

              {selectedSubjects.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Sem registos de exames para este nível/semestre.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-3 px-4">Disciplina</th>
                        <th className="py-3 px-3 text-center">Média Freq.</th>
                        <th className="py-3 px-3 text-center">Exame Normal</th>
                        <th className="py-3 px-3 text-center">Exame Recor.</th>
                        <th className="py-3 px-3 text-center">Média Final</th>
                        <th className="py-3 px-4">Resultado Final</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSubjects.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{s.courseName}</p>
                            <p className="text-[11px] font-mono text-slate-500">{s.courseCode}</p>
                            <LecturerContactInfo
                              lecturerName={s.lecturerName}
                              lecturerCategory={s.lecturerCategory}
                              lecturerContact={s.lecturerContact}
                              compact
                              onAssignClick={() => onNavigate('subjects')}
                              className="mt-1"
                            />
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">
                            {s.frequencyGrade ?? '—'}
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">
                            {s.normalExamGrade ?? '—'}
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">
                            {s.recurrenceExamGrade ?? '—'}
                          </td>
                          <td
                            className={`py-3 px-3 text-center font-mono tabular-nums font-semibold ${
                              s.finalGrade !== null && s.finalGrade < 9.5
                                ? 'text-red-600'
                                : 'text-slate-900'
                            }`}
                          >
                            {s.finalGrade !== null ? Math.round(s.finalGrade) : '—'}
                          </td>
                          <td className="py-3 px-4 font-medium">
                            <span
                              className={
                                s.result === 'Aprovado'
                                  ? 'text-emerald-700'
                                  : s.result === 'Reprovado'
                                    ? 'text-red-700'
                                    : s.result === 'Admitido a recorrência'
                                      ? 'text-amber-700'
                                      : 'text-slate-500'
                              }
                            >
                              {s.result}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 4. Situação Financeira */}
          {activeMenu === 'financeira' && (() => {
            const activeSem = selectedSemesterRecord;
            const activeInstallments = activeSem?.enrollmentSlip?.tuitionInstallments || [];
            const isViewingCurrentSem = selectedSemesterNumber === profile.currentSemester;
            const activeStatusLabel = !activeSem
              ? 'Sem registo'
              : activeSem.status === 'validated' || activeSem.status === 'closed'
                ? 'Regularizado'
                : activeSem.paymentProof
                  ? 'Em verificação'
                  : 'Por regularizar';
            const activeStatusColor = !activeSem
              ? 'text-slate-500'
              : activeSem.status === 'validated' || activeSem.status === 'closed'
                ? 'text-emerald-700'
                : activeSem.paymentProof
                  ? 'text-amber-700'
                  : 'text-red-700';

            return (
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Situação Financeira —{' '}
                      {financeScope === 'current'
                        ? `${selectedLevelInfo.level}º Nível · ${selectedLevelInfo.semInLevel}º Semestre (${selectedSemesterNumber}º Sem.)`
                        : 'Todos os Semestres'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {financeScope === 'current'
                        ? 'Acompanhamento das propinas, depósitos e referências do semestre em curso.'
                        : 'Histórico financeiro consolidado de todos os semestres registados.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => setFinanceScope('current')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          financeScope === 'current'
                            ? 'bg-white text-blue-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Semestre em Curso
                      </button>
                      <button
                        type="button"
                        onClick={() => setFinanceScope('all')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          financeScope === 'all'
                            ? 'bg-white text-blue-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Todos os Semestres
                      </button>
                    </div>

                    {!isViewingCurrentSem && financeScope === 'current' && (
                      <button
                        type="button"
                        onClick={() => setSelectedSemesterNumber(profile.currentSemester)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        Ir para {profile.currentSemester}º Sem. (Actual)
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigate('enrollment')}
                      className="px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Gerir Comprovativos
                    </button>
                  </div>
                </div>

                {financeScope === 'current' ? (
                  !activeSem ? (
                    <div className="p-8 text-center border border-dashed border-slate-200 rounded-xl space-y-2">
                      <p className="text-sm font-medium text-slate-700">
                        O {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre ainda não foi iniciado.
                      </p>
                      <p className="text-xs text-slate-500">
                        Efectue a inscrição semestral e carregue o comprovativo de depósito para consultar a situação financeira deste semestre.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-4 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                        <div className="p-4">
                          <p className="text-xs text-slate-500">Semestre em Curso</p>
                          <p className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-1">
                            {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Sem.
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                            Ano Lectivo {activeSem.academicYear}
                          </p>
                        </div>
                        <div className="p-4">
                          <p className="text-xs text-slate-500">Estado Financeiro</p>
                          <p className={`text-base font-semibold mt-1 ${activeStatusColor}`}>
                            {activeStatusLabel}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {getSemesterStatusBadge(activeSem.status).label}
                          </p>
                        </div>
                        <div className="p-4">
                          <p className="text-xs text-slate-500">Comprovativo de Depósito</p>
                          <p className="text-sm font-medium text-slate-900 truncate mt-1">
                            {activeSem.paymentProof ? activeSem.paymentProof.fileName : 'Não carregado'}
                          </p>
                          {activeSem.paymentProof && (
                            <button
                              type="button"
                              onClick={() => handleOpenProofPreview(activeSem, 'payment')}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-900 hover:underline mt-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Pré-visualizar</span>
                            </button>
                          )}
                        </div>
                        <div className="p-4">
                          <p className="text-xs text-slate-500">Prestações do Semestre</p>
                          <p className="text-base font-semibold font-mono tabular-nums text-blue-900 mt-1">
                            {activeInstallments.length}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Referências na ficha
                          </p>
                        </div>
                      </div>

                      {activeInstallments.length > 0 ? (
                        <div className="overflow-x-auto border border-slate-200 rounded-xl">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                                <th className="py-2.5 px-3">Parcela / Prestação</th>
                                <th className="py-2.5 px-3">Entidade</th>
                                <th className="py-2.5 px-3">Referência</th>
                                <th className="py-2.5 px-3 text-right">Montante</th>
                                <th className="py-2.5 px-3 text-right">Prazo Pagamento</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {activeInstallments.map((inst, idx) => (
                                <tr key={`${inst.reference}_${idx}`} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3 font-medium text-slate-900">
                                    {inst.label || `Prestação ${idx + 1}`}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                                    {inst.entity || '—'}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                                    {inst.reference || '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                                    {inst.amount || '—'}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                    {inst.dueDate || '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
                          Sem tabela de prestações extraída para este semestre. Caso possua talão/ficha com referências bancárias, actualize os comprovativos na secção Inscrição Semestral.
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                      <div className="p-4">
                        <p className="text-xs text-slate-500">Semestres com Pagamento Validado</p>
                        <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-1">
                          {
                            semesters.filter(
                              (s) =>
                                Boolean(s.paymentProof) &&
                                (s.status === 'validated' || s.status === 'closed')
                            ).length
                          }
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-slate-500">Comprovativos de Depósito</p>
                        <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-1">
                          {semesters.filter((s) => Boolean(s.paymentProof)).length}
                        </p>
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-slate-500">Prestações Registadas</p>
                        <p className="text-lg font-semibold font-mono tabular-nums text-blue-900 mt-1">
                          {allInstallments.length}
                        </p>
                      </div>
                    </div>

                    {semesters.length === 0 ? (
                      <p className="text-sm text-slate-500 py-4">
                        Ainda não existem semestres gerados para acompanhamento financeiro.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                              <th className="py-2.5 px-3">Nível / Semestre</th>
                              <th className="py-2.5 px-3">Ano Lectivo</th>
                              <th className="py-2.5 px-3">Comprovativo de Depósito</th>
                              <th className="py-2.5 px-3">Estado Financeiro</th>
                              <th className="py-2.5 px-3 text-right">Detalhe</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {getEnrolledSemesters(semesters).map((sem) => {
                              const lvl = getLevelAndSemester(sem.semesterNumber, profile);
                              return (
                                <tr key={sem.id} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3 font-medium text-slate-900 tabular-nums">
                                    {lvl.level}º Nível · {lvl.semInLevel}º Semestre ({sem.semesterNumber}º)
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums">{sem.academicYear}</td>
                                  <td className="py-2.5 px-3 text-slate-700">
                                    {sem.paymentProof ? sem.paymentProof.fileName : 'Não carregado'}
                                  </td>
                                  <td className="py-2.5 px-3 font-medium">
                                    {sem.status === 'validated' || sem.status === 'closed' ? (
                                      <span className="text-emerald-700">Regularizado</span>
                                    ) : sem.paymentProof ? (
                                      <span className="text-amber-700">Em verificação</span>
                                    ) : (
                                      <span className="text-slate-500">Por regularizar</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedSemesterNumber(sem.semesterNumber);
                                        setFinanceScope('current');
                                      }}
                                      className="text-xs font-medium text-blue-900 hover:underline cursor-pointer"
                                    >
                                      Ver Semestre
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })()}

          {/* 5. Avaliação do Corpo Docente */}
          {activeMenu === 'docentes' && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Avaliação do Corpo Docente — {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Avalie o desempenho pedagógico dos docentes atribuídos às suas disciplinas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('subjects')}
                  className="px-3.5 py-2 text-xs font-medium text-blue-900 bg-white border border-blue-900/20 hover:bg-blue-50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Cadeiras e Docentes
                </button>
              </div>

              {selectedSubjects.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Sem disciplinas activas neste semestre para avaliação de docentes.
                </p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {selectedSubjects.map((subj) => {
                    const currentEval = lecturerEvals[subj.id] || {
                      rating: 0,
                      comment: '',
                      updatedAt: '',
                    };
                    return (
                      <LecturerEvalRow
                        key={subj.id}
                        courseName={subj.courseName}
                        courseCode={subj.courseCode}
                        lecturerName={subj.lecturerName}
                        lecturerCategory={subj.lecturerCategory}
                        lecturerContact={subj.lecturerContact}
                        initialRating={currentEval.rating}
                        initialComment={currentEval.comment}
                        saved={evalSavedSubjectId === subj.id}
                        onSave={(rating, comment) =>
                          handleSaveLecturerEval(subj.id, rating, comment)
                        }
                      />
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 6. Inscrições */}
          {activeMenu === 'inscricoes' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden relative">
              <InstitutionBackgroundWatermark mode="container" />
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 relative z-10">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Inscrições</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    requestNewEnrollment();
                    onNavigate('enrollment');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer shadow-sm transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nova Inscrição</span>
                </button>
              </div>

              <div className="p-6 relative z-10">
                <div className="border border-slate-200 rounded-lg overflow-x-auto bg-white/95 backdrop-blur-xs">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-semibold">
                        <th className="py-3 px-4">Ano Lectivo</th>
                        <th className="py-3 px-3">Semestre</th>
                        <th className="py-3 px-3">Data</th>
                        <th className="py-3 px-3">Entidade</th>
                        <th className="py-3 px-3">Referencia</th>
                        <th className="py-3 px-3">Valor</th>
                        <th className="py-3 px-3 text-center">Confirmada</th>
                        <th className="py-3 px-4 text-right">Abrir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {getEnrolledSemesters(semesters).length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-500 font-sans">
                            Nenhuma inscrição registada. Efectue a inscrição semestral para activar os semestres.
                          </td>
                        </tr>
                      ) : (
                        getEnrolledSemesters(semesters).map((sem) => {
                          const isConfirmed = sem.status === 'validated';
                          const uploadedDate = sem.enrollmentProof?.uploadedAt
                            ? new Date(sem.enrollmentProof.uploadedAt).toLocaleDateString('pt-MZ')
                            : sem.academicYear === '2026' ? '29/07/2026' : sem.academicYear === '2025' ? '01/10/2025' : '13/05/2024';
                          const entity = sem.enrollmentSlip?.tuitionInstallments[0]?.entity || '---';
                          const ref = sem.enrollmentSlip?.tuitionInstallments[0]?.reference || sem.enrollmentSlip?.inscriptionNumber || '---';
                          const amount = sem.enrollmentSlip?.tuitionInstallments[0]?.amount ? `${sem.enrollmentSlip.tuitionInstallments[0].amount}` : '---';

                          return (
                            <tr key={sem.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4 font-semibold text-slate-900">{sem.academicYear}</td>
                              <td className="py-3 px-3">{sem.semesterNumber % 2 === 1 ? '1' : '2'}</td>
                              <td className="py-3 px-3 text-slate-600">{uploadedDate}</td>
                              <td className="py-3 px-3 text-slate-700">{entity}</td>
                              <td className="py-3 px-3 text-slate-700">{ref}</td>
                              <td className="py-3 px-3 text-slate-700">{amount}</td>
                              <td className="py-3 px-3 text-center">
                                <span className={`inline-flex items-center justify-center px-3 py-1 font-sans font-semibold rounded text-[11px] ${
                                  isConfirmed
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : sem.status === 'pending'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {isConfirmed ? 'SIM' : sem.status === 'pending' ? 'PENDENTE' : 'NÃO'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex flex-wrap items-center justify-end gap-2 font-sans">
                                  {sem.enrollmentProof && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenProofPreview(sem, 'enrollment')}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md cursor-pointer whitespace-nowrap"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Ver Ficha</span>
                                    </button>
                                  )}
                                  {sem.paymentProof && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenProofPreview(sem, 'payment')}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-md cursor-pointer whitespace-nowrap"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Ver Depósito</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSlipModalSem(sem)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:text-blue-900 hover:underline cursor-pointer whitespace-nowrap"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>Abrir</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* 7. Horários */}
          {activeMenu === 'horarios' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Horários — {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Calendário de exames normais, recorrências e carga horária das cadeiras.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('exams')}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Gerir Horários de Exames
                </button>
              </div>

              {selectedSubjects.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Sem horários registados para o {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-3 px-4">Disciplina</th>
                        <th className="py-3 px-3">Docente e Contacto</th>
                        <th className="py-3 px-3">Exame Normal</th>
                        <th className="py-3 px-3">Exame Recorrência</th>
                        <th className="py-3 px-4 text-right">Carga (h)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSubjects.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">{s.courseName}</p>
                            <p className="text-[11px] font-mono text-slate-500">{s.courseCode}</p>
                          </td>
                          <td className="py-3 px-3">
                            <LecturerContactInfo
                              lecturerName={s.lecturerName}
                              lecturerCategory={s.lecturerCategory}
                              lecturerContact={s.lecturerContact}
                              compact
                              onAssignClick={() => onNavigate('subjects')}
                            />
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                            {s.normalExamDate
                              ? `${s.normalExamDate} · ${s.normalExamTime || '—'} · ${s.normalExamRoom || '—'}`
                              : 'Por definir'}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                            {s.recurrenceExamDate
                              ? `${s.recurrenceExamDate} · ${s.recurrenceExamTime || '—'} · ${s.recurrenceExamRoom || '—'}`
                              : 'Por definir'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {s.workloadHours}h
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 8. Material Académico — Arquivo Permanente */}
          {activeMenu === 'material' && (
            <DocumentArchivePanel compact />
          )}

          {/* 9. Pagamento de Emolumentos */}
          {activeMenu === 'emolumentos' && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Pagamento de Emolumentos e Propinas
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Referências bancárias (Entidade, Referência, Montante e Prazo) extraídas da Ficha de Inscrição.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('enrollment')}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Submeter Comprovativo
                </button>
              </div>

              {selectedSemesterRecord?.enrollmentSlip?.tuitionInstallments?.length ? (
                <div className="space-y-4">
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-slate-900">
                      Redes disponíveis: {selectedSemesterRecord.enrollmentSlip.paymentNetworks || 'BCI · SIMO rede / PONTO 24'}
                    </p>
                    <p>
                      Proceda ao pagamento em qualquer ATM do BCI, Ponto 24 ou eBanking usando Entidade, Referência e Montante exactos.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3">Parcela</th>
                          <th className="py-2.5 px-3">Entidade</th>
                          <th className="py-2.5 px-3">Referência</th>
                          <th className="py-2.5 px-3 text-right">Montante</th>
                          <th className="py-2.5 px-3 text-right">Prazo Pagto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedSemesterRecord.enrollmentSlip.tuitionInstallments.map((inst, idx) => (
                          <tr key={`${inst.reference}_${idx}`}>
                            <td className="py-2.5 px-3 font-medium text-slate-900">
                              {inst.label || `Prestação ${idx + 1}`}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">{inst.entity || '—'}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">{inst.reference || '—'}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                              {inst.amount || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {inst.dueDate || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                  Sem referências de propinas/emolumentos extraídas para o {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre. Carregue o talão na secção Inscrições.
                </div>
              )}
            </section>
          )}

          {/* 10. Visualizar Dados do Estudante */}
          {activeMenu === 'dados' && (
            <div className="space-y-6">
              {error && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800">
                  {error}
                </div>
              )}

              {savedNotice && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Dados pessoais e de matrícula actualizados com sucesso.</span>
                </div>
              )}

              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <h2 className="text-base font-semibold text-slate-900">
                    Dados Pessoais e Identificação do Estudante
                  </h2>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    Regime: {profile.regime || 'Laboral'} · {profile.email}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  <div className="md:col-span-3 flex flex-col items-start gap-3">
                    <div className="w-28 h-28 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt={fullName || profile.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xl font-semibold text-blue-900">
                          {profile.fullName
                            .split(' ')
                            .slice(0, 2)
                            .map((n) => n[0])
                            .join('')
                            .toUpperCase()}
                        </span>
                      )}
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Alterar Fotografia</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nome completo
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        BI / Passaporte
                      </label>
                      <input
                        type="text"
                        required
                        value={idDocumentNumber}
                        onChange={(e) => setIdDocumentNumber(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Data de nascimento
                      </label>
                      <input
                        type="date"
                        required
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Sexo</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as GenderType)}
                        className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                      >
                        <option value="Masculino">Masculino</option>
                        <option value="Feminino">Feminino</option>
                        <option value="Outro">Outro</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Telefone
                      </label>
                      <input
                        type="text"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        E-mail
                      </label>
                      <input
                        type="email"
                        disabled
                        value={profile.email}
                        className="w-full px-3.5 py-2 text-sm bg-slate-100 text-slate-600 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Endereço
                      </label>
                      <input
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Número de estudante
                      </label>
                      <input
                        type="text"
                        required
                        value={studentNumber}
                        onChange={(e) => setStudentNumber(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Ano de ingresso
                      </label>
                      <input
                        type="number"
                        required
                        min={1980}
                        max={2100}
                        value={admissionYear}
                        onChange={(e) => setAdmissionYear(Number(e.target.value))}
                        className="w-full px-3.5 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'A guardar...' : 'Guardar Dados do Estudante'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 11. Ver Plano Curricular */}
          {activeMenu === 'curriculo' && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Plano Curricular — {selectedLevelInfo.level}º Nível · {selectedLevelInfo.semInLevel}º Semestre
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {selectedCurriculum.length} cadeira(s) no semestre seleccionado · Total do curso:{' '}
                    {curriculum.length} cadeira(s)
                  </p>
                  {profile.curriculumPlanFileName && (
                    <p className="text-[11px] text-blue-900 font-medium mt-1.5 inline-flex items-center gap-1.5 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                      <FileText className="w-3.5 h-3.5 text-blue-700" />
                      <span>Documento Oficial Carregado: <strong>{profile.curriculumPlanFileName}</strong></span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum')}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Gerir Plano Curricular
                </button>
              </div>

              {selectedCurriculum.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Sem cadeiras carregadas para este nível/semestre no plano curricular.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-3 px-4">Código</th>
                        <th className="py-3 px-3">Disciplina</th>
                        <th className="py-3 px-3">Tipo</th>
                        <th className="py-3 px-3 text-right">Créditos</th>
                        <th className="py-3 px-4 text-right">Carga (h)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedCurriculum.map((c) => {
                        const matchedSubj = selectedSubjects.find(
                          (s) =>
                            s.curriculumCourseId === c.id ||
                            s.courseCode.toUpperCase() === c.code.toUpperCase()
                        );
                        return (
                          <tr key={c.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono text-slate-700">{c.code}</td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-slate-900">{c.name}</p>
                              {matchedSubj && (
                                <LecturerContactInfo
                                  lecturerName={matchedSubj.lecturerName}
                                  lecturerCategory={matchedSubj.lecturerCategory}
                                  lecturerContact={matchedSubj.lecturerContact}
                                  compact
                                  onAssignClick={() => onNavigate('subjects')}
                                  className="mt-1"
                                />
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-600">{c.courseType}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">{c.credits}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {c.workloadHours}h
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 12. Calendário de Exames */}
          {activeMenu === 'calendario_exames' && (
            <ExamsScheduleView onNavigate={onNavigate} />
          )}
        </div>
      </div>

      {/* Modal Ficha de Inscrição */}
      <EnrollmentSlipModal
        isOpen={Boolean(slipModalSem)}
        onClose={() => setSlipModalSem(null)}
        slip={slipModalSem?.enrollmentSlip || null}
        profile={profile}
        semesterNumber={slipModalSem?.semesterNumber || selectedSemesterNumber}
        academicYear={slipModalSem?.academicYear || String(profile.admissionYear)}
        plannedCourses={curriculum.filter(
          (c) => c.semesterNumber === (slipModalSem?.semesterNumber || selectedSemesterNumber)
        )}
        onUploadClick={() => {
          const targetSem = slipModalSem?.semesterNumber || selectedSemesterNumber;
          setSlipModalSem(null);
          requestNewEnrollment(targetSem);
          onNavigate('enrollment');
        }}
      />

      {/* Modal Pré-visualização de Documento */}
      {docPreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">{docPreview.title}</h3>
                <p className="text-xs text-slate-500 font-mono truncate">
                  {docPreview.fileName}
                  {docPreview.referenceCode ? ` · Ref: ${docPreview.referenceCode}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {docPreview.dataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadStoredFile(docPreview.dataUrl!, docPreview.fileName, docPreview.fileType)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-900/20 hover:bg-blue-100 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descarregar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDocPreview(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-5 overflow-auto flex-1 bg-slate-100 flex items-center justify-center min-h-[360px]">
              <StoredDocumentViewer
                dataUrl={docPreview.dataUrl}
                fileName={docPreview.fileName}
                fileType={docPreview.fileType}
                referenceCode={docPreview.referenceCode}
                heightClass="h-[70vh]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LecturerEvalRow({
  courseName,
  courseCode,
  lecturerName,
  lecturerCategory,
  lecturerContact,
  initialRating,
  initialComment,
  saved,
  onSave,
}: {
  courseName: string;
  courseCode: string;
  lecturerName: string;
  lecturerCategory: string;
  lecturerContact: string;
  initialRating: number;
  initialComment: string;
  saved: boolean;
  onSave: (rating: number, comment: string) => void;
}) {
  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState(initialComment);

  useEffect(() => {
    setRating(initialRating);
    setComment(initialComment);
  }, [initialRating, initialComment]);

  return (
    <div className="py-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-900">{courseName}</p>
          <p className="text-xs text-slate-500 font-mono">{courseCode}</p>
          <LecturerContactInfo
            lecturerName={lecturerName}
            lecturerCategory={lecturerCategory}
            lecturerContact={lecturerContact}
            compact
            className="mt-1"
          />
        </div>

        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              title={`${star} estrela(s)`}
              className={`p-1 rounded cursor-pointer ${
                star <= rating ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
              }`}
            >
              <Star className="w-4 h-4 fill-current" />
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Observação pedagógica sobre o docente (opcional)..."
          className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
        />
        <button
          type="button"
          onClick={() => onSave(rating || 5, comment)}
          className="px-3 py-1.5 text-xs font-medium text-white bg-blue-900 hover:bg-blue-950 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saved ? 'Avaliação Guardada ✓' : 'Guardar Avaliação'}
        </button>
      </div>
    </div>
  );
}
