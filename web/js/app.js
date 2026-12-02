import { keyTerms, summarize, makeQuestions, normalizeText, scoreLabel, detectSubjectType, SUBJECT_TYPES, quickFlashcards, localShortQuestions, gradeShortLocal, splitSentences } from './core.js';
import { loadState, saveState, saveFile, getFile, deleteFile, validateImport, exportable, emptyState, uid } from './storage.js';
import { DEMOS } from './demo.js';
import { providerReady, providerLabel, canReadImages, listGeminiModels, pickDefaultModel, listOllamaModels, blobToBase64, AIError, onAIStatus } from './ai.js';
import { analyzeSubject, buildNotes, buildActivities, gradeShort, reviewCode, gradePhoto } from './tasks.js';
import { bankFor } from './bank.js';
import { localNotes } from './notes.js';
import { renderMarkdown, renderInline, enhance } from './markdown.js';
import { loadMath, checkMath } from './mathcheck.js';

const app = document.getElementById('app');
let state = emptyState();
let session = null;       // sesión de práctica en curso
let busy = null;          // tarea larga en curso { label, cards, index }

// ---------- utilidades ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = iso => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const kb = n => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const ai = () => providerReady(state.ajustes);
async function persist() { await saveState(state); }

function toast(msg, ms = 3000) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), ms);
}

const findMateria = id => state.materias.find(m => m.id === id);
const findTema = (m, id) => m?.temas.find(t => t.id === id);
const temaText = t => t.documentos.map(d => d.texto).join('\n\n');
const materiaTipo = m => m.tipo || 'teoria';
const typeName = tipo => SUBJECT_TYPES[tipo]?.nombre || 'Teoría';
const mezclaDe = m => m.analisis?.mezcla || SUBJECT_TYPES[materiaTipo(m)].mezcla;

function lastScore(t) {
  const last = t.intentos?.[t.intentos.length - 1];
  return last ? scoreLabel(last.aciertos, last.total) : 'Sin practicar';
}

const TIPO_ACT = { test: 'Test', corta: 'Respuesta corta', codigo: 'Código', ejercicio: 'Ejercicio' };

