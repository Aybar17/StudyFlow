// Controlador de StudyFlow: une el estado, las vistas (views.js), el almacenamiento y la IA.
// Aquí solo hay efectos (DOM, IndexedDB, red); las reglas están en model.js y las pantallas en views.js.
import { normalizeText, detectSubjectType, SUBJECT_TYPES, gradeShortLocal } from './core.js';
import { loadState, saveState, saveFile, getFile, deleteFiles, validateImport, exportable, emptyState } from './storage.js';
import { providerReady, providerLabel, listGeminiModels, pickDefaultModel, listOllamaModels, blobToBase64, AIError, onAIStatus } from './ai.js';
import { analyzeSubject, buildNotes, buildActivities, gradeShort, reviewCode, gradePhoto } from './tasks.js';
import { renderMarkdown, enhance, removeMermaidLeftovers } from './markdown.js';
import { loadMath, checkMath, normalizeMath } from './mathcheck.js';
import { parseRoute, navKey, hrefs } from './router.js';
import { wordCount } from './html.js';
import * as model from './model.js';
import * as views from './views.js';

const PDF_LIMIT_BYTES = 15 * 1048576;
const MIN_WORDS_PER_PAGE = 80;

const app = document.getElementById('app');
let state = emptyState();
let session = null;     // sesión de práctica en curso
let busy = null;        // tarea larga en curso { label, cards, index, flipped }
let warnedStorage = false;

const aiReady = () => providerReady(state.ajustes);
const ctx = () => ({ state, aiReady: aiReady(), origin: location.origin });

async function persist() {
  const ok = await saveState(state);
  if (!ok && !warnedStorage) {
    warnedStorage = true;
    toast('Este navegador no deja guardar datos: lo que hagas se perderá al cerrar la pestaña. Descarga una copia en Ajustes.', 8000);
  }
}

function toast(msg, ms = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), ms);
}

function aiErrorMessage(e) {
  if (e instanceof AIError) return e.message;
  if (e instanceof TypeError) return 'No se pudo conectar con la IA. Revisa tu conexión o la configuración en Ajustes.';
  return e?.message || 'Algo ha fallado.';
}

// ---------- pintado ----------
function viewFor(route) {
  const c = ctx();
  if (route.name === 'ajustes') return { html: views.settingsView(c) };
  if (route.name === 'buscar') return { html: views.searchView(c, route.q) };
  if (route.name === 'practica' && session) return { html: views.sessionView(c, session) };
  if (route.name === 'materia' || route.name === 'tema') {
    const m = model.findMateria(state, route.materiaId);
    if (!m) return { html: views.homeView(c) };
    const t = route.name === 'tema' ? model.findTema(m, route.temaId) : null;
    if (!t) return { html: views.materiaView(c, m) };
    const notes = route.tab === 'apuntes' && t.apuntes ? t.apuntes.markdown : null;
    return { html: views.temaView(c, m, t, route.tab), notes };
  }
  return { html: views.homeView(c) };
}

function render() {
  const route = parseRoute(location.hash);
  const { html, notes } = viewFor(route);
  app.innerHTML = html;
  removeMermaidLeftovers();
  const key = navKey(route);
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#/${key}`));
  if (notes) {
    const { html: notesHtml, headings } = renderMarkdown(notes);
    const el = app.querySelector('[data-notes]');
    el.innerHTML = notesHtml;
    app.querySelector('[data-toc]').innerHTML = views.tocView(headings);
    enhance(el);
  }
  app.querySelectorAll('.md').forEach(el => { if (!el.closest('[data-notes]')) enhance(el); });
  const item = route.name === 'practica' ? session?.items[session.index] : null;
  if (item?.tipo === 'codigo') setupEditor();
  if (item?.tipo === 'ejercicio') loadMath().catch(() => {});
  if (route.name !== 'practica') window.scrollTo({ top: 0 });
}

// Navega sin pintar dos veces: si el hash no cambia, se pinta a mano; si cambia, lo hace hashchange.
function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function setupEditor() {
  const ta = app.querySelector('[data-code]');
  if (!ta) return;
  ta.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.shiftKey) return;
    e.preventDefault();
    const { selectionStart: a, selectionEnd: b, value } = ta;
    ta.value = `${value.slice(0, a)}    ${value.slice(b)}`;
    ta.selectionStart = ta.selectionEnd = a + 4;
    session.drafts[session.items[session.index].id] = ta.value;
  });
  ta.addEventListener('input', () => { session.drafts[session.items[session.index].id] = ta.value; });
}

