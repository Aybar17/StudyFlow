import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setMath, checkMath, normalizeMath } from '../js/mathcheck.js';

const require = createRequire(import.meta.url);
setMath(require('../vendor/mathjs/math.js'));

const ok = (e, g) => assert.equal(checkMath(e, g).ok, true, `${e} vs ${g}`);
const ko = (e, g) => assert.equal(checkMath(e, g).ok, false, `${e} vs ${g}`);

test('números y fracciones equivalentes', () => {
  ok('1/2', '0,5'); ok('1/2', '0.5'); ok('3/4', '6/8'); ok('sqrt(2)', '√2'); ok('2*pi', '2π'); ko('1/2', '0.6');
});
test('expresiones algebraicas equivalentes', () => {
  ok('2*x+2', '2(x+1)'); ok('x^2-1', '(x-1)*(x+1)'); ok('2*x', 'x+x'); ko('2*x', 'x^2');
});
test('matrices', () => {
  ok('[[1,2],[3,4]]', '[[1, 2], [3, 4]]'); ok('[[1,0],[0,1]]', 'identity(2)'); ko('[[1,2],[3,4]]', '[[1,2],[4,3]]');
});
test('varias soluciones en cualquier orden', () => {
  ok('2; -2', '-2; 2'); ok('2; -2', 'x = -2 o x = 2'); ko('2; -2', '2');
});
test('acepta "x = valor" y LaTeX sencillo', () => {
  ok('3', 'x = 3'); ok('1/2', '\\frac{1}{2}');
  assert.equal(normalizeMath('2·3'), '2*3');
});
test('formato no válido no rompe', () => {
  assert.equal(checkMath('3', ')(').ok, false);
});