// ---------- carga con flashcards ----------
function loaderCards(t) {
  const cards = t?.flashcards?.length ? t.flashcards : quickFlashcards(t ? temaText(t) : '', 12);
  return cards.length ? cards : [{ frente: 'Mientras esperas', dorso: 'Repasa mentalmente los conceptos del tema: ¿podrías explicarlos sin mirar?' }];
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

function renderLoader() {
  const dlg = document.getElementById('loader');
  if (!busy) return;
  const card = busy.cards[busy.index % busy.cards.length];
  dlg.innerHTML = `
    <div class="loader">
      <div class="spinner" aria-hidden="true"></div>
      <p class="kicker">${esc(busy.label)}</p>
      <p class="meta">Mientras tanto, repasa con estas tarjetas:</p>
      <button class="flash ${busy.flipped ? 'flipped' : ''}" data-action="loader-flip">
        <span class="face front">${esc(card.frente)}</span>
        <span class="face back">${esc(card.dorso)}</span>
      </button>
      <div class="row center">
        <button class="btn ghost" data-action="loader-next">Siguiente tarjeta</button>
        <span class="meta">${(busy.index % busy.cards.length) + 1} / ${busy.cards.length}</span>
      </div>
    </div>`;
  if (!dlg.open) dlg.showModal();
}

function aiErrorMessage(e) {
  if (e instanceof AIError) return e.message;
  if (e instanceof TypeError) return 'No se pudo conectar con la IA. Revisa tu conexión o la configuración en Ajustes.';
  return e?.message || 'Algo ha fallado.';
}

// ---------- material para la IA ----------
async function materialFor(t, m) {
  const texto = temaText(t);
  const pdfs = [];
  if (state.ajustes.proveedor === 'gemini') {
    const words = texto.split(/\s+/).length;
    const pages = t.documentos.reduce((n, d) => n + (d.paginas || 0), 0) || 1;
    const poorText = words / pages < 80;
    if (materiaTipo(m) === 'matematicas' || poorText) {
      let total = 0;
      for (const d of t.documentos) {
        if (!d.archivo) continue;
        const blob = await getFile(d.archivo);
        if (!blob || total + blob.size > 15 * 1048576) continue;
        total += blob.size;
        pdfs.push(await blobToBase64(blob));
      }
    }
  }
  return { texto, pdfs };
}

// ---------- vistas ----------
function aiChip() {
  return `<a class="chip ${ai() ? 'on' : ''}" href="#/ajustes" title="Cambiar en Ajustes">${esc(ai() ? providerLabel(state.ajustes) : 'Sin IA · configúrala en Ajustes')}</a>`;
}

function viewHome() {
  if (!state.materias.length) {
    return `
      <section class="hero">
        <p class="kicker">Repaso para exámenes a partir de tus PDF</p>
        <h1>Sube tus apuntes. StudyFlow te los convierte en repaso.</h1>
        <p class="lead">Apuntes con índice y ejemplos, flashcards y la práctica que encaja con cada asignatura: test y preguntas cortas en teoría, código que se ejecuta y se corrige en programación, y ejercicios con resultado o foto en matemáticas.</p>
        <div class="row">
          <button class="btn" data-action="demo">Probar con ejemplos</button>
          <button class="btn ghost" data-action="new-materia">Crear mi primera asignatura</button>
        </div>
        <ol class="steps">
          <li><span>01</span>Crea la asignatura y sube los PDF de cada tema.</li>
          <li><span>02</span>La IA analiza la asignatura y elige cómo preguntarte.</li>
          <li><span>03</span>Repasa: apuntes, flashcards y práctica corregida.</li>
        </ol>
        <p class="meta">Sin IA también funciona: resumen, flashcards, test, preguntas cortas y ejercicios incluidos. Con una clave gratuita de Gemini se activa todo lo demás.</p>
      </section>`;
  }
  return `
    <section>
      <div class="head">
        <div><p class="kicker">Inicio</p><h1>Tus asignaturas</h1></div>
        <div class="row">${aiChip()}<button class="btn" data-action="new-materia">Nueva asignatura</button></div>
      </div>
      <form class="search" data-form="search"><input name="q" placeholder="Buscar en todos tus apuntes…" aria-label="Buscar en tus apuntes"><button class="btn ghost">Buscar</button></form>
      <div class="grid">
        ${state.materias.map(m => {
          const docs = m.temas.reduce((n, t) => n + t.documentos.length, 0);
          return `<a class="card" href="#/m/${m.id}">
            <span class="tag">${esc(typeName(materiaTipo(m)))}</span>
            <h3>${esc(m.nombre)}</h3>
            <p class="meta">${m.temas.length} temas · ${docs} documentos</p>
          </a>`;
        }).join('')}
      </div>
    </section>`;
}

function mezclaBar(mezcla) {
  const entries = Object.entries(mezcla).filter(([, v]) => v > 0);
  const total = entries.reduce((a, [, v]) => a + v, 0) || 1;
  return `<div class="mix">${entries.map(([k, v]) => `<span style="flex:${v}" title="${TIPO_ACT[k]} ${Math.round((v / total) * 100)} %"><b>${TIPO_ACT[k]}</b> ${Math.round((v / total) * 100)} %</span>`).join('')}</div>`;
}

function viewMateria(m) {
  const tipo = materiaTipo(m);
  const allActs = m.temas.reduce((n, t) => n + t.actividades.length, 0);
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / ${esc(m.nombre)}</nav>
      <div class="head">
        <div><p class="kicker">Asignatura</p><h1>${esc(m.nombre)}</h1></div>
        <div class="row">
          <button class="btn" data-action="repaso" data-m="${m.id}" ${allActs || m.temas.some(t => t.documentos.length) ? '' : 'disabled'}>Repaso de última hora</button>
          <button class="btn ghost" data-action="rename-materia" data-m="${m.id}">Renombrar</button>
          <button class="btn ghost danger" data-action="delete-materia" data-m="${m.id}">Eliminar</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>01</span> Cómo te pregunta</h2>
          <button class="btn ghost" data-action="analyze" data-m="${m.id}" ${m.temas.some(t => t.documentos.length) ? '' : 'disabled'}>${ai() ? 'Analizar con IA' : 'Detectar tipo'}</button>
        </div>
        <div class="split">
          <div>
            <label>Tipo de asignatura
              <select data-change="tipo" data-m="${m.id}">
                ${Object.entries(SUBJECT_TYPES).map(([k, v]) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${v.nombre}</option>`).join('')}
              </select>
            </label>
            ${mezclaBar(mezclaDe(m))}
            ${m.analisis?.justificacion ? `<p class="meta">${esc(m.analisis.justificacion)}</p>` : `<p class="meta">${m.tipo ? 'Tipo detectado a partir de tus apuntes.' : 'Sube algún PDF y detecto el tipo.'} ${ai() ? 'Pulsa «Analizar con IA» para un análisis más fino.' : ''}</p>`}
            ${m.analisis?.consejos?.length ? `<ul class="tips">${m.analisis.consejos.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
          </div>
          <form data-form="instrucciones" data-m="${m.id}">
            <label>Tus preferencias para la IA
              <textarea name="v" rows="5" placeholder="Por ejemplo: «pregúntame como en el examen de febrero, con ejercicios de bucles y diccionarios», «más preguntas cortas», «no me pongas ejercicios de recursividad».">${esc(m.instrucciones)}</textarea>
            </label>
            <button class="btn ghost" type="submit">Guardar preferencias</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>02</span> Temas</h2><button class="btn" data-action="new-tema" data-m="${m.id}">Nuevo tema</button></div>
        ${m.temas.length ? `<div class="list">
          ${m.temas.map(t => `<a class="item" href="#/m/${m.id}/t/${t.id}">
            <div><h3>${esc(t.nombre)}</h3><p class="meta">${t.documentos.length} documentos · ${t.actividades.length} actividades · ${t.apuntes ? 'apuntes listos' : 'sin apuntes'}</p></div>
            <span class="score">${esc(lastScore(t))}</span>
          </a>`).join('')}
        </div>` : `<div class="empty">Crea el primer tema para subir sus PDF.</div>`}
      </div>
    </section>`;
}

function tabs(m, t, active) {
  const list = [['docs', 'Documentos'], ['apuntes', 'Apuntes'], ['flashcards', 'Flashcards'], ['practica', 'Practicar']];
  return `<nav class="tabs">${list.map(([k, v]) => `<a href="#/m/${m.id}/t/${t.id}/${k}" class="${k === active ? 'active' : ''}">${v}</a>`).join('')}</nav>`;
}

function viewTema(m, t, tab = 'docs') {
  const hasText = t.documentos.length > 0;
  let body = '';
  if (tab === 'docs') {
    body = `
      <div class="panel">
        <div class="panel-head"><h2>Documentos del tema</h2>
          <div class="row">
            <label class="btn">Subir PDF<input type="file" accept="application/pdf,.pdf,.txt,.md" multiple hidden data-upload data-m="${m.id}" data-t="${t.id}"></label>
            <button class="btn ghost" data-action="paste" data-m="${m.id}" data-t="${t.id}">Pegar texto</button>
          </div>
        </div>
        ${hasText ? `<ul class="docs">${t.documentos.map(d => `<li>
            <div><strong>${esc(d.nombre)}</strong><span class="meta">${d.paginas ? `${d.paginas} págs. · ` : ''}${d.tamano ? `${kb(d.tamano)} · ` : ''}${d.texto.split(/\s+/).length} palabras · ${fecha(d.fecha)}</span></div>
            <div class="row">${d.archivo ? `<button class="link" data-action="open-pdf" data-m="${m.id}" data-t="${t.id}" data-d="${d.id}">Abrir PDF</button>` : ''}
            <button class="link" data-action="view-doc" data-m="${m.id}" data-t="${t.id}" data-d="${d.id}">Ver texto</button>
            <button class="link danger" data-action="delete-doc" data-m="${m.id}" data-t="${t.id}" data-d="${d.id}">Quitar</button></div>
          </li>`).join('')}</ul>` : `<div class="empty drop" data-drop data-m="${m.id}" data-t="${t.id}">Arrastra aquí los PDF del tema.</div>`}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Preparar el tema</h2>
          <button class="btn" data-action="prepare" data-m="${m.id}" data-t="${t.id}" ${hasText ? '' : 'disabled'}>${t.apuntes ? 'Volver a preparar' : 'Preparar apuntes y práctica'}</button>
        </div>
        <p class="meta">${ai() ? `Con ${esc(providerLabel(state.ajustes))}: apuntes con índice, ejemplos y diagramas, flashcards y actividades de tipo ${esc(typeName(materiaTipo(m)).toLowerCase())}.` : 'Sin IA: resumen, conceptos clave, flashcards, test y preguntas cortas, más los ejercicios incluidos si es de programación o matemáticas.'}</p>
      </div>`;
  } else if (tab === 'apuntes') {
    body = t.apuntes ? `
      <div class="notes-wrap">
        <aside class="toc" data-toc></aside>
        <article class="notes" data-notes></article>
      </div>
      <p class="meta">${t.apuntes.origen === 'ia' ? `Generados con ${esc(t.apuntes.proveedor || 'IA')}` : 'Generados en tu navegador'} el ${fecha(t.apuntes.fecha)}. Revisa siempre con tus apuntes originales.</p>`
      : `<div class="empty">Todavía no hay apuntes. ${hasText ? `<button class="link" data-action="prepare" data-m="${m.id}" data-t="${t.id}">Prepararlos ahora</button>` : 'Sube primero algún PDF.'}</div>`;
  } else if (tab === 'flashcards') {
    const cards = t.flashcards?.length ? t.flashcards : quickFlashcards(temaText(t), 15);
    body = cards.length ? `<div class="cards-grid">${cards.map(c => `<button class="flash small" data-action="flip"><span class="face front">${esc(c.frente)}</span><span class="face back">${esc(c.dorso)}</span></button>`).join('')}</div><p class="meta">Pulsa una tarjeta para darle la vuelta.</p>`
      : `<div class="empty">Sube algún documento para crear flashcards.</div>`;
  } else {
    const counts = t.actividades.reduce((acc, a) => ({ ...acc, [a.tipo]: (acc[a.tipo] || 0) + 1 }), {});
    body = `
      <div class="panel">
        <div class="panel-head"><h2>Actividades del tema</h2>
          <div class="row">
            <button class="btn" data-action="start" data-m="${m.id}" data-t="${t.id}" ${t.actividades.length ? '' : 'disabled'}>Empezar</button>
            ${t.fallos.length ? `<button class="btn ghost" data-action="start-fails" data-m="${m.id}" data-t="${t.id}">Repasar fallos (${t.fallos.length})</button>` : ''}
            <button class="btn ghost" data-action="more" data-m="${m.id}" data-t="${t.id}" ${hasText ? '' : 'disabled'}>${ai() ? 'Generar más con IA' : 'Regenerar'}</button>
          </div>
        </div>
        ${t.actividades.length ? `<p>${Object.entries(counts).map(([k, v]) => `<span class="pill">${v} · ${TIPO_ACT[k]}</span>`).join(' ')}</p>` : `<div class="empty">Prepara el tema para tener actividades.</div>`}
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Tu progreso</h2></div>
        ${t.intentos.length ? `<div class="history">${t.intentos.slice(-10).map(i => {
          const pct = Math.round((i.aciertos / i.total) * 100);
          return `<div class="bar" title="${fecha(i.fecha)} · ${i.aciertos}/${i.total}"><i style="height:${Math.max(6, pct)}%"></i><span>${pct}%</span></div>`;
        }).join('')}</div><p class="meta">Último intento: ${esc(lastScore(t))}.</p>` : `<div class="empty">Aún no has practicado este tema.</div>`}
      </div>`;
  }
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / <a href="#/m/${m.id}">${esc(m.nombre)}</a> / ${esc(t.nombre)}</nav>
      <div class="head">
        <div><p class="kicker">${esc(typeName(materiaTipo(m)))}</p><h1>${esc(t.nombre)}</h1></div>
        <div class="row">
          <button class="btn ghost" data-action="rename-tema" data-m="${m.id}" data-t="${t.id}">Renombrar</button>
          <button class="btn ghost danger" data-action="delete-tema" data-m="${m.id}" data-t="${t.id}">Eliminar</button>
        </div>
      </div>
      ${tabs(m, t, tab)}
      ${body}
    </section>`;
}

function viewSearch(q) {
  const term = q.trim();
  const results = [];
  if (term.length >= 2) {
    const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const f = fold(term);
    for (const m of state.materias) for (const t of m.temas) for (const d of t.documentos) {
      const sentences = splitSentences(d.texto).filter(s => fold(s).includes(f)).slice(0, 3);
      if (sentences.length) results.push({ m, t, d, sentences });
    }
  }
  const mark = s => esc(s).replace(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), x => `<mark>${x}</mark>`);
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / Buscar</nav>
      <form class="search" data-form="search"><input name="q" value="${esc(term)}" placeholder="Buscar en todos tus apuntes…" aria-label="Buscar"><button class="btn">Buscar</button></form>
      ${term.length < 2 ? '<div class="empty">Escribe al menos dos letras.</div>' : results.length ? results.map(r => `
        <div class="panel result">
          <p class="kicker">${esc(r.m.nombre)} · ${esc(r.t.nombre)}</p>
          <h3><a href="#/m/${r.m.id}/t/${r.t.id}/docs">${esc(r.d.nombre)}</a></h3>
          ${r.sentences.map(s => `<p>${mark(s)}</p>`).join('')}
        </div>`).join('') : `<div class="empty">No aparece «${esc(term)}» en tus apuntes.</div>`}
    </section>`;
}

// ---------- sesión de práctica ----------
function viewSession() {
  const s = session;
  const back = s.temaId ? `#/m/${s.materiaId}/t/${s.temaId}/practica` : `#/m/${s.materiaId}`;
  if (s.index >= s.items.length) {
    const fallos = s.items.map((item, i) => ({ item, r: s.results[i] })).filter(x => !x.r?.ok);
    return `
      <section class="quiz">
        <nav class="crumbs"><a href="${back}">Volver</a> / Resultado</nav>
        <p class="kicker">${esc(s.titulo)}</p>
        <h1>${s.results.filter(r => r?.ok).length} de ${s.items.length}</h1>
        <p class="lead">${fallos.length ? 'Estas son las que debes repasar:' : 'Todo bien. Vuelve a probar en unos días para fijarlo.'}</p>
        ${fallos.map(({ item }) => `<div class="review"><span class="pill">${TIPO_ACT[item.tipo]}</span><div class="md">${renderInline(item.enunciado)}</div></div>`).join('')}
        <div class="row">
          ${fallos.length ? `<button class="btn" data-action="retry-fails">Repetir los fallos</button>` : ''}
          <a class="btn ghost" href="${back}">Terminar</a>
        </div>
      </section>`;
  }
  const item = s.items[s.index];
  const r = s.results[s.index];
  let body = '';
  if (item.tipo === 'test') {
    body = `<div class="options">${item.opciones.map((o, i) => {
      let cls = '';
      if (r) cls = i === item.correcta ? 'correct' : (i === r.elegida ? 'wrong' : 'dim');
      return `<button class="option ${cls}" data-action="answer-test" data-i="${i}" ${r ? 'disabled' : ''}><span>${'ABCD'[i]}</span><span class="md">${renderInline(o)}</span></button>`;
    }).join('')}</div>
    ${r ? `<div class="feedback ${r.ok ? 'ok' : 'ko'}"><strong>${r.ok ? 'Correcto.' : 'No es correcta.'}</strong>${item.explicacion ? `<div class="md">${renderInline(item.explicacion)}</div>` : ''}${item.fuente ? `<p>En tus apuntes: «${esc(item.fuente)}»</p>` : ''}</div>` : ''}`;
  } else if (item.tipo === 'corta') {
    body = `
      <textarea class="answer" data-answer rows="4" placeholder="Responde con tus palabras…" ${r ? 'disabled' : ''}>${esc(r?.respuesta || '')}</textarea>
      ${r ? `<div class="feedback ${r.ok ? 'ok' : 'ko'}">
          <strong>${r.decidido ? (r.ok ? 'Marcada como sabida.' : 'Marcada para repasar.') : `${r.nota !== undefined ? `${r.nota}/10 · ` : ''}${r.ok ? 'Bien.' : 'Le falta.'}`}</strong>
          <p>${esc(r.comentario || '')}</p>
          <details open><summary>Respuesta modelo</summary><div class="md">${renderInline(item.respuestaModelo)}</div></details>
          ${r.autoevaluable && !r.decidido ? `<div class="row"><span class="meta">Corrección aproximada sin IA. ¿Tú qué dices?</span><button class="btn ghost" data-action="self" data-ok="1">La sabía</button><button class="btn ghost" data-action="self" data-ok="0">No la sabía</button></div>` : ''}
        </div>` : `<button class="btn" data-action="check-short">Corregir</button>`}`;
  } else if (item.tipo === 'codigo') {
    const code = s.drafts[item.id] ?? item.plantilla ?? '';
    body = `
      <div class="code-head"><span class="pill">${item.lenguaje === 'r' ? 'R' : 'Python'}</span><span class="meta">${item.pruebas.length} pruebas. Vale cualquier solución que las pase.</span></div>
      <textarea class="code" data-code spellcheck="false" rows="12" ${r?.final ? 'disabled' : ''}>${esc(code)}</textarea>
      <details class="stdin"><summary>Probar con mis propios datos</summary><textarea data-stdin rows="2" placeholder="Lo que escribirías por teclado, una línea por dato"></textarea><button class="btn ghost" data-action="run-code">Ejecutar</button><pre class="console" data-console></pre></details>
      <div class="row">
        ${r?.final ? '' : `<button class="btn" data-action="check-code">Comprobar</button>`}
        ${item.pistas?.length && !r?.final ? `<button class="btn ghost" data-action="hint">Pista (${Math.min(s.hints[item.id] || 0, item.pistas.length)}/${item.pistas.length})</button>` : ''}
        ${!r?.final ? `<button class="btn ghost" data-action="give-up">Ver solución</button>` : ''}
      </div>
      ${(s.hints[item.id] || 0) > 0 ? `<div class="hints">${item.pistas.slice(0, s.hints[item.id]).map(p => `<p>Pista: ${renderInline(p)}</p>`).join('')}</div>` : ''}
      ${r?.tests ? `<ul class="tests">${r.tests.map(x => `<li class="${x.ok ? 'ok' : 'ko'}"><strong>${x.ok ? 'Bien' : 'Falla'}</strong> ${esc(x.descripcion)}${x.detalle ? `<span class="meta">${esc(x.detalle)}</span>` : ''}</li>`).join('')}</ul>` : ''}
      ${r?.comentario ? `<div class="feedback">${renderInline(r.comentario)}</div>` : ''}
      ${r?.final && !r.ok && item.solucion ? `<details open><summary>Una solución posible</summary><pre><code>${esc(item.solucion)}</code></pre></details>` : ''}
      ${r?.tests && ai() && !r.comentario ? `<button class="link" data-action="ai-review">Pedir comentario a la IA</button>` : ''}`;
  } else if (item.tipo === 'ejercicio') {
    body = `
      <div class="row result-row">
        <input class="answer" data-math placeholder="Tu resultado, p. ej. 3/4, 2*x+1 o [[1,2],[3,4]]" value="${esc(r?.respuesta || '')}" ${r?.final ? 'disabled' : ''}>
        ${r?.final ? '' : `<button class="btn" data-action="check-math">Comprobar</button>`}
      </div>
      <p class="meta" data-preview></p>
      <div class="row">
        ${!r?.final && canReadImages(state.ajustes) && ai() ? `<label class="btn ghost">Corregir con una foto<input type="file" accept="image/*" capture="environment" hidden data-photo></label>` : ''}
        ${item.pistas?.length && !r?.final ? `<button class="btn ghost" data-action="hint">Pista (${Math.min(s.hints[item.id] || 0, item.pistas.length)}/${item.pistas.length})</button>` : ''}
        ${!r?.final ? `<button class="btn ghost" data-action="give-up">Ver solución</button>` : ''}
      </div>
      ${(s.hints[item.id] || 0) > 0 ? `<div class="hints">${item.pistas.slice(0, s.hints[item.id]).map(p => `<p>Pista: ${renderInline(p)}</p>`).join('')}</div>` : ''}
      ${r ? `<div class="feedback ${r.ok ? 'ok' : 'ko'}"><strong>${r.ok ? 'Correcto.' : r.final ? 'Solución:' : 'Todavía no.'}</strong> ${esc(r.motivo || '')}${r.comentario ? `<div class="md">${renderInline(r.comentario)}</div>` : ''}</div>` : ''}
      ${r?.final && item.solucion ? `<div class="md solution">${renderMarkdown(item.solucion).html}</div><p class="meta">Resultado: <code>${esc(item.resultado)}</code></p>` : ''}`;
  }
  const done = item.tipo === 'test' ? Boolean(r) : item.tipo === 'corta' ? Boolean(r && (!r.autoevaluable || r.decidido)) : Boolean(r?.final);
  return `
    <section class="quiz ${item.tipo === 'codigo' ? 'wide' : ''}">
      <nav class="crumbs"><a href="${back}">Salir</a> / ${esc(s.titulo)}</nav>
      <div class="progress"><i style="width:${(s.index / s.items.length) * 100}%"></i></div>
      <p class="kicker">${s.index + 1} de ${s.items.length} · ${TIPO_ACT[item.tipo]}${item.origen === 'banco' ? ' · ejercicio incluido' : ''}</p>
      <div class="question md">${item.tipo === 'test' && item.enunciado.includes('_____') ? esc(item.enunciado).replace(/_____/g, '<span class="blank">_____</span>') : renderMarkdown(item.enunciado).html}</div>
      ${body}
      ${done ? `<button class="btn next" data-action="next">${s.index + 1 === s.items.length ? 'Ver resultado' : 'Siguiente'}</button>` : ''}
    </section>`;
}

function viewAjustes() {
  const a = state.ajustes;
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / Ajustes</nav>
      <div class="head"><div><p class="kicker">Ajustes</p><h1>IA y datos</h1></div>${aiChip()}</div>
      <div class="panel">
        <div class="panel-head"><h2><span>01</span> Inteligencia artificial</h2></div>
        <form class="form" data-form="ia">
          <fieldset class="choice">
            <label><input type="radio" name="proveedor" value="gemini" ${a.proveedor === 'gemini' ? 'checked' : ''}> <b>Gemini</b> (recomendado) · gratis con tu propia clave</label>
            <label><input type="radio" name="proveedor" value="ollama" ${a.proveedor === 'ollama' ? 'checked' : ''}> <b>Ollama</b> · modelo en tu ordenador, privado</label>
            <label><input type="radio" name="proveedor" value="local" ${a.proveedor === 'local' ? 'checked' : ''}> <b>Sin IA</b> · solo el generador del navegador</label>
          </fieldset>
          <div class="sub" data-sub="gemini" ${a.proveedor === 'gemini' ? '' : 'hidden'}>
            <ol class="howto">
              <li>Entra en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> con tu cuenta de Google.</li>
              <li>Pulsa «Create API key» y copia la clave. No hace falta tarjeta.</li>
              <li>Pégala aquí y pulsa «Conectar».</li>
            </ol>
            <label>Clave de Gemini<input name="geminiClave" type="password" autocomplete="off" value="${esc(a.geminiClave)}" placeholder="AIza…"></label>
            <label>Modelo<select name="geminiModelo">${a.geminiModelo ? `<option>${esc(a.geminiModelo)}</option>` : '<option value="">Pulsa «Conectar» para ver los modelos</option>'}</select></label>
            <p class="meta">La clave se guarda solo en este navegador y no se incluye en las copias que descargas. En el plan gratuito, Google puede usar lo que envías para mejorar sus productos: no subas documentos con datos personales.</p>
          </div>
          <div class="sub" data-sub="ollama" ${a.proveedor === 'ollama' ? '' : 'hidden'}>
            <label>Dirección<input name="ollamaUrl" value="${esc(a.ollamaUrl)}"></label>
            <label>Modelo<input name="ollamaModelo" value="${esc(a.ollamaModelo)}" list="ollama-models" placeholder="qwen2.5:7b"></label>
            <datalist id="ollama-models"></datalist>
            <p class="meta">Arranca Ollama permitiendo esta web: <code>OLLAMA_ORIGINS=${esc(location.origin)} ollama serve</code>. Para corregir fotos usa un modelo con visión (por ejemplo, uno «-vl»).</p>
          </div>
          <div class="row"><button class="btn" type="submit">Guardar</button><button class="btn ghost" type="button" data-action="connect">Conectar y probar</button></div>
        </form>
      </div>
      <div class="panel">
        <div class="panel-head"><h2><span>02</span> Tus datos</h2></div>
        <p>Asignaturas, PDF y resultados se guardan en este navegador. Descarga una copia para pasarla a otro dispositivo o compartir tus apuntes preparados con compañeros.</p>
        <div class="row">
          <button class="btn" data-action="export">Descargar copia</button>
          <label class="btn ghost">Importar copia<input type="file" accept="application/json,.json" hidden data-import></label>
          <button class="btn ghost danger" data-action="reset">Borrar todo</button>
        </div>
        <p class="meta">La copia incluye texto, apuntes y actividades, pero no los PDF originales ni tu clave.</p>
      </div>
    </section>`;
}

// ---------- router ----------
function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(query || '') };
}

async function render() {
  const { parts, params } = route();
  let html;
  let notes = null;
  if (parts[0] === 'ajustes') html = viewAjustes();
  else if (parts[0] === 'buscar') html = viewSearch(params.get('q') || '');
  else if (parts[0] === 'practica' && session) html = viewSession();
  else if (parts[0] === 'm') {
    const m = findMateria(parts[1]);
    const t = findTema(m, parts[3]);
    if (!m) html = viewHome();
    else if (t) { html = viewTema(m, t, parts[4] || 'docs'); if ((parts[4] || 'docs') === 'apuntes' && t.apuntes) notes = t.apuntes.markdown; }
    else html = viewMateria(m);
  } else html = viewHome();
  app.innerHTML = html;
  document.querySelectorAll('body > [id^="dmmd-"], body > svg[id^="mmd-"], body > [id^="mermaid-"]').forEach(el => el.remove());
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.getAttribute('href') === `#/${parts[0] === 'ajustes' ? 'ajustes' : ''}`));
  if (notes) {
    const { html: notesHtml, headings } = renderMarkdown(notes);
    const el = app.querySelector('[data-notes]');
    el.innerHTML = notesHtml;
    app.querySelector('[data-toc]').innerHTML = `<p class="kicker">Índice</p>${headings.map(h => `<a class="d${h.depth}" href="#${h.id}" data-jump="${h.id}">${esc(h.text)}</a>`).join('')}`;
    enhance(el);
  }
  app.querySelectorAll('.question.md, .md').forEach(el => { if (el.closest('[data-notes]')) return; enhance(el); });
  if (parts[0] === 'practica' && session?.items[session.index]?.tipo === 'codigo') setupEditor();
  if (parts[0] === 'practica' && session?.items[session.index]?.tipo === 'ejercicio') loadMath().catch(() => {});
  if (parts[0] !== 'practica') window.scrollTo({ top: 0 });
}
window.addEventListener('hashchange', render);
// Navega sin pintar dos veces: si el hash no cambia, se pinta a mano; si cambia, lo hace hashchange.
function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function setupEditor() {
  const ta = app.querySelector('[data-code]');
  if (!ta) return;
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const { selectionStart: a, selectionEnd: b, value } = ta;
      ta.value = `${value.slice(0, a)}    ${value.slice(b)}`;
      ta.selectionStart = ta.selectionEnd = a + 4;
    }
  });
  ta.addEventListener('input', () => { session.drafts[session.items[session.index].id] = ta.value; });
}

