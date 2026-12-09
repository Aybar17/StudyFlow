// Tareas de IA con el proveedor simulado: se comprueba que lo que devuelve la IA se valida antes de usarse.
import { describe, test, expect, vi, afterEach } from 'vitest';
import { jsonResponse } from './helpers.js';
import { analyzeSubject, buildActivities, gradeShort, gradePhoto } from '../js/tasks.js';

const ajustes = { proveedor: 'ollama', ollamaUrl: 'http://localhost:11434', ollamaModelo: 'm' };
const replyWith = obj => vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: { content: JSON.stringify(obj) } })));
const sentPrompt = () => JSON.parse(globalThis.fetch.mock.calls[0][1].body).messages.at(-1).content;

afterEach(() => vi.unstubAllGlobals());

describe('analyzeSubject', () => {
  test('normaliza tipo, mezcla y consejos', async () => {
    replyWith({ tipo: 'matematicas', justificacion: ' Hay derivadas. ', mezcla: { ejercicio: '70', test: 30, codigo: -5 }, consejos: ['a', 'b', 3] });
    const r = await analyzeSubject(ajustes, { nombre: 'Cálculo', texto: 'derivadas', instrucciones: '' });
    expect(r).toMatchObject({ tipo: 'matematicas', justificacion: 'Hay derivadas.', mezcla: { test: 30, corta: 0, codigo: 0, ejercicio: 70 }, consejos: ['a', 'b'] });
  });
  test('un tipo inventado o una mezcla vacía usan los valores por defecto', async () => {
    replyWith({ tipo: 'cocina', mezcla: {} });
    const r = await analyzeSubject(ajustes, { nombre: 'X', texto: 't' });
    expect(r.tipo).toBe('teoria');
    expect(r.mezcla).toEqual({ test: 55, corta: 45 });
  });
});

describe('buildActivities', () => {
  test('pide el reparto según la mezcla y descarta lo mal formado', async () => {
    replyWith({ actividades: [
      { tipo: 'test', enunciado: 'Q', opciones: ['a', 'b', 'c', 'd'], correcta: 1 },
      { tipo: 'test', enunciado: 'Mala', opciones: ['a'], correcta: 0 },
    ] });
    const acts = await buildActivities(ajustes, { tema: 'T', materia: 'M', tipo: 'teoria', mezcla: { test: 60, corta: 40 }, cantidad: 5, material: { texto: 'apuntes' }, fallos: ['vieja'] });
    expect(acts).toHaveLength(1);
    const prompt = sentPrompt();
    expect(prompt).toMatch(/3 de tipo "test", 2 de tipo "corta"/);
    expect(prompt).toMatch(/falló antes en: vieja/);
    expect(prompt).toMatch(/APUNTES \(texto extraído\):\napuntes/);
  });
  test('en R el lenguaje por defecto de los ejercicios es R', async () => {
    replyWith({ actividades: [{ tipo: 'codigo', enunciado: 'E', pruebas: [{ salidaContiene: ['1'] }] }] });
    const [a] = await buildActivities(ajustes, { tema: 'T', materia: 'M', tipo: 'programacion-r', mezcla: { codigo: 100 }, cantidad: 1, material: { texto: '' } });
    expect(a.lenguaje).toBe('r');
  });
  test('si la IA no devuelve lista, no hay actividades', async () => {
    replyWith({ otra: 'cosa' });
    expect(await buildActivities(ajustes, { tema: 'T', materia: 'M', tipo: 'teoria', mezcla: { test: 1 }, material: { texto: '' } })).toEqual([]);
  });
});

describe('corrección con IA', () => {
  test('gradeShort acota la nota entre 0 y 10', async () => {
    replyWith({ nota: 15, comentario: 'bien', ideasFaltan: ['x'] });
    expect(await gradeShort(ajustes, { pregunta: { enunciado: 'P', respuestaModelo: 'R' }, respuesta: 'r' })).toMatchObject({ nota: 10, correcta: true, ideasFaltan: ['x'] });
    replyWith({ nota: 'no sé' });
    expect(await gradeShort(ajustes, { pregunta: { enunciado: 'P', respuestaModelo: 'R' }, respuesta: 'r' })).toMatchObject({ nota: 0, correcta: false });
  });
  test('gradePhoto marca las fotos ilegibles', async () => {
    replyWith({ nota: 4, correcta: false, legible: false });
    expect(await gradePhoto({ ...ajustes, ollamaModelo: 'qwen2.5vl' }, { actividad: { enunciado: 'E', resultado: '1', solucion: 's' }, imagen: 'B64', mime: 'image/png' })).toMatchObject({ nota: 4, legible: false });
  });
});
