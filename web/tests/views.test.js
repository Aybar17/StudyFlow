// @vitest-environment jsdom
// Las vistas son funciones puras: se comprueba el HTML que generan y, sobre todo, que nada del usuario
// se cuela sin escapar.
import { describe, test, expect } from 'vitest';
import * as views from '../js/views.js';
import { normalizeState, emptyState } from '../js/schema.js';
import { createSession } from '../js/model.js';

const XSS = '<img src=x onerror=alert(1)>';

function parse(html) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

function stateWith(overrides = {}) {
  return normalizeState({
    materias: [{
      id: 'm1', nombre: `Mates ${XSS}`, tipo: 'matematicas', instrucciones: `</textarea>${XSS}`,
      analisis: { tipo: 'matematicas', justificacion: XSS, mezcla: { ejercicio: 65, test: 20, corta: 15 }, consejos: [XSS] },
      temas: [{
        id: 't1', nombre: `Tema ${XSS}`,
        documentos: [{ id: 'd1', nombre: `${XSS}.pdf`, texto: 'La derivada mide la variación instantánea de una función en un punto concreto.', paginas: 2, tamano: 2048, archivo: 'd1' }],
        intentos: [{ aciertos: 2, total: 4, fecha: '2026-12-01T00:00:00.000Z' }],
        fallos: ['x'],
        flashcards: [{ frente: XSS, dorso: XSS }],
        actividades: [
          { id: 'a1', tipo: 'test', enunciado: `Elige ${XSS} _____`, opciones: ['a', 'b', 'c', XSS], correcta: 0, fuente: XSS },
          { id: 'a2', tipo: 'ejercicio', enunciado: 'Calcula $1+1$', resultado: '2', pistas: ['Suma'], solucion: '**2**' },
        ],
        apuntes: { markdown: '## Uno\n\ntexto', origen: 'ia', proveedor: XSS },
      }],
    }],
    ajustes: { proveedor: 'local', ollamaUrl: 'http://localhost:11434' },
    ...overrides,
  });
}

const ctxFor = (state, aiReady = false) => ({ state, aiReady, origin: 'https://aybar17.github.io' });

// strict: el campo se escapa (no debe aparecer ninguna etiqueta). Sin strict: el campo es Markdown saneado
// con DOMPurify, que puede dejar etiquetas inofensivas pero nunca manejadores de eventos ni scripts.
function expectNoInjection(root, { strict = true } = {}) {
  if (strict) expect(root.querySelector('img')).toBeNull();
  expect(root.querySelector('[onerror], [onload], [onclick], script')).toBeNull();
}

describe('homeView', () => {
  test('sin asignaturas muestra la portada', () => {
    const root = parse(views.homeView(ctxFor(emptyState())));
    expect(root.querySelector('[data-action="demo"]')).not.toBeNull();
  });
  test('lista las asignaturas escapando el nombre', () => {
    const root = parse(views.homeView(ctxFor(stateWith())));
    expectNoInjection(root);
    const card = root.querySelector('a.card');
    expect(card.getAttribute('href')).toBe('#/m/m1');
    expect(card.textContent).toContain(`Mates ${XSS}`);
    expect(card.textContent).toContain('1 temas · 1 documentos');
  });
});

describe('materiaView', () => {
  test('escapa nombre, análisis, consejos e instrucciones', () => {
    const state = stateWith();
    const root = parse(views.materiaView(ctxFor(state), state.materias[0]));
    expectNoInjection(root);
    expect(root.querySelector('textarea').value).toBe(`</textarea>${XSS}`);
    expect(root.querySelector('select option[selected]').value).toBe('matematicas');
    expect(root.querySelector('.mix').textContent).toMatch(/Ejercicio 65 %/);
  });
  test('sin documentos deshabilita analizar', () => {
    const state = stateWith();
    state.materias[0].temas[0].documentos = [];
    const root = parse(views.materiaView(ctxFor(state), state.materias[0]));
    expect(root.querySelector('[data-action="analyze"]').disabled).toBe(true);
  });
});

