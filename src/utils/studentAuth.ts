/**
 * Student Credentials and Authentication Helper
 * Supports SHA-256 password hashing via standard Web Crypto API
 * and device-level student credentials cache.
 */

export interface StudentCredentialRecord {
  studentNumber: string;
  passwordHash: string;
  fullName: string;
  email: string;
  phone?: string;
  idDocumentNumber?: string;
  uid: string;
  courseName: string;
  universityAcronym: string;
  lastLoginAt: string;
}

const REGISTRY_STORAGE_KEY = 'academic_students_registry_v1';
const SESSION_CONFIRMED_KEY = 'academic_session_confirmed_v1';
const LAST_STUDENT_CODE_KEY = 'academic_last_student_code_v1';

/**
 * Normalizes a student code by removing spaces, dots, hyphens, and slashes for tolerant lookup.
 */
export function normalizeCompactCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Normalizes an identifier for deterministic cross-device lookup tokens.
 */
export function normalizeLookupIdentifier(identifier: string): string {
  const trimmed = identifier.trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    return `email:${trimmed.toLowerCase()}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  const hasLetters = /[a-zA-Z]/.test(trimmed);
  if (!hasLetters && digits.length >= 9 && (trimmed.startsWith('+') || digits.startsWith('258') || digits.startsWith('8'))) {
    return `phone:${digits.slice(-9)}`;
  }
  const compact = normalizeCompactCode(trimmed);
  return compact ? `code:${compact}` : '';
}

/**
 * Computes a SHA-256 hex token from an identifier + password for non-enumerable Firestore lookup.
 */
export async function computeAuthLookupToken(normalizedIdentifier: string, password: string): Promise<string> {
  const rawInput = `SIGPA_AUTH_INDEX_V1|${normalizedIdentifier}|${password}`;
  const encoded = new TextEncoder().encode(rawInput);
  const buffer = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = Array.from(new Uint8Array(buffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Computes all candidate lookup keys (code, email, phone, BI) for a student profile.
 */
export function buildStudentLookupIdentifiers(profile: {
  studentNumber?: string;
  email?: string;
  phone?: string;
  idDocumentNumber?: string;
}): string[] {
  const keys = new Set<string>();
  const compactCode = normalizeCompactCode(profile.studentNumber || '');
  if (compactCode.length >= 2) keys.add(`code:${compactCode}`);

  const cleanEmail = (profile.email || '').trim().toLowerCase();
  if (cleanEmail.includes('@') && cleanEmail.length >= 5) keys.add(`email:${cleanEmail}`);

  const phoneDigits = (profile.phone || '').replace(/\D/g, '');
  if (phoneDigits.length >= 9) keys.add(`phone:${phoneDigits.slice(-9)}`);
  else if (phoneDigits.length >= 6) keys.add(`phone:${phoneDigits}`);

  const compactDoc = normalizeCompactCode(profile.idDocumentNumber || '');
  if (compactDoc.length >= 5 && compactDoc !== 'AACTUALIZARNOPERFIL') {
    keys.add(`doc:${compactDoc}`);
  }
  return Array.from(keys);
}

/**
 * Computes candidate lookup keys from a user-typed login identifier.
 */
export function buildQueryLookupIdentifiers(identifier: string): string[] {
  const trimmed = identifier.trim();
  if (!trimmed) return [];
  const keys = new Set<string>();
  if (trimmed.includes('@')) {
    keys.add(`email:${trimmed.toLowerCase()}`);
    return Array.from(keys);
  }
  const compact = normalizeCompactCode(trimmed);
  if (compact.length >= 2) keys.add(`code:${compact}`);
  if (compact.length >= 5) keys.add(`doc:${compact}`);
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 9) keys.add(`phone:${digits.slice(-9)}`);
  else if (digits.length >= 6) keys.add(`phone:${digits}`);
  return Array.from(keys);
}

/**
 * Generates a SHA-256 hash from a student code and raw password.
 */
export async function hashPassword(studentNumber: string, password: string): Promise<string> {
  const normalizedCode = studentNumber.trim().toUpperCase();
  const rawInput = `${normalizedCode}:${password}`;
  const encoded = new TextEncoder().encode(rawInput);
  const buffer = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = Array.from(new Uint8Array(buffer));
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Compares a plain password against the stored hash (handles exact and compact student code formatting).
 */
export async function verifyPassword(
  studentNumber: string,
  plainPassword: string,
  expectedHash: string
): Promise<boolean> {
  if (!plainPassword || !expectedHash) return false;
  const computed = await hashPassword(studentNumber, plainPassword);
  if (computed === expectedHash) return true;
  const compact = normalizeCompactCode(studentNumber);
  if (compact && compact !== studentNumber.trim().toUpperCase()) {
    const compactComputed = await hashPassword(compact, plainPassword);
    if (compactComputed === expectedHash) return true;
  }
  return false;
}

/**
 * Saves or merges a student credential record in local storage without erasing existing fields.
 */
export function saveStudentCredential(record: StudentCredentialRecord): void {
  try {
    const registry = listRegisteredStudents();
    const normalized = record.studentNumber.trim().toUpperCase();
    const compact = normalizeCompactCode(normalized);
    const existing = registry.find(
      (r) =>
        r.studentNumber.trim().toUpperCase() === normalized ||
        (compact.length >= 4 && normalizeCompactCode(r.studentNumber || '') === compact)
    );
    const merged: StudentCredentialRecord = {
      studentNumber: normalized,
      passwordHash: record.passwordHash || existing?.passwordHash || '',
      fullName: record.fullName || existing?.fullName || '',
      email: record.email || existing?.email || '',
      phone: record.phone || existing?.phone || '',
      idDocumentNumber: record.idDocumentNumber || existing?.idDocumentNumber || '',
      uid: record.uid || existing?.uid || '',
      courseName: record.courseName || existing?.courseName || '',
      universityAcronym: record.universityAcronym || existing?.universityAcronym || '',
      lastLoginAt: record.lastLoginAt || new Date().toISOString(),
    };
    const updated = [
      ...registry.filter(
        (r) =>
          r.studentNumber.trim().toUpperCase() !== normalized &&
          !(compact.length >= 4 && normalizeCompactCode(r.studentNumber || '') === compact)
      ),
      merged,
    ];
    localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(updated));
    setLastUsedStudentNumber(normalized);
  } catch (e) {
    console.warn('Unable to persist student credentials to localStorage:', e);
  }
}

/**
 * Retrieves a student credential record by student code (exact or compact).
 */
export function getStudentCredential(studentNumber: string): StudentCredentialRecord | null {
  try {
    const registry = listRegisteredStudents();
    const normalized = studentNumber.trim().toUpperCase();
    const compact = normalizeCompactCode(studentNumber);
    return (
      registry.find((r) => r.studentNumber.trim().toUpperCase() === normalized) ||
      (compact
        ? registry.find((r) => normalizeCompactCode(r.studentNumber || '') === compact)
        : undefined) ||
      null
    );
  } catch {
    return null;
  }
}

/**
 * Finds a student credential record by Student Code, Email, Phone number, or ID Document (BI/Passaporte).
 */
export function findStudentCredentialByIdentifier(
  identifier: string
): StudentCredentialRecord | null {
  const norm = identifier.trim().toLowerCase();
  if (!norm) return null;
  const compact = normalizeCompactCode(identifier);
  const digitsOnly = norm.replace(/\D/g, '');
  const last9 = digitsOnly.length >= 9 ? digitsOnly.slice(-9) : '';
  const registry = listRegisteredStudents();

  return (
    registry.find((r) => {
      const rNum = (r.studentNumber || '').trim().toLowerCase();
      const rCompact = normalizeCompactCode(r.studentNumber || '');
      const rEmail = (r.email || '').trim().toLowerCase();
      const rPhoneDigits = (r.phone || '').replace(/\D/g, '');
      const rPhoneLast9 = rPhoneDigits.length >= 9 ? rPhoneDigits.slice(-9) : '';
      const rDoc = (r.idDocumentNumber || '').trim().toLowerCase();
      const rDocCompact = normalizeCompactCode(r.idDocumentNumber || '');

      if (rNum && rNum === norm) return true;
      if (compact && compact.length >= 4 && rCompact === compact) return true;
      if (rEmail && rEmail === norm) return true;
      if (rDoc && rDoc === norm) return true;
      if (compact && compact.length >= 5 && rDocCompact && rDocCompact === compact) return true;
      if (digitsOnly.length >= 6 && rPhoneDigits) {
        if (rPhoneDigits.includes(digitsOnly) || digitsOnly.includes(rPhoneDigits)) return true;
        if (last9 && rPhoneLast9 && last9 === rPhoneLast9) return true;
      }
      return false;
    }) || null
  );
}

/**
 * Lists all registered students on this device.
 */
export function listRegisteredStudents(): StudentCredentialRecord[] {
  try {
    const raw = localStorage.getItem(REGISTRY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Removes a student credential from this device.
 */
export function removeStudentCredential(studentNumber: string): void {
  try {
    const registry = listRegisteredStudents();
    const normalized = studentNumber.trim().toUpperCase();
    const filtered = registry.filter((r) => r.studentNumber.trim().toUpperCase() !== normalized);
    localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
}

/**
 * Removes only the matching student credentials from this device registry.
 */
export function removeStudentCredentialsMatching(
  targets: Array<{ uid?: string; studentNumber?: string; email?: string }>
): number {
  if (targets.length === 0) return 0;
  try {
    const uidSet = new Set(targets.map((t) => (t.uid || '').trim()).filter(Boolean));
    const codeSet = new Set(
      targets.map((t) => normalizeCompactCode(t.studentNumber || '')).filter(Boolean)
    );
    const emailSet = new Set(
      targets.map((t) => (t.email || '').trim().toLowerCase()).filter(Boolean)
    );

    const registry = listRegisteredStudents();
    const kept: StudentCredentialRecord[] = [];
    let removed = 0;

    for (const r of registry) {
      const rUid = (r.uid || '').trim();
      const rCode = normalizeCompactCode(r.studentNumber || '');
      const rEmail = (r.email || '').trim().toLowerCase();
      const match =
        (rUid && uidSet.has(rUid)) ||
        (rCode && codeSet.has(rCode)) ||
        (rEmail && emailSet.has(rEmail));
      if (match) {
        removed += 1;
      } else {
        kept.push(r);
      }
    }

    if (removed > 0) {
      localStorage.setItem(REGISTRY_STORAGE_KEY, JSON.stringify(kept));
    }

    const lastCode = localStorage.getItem(LAST_STUDENT_CODE_KEY);
    if (lastCode && codeSet.has(normalizeCompactCode(lastCode))) {
      localStorage.removeItem(LAST_STUDENT_CODE_KEY);
      removed += 1;
    }

    return removed;
  } catch {
    return 0;
  }
}

/**
 * Clears all student credential records and session flags from this device.
 * Does NOT affect administrator, director, lecturer, or institutional records.
 */
export function clearAllStudentCredentials(): number {
  let cleared = 0;
  try {
    const registryCount = listRegisteredStudents().length;
    if (localStorage.getItem(REGISTRY_STORAGE_KEY) !== null) {
      localStorage.removeItem(REGISTRY_STORAGE_KEY);
      cleared += Math.max(registryCount, 1);
    }
    if (localStorage.getItem(LAST_STUDENT_CODE_KEY) !== null) {
      localStorage.removeItem(LAST_STUDENT_CODE_KEY);
      cleared += 1;
    }
    if (sessionStorage.getItem(SESSION_CONFIRMED_KEY) !== null) {
      sessionStorage.removeItem(SESSION_CONFIRMED_KEY);
      cleared += 1;
    }
  } catch {
    // ignore
  }
  return cleared;
}

/**
 * Tracks if credentials have been verified for the current active tab session.
 */
export function setActiveSessionConfirmed(confirmed: boolean): void {
  try {
    if (confirmed) {
      sessionStorage.setItem(SESSION_CONFIRMED_KEY, 'true');
    } else {
      sessionStorage.removeItem(SESSION_CONFIRMED_KEY);
    }
  } catch {
    // ignore
  }
}

export function isActiveSessionConfirmed(): boolean {
  try {
    return sessionStorage.getItem(SESSION_CONFIRMED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getLastUsedStudentNumber(): string | null {
  try {
    return localStorage.getItem(LAST_STUDENT_CODE_KEY);
  } catch {
    return null;
  }
}

export function setLastUsedStudentNumber(code: string): void {
  try {
    localStorage.setItem(LAST_STUDENT_CODE_KEY, code.trim().toUpperCase());
  } catch {
    // ignore
  }
}

/**
 * Translates Firebase Auth technical error codes into clear, user-friendly Portuguese messages.
 */
export function formatAuthError(err: unknown): string {
  if (!err) return 'Ocorreu um erro na autenticação.';
  const code = (err as { code?: string })?.code || '';
  const message = (err as Error)?.message || String(err);

  if (code === 'auth/popup-closed-by-user' || message.includes('popup-closed-by-user')) {
    return 'A janela de autenticação Google foi fechada antes de concluir o processo. Pode criar conta ou entrar directamente com o seu Código de Estudante e Senha.';
  }
  if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
    return 'O seu navegador bloqueou a janela pop-up do Google. Autorize janelas pop-up para este site ou utilize "Criar Conta" / Código de Estudante e Senha.';
  }
  if (code === 'auth/cancelled-popup-request' || message.includes('cancelled-popup-request')) {
    return 'O pedido de autenticação foi reiniciado. Por favor, tente novamente.';
  }
  if (code === 'auth/network-request-failed' || message.includes('network-request-failed')) {
    return 'Falha de comunicação com o servidor de autenticação. Verifique a ligação à internet.';
  }
  if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `A autenticação Google está temporariamente indisponível para este domínio (${host || 'preview'}). Utilize o formulário "Criar Conta" abaixo ou entre directamente com o seu Código de Estudante e Senha.`;
  }
  if (code === 'auth/email-already-in-use' || message.includes('email-already-in-use')) {
    return 'Este endereço de e-mail já está registado. Utilize outro e-mail ou inicie sessão com as suas credenciais.';
  }
  if (code === 'auth/invalid-email' || message.includes('invalid-email')) {
    return 'O endereço de e-mail introduzido não é válido.';
  }
  if (code === 'auth/weak-password' || message.includes('weak-password')) {
    return 'A senha deve ter no mínimo 6 caracteres.';
  }
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/user-not-found' ||
    message.includes('invalid-credential')
  ) {
    return 'Credenciais inválidas. Verifique o Código de Estudante, E-mail e Senha introduzidos.';
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return 'O provedor de autenticação seleccionado não está activado no projecto Firebase.';
  }
  if (code === 'auth/too-many-requests' || message.includes('too-many-requests')) {
    return 'Demasiadas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (code === 'auth/user-disabled' || message.includes('user-disabled')) {
    return 'Esta conta de utilizador encontra-se desactivada. Contacte a secretaria académica.';
  }

  // Strip generic "Firebase: Error (auth/...)" wrapper if present
  return message
    .replace(/^Firebase:\s*Error\s*\(auth\/(.*?)\)\.?$/i, 'Erro de autenticação ($1). Tente novamente.')
    .replace(/^Firebase:\s*Error\s*\((.*?)\)\.?$/i, '$1');
}