// ---------- acciones ----------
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

function showText(title, content) {
  const dlg = document.getElementById('modal');
  dlg.innerHTML = `<form method="dialog" class="wide"><h2>${esc(title)}</h2><pre class="text">${esc(content)}</pre><div class="row end"><button class="btn">Cerrar</button></div></form>`;
  dlg.showModal();
}

async function showPdf(doc) {
  const blob = await getFile(doc.archivo);
  if (!blob) return toast('Este PDF no está guardado en este navegador.');
  const url = URL.createObjectURL(blob);
  const dlg = document.getElementById('modal');
  dlg.innerHTML = `<form method="dialog" class="pdf"><div class="row between"><h2>${esc(doc.nombre)}</h2><div class="row"><a class="btn ghost" href="${url}" target="_blank" rel="noopener">Abrir en otra pestaña</a><button class="btn">Cerrar</button></div></div><object data="${url}" type="application/pdf"><p>Tu navegador no muestra PDF aquí. <a href="${url}" target="_blank">Ábrelo en otra pestaña</a>.</p></object></form>`;
  dlg.onclose = () => URL.revokeObjectURL(url);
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
      const words = texto.split(/\s+/).filter(Boolean).length;
      if (words < 30 && !(isPdf && state.ajustes.proveedor === 'gemini')) {
        toast(`${file.name}: no tiene texto seleccionable (¿es un escaneo?). Con Gemini se puede leer igualmente.`, 5000);
        continue;
      }
      const doc = { id: uid(), nombre: file.name, texto, paginas, tamano: file.size, fecha: new Date().toISOString(), archivo: null };
      if (isPdf) { doc.archivo = doc.id; await saveFile(doc.id, file); }
      t.documentos.push(doc);
      toast(`${file.name} añadido.`);
    } catch (e) {
      console.error(e);
      toast(`No se pudo leer ${file.name}.`);
    }
  }
  if (!m.tipo) m.tipo = detectSubjectType(m.temas.map(temaText).join('\n'));
  await persist();
  render();
}

