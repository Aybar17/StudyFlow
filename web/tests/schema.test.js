import { describe, test, expect } from 'vitest';
import { normalizeState, validateImport, exportable, emptyState, normalizeSettings, SAFE_ID, STATE_VERSION } from '../js/schema.js';

const XSS = '"><img src=x onerror=alert(1)>';

function backup(overrides = {}) {
  return {
    version: 2,
    materias: [{
      id: 'm1',
      nombre: 'Cálculo',
      tipo: 'matematicas',
      temas: [{
        id: 't1',
        nombre: 'Derivadas',
        documentos: [{ id: 'd1', nombre: 'tema1.pdf', texto: 'Una derivada mide la variación.', paginas: 3, tamano: 1000, fecha: '2026-12-01T10:00:00.000Z', archivo: 'd1' }],
        intentos: [{ fecha: '2026-12-02T10:00:00.000Z', aciertos: 3, total: 4 }],
        fallos: ['Pregunta fallada'],
        flashcards: [{ frente: 'Derivada', dorso: 'Variación instantánea' }],
        actividades: [{ id: 'a1', tipo: 'ejercicio', enunciado: 'Deriva x^2', resultado: '2*x' }],
        apuntes: { markdown: '# Apuntes', origen: 'ia', proveedor: 'Gemini', fecha: '2026-12-01T10:00:00.000Z' },
      }],
    }],
    ajustes: { proveedor: 'gemini', geminiClave: 'AIzaSECRETA', geminiModelo: 'gemini-x' },
    ...overrides,
  };
}

describe('normalizeState', () => {
  test('un estado válido se conserva', () => {
    const s = normalizeState(backup());
    expect(s.version).toBe(STATE_VERSION);
    const t = s.materias[0].temas[0];
    expect(s.materias[0]).toMatchObject({ id: 'm1', nombre: 'Cálculo', tipo: 'matematicas' });
    expect(t.documentos[0]).toMatchObject({ id: 'd1', paginas: 3, archivo: 'd1' });
    expect(t.intentos).toEqual([{ fecha: '2026-12-02T10:00:00.000Z', aciertos: 3, total: 4 }]);
    expect(t.actividades[0]).toMatchObject({ id: 'a1', tipo: 'ejercicio' });
    expect(t.apuntes.proveedor).toBe('Gemini');
    expect(s.ajustes.geminiClave).toBe('AIzaSECRETA');
  });

  test('datos vacíos o basura devuelven un estado vacío', () => {
    for (const input of [null, undefined, 42, 'texto', {}, { materias: 'no' }]) {
      expect(normalizeState(input)).toEqual(emptyState());
    }
  });

  test('migra la versión 1 (solo preguntas tipo test)', () => {
    const v1 = {
      materias: [{ id: 'm', nombre: 'Vieja', temas: [{ id: 't', nombre: 'T', documentos: [], preguntas: [{ id: 'q', enunciado: 'P', opciones: ['a', 'b', 'c', 'd'], correcta: 1 }] }] }],
      ajustes: { ollamaModelo: 'llama3' },
    };
    const s = normalizeState(v1);
    expect(s.materias[0].temas[0].actividades).toEqual([{ id: 'q', tipo: 'test', enunciado: 'P', opciones: ['a', 'b', 'c', 'd'], correcta: 1, explicacion: '' }]);
    expect(s.materias[0].tipo).toBeNull();
    expect(s.ajustes.proveedor).toBe('ollama');
  });

  test('identificadores peligrosos se sustituyen por otros seguros', () => {
    const data = backup();
    data.materias[0].id = XSS;
    data.materias[0].temas[0].id = XSS;
    data.materias[0].temas[0].documentos[0].id = XSS;
    data.materias[0].temas[0].documentos[0].archivo = XSS;
    data.materias[0].temas[0].actividades[0].id = XSS;
    const s = normalizeState(data);
    const m = s.materias[0];
    const t = m.temas[0];
    for (const value of [m.id, t.id, t.documentos[0].id, t.actividades[0].id]) {
      expect(value).toMatch(SAFE_ID);
      expect(value).not.toContain('<');
    }
    expect(t.documentos[0].archivo).toBeNull();
  });

  test('los números se convierten y los valores imposibles se corrigen', () => {
    const data = backup();
    const t = data.materias[0].temas[0];
    t.documentos[0].paginas = '<script>';
    t.documentos[0].tamano = -5;
    t.intentos = [
      { fecha: 'no-es-fecha', aciertos: 10, total: 4 },
      { aciertos: 1, total: 0 },
      { aciertos: '2', total: '3' },
      'basura',
    ];
    const s = normalizeState(data).materias[0].temas[0];
    expect(s.documentos[0].paginas).toBe(0);
    expect(s.documentos[0].tamano).toBe(0);
    expect(s.intentos).toHaveLength(2);
    expect(s.intentos[0].aciertos).toBe(4);
    expect(Number.isNaN(new Date(s.intentos[0].fecha).getTime())).toBe(false);
    expect(s.intentos[1]).toMatchObject({ aciertos: 2, total: 3 });
  });

  test('la mezcla del análisis solo admite tipos conocidos y números', () => {
    const data = backup();
    data.materias[0].analisis = { tipo: 'inventado', mezcla: { test: '50;background:url(x)', corta: 50, hack: 9 }, consejos: ['a', 2, ''] };
    const a = normalizeState(data).materias[0].analisis;
    expect(a.tipo).toBe('teoria');
    expect(a.mezcla).toEqual({ test: 0, corta: 50, codigo: 0, ejercicio: 0 });
    expect(a.consejos).toEqual(['a']);
  });

  test('un tipo de asignatura desconocido queda sin decidir', () => {
    const data = backup();
    data.materias[0].tipo = 'astrologia';
    expect(normalizeState(data).materias[0].tipo).toBeNull();
  });

  test('descarta documentos sin texto y asignaturas sin forma', () => {
    const data = backup();
    data.materias[0].temas[0].documentos.push({ id: 'vacío', texto: '   ' }, null);
    data.materias.push({ nombre: 3, temas: [] }, { nombre: 'Sin temas' });
    const s = normalizeState(data);
    expect(s.materias).toHaveLength(1);
    expect(s.materias[0].temas[0].documentos).toHaveLength(1);
  });

  test('repara identificadores repetidos', () => {
    const data = backup();
    data.materias.push({ ...data.materias[0], nombre: 'Copia' });
    data.materias[0].temas.push({ ...data.materias[0].temas[0], nombre: 'Otro' });
    const s = normalizeState(data);
    expect(new Set(s.materias.map(m => m.id)).size).toBe(2);
    expect(new Set(s.materias[0].temas.map(t => t.id)).size).toBe(2);
  });

  test('recorta los fallos a los 30 últimos', () => {
    const data = backup();
    data.materias[0].temas[0].fallos = Array.from({ length: 50 }, (_, i) => `f${i}`);
    const fallos = normalizeState(data).materias[0].temas[0].fallos;
    expect(fallos).toHaveLength(30);
    expect(fallos.at(-1)).toBe('f49');
  });

  test('apuntes sin texto se descartan; los locales no llevan proveedor', () => {
    const data = backup();
    data.materias[0].temas[0].apuntes = { markdown: '', origen: 'ia' };
    expect(normalizeState(data).materias[0].temas[0].apuntes).toBeNull();
    data.materias[0].temas[0].apuntes = { markdown: 'x', origen: 'otro', proveedor: 'P' };
    expect(normalizeState(data).materias[0].temas[0].apuntes).toEqual(expect.not.objectContaining({ proveedor: 'P' }));
  });
});