// ---------- diálogos ----------
function prompt(options) {
  return new Promise(resolve => {
    const dlg = document.getElementById('modal');
    dlg.innerHTML = views.promptDialog(options);
    dlg.onclose = () => {
      if (dlg.returnValue !== 'ok') return resolve(null);
      const f = dlg.querySelector('form');
      if (options.mode === 'confirm') return resolve(true);
      if (options.mode === 'textarea') return resolve({ nombre: f.nombre.value.trim(), texto: f.v.value });
      return resolve(f.v.value.trim() || null);
    };
    dlg.returnValue = '';
    dlg.showModal();
  });
}

const confirmDialog = (title, body, confirm) => prompt({ title, body, confirm, mode: 'confirm' });

function showText(title, content) {
  const dlg = document.getElementById('modal');
  dlg.innerHTML = views.textDialog(title, content);
  dlg.onclose = null;
  dlg.showModal();
}

async function showPdf(doc) {
  const blob = doc?.archivo ? await getFile(doc.archivo) : null;
  if (!blob) return toast('Este PDF no está guardado en este navegador.');
  const url = URL.createObjectURL(blob);
  const dlg = document.getElementById('modal');
  dlg.innerHTML = views.pdfDialog(doc.nombre, url);
  dlg.onclose = () => URL.revokeObjectURL(url);
  dlg.showModal();
}

// ---------- carga larga con flashcards ----------
function loaderCards(t) {
  const cards = t ? views.flashcardsFor(t, 12) : [];
  return cards.length ? cards : [{ frente: 'Mientras esperas', dorso: 'Repasa mentalmente los conceptos del tema: ¿podrías explicarlos sin mirar?' }];
}

function renderLoader() {
  if (!busy) return;
  const dlg = document.getElementById('loader');
  dlg.innerHTML = views.loaderView(busy);
  if (!dlg.open) dlg.showModal();
}

async function withLoader(label, t, task) {
  busy = { label, cards: loaderCards(t), index: 0, flipped: false };
  renderLoader();
  const step = msg => { if (busy) { busy.label = msg; renderLoader(); } };
  onAIStatus(step);
  try {
    return await task(step);
  } finally {
    onAIStatus(null);
    busy = null;
    document.getElementById('loader').close();
  }
}

// ---------- documentos ----------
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
  if (!m || !t) return;
  for (const file of files) {
    try {
      toast(`Leyendo ${file.name}…`);
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      const { texto, paginas } = isPdf ? await extractPdf(file) : { texto: normalizeText(await file.text()), paginas: 0 };
      if (wordCount(texto) < model.MIN_PASTE_WORDS && !(isPdf && state.ajustes.proveedor === 'gemini')) {
        toast(`${file.name}: no tiene texto seleccionable (¿es un escaneo?). Con Gemini se puede leer igualmente.`, 5000);
        continue;
      }
      const doc = model.newDocument({ nombre: file.name, texto, paginas, tamano: file.size, archivo: isPdf });
      if (doc.archivo) await saveFile(doc.archivo, file);
      t.documentos.push(doc);
      toast(`${file.name} añadido.`);
    } catch (e) {
      console.error(e);
      toast(`No se pudo leer ${file.name}.`);
    }
  }
  if (!m.tipo) m.tipo = detectSubjectType(model.materiaText(m));
  await persist();
  render();
}

// Texto del tema y, con Gemini, los PDF originales cuando el texto extraído es pobre o hay fórmulas.
async function materialFor(t, m) {
  const texto = model.temaText(t);
  const pdfs = [];
  if (state.ajustes.proveedor !== 'gemini') return { texto, pdfs };
  const pages = t.documentos.reduce((n, d) => n + (d.paginas || 0), 0) || 1;
  const poorText = wordCount(texto) / pages < MIN_WORDS_PER_PAGE;
  if (model.materiaTipo(m) !== 'matematicas' && !poorText) return { texto, pdfs };
  let total = 0;
  for (const d of t.documentos) {
    if (!d.archivo) continue;
    const blob = await getFile(d.archivo);
    if (!blob || total + blob.size > PDF_LIMIT_BYTES) continue;
    total += blob.size;
    pdfs.push(await blobToBase64(blob));
  }
  return { texto, pdfs };
}