function localActivities(m, t) {
  const text = temaText(t);
  const tipo = materiaTipo(m);
  const acts = [
    ...makeQuestions(text, { count: 8, seed: t.id + Date.now() }).map(q => ({ ...q, tipo: 'test' })),
    ...localShortQuestions(text, { count: 3 }),
    ...bankFor(tipo, 6),
  ];
  return acts;
}

async function prepare(m, t, { onlyActivities = false } = {}) {
  if (!ai()) {
    if (!onlyActivities) {
      const notes = localNotes(t.nombre, temaText(t));
      t.apuntes = { markdown: notes.markdown, origen: 'local', fecha: new Date().toISOString() };
      t.flashcards = notes.flashcards;
    }
    t.actividades = localActivities(m, t);
    await persist();
    go(`#/m/${m.id}/t/${t.id}/${onlyActivities ? 'practica' : 'apuntes'}`);
    return;
  }
  const avisos = [];
  await withLoader('Leyendo tus apuntes…', t, async step => {
    if (state.ajustes.proveedor === 'gemini' && !state.ajustes.geminiModelos?.length) {
      try { state.ajustes.geminiModelos = await listGeminiModels(state.ajustes.geminiClave); await persist(); } catch { /* se sigue con el modelo elegido */ }
    }
    const material = await materialFor(t, m);
    const ctx = { tema: t.nombre, materia: m.nombre, tipo: materiaTipo(m), instrucciones: m.instrucciones, material };
    if (!onlyActivities) {
      step('Preparando apuntes con índice y ejemplos…');
      try {
        const notes = await buildNotes(state.ajustes, ctx);
        t.apuntes = { markdown: notes.markdown, origen: 'ia', proveedor: providerLabel(state.ajustes, { used: true }), fecha: new Date().toISOString() };
        if (notes.flashcards.length) { t.flashcards = notes.flashcards; if (busy) { busy.cards = notes.flashcards; busy.index = 0; } }
      } catch (e) {
        console.error(e);
        avisos.push(`Apuntes: ${aiErrorMessage(e)}`);
        const notes = localNotes(t.nombre, temaText(t));
        if (!t.apuntes || t.apuntes.origen !== 'ia') t.apuntes = { markdown: notes.markdown, origen: 'local', fecha: new Date().toISOString() };
        if (!t.flashcards?.length) t.flashcards = notes.flashcards;
      }
      await persist();
    }
    step(`Creando actividades de ${typeName(materiaTipo(m)).toLowerCase()}…`);
    try {
      const acts = await buildActivities(state.ajustes, { ...ctx, mezcla: mezclaDe(m), cantidad: 10, fallos: t.fallos });
      if (!acts.length) throw new Error('La IA no devolvió actividades válidas.');
      t.actividades = onlyActivities ? [...acts, ...t.actividades].slice(0, 40) : acts;
    } catch (e) {
      console.error(e);
      avisos.push(`Actividades: ${aiErrorMessage(e)}`);
      if (!t.actividades.length || !onlyActivities) t.actividades = localActivities(m, t);
    }
    await persist();
  });
  if (avisos.length) toast(`${avisos[0]} Mientras tanto tienes la versión del navegador.`, 9000);
  go(`#/m/${m.id}/t/${t.id}/${onlyActivities ? 'practica' : 'apuntes'}`);
}

