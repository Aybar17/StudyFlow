import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outputContains, judge } from '../js/runners/compare.js';
import { sanitizeActivities } from '../js/tasks.js';
import { parseJSON, pickDefaultModel } from '../js/ai.js';
import { gradeShortLocal, detectSubjectType } from '../js/core.js';

test('la salida se compara sin exigir el texto exacto', () => {
  assert.ok(outputContains('La media es 4.0\n', '4'));
  assert.ok(outputContains('Resultado: 2.5', '2,5'));
  assert.ok(outputContains('[1, 2, 3]', '1 2 3'));
  assert.ok(outputContains('TRUE', 'true'));
  assert.ok(!outputContains('La media es 5', '4'));
});

test('judge informa del error y de lo que falta', () => {
  assert.equal(judge({ salidaContiene: ['6'] }, { stdout: '', error: 'NameError: x' }).ok, false);
  assert.match(judge({ salidaContiene: ['6'] }, { stdout: '5' }).detalle, /no aparece: 6/);
  assert.equal(judge({ comprobacion: 'f(1) == 2' }, { stdout: '', comprobacion: true }).ok, true);
});

test('se descartan actividades mal formadas de la IA', () => {
  const acts = sanitizeActivities([
    { tipo: 'test', enunciado: 'A', opciones: ['1', '2', '3', '4'], correcta: 2 },
    { tipo: 'test', enunciado: 'B', opciones: ['1', '1', '3', '4'], correcta: 0 },        // opciones repetidas
    { tipo: 'test', enunciado: 'C', opciones: ['1', '2', '3'], correcta: 0 },             // solo 3 opciones
    { tipo: 'codigo', enunciado: 'D', pruebas: [] },                                       // sin pruebas
    { tipo: 'codigo', lenguaje: 'R', enunciado: 'E', pruebas: [{ comprobacion: 'f(1) == 1' }] },
    { tipo: 'ejercicio', enunciado: 'F', resultado: '3/4' },
    { tipo: 'corta', enunciado: 'G' },                                                     // sin respuesta modelo
    { tipo: 'desconocido', enunciado: 'H' },
  ]);
  assert.deepEqual(acts.map(a => a.enunciado), ['A', 'E', 'F']);
  assert.equal(acts[1].lenguaje, 'r');
});

test('se leen JSON con texto alrededor', () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSON('Aquí tienes: {"a":2} espero que sirva'), { a: 2 });
});

test('se elige un modelo Flash reciente', () => {
  assert.equal(pickDefaultModel(['gemini-2.0-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-pro']), 'gemini-3.5-flash');
});

test('la corrección local acepta otras palabras con las ideas clave', () => {
  const q = { respuestaModelo: 'La mediana es el valor central de los datos ordenados.', ideasClave: ['valor central', 'datos ordenados'] };
  assert.equal(gradeShortLocal('Es el valor que queda en el centro… el valor central cuando tienes los datos ordenados', q).correcta, true);
  assert.equal(gradeShortLocal('No lo sé', q).correcta, false);
});

test('detecta el tipo de asignatura', () => {
  assert.equal(detectSubjectType('lista = []\nfor i in range(3):\n    lista.append(i)\nprint(lista)\ndef f(x):\n    return x'), 'programacion-python');
  assert.equal(detectSubjectType('x <- c(1, 2)\nlibrary(ggplot2)\nsummary(x)\ndf <- data.frame(a = x)'), 'programacion-r');
});
