import { describe, test, expect } from 'vitest';
import {
  splitSentences, keyTerms, summarize, makeQuestions, normalizeText, scoreLabel,
  detectSubjectType, quickFlashcards, localShortQuestions, gradeShortLocal, tokenize,
} from '../js/core.js';
import { DEMO } from '../js/demo.js';

const texto = DEMO.temas[0].texto;

describe('normalizeText', () => {
  test('une palabras partidas al final de línea', () => {
    expect(normalizeText('varia-\nble cuantitativa')).toBe('variable cuantitativa');
  });
  test('une líneas cortadas dentro de un párrafo y respeta los párrafos', () => {
    expect(normalizeText('Primera parte\nsigue aquí.\n\n\n\nOtro párrafo.')).toBe('Primera parte sigue aquí.\n\nOtro párrafo.');
  });
  test('acepta null, undefined y números', () => {
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
    expect(normalizeText(42)).toBe('42');
  });
  test('elimina retornos de carro de Windows', () => {
    expect(normalizeText('a\r\nb')).not.toContain('\r');
  });
});

describe('splitSentences', () => {
  test('divide en frases útiles de longitud razonable', () => {
    const frases = splitSentences(texto);
    expect(frases.length).toBeGreaterThanOrEqual(10);
    for (const f of frases) {
      expect(f.length).toBeGreaterThanOrEqual(30);
      expect(f.length).toBeLessThanOrEqual(450);
    }
  });
  test('descarta frases demasiado cortas', () => {
    expect(splitSentences('Hola. Adiós.')).toEqual([]);
  });
  test('texto vacío', () => {
    expect(splitSentences('')).toEqual([]);
  });
});

describe('tokenize', () => {
  test('reconoce palabras con tildes, eñes y guiones', () => {
    expect(tokenize('El año-base de la población')).toEqual(['El', 'año-base', 'de', 'la', 'población']);
  });
});

describe('keyTerms', () => {
  test('los conceptos clave son sustantivos, no verbos', () => {
    const terms = keyTerms(texto, 12).map(t => t.term);
    expect(terms).toContain('valores atípicos');
    for (const verbo of ['mide', 'indica', 'toma', 'representa']) expect(terms).not.toContain(verbo);
  });
  test('respeta el límite pedido', () => {
    expect(keyTerms(texto, 3)).toHaveLength(3);
  });
  test('texto vacío devuelve lista vacía', () => {
    expect(keyTerms('')).toEqual([]);
  });
});

describe('summarize', () => {
  test('mantiene el orden original del texto', () => {
    const frases = splitSentences(texto);
    const resumen = summarize(texto);
    expect(resumen.length).toBeGreaterThanOrEqual(3);
    expect(resumen.length).toBeLessThanOrEqual(8);
    const posiciones = resumen.map(r => frases.indexOf(r));
    expect(posiciones).toEqual([...posiciones].sort((a, b) => a - b));
  });
  test('respeta un número máximo de frases', () => {
    expect(summarize(texto, 2)).toHaveLength(2);
  });
  test('texto vacío', () => {
    expect(summarize('')).toEqual([]);
  });
});

describe('makeQuestions', () => {
  test('cada pregunta tiene 4 opciones distintas y la correcta encaja en el hueco', () => {
    const preguntas = makeQuestions(texto, { count: 8, seed: 'test' });
    expect(preguntas.length).toBeGreaterThanOrEqual(6);
    for (const q of preguntas) {
      expect(q.opciones).toHaveLength(4);
      expect(new Set(q.opciones).size).toBe(4);
      expect(q.enunciado).toContain('_____');
      expect(q.correcta).toBeGreaterThanOrEqual(0);
      expect(q.correcta).toBeLessThan(4);
      const reconstruida = q.enunciado.replaceAll('_____', q.opciones[q.correcta]);
      expect(reconstruida.toLowerCase()).toBe(q.fuente.toLowerCase());
    }
  });
  test('es reproducible con la misma semilla y cambia con otra', () => {
    expect(makeQuestions(texto, { seed: 'x' })).toEqual(makeQuestions(texto, { seed: 'x' }));
    const a = makeQuestions(texto, { seed: 'x' }).map(q => q.opciones.join());
    const b = makeQuestions(texto, { seed: 'y' }).map(q => q.opciones.join());
    expect(a).not.toEqual(b);
  });
  test('no usa la misma frase dos veces', () => {
    const fuentes = makeQuestions(texto, { count: 20, seed: 'z' }).map(q => q.fuente);
    expect(new Set(fuentes).size).toBe(fuentes.length);
  });
  test('un texto vacío o sin conceptos no rompe nada', () => {
    expect(makeQuestions('')).toEqual([]);
    expect(makeQuestions('Texto muy corto.')).toEqual([]);
  });
});

