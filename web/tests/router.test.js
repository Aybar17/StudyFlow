import { describe, test, expect } from 'vitest';
import { parseRoute, navKey, hrefs } from '../js/router.js';

describe('parseRoute', () => {
  test.each([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/ajustes', { name: 'ajustes' }],
    ['#/practica', { name: 'practica' }],
    ['#/buscar?q=media%20aritm%C3%A9tica', { name: 'buscar', q: 'media aritmética' }],
    ['#/buscar', { name: 'buscar', q: '' }],
    ['#/m/abc', { name: 'materia', materiaId: 'abc' }],
    ['#/m/abc/t/def', { name: 'tema', materiaId: 'abc', temaId: 'def', tab: 'docs' }],
    ['#/m/abc/t/def/apuntes', { name: 'tema', materiaId: 'abc', temaId: 'def', tab: 'apuntes' }],
    ['#/m', { name: 'home' }],
    ['#/desconocido', { name: 'home' }],
    ['#/m/%E0%A4%A', { name: 'materia', materiaId: '%E0%A4%A' }],
  ])('%j', (hash, expected) => {
    expect(parseRoute(hash)).toEqual(expected);
  });
});

describe('hrefs', () => {
  test('ida y vuelta con parseRoute', () => {
    const m = { id: 'a b' };
    const t = { id: 'c/d' };
    expect(parseRoute(hrefs.tema(m, t, 'practica'))).toEqual({ name: 'tema', materiaId: 'a b', temaId: 'c/d', tab: 'practica' });
    expect(parseRoute(hrefs.buscar('x&y=1'))).toEqual({ name: 'buscar', q: 'x&y=1' });
    expect(hrefs.home()).toBe('#/');
  });
  test('navKey solo marca Ajustes', () => {
    expect(navKey({ name: 'ajustes' })).toBe('ajustes');
    expect(navKey({ name: 'tema' })).toBe('');
  });
});
