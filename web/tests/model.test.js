import { describe, test, expect } from 'vitest';
import * as model from '../js/model.js';
import { DEMOS } from '../js/demo.js';
import { seeded } from './helpers.js';

function sampleState() {
  const m = model.newMateria('  Estadística  ');
  const t1 = model.newTema('Tema 1');
  const t2 = model.newTema('Tema 2');
  t1.actividades = [
    { id: 'a', tipo: 'test', enunciado: 'Pregunta $A$', opciones: ['1', '2', '3', '4'], correcta: 0 },
    { id: 'b', tipo: 'corta', enunciado: 'Pregunta B', respuestaModelo: 'x' },
  ];
  t2.actividades = [{ id: 'c', tipo: 'ejercicio', enunciado: 'Pregunta C', resultado: '1', pistas: [] }];
  m.temas.push(t1, t2);
  return { state: { materias: [m] }, m, t1, t2 };
}

describe('creación', () => {
  test('newMateria y newTema recortan el nombre y empiezan vacíos', () => {
    const { m, t1 } = sampleState();
    expect(m.nombre).toBe('Estadística');
    expect(m).toMatchObject({ tipo: null, analisis: null, instrucciones: '' });
    expect(t1).toMatchObject({ documentos: [], intentos: [], fallos: [], apuntes: null });
  });
  test('newDocument normaliza el texto y enlaza el PDF con su propio id', () => {
    const d = model.newDocument({ nombre: 'a.pdf', texto: 'pala-\nbra', paginas: 2, tamano: 10, archivo: true });
    expect(d.texto).toBe('palabra');
    expect(d.archivo).toBe(d.id);
    expect(model.newDocument({ nombre: '  ', texto: 'x' }).nombre).toBe('Apuntes pegados');
    expect(model.newDocument({ texto: 'abc' }).archivo).toBeNull();
  });
  test('fileIds recoge solo los documentos con PDF', () => {
    const { m, t1 } = sampleState();
    t1.documentos.push(model.newDocument({ texto: 'a', archivo: true }), model.newDocument({ texto: 'b' }));
    expect(model.fileIdsOfMateria(m)).toEqual([t1.documentos[0].id]);
  });
});

describe('consultas', () => {
  test('findMateria y findTema devuelven null si no existen', () => {
    const { state, m } = sampleState();
    expect(model.findMateria(state, 'nope')).toBeNull();
    expect(model.findTema(m, 'nope')).toBeNull();
    expect(model.findTema(null, 'x')).toBeNull();
  });
  test('tipo y mezcla por defecto', () => {
    const { m } = sampleState();
    expect(model.materiaTipo(m)).toBe('teoria');
    expect(model.typeName('inventado')).toBe('Teoría');
    expect(model.mezclaDe(m)).toEqual({ test: 55, corta: 45 });
  });
  test('lastScore', () => {
    const { t1 } = sampleState();
    expect(model.lastScore(t1)).toBe('Sin practicar');
    t1.intentos.push({ aciertos: 1, total: 2 });
    expect(model.lastScore(t1)).toBe('1/2 (50 %)');
  });
});

describe('mixShares', () => {
  test('los porcentajes enteros suman siempre 100', () => {
    for (const mix of [{ test: 1, corta: 1, codigo: 1 }, { test: 33, corta: 33, ejercicio: 33 }, { test: 7 }, { test: 2, corta: 1 }]) {
      expect(model.mixShares(mix).reduce((a, s) => a + s.pct, 0)).toBe(100);
    }
  });
  test('ignora ceros y mezcla vacía', () => {
    expect(model.mixShares({ test: 0, corta: 10 })).toEqual([{ tipo: 'corta', pct: 100 }]);
    expect(model.mixShares({})).toEqual([]);
  });
});

describe('shuffle', () => {
  test('es una permutación y no modifica la original', () => {
    const list = [1, 2, 3, 4, 5];
    const out = model.shuffle(list, seeded(3));
    expect([...out].sort()).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5]);
  });
  test('reparte las posiciones de forma uniforme (Fisher–Yates)', () => {
    const rand = seeded(42);
    const firsts = { a: 0, b: 0, c: 0 };
    const runs = 30000;
    for (let i = 0; i < runs; i++) firsts[model.shuffle(['a', 'b', 'c'], rand)[0]]++;
    for (const n of Object.values(firsts)) expect(Math.abs(n / runs - 1 / 3)).toBeLessThan(0.02);
  });
  test('lista vacía', () => {
    expect(model.shuffle([])).toEqual([]);
  });
});

