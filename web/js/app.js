import { keyTerms, summarize, makeQuestions, normalizeText, scoreLabel } from './core.js';
import { loadState, saveState, validateImport, emptyState, uid } from './storage.js';
import { DEMO } from './demo.js';
import { listModels, generateWithOllama } from './ollama.js';

const app = document.getElementById('app');
let state = emptyState();
let quiz = null;            // práctica en curso

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = iso => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

async function persist() { await saveState(state); }
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

const findMateria = id => state.materias.find(m => m.id === id);
const findTema = (m, id) => m?.temas.find(t => t.id === id);
const temaText = t => t.documentos.map(d => d.texto).join('\n\n');

function lastScore(t) {
  const last = t.intentos?.[t.intentos.length - 1];
  return last ? scoreLabel(last.aciertos, last.total) : 'Sin practicar';
}

// ---------- Vistas ----------
function viewHome() {
  if (!state.materias.length) {
    return `
      <section class="hero">
        <p class="kicker">Tus apuntes, convertidos en estudio activo</p>
        <h1>Sube tus PDF, saca un resumen y ponte a prueba.</h1>
        <p class="lead">StudyFlow organiza tus apuntes por asignatura y tema, extrae las ideas principales y genera preguntas tipo test para practicar. Todo se queda en tu navegador.</p>
        <div class="row">
          <button class="btn" data-action="demo">Probar con un ejemplo</button>
          <button class="btn ghost" data-action="new-materia">Crear mi primera asignatura</button>
        </div>
        <ol class="steps">
          <li><span>01</span>Crea una asignatura y sus temas.</li>
          <li><span>02</span>Sube tus PDF o pega el texto de tus apuntes.</li>
          <li><span>03</span>Genera el resumen y practica con el test.</li>
        </ol>
      </section>`;
  }
  return `
    <section>
      <div class="head">
        <div><p class="kicker">Inicio</p><h1>Tus asignaturas</h1></div>
        <button class="btn" data-action="new-materia">Nueva asignatura</button>
      </div>
      <div class="grid">
        ${state.materias.map(m => {
          const docs = m.temas.reduce((n, t) => n + t.documentos.length, 0);
          return `<a class="card" href="#/m/${m.id}">
            <h3>${esc(m.nombre)}</h3>
            <p class="meta">${m.temas.length} temas · ${docs} documentos</p>
          </a>`;
        }).join('')}
      </div>
    </section>`;
}

