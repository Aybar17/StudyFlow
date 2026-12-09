import { describe, test, expect } from 'vitest';
import { outputContains, judge } from '../js/runners/compare.js';
import { sanitizeActivities } from '../js/tasks.js';

describe('outputContains: la salida se compara sin exigir el texto exacto', () => {
  test.each([
    ['La media es 4.0\n', '4'],
    ['Resultado: 2.5', '2,5'],
    ['[1, 2, 3]', '1 2 3'],
    ['c(1, 2, 3)', '[1,2,3]'],
    ['TRUE', 'true'],
    ['Es verdadero', 'true'],
    ['HOLA   MUNDO', 'hola mundo'],
    ['[1,2,3]', '[1, 2, 3]'],
    ['Canción', 'cancion'],
    ["['a', 'b']", '[a, b]'],
    ['valor 3.14159', '3.1416'],
  ])('%j contiene %j', (stdout, expected) => {
    expect(outputContains(stdout, expected)).toBe(true);
  });

  test.each([
    ['La media es 5', '4'],
    ['[1, 2]', '1 2 3'],
    ['', 'algo'],
  ])('%j no contiene %j', (stdout, expected) => {
    expect(outputContains(stdout, expected)).toBe(false);
  });

  test('un valor esperado vacío siempre se cumple', () => {
    expect(outputContains('lo que sea', '')).toBe(true);
  });
});

describe('judge', () => {
  test('informa del error de ejecución', () => {
    const r = judge({ salidaContiene: ['6'] }, { stdout: '', error: 'NameError: x' });
    expect(r).toEqual({ ok: false, detalle: 'NameError: x' });
  });
  test('dice qué valores faltan', () => {
    expect(judge({ salidaContiene: ['6', '7'] }, { stdout: '6' }).detalle).toMatch(/no aparece: 7/);
  });
  test('comprobación verdadera', () => {
    expect(judge({ comprobacion: 'f(1) == 2' }, { stdout: '', comprobacion: true }).ok).toBe(true);
  });
  test('comprobación falsa o con error', () => {
    expect(judge({ comprobacion: 'f(1) == 2' }, { stdout: '', comprobacion: false }).detalle).toMatch(/No se cumple/);
    expect(judge({ comprobacion: 'f(1)' }, { stdout: '', comprobacion: null, comprobacionError: 'NameError' }).detalle).toMatch(/NameError/);
  });
  test('sin requisitos pasa', () => {
    expect(judge({}, { stdout: '' }).ok).toBe(true);
  });
});

describe('sanitizeActivities', () => {
  test('descarta actividades mal formadas de la IA', () => {
    const acts = sanitizeActivities([
      { tipo: 'test', enunciado: 'A', opciones: ['1', '2', '3', '4'], correcta: 2 },
      { tipo: 'test', enunciado: 'B', opciones: ['1', '1', '3', '4'], correcta: 0 },
      { tipo: 'test', enunciado: 'C', opciones: ['1', '2', '3'], correcta: 0 },
      { tipo: 'test', enunciado: 'C2', opciones: ['1', '2', '3', '4'], correcta: 4 },
      { tipo: 'test', enunciado: 'C3', opciones: ['1', '2', '3', '4'], correcta: '1.5' },
      { tipo: 'codigo', enunciado: 'D', pruebas: [] },
      { tipo: 'codigo', lenguaje: 'R', enunciado: 'E', pruebas: [{ comprobacion: 'f(1) == 1' }] },
      { tipo: 'ejercicio', enunciado: 'F', resultado: '3/4' },
      { tipo: 'corta', enunciado: 'G' },
      { tipo: 'desconocido', enunciado: 'H' },
      null,
      'texto',
    ]);
    expect(acts.map(a => a.enunciado)).toEqual(['A', 'E', 'F']);
    expect(acts[1].lenguaje).toBe('r');
  });

  test('admite una correcta en forma de texto numérico', () => {
    expect(sanitizeActivities([{ tipo: 'test', enunciado: 'A', opciones: ['1', '2', '3', '4'], correcta: '3' }])[0].correcta).toBe(3);
  });

  test('las pruebas de código sin requisitos se descartan y el resto se normaliza', () => {
    const [a] = sanitizeActivities([{ tipo: 'codigo', enunciado: 'X', pruebas: [{ descripcion: '', salidaContiene: ['1', 2, null] }, { entrada: 'x' }] }]);
    expect(a.pruebas).toEqual([{ descripcion: 'Prueba', entrada: '', salidaContiene: ['1'], comprobacion: '' }]);
    expect(a.lenguaje).toBe('python');
  });

  test('usa el lenguaje por defecto de la asignatura', () => {
    const [a] = sanitizeActivities([{ tipo: 'codigo', enunciado: 'X', pruebas: [{ salidaContiene: ['1'] }] }], 'r');
    expect(a.lenguaje).toBe('r');
  });

  test('limita las ideas clave a 6', () => {
    const [a] = sanitizeActivities([{ tipo: 'corta', enunciado: 'X', respuestaModelo: 'Y', ideasClave: ['1', '2', '3', '4', '5', '6', '7'] }]);
    expect(a.ideasClave).toHaveLength(6);
  });

  test('sin keepIds genera identificadores nuevos y no copia metadatos', () => {
    const [a] = sanitizeActivities([{ id: 'mio', origen: 'banco', tipo: 'ejercicio', enunciado: 'E', resultado: '1' }]);
    expect(a.id).toMatch(/^ia-/);
    expect(a.origen).toBeUndefined();
  });

  test('con keepIds conserva ids seguros, origen, fuente y nivel', () => {
    const [a, b] = sanitizeActivities([
      { id: 'banco-x-1', origen: 'banco', nivel: 2, tipo: 'ejercicio', enunciado: 'E', resultado: '1' },
      { id: '"><img src=x onerror=alert(1)>', origen: 'malo', nivel: 99, tipo: 'test', enunciado: 'T', opciones: ['a', 'b', 'c', 'd'], correcta: 0, fuente: 'frase' },
    ], 'python', { keepIds: true });
    expect(a).toMatchObject({ id: 'banco-x-1', origen: 'banco', nivel: 2 });
    expect(b.id).toMatch(/^ia-/);
    expect(b.origen).toBeUndefined();
    expect(b.nivel).toBeUndefined();
    expect(b.fuente).toBe('frase');
  });

  test('una entrada que no es lista devuelve lista vacía', () => {
    expect(sanitizeActivities(undefined)).toEqual([]);
    expect(sanitizeActivities({ tipo: 'test' })).toEqual([]);
  });
});
