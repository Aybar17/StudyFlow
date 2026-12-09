// Reglas de StudyFlow sin DOM ni almacenamiento: crear asignaturas y temas, preparar sesiones de práctica
// y registrar sus resultados. Todo es determinista si se pasa la función de azar (rand).
import { SUBJECT_TYPES, makeQuestions, localShortQuestions, normalizeText, scoreLabel } from './core.js';
import { bankFor } from './bank.js';
import { localNotes } from './notes.js';
import { uid } from './schema.js';

export const ACTIVITY_LABELS = { test: 'Test', corta: 'Respuesta corta', codigo: 'Código', ejercicio: 'Ejercicio' };
export const SESSION_SIZE = 15;
export const REVIEW_SIZE = 12;
export const MAX_ACTIVITIES = 40;
export const MAX_FALLOS = 30;
export const MIN_PASTE_WORDS = 30;

const now = () => new Date().toISOString();

// ---------- consultas ----------
export const findMateria = (state, id) => state.materias.find(m => m.id === id) || null;
export const findTema = (materia, id) => materia?.temas.find(t => t.id === id) || null;
export const temaText = t => t.documentos.map(d => d.texto).join('\n\n');
export const materiaText = m => m.temas.map(temaText).join('\n\n');
export const materiaTipo = m => m.tipo || 'teoria';
export const typeName = tipo => SUBJECT_TYPES[tipo]?.nombre || 'Teoría';
export const mezclaDe = m => m.analisis?.mezcla || SUBJECT_TYPES[materiaTipo(m)].mezcla;
export const hasDocuments = m => m.temas.some(t => t.documentos.length > 0);
export const activityCount = m => m.temas.reduce((n, t) => n + t.actividades.length, 0);
export const documentCount = m => m.temas.reduce((n, t) => n + t.documentos.length, 0);

export function lastScore(t) {
  const last = t.intentos[t.intentos.length - 1];
  return last ? scoreLabel(last.aciertos, last.total) : 'Sin practicar';
}

// Reparto en porcentajes enteros que siempre suman 100.
export function mixShares(mezcla) {
  const entries = Object.entries(mezcla).filter(([, v]) => v > 0);
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return [];
  const shares = entries.map(([k, v]) => ({ tipo: k, exact: (v / total) * 100 }));
  shares.forEach(s => { s.pct = Math.floor(s.exact); });
  let rest = 100 - shares.reduce((a, s) => a + s.pct, 0);
  [...shares].sort((a, b) => (b.exact - b.pct) - (a.exact - a.pct)).forEach(s => { if (rest > 0) { s.pct++; rest--; } });
  return shares.map(({ tipo, pct }) => ({ tipo, pct }));
}

// ---------- creación ----------
export const newMateria = nombre => ({ id: uid(), nombre: nombre.trim(), tipo: null, analisis: null, instrucciones: '', temas: [] });

export const newTema = nombre => ({ id: uid(), nombre: nombre.trim(), documentos: [], intentos: [], fallos: [], flashcards: [], actividades: [], apuntes: null });

export function newDocument({ nombre, texto, paginas = 0, tamano = 0, archivo = null }) {
  const docId = uid();
  return {
    id: docId,
    nombre: String(nombre || 'Apuntes pegados').trim() || 'Apuntes pegados',
    texto: normalizeText(texto),
    paginas,
    tamano: tamano || String(texto).length,
    fecha: now(),
    archivo: archivo === true ? docId : archivo,
  };
}

export const fileIdsOfTema = t => t.documentos.map(d => d.archivo).filter(Boolean);
export const fileIdsOfMateria = m => m.temas.flatMap(fileIdsOfTema);

// ---------- generación sin IA ----------
export function localActivities(m, t, { seed = `${t.id}-${Date.now()}` } = {}) {
  const text = temaText(t);
  return [
    ...makeQuestions(text, { count: 8, seed }).map(q => ({ ...q, tipo: 'test', origen: 'local' })),
    ...localShortQuestions(text, { count: 3 }).map(q => ({ ...q, origen: 'local' })),
    ...bankFor(materiaTipo(m), 6),
  ];
}

