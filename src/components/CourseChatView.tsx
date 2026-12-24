import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  Hash,
  MessageSquare,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { useAcademic } from '../context/AcademicContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CourseChatMessage, CourseChatRole } from '../types/academic';
import { sanitizeId } from '../utils/academicEngine';

function formatMessageTime(createdAt: unknown): string {
  if (!createdAt) return 'Agora';
  if (createdAt instanceof Timestamp) {
    return createdAt.toDate().toLocaleString('pt-MZ', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (
    typeof createdAt === 'object' &&
    createdAt !== null &&
    'seconds' in createdAt &&
    typeof (createdAt as { seconds: unknown }).seconds === 'number'
  ) {
    const d = new Date((createdAt as { seconds: number }).seconds * 1000);
    return d.toLocaleString('pt-MZ', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Agora';
}

export function CourseChatView() {
  const { user, isLocalSession, profile, subjects, curriculum, selectedSemesterNumber } = useAcademic();

  const [messages, setMessages] = useState<CourseChatMessage[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomInitialized, setRoomInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedChannel, setSelectedChannel] = useState<string>('Geral do Curso');
  const [channelFilter, setChannelFilter] = useState<'all' | 'selected' | 'sms'>('all');

  const [senderRole, setSenderRole] = useState<CourseChatRole>('Estudante');
  const [customSenderName, setCustomSenderName] = useState<string>('');
  const [messageText, setMessageText] = useState('');
  const [isSmsAlert, setIsSmsAlert] = useState(false);
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const roomId = useMemo(() => {
    if (!profile) return 'chat_curso_geral';
    const raw = sanitizeId(`chat_${profile.universityAcronym}_${profile.courseName}`);
    return raw || 'chat_curso_geral';
  }, [profile]);

  // Unique channels: Geral do Curso + subjects of current/attended semesters + curriculum
  const channels = useMemo(() => {
    const set = new Set<string>(['Geral do Curso']);
    const currentSubjs = subjects.filter((s) => s.semesterNumber === selectedSemesterNumber);
    for (const s of currentSubjs) {
      if (s.courseName.trim()) set.add(s.courseName.trim().slice(0, 120));
    }
    for (const s of subjects) {
      if (s.courseName.trim()) set.add(s.courseName.trim().slice(0, 120));
    }
    for (const c of curriculum) {
      if (c.name.trim()) set.add(c.name.trim().slice(0, 120));
    }
    return Array.from(set).slice(0, 25);
  }, [subjects, curriculum, selectedSemesterNumber]);

  // Unique lecturers detected in the course
  const courseLecturers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; category: string; subjects: string[] }
    >();
    for (const s of subjects) {
      const name = s.lecturerName.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        if (!existing.subjects.includes(s.courseName)) {
          existing.subjects.push(s.courseName);
        }
      } else {
        map.set(key, {
          name,
          category: s.lecturerCategory || 'Docente',
          subjects: [s.courseName],
        });
      }
    }
    return Array.from(map.values());
  }, [subjects]);

  // Initialize room doc if missing before subscribing to messages
  useEffect(() => {
    if (!user || !profile) return;
    if (isLocalSession) {
      try {
        const raw = localStorage.getItem(`sigpa_local_chat_v1_${roomId}`);
        const parsed = raw ? (JSON.parse(raw) as CourseChatMessage[]) : [];
        setMessages(Array.isArray(parsed) ? parsed : []);
      } catch {
        setMessages([]);
      }
      setRoomInitialized(true);
      setLoadingRoom(false);
      return;
    }

    let cancelled = false;
    setLoadingRoom(true);
    setRoomInitialized(false);
    setError(null);

    const initRoom = async () => {
      try {
        const roomRef = doc(db, 'courseChats', roomId);
        const snap = await getDoc(roomRef);
        if (!snap.exists()) {
          await setDoc(roomRef, {
            roomId,
            universityAcronym: (profile.universityAcronym || 'UNI').slice(0, 24),
            courseName: profile.courseName.slice(0, 180),
            createdBy: user.uid,
            lastMessageAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (!cancelled) {
          setRoomInitialized(true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível inicializar a sala de chat do curso.'
          );
          setLoadingRoom(false);
        }
      }
    };

    initRoom();
    return () => {
      cancelled = true;
    };
  }, [user, isLocalSession, profile, roomId]);

  // Subscribe to real-time messages once room exists
  useEffect(() => {
    if (!user || !profile || !roomInitialized || isLocalSession) return;

    const messagesPath = `courseChats/${roomId}/messages`;
    const q = query(
      collection(db, 'courseChats', roomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CourseChatMessage, 'id'>) }))
          .reverse();
        setMessages(list);
        setLoadingRoom(false);
      },
      (err) => {
        setLoadingRoom(false);
        handleFirestoreError(err, OperationType.LIST, messagesPath);
      }
    );

    return () => unsub();
  }, [user, isLocalSession, profile, roomId, roomInitialized]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const effectiveSenderName = useMemo(() => {
    if (!profile) return 'Utilizador';
    if (senderRole === 'Estudante') {
      return profile.fullName.trim().slice(0, 140);
    }
    if (customSenderName.trim().length >= 2) {
      return customSenderName.trim().slice(0, 140);
    }
    if (senderRole === 'Diretor de Curso') {
      return 'Direção do Curso';
    }
    return courseLecturers[0]?.name || 'Docente do Curso';
  }, [profile, senderRole, customSenderName, courseLecturers]);

  const effectiveSenderCode = useMemo(() => {
    if (!profile) return '';
    if (senderRole === 'Estudante') {
      return (profile.studentNumber || 'Estudante').slice(0, 60);
    }
    if (senderRole === 'Diretor de Curso') {
      return 'Diretor de Curso';
    }
    return 'Docente';
  }, [profile, senderRole]);

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (channelFilter === 'sms' && !m.isSmsAlert) return false;
      if (channelFilter === 'selected' && m.channel !== selectedChannel) return false;
      return true;
    });
  }, [messages, channelFilter, selectedChannel]);

  const smsCount = useMemo(
    () => messages.filter((m) => m.isSmsAlert).length,
    [messages]
  );

  if (!profile || !user) return null;

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = messageText.trim();
    if (!trimmed || sending) return;

    if (effectiveSenderName.length < 2) {
      setError('Indique um nome válido (mínimo 2 caracteres) para enviar a mensagem.');
      return;
    }

    setError(null);
    setSending(true);
    try {
      if (isLocalSession) {
        const localMsg: CourseChatMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          roomId,
          uid: user.uid,
          senderName: effectiveSenderName,
          senderRole,
          senderCode: effectiveSenderCode,
          courseName: profile.courseName.slice(0, 180),
          universityAcronym: (profile.universityAcronym || 'UNI').slice(0, 24),
          channel: selectedChannel.slice(0, 120) || 'Geral do Curso',
          text: trimmed.slice(0, 1500),
          isSmsAlert,
          createdAt: { seconds: Math.floor(Date.now() / 1000) },
        };
        setMessages((prev) => {
          const next = [...prev, localMsg].slice(-120);
          try {
            localStorage.setItem(`sigpa_local_chat_v1_${roomId}`, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        setMessageText('');
        setIsSmsAlert(false);
        return;
      }

      const batch = writeBatch(db);
      const roomRef = doc(db, 'courseChats', roomId);
      const msgRef = doc(collection(db, 'courseChats', roomId, 'messages'));

      if (!roomInitialized) {
        batch.set(roomRef, {
          roomId,
          universityAcronym: (profile.universityAcronym || 'UNI').slice(0, 24),
          courseName: profile.courseName.slice(0, 180),
          createdBy: user.uid,
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(roomRef, {
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(msgRef, {
        roomId,
        uid: user.uid,
        senderName: effectiveSenderName,
        senderRole,
        senderCode: effectiveSenderCode,
        courseName: profile.courseName.slice(0, 180),
        universityAcronym: (profile.universityAcronym || 'UNI').slice(0, 24),
        channel: selectedChannel.slice(0, 120) || 'Geral do Curso',
        text: trimmed.slice(0, 1500),
        isSmsAlert,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setRoomInitialized(true);
      setMessageText('');
      setIsSmsAlert(false);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `courseChats/${roomId}/messages`);
      } catch (handled) {
        setError(
          handled instanceof Error ? handled.message : 'Erro ao enviar mensagem/SMS.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (isLocalSession) {
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== messageId);
        try {
          localStorage.setItem(`sigpa_local_chat_v1_${roomId}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      return;
    }
    try {
      await deleteDoc(doc(db, 'courseChats', roomId, 'messages', messageId));
    } catch (err) {
      try {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `courseChats/${roomId}/messages/${messageId}`
        );
      } catch (handled) {
        setError(handled instanceof Error ? handled.message : 'Erro ao remover mensagem.');
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight flex items-center gap-2.5">
            <MessageSquare className="w-6 h-6 text-blue-900 shrink-0" />
            <span>Chat do Curso & Troca de SMS</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Canal colaborativo em tempo real para estudantes e docentes de{' '}
            <strong className="text-slate-900">{profile.courseName}</strong> ({profile.universityAcronym}).
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Sala Restrita ao Curso</span>
          </span>
          {smsCount > 0 && (
            <button
              type="button"
              onClick={() => setChannelFilter(channelFilter === 'sms' ? 'all' : 'sms')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                channelFilter === 'sms'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>{smsCount} SMS / Aviso(s)</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Painel Lateral: Canais por Cadeira e Docentes do Curso */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-blue-900" />
                <span>Canais de Discussão</span>
              </h2>
              <span className="text-[11px] font-mono text-slate-400">{channels.length}</span>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
              {channels.map((ch) => {
                const isSelected = selectedChannel === ch;
                const count = messages.filter((m) => m.channel === ch).length;
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      setSelectedChannel(ch);
                      if (channelFilter === 'sms') setChannelFilter('all');
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-900 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate"># {ch}</span>
                    {count > 0 && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          isSelected ? 'bg-blue-800 text-blue-100' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-xs font-semibold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-blue-900" />
              <span>Docentes Associados ao Curso</span>
            </h2>

            {courseLecturers.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum docente atribuído ainda às cadeiras do seu percurso. Registe docentes em &ldquo;Cadeiras e Docentes&rdquo;.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {courseLecturers.map((docItem) => (
                  <div
                    key={docItem.name}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-slate-900 truncate">{docItem.name}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSenderRole('Docente');
                          setCustomSenderName(docItem.name);
                          if (docItem.subjects[0]) {
                            setSelectedChannel(docItem.subjects[0].slice(0, 120));
                          }
                        }}
                        title="Responder como este docente"
                        className="text-[10px] font-medium text-blue-900 hover:underline shrink-0 cursor-pointer"
                      >
                        Usar perfil
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500">{docItem.category}</p>
                    <p className="text-[11px] text-slate-600 mt-1 truncate">
                      {docItem.subjects.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Área Principal do Chat & SMS */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[640px] overflow-hidden">
          {/* Cabeçalho da Sala + Filtros */}
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-900 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  {profile.courseName}
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                A publicar no canal: <strong className="text-slate-700"># {selectedChannel}</strong>
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChannelFilter('all')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  channelFilter === 'all' ? 'bg-blue-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({messages.length})
              </button>
              <button
                type="button"
                onClick={() => setChannelFilter('selected')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  channelFilter === 'selected'
                    ? 'bg-blue-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Canal Actual
              </button>
              <button
                type="button"
                onClick={() => setChannelFilter('sms')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  channelFilter === 'sms'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                SMS ({smsCount})
              </button>
            </div>
          </div>

          {/* Lista de Mensagens */}
          <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/40">
            {loadingRoom ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                A carregar mensagens do curso...
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-300" />
                <p className="text-sm font-medium text-slate-700">
                  Ainda não existem mensagens ou SMS neste filtro.
                </p>
                <p className="text-xs text-slate-500 max-w-md">
                  Envie uma mensagem ou aviso SMS abaixo para interagir com os colegas do mesmo curso e com os docentes das suas cadeiras.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const isMine = msg.uid === user.uid;
                const isLecturer = msg.senderRole === 'Docente' || msg.senderRole === 'Diretor de Curso';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] sm:max-w-[75%] rounded-xl px-4 py-3 border text-xs shadow-2xs ${
                        msg.isSmsAlert
                          ? 'bg-amber-50 border-amber-300 text-slate-900'
                          : isMine
                            ? 'bg-blue-900 text-white border-blue-900'
                            : isLecturer
                              ? 'bg-emerald-50 border-emerald-200 text-slate-900'
                              : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">
                            {msg.senderName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              msg.isSmsAlert
                                ? 'bg-amber-200 text-amber-900'
                                : isMine
                                  ? 'bg-blue-800 text-blue-100'
                                  : isLecturer
                                    ? 'bg-emerald-200 text-emerald-900'
                                    : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {msg.senderRole}
                          </span>
                          {msg.isSmsAlert && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-semibold">
                              <BellRing className="w-2.5 h-2.5" />
                              SMS
                            </span>
                          )}
                          <span
                            className={`text-[10px] ${
                              isMine && !msg.isSmsAlert ? 'text-blue-200' : 'text-slate-500'
                            }`}
                          >
                            · #{msg.channel}
                          </span>
                        </div>

                        {isMine && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMessage(msg.id)}
                            title="Apagar mensagem"
                            className={`p-1 rounded hover:opacity-80 cursor-pointer ${
                              msg.isSmsAlert
                                ? 'text-amber-800'
                                : 'text-blue-200 hover:text-white'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <p className="whitespace-pre-wrap leading-relaxed text-[13px]">
                        {msg.text}
                      </p>

                      <div
                        className={`mt-1.5 flex items-center justify-between gap-3 text-[10px] font-mono ${
                          isMine && !msg.isSmsAlert ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        <span>{msg.senderCode}</span>
                        <span>{formatMessageTime(msg.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Barra de Identidade e Compositor */}
          <form
            onSubmit={handleSendMessage}
            className="p-4 border-t border-slate-200 bg-white space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Enviar como:</span>
              </span>
              {(['Estudante', 'Docente', 'Diretor de Curso'] as CourseChatRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSenderRole(role)}
                  className={`px-2.5 py-1 rounded-md font-medium border cursor-pointer ${
                    senderRole === role
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {role}
                </button>
              ))}

              {senderRole !== 'Estudante' && (
                <input
                  type="text"
                  value={customSenderName}
                  onChange={(e) => setCustomSenderName(e.target.value)}
                  placeholder={
                    senderRole === 'Diretor de Curso'
                      ? 'Nome do Diretor do Curso...'
                      : 'Nome do Docente...'
                  }
                  className="flex-1 min-w-[180px] px-2.5 py-1 text-xs border border-slate-200 rounded-md"
                />
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                maxLength={1500}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={`Escreva uma mensagem ou SMS para ${profile.courseName} (#${selectedChannel})...`}
                className="flex-1 px-3.5 py-2 text-sm border border-slate-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
              />
              <button
                type="submit"
                disabled={sending || !messageText.trim()}
                className="px-4 py-2 bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'A enviar...' : isSmsAlert ? 'Enviar SMS' : 'Enviar'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isSmsAlert}
                  onChange={(e) => setIsSmsAlert(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span className={isSmsAlert ? 'font-semibold text-amber-800' : ''}>
                  Marcar como SMS / Aviso Rápido Prioritário
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSmsAlert(true);
                    setMessageText('Aviso: As notas de frequência já se encontram disponíveis para consulta.');
                  }}
                  className="text-blue-900 hover:underline cursor-pointer"
                >
                  + SMS Notas
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsSmsAlert(true);
                    setMessageText('Aviso: Confirmação da data e sala do próximo exame no calendário do curso.');
                  }}
                  className="text-blue-900 hover:underline cursor-pointer"
                >
                  + SMS Exame
                </button>
                <span className="font-mono text-slate-400 ml-2">
                  {messageText.length}/1500
                </span>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
