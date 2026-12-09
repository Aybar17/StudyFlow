import { describe, test, expect } from 'vitest';
import { searchNotes, highlight } from '../js/search.js';

const materias = [{
  id: 'm', nombre: 'Estadística', temas: [{
    id: 't', nombre: 'Tema 1', documentos: [
      { id: 'd1', nombre: 'a.pdf', texto: 'La media aritmética resume los datos en un solo número. La mediana es más robusta frente a valores atípicos. Otra frase que no habla de eso en absoluto.' },
      { id: 'd2', nombre: 'b.pdf', texto: 'Nada que ver con el tema de búsqueda, solo relleno suficientemente largo.' },
    ],
  }],
}];

describe('searchNotes', () => {
  test('encuentra sin distinguir tildes ni mayúsculas', () => {
    const r = searchNotes(materias, 'ARITMETICA');
    expect(r).toHaveLength(1);
    expect(r[0].d.id).toBe('d1');
    expect(r[0].sentences[0]).toMatch(/media aritmética/);
  });
  test('menos de dos letras no busca', () => {
    expect(searchNotes(materias, 'a')).toEqual([]);
    expect(searchNotes(materias, '  ')).toEqual([]);
    expect(searchNotes(materias, null)).toEqual([]);
  });
  test('limita las frases por documento', () => {
    expect(searchNotes(materias, 'la', { perDocument: 1 })[0].sentences).toHaveLength(1);
  });
  test('sin resultados', () => {
    expect(searchNotes(materias, 'regresión')).toEqual([]);
  });
});

describe('highlight', () => {
  test('marca sin distinguir tildes y respeta el texto original', () => {
    expect(highlight('La Mediana y la mediána', 'mediana')).toBe('La <mark>Mediana</mark> y la <mark>mediána</mark>');
  });
  test('escapa el HTML del texto', () => {
    expect(highlight('<b>media</b>', 'media')).toBe('&lt;b&gt;<mark>media</mark>&lt;/b&gt;');
  });
  test('no rompe entidades al buscar «amp» o «lt»', () => {
    expect(highlight('a & b < c', 'amp')).toBe('a &amp; b &lt; c');
    expect(highlight('a & b < c', 'lt')).toBe('a &amp; b &lt; c');
  });
  test('trata la búsqueda como texto, no como expresión regular', () => {
    expect(highlight('cuesta 3.5 (aprox)', '(aprox)')).toBe('cuesta 3.5 <mark>(aprox)</mark>');
  });
  test('búsqueda vacía devuelve el texto escapado', () => {
    expect(highlight('<x>', '')).toBe('&lt;x&gt;');
  });
});