// ---------- preparar un tema ----------
async function prepareLocal(m, t, onlyActivities) {
  if (!onlyActivities) model.applyLocalNotes(t);
  t.actividades = model.localActivities(m, t);
  await persist();
}

async function prepareWithAI(m, t, onlyActivities) {
  const avisos = [];
  await withLoader('Leyendo tus apuntes…', t, async step => {
    if (state.ajustes.proveedor === 'gemini' && !state.ajustes.geminiModelos.length) {
      try {
        state.ajustes.geminiModelos = await listGeminiModels(state.ajustes.geminiClave);
        await persist();
      } catch {
        // Se sigue con el modelo elegido; solo se pierde la alternativa si está saturado.
      }
    }
    const material = await materialFor(t, m);
    const base = { tema: t.nombre, materia: m.nombre, tipo: model.materiaTipo(m), instrucciones: m.instrucciones, material };
    if (!onlyActivities) {
      step('Preparando apuntes con índice y ejemplos…');
      try {
        const notes = await buildNotes(state.ajustes, base);
        t.apuntes = { markdown: notes.markdown, origen: 'ia', proveedor: providerLabel(state.ajustes, { used: true }), fecha: new Date().toISOString() };
        if (notes.flashcards.length) {
          t.flashcards = notes.flashcards;
          if (busy) Object.assign(busy, { cards: notes.flashcards, index: 0, flipped: false });
        }
      } catch (e) {
        console.error(e);
        avisos.push(`Apuntes: ${aiErrorMessage(e)}`);
        if (t.apuntes?.origen !== 'ia') model.applyLocalNotes(t);
      }
      await persist();
    }
    step(`Creando actividades de ${model.typeName(model.materiaTipo(m)).toLowerCase()}…`);
    try {
      const acts = await buildActivities(state.ajustes, { ...base, mezcla: model.mezclaDe(m), cantidad: 10, fallos: t.fallos });
      if (!acts.length) throw new Error('La IA no devolvió actividades válidas.');
      t.actividades = model.mergeActivities(acts, t.actividades, { append: onlyActivities });
    } catch (e) {
      console.error(e);
      avisos.push(`Actividades: ${aiErrorMessage(e)}`);
      if (!t.actividades.length || !onlyActivities) t.actividades = model.localActivities(m, t);
    }
    await persist();
  });
  if (avisos.length) toast(`${avisos[0]} Mientras tanto tienes la versión del navegador.`, 9000);
}

async function prepare(m, t, { onlyActivities = false } = {}) {
  if (aiReady()) await prepareWithAI(m, t, onlyActivities);
  else await prepareLocal(m, t, onlyActivities);
  go(hrefs.tema(m, t, onlyActivities ? 'practica' : 'apuntes'));
}

// ---------- práctica ----------
function startSession(options) {
  session = model.createSession(options);
  go(hrefs.practica());
}

const currentItem = () => session.items[session.index];

function setResult(r) {
  session.results[session.index] = { ...(session.results[session.index] || {}), ...r };
  render();
}

const loadRunner = lenguaje => (lenguaje === 'r' ? import('./runners/r.js') : import('./runners/python.js'));