describe('sesiones', () => {
  test('createSession mezcla salvo que se pida lo contrario', () => {
    const { m, t1 } = sampleState();
    const s = model.createSession({ materia: m, tema: t1, items: t1.actividades, titulo: 'T', shuffled: false });
    expect(s).toMatchObject({ materiaId: m.id, temaId: t1.id, index: 0, results: [], drafts: {}, hints: {} });
    expect(s.items.map(i => i.id)).toEqual(['a', 'b']);
  });

  test('isItemDone según el tipo', () => {
    expect(model.isItemDone({ tipo: 'test' }, undefined)).toBe(false);
    expect(model.isItemDone({ tipo: 'test' }, { ok: false })).toBe(true);
    expect(model.isItemDone({ tipo: 'corta' }, { autoevaluable: true })).toBe(false);
    expect(model.isItemDone({ tipo: 'corta' }, { autoevaluable: true, decidido: true })).toBe(true);
    expect(model.isItemDone({ tipo: 'corta' }, { autoevaluable: false })).toBe(true);
    expect(model.isItemDone({ tipo: 'codigo' }, { final: false })).toBe(false);
    expect(model.isItemDone({ tipo: 'ejercicio' }, { final: true })).toBe(true);
  });

  test('recordSession guarda intentos por tema y actualiza los fallos', () => {
    const { state, m, t1, t2 } = sampleState();
    t1.fallos = [model.failureKey(t1.actividades[1])];
    const s = model.createSession({ materia: m, items: [{ ...t1.actividades[0], _tema: t1.id }, { ...t1.actividades[1], _tema: t1.id }, { ...t2.actividades[0], _tema: t2.id }], titulo: 'R', shuffled: false });
    s.results = [{ ok: false }, { ok: true }, undefined];
    const touched = model.recordSession(state, s, { fecha: '2026-12-09T00:00:00.000Z' });
    expect(touched).toEqual([t1, t2]);
    expect(t1.intentos).toEqual([{ fecha: '2026-12-09T00:00:00.000Z', aciertos: 1, total: 2 }]);
    expect(t2.intentos).toEqual([{ fecha: '2026-12-09T00:00:00.000Z', aciertos: 0, total: 1 }]);
    expect(t1.fallos).toEqual(['Pregunta A']);
    expect(t2.fallos).toEqual([]);
  });

  test('recordSession con una asignatura borrada no hace nada', () => {
    const { m } = sampleState();
    expect(model.recordSession({ materias: [] }, model.createSession({ materia: m, items: [], titulo: '' }))).toEqual([]);
  });

  test('los fallos no pasan de 30', () => {
    const { state, m, t1 } = sampleState();
    t1.fallos = Array.from({ length: 30 }, (_, i) => `f${i}`);
    const s = model.createSession({ materia: m, tema: t1, items: [t1.actividades[0]], titulo: '', shuffled: false });
    s.results = [{ ok: false }];
    model.recordSession(state, s);
    expect(t1.fallos).toHaveLength(30);
    expect(t1.fallos.at(-1)).toBe('Pregunta A');
  });

  test('failedActivities usa la misma clave que los fallos guardados', () => {
    const { t1 } = sampleState();
    t1.fallos = ['Pregunta A'];
    expect(model.failedActivities(t1).map(a => a.id)).toEqual(['a']);
  });

  test('reviewPool pone primero los fallos y respeta el tamaño', () => {
    const { m, t1 } = sampleState();
    t1.fallos = ['Pregunta B'];
    const pool = model.reviewPool(m, { rand: seeded(1), size: 2 });
    expect(pool).toHaveLength(2);
    expect(pool[0].id).toBe('b');
    expect(pool[0]._tema).toBe(t1.id);
  });

  test('retryFailed se queda solo con lo fallado y reinicia la sesión', () => {
    const { m, t1 } = sampleState();
    const s = model.createSession({ materia: m, items: t1.actividades, titulo: 'X', shuffled: false });
    s.results = [{ ok: true }, { ok: false }];
    s.index = 2;
    const r = model.retryFailed(s);
    expect(r.items.map(i => i.id)).toEqual(['b']);
    expect(r).toMatchObject({ index: 0, results: [], titulo: 'X · fallos' });
    expect(model.sessionScore(s)).toEqual({ aciertos: 1, total: 2 });
  });

  test('mergeActivities añade delante y limita a 40', () => {
    const viejas = Array.from({ length: 39 }, (_, i) => ({ id: `v${i}` }));
    const merged = model.mergeActivities([{ id: 'n1' }, { id: 'n2' }], viejas, { append: true });
    expect(merged).toHaveLength(40);
    expect(merged[0].id).toBe('n1');
    expect(model.mergeActivities([{ id: 'n' }], viejas, { append: false })).toEqual([{ id: 'n' }]);
  });
});

describe('generación sin IA', () => {
  test('demoMaterias crea las asignaturas de ejemplo con apuntes y actividades', () => {
    const materias = model.demoMaterias(DEMOS);
    expect(materias).toHaveLength(DEMOS.length);
    for (const m of materias) {
      for (const t of m.temas) {
        expect(t.documentos).toHaveLength(1);
        expect(t.apuntes.origen).toBe('local');
        expect(t.apuntes.markdown).toMatch(/## Ideas principales/);
        expect(t.actividades.length).toBeGreaterThan(0);
      }
    }
    const programacion = materias.find(m => m.tipo === 'programacion-python');
    expect(programacion.temas[0].actividades.some(a => a.origen === 'banco' && a.tipo === 'codigo')).toBe(true);
  });

  test('localActivities es reproducible con una semilla', () => {
    const [m] = model.demoMaterias(DEMOS);
    const t = m.temas[0];
    expect(model.localActivities(m, t, { seed: 's' })).toEqual(model.localActivities(m, t, { seed: 's' }));
  });
});