describe('scoreLabel', () => {
  test('formatea aciertos y porcentaje', () => {
    expect(scoreLabel(3, 4)).toBe('3/4 (75 %)');
  });
  test('sin total devuelve un guion', () => {
    expect(scoreLabel(0, 0)).toBe('—');
  });
});

describe('detectSubjectType', () => {
  test('Python', () => {
    expect(detectSubjectType('lista = []\nfor i in range(3):\n    lista.append(i)\nprint(lista)\ndef f(x):\n    return x')).toBe('programacion-python');
  });
  test('R', () => {
    expect(detectSubjectType('x <- c(1, 2)\nlibrary(ggplot2)\nsummary(x)\ndf <- data.frame(a = x)')).toBe('programacion-r');
  });
  test('matemáticas', () => {
    expect(detectSubjectType('Sea la matriz A. El determinante de una matriz cuadrada. La derivada de la función f(x) = x^2 es 2x. La integral ∫ x dx.')).toBe('matematicas');
  });
  test('teoría por defecto', () => {
    expect(detectSubjectType(texto)).toBe('teoria');
    expect(detectSubjectType('')).toBe('teoria');
  });
});

describe('flashcards y preguntas cortas sin IA', () => {
  test('cada flashcard tiene frente y dorso sacados del texto', () => {
    const cards = quickFlashcards(texto, 5);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(5);
    for (const c of cards) {
      expect(c.frente[0]).toBe(c.frente[0].toUpperCase());
      expect(texto.replace(/\s+/g, ' ')).toContain(c.dorso.slice(0, 20));
    }
  });
  test('las preguntas cortas incluyen respuesta modelo e ideas clave', () => {
    const qs = localShortQuestions(texto, { count: 2 });
    expect(qs).toHaveLength(2);
    for (const q of qs) {
      expect(q.tipo).toBe('corta');
      expect(q.respuestaModelo.length).toBeGreaterThan(20);
      expect(Array.isArray(q.ideasClave)).toBe(true);
    }
  });
});

describe('gradeShortLocal', () => {
  const q = { respuestaModelo: 'La mediana es el valor central de los datos ordenados.', ideasClave: ['valor central', 'datos ordenados'] };
  test('acepta otras palabras con las ideas clave', () => {
    const g = gradeShortLocal('Es el valor que queda en el centro… el valor central cuando tienes los datos ordenados', q);
    expect(g.correcta).toBe(true);
    expect(g.nota).toBe(10);
    expect(g.autoevaluable).toBe(true);
  });
  test('tolera tildes y plurales', () => {
    expect(gradeShortLocal('Los valores centrales de los datos ordenados, eso es la mediana', q).correcta).toBe(true);
  });
  test('una respuesta muy corta no pasa de 3', () => {
    expect(gradeShortLocal('valor central ordenados', q).nota).toBeLessThanOrEqual(3);
  });
  test('sin ideas: suspende y lo explica', () => {
    const g = gradeShortLocal('No lo sé', q);
    expect(g.correcta).toBe(false);
    expect(g.comentario).toMatch(/ideas principales/);
  });
  test('respuesta vacía o nula', () => {
    expect(gradeShortLocal('', q).nota).toBe(0);
    expect(gradeShortLocal(null, q).nota).toBe(0);
  });
  test('sin ideas clave las saca de la respuesta modelo', () => {
    const g = gradeShortLocal('La mediana es el valor central de los datos ordenados.', { respuestaModelo: q.respuestaModelo });
    expect(g.nota).toBeGreaterThan(0);
  });
});
