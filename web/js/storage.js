// Guarda todo el estado en IndexedDB, dentro del navegador. Nada sale del dispositivo.
const DB_NAME = 'studyflow';
const STORE = 'estado';
const KEY = 'principal';

let memoryFallback = null;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB no disponible'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function emptyState() {
  return { version: 1, materias: [], ajustes: { ollamaUrl: 'http://localhost:11434', ollamaModelo: '' } };
}

export async function loadState() {
  try {
    const db = await openDb();
    const value = await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return value ? { ...emptyState(), ...value } : emptyState();
  } catch {
    return memoryFallback || emptyState();
  }
}

export async function saveState(state) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(state, KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    memoryFallback = state;
    return false;
  }
}

export function validateImport(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.materias)) {
    throw new Error('El archivo no es una copia de StudyFlow.');
  }
  for (const m of data.materias) {
    if (typeof m.nombre !== 'string' || !Array.isArray(m.temas)) throw new Error('Hay una asignatura con un formato incorrecto.');
  }
  return { ...emptyState(), ...data };
}

export const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);
