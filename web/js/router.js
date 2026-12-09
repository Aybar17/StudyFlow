// Rutas de la app (hash): #/, #/ajustes, #/buscar?q=…, #/practica, #/m/<id>, #/m/<id>/t/<id>/<pestaña>.

export function parseRoute(hash) {
  const [path, query] = String(hash || '').replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean).map(p => {
    try { return decodeURIComponent(p); } catch { return p; }
  });
  const params = new URLSearchParams(query || '');
  if (parts[0] === 'ajustes') return { name: 'ajustes' };
  if (parts[0] === 'buscar') return { name: 'buscar', q: params.get('q') || '' };
  if (parts[0] === 'practica') return { name: 'practica' };
  if (parts[0] === 'm' && parts[1]) {
    if (parts[2] === 't' && parts[3]) return { name: 'tema', materiaId: parts[1], temaId: parts[3], tab: parts[4] || 'docs' };
    return { name: 'materia', materiaId: parts[1] };
  }
  return { name: 'home' };
}

export const navKey = route => (route.name === 'ajustes' ? 'ajustes' : '');

export const hrefs = {
  home: () => '#/',
  materia: m => `#/m/${encodeURIComponent(m.id)}`,
  tema: (m, t, tab = '') => `#/m/${encodeURIComponent(m.id)}/t/${encodeURIComponent(t.id)}${tab ? `/${tab}` : ''}`,
  buscar: q => `#/buscar?q=${encodeURIComponent(q)}`,
  practica: () => '#/practica',
};
