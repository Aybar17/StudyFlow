// @vitest-environment jsdom
import { describe, test, expect } from 'vitest';
import { renderMarkdown, renderInline, repairMermaid } from '../js/markdown.js';

describe('renderMarkdown', () => {
  test('crea índice con ids únicos para los títulos de nivel 2 y 3', () => {
    const { html, headings } = renderMarkdown('# Título\n## Introducción\n### Detalle\n## Introducción');
    expect(headings.map(h => [h.id, h.depth])).toEqual([['introduccion', 2], ['detalle', 3], ['introduccion-2', 2]]);
    expect(html).toContain('id="introduccion-2"');
  });
  test('las fórmulas se dibujan con KaTeX sin romper guiones bajos', () => {
    const { html } = renderMarkdown('La media es $\\bar{x}_n = \\frac{1}{n}$ y además $$x_1^2$$');
    expect(html).toContain('class="katex"');
    expect(html).toContain('katex-display');
    expect(html).not.toContain('<em>');
  });
  test('no confunde precios con fórmulas', () => {
    const { html } = renderMarkdown('Cuesta 5$ y luego 10$.');
    expect(html).not.toContain('katex');
  });
  test('el código no se interpreta como fórmula', () => {
    const { html } = renderMarkdown('`$x_1$` y\n\n```python\nprint("$a$")\n```');
    expect(html).not.toContain('katex');
    expect(html).toContain('language-python');
  });
  test('elimina scripts, iframes, formularios y manejadores de eventos', () => {
    const { html } = renderMarkdown('<script>alert(1)</script><iframe src="x"></iframe><form></form><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a>');
    expect(html).not.toMatch(/<script|<iframe|<form|onerror|javascript:/i);
  });
  test('las casillas de repaso se conservan', () => {
    expect(renderMarkdown('- [ ] Sé explicarlo').html).toContain('type="checkbox"');
  });
  test('entrada vacía', () => {
    expect(renderMarkdown(null)).toEqual({ html: '', headings: [] });
  });
});

describe('renderInline', () => {
  test('quita el párrafo envolvente', () => {
    expect(renderInline('**hola**')).toBe('<strong>hola</strong>');
  });
});

describe('repairMermaid', () => {
  test('pone comillas a etiquetas con caracteres especiales', () => {
    expect(repairMermaid('flowchart TD\nA[Matriz (n x n)] --> B{¿det = 0?}')).toBe('flowchart TD\nA["Matriz (n x n)"] --> B{"¿det = 0?"}');
  });
  test('respeta formas dobles y comillas internas', () => {
    expect(repairMermaid('A((Inicio "x")) --> B')).toBe('A(("Inicio \'x\'")) --> B');
  });
  test('no toca líneas de configuración ni etiquetas de flechas', () => {
    expect(repairMermaid('classDef rojo fill:#f00\nA -->|"sí"| B')).toBe('classDef rojo fill:#f00\nA -->|\'sí\'| B');
  });
  test('quita < y > que Mermaid interpretaría como HTML', () => {
    expect(repairMermaid('A[x < y]')).toBe('A["x   y"]');
  });
});
