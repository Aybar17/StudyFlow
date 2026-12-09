// Utilidades para construir HTML a partir de datos: todo texto que no sea Markdown ya saneado pasa por esc().

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ENTITIES[c]);

export const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

export const escapeRegExp = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function fecha(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function kb(bytes) {
  const n = Number(bytes) || 0;
  return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function percent(part, total) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export const wordCount = s => String(s ?? '').split(/\s+/).filter(Boolean).length;

// Atributo data-* a partir de un objeto: {m: 'a', t: 'b'} -> data-m="a" data-t="b".
export function dataAttrs(obj) {
  return Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `data-${k}="${esc(v)}"`)
    .join(' ');
}
