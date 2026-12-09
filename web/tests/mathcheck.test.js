import { describe, test, expect, beforeAll } from 'vitest';
import { setMath, checkMath, normalizeMath } from '../js/mathcheck.js';
import { loadVendoredMath } from './helpers.js';

beforeAll(() => {
  setMath(loadVendoredMath());
});

const ok = (e, g) => expect(checkMath(e, g).ok, `${e} vs ${g}`).toBe(true);
const ko = (e, g) => expect(checkMath(e, g).ok, `${e} vs ${g}`).toBe(false);

describe('checkMath', () => {
  test('números y fracciones equivalentes', () => {
    ok('1/2', '0,5'); ok('1/2', '0.5'); ok('3/4', '6/8'); ok('sqrt(2)', '√2'); ok('2*pi', '2π'); ko('1/2', '0.6');
  });
  test('tolerancia relativa con números grandes y pequeños', () => {
    ok('1000000', '1000000.01'); ok('0.0000001', '0'); ko('100', '101');
  });
  test('expresiones algebraicas equivalentes', () => {
    ok('2*x+2', '2(x+1)'); ok('x^2-1', '(x-1)*(x+1)'); ok('2*x', 'x+x'); ko('2*x', 'x^2');
  });
  test('varias variables', () => {
    ok('x*y + x', 'x*(y+1)'); ko('x*y', 'x+y');
  });
  test('matrices', () => {
    ok('[[1,2],[3,4]]', '[[1, 2], [3, 4]]'); ok('[[1,0],[0,1]]', 'identity(2)'); ko('[[1,2],[3,4]]', '[[1,2],[4,3]]');
    ko('[[1,2]]', '[[1,2],[3,4]]');
  });
  test('varias soluciones en cualquier orden', () => {
    ok('2; -2', '-2; 2'); ok('2; -2', 'x = -2 o x = 2'); ok('2; 3', '3 y 2'); ko('2; -2', '2'); ko('2; 3', '2; 4');
  });
  test('cada solución se normaliza por separado', () => {
    expect(checkMath('2; 3', 'x = 2; x = 3').ok).toBe(true);
    expect(checkMath('2; 3', 'x = 2; x = 3').motivo).toMatch(/Todas/);
  });
  test('dice cuántas soluciones se esperaban', () => {
    expect(checkMath('1; 2; 3', '1; 2').motivo).toMatch(/3 soluciones/);
  });
  test('acepta "x = valor" y LaTeX sencillo', () => {
    ok('3', 'x = 3'); ok('1/2', '\\frac{1}{2}'); ok('2', '\\sqrt{4}'); ok('6', '2 \\cdot 3');
  });
  test('respuesta vacía', () => {
    expect(checkMath('3', '   ')).toEqual({ ok: false, motivo: 'Escribe un resultado.' });
  });
  test('formato no válido no rompe', () => {
    const r = checkMath('3', ')(');
    expect(r.ok).toBe(false);
    expect(r.motivo).toMatch(/formato/);
  });
});

describe('normalizeMath', () => {
  test.each([
    ['2·3', '2*3'],
    ['6÷2', '6/2'],
    ['−1', '-1'],
    ['0,25', '0.25'],
    ['∞', 'Infinity'],
    ['√9', 'sqrt(9)'],
    ['y = 2x', '2x'],
  ])('%j -> %j', (input, expected) => {
    expect(normalizeMath(input)).toBe(expected);
  });
  test('no toca las comas de vectores', () => {
    expect(normalizeMath('[1,5]')).toBe('[1,5]');
  });
  test('valores nulos', () => {
    expect(normalizeMath(null)).toBe('');
  });
});