function startSession({ m, t = null, items, titulo }) {
  session = {
    materiaId: m.id, temaId: t?.id || null, titulo,
    items: [...items].sort(() => Math.random() - 0.5),
    index: 0, results: [], drafts: {}, hints: {},
  };
  go('#/practica');
}

async function finishSession() {
  const s = session;
  const m = findMateria(s.materiaId);
  if (!m) return;
  const byTema = new Map();
  for (const [i, item] of s.items.entries()) {
    const t = item._tema ? findTema(m, item._tema) : findTema(m, s.temaId);
    if (!t) continue;
    const r = s.results[i];
    const entry = byTema.get(t) || { aciertos: 0, total: 0 };
    entry.total++;
    if (r?.ok) entry.aciertos++;
    byTema.set(t, entry);
    const label = item.enunciado.replace(/[$\\]/g, '').slice(0, 140);
    if (r && !r.ok && !t.fallos.includes(label)) t.fallos.push(label);
    if (r?.ok) t.fallos = t.fallos.filter(f => f !== label);
    t.fallos = t.fallos.slice(-30);
  }
  for (const [t, e] of byTema) t.intentos.push({ fecha: new Date().toISOString(), ...e });
  await persist();
}

function currentItem() { return session.items[session.index]; }
function setResult(r) { session.results[session.index] = { ...(session.results[session.index] || {}), ...r }; render(); }

