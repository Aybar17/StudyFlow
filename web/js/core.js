// Lógica de estudio de StudyFlow: sin dependencias, funciona en el navegador y en Node.

const STOPWORDS = new Set(`a al algo algunas algunos ante antes aquel aquella aquellas aquellos aqui así asi aun aunque bajo bien cada casi como con contra cual cuales cuando cuanto de del desde donde dos durante e el ella ellas ello ellos en entre era eran es esa esas ese eso esos esta estaba estado estan están estar este esto estos fue fueron gran ha haber habia había han hasta hay la las le les lo los mas más me mediante menos mi mismo mucho muy nada ni no nos nuestra nuestro o otra otras otro otros para pero poco por porque puede pueden puesto que quien se sea ser si sí sido siempre sin sino sobre son su sus también tambien tan tanto te tiene tienen todo todos tras tu un una unas uno unos usa usar uso ya cuya cuyo cuyas cuyos dicha dicho dichos dichas grande grandes pequeña pequeño tercera tercero primera primero segunda segundo mejor peor mayor menor alta alto baja bajo buena bueno nueva nuevo misma central importante posible general principal forma manera parte tipo tipos vez veces cosa cosas caso casos ejemplo ejemplos además ademas cual cuál otro primera primero segundo segunda permite permiten suele suelen hace hacen hacer debe deben puede pueden según segun mientras luego entonces así esto ésta éste ésas`.split(/\s+/));

export function normalizeText(text) {
  return String(text || '')
    .replace(/\r/g, '')
    .replace(/(\p{L})-\n(\p{L})/gu, '$1$2')       // palabras partidas al final de línea
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n\n')
    .replace(/([^\n.!?:;])\n(?!\n)/g, '$1 ')        // une líneas cortadas dentro de un párrafo
    .trim();
}

export function splitSentences(text) {
  const clean = normalizeText(text);
  const parts = clean
    .split(/(?<=[.!?])\s+(?=[¿¡"“(]?\p{Lu})|\n{2,}/u)
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return parts.filter(s => s.length >= 30 && s.length <= 450 && /\p{L}{3}/u.test(s));
}

const fold = w => w.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

export function tokenize(sentence) {
  return (sentence.match(/\p{L}[\p{L}\p{N}-]*/gu) || []);
}

function isContentWord(word) {
  const f = fold(word);
  return f.length >= 4 && !STOPWORDS.has(f) && !STOPWORDS.has(word.toLowerCase()) && !/^\d+$/.test(f);
}

// Conceptos clave: sustantivos y parejas de palabras frecuentes que no son de relleno.
const ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'del', 'al', 'su', 'sus', 'cada']);
const FEMININE = new Set(['la', 'las', 'una', 'unas']);
const MASCULINE = new Set(['el', 'los', 'un', 'unos', 'del', 'al']);
const VERB_LIKE = /(ar|er|ir|ando|iendo|mente|arse|erse|irse)$/;

export function keyTerms(text, limit = 12) {
  const sentences = splitSentences(text);
  const counts = new Map();   // forma plegada -> datos
  const add = (key, form, afterArticle) => {
    const entry = counts.get(key) || { count: 0, art: 0, fem: 0, masc: 0, forms: new Map(), words: key.split(' ').length };
    entry.count += 1;
    if (afterArticle) entry.art += 1;
    if (afterArticle === 'f') entry.fem += 1;
    if (afterArticle === 'm') entry.masc += 1;
    entry.forms.set(form, (entry.forms.get(form) || 0) + 1);
    counts.set(key, entry);
  };
  for (const s of sentences) {
    const words = tokenize(s);
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!isContentWord(w)) continue;
      const prev = i > 0 ? words[i - 1].toLowerCase() : '';
      const afterArticle = ARTICLES.has(prev) ? (FEMININE.has(prev) ? 'f' : (MASCULINE.has(prev) ? 'm' : true)) : false;
      const lower = i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w;
      add(fold(w), lower, afterArticle);
      const next = words[i + 1];
      if (next && isContentWord(next)) add(`${fold(w)} ${fold(next)}`, `${lower} ${next}`, afterArticle);
    }
  }
  const scored = [];
  for (const [key, e] of counts) {
    const head = key.split(' ')[0];
    if (VERB_LIKE.test(head) && e.art === 0) continue;
    if (e.words === 2 && (e.count < 2 || e.art === 0)) continue;
    if (e.words === 1 && e.art === 0) continue;          // casi siempre es un verbo o un adjetivo suelto
    const bestForm = [...e.forms.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const score = (e.count + e.art) * Math.log(3 + key.length) * (e.words === 2 ? 3 : 1);
    scored.push({ key, term: bestForm, count: e.count, score, words: e.words, gender: e.fem > e.masc ? 'f' : (e.masc > e.fem ? 'm' : '') });
  }
  scored.sort((a, b) => b.score - a.score);
  const stem = w => w.replace(/s$/, '').replace(/e$/, '');
  const chosen = [];
  for (const item of scored) {
    const parts = item.key.split(' ').map(stem);
    const overlaps = chosen.some(c => {
      const other = c.key.split(' ').map(stem);
      if (other.length === 2 && parts.length === 2) return other.join(' ') === parts.join(' ');
      return other.some(p => parts.includes(p));
    });
    if (overlaps) continue;
    chosen.push(item);
    if (chosen.length >= limit) break;
  }
  return chosen.map(({ term, count, gender }) => ({ term, count, gender }));
}

