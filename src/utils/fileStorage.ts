const DB_NAME = 'percurso_academico_docs_v1';
const STORE_NAME = 'proof_files';

export interface StoredProofBlob {
  key: string;
  fileName: string;
  fileType: string;
  dataUrl: string;
  savedAt: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProofBlobLocally(
  key: string,
  fileName: string,
  fileType: string,
  dataUrl: string
): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const payload: StoredProofBlob = {
      key,
      fileName,
      fileType,
      dataUrl,
      savedAt: new Date().toISOString(),
    };
    store.put(payload);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Não foi possível guardar pré-visualização local:', err);
  }
}

export async function saveArchivedFileLocally(
  key: string,
  fileName: string,
  fileType: string,
  dataUrl: string
): Promise<boolean> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    // Append-only: never overwrite an existing immutable archive entry
    const existing = await new Promise<StoredProofBlob | undefined>((resolve, reject) => {
      const getReq = store.get(key);
      getReq.onsuccess = () => resolve(getReq.result as StoredProofBlob | undefined);
      getReq.onerror = () => reject(getReq.error);
    });
    if (existing) return true;
    const payload: StoredProofBlob = {
      key,
      fileName,
      fileType,
      dataUrl,
      savedAt: new Date().toISOString(),
    };
    store.add(payload);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (err) {
    console.warn('Não foi possível arquivar o ficheiro localmente:', err);
    return false;
  }
}

export async function loadProofBlobLocally(key: string): Promise<StoredProofBlob | null> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    return await new Promise<StoredProofBlob | null>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as StoredProofBlob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export const loadArchivedFileLocally = loadProofBlobLocally;

export async function listArchivedFilesLocally(prefix?: string): Promise<StoredProofBlob[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    const all = await new Promise<StoredProofBlob[]>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as StoredProofBlob[]) || []);
      req.onerror = () => reject(req.error);
    });
    const filtered = prefix ? all.filter((item) => item.key.startsWith(prefix)) : all;
    return filtered.sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  } catch {
    return [];
  }
}

export async function clearAllProofBlobsLocally(): Promise<number> {
  try {
    const db = await openDB();
    const countTx = db.transaction(STORE_NAME, 'readonly');
    const countReq = countTx.objectStore(STORE_NAME).count();
    const count = await new Promise<number>((resolve) => {
      countReq.onsuccess = () => resolve(Number(countReq.result) || 0);
      countReq.onerror = () => resolve(0);
    });
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return count;
  } catch (err) {
    console.warn('Não foi possível limpar os ficheiros locais dos estudantes:', err);
    return 0;
  }
}

export async function clearProofBlobsByPrefixes(prefixes: string[]): Promise<number> {
  const validPrefixes = prefixes.filter((p) => Boolean(p));
  if (validPrefixes.length === 0) return 0;
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    let deleted = 0;
    for (const key of keys) {
      const keyStr = String(key);
      if (validPrefixes.some((prefix) => keyStr.startsWith(prefix))) {
        store.delete(key);
        deleted += 1;
      }
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return deleted;
  } catch (err) {
    console.warn('Não foi possível remover os comprovativos locais do estudante:', err);
    return 0;
  }
}

export function inferMimeFromFileName(fileName: string, fallback = 'application/pdf'): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.txt')) return 'text/plain';
  return fallback;
}

export function dataUrlToBlob(dataUrl: string, fallbackMime?: string): Blob | null {
  try {
    if (!dataUrl || !dataUrl.startsWith('data:')) return null;
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(5, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const isBase64 = header.includes(';base64');
    const mimeMatch = header.split(';')[0]?.trim();
    const mimeType =
      mimeMatch && mimeMatch !== 'application/octet-stream'
        ? mimeMatch
        : fallbackMime || 'application/octet-stream';

    if (isBase64) {
      const cleanBase64 = body.replace(/\s+/g, '');
      const binary = atob(cleanBase64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mimeType });
    }
    return new Blob([decodeURIComponent(body)], { type: mimeType });
  } catch (err) {
    console.warn('Falha ao converter data URL para Blob:', err);
    return null;
  }
}

export function dataUrlToBlobUrl(dataUrl: string, fallbackMime?: string): string | null {
  const blob = dataUrlToBlob(dataUrl, fallbackMime);
  if (!blob) return null;
  return URL.createObjectURL(blob);
}