function viewMateria(m) {
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / ${esc(m.nombre)}</nav>
      <div class="head">
        <div><p class="kicker">Asignatura</p><h1>${esc(m.nombre)}</h1></div>
        <div class="row">
          <button class="btn" data-action="new-tema" data-m="${m.id}">Nuevo tema</button>
          <button class="btn ghost" data-action="rename-materia" data-m="${m.id}">Renombrar</button>
          <button class="btn ghost danger" data-action="delete-materia" data-m="${m.id}">Eliminar</button>
        </div>
      </div>
      ${m.temas.length ? `<div class="list">
        ${m.temas.map(t => `<a class="item" href="#/m/${m.id}/t/${t.id}">
          <div><h3>${esc(t.nombre)}</h3><p class="meta">${t.documentos.length} documentos · ${t.preguntas?.length || 0} preguntas</p></div>
          <span class="score">${esc(lastScore(t))}</span>
        </a>`).join('')}
      </div>` : `<div class="empty">Esta asignatura todavía no tiene temas. Crea el primero para subir tus apuntes.</div>`}
    </section>`;
}

function viewTema(m, t) {
  const hasText = t.documentos.length > 0;
  const terms = t.conceptos || [];
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / <a href="#/m/${m.id}">${esc(m.nombre)}</a> / ${esc(t.nombre)}</nav>
      <div class="head">
        <div><p class="kicker">Tema</p><h1>${esc(t.nombre)}</h1></div>
        <div class="row">
          <button class="btn ghost" data-action="rename-tema" data-m="${m.id}" data-t="${t.id}">Renombrar</button>
          <button class="btn ghost danger" data-action="delete-tema" data-m="${m.id}" data-t="${t.id}">Eliminar</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>01</span> Apuntes</h2>
          <div class="row">
            <label class="btn">Subir PDF<input type="file" accept="application/pdf,.pdf,.txt,.md" multiple hidden data-upload data-m="${m.id}" data-t="${t.id}"></label>
            <button class="btn ghost" data-action="paste" data-m="${m.id}" data-t="${t.id}">Pegar texto</button>
          </div>
        </div>
        ${hasText ? `<ul class="docs">${t.documentos.map(d => `<li>
            <div><strong>${esc(d.nombre)}</strong><span class="meta">${d.paginas ? `${d.paginas} págs. · ` : ''}${d.texto.split(/\s+/).length} palabras · ${fecha(d.fecha)}</span></div>
            <div class="row"><button class="link" data-action="view-doc" data-m="${m.id}" data-t="${t.id}" data-d="${d.id}">Ver texto</button>
            <button class="link danger" data-action="delete-doc" data-m="${m.id}" data-t="${t.id}" data-d="${d.id}">Quitar</button></div>
          </li>`).join('')}</ul>` : `<div class="empty drop" data-drop data-m="${m.id}" data-t="${t.id}">Arrastra aquí tus PDF o usa los botones de arriba.</div>`}
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>02</span> Resumen y conceptos</h2>
          <button class="btn" data-action="generate" data-m="${m.id}" data-t="${t.id}" ${hasText ? '' : 'disabled'}>${t.resumen?.length ? 'Volver a generar' : 'Generar material'}</button>
        </div>
        ${t.resumen?.length ? `
          ${terms.length ? `<div class="chips">${terms.map(c => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
          <ol class="summary">${t.resumen.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
          <p class="meta">Generado ${t.origen === 'ollama' ? 'con Ollama' : 'en tu navegador'} el ${fecha(t.generado)} · ${t.preguntas.length} preguntas preparadas</p>`
          : `<div class="empty">${hasText ? 'Pulsa «Generar material» para sacar el resumen y las preguntas.' : 'Primero añade algún apunte.'}</div>`}
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>03</span> Practicar</h2>
          <button class="btn" data-action="start-quiz" data-m="${m.id}" data-t="${t.id}" ${t.preguntas?.length ? '' : 'disabled'}>Empezar test</button>
        </div>
        ${t.intentos?.length ? `<div class="history">${t.intentos.slice(-8).map(i => {
          const pct = Math.round((i.aciertos / i.total) * 100);
          return `<div class="bar" title="${fecha(i.fecha)} · ${i.aciertos}/${i.total}"><i style="height:${Math.max(6, pct)}%"></i><span>${pct}%</span></div>`;
        }).join('')}</div><p class="meta">Últimos intentos. ${esc(lastScore(t))} en el último.</p>` : `<div class="empty">Todavía no has hecho ningún test de este tema.</div>`}
      </div>
    </section>`;
}

function viewQuiz(m, t) {
  if (!quiz || quiz.temaId !== t.id) return viewTema(m, t);
  if (quiz.index >= quiz.preguntas.length) {
    const fallos = quiz.respuestas.filter(r => !r.ok);
    return `
      <section class="quiz">
        <nav class="crumbs"><a href="#/m/${m.id}/t/${t.id}">${esc(t.nombre)}</a> / Resultado</nav>
        <p class="kicker">Resultado</p>
        <h1>${quiz.aciertos} de ${quiz.preguntas.length}</h1>
        <p class="lead">${fallos.length ? 'Repasa estas preguntas y vuelve a intentarlo.' : 'Has acertado todas. Prueba otra vez dentro de unos días para comprobar que lo recuerdas.'}</p>
        ${fallos.map(r => `<div class="review"><p>${esc(r.pregunta.enunciado.replace(/_____/g, `[${r.pregunta.opciones[r.pregunta.correcta]}]`))}</p><p class="meta">Marcaste: ${esc(r.pregunta.opciones[r.elegida])}</p></div>`).join('')}
        <div class="row">
          ${fallos.length ? `<button class="btn" data-action="retry-fails" data-m="${m.id}" data-t="${t.id}">Repetir solo los fallos</button>` : ''}
          <button class="btn ghost" data-action="start-quiz" data-m="${m.id}" data-t="${t.id}">Repetir todo</button>
          <a class="btn ghost" href="#/m/${m.id}/t/${t.id}">Volver al tema</a>
        </div>
      </section>`;
  }
  const q = quiz.preguntas[quiz.index];
  const answered = quiz.respuestas[quiz.index];
  return `
    <section class="quiz">
      <nav class="crumbs"><a href="#/m/${m.id}/t/${t.id}">${esc(t.nombre)}</a> / Test</nav>
      <div class="progress"><i style="width:${(quiz.index / quiz.preguntas.length) * 100}%"></i></div>
      <p class="kicker">Pregunta ${quiz.index + 1} de ${quiz.preguntas.length}</p>
      <h2 class="question">${esc(q.enunciado).replace(/_____/g, '<span class="blank">_____</span>')}</h2>
      <div class="options">
        ${q.opciones.map((o, i) => {
          let cls = '';
          if (answered) cls = i === q.correcta ? 'correct' : (i === answered.elegida ? 'wrong' : 'dim');
          return `<button class="option ${cls}" data-action="answer" data-i="${i}" ${answered ? 'disabled' : ''}><span>${'ABCD'[i]}</span>${esc(o)}</button>`;
        }).join('')}
      </div>
      ${answered ? `<div class="feedback ${answered.ok ? 'ok' : 'ko'}">
          <strong>${answered.ok ? 'Correcto.' : `No. Era «${esc(q.opciones[q.correcta])}».`}</strong>
          ${q.fuente ? `<p>En tus apuntes: «${esc(q.fuente)}»</p>` : ''}
        </div>
        <button class="btn" data-action="next" data-m="${m.id}" data-t="${t.id}">${quiz.index + 1 === quiz.preguntas.length ? 'Ver resultado' : 'Siguiente'}</button>` : ''}
    </section>`;
}

function viewAjustes() {
  const a = state.ajustes;
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / Ajustes</nav>
      <div class="head"><div><p class="kicker">Ajustes</p><h1>Datos e IA</h1></div></div>
      <div class="panel">
        <div class="panel-head"><h2><span>01</span> Tus datos</h2></div>
        <p>Todo se guarda en este navegador. Descarga una copia para no perder nada o para llevártela a otro dispositivo.</p>
        <div class="row">
          <button class="btn" data-action="export">Descargar copia</button>
          <label class="btn ghost">Importar copia<input type="file" accept="application/json,.json" hidden data-import></label>
          <button class="btn ghost danger" data-action="reset">Borrar todo</button>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h2><span>02</span> IA local con Ollama (opcional)</h2></div>
        <p>Sin configurar nada, StudyFlow genera el resumen y las preguntas en tu navegador. Si tienes <a href="https://ollama.com" target="_blank" rel="noopener">Ollama</a> instalado, puedes usar un modelo local para un material más elaborado. Tus apuntes no salen de tu ordenador.</p>
        <p class="meta">Para que esta web pueda hablar con Ollama, arráncalo permitiendo este origen: <code>OLLAMA_ORIGINS=${esc(location.origin)} ollama serve</code></p>
        <form class="form" data-form="ollama">
          <label>Dirección<input name="url" value="${esc(a.ollamaUrl)}" placeholder="http://localhost:11434"></label>
          <label>Modelo<input name="modelo" value="${esc(a.ollamaModelo)}" placeholder="por ejemplo, qwen2.5:7b" list="modelos"></label>
          <datalist id="modelos"></datalist>
          <div class="row"><button class="btn" type="submit">Guardar</button><button class="btn ghost" type="button" data-action="test-ollama">Probar conexión</button></div>
          <p class="meta">Deja el modelo vacío para usar siempre el generador del navegador.</p>
        </form>
      </div>
    </section>`;
}