// Resumen extractivo: elige las frases que más conceptos clave concentran y las deja en su orden.
export function summarize(text, maxSentences) {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return [];
  const terms = keyTerms(text, 25);
  const weight = new Map(terms.map((t, i) => [fold(t.term), 25 - i]));
  const target = maxSentences || Math.min(8, Math.max(3, Math.round(sentences.length * 0.25)));
  const scored = sentences.map((s, index) => {
    const folded = fold(s);
    let score = 0;
    for (const [term, w] of weight) if (folded.includes(term)) score += w;
    score /= Math.sqrt(tokenize(s).length || 1);
    if (index === 0) score *= 1.25;
    if (/\b(es|son|se define|consiste|significa|permite)\b/i.test(s)) score *= 1.15;
    return { s, index, score };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, target)
    .sort((a, b) => a.index - b.index)
    .map(x => x.s);
}

function seededRandom(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6D2B79F5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Preguntas tipo test: frase del apunte con un concepto clave oculto y cuatro opciones.
export function makeQuestions(text, { count = 8, seed = 'studyflow' } = {}) {
  const sentences = splitSentences(text);
  const termInfo = keyTerms(text, 30);
  const terms = termInfo.map(t => t.term);
  const genderOf = new Map(termInfo.map(t => [t.term, t.gender]));
  const rand = seededRandom(seed);
  const used = new Set();
  const questions = [];
  for (const term of terms) {
    if (questions.length >= count) break;
    const re = new RegExp(`(^|[^\\p{L}])(${escapeRegExp(term)})(?=$|[^\\p{L}])`, 'iu');
    const candidates = sentences
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => !used.has(i) && re.test(s) && s.length <= 320);
    if (candidates.length === 0) continue;
    const { s, i } = candidates.sort((a, b) => a.s.length - b.s.length)[0];
    const globalRe = new RegExp(`(^|[^\\p{L}])(${escapeRegExp(term)})(?=$|[^\\p{L}])`, 'giu');
    const stem = s.replace(globalRe, (m, pre) => `${pre}_____`);
    if (!stem.includes('_____')) continue;
    const plural = /s$/i.test(term.split(' ')[0]);
    const pool = terms.filter(t => fold(t) !== fold(term) && !fold(s).includes(fold(t)));
    const sameNumber = pool.filter(t => /s$/i.test(t.split(' ')[0]) === plural);
    const g = genderOf.get(term);
    const sameGender = sameNumber.filter(t => !g || !genderOf.get(t) || genderOf.get(t) === g);
    const base = sameGender.length >= 3 ? sameGender : (sameNumber.length >= 3 ? sameNumber : pool);
    const distractors = shuffle(base, rand).slice(0, 3);
    if (distractors.length < 3) continue;
    const options = shuffle([term, ...distractors], rand);
    used.add(i);
    questions.push({
      id: `${seed}-${questions.length}`,
      enunciado: stem,
      opciones: options,
      correcta: options.indexOf(term),
      fuente: s,
    });
  }
  return questions;
}

export function scoreLabel(correct, total) {
  if (!total) return '—';
  return `${correct}/${total} (${Math.round((correct / total) * 100)} %)`;
}

// ---------- Tipo de asignatura ----------
// Pista rápida sin IA. La IA, si está configurada, hace un análisis más fino.
export function detectSubjectType(text) {
  const t = String(text || '');
  const lines = t.split('\n');
  const py = (t.match(/\b(def |print\(|input\(|elif |range\(|import |\.append\(|for \w+ in )/g) || []).length;
  const r = (t.match(/(<-|library\(|ggplot\(|data\.frame|c\(|summary\(|%>%|\|>)/g) || []).length;
  const mathSymbols = (t.match(/[=∫∑√≤≥≠∞∂λπ^]|\b(lim|det|sen|cos|log|ln)\b|\b\d+\s*[x×]\s*\d+\b/g) || []).length;
  const mathWords = (t.match(/\b(matriz|matrices|derivada|integral|l[ií]mite|vector|ecuaci[oó]n|determinante|autovalor|teorema|demostraci[oó]n|funci[oó]n)\w*/gi) || []).length;
  const words = Math.max(1, t.split(/\s+/).length);
  const codeLines = lines.filter(l => /^\s{2,}\S/.test(l) && /[()=:]/.test(l)).length;
  const scores = {
    'programacion-python': (py * 3 + codeLines) / words * 100,
    'programacion-r': (r * 3) / words * 100,
    matematicas: (mathSymbols + mathWords * 2) / words * 100,
  };
  const [best, value] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return value >= 1.2 ? best : 'teoria';
}

export const SUBJECT_TYPES = {
  'programacion-python': { nombre: 'Programación en Python', mezcla: { codigo: 60, test: 25, corta: 15 } },
  'programacion-r': { nombre: 'Programación en R', mezcla: { codigo: 55, test: 30, corta: 15 } },
  matematicas: { nombre: 'Matemáticas', mezcla: { ejercicio: 65, test: 20, corta: 15 } },
  teoria: { nombre: 'Teoría', mezcla: { test: 55, corta: 45 } },
};

// ---------- Flashcards inmediatas ----------
export function quickFlashcards(text, limit = 12) {
  const sentences = splitSentences(text);
  const terms = keyTerms(text, limit * 2);
  const cards = [];
  const used = new Set();
  for (const { term } of terms) {
    const re = new RegExp(`(^|[^\\p{L}])${escapeRegExp(term)}(?=$|[^\\p{L}])`, 'iu');
    const defVerb = new RegExp(`${escapeRegExp(fold(term))}\\s+(es|son|mide|miden|toma|toman|sirve|permite|consiste|representa|indica|muestra|describe|resume|se define|aparece|ocurre)\\b`);
    const candidates = sentences
      .map((s, i) => ({ s, i, pos: fold(s).indexOf(fold(term)) }))
      .filter(c => !used.has(c.i) && re.test(c.s))
      .map(c => ({ ...c, score: (defVerb.test(fold(c.s)) ? 100 : 0) - c.pos }))
      .sort((a, b) => b.score - a.score);
    const def = candidates[0]?.s;
    if (!def) continue;
    used.add(sentences.indexOf(def));
    cards.push({ frente: term.charAt(0).toUpperCase() + term.slice(1), dorso: def });
    if (cards.length >= limit) break;
  }
  return cards;
}

// ---------- Preguntas cortas sin IA ----------
export function localShortQuestions(text, { count = 4 } = {}) {
  return quickFlashcards(text, count * 2).slice(0, count).map((c, i) => ({
    id: `corta-${i}-${c.frente}`,
    tipo: 'corta',
    enunciado: `Explica con tus palabras: ${c.frente.toLowerCase()}.`,
    respuestaModelo: c.dorso,
    ideasClave: keyTerms(c.dorso, 5).map(t => t.term).filter(t => !fold(c.frente).split(' ').some(p => fold(t).includes(p))).slice(0, 4),
  }));
}

// Corrección aproximada sin IA: cuenta cuántas ideas clave aparecen, con tolerancia a plurales y tildes.
export function gradeShortLocal(answer, question) {
  const a = fold(answer || '');
  const ideas = question.ideasClave?.length ? question.ideasClave : keyTerms(question.respuestaModelo, 4).map(t => t.term);
  const stem = w => fold(w).replace(/(es|s)$/, '').slice(0, 7);
  const hits = ideas.filter(idea => idea.split(' ').every(w => a.includes(stem(w))));
  const ratio = ideas.length ? hits.length / ideas.length : 0;
  const words = (answer || '').trim().split(/\s+/).filter(Boolean).length;
  let nota = Math.round(ratio * 10);
  if (words < 4) nota = Math.min(nota, 3);
  return {
    nota,
    correcta: nota >= 5,
    comentario: hits.length
      ? `Mencionas ${hits.join(', ')}.${ideas.length > hits.length ? ` Te falta hablar de ${ideas.filter(i => !hits.includes(i)).join(', ')}.` : ''}`
      : 'No aparecen las ideas principales. Compara tu respuesta con la de los apuntes.',
    ideasPresentes: hits,
    autoevaluable: true,
  };
}
