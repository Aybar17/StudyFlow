// Guarda el estado y los PDF originales en IndexedDB, dentro del navegador. Nada sale del dispositivo
// salvo lo que el usuario envíe a su propio proveedor de IA.
const DB_NAME = 'studyflow';
const DB_VERSION = 2;
const STATE = 'estado';
const FILES = 'archivos';
const KEY = 'principal';

let memoryFallback = null;
const memoryFiles = new Map();
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB no disponible'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STATE)) db.createObjectStore(STATE);
      if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export function emptyState() {
  return {
    version: 2,
    materias: [],
    ajustes: {
      proveedor: 'local',            // 'local' | 'gemini' | 'ollama'
      geminiClave: '',
      geminiModelo: '',
      ollamaUrl: 'http://localhost:11434',
      ollamaModelo: '',
    },
  };
}

// Convierte datos de la versión 1 (solo test) al formato actual.
export function migrate(data) {
  const base = emptyState();
  const state = { ...base, ...data, ajustes: { ...base.ajustes, ...(data?.ajustes || {}) } };
  if (data?.ajustes?.ollamaModelo && !data?.ajustes?.proveedor) state.ajustes.proveedor = 'ollama';
  for (const m of state.materias || []) {
    m.tipo ??= null;                 // se decide al analizar la asignatura
    m.analisis ??= null;
    m.instrucciones ??= '';
    for (const t of m.temas || []) {
      t.documentos ??= [];
      t.intentos ??= [];
      t.apuntes ??= null;
      t.flashcards ??= [];
      t.actividades ??= (t.preguntas || []).map(q => ({ tipo: 'test', ...q }));
      delete t.preguntas;
      t.fallos ??= [];
    }
  }
  state.version = 2;
  return state;
}

function tx(store, mode, fn) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const result = fn(t.objectStore(store));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  }));
}

export async function loadState() {
  try {
    const value = await openDb().then(db => new Promise((resolve, reject) => {
      const req = db.transaction(STATE).objectStore(STATE).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
    return value ? migrate(value) : emptyState();
  } catch {
    return memoryFallback || emptyState();
  }
}

export async function saveState(state) {
  try {
    await tx(STATE, 'readwrite', s => s.put(state, KEY));
    return true;
  } catch {
    memoryFallback = state;
    return false;
  }
}

export async function saveFile(id, blob) {
  try { await tx(FILES, 'readwrite', s => s.put(blob, id)); }
  catch { memoryFiles.set(id, blob); }
}

export async function getFile(id) {
  try {
    return await openDb().then(db => new Promise((resolve, reject) => {
      const req = db.transaction(FILES).objectStore(FILES).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    }));
  } catch {
    return memoryFiles.get(id) || null;
  }
}

export async function deleteFile(id) {
  try { await tx(FILES, 'readwrite', s => s.delete(id)); }
  catch { memoryFiles.delete(id); }
}

export function validateImport(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.materias)) {
    throw new Error('El archivo no es una copia de StudyFlow.');
  }
  for (const m of data.materias) {
    if (typeof m.nombre !== 'string' || !Array.isArray(m.temas)) throw new Error('Hay una asignatura con un formato incorrecto.');
  }
  const state = migrate(data);
  state.ajustes = emptyState().ajustes;   // nunca se importan claves de otra persona
  return state;
}

export function exportable(state) {
  return { ...state, ajustes: { ...state.ajustes, geminiClave: '' } };
}

export const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