export function applyLocalNotes(t) {
  const notes = localNotes(t.nombre, temaText(t));
  t.apuntes = { markdown: notes.markdown, origen: 'local', fecha: now() };
  t.flashcards = notes.flashcards;
  return t;
}

export function demoMaterias(demos) {
  return demos.map(demo => {
    const materia = { ...newMateria(demo.nombre), tipo: demo.tipo };
    for (const tema of demo.temas) {
      const t = newTema(tema.nombre);
      t.documentos.push({ ...newDocument({ nombre: tema.documento, texto: tema.texto }), texto: tema.texto });
      applyLocalNotes(t);
      t.actividades = localActivities(materia, t);
      materia.temas.push(t);
    }
    return materia;
  });
}

// ---------- fallos ----------
// Clave estable de una actividad fallada. Se mantiene el formato de versiones anteriores (enunciado recortado)
// para que los fallos ya guardados sigan funcionando.
export const failureKey = item => String(item.enunciado || '').replace(/[$\\]/g, '').slice(0, 140);

export const failedActivities = t => {
  const fails = new Set(t.fallos);
  return t.actividades.filter(a => fails.has(failureKey(a)));
};

// ---------- sesiones ----------
// Fisher–Yates: a diferencia de sort(() => Math.random() - 0.5), todas las permutaciones son igual de probables.
export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createSession({ materia, tema = null, items, titulo, rand = Math.random, shuffled = true }) {
  return {
    materiaId: materia.id,
    temaId: tema?.id || null,
    titulo,
    items: shuffled ? shuffle(items, rand) : [...items],
    index: 0,
    results: [],
    drafts: {},
    hints: {},
  };
}

// Repaso de última hora: primero lo que se falló, el resto mezclado.
export function reviewPool(m, { rand = Math.random, size = REVIEW_SIZE } = {}) {
  const failed = [];
  const rest = [];
  for (const t of m.temas) {
    const fails = new Set(t.fallos);
    for (const a of t.actividades) (fails.has(failureKey(a)) ? failed : rest).push({ ...a, _tema: t.id });
  }
  return [...shuffle(failed, rand), ...shuffle(rest, rand)].slice(0, size);
}

export function isItemDone(item, result) {
  if (!result) return false;
  if (item.tipo === 'test') return true;
  if (item.tipo === 'corta') return !result.autoevaluable || Boolean(result.decidido);
  return Boolean(result.final);
}

export function sessionScore(session) {
  return { aciertos: session.results.filter(r => r?.ok).length, total: session.items.length };
}

export function failedItems(session) {
  return session.items.filter((_, i) => !session.results[i]?.ok);
}

export function retryFailed(session) {
  return { ...session, items: failedItems(session), index: 0, results: [], drafts: {}, hints: {}, titulo: `${session.titulo} · fallos` };
}

// Guarda en cada tema el intento y actualiza su lista de fallos. Devuelve los temas tocados.
export function recordSession(state, session, { fecha = now() } = {}) {
  const m = findMateria(state, session.materiaId);
  if (!m) return [];
  const byTema = new Map();
  for (const [i, item] of session.items.entries()) {
    const t = findTema(m, item._tema || session.temaId);
    if (!t) continue;
    const r = session.results[i];
    const entry = byTema.get(t) || { aciertos: 0, total: 0 };
    entry.total++;
    if (r?.ok) entry.aciertos++;
    byTema.set(t, entry);
    const key = failureKey(item);
    if (r?.ok) t.fallos = t.fallos.filter(f => f !== key);
    else if (r && !t.fallos.includes(key)) t.fallos.push(key);
    t.fallos = t.fallos.slice(-MAX_FALLOS);
  }
  for (const [t, e] of byTema) t.intentos.push({ fecha, ...e });
  return [...byTema.keys()];
}

export function mergeActivities(nuevas, anteriores, { append }) {
  return append ? [...nuevas, ...anteriores].slice(0, MAX_ACTIVITIES) : nuevas;
}