async function loadDemo() {
  const { DEMOS: demos } = await import('./demo.js');
  for (const demo of demos) {
    const materia = { id: uid(), nombre: demo.nombre, tipo: demo.tipo, analisis: null, instrucciones: '', temas: [] };
    for (const tema of demo.temas) {
      const t = { id: uid(), nombre: tema.nombre, documentos: [{ id: uid(), nombre: tema.documento, texto: tema.texto, paginas: 0, tamano: tema.texto.length, fecha: new Date().toISOString(), archivo: null }], intentos: [], fallos: [], flashcards: [], actividades: [], apuntes: null };
      const notes = localNotes(t.nombre, tema.texto);
      t.apuntes = { markdown: notes.markdown, origen: 'local', fecha: new Date().toISOString() };
      t.flashcards = notes.flashcards;
      materia.temas.push(t);
      t.actividades = localActivities(materia, t);
    }
    state.materias.push(materia);
  }
  await persist();
  location.hash = '#/';
  render();
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const m = findMateria(el.dataset.m);
  const t = findTema(m, el.dataset.t);
  switch (el.dataset.action) {
    case 'loader-flip': busy.flipped = !busy.flipped; return renderLoader();
    case 'loader-next': busy.index++; busy.flipped = false; return renderLoader();
    case 'flip': return el.classList.toggle('flipped');
    case 'demo': return loadDemo();
    case 'new-materia': {
      const nombre = await modal({ title: 'Nueva asignatura', body: 'Por ejemplo, «Cálculo I» o «Introducción a la Programación».' });
      if (!nombre) return;
      const nueva = { id: uid(), nombre, tipo: null, analisis: null, instrucciones: '', temas: [] };
      state.materias.push(nueva); await persist(); location.hash = `#/m/${nueva.id}`; return;
    }
    case 'rename-materia': {
      const nombre = await modal({ title: 'Renombrar asignatura', value: m.nombre });
      if (nombre) { m.nombre = nombre; await persist(); render(); } return;
    }
    case 'delete-materia': {
      if (!await modal({ title: `¿Eliminar «${m.nombre}»?`, body: 'Se borrarán sus temas, PDF y resultados de este navegador.', confirm: 'Eliminar', input: false })) return;
      for (const tt of m.temas) for (const d of tt.documentos) if (d.archivo) await deleteFile(d.archivo);
      state.materias = state.materias.filter(x => x !== m); await persist(); location.hash = '#/'; return;
    }
    case 'analyze': {
      const texto = m.temas.map(temaText).join('\n\n');
      if (!ai()) { m.tipo = detectSubjectType(texto); await persist(); render(); return toast(`Tipo detectado: ${typeName(m.tipo)}.`); }
      try {
        const r = await withLoader('Analizando la asignatura…', m.temas.find(x => x.documentos.length), () => analyzeSubject(state.ajustes, { nombre: m.nombre, texto, instrucciones: m.instrucciones }));
        m.analisis = r; m.tipo = r.tipo; await persist(); render();
      } catch (err) { toast(aiErrorMessage(err), 6000); }
      return;
    }
    case 'new-tema': {
      const nombre = await modal({ title: 'Nuevo tema', body: 'Por ejemplo, «Tema 3 · Derivadas».' });
      if (!nombre) return;
      const nuevo = { id: uid(), nombre, documentos: [], intentos: [], fallos: [], flashcards: [], actividades: [], apuntes: null };
      m.temas.push(nuevo); await persist(); location.hash = `#/m/${m.id}/t/${nuevo.id}`; return;
    }
    case 'rename-tema': {
      const nombre = await modal({ title: 'Renombrar tema', value: t.nombre });
      if (nombre) { t.nombre = nombre; await persist(); render(); } return;
    }
    case 'delete-tema': {
      if (!await modal({ title: `¿Eliminar «${t.nombre}»?`, body: 'Se borrarán sus PDF y resultados.', confirm: 'Eliminar', input: false })) return;
      for (const d of t.documentos) if (d.archivo) await deleteFile(d.archivo);
      m.temas = m.temas.filter(x => x !== t); await persist(); location.hash = `#/m/${m.id}`; return;
    }
    case 'paste': {
      const r = await modal({ title: 'Pegar apuntes', textarea: true, confirm: 'Añadir' });
      if (!r || r.texto.trim().split(/\s+/).length < 30) { if (r) toast('Pega al menos unas 30 palabras.'); return; }
      t.documentos.push({ id: uid(), nombre: r.nombre || 'Apuntes pegados', texto: normalizeText(r.texto), paginas: 0, tamano: r.texto.length, fecha: new Date().toISOString(), archivo: null });
      if (!m.tipo) m.tipo = detectSubjectType(temaText(t));
      await persist(); render(); return;
    }
    case 'open-pdf': return showPdf(t.documentos.find(d => d.id === el.dataset.d));
    case 'view-doc': { const d = t.documentos.find(x => x.id === el.dataset.d); return showText(d.nombre, d.texto); }
    case 'delete-doc': {
      const d = t.documentos.find(x => x.id === el.dataset.d);
      if (d?.archivo) await deleteFile(d.archivo);
      t.documentos = t.documentos.filter(x => x !== d); await persist(); render(); return;
    }
    case 'prepare': return prepare(m, t);
    case 'more': return prepare(m, t, { onlyActivities: true });
    case 'start': return startSession({ m, t, items: t.actividades.slice(0, 15), titulo: t.nombre });
    case 'start-fails': {
      const items = t.actividades.filter(a => t.fallos.includes(a.enunciado.replace(/[$\\]/g, '').slice(0, 140)));
      return items.length ? startSession({ m, t, items, titulo: `${t.nombre} · fallos` }) : toast('Las actividades que fallaste ya no están; genera nuevas.');
    }
    case 'repaso': {
      const pool = [];
      for (const tt of m.temas) {
        if (!tt.actividades.length && tt.documentos.length) tt.actividades = localActivities(m, tt);
        const fails = new Set(tt.fallos);
        for (const a of tt.actividades) pool.push({ ...a, _tema: tt.id, _fallo: fails.has(a.enunciado.replace(/[$\\]/g, '').slice(0, 140)) });
      }
      pool.sort((a, b) => (b._fallo - a._fallo) || (Math.random() - 0.5));
      await persist();
      return startSession({ m, items: pool.slice(0, 12), titulo: `Repaso de última hora · ${m.nombre}` });
    }
    // --- práctica ---
    case 'answer-test': {
      const item = currentItem();
      const elegida = Number(el.dataset.i);
      return setResult({ ok: elegida === item.correcta, elegida, final: true });
    }
    case 'check-short': {
      const item = currentItem();
      const respuesta = app.querySelector('[data-answer]').value.trim();
      if (!respuesta) return toast('Escribe tu respuesta.');
      if (ai()) {
        el.disabled = true; el.textContent = 'Corrigiendo…';
        try {
          const g = await gradeShort(state.ajustes, { pregunta: item, respuesta });
          return setResult({ ok: g.correcta, nota: g.nota, comentario: g.comentario + (g.ideasFaltan?.length ? ` Faltaría: ${g.ideasFaltan.join(', ')}.` : ''), respuesta, final: true });
        } catch (err) { toast(`${aiErrorMessage(err)} Uso la corrección aproximada.`, 5000); }
      }
      const g = gradeShortLocal(respuesta, item);
      return setResult({ ok: g.correcta, nota: g.nota, comentario: g.comentario, respuesta, autoevaluable: true, final: true });
    }
    case 'self': return setResult({ ok: el.dataset.ok === '1', decidido: true });
    case 'hint': { const item = currentItem(); session.hints[item.id] = Math.min((session.hints[item.id] || 0) + 1, item.pistas.length); return render(); }
    case 'give-up': return setResult({ ok: false, final: true, motivo: '' });
    case 'run-code': {
      const item = currentItem();
      const code = app.querySelector('[data-code]').value;
      const stdin = app.querySelector('[data-stdin]').value;
      const out = app.querySelector('[data-console]');
      out.textContent = item.lenguaje === 'r' ? 'Cargando R (la primera vez tarda un poco)…' : 'Ejecutando…';
      try {
        const runner = item.lenguaje === 'r' ? await import('./runners/r.js') : await import('./runners/python.js');
        const r = item.lenguaje === 'r' ? await runner.runR(code, stdin) : await runner.runPython(code, stdin, { firstRun: true });
        out.textContent = (r.consola || r.stdout || '') + (r.error ? `\n${r.error}` : '') || '(sin salida)';
      } catch (err) { out.textContent = err.message; }
      return;
    }
    case 'check-code': {
      const item = currentItem();
      const code = app.querySelector('[data-code]').value;
      session.drafts[item.id] = code;
      el.disabled = true;
      el.textContent = item.lenguaje === 'r' ? 'Cargando R y comprobando…' : 'Comprobando…';
      try {
        const runner = item.lenguaje === 'r' ? await import('./runners/r.js') : await import('./runners/python.js');
        const tests = item.lenguaje === 'r' ? await runner.testR(code, item.pruebas, { firstRun: true }) : await runner.testPython(code, item.pruebas, { firstRun: true });
        const ok = tests.every(x => x.ok);
        const prev = session.results[session.index];
        return setResult({ ok, tests, final: ok, intentos: (prev?.intentos || 0) + 1, comentario: '' });
      } catch (err) {
        toast(err.message, 6000);
        return render();
      }
    }
    case 'ai-review': {
      const item = currentItem();
      const r = session.results[session.index];
      el.textContent = 'Pidiendo comentario…';
      try { setResult({ comentario: await reviewCode(state.ajustes, { actividad: item, codigo: session.drafts[item.id] || '', resultados: r.tests }) }); }
      catch (err) { toast(aiErrorMessage(err), 5000); render(); }
      return;
    }
    case 'check-math': {
      const item = currentItem();
      const respuesta = app.querySelector('[data-math]').value;
      await loadMath();
      const c = checkMath(item.resultado, respuesta);
      const prev = session.results[session.index];
      return setResult({ ok: c.ok, motivo: c.motivo, respuesta, final: c.ok, intentos: (prev?.intentos || 0) + 1 });
    }
    case 'next': {
      session.index++;
      if (session.index >= session.items.length) await finishSession();
      window.scrollTo({ top: 0 });
      return render();
    }
    case 'retry-fails': {
      const items = session.results.map((r, i) => (!r?.ok ? session.items[i] : null)).filter(Boolean);
      session = { ...session, items, index: 0, results: [], drafts: {}, hints: {}, titulo: `${session.titulo} · fallos` };
      return render();
    }
    // --- ajustes ---
    case 'connect': {
      const form = document.querySelector('[data-form="ia"]');
      const proveedor = form.proveedor.value;
      try {
        if (proveedor === 'gemini') {
          const key = form.geminiClave.value.trim();
          if (!key) return toast('Pega primero tu clave de Gemini.');
          const models = await listGeminiModels(key);
          if (!models.length) return toast('La clave funciona, pero no hay modelos disponibles.');
          const chosen = state.ajustes.geminiModelo && models.includes(state.ajustes.geminiModelo) ? state.ajustes.geminiModelo : pickDefaultModel(models);
          form.geminiModelo.innerHTML = models.map(n => `<option ${n === chosen ? 'selected' : ''}>${esc(n)}</option>`).join('');
          state.ajustes = { ...state.ajustes, proveedor, geminiClave: key, geminiModelo: chosen, geminiModelos: models };
        } else if (proveedor === 'ollama') {
          const models = await listOllamaModels(form.ollamaUrl.value);
          document.getElementById('ollama-models').innerHTML = models.map(x => `<option value="${esc(x)}">`).join('');
          if (!form.ollamaModelo.value && models[0]) form.ollamaModelo.value = models[0];
          state.ajustes = { ...state.ajustes, proveedor, ollamaUrl: form.ollamaUrl.value.trim(), ollamaModelo: form.ollamaModelo.value.trim() };
        } else {
          state.ajustes.proveedor = 'local';
        }
        await persist();
        toast(proveedor === 'local' ? 'Usarás el generador del navegador.' : `Conectado: ${providerLabel(state.ajustes)}.`);
        document.querySelector('.head .chip')?.replaceWith(document.createRange().createContextualFragment(aiChip()));
      } catch (err) { toast(aiErrorMessage(err), 6000); }
      return;
    }
    case 'export': {
      const blob = new Blob([JSON.stringify(exportable(state), null, 2)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `studyflow-${new Date().toISOString().slice(0, 10)}.json` });
      a.click(); URL.revokeObjectURL(a.href); return;
    }
    case 'reset': {
      if (!await modal({ title: '¿Borrar todos tus datos?', body: 'Se borran asignaturas, PDF y resultados de este navegador. No se puede deshacer.', confirm: 'Borrar todo', input: false })) return;
      for (const mm of state.materias) for (const tt of mm.temas) for (const d of tt.documentos) if (d.archivo) await deleteFile(d.archivo);
      state = emptyState(); await persist(); location.hash = '#/'; render(); return;
    }
  }
});

