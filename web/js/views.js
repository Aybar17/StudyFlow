// Pantallas de StudyFlow como funciones puras: reciben el estado y devuelven HTML. No tocan el DOM, así que
// se pueden probar sin navegador. Cualquier dato del usuario pasa por esc() o por el Markdown saneado.
import { SUBJECT_TYPES, quickFlashcards } from './core.js';
import { providerLabel, canReadImages } from './ai.js';
import { renderMarkdown, renderInline } from './markdown.js';
import { esc, fecha, kb, percent, wordCount, dataAttrs } from './html.js';
import { searchNotes, highlight, MIN_QUERY } from './search.js';
import {
  ACTIVITY_LABELS, materiaTipo, typeName, mezclaDe, mixShares, lastScore, temaText,
  hasDocuments, activityCount, documentCount, isItemDone, sessionScore,
} from './model.js';

export const TABS = [['docs', 'Documentos'], ['apuntes', 'Apuntes'], ['flashcards', 'Flashcards'], ['practica', 'Practicar']];
const LETTERS = 'ABCD';

const disabledIf = cond => (cond ? 'disabled' : '');
const temaHref = (m, t, tab = '') => `#/m/${esc(m.id)}/t/${esc(t.id)}${tab ? `/${tab}` : ''}`;

export function aiChip(ctx) {
  const label = ctx.aiReady ? providerLabel(ctx.state.ajustes) : 'Sin IA · configúrala en Ajustes';
  return `<a class="chip ${ctx.aiReady ? 'on' : ''}" href="#/ajustes" title="Cambiar en Ajustes">${esc(label)}</a>`;
}