// ---------- ajustes y datos ----------
function download(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revocar en el mismo instante cancela la descarga en algunos navegadores.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function readSettingsForm(form) {
  return {
    ...state.ajustes,
    proveedor: form.proveedor.value,
    geminiClave: form.geminiClave.value.trim(),
    geminiModelo: form.geminiModelo.value,
    ollamaUrl: form.ollamaUrl.value.trim() || 'http://localhost:11434',
    ollamaModelo: form.ollamaModelo.value.trim(),
  };
}

async function connectProvider() {
  const form = document.querySelector('[data-form="ia"]');
  const proveedor = form.proveedor.value;
  try {
    if (proveedor === 'gemini') {
      const key = form.geminiClave.value.trim();
      if (!key) return toast('Pega primero tu clave de Gemini.');
      const models = await listGeminiModels(key);
      if (!models.length) return toast('La clave funciona, pero no hay modelos disponibles.');
      const chosen = models.includes(state.ajustes.geminiModelo) ? state.ajustes.geminiModelo : pickDefaultModel(models);
      form.geminiModelo.innerHTML = views.modelOptions(models, chosen);
      state.ajustes = { ...state.ajustes, proveedor, geminiClave: key, geminiModelo: chosen, geminiModelos: models };
    } else if (proveedor === 'ollama') {
      const models = await listOllamaModels(form.ollamaUrl.value.trim());
      document.getElementById('ollama-models').innerHTML = views.datalistOptions(models);
      if (!form.ollamaModelo.value && models[0]) form.ollamaModelo.value = models[0];
      state.ajustes = { ...state.ajustes, proveedor, ollamaUrl: form.ollamaUrl.value.trim(), ollamaModelo: form.ollamaModelo.value.trim() };
    } else {
      state.ajustes = { ...state.ajustes, proveedor: 'local' };
    }
    await persist();
    toast(proveedor === 'local' ? 'Usarás el generador del navegador.' : `Conectado: ${providerLabel(state.ajustes)}.`);
    document.querySelector('.head .chip')?.replaceWith(document.createRange().createContextualFragment(views.aiChip(ctx())));
  } catch (err) {
    toast(aiErrorMessage(err), 6000);
  }
}

async function loadDemo() {
  const { DEMOS } = await import('./demo.js');
  state.materias.push(...model.demoMaterias(DEMOS));
  await persist();
  go(hrefs.home());
}

// ---------- acciones (data-action) ----------
const actions = {
  'loader-flip': () => { busy.flipped = !busy.flipped; renderLoader(); },
  'loader-next': () => { busy.index++; busy.flipped = false; renderLoader(); },
  flip: ({ el }) => el.classList.toggle('flipped'),
  demo: () => loadDemo(),

  async 'new-materia'() {
    const nombre = await prompt({ title: 'Nueva asignatura', body: 'Por ejemplo, «Cálculo I» o «Introducción a la Programación».' });
    if (!nombre) return;
    const nueva = model.newMateria(nombre);
    state.materias.push(nueva);
    await persist();
    go(hrefs.materia(nueva));
  },
  async 'rename-materia'({ m }) {
    const nombre = await prompt({ title: 'Renombrar asignatura', value: m.nombre });
    if (!nombre) return;
    m.nombre = nombre;
    await persist();
    render();
  },
  async 'delete-materia'({ m }) {
    if (!await confirmDialog(`¿Eliminar «${m.nombre}»?`, 'Se borrarán sus temas, PDF y resultados de este navegador.', 'Eliminar')) return;
    await deleteFiles(model.fileIdsOfMateria(m));
    state.materias = state.materias.filter(x => x !== m);
    await persist();
    go(hrefs.home());
  },
  async analyze({ m }) {
    const texto = model.materiaText(m);
    if (!aiReady()) {
      m.tipo = detectSubjectType(texto);
      await persist();
      render();
      return toast(`Tipo detectado: ${model.typeName(m.tipo)}.`);
    }
    try {
      const r = await withLoader('Analizando la asignatura…', m.temas.find(x => x.documentos.length), () => analyzeSubject(state.ajustes, { nombre: m.nombre, texto, instrucciones: m.instrucciones }));
      m.analisis = r;
      m.tipo = r.tipo;
      await persist();
      render();
    } catch (err) {
      toast(aiErrorMessage(err), 6000);
    }
  },
  async 'new-tema'({ m }) {
    const nombre = await prompt({ title: 'Nuevo tema', body: 'Por ejemplo, «Tema 3 · Derivadas».' });
    if (!nombre) return;
    const nuevo = model.newTema(nombre);
    m.temas.push(nuevo);
    await persist();
    go(hrefs.tema(m, nuevo));
  },
  async 'rename-tema'({ t }) {
    const nombre = await prompt({ title: 'Renombrar tema', value: t.nombre });
    if (!nombre) return;
    t.nombre = nombre;
    await persist();
    render();
  },
  async 'delete-tema'({ m, t }) {
    if (!await confirmDialog(`¿Eliminar «${t.nombre}»?`, 'Se borrarán sus PDF y resultados.', 'Eliminar')) return;
    await deleteFiles(model.fileIdsOfTema(t));
    m.temas = m.temas.filter(x => x !== t);
    await persist();
    go(hrefs.materia(m));
  },
  async paste({ m, t }) {
    const r = await prompt({ title: 'Pegar apuntes', mode: 'textarea', confirm: 'Añadir' });
    if (!r) return;
    if (wordCount(r.texto) < model.MIN_PASTE_WORDS) return toast('Pega al menos unas 30 palabras.');
    t.documentos.push(model.newDocument({ nombre: r.nombre, texto: r.texto }));
    if (!m.tipo) m.tipo = detectSubjectType(model.temaText(t));
    await persist();
    render();
  },
  'open-pdf': ({ t, el }) => showPdf(t.documentos.find(d => d.id === el.dataset.d)),
  'view-doc': ({ t, el }) => {
    const d = t.documentos.find(x => x.id === el.dataset.d);
    if (d) showText(d.nombre, d.texto);
  },
  async 'delete-doc'({ t, el }) {
    const d = t.documentos.find(x => x.id === el.dataset.d);
    if (!d) return;
    if (d.archivo) await deleteFiles([d.archivo]);
    t.documentos = t.documentos.filter(x => x !== d);
    await persist();
    render();
  },
  prepare: ({ m, t }) => prepare(m, t),
  more: ({ m, t }) => prepare(m, t, { onlyActivities: true }),
  start: ({ m, t }) => startSession({ materia: m, tema: t, items: t.actividades.slice(0, model.SESSION_SIZE), titulo: t.nombre }),
  'start-fails': ({ m, t }) => {
    const items = model.failedActivities(t);
    if (!items.length) return toast('Las actividades que fallaste ya no están; genera nuevas.');
    return startSession({ materia: m, tema: t, items, titulo: `${t.nombre} · fallos` });
  },
  async repaso({ m }) {
    for (const tt of m.temas) {
      if (!tt.actividades.length && tt.documentos.length) tt.actividades = model.localActivities(m, tt);
    }
    await persist();
    // reviewPool ya deja primero los fallos; la sesión no debe volver a mezclarlos.
    startSession({ materia: m, items: model.reviewPool(m), titulo: `Repaso de última hora · ${m.nombre}`, shuffled: false });
  },

  // --- práctica ---
  'answer-test': ({ el }) => {
    const elegida = Number(el.dataset.i);
    setResult({ ok: elegida === currentItem().correcta, elegida, final: true });
  },
  async 'check-short'({ el }) {
    const item = currentItem();
    const respuesta = app.querySelector('[data-answer]').value.trim();
    if (!respuesta) return toast('Escribe tu respuesta.');
    if (aiReady()) {
      el.disabled = true;
      el.textContent = 'Corrigiendo…';
      try {
        const g = await gradeShort(state.ajustes, { pregunta: item, respuesta });
        const falta = g.ideasFaltan.length ? ` Faltaría: ${g.ideasFaltan.join(', ')}.` : '';
        return setResult({ ok: g.correcta, nota: g.nota, comentario: g.comentario + falta, respuesta, final: true });
      } catch (err) {
        toast(`${aiErrorMessage(err)} Uso la corrección aproximada.`, 5000);
      }
    }
    const g = gradeShortLocal(respuesta, item);
    return setResult({ ok: g.correcta, nota: g.nota, comentario: g.comentario, respuesta, autoevaluable: true, final: true });
  },
  self: ({ el }) => setResult({ ok: el.dataset.ok === '1', decidido: true }),
  hint: () => {
    const item = currentItem();
    session.hints[item.id] = Math.min((session.hints[item.id] || 0) + 1, item.pistas.length);
    render();
  },
  'give-up': () => setResult({ ok: false, final: true, motivo: '' }),
  async 'run-code'() {
    const item = currentItem();
    const code = app.querySelector('[data-code]').value;
    const stdin = app.querySelector('[data-stdin]').value;
    const out = app.querySelector('[data-console]');
    out.textContent = item.lenguaje === 'r' ? 'Cargando R (la primera vez tarda un poco)…' : 'Ejecutando…';
    try {
      const runner = await loadRunner(item.lenguaje);
      const r = item.lenguaje === 'r' ? await runner.runR(code, stdin) : await runner.runPython(code, stdin, { firstRun: true });
      out.textContent = `${r.consola || r.stdout || ''}${r.error ? `\n${r.error}` : ''}` || '(sin salida)';
    } catch (err) {
      out.textContent = err.message;
    }
  },
  async 'check-code'({ el }) {
    const item = currentItem();
    const code = app.querySelector('[data-code]').value;
    session.drafts[item.id] = code;
    el.disabled = true;
    el.textContent = item.lenguaje === 'r' ? 'Cargando R y comprobando…' : 'Comprobando…';
    try {
      const runner = await loadRunner(item.lenguaje);
      const tests = item.lenguaje === 'r'
        ? await runner.testR(code, item.pruebas, { firstRun: true })
        : await runner.testPython(code, item.pruebas, { firstRun: true });
      const ok = tests.every(x => x.ok);
      const prev = session.results[session.index];
      setResult({ ok, tests, final: ok, intentos: (prev?.intentos || 0) + 1, comentario: '' });
    } catch (err) {
      toast(err.message, 6000);
      render();
    }
  },
  async 'ai-review'({ el }) {
    const item = currentItem();
    const r = session.results[session.index];
    el.textContent = 'Pidiendo comentario…';
    try {
      setResult({ comentario: await reviewCode(state.ajustes, { actividad: item, codigo: session.drafts[item.id] || '', resultados: r.tests }) });
    } catch (err) {
      toast(aiErrorMessage(err), 5000);
      render();
    }
  },
  async 'check-math'() {
    const item = currentItem();
    const respuesta = app.querySelector('[data-math]').value;
    try {
      await loadMath();
    } catch {
      return toast('No se pudo cargar el corrector de matemáticas. Revisa tu conexión.');
    }
    const c = checkMath(item.resultado, respuesta);
    const prev = session.results[session.index];
    setResult({ ok: c.ok, motivo: c.motivo, respuesta, final: c.ok, intentos: (prev?.intentos || 0) + 1 });
  },
  async next() {
    session.index++;
    if (session.index >= session.items.length) {
      model.recordSession(state, session);
      await persist();
    }
    window.scrollTo({ top: 0 });
    render();
  },
  'retry-fails': () => {
    session = model.retryFailed(session);
    render();
  },

  // --- ajustes ---
  connect: () => connectProvider(),
  export: () => download(`studyflow-${new Date().toISOString().slice(0, 10)}.json`, exportable(state)),
  async reset() {
    if (!await confirmDialog('¿Borrar todos tus datos?', 'Se borran asignaturas, PDF y resultados de este navegador. No se puede deshacer.', 'Borrar todo')) return;
    await deleteFiles(state.materias.flatMap(model.fileIdsOfMateria));
    state = emptyState();
    session = null;
    await persist();
    go(hrefs.home());
  },
};

// Acciones que necesitan una asignatura o un tema existentes.
const NEEDS_MATERIA = new Set(['rename-materia', 'delete-materia', 'analyze', 'new-tema', 'repaso']);
const NEEDS_TEMA = new Set(['rename-tema', 'delete-tema', 'paste', 'open-pdf', 'view-doc', 'delete-doc', 'prepare', 'more', 'start', 'start-fails']);

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const name = el.dataset.action;
  const handler = actions[name];
  if (!handler) return;
  const m = model.findMateria(state, el.dataset.m);
  const t = model.findTema(m, el.dataset.t);
  if ((NEEDS_MATERIA.has(name) || NEEDS_TEMA.has(name)) && !m) return render();
  if (NEEDS_TEMA.has(name) && !t) return render();
  if (['answer-test', 'check-short', 'self', 'hint', 'give-up', 'run-code', 'check-code', 'ai-review', 'check-math', 'next', 'retry-fails'].includes(name) && !session) return go(hrefs.home());
  try {
    await handler({ el, m, t });
  } catch (err) {
    console.error(err);
    toast(err?.message || 'Algo ha fallado.', 5000);
  }
});