// ---------- Router ----------
function render() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  let html;
  if (parts[0] === 'ajustes') html = viewAjustes();
  else if (parts[0] === 'm') {
    const m = findMateria(parts[1]);
    const t = findTema(m, parts[3]);
    if (!m) html = viewHome();
    else if (t && parts[4] === 'test') html = viewQuiz(m, t);
    else if (t) html = viewTema(m, t);
    else html = viewMateria(m);
  } else html = viewHome();
  app.innerHTML = html;
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#/${parts[0] || ''}`));
  window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', render);

// ---------- Acciones ----------
function modal({ title, body, confirm = 'Guardar', value = '', textarea = false, input = true }) {
  return new Promise(resolve => {
    const dlg = document.getElementById('modal');
    dlg.innerHTML = `<form method="dialog">
      <h2>${esc(title)}</h2>
      ${body ? `<p>${esc(body)}</p>` : ''}
      ${input ? (textarea ? `<label>Nombre<input name="nombre" required value="Apuntes pegados"></label><label>Texto<textarea name="v" rows="10" required>${esc(value)}</textarea></label>`
        : `<input name="v" required value="${esc(value)}" autofocus>`) : ''}
      <div class="row end"><button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">${esc(confirm)}</button></div>
    </form>`;
    dlg.onclose = () => {
      if (dlg.returnValue !== 'ok') return resolve(null);
      const f = dlg.querySelector('form');
      resolve(input ? (textarea ? { nombre: f.nombre.value.trim(), texto: f.v.value } : f.v.value.trim()) : true);
    };
    dlg.showModal();
  });
}