export async function findProofDataUrl(params: {
  uid: string;
  semId: string;
  semesterNumber: number;
  kind: 'enrollment' | 'payment';
  fileName?: string;
  fileType?: string;
  referenceCode?: string;
  uploadedDocuments: Array<{
    category: string;
    localStorageKey: string;
    fileName: string;
    fileType: string;
    referenceCode: string;
    semesterNumber: number;
    uploadedAt: string;
  }>;
}): Promise<{ dataUrl: string; fileName: string; fileType: string } | null> {
  const { uid, semId, semesterNumber, kind, fileName, fileType, referenceCode, uploadedDocuments } =
    params;

  // 1. Direct proof key used by SemesterEnrollmentView
  const directKey = `${uid}_${semId}_${kind}`;
  const direct = await loadProofBlobLocally(directKey);
  if (direct?.dataUrl) {
    return {
      dataUrl: direct.dataUrl,
      fileName: direct.fileName || fileName || 'documento',
      fileType:
        direct.fileType && direct.fileType !== 'application/octet-stream'
          ? direct.fileType
          : fileType || inferMimeFromFileName(direct.fileName || fileName || ''),
    };
  }

  // 2. Legacy semester number key fallback
  const legacyKey = `${uid}_sem_${semesterNumber}_${kind}`;
  if (legacyKey !== directKey) {
    const legacy = await loadProofBlobLocally(legacyKey);
    if (legacy?.dataUrl) {
      return {
        dataUrl: legacy.dataUrl,
        fileName: legacy.fileName || fileName || 'documento',
        fileType:
          legacy.fileType && legacy.fileType !== 'application/octet-stream'
            ? legacy.fileType
            : fileType || inferMimeFromFileName(legacy.fileName || fileName || ''),
      };
    }
  }

  // 3. Search append-only uploadedDocuments archive (most recent matching entry first)
  const expectedCategory = kind === 'enrollment' ? 'enrollment_slip' : 'payment_proof';
  const candidates = uploadedDocuments
    .filter((rec) => rec.category === expectedCategory)
    .sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));

  const prioritized = [
    ...candidates.filter(
      (r) => referenceCode && r.referenceCode === referenceCode
    ),
    ...candidates.filter(
      (r) =>
        fileName &&
        r.fileName === fileName &&
        (r.semesterNumber === semesterNumber || r.semesterNumber === 0)
    ),
    ...candidates.filter((r) => fileName && r.fileName === fileName),
    ...candidates.filter((r) => r.semesterNumber === semesterNumber),
  ];

  const seenKeys = new Set<string>();
  for (const rec of prioritized) {
    if (!rec.localStorageKey || seenKeys.has(rec.localStorageKey)) continue;
    seenKeys.add(rec.localStorageKey);
    const archived = await loadArchivedFileLocally(rec.localStorageKey);
    if (archived?.dataUrl) {
      return {
        dataUrl: archived.dataUrl,
        fileName: archived.fileName || rec.fileName || fileName || 'documento',
        fileType:
          archived.fileType && archived.fileType !== 'application/octet-stream'
            ? archived.fileType
            : rec.fileType || inferMimeFromFileName(archived.fileName || rec.fileName || ''),
      };
    }
  }

  return null;
}

export function downloadStoredFile(dataUrl: string, fileName: string, fileType?: string): void {
  const safeName = fileName || 'documento';
  const blobUrl = dataUrl.startsWith('data:')
    ? dataUrlToBlobUrl(dataUrl, fileType || inferMimeFromFileName(safeName))
    : null;
  const link = document.createElement('a');
  link.href = blobUrl || dataUrl;
  link.download = safeName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (blobUrl) {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function shrinkCanvasDataUrl(img: HTMLImageElement, maxDim: number, fillWhite: boolean, maxBytes = 55000): string {
  const canvas = document.createElement('canvas');
  let dim = maxDim;
  for (let pass = 0; pass < 3; pass++) {
    const ratio = Math.min(dim / img.width, dim / img.height, 1);
    canvas.width = Math.max(1, Math.round(img.width * ratio));
    canvas.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (fillWhite) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (!fillWhite) {
      const pngData = canvas.toDataURL('image/png');
      if (pngData.length <= maxBytes) return pngData;
    }

    const jpgCanvas = document.createElement('canvas');
    jpgCanvas.width = canvas.width;
    jpgCanvas.height = canvas.height;
    const jctx = jpgCanvas.getContext('2d');
    if (jctx) {
      jctx.fillStyle = '#ffffff';
      jctx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
      jctx.drawImage(img, 0, 0, jpgCanvas.width, jpgCanvas.height);
      for (const quality of [0.8, 0.65, 0.5, 0.35]) {
        const jpgData = jpgCanvas.toDataURL('image/jpeg', quality);
        if (jpgData.length <= maxBytes) return jpgData;
      }
    }
    dim = Math.max(64, Math.round(dim * 0.65));
  }
  return '';
}

export function compressImageToAvatarDataUrl(file: File, maxSize = 180): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        resolve(shrinkCanvasDataUrl(img, maxSize, true, 55000));
      };
      img.onerror = () => reject(new Error('Falha ao processar imagem.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function compressImageToLogoDataUrl(file: File, maxSize = 220): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        resolve(shrinkCanvasDataUrl(img, maxSize, false, 55000));
      };
      img.onerror = () => reject(new Error('Falha ao processar o logotipo.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