describe('temaView', () => {
  const state = stateWith();
  const [m] = state.materias;
  const [t] = m.temas;

  test.each(['docs', 'apuntes', 'flashcards', 'practica'])('pestaña %s sin inyecciones', tab => {
    const root = parse(views.temaView(ctxFor(state), m, t, tab));
    expectNoInjection(root);
    expect(root.querySelector('.tabs a.active').getAttribute('href')).toBe(`#/m/m1/t/t1/${tab}`);
  });
  test('documentos: botones con los ids correctos', () => {
    const root = parse(views.temaView(ctxFor(state), m, t, 'docs'));
    const open = root.querySelector('[data-action="open-pdf"]');
    expect(open.dataset).toMatchObject({ m: 'm1', t: 't1', d: 'd1' });
    expect(root.querySelector('.docs .meta').textContent).toMatch(/2 págs\. · 2 KB · 13 palabras/);
  });
  test('práctica: progreso y fallos', () => {
    const root = parse(views.temaView(ctxFor(state), m, t, 'practica'));
    expect(root.querySelector('[data-action="start-fails"]').textContent).toBe('Repasar fallos (1)');
    expect(root.querySelector('.history .bar span').textContent).toBe('50%');
  });
  test('una pestaña desconocida vuelve a documentos', () => {
    const root = parse(views.temaView(ctxFor(state), m, t, 'inventada'));
    expect(root.querySelector('.tabs a.active').textContent).toBe('Documentos');
  });
  test('tema sin documentos: zona para arrastrar y preparar deshabilitado', () => {
    const vacio = { ...t, documentos: [], apuntes: null };
    const root = parse(views.temaView(ctxFor(state), m, vacio, 'docs'));
    expect(root.querySelector('[data-drop]')).not.toBeNull();
    expect(root.querySelector('[data-action="prepare"]').disabled).toBe(true);
  });
});

describe('searchView', () => {
  test('muestra resultados resaltados y escapa la búsqueda', () => {
    const state = stateWith();
    const root = parse(views.searchView(ctxFor(state), 'derivada'));
    expect(root.querySelector('mark').textContent).toBe('derivada');
    expect(root.querySelector('input[name="q"]').value).toBe('derivada');
    const none = parse(views.searchView(ctxFor(state), XSS));
    expectNoInjection(none);
  });
  test('búsqueda demasiado corta', () => {
    expect(views.searchView(ctxFor(stateWith()), 'a')).toContain('al menos dos letras');
  });
});