function readDocText(doc) {
  const dlg = document.getElementById('modal');
  dlg.innerHTML = `<form method="dialog" class="wide"><h2>${esc(doc.nombre)}</h2><pre class="text">${esc(doc.texto)}</pre><div class="row end"><button class="btn">Cerrar</button></div></form>`;
  dlg.showModal();
}

let pdfjs = null;
async function extractPdf(file) {
  if (!pdfjs) {
    pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    pages.push(content.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join(''));
  }
  return { texto: normalizeText(pages.join('\n\n')), paginas: pdf.numPages };
}

async function addFiles(m, t, files) {
  for (const file of files) {
    try {
      toast(`Leyendo ${file.name}…`);
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const { texto, paginas } = isPdf ? await extractPdf(file) : { texto: normalizeText(await file.text()), paginas: 0 };
      if (texto.split(/\s+/).length < 30) {
        toast(`${file.name}: no tiene texto seleccionable (¿es un escaneo?).`);
        continue;
      }
      t.documentos.push({ id: uid(), nombre: file.name, texto, paginas, fecha: new Date().toISOString() });
      toast(`${file.name} añadido.`);
    } catch (e) {
      console.error(e);
      toast(`No se pudo leer ${file.name}.`);
    }
  }
  await persist();
  render();
}

async function generate(m, t) {
  const text = temaText(t);
  const { ollamaUrl, ollamaModelo } = state.ajustes;
  let done = false;
  if (ollamaModelo) {
    try {
      toast('Generando con Ollama…');
      const r = await generateWithOllama(ollamaUrl, ollamaModelo, text, t.nombre);
      t.resumen = r.resumen.length ? r.resumen : summarize(text);
      t.preguntas = r.preguntas.length ? r.preguntas : makeQuestions(text, { seed: t.id + Date.now() });
      t.origen = 'ollama';
      done = true;
    } catch (e) {
      console.warn(e);
      toast('Ollama no respondió; uso el generador del navegador.');
    }
  }
  if (!done) {
    t.resumen = summarize(text);
    t.preguntas = makeQuestions(text, { count: 10, seed: t.id + Date.now() });
    t.origen = 'local';
  }
  t.conceptos = keyTerms(text, 10).map(c => c.term);
  t.generado = new Date().toISOString();
  await persist();
  render();
  if (!t.preguntas.length) toast('Hay poco texto para preparar preguntas. Añade más apuntes.');
}