document.addEventListener('submit', async e => {
  const form = e.target;
  if (form.matches('[data-form="search"]')) {
    e.preventDefault();
    go(hrefs.buscar(form.q.value));
  } else if (form.matches('[data-form="instrucciones"]')) {
    e.preventDefault();
    const m = model.findMateria(state, form.dataset.m);
    if (!m) return;
    m.instrucciones = form.v.value.trim();
    await persist();
    toast('Preferencias guardadas. Se usarán la próxima vez que prepares un tema.');
  } else if (form.matches('[data-form="ia"]')) {
    e.preventDefault();
    state.ajustes = readSettingsForm(form);
    await persist();
    toast('Ajustes guardados.');
    render();
  }
});

async function gradePhotoAnswer(file) {
  const item = currentItem();
  toast('Corrigiendo tu foto…', 15000);
  try {
    const g = await gradePhoto(state.ajustes, { actividad: item, imagen: await blobToBase64(file), mime: file.type || 'image/jpeg' });
    const motivo = g.legible ? `${g.nota}/10. Resultado leído: ${g.resultadoLeido || '—'}.` : 'La foto no se lee bien; prueba con más luz.';
    setResult({ ok: g.correcta, final: true, motivo, comentario: g.comentario });
    toast('Foto corregida.');
  } catch (err) {
    toast(aiErrorMessage(err), 6000);
  }
}

