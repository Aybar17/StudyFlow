// @vitest-environment jsdom
// Prueba de integración: arranca la app completa sobre el HTML real (sin IndexedDB, en memoria) y la
// recorre como lo haría una persona: cargar la demo, navegar, practicar e importar una copia.
import { describe, test, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Con jsdom, URL es la del navegador simulado: se resuelve la ruta con node:path.
const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');
const app = () => document.getElementById('app');
const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const nav = async hash => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await vi.waitFor(() => expect(location.hash).toBe(hash));
};

beforeAll(async () => {
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  // jsdom no implementa estos métodos del navegador.
  HTMLDialogElement.prototype.showModal ??= function showModal() { this.open = true; };
  HTMLDialogElement.prototype.close = function close(value) {
    if (value !== undefined) this.returnValue = value;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
  window.scrollTo = () => {};
  URL.createObjectURL ??= () => 'blob:test';
  URL.revokeObjectURL ??= () => {};
  Blob.prototype.text ??= function text() {
    return new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsText(this);
    });
  };
  await import('../js/app.js');
});

function closeDialog(value) {
  document.getElementById('modal').close(value);
}

describe('StudyFlow de principio a fin', () => {
  test('arranca en la portada', () => {
    expect(app().querySelector('.hero h1').textContent).toMatch(/Sube tus apuntes/);
  });

  test('la demo crea tres asignaturas', async () => {
    click(app().querySelector('[data-action="demo"]'));
    await vi.waitFor(() => expect(app().querySelectorAll('a.card')).toHaveLength(3), { timeout: 5000 });
  });

  test('se navega a una asignatura y a su tema', async () => {
    const card = app().querySelector('a.card');
    await nav(card.getAttribute('href'));
    await vi.waitFor(() => expect(app().querySelector('.kicker').textContent).toBe('Asignatura'));
    const tema = app().querySelector('.list a.item');
    await nav(`${tema.getAttribute('href')}/apuntes`);
    await vi.waitFor(() => expect(app().querySelector('[data-notes] h2')).not.toBeNull());
    expect(app().querySelector('[data-toc] a')).not.toBeNull();
  });

  test('se practica el tema y se guarda el intento', async () => {
    await nav(location.hash.replace(/apuntes$/, 'practica'));
    click(app().querySelector('[data-action="start"]'));
    await vi.waitFor(() => expect(app().querySelector('.quiz')).not.toBeNull());
    let guard = 0;
    while (!app().querySelector('[data-action="retry-fails"], .quiz h1') && guard++ < 30) {
      const option = app().querySelector('[data-action="answer-test"]');
      const self = app().querySelector('[data-action="self"]');
      const short = app().querySelector('[data-action="check-short"]');
      const giveUp = app().querySelector('[data-action="give-up"]');
      if (option) click(option);
      else if (self) click(self);
      else if (short) {
        app().querySelector('[data-answer]').value = 'Una respuesta cualquiera para probar';
        click(short);
      } else if (giveUp) click(giveUp);
      await vi.waitFor(() => expect(app().querySelector('[data-action="next"], [data-action="self"]')).not.toBeNull());
      const next = app().querySelector('[data-action="next"]');
      if (next) click(next);
      await new Promise(r => setTimeout(r, 0));
    }
    await vi.waitFor(() => expect(app().querySelector('.quiz h1').textContent).toMatch(/^\d+ de \d+$/));
    await nav(app().querySelector('a.btn.ghost[href*="/practica"]').getAttribute('href'));
    await vi.waitFor(() => expect(app().querySelectorAll('.history .bar')).toHaveLength(1));
  });

  test('la búsqueda encuentra texto de la demo', async () => {
    await nav('#/buscar?q=mediana');
    await vi.waitFor(() => expect(app().querySelector('mark')).not.toBeNull());
  });

  test('importar una copia maliciosa no ejecuta nada y pide confirmación', async () => {
    await nav('#/ajustes');
    const evil = {
      materias: [{
        id: '"><img src=x onerror="window.__pwned=1">',
        nombre: '<img src=x onerror="window.__pwned=1">',
        temas: [{ id: 'x" onmouseover="window.__pwned=1', nombre: 'T', documentos: [{ texto: 'Texto suficiente para un documento.', paginas: '<img src=x onerror=window.__pwned=1>' }] }],
      }],
      ajustes: { proveedor: 'gemini', geminiClave: 'robada' },
    };
    const input = app().querySelector('[data-import]');
    const file = new File([JSON.stringify(evil)], 'copia.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(document.getElementById('modal').open).toBe(true));
    expect(document.getElementById('modal').textContent).toMatch(/Sustituir tus datos/);
    closeDialog('ok');
    await nav('#/');
    await vi.waitFor(() => expect(app().querySelectorAll('a.card')).toHaveLength(1));
    const card = app().querySelector('a.card');
    expect(card.getAttribute('href')).toMatch(/^#\/m\/[\w-]+$/);
    expect(document.querySelector('[onerror], [onmouseover]')).toBeNull();
    expect(window.__pwned).toBeUndefined();
  });

  test('las rutas a elementos que no existen vuelven al inicio', async () => {
    await nav('#/m/no-existe/t/tampoco');
    await vi.waitFor(() => expect(app().querySelector('h1').textContent).toBe('Tus asignaturas'));
  });
});
