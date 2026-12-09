// Guarda el estado y los PDF originales en IndexedDB, dentro del navegador. Nada sale del dispositivo
// salvo lo que el usuario envíe a su propio proveedor de IA. Si IndexedDB no está disponible (modo
// privado de algunos navegadores), se trabaja en memoria y se avisa a quien llama.
import { emptyState, normalizeState } from './schema.js';

export { emptyState, migrate, validateImport, exportable, uid } from './schema.js';

const DB_NAME = 'studyflow';
const DB_VERSION = 2;
const STATE = 'estado';
const FILES = 'archivos';
const KEY = 'principal';

let memoryState = null;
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
  }).catch(err => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

function request(store, mode, fn) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transacción cancelada'));
  }));
}

export async function loadState() {
  try {
    const value = await request(STATE, 'readonly', s => s.get(KEY));
    return value ? normalizeState(value) : emptyState();
  } catch {
    return memoryState || emptyState();
  }
}

// Devuelve false si no se pudo guardar de forma permanente.
export async function saveState(state) {
  try {
    await request(STATE, 'readwrite', s => s.put(state, KEY));
    return true;
  } catch {
    memoryState = state;
    return false;
  }
}

export async function saveFile(id, blob) {
  try {
    await request(FILES, 'readwrite', s => s.put(blob, id));
  } catch {
    memoryFiles.set(id, blob);
  }
}

export async function getFile(id) {
  try {
    return (await request(FILES, 'readonly', s => s.get(id))) || memoryFiles.get(id) || null;
  } catch {
    return memoryFiles.get(id) || null;
  }
}

export async function deleteFile(id) {
  memoryFiles.delete(id);
  try {
    await request(FILES, 'readwrite', s => s.delete(id));
  } catch {
    // En memoria ya se ha borrado.
  }
}

export async function deleteFiles(ids) {
  for (const id of ids) await deleteFile(id);
}