document.addEventListener('submit', async e => {
  const form = e.target;
  if (form.matches('[data-form="search"]')) {
    e.preventDefault();
    location.hash = `#/buscar?q=${encodeURIComponent(form.q.value)}`;
  } else if (form.matches('[data-form="instrucciones"]')) {
    e.preventDefault();
    const m = findMateria(form.dataset.m);
    m.instrucciones = form.v.value.trim(); await persist(); toast('Preferencias guardadas. Se usarán la próxima vez que prepares un tema.');
  } else if (form.matches('[data-form="ia"]')) {
    e.preventDefault();
    const proveedor = form.proveedor.value;
    state.ajustes = {
      ...state.ajustes, proveedor,
      geminiClave: form.geminiClave.value.trim(), geminiModelo: form.geminiModelo.value,
      ollamaUrl: form.ollamaUrl.value.trim() || 'http://localhost:11434', ollamaModelo: form.ollamaModelo.value.trim(),
    };
    await persist(); toast('Ajustes guardados.'); render();
  }
});

document.addEventListener('change', async e => {
  const target = e.target;
  if (target.name === 'proveedor') {
    document.querySelectorAll('[data-sub]').forEach(s => { s.hidden = s.dataset.sub !== target.value; });
    return;
  }
  if (target.matches('[data-change="tipo"]')) {
    const m = findMateria(target.dataset.m);
    m.tipo = target.value;
    if (m.analisis) m.analisis = { ...m.analisis, tipo: target.value, mezcla: SUBJECT_TYPES[target.value].mezcla, justificacion: 'Tipo elegido a mano.' };
    await persist(); render(); return;
  }
  if (target.matches('[data-upload]')) {
    const m = findMateria(target.dataset.m);
    return addFiles(m, findTema(m, target.dataset.t), [...target.files]);
  }
  if (target.matches('[data-photo]') && target.files[0]) {
    const item = currentItem();
    const file = target.files[0];
    toast('Corrigiendo tu foto…', 15000);
    try {
      const g = await gradePhoto(state.ajustes, { actividad: item, imagen: await blobToBase64(file), mime: file.type || 'image/jpeg' });
      setResult({ ok: g.correcta, final: true, motivo: g.legible ? `${g.nota}/10. Resultado leído: ${g.resultadoLeido || '—'}.` : 'La foto no se lee bien; prueba con más luz.', comentario: g.comentario });
      toast('Foto corregida.');
    } catch (err) { toast(aiErrorMessage(err), 6000); }
    return;
  }
  if (target.matches('[data-import]') && target.files[0]) {
    try {
      const imported = validateImport(JSON.parse(await target.files[0].text()));
      state = { ...imported, ajustes: state.ajustes };
      await persist(); toast('Copia importada.'); location.hash = '#/'; render();
    } catch (err) { toast(err.message || 'No se pudo importar.'); }
  }
});

document.addEventListener('input', async e => {
  if (e.target.matches('[data-math]')) {
    const preview = app.querySelector('[data-preview]');
    try {
      const math = await loadMath();
      const { normalizeMath } = await import('./mathcheck.js');
      const node = math.parse(normalizeMath(e.target.value));
      const { default: katex } = await import('../vendor/katex/katex.mjs');
      preview.innerHTML = e.target.value.trim() ? `Lo que entiendo: ${katex.renderToString(node.toTex(), { throwOnError: false })}` : '';
    } catch { preview.textContent = e.target.value.trim() ? 'Todavía no entiendo esa expresión.' : ''; }
  }
});

document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-drop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => e.target.closest?.('[data-drop]')?.classList.remove('over'));
document.addEventListener('drop', e => {
  const zone = e.target.closest?.('[data-drop]');
  if (!zone) return;
  e.preventDefault();
  const m = findMateria(zone.dataset.m);
  addFiles(m, findTema(m, zone.dataset.t), [...e.dataTransfer.files]);
});

state = await loadState();
render();