async function importBackup(file) {
  try {
    const imported = validateImport(JSON.parse(await file.text()));
    if (state.materias.length && !await confirmDialog('¿Sustituir tus datos?', `La copia tiene ${imported.materias.length} asignaturas y reemplazará las ${state.materias.length} que tienes ahora.`, 'Importar')) return;
    state = { ...imported, ajustes: state.ajustes };
    session = null;
    await persist();
    toast('Copia importada.');
    go(hrefs.home());
  } catch (err) {
    toast(err instanceof SyntaxError ? 'El archivo no es un JSON válido.' : (err.message || 'No se pudo importar.'));
  }
}

document.addEventListener('change', async e => {
  const target = e.target;
  if (target.name === 'proveedor') {
    document.querySelectorAll('[data-sub]').forEach(s => { s.hidden = s.dataset.sub !== target.value; });
    return;
  }
  if (target.matches('[data-change="tipo"]')) {
    const m = model.findMateria(state, target.dataset.m);
    if (!m || !SUBJECT_TYPES[target.value]) return;
    m.tipo = target.value;
    if (m.analisis) m.analisis = { ...m.analisis, tipo: target.value, mezcla: { ...SUBJECT_TYPES[target.value].mezcla }, justificacion: 'Tipo elegido a mano.' };
    await persist();
    render();
    return;
  }
  if (target.matches('[data-upload]')) {
    const m = model.findMateria(state, target.dataset.m);
    await addFiles(m, model.findTema(m, target.dataset.t), [...target.files]);
    return;
  }
  if (target.matches('[data-photo]') && target.files[0] && session) {
    await gradePhotoAnswer(target.files[0]);
    return;
  }
  if (target.matches('[data-import]') && target.files[0]) {
    await importBackup(target.files[0]);
    target.value = '';
  }
});