function startQuiz(m, t, preguntas) {
  const shuffled = [...preguntas].sort(() => Math.random() - 0.5);
  quiz = { temaId: t.id, preguntas: shuffled, index: 0, aciertos: 0, respuestas: [] };
  location.hash = `#/m/${m.id}/t/${t.id}/test`;
  render();
}

async function loadDemo() {
  const materia = { id: uid(), nombre: DEMO.nombre, temas: [] };
  for (const tema of DEMO.temas) {
    const t = { id: uid(), nombre: tema.nombre, documentos: [{ id: uid(), nombre: tema.documento, texto: tema.texto, paginas: 0, fecha: new Date().toISOString() }], intentos: [] };
    t.resumen = summarize(tema.texto);
    t.preguntas = makeQuestions(tema.texto, { count: 10, seed: t.id });
    t.conceptos = keyTerms(tema.texto, 10).map(c => c.term);
    t.origen = 'local';
    t.generado = new Date().toISOString();
    materia.temas.push(t);
  }
  state.materias.push(materia);
  await persist();
  location.hash = `#/m/${materia.id}/t/${materia.temas[0].id}`;
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const m = findMateria(el.dataset.m);
  const t = findTema(m, el.dataset.t);
  switch (el.dataset.action) {
    case 'demo': return loadDemo();
    case 'new-materia': {
      const nombre = await modal({ title: 'Nueva asignatura', body: 'Por ejemplo, «Cálculo I» o «Programación».' });
      if (!nombre) return;
      const nueva = { id: uid(), nombre, temas: [] };
      state.materias.push(nueva); await persist(); location.hash = `#/m/${nueva.id}`; return;
    }
    case 'rename-materia': {
      const nombre = await modal({ title: 'Renombrar asignatura', value: m.nombre });
      if (nombre) { m.nombre = nombre; await persist(); render(); } return;
    }
    case 'delete-materia': {
      if (!await modal({ title: `¿Eliminar «${m.nombre}»?`, body: 'Se borrarán sus temas, apuntes y resultados.', confirm: 'Eliminar', input: false })) return;
      state.materias = state.materias.filter(x => x !== m); await persist(); location.hash = '#/'; render(); return;
    }
    case 'new-tema': {
      const nombre = await modal({ title: 'Nuevo tema', body: 'Por ejemplo, «Tema 3 · Derivadas».' });
      if (!nombre) return;
      const nuevo = { id: uid(), nombre, documentos: [], intentos: [] };
      m.temas.push(nuevo); await persist(); location.hash = `#/m/${m.id}/t/${nuevo.id}`; return;
    }
    case 'rename-tema': {
      const nombre = await modal({ title: 'Renombrar tema', value: t.nombre });
      if (nombre) { t.nombre = nombre; await persist(); render(); } return;
    }
    case 'delete-tema': {
      if (!await modal({ title: `¿Eliminar «${t.nombre}»?`, body: 'Se borrarán sus apuntes y resultados.', confirm: 'Eliminar', input: false })) return;
      m.temas = m.temas.filter(x => x !== t); await persist(); location.hash = `#/m/${m.id}`; return;
    }
    case 'paste': {
      const r = await modal({ title: 'Pegar apuntes', textarea: true, confirm: 'Añadir' });
      if (!r || r.texto.trim().split(/\s+/).length < 30) { if (r) toast('Pega al menos unas 30 palabras.'); return; }
      t.documentos.push({ id: uid(), nombre: r.nombre || 'Apuntes pegados', texto: normalizeText(r.texto), paginas: 0, fecha: new Date().toISOString() });
      await persist(); render(); return;
    }
    case 'view-doc': return readDocText(t.documentos.find(d => d.id === el.dataset.d));
    case 'delete-doc': t.documentos = t.documentos.filter(d => d.id !== el.dataset.d); await persist(); render(); return;
    case 'generate': el.disabled = true; el.textContent = 'Generando…'; return generate(m, t);
    case 'start-quiz': return startQuiz(m, t, t.preguntas);
    case 'retry-fails': return startQuiz(m, t, quiz.respuestas.filter(r => !r.ok).map(r => r.pregunta));
    case 'answer': {
      const q = quiz.preguntas[quiz.index];
      const elegida = Number(el.dataset.i);
      const ok = elegida === q.correcta;
      if (ok) quiz.aciertos++;
      quiz.respuestas[quiz.index] = { pregunta: q, elegida, ok };
      render(); return;
    }
    case 'next': {
      quiz.index++;
      if (quiz.index >= quiz.preguntas.length) {
        const tema = findTema(findMateria(el.dataset.m), el.dataset.t);
        tema.intentos = [...(tema.intentos || []), { fecha: new Date().toISOString(), aciertos: quiz.aciertos, total: quiz.preguntas.length }];
        await persist();
      }
      render(); return;
    }
    case 'export': {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `studyflow-${new Date().toISOString().slice(0, 10)}.json` });
      a.click(); URL.revokeObjectURL(a.href); return;
    }
    case 'reset': {
      if (!await modal({ title: '¿Borrar todos tus datos?', body: 'Esto no se puede deshacer. Descarga antes una copia si la quieres conservar.', confirm: 'Borrar todo', input: false })) return;
      state = emptyState(); await persist(); location.hash = '#/'; render(); return;
    }
    case 'test-ollama': {
      const form = document.querySelector('[data-form="ollama"]');
      try {
        const models = await listModels(form.url.value);
        document.getElementById('modelos').innerHTML = models.map(x => `<option value="${esc(x)}">`).join('');
        toast(models.length ? `Conectado. Modelos: ${models.slice(0, 3).join(', ')}` : 'Conectado, pero no tienes modelos descargados.');
      } catch { toast('No se pudo conectar con Ollama. Revisa que esté arrancado y la variable OLLAMA_ORIGINS.'); }
      return;
    }
  }
});