export function loaderView(busy) {
  const card = busy.cards[busy.index % busy.cards.length];
  return `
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
}

// ---------- inicio ----------
function heroView() {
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

function searchForm(value = '', primary = false) {
  return `<form class="search" data-form="search"><input name="q" value="${esc(value)}" placeholder="Buscar en todos tus apuntes…" aria-label="Buscar en tus apuntes"><button class="btn ${primary ? '' : 'ghost'}">Buscar</button></form>`;
}

export function homeView(ctx) {
  const { materias } = ctx.state;
  if (!materias.length) return heroView();
  return `
    <section>
      <div class="head">
        <div><p class="kicker">Inicio</p><h1>Tus asignaturas</h1></div>
        <div class="row">${aiChip(ctx)}<button class="btn" data-action="new-materia">Nueva asignatura</button></div>
      </div>
      ${searchForm()}
      <div class="grid">
        ${materias.map(m => `<a class="card" href="#/m/${esc(m.id)}">
            <span class="tag">${esc(typeName(materiaTipo(m)))}</span>
            <h3>${esc(m.nombre)}</h3>
            <p class="meta">${m.temas.length} temas · ${documentCount(m)} documentos</p>
          </a>`).join('')}
      </div>
    </section>`;
}

// ---------- asignatura ----------
export function mixBar(mezcla) {
  return `<div class="mix">${mixShares(mezcla).map(({ tipo, pct }) => {
    const label = ACTIVITY_LABELS[tipo] || tipo;
    return `<span style="flex:${pct}" title="${esc(label)} ${pct} %"><b>${esc(label)}</b> ${pct} %</span>`;
  }).join('')}</div>`;
}

export function materiaView(ctx, m) {
  const tipo = materiaTipo(m);
  const ids = dataAttrs({ m: m.id });
  const docs = hasDocuments(m);
  const analysisNote = m.analisis?.justificacion
    ? `<p class="meta">${esc(m.analisis.justificacion)}</p>`
    : `<p class="meta">${m.tipo ? 'Tipo detectado a partir de tus apuntes.' : 'Sube algún PDF y detecto el tipo.'} ${ctx.aiReady ? 'Pulsa «Analizar con IA» para un análisis más fino.' : ''}</p>`;
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / ${esc(m.nombre)}</nav>
      <div class="head">
        <div><p class="kicker">Asignatura</p><h1>${esc(m.nombre)}</h1></div>
        <div class="row">
          <button class="btn" data-action="repaso" ${ids} ${disabledIf(!activityCount(m) && !docs)}>Repaso de última hora</button>
          <button class="btn ghost" data-action="rename-materia" ${ids}>Renombrar</button>
          <button class="btn ghost danger" data-action="delete-materia" ${ids}>Eliminar</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>01</span> Cómo te pregunta</h2>
          <button class="btn ghost" data-action="analyze" ${ids} ${disabledIf(!docs)}>${ctx.aiReady ? 'Analizar con IA' : 'Detectar tipo'}</button>
        </div>
        <div class="split">
          <div>
            <label>Tipo de asignatura
              <select data-change="tipo" ${ids}>
                ${Object.entries(SUBJECT_TYPES).map(([k, v]) => `<option value="${esc(k)}" ${k === tipo ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}
              </select>
            </label>
            ${mixBar(mezclaDe(m))}
            ${analysisNote}
            ${m.analisis?.consejos?.length ? `<ul class="tips">${m.analisis.consejos.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
          </div>
          <form data-form="instrucciones" ${ids}>
            <label>Tus preferencias para la IA
              <textarea name="v" rows="5" placeholder="Por ejemplo: «pregúntame como en el examen de febrero, con ejercicios de bucles y diccionarios», «más preguntas cortas», «no me pongas ejercicios de recursividad».">${esc(m.instrucciones)}</textarea>
            </label>
            <button class="btn ghost" type="submit">Guardar preferencias</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2><span>02</span> Temas</h2><button class="btn" data-action="new-tema" ${ids}>Nuevo tema</button></div>
        ${m.temas.length ? `<div class="list">
          ${m.temas.map(t => `<a class="item" href="${temaHref(m, t)}">
            <div><h3>${esc(t.nombre)}</h3><p class="meta">${t.documentos.length} documentos · ${t.actividades.length} actividades · ${t.apuntes ? 'apuntes listos' : 'sin apuntes'}</p></div>
            <span class="score">${esc(lastScore(t))}</span>
          </a>`).join('')}
        </div>` : '<div class="empty">Crea el primer tema para subir sus PDF.</div>'}
      </div>
    </section>`;
}

// ---------- tema ----------
function tabsView(m, t, active) {
  return `<nav class="tabs">${TABS.map(([k, v]) => `<a href="${temaHref(m, t, k)}" class="${k === active ? 'active' : ''}">${v}</a>`).join('')}</nav>`;
}

function docsTab(ctx, m, t) {
  const ids = dataAttrs({ m: m.id, t: t.id });
  const list = t.documentos.length
    ? `<ul class="docs">${t.documentos.map(d => {
      const dIds = dataAttrs({ m: m.id, t: t.id, d: d.id });
      const meta = `${d.paginas ? `${d.paginas} págs. · ` : ''}${d.tamano ? `${kb(d.tamano)} · ` : ''}${wordCount(d.texto)} palabras · ${fecha(d.fecha)}`;
      return `<li>
          <div><strong>${esc(d.nombre)}</strong><span class="meta">${esc(meta)}</span></div>
          <div class="row">${d.archivo ? `<button class="link" data-action="open-pdf" ${dIds}>Abrir PDF</button>` : ''}
          <button class="link" data-action="view-doc" ${dIds}>Ver texto</button>
          <button class="link danger" data-action="delete-doc" ${dIds}>Quitar</button></div>
        </li>`;
    }).join('')}</ul>`
    : `<div class="empty drop" data-drop ${ids}>Arrastra aquí los PDF del tema.</div>`;
  const how = ctx.aiReady
    ? `Con ${esc(providerLabel(ctx.state.ajustes))}: apuntes con índice, ejemplos y diagramas, flashcards y actividades de tipo ${esc(typeName(materiaTipo(m)).toLowerCase())}.`
    : 'Sin IA: resumen, conceptos clave, flashcards, test y preguntas cortas, más los ejercicios incluidos si es de programación o matemáticas.';
  return `
    <div class="panel">
      <div class="panel-head"><h2>Documentos del tema</h2>
        <div class="row">
          <label class="btn">Subir PDF<input type="file" accept="application/pdf,.pdf,.txt,.md" multiple hidden data-upload ${ids}></label>
          <button class="btn ghost" data-action="paste" ${ids}>Pegar texto</button>
        </div>
      </div>
      ${list}
    </div>
    <div class="panel">
      <div class="panel-head"><h2>Preparar el tema</h2>
        <button class="btn" data-action="prepare" ${ids} ${disabledIf(!t.documentos.length)}>${t.apuntes ? 'Volver a preparar' : 'Preparar apuntes y práctica'}</button>
      </div>
      <p class="meta">${how}</p>
    </div>`;
}

function notesTab(m, t) {
  if (!t.apuntes) {
    const action = t.documentos.length
      ? `<button class="link" data-action="prepare" ${dataAttrs({ m: m.id, t: t.id })}>Prepararlos ahora</button>`
      : 'Sube primero algún PDF.';
    return `<div class="empty">Todavía no hay apuntes. ${action}</div>`;
  }
  const origin = t.apuntes.origen === 'ia' ? `Generados con ${esc(t.apuntes.proveedor || 'IA')}` : 'Generados en tu navegador';
  return `
    <div class="notes-wrap">
      <aside class="toc" data-toc></aside>
      <article class="notes" data-notes></article>
    </div>
    <p class="meta">${origin} el ${fecha(t.apuntes.fecha)}. Revisa siempre con tus apuntes originales.</p>`;
}

export function flashcardsFor(t, limit = 15) {
  return t.flashcards.length ? t.flashcards : quickFlashcards(temaText(t), limit);
}

function flashcardsTab(t) {
  const cards = flashcardsFor(t);
  if (!cards.length) return '<div class="empty">Sube algún documento para crear flashcards.</div>';
  return `<div class="cards-grid">${cards.map(c => `<button class="flash small" data-action="flip"><span class="face front">${esc(c.frente)}</span><span class="face back">${esc(c.dorso)}</span></button>`).join('')}</div><p class="meta">Pulsa una tarjeta para darle la vuelta.</p>`;
}

function practiceTab(ctx, m, t) {
  const ids = dataAttrs({ m: m.id, t: t.id });
  const counts = t.actividades.reduce((acc, a) => ({ ...acc, [a.tipo]: (acc[a.tipo] || 0) + 1 }), {});
  const history = t.intentos.slice(-10).map(i => {
    const pct = percent(i.aciertos, i.total);
    return `<div class="bar" title="${esc(`${fecha(i.fecha)} · ${i.aciertos}/${i.total}`)}"><i style="height:${Math.max(6, pct)}%"></i><span>${pct}%</span></div>`;
  }).join('');
  return `
    <div class="panel">
      <div class="panel-head"><h2>Actividades del tema</h2>
        <div class="row">
          <button class="btn" data-action="start" ${ids} ${disabledIf(!t.actividades.length)}>Empezar</button>
          ${t.fallos.length ? `<button class="btn ghost" data-action="start-fails" ${ids}>Repasar fallos (${t.fallos.length})</button>` : ''}
          <button class="btn ghost" data-action="more" ${ids} ${disabledIf(!t.documentos.length)}>${ctx.aiReady ? 'Generar más con IA' : 'Regenerar'}</button>
        </div>
      </div>
      ${t.actividades.length
        ? `<p>${Object.entries(counts).map(([k, v]) => `<span class="pill">${v} · ${esc(ACTIVITY_LABELS[k] || k)}</span>`).join(' ')}</p>`
        : '<div class="empty">Prepara el tema para tener actividades.</div>'}
    </div>
    <div class="panel">
      <div class="panel-head"><h2>Tu progreso</h2></div>
      ${t.intentos.length
        ? `<div class="history">${history}</div><p class="meta">Último intento: ${esc(lastScore(t))}.</p>`
        : '<div class="empty">Aún no has practicado este tema.</div>'}
    </div>`;
}

export function temaView(ctx, m, t, tab = 'docs') {
  const active = TABS.some(([k]) => k === tab) ? tab : 'docs';
  const body = {
    docs: () => docsTab(ctx, m, t),
    apuntes: () => notesTab(m, t),
    flashcards: () => flashcardsTab(t),
    practica: () => practiceTab(ctx, m, t),
  }[active]();
  const ids = dataAttrs({ m: m.id, t: t.id });
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / <a href="#/m/${esc(m.id)}">${esc(m.nombre)}</a> / ${esc(t.nombre)}</nav>
      <div class="head">
        <div><p class="kicker">${esc(typeName(materiaTipo(m)))}</p><h1>${esc(t.nombre)}</h1></div>
        <div class="row">
          <button class="btn ghost" data-action="rename-tema" ${ids}>Renombrar</button>
          <button class="btn ghost danger" data-action="delete-tema" ${ids}>Eliminar</button>
        </div>
      </div>
      ${tabsView(m, t, active)}
      ${body}
    </section>`;
}

export function tocView(headings) {
  return `<p class="kicker">Índice</p>${headings.map(h => `<a class="d${h.depth}" href="#${esc(h.id)}" data-jump="${esc(h.id)}">${esc(h.text)}</a>`).join('')}`;
}

// ---------- búsqueda ----------
export function searchView(ctx, query) {
  const term = String(query ?? '').trim();
  const results = searchNotes(ctx.state.materias, term);
  let body;
  if (term.length < MIN_QUERY) body = '<div class="empty">Escribe al menos dos letras.</div>';
  else if (!results.length) body = `<div class="empty">No aparece «${esc(term)}» en tus apuntes.</div>`;
  else {
    body = results.map(r => `
      <div class="panel result">
        <p class="kicker">${esc(r.m.nombre)} · ${esc(r.t.nombre)}</p>
        <h3><a href="${temaHref(r.m, r.t, 'docs')}">${esc(r.d.nombre)}</a></h3>
        ${r.sentences.map(s => `<p>${highlight(s, term)}</p>`).join('')}
      </div>`).join('');
  }
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / Buscar</nav>
      ${searchForm(term, true)}
      ${body}
    </section>`;
}

// ---------- sesión de práctica ----------
const hintButton = (s, item) => `<button class="btn ghost" data-action="hint">Pista (${Math.min(s.hints[item.id] || 0, item.pistas.length)}/${item.pistas.length})</button>`;

function hintsView(s, item) {
  const shown = s.hints[item.id] || 0;
  if (!shown) return '';
  return `<div class="hints">${item.pistas.slice(0, shown).map(p => `<p>Pista: ${renderInline(p)}</p>`).join('')}</div>`;
}

function testBody(item, r) {
  const options = item.opciones.map((o, i) => {
    let cls = '';
    if (r) cls = i === item.correcta ? 'correct' : (i === r.elegida ? 'wrong' : 'dim');
    return `<button class="option ${cls}" data-action="answer-test" data-i="${i}" ${disabledIf(r)}><span>${LETTERS[i]}</span><span class="md">${renderInline(o)}</span></button>`;
  }).join('');
  const feedback = r
    ? `<div class="feedback ${r.ok ? 'ok' : 'ko'}"><strong>${r.ok ? 'Correcto.' : 'No es correcta.'}</strong>${item.explicacion ? `<div class="md">${renderInline(item.explicacion)}</div>` : ''}${item.fuente ? `<p>En tus apuntes: «${esc(item.fuente)}»</p>` : ''}</div>`
    : '';
  return `<div class="options">${options}</div>${feedback}`;
}

function shortBody(item, r) {
  if (!r) {
    return `<textarea class="answer" data-answer rows="4" placeholder="Responde con tus palabras…"></textarea>
      <button class="btn" data-action="check-short">Corregir</button>`;
  }
  const verdict = r.decidido
    ? (r.ok ? 'Marcada como sabida.' : 'Marcada para repasar.')
    : `${Number.isFinite(r.nota) ? `${r.nota}/10 · ` : ''}${r.ok ? 'Bien.' : 'Le falta.'}`;
  const selfCheck = r.autoevaluable && !r.decidido
    ? '<div class="row"><span class="meta">Corrección aproximada sin IA. ¿Tú qué dices?</span><button class="btn ghost" data-action="self" data-ok="1">La sabía</button><button class="btn ghost" data-action="self" data-ok="0">No la sabía</button></div>'
    : '';
  return `<textarea class="answer" data-answer rows="4" disabled>${esc(r.respuesta || '')}</textarea>
    <div class="feedback ${r.ok ? 'ok' : 'ko'}">
      <strong>${verdict}</strong>
      <p>${esc(r.comentario || '')}</p>
      <details open><summary>Respuesta modelo</summary><div class="md">${renderInline(item.respuestaModelo)}</div></details>
      ${selfCheck}
    </div>`;
}

function codeBody(ctx, s, item, r) {
  const code = s.drafts[item.id] ?? item.plantilla ?? '';
  const open = !r?.final;
  const tests = r?.tests
    ? `<ul class="tests">${r.tests.map(x => `<li class="${x.ok ? 'ok' : 'ko'}"><strong>${x.ok ? 'Bien' : 'Falla'}</strong> ${esc(x.descripcion)}${x.detalle ? `<span class="meta">${esc(x.detalle)}</span>` : ''}</li>`).join('')}</ul>`
    : '';
  return `
    <div class="code-head"><span class="pill">${item.lenguaje === 'r' ? 'R' : 'Python'}</span><span class="meta">${item.pruebas.length} pruebas. Vale cualquier solución que las pase.</span></div>
    <textarea class="code" data-code spellcheck="false" rows="12" ${disabledIf(!open)}>${esc(code)}</textarea>
    <details class="stdin"><summary>Probar con mis propios datos</summary><textarea data-stdin rows="2" placeholder="Lo que escribirías por teclado, una línea por dato"></textarea><button class="btn ghost" data-action="run-code">Ejecutar</button><pre class="console" data-console></pre></details>
    <div class="row">
      ${open ? '<button class="btn" data-action="check-code">Comprobar</button>' : ''}
      ${item.pistas?.length && open ? hintButton(s, item) : ''}
      ${open ? '<button class="btn ghost" data-action="give-up">Ver solución</button>' : ''}
    </div>
    ${hintsView(s, item)}
    ${tests}
    ${r?.comentario ? `<div class="feedback">${renderInline(r.comentario)}</div>` : ''}
    ${r?.final && !r.ok && item.solucion ? `<details open><summary>Una solución posible</summary><pre><code>${esc(item.solucion)}</code></pre></details>` : ''}
    ${r?.tests && ctx.aiReady && !r.comentario ? '<button class="link" data-action="ai-review">Pedir comentario a la IA</button>' : ''}`;
}

function exerciseBody(ctx, s, item, r) {
  const open = !r?.final;
  const canPhoto = open && ctx.aiReady && canReadImages(ctx.state.ajustes);
  const feedback = r
    ? `<div class="feedback ${r.ok ? 'ok' : 'ko'}"><strong>${r.ok ? 'Correcto.' : r.final ? 'Solución:' : 'Todavía no.'}</strong> ${esc(r.motivo || '')}${r.comentario ? `<div class="md">${renderInline(r.comentario)}</div>` : ''}</div>`
    : '';
  return `
    <div class="row result-row">
      <input class="answer" data-math placeholder="Tu resultado, p. ej. 3/4, 2*x+1 o [[1,2],[3,4]]" value="${esc(r?.respuesta || '')}" ${disabledIf(!open)}>
      ${open ? '<button class="btn" data-action="check-math">Comprobar</button>' : ''}
    </div>
    <p class="meta" data-preview></p>
    <div class="row">
      ${canPhoto ? '<label class="btn ghost">Corregir con una foto<input type="file" accept="image/*" capture="environment" hidden data-photo></label>' : ''}
      ${item.pistas?.length && open ? hintButton(s, item) : ''}
      ${open ? '<button class="btn ghost" data-action="give-up">Ver solución</button>' : ''}
    </div>
    ${hintsView(s, item)}
    ${feedback}
    ${r?.final && item.solucion ? `<div class="md solution">${renderMarkdown(item.solucion).html}</div><p class="meta">Resultado: <code>${esc(item.resultado)}</code></p>` : ''}`;
}

function sessionBack(s) {
  return s.temaId ? `#/m/${esc(s.materiaId)}/t/${esc(s.temaId)}/practica` : `#/m/${esc(s.materiaId)}`;
}

function sessionSummary(s) {
  const { aciertos, total } = sessionScore(s);
  const fallos = s.items.filter((_, i) => !s.results[i]?.ok);
  return `
    <section class="quiz">
      <nav class="crumbs"><a href="${sessionBack(s)}">Volver</a> / Resultado</nav>
      <p class="kicker">${esc(s.titulo)}</p>
      <h1>${aciertos} de ${total}</h1>
      <p class="lead">${fallos.length ? 'Estas son las que debes repasar:' : 'Todo bien. Vuelve a probar en unos días para fijarlo.'}</p>
      ${fallos.map(item => `<div class="review"><span class="pill">${esc(ACTIVITY_LABELS[item.tipo])}</span><div class="md">${renderInline(item.enunciado)}</div></div>`).join('')}
      <div class="row">
        ${fallos.length ? '<button class="btn" data-action="retry-fails">Repetir los fallos</button>' : ''}
        <a class="btn ghost" href="${sessionBack(s)}">Terminar</a>
      </div>
    </section>`;
}

function questionView(item) {
  if (item.tipo === 'test' && item.enunciado.includes('_____')) {
    return esc(item.enunciado).replace(/_____/g, '<span class="blank">_____</span>');
  }
  return renderMarkdown(item.enunciado).html;
}

export function sessionView(ctx, s) {
  if (s.index >= s.items.length) return sessionSummary(s);
  const item = s.items[s.index];
  const r = s.results[s.index];
  const body = {
    test: () => testBody(item, r),
    corta: () => shortBody(item, r),
    codigo: () => codeBody(ctx, s, item, r),
    ejercicio: () => exerciseBody(ctx, s, item, r),
  }[item.tipo]?.() ?? '';
  const last = s.index + 1 === s.items.length;
  return `
    <section class="quiz ${item.tipo === 'codigo' ? 'wide' : ''}">
      <nav class="crumbs"><a href="${sessionBack(s)}">Salir</a> / ${esc(s.titulo)}</nav>
      <div class="progress"><i style="width:${percent(s.index, s.items.length)}%"></i></div>
      <p class="kicker">${s.index + 1} de ${s.items.length} · ${esc(ACTIVITY_LABELS[item.tipo])}${item.origen === 'banco' ? ' · ejercicio incluido' : ''}</p>
      <div class="question md">${questionView(item)}</div>
      ${body}
      ${isItemDone(item, r) ? `<button class="btn next" data-action="next">${last ? 'Ver resultado' : 'Siguiente'}</button>` : ''}
    </section>`;
}

// ---------- ajustes ----------
export function settingsView(ctx) {
  const a = ctx.state.ajustes;
  const checked = p => (a.proveedor === p ? 'checked' : '');
  const hidden = p => (a.proveedor === p ? '' : 'hidden');
  return `
    <section>
      <nav class="crumbs"><a href="#/">Inicio</a> / Ajustes</nav>
      <div class="head"><div><p class="kicker">Ajustes</p><h1>IA y datos</h1></div>${aiChip(ctx)}</div>
      <div class="panel">
        <div class="panel-head"><h2><span>01</span> Inteligencia artificial</h2></div>
        <form class="form" data-form="ia">
          <fieldset class="choice">
            <label><input type="radio" name="proveedor" value="gemini" ${checked('gemini')}> <b>Gemini</b> (recomendado) · gratis con tu propia clave</label>
            <label><input type="radio" name="proveedor" value="ollama" ${checked('ollama')}> <b>Ollama</b> · modelo en tu ordenador, privado</label>
            <label><input type="radio" name="proveedor" value="local" ${checked('local')}> <b>Sin IA</b> · solo el generador del navegador</label>
          </fieldset>
          <div class="sub" data-sub="gemini" ${hidden('gemini')}>
            <ol class="howto">
              <li>Entra en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> con tu cuenta de Google.</li>
              <li>Pulsa «Create API key» y copia la clave. No hace falta tarjeta.</li>
              <li>Pégala aquí y pulsa «Conectar».</li>
            </ol>
            <label>Clave de Gemini<input name="geminiClave" type="password" autocomplete="off" value="${esc(a.geminiClave)}" placeholder="AIza…"></label>
            <label>Modelo<select name="geminiModelo">${a.geminiModelo ? `<option>${esc(a.geminiModelo)}</option>` : '<option value="">Pulsa «Conectar» para ver los modelos</option>'}</select></label>
            <p class="meta">La clave se guarda solo en este navegador y no se incluye en las copias que descargas. En el plan gratuito, Google puede usar lo que envías para mejorar sus productos: no subas documentos con datos personales.</p>
          </div>
          <div class="sub" data-sub="ollama" ${hidden('ollama')}>
            <label>Dirección<input name="ollamaUrl" value="${esc(a.ollamaUrl)}"></label>
            <label>Modelo<input name="ollamaModelo" value="${esc(a.ollamaModelo)}" list="ollama-models" placeholder="qwen2.5:7b"></label>
            <datalist id="ollama-models"></datalist>
            <p class="meta">Arranca Ollama permitiendo esta web: <code>OLLAMA_ORIGINS=${esc(ctx.origin)} ollama serve</code>. Para corregir fotos usa un modelo con visión (por ejemplo, uno «-vl»).</p>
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
        <p class="meta">La copia incluye texto, apuntes y actividades, pero no los PDF originales ni tu clave. Importar una copia sustituye tus datos actuales.</p>
      </div>
    </section>`;
}

export const modelOptions = (models, chosen) => models.map(n => `<option ${n === chosen ? 'selected' : ''}>${esc(n)}</option>`).join('');
export const datalistOptions = models => models.map(x => `<option value="${esc(x)}">`).join('');

// ---------- diálogos ----------
export function promptDialog({ title, body = '', confirm = 'Guardar', value = '', mode = 'input' }) {
  let fields = '';
  if (mode === 'input') fields = `<input name="v" required value="${esc(value)}" autofocus>`;
  if (mode === 'textarea') fields = `<label>Nombre<input name="nombre" required value="Apuntes pegados"></label><label>Texto<textarea name="v" rows="10" required>${esc(value)}</textarea></label>`;
  return `<form method="dialog">
      <h2>${esc(title)}</h2>
      ${body ? `<p>${esc(body)}</p>` : ''}
      ${fields}
      <div class="row end"><button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">${esc(confirm)}</button></div>
    </form>`;
}

export const textDialog = (title, content) => `<form method="dialog" class="wide"><h2>${esc(title)}</h2><pre class="text">${esc(content)}</pre><div class="row end"><button class="btn">Cerrar</button></div></form>`;

export function pdfDialog(nombre, url) {
  const u = esc(url);
  return `<form method="dialog" class="pdf"><div class="row between"><h2>${esc(nombre)}</h2><div class="row"><a class="btn ghost" href="${u}" target="_blank" rel="noopener">Abrir en otra pestaña</a><button class="btn">Cerrar</button></div></div><object data="${u}" type="application/pdf"><p>Tu navegador no muestra PDF aquí. <a href="${u}" target="_blank" rel="noopener">Ábrelo en otra pestaña</a>.</p></object></form>`;
}
