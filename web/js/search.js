// Búsqueda en todos los apuntes, sin distinguir mayúsculas ni tildes.
import { splitSentences } from './core.js';
import { esc, fold } from './html.js';

export const MIN_QUERY = 2;

export function searchNotes(materias, query, { perDocument = 3 } = {}) {
  const term = String(query ?? '').trim();
  if (term.length < MIN_QUERY) return [];
  const needle = fold(term);
  const results = [];
  for (const m of materias) {
    for (const t of m.temas) {
      for (const d of t.documentos) {
        const sentences = splitSentences(d.texto).filter(s => fold(s).includes(needle)).slice(0, perDocument);
        if (sentences.length) results.push({ m, t, d, sentences });
      }
    }
  }
  return results;
}

// Marca las apariciones sobre el texto original (no sobre el ya escapado) para no partir entidades HTML.
// Plegar tildes no cambia la longitud de cada letra suelta en español, pero se recorre carácter a
// carácter para respetar los índices aunque haya letras que se descompongan en varias.
export function highlight(sentence, query) {
  const source = String(sentence ?? '');
  const needle = fold(String(query ?? '').trim());
  if (!needle) return esc(source);
  const chars = [...source];
  const folded = chars.map(c => fold(c));
  const joined = folded.join('');
  // posición en «joined» -> índice del carácter original
  const owner = [];
  folded.forEach((f, i) => { for (let k = 0; k < f.length; k++) owner.push(i); });
  let out = '';
  let cursor = 0;
  let from = 0;
  while (from <= joined.length - needle.length) {
    const at = joined.indexOf(needle, from);
    if (at < 0) break;
    const start = owner[at];
    const end = owner[at + needle.length - 1] + 1;
    out += esc(chars.slice(cursor, start).join('')) + `<mark>${esc(chars.slice(start, end).join(''))}</mark>`;
    cursor = end;
    from = at + needle.length;
  }
  return out + esc(chars.slice(cursor).join(''));
}