describe('sessionView', () => {
  const state = stateWith();
  const [m] = state.materias;
  const [t] = m.temas;

  test('pregunta tipo test con hueco y opciones escapadas', () => {
    const s = createSession({ materia: m, tema: t, items: t.actividades, titulo: XSS, shuffled: false });
    const root = parse(views.sessionView(ctxFor(state), s));
    expectNoInjection(root, { strict: false });
    expect(root.querySelector('.crumbs').textContent).toContain(XSS);
    expect(root.querySelector('.blank')).not.toBeNull();
    expect(root.querySelectorAll('[data-action="answer-test"]')).toHaveLength(4);
    expect(root.querySelector('[data-action="next"]')).toBeNull();
  });
  test('tras responder muestra la corrección y el botón siguiente', () => {
    const s = createSession({ materia: m, tema: t, items: t.actividades, titulo: 'X', shuffled: false });
    s.results[0] = { ok: false, elegida: 3, final: true };
    const root = parse(views.sessionView(ctxFor(state), s));
    expectNoInjection(root, { strict: false });
    expect(root.querySelector('.feedback p').textContent).toContain(XSS);
    expect(root.querySelector('.option.correct')).not.toBeNull();
    expect(root.querySelector('.option.wrong')).not.toBeNull();
    expect(root.querySelector('[data-action="next"]').textContent).toBe('Siguiente');
  });
  test('ejercicio: pistas y solución al rendirse', () => {
    const s = createSession({ materia: m, tema: t, items: [t.actividades[1]], titulo: 'X', shuffled: false });
    s.hints.a2 = 1;
    let root = parse(views.sessionView(ctxFor(state), s));
    expect(root.querySelector('.hints').textContent).toContain('Suma');
    expect(root.querySelector('.katex')).not.toBeNull();
    s.results[0] = { ok: false, final: true, motivo: '' };
    root = parse(views.sessionView(ctxFor(state), s));
    expect(root.querySelector('.solution strong').textContent).toBe('2');
    expect(root.querySelector('[data-action="next"]').textContent).toBe('Ver resultado');
  });
  test('resumen final con los fallos', () => {
    const s = createSession({ materia: m, tema: t, items: t.actividades, titulo: 'X', shuffled: false });
    s.results = [{ ok: true }, { ok: false }];
    s.index = 2;
    const root = parse(views.sessionView(ctxFor(state), s));
    expect(root.querySelector('h1').textContent).toBe('1 de 2');
    expect(root.querySelectorAll('.review')).toHaveLength(1);
    expect(root.querySelector('[data-action="retry-fails"]')).not.toBeNull();
  });
  test('código: muestra el borrador y las pruebas', () => {
    const item = { id: 'c', tipo: 'codigo', lenguaje: 'python', enunciado: 'E', plantilla: 'x = 1', pruebas: [{ descripcion: 'p' }], pistas: [] };
    const s = createSession({ materia: m, items: [item], titulo: 'X', shuffled: false });
    s.drafts.c = `print("${XSS}")`;
    s.results[0] = { ok: false, tests: [{ ok: false, descripcion: XSS, detalle: XSS }] };
    const root = parse(views.sessionView(ctxFor(state, true), s));
    expectNoInjection(root);
    expect(root.querySelector('[data-code]').value).toBe(`print("${XSS}")`);
    expect(root.querySelector('[data-action="ai-review"]')).not.toBeNull();
  });
});

describe('settingsView', () => {
  test('no inyecta valores de ajustes', () => {
    const state = emptyState();
    state.ajustes = { ...state.ajustes, proveedor: 'gemini', geminiClave: `"${XSS}`, geminiModelo: XSS };
    const root = parse(views.settingsView(ctxFor(state)));
    expectNoInjection(root);
    expect(root.querySelector('[name="geminiClave"]').value).toBe(`"${XSS}`);
    expect(root.querySelector('[data-sub="gemini"]').hidden).toBe(false);
    expect(root.querySelector('[data-sub="ollama"]').hidden).toBe(true);
    expect(root.textContent).toContain('OLLAMA_ORIGINS=https://aybar17.github.io');
  });
});

describe('diálogos y piezas', () => {
  test('promptDialog en sus tres modos', () => {
    expect(parse(views.promptDialog({ title: 'T', value: XSS })).querySelector('input').value).toBe(XSS);
    expect(parse(views.promptDialog({ title: 'T', mode: 'textarea' })).querySelector('textarea')).not.toBeNull();
    expect(parse(views.promptDialog({ title: 'T', mode: 'confirm' })).querySelector('input')).toBeNull();
  });
  test('pdfDialog y textDialog escapan', () => {
    expectNoInjection(parse(views.pdfDialog(XSS, 'blob:http://x/1')));
    expectNoInjection(parse(views.textDialog(XSS, XSS)));
  });
  test('tocView', () => {
    const root = parse(views.tocView([{ id: 'uno', text: XSS, depth: 2 }]));
    expectNoInjection(root);
    expect(root.querySelector('a').getAttribute('href')).toBe('#uno');
  });
  test('modelOptions marca el elegido', () => {
    const root = document.createElement('select');
    root.innerHTML = views.modelOptions(['a', 'b'], 'b');
    expect(root.value).toBe('b');
  });
  test('loaderView', () => {
    const root = parse(views.loaderView({ label: XSS, cards: [{ frente: 'F', dorso: 'D' }], index: 3, flipped: true }));
    expectNoInjection(root);
    expect(root.querySelector('.flash').classList.contains('flipped')).toBe(true);
    expect(root.textContent).toContain('1 / 1');
  });
});
