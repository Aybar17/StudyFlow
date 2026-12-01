import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSentences, keyTerms, summarize, makeQuestions, normalizeText } from '../js/core.js';
import { DEMO } from '../js/demo.js';

const texto = DEMO.temas[0].texto;

test('une palabras partidas al final de línea', () => {
  assert.equal(normalizeText('varia-\nble cuantitativa'), 'variable cuantitativa');
});

test('divide en frases útiles', () => {
  const frases = splitSentences(texto);
  assert.ok(frases.length >= 10);
  assert.ok(frases.every(f => f.length >= 30));
});

test('los conceptos clave son sustantivos, no verbos', () => {
  const terms = keyTerms(texto, 12).map(t => t.term);
  assert.ok(terms.includes('valores atípicos'));
  for (const verbo of ['mide', 'indica', 'toma', 'representa']) assert.ok(!terms.includes(verbo), verbo);
});

test('el resumen mantiene el orden original del texto', () => {
  const frases = splitSentences(texto);
  const resumen = summarize(texto);
  assert.ok(resumen.length >= 3 && resumen.length <= 8);
  const posiciones = resumen.map(r => frases.indexOf(r));
  assert.deepEqual(posiciones, [...posiciones].sort((a, b) => a - b));
});

test('cada pregunta tiene 4 opciones distintas y la correcta encaja en el hueco', () => {
  const preguntas = makeQuestions(texto, { count: 8, seed: 'test' });
  assert.ok(preguntas.length >= 6);
  for (const q of preguntas) {
    assert.equal(q.opciones.length, 4);
    assert.equal(new Set(q.opciones).size, 4);
    assert.ok(q.enunciado.includes('_____'));
    const reconstruida = q.enunciado.replaceAll('_____', q.opciones[q.correcta]);
    assert.equal(reconstruida.toLowerCase(), q.fuente.toLowerCase());
  }
});

test('las preguntas son reproducibles con la misma semilla', () => {
  assert.deepEqual(makeQuestions(texto, { seed: 'x' }), makeQuestions(texto, { seed: 'x' }));
});

test('un texto vacío no rompe nada', () => {
  assert.deepEqual(makeQuestions(''), []);
  assert.deepEqual(summarize(''), []);
});
