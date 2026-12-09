// Integración con los proveedores de IA usando un fetch simulado: no sale nada a la red.
import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { jsonResponse } from './helpers.js';

let ai;
const gemini = { proveedor: 'gemini', geminiClave: 'clave', geminiModelo: 'gemini-3-flash', geminiModelos: ['gemini-3-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'] };
const ollama = { proveedor: 'ollama', ollamaUrl: 'http://localhost:11434/', ollamaModelo: 'qwen2.5:7b' };
const geminiText = text => jsonResponse({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });

beforeEach(async () => {
  vi.resetModules();
  ai = await import('../js/ai.js');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('estado del proveedor', () => {
  test('providerReady', () => {
    expect(ai.providerReady(gemini)).toBe(true);
    expect(ai.providerReady({ ...gemini, geminiClave: '' })).toBe(false);
    expect(ai.providerReady(ollama)).toBe(true);
    expect(ai.providerReady({ proveedor: 'local' })).toBe(false);
  });
  test('providerLabel', () => {
    expect(ai.providerLabel(gemini)).toBe('Gemini · gemini-3-flash');
    expect(ai.providerLabel(ollama)).toBe('Ollama · qwen2.5:7b');
    expect(ai.providerLabel({ proveedor: 'local' })).toMatch(/Sin IA/);
  });
  test('canReadImages', () => {
    expect(ai.canReadImages(gemini)).toBe(true);
    expect(ai.canReadImages({ proveedor: 'ollama', ollamaModelo: 'qwen2.5vl:7b' })).toBe(true);
    expect(ai.canReadImages(ollama)).toBe(false);
  });
});

describe('modelos de Gemini', () => {
  test('pickDefaultModel prefiere un Flash estable y reciente', () => {
    expect(ai.pickDefaultModel(['gemini-2.0-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-pro'])).toBe('gemini-3.5-flash');
    expect(ai.pickDefaultModel(['gemini-3.5-flash-preview', 'gemini-3-flash'])).toBe('gemini-3-flash');
    expect(ai.pickDefaultModel([])).toBe('');
  });
  test('fallbackModels: el elegido primero y luego otros Flash', () => {
    expect(ai.fallbackModels(gemini)).toEqual(['gemini-3-flash', 'gemini-2.5-flash']);
    expect(ai.fallbackModels({ geminiModelo: '' })).toEqual([]);
  });
  test('listGeminiModels filtra modelos que no generan texto', async () => {
    const fetch = vi.fn(async () => jsonResponse({ models: [
      { name: 'models/gemini-3-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
      { name: 'models/gemini-3-flash-tts', supportedGenerationMethods: ['generateContent'] },
    ] }));
    vi.stubGlobal('fetch', fetch);
    expect(await ai.listGeminiModels('k')).toEqual(['gemini-3-flash']);
    expect(fetch.mock.calls[0][1].headers['x-goog-api-key']).toBe('k');
  });
  test('una clave inválida da un error claro', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 403)));
    await expect(ai.listGeminiModels('k')).rejects.toMatchObject({ code: 'clave' });
  });
});