let katexModule = null;
document.addEventListener('input', async e => {
  if (!e.target.matches('[data-math]')) return;
  const preview = app.querySelector('[data-preview]');
  const value = e.target.value.trim();
  if (!value) { preview.textContent = ''; return; }
  try {
    const math = await loadMath();
    const node = math.parse(normalizeMath(value));
    katexModule ??= (await import('../vendor/katex/katex.mjs')).default;
    preview.innerHTML = `Lo que entiendo: ${katexModule.renderToString(node.toTex(), { throwOnError: false })}`;
  } catch {
    preview.textContent = 'Todavía no entiendo esa expresión.';
  }
});

document.addEventListener('dragover', e => {
  const zone = e.target.closest?.('[data-drop]');
  if (zone) { e.preventDefault(); zone.classList.add('over'); }
});
document.addEventListener('dragleave', e => e.target.closest?.('[data-drop]')?.classList.remove('over'));
document.addEventListener('drop', e => {
  const zone = e.target.closest?.('[data-drop]');
  if (!zone) return;
  e.preventDefault();
  const m = model.findMateria(state, zone.dataset.m);
  addFiles(m, model.findTema(m, zone.dataset.t), [...e.dataTransfer.files]);
});

window.addEventListener('hashchange', render);

state = await loadState();
render();