describe('normalizeSettings', () => {
  test('valores por defecto y proveedor desconocido', () => {
    expect(normalizeSettings({ proveedor: 'openai' }).proveedor).toBe('local');
  });
  test('una URL de Ollama que no es http(s) se descarta', () => {
    expect(normalizeSettings({ ollamaUrl: 'javascript:alert(1)' }).ollamaUrl).toBe('http://localhost:11434');
    expect(normalizeSettings({ ollamaUrl: 'http://192.168.1.5:11434' }).ollamaUrl).toBe('http://192.168.1.5:11434');
  });
});

describe('validateImport', () => {
  test('rechaza lo que no es una copia', () => {
    expect(() => validateImport(null)).toThrow(/no es una copia/);
    expect(() => validateImport({ materias: {} })).toThrow(/no es una copia/);
    expect(() => validateImport({ materias: [{ nombre: 'x' }] })).toThrow(/formato incorrecto/);
    expect(() => validateImport({ materias: [null] })).toThrow(/formato incorrecto/);
  });

  test('nunca importa los ajustes ni la clave de otra persona', () => {
    const s = validateImport(backup());
    expect(s.ajustes).toEqual(emptyState().ajustes);
  });

  test('una copia maliciosa queda neutralizada', () => {
    const data = backup();
    data.materias[0].id = XSS;
    data.materias[0].temas[0].documentos[0].paginas = XSS;
    const s = validateImport(data);
    expect(JSON.stringify(s)).not.toContain('onerror');
  });
});

describe('exportable', () => {
  test('quita la clave y conserva el resto', () => {
    const s = normalizeState(backup());
    const e = exportable(s);
    expect(e.ajustes.geminiClave).toBe('');
    expect(e.ajustes.geminiModelo).toBe('gemini-x');
    expect(e.materias).toEqual(s.materias);
    expect(s.ajustes.geminiClave).toBe('AIzaSECRETA');
  });
  test('ida y vuelta: exportar e importar no pierde datos', () => {
    const s = normalizeState(backup());
    expect(validateImport(JSON.parse(JSON.stringify(exportable(s)))).materias).toEqual(s.materias);
  });
});