describe('generate con Gemini', () => {
  test('envía la clave en cabecera (no en la URL) y devuelve JSON', async () => {
    const fetch = vi.fn(async () => geminiText('{"ok": true}'));
    vi.stubGlobal('fetch', fetch);
    const r = await ai.generate(gemini, { system: 'S', parts: [ai.textPart('hola')] });
    expect(r).toEqual({ ok: true });
    const [url, init] = fetch.mock.calls[0];
    expect(url).not.toContain('clave');
    expect(init.headers['x-goog-api-key']).toBe('clave');
    const body = JSON.parse(init.body);
    expect(body.systemInstruction.parts[0].text).toBe('S');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
  });

  test('ignora las partes de razonamiento («thought»)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ candidates: [{ content: { parts: [{ text: 'pienso', thought: true }, { text: '{"a":1}' }] } }] })));
    expect(await ai.generate(gemini, { parts: [] })).toEqual({ a: 1 });
  });

  test('con json: false devuelve el texto tal cual', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => geminiText('texto libre')));
    expect(await ai.generate(gemini, { parts: [], json: false })).toBe('texto libre');
  });

  test('si el modelo está saturado (503) reintenta y cambia de modelo', async () => {
    vi.useFakeTimers();
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async url => {
      calls.push(url);
      return url.includes('gemini-3-flash') ? jsonResponse({}, 503) : geminiText('{"modelo":"alternativo"}');
    }));
    const status = vi.fn();
    ai.onAIStatus(status);
    const promise = ai.generate(gemini, { parts: [] });
    await vi.runAllTimersAsync();
    expect(await promise).toEqual({ modelo: 'alternativo' });
    expect(calls.filter(u => u.includes('gemini-3-flash'))).toHaveLength(3);
    expect(calls.at(-1)).toContain('gemini-2.5-flash');
    expect(ai.lastModelUsed).toBe('gemini-2.5-flash');
    expect(status).toHaveBeenCalledWith(expect.stringMatching(/pruebo con gemini-2.5-flash/));
  });

  test('si todos están saturados da un error comprensible', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 503)));
    const promise = ai.generate(gemini, { parts: [] });
    const assertion = expect(promise).rejects.toMatchObject({ code: 'saturado', status: 503 });
    await vi.runAllTimersAsync();
    await assertion;
  });

  test('límite por minuto (429): espera y reintenta una vez', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse({}, 429))
      .mockResolvedValueOnce(geminiText('{"ok":1}'));
    vi.stubGlobal('fetch', fetch);
    const promise = ai.generate(gemini, { parts: [] });
    await vi.advanceTimersByTimeAsync(20000);
    expect(await promise).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('errores que no se arreglan reintentando se devuelven enseguida', async () => {
    const fetch = vi.fn(async () => jsonResponse({ error: { message: 'API key not valid' } }, 400));
    vi.stubGlobal('fetch', fetch);
    await expect(ai.generate(gemini, { parts: [] })).rejects.toThrow(/API key not valid/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('modelo retirado (404)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 404)));
    await expect(ai.generate(gemini, { parts: [] })).rejects.toMatchObject({ code: 'modelo' });
  });

  test('respuesta vacía o cortada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ candidates: [] })));
    await expect(ai.generate(gemini, { parts: [] })).rejects.toMatchObject({ code: 'vacio' });
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ candidates: [{ content: { parts: [{ text: '{"a":' }] }, finishReason: 'MAX_TOKENS' }] })));
    await expect(ai.generate(gemini, { parts: [] })).rejects.toMatchObject({ code: 'largo' });
  });
});

describe('generate con Ollama', () => {
  test('envía texto, imágenes y formato JSON a /api/chat', async () => {
    const fetch = vi.fn(async () => jsonResponse({ message: { content: '{"x":2}' } }));
    vi.stubGlobal('fetch', fetch);
    const r = await ai.generate(ollama, { system: 'S', parts: [ai.textPart('a'), ai.textPart('b'), ai.filePart('image/png', 'BASE64'), ai.filePart('application/pdf', 'PDF')] });
    expect(r).toEqual({ x: 2 });
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('http://localhost:11434/api/chat');
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: 'qwen2.5:7b', stream: false, format: 'json' });
    expect(body.messages).toEqual([{ role: 'system', content: 'S' }, { role: 'user', content: 'a\n\nb', images: ['BASE64'] }]);
  });
  test('error HTTP', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 500)));
    await expect(ai.generate(ollama, { parts: [] })).rejects.toThrow(/Ollama respondió 500/);
  });
  test('listOllamaModels', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ models: [{ name: 'a' }, { name: 'b' }] })));
    expect(await ai.listOllamaModels('http://x/')).toEqual(['a', 'b']);
  });
});

describe('parseJSON y blobToBase64', () => {
  test('lee JSON con texto o bloques de código alrededor', () => {
    expect(ai.parseJSON('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(ai.parseJSON('Aquí tienes: {"a":2} espero que sirva')).toEqual({ a: 2 });
  });
  test('formato ilegible', () => {
    expect(() => ai.parseJSON('nada de JSON')).toThrow(ai.AIError);
    expect(() => ai.parseJSON('{roto')).toThrow(/formato/);
  });
  test('blobToBase64 funciona con archivos grandes (por bloques)', async () => {
    const bytes = new Uint8Array(100000).map((_, i) => i % 256);
    const b64 = await ai.blobToBase64(new Blob([bytes]));
    expect(Buffer.from(b64, 'base64')).toEqual(Buffer.from(bytes));
  });
});