document.addEventListener('submit', async e => {
  const form = e.target.closest('[data-form="ollama"]');
  if (!form) return;
  e.preventDefault();
  state.ajustes = { ollamaUrl: form.url.value.trim() || 'http://localhost:11434', ollamaModelo: form.modelo.value.trim() };
  await persist(); toast('Ajustes guardados.');
});

document.addEventListener('change', async e => {
  const up = e.target.closest('[data-upload]');
  if (up) {
    const m = findMateria(up.dataset.m);
    return addFiles(m, findTema(m, up.dataset.t), [...up.files]);
  }
  const imp = e.target.closest('[data-import]');
  if (imp && imp.files[0]) {
    try {
      state = validateImport(JSON.parse(await imp.files[0].text()));
      await persist(); toast('Copia importada.'); location.hash = '#/'; render();
    } catch (err) { toast(err.message || 'No se pudo importar.'); }
  }
});

document.addEventListener('dragover', e => { if (e.target.closest('[data-drop]')) { e.preventDefault(); e.target.closest('[data-drop]').classList.add('over'); } });
document.addEventListener('dragleave', e => e.target.closest?.('[data-drop]')?.classList.remove('over'));
document.addEventListener('drop', e => {
  const zone = e.target.closest('[data-drop]');
  if (!zone) return;
  e.preventDefault();
  const m = findMateria(zone.dataset.m);
  addFiles(m, findTema(m, zone.dataset.t), [...e.dataTransfer.files]);
});

state = await loadState();
render();
