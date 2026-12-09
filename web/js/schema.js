// Formato de los datos de StudyFlow. Todo lo que llega de fuera (IndexedDB de una versión anterior o una
// copia .json de otra persona) pasa por normalizeState: lo que no encaja se corrige o se descarta, de modo
// que las vistas solo reciben identificadores seguros, números de verdad y textos.
import { SUBJECT_TYPES } from './core.js';
import { sanitizeActivities } from './tasks.js';

export const STATE_VERSION = 3;
export const SAFE_ID = /^[\w-]{1,100}$/;
export const PROVIDERS = ['local', 'gemini', 'ollama'];
const ACTIVITY_KINDS = ['test', 'corta', 'codigo', 'ejercicio'];
const MAX_FALLOS = 30;

export const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export function defaultSettings() {
  return {
    proveedor: 'local',
    geminiClave: '',
    geminiModelo: '',
    geminiModelos: [],
    ollamaUrl: 'http://localhost:11434',
    ollamaModelo: '',
  };
}

export function emptyState() {
  return { version: STATE_VERSION, materias: [], ajustes: defaultSettings() };
}

const text = (v, max = Infinity) => (typeof v === 'string' ? v.slice(0, max) : '');
const line = (v, max = 300) => text(v, max).trim();
const textList = (v, max = Infinity) => (Array.isArray(v) ? v.map(x => line(x, 2000)).filter(Boolean).slice(0, max) : []);
const id = v => (typeof v === 'string' && SAFE_ID.test(v) ? v : uid());
const count = v => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
};
const isoDate = v => {
  const d = new Date(typeof v === 'string' || typeof v === 'number' ? v : NaN);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

function normalizeMix(mix) {
  if (!mix || typeof mix !== 'object') return null;
  const out = {};
  for (const k of ACTIVITY_KINDS) out[k] = count(mix[k]);
  return Object.values(out).some(v => v > 0) ? out : null;
}

function normalizeAnalysis(a) {
  if (!a || typeof a !== 'object') return null;
  const tipo = SUBJECT_TYPES[a.tipo] ? a.tipo : 'teoria';
  return {
    tipo,
    justificacion: line(a.justificacion, 600),
    mezcla: normalizeMix(a.mezcla) || { ...SUBJECT_TYPES[tipo].mezcla },
    consejos: textList(a.consejos, 5),
    fecha: isoDate(a.fecha),
  };
}

function normalizeDocument(d) {
  if (!d || typeof d !== 'object') return null;
  const contenido = text(d.texto);
  if (!contenido.trim()) return null;
  const docId = id(d.id);
  return {
    id: docId,
    nombre: line(d.nombre, 200) || 'Documento',
    texto: contenido,
    paginas: count(d.paginas),
    tamano: count(d.tamano),
    fecha: isoDate(d.fecha),
    archivo: typeof d.archivo === 'string' && SAFE_ID.test(d.archivo) ? d.archivo : null,
  };
}

function normalizeAttempt(i) {
  if (!i || typeof i !== 'object') return null;
  const total = count(i.total);
  if (!total) return null;
  return { fecha: isoDate(i.fecha), aciertos: Math.min(count(i.aciertos), total), total };
}

function normalizeNotes(n) {
  if (!n || typeof n !== 'object' || !text(n.markdown).trim()) return null;
  const notes = { markdown: text(n.markdown), origen: n.origen === 'ia' ? 'ia' : 'local', fecha: isoDate(n.fecha) };
  if (notes.origen === 'ia') notes.proveedor = line(n.proveedor, 120);
  return notes;
}

function normalizeCards(list) {
  return (Array.isArray(list) ? list : [])
    .map(c => ({ frente: line(c?.frente, 300), dorso: line(c?.dorso, 2000) }))
    .filter(c => c.frente && c.dorso)
    .slice(0, 60);
}

function normalizeTopic(t, lenguaje) {
  if (!t || typeof t !== 'object') return null;
  // Versión 1: solo había preguntas tipo test en «preguntas».
  const legacy = Array.isArray(t.preguntas) ? t.preguntas.map(q => ({ tipo: 'test', ...q })) : [];
  return {
    id: id(t.id),
    nombre: line(t.nombre, 200) || 'Tema',
    documentos: (Array.isArray(t.documentos) ? t.documentos : []).map(normalizeDocument).filter(Boolean),
    intentos: (Array.isArray(t.intentos) ? t.intentos : []).map(normalizeAttempt).filter(Boolean),
    fallos: textList(t.fallos).slice(-MAX_FALLOS),
    flashcards: normalizeCards(t.flashcards),
    actividades: sanitizeActivities(Array.isArray(t.actividades) ? t.actividades : legacy, lenguaje, { keepIds: true }),
    apuntes: normalizeNotes(t.apuntes),
  };
}

function normalizeSubject(m) {
  if (!m || typeof m !== 'object' || typeof m.nombre !== 'string' || !Array.isArray(m.temas)) return null;
  const tipo = SUBJECT_TYPES[m.tipo] ? m.tipo : null;
  const lenguaje = tipo === 'programacion-r' ? 'r' : 'python';
  return {
    id: id(m.id),
    nombre: line(m.nombre, 200) || 'Asignatura',
    tipo,
    analisis: normalizeAnalysis(m.analisis),
    instrucciones: line(m.instrucciones, 2000),
    temas: m.temas.map(t => normalizeTopic(t, lenguaje)).filter(Boolean),
  };
}

export function normalizeSettings(a) {
  const base = defaultSettings();
  if (!a || typeof a !== 'object') return base;
  let proveedor = PROVIDERS.includes(a.proveedor) ? a.proveedor : base.proveedor;
  if (!a.proveedor && a.ollamaModelo) proveedor = 'ollama';     // versión 1: solo existía Ollama
  return {
    proveedor,
    geminiClave: line(a.geminiClave, 200),
    geminiModelo: line(a.geminiModelo, 120),
    geminiModelos: textList(a.geminiModelos, 200),
    ollamaUrl: /^https?:\/\/[^\s]+$/i.test(line(a.ollamaUrl)) ? line(a.ollamaUrl) : base.ollamaUrl,
    ollamaModelo: line(a.ollamaModelo, 120),
  };
}

// Repara identificadores repetidos: dos asignaturas o temas con el mismo id romperían la navegación.
function dedupeIds(list) {
  const seen = new Set();
  for (const item of list) {
    while (seen.has(item.id)) item.id = uid();
    seen.add(item.id);
  }
  return list;
}

export function normalizeState(data, { keepSettings = true } = {}) {
  const materias = dedupeIds((Array.isArray(data?.materias) ? data.materias : []).map(normalizeSubject).filter(Boolean));
  for (const m of materias) dedupeIds(m.temas);
  return {
    version: STATE_VERSION,
    materias,
    ajustes: keepSettings ? normalizeSettings(data?.ajustes) : defaultSettings(),
  };
}

// Compatibilidad con el nombre anterior.
export const migrate = data => normalizeState(data);

// Copia de otra persona: se comprueba la forma general y nunca se importan sus ajustes ni su clave.
export function validateImport(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.materias)) {
    throw new Error('El archivo no es una copia de StudyFlow.');
  }
  for (const m of data.materias) {
    if (!m || typeof m.nombre !== 'string' || !Array.isArray(m.temas)) throw new Error('Hay una asignatura con un formato incorrecto.');
  }
  return normalizeState(data, { keepSettings: false });
}

// Lo que se descarga: todo salvo la clave de la IA. Los PDF no viajan; si la copia se restaura en el mismo
// navegador, la referencia «archivo» vuelve a encontrar el PDF guardado.
export function exportable(state) {
  return { ...state, ajustes: { ...state.ajustes, geminiClave: '' } };
}
