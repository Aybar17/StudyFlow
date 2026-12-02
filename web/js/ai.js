// Proveedores de IA. Cada usuario usa su propia clave de Gemini (gratis en Google AI Studio) o su Ollama local.
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

export class AIError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

export function providerReady(ajustes) {
  if (ajustes.proveedor === 'gemini') return Boolean(ajustes.geminiClave && ajustes.geminiModelo);
  if (ajustes.proveedor === 'ollama') return Boolean(ajustes.ollamaModelo);
  return false;
}

export function providerLabel(ajustes) {
  if (ajustes.proveedor === 'gemini') return `Gemini · ${ajustes.geminiModelo || 'sin modelo'}`;
  if (ajustes.proveedor === 'ollama') return `Ollama · ${ajustes.ollamaModelo || 'sin modelo'}`;
  return 'Sin IA (generador del navegador)';
}

export const canReadImages = ajustes => ajustes.proveedor === 'gemini' || /vl|vision|llava|gemma3|qwen2\.5vl|minicpm-v/i.test(ajustes.ollamaModelo || '');

// ---------- Gemini ----------
export async function listGeminiModels(key) {
  const res = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (res.status === 400 || res.status === 403) throw new AIError('La clave no es válida o no tiene permisos.', 'clave');
  if (!res.ok) throw new AIError(`Gemini respondió ${res.status}.`, 'http');
  const data = await res.json();
  return (data.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => m.name.replace(/^models\//, ''))
    .filter(n => /gemini/.test(n) && !/(embedding|tts|image|audio|live|aqa|robotics|computer-use)/.test(n));
}

// Elige un modelo Flash reciente (buena relación velocidad/calidad en el plan gratuito).
export function pickDefaultModel(names) {
  const version = n => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const ranked = [...names].sort((a, b) => {
    const score = n => version(n) * 10 + (/flash/.test(n) ? 5 : 0) - (/lite/.test(n) ? 3 : 0) - (/(preview|exp)/.test(n) ? 1 : 0) + (/pro/.test(n) ? -2 : 0);
    return score(b) - score(a);
  });
  return ranked[0] || '';
}

async function geminiGenerate(ajustes, { system, parts, json = true, temperature = 0.4 }) {
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const res = await fetch(`${GEMINI}/models/${encodeURIComponent(ajustes.geminiModelo)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': ajustes.geminiClave },
    body: JSON.stringify(body),
  });
  if (res.status === 429) throw new AIError('Has llegado al límite gratuito de Gemini. Espera un minuto y vuelve a intentarlo.', 'limite');
  if (res.status === 400 || res.status === 403) {
    const err = await res.json().catch(() => ({}));
    throw new AIError(`Gemini rechazó la petición: ${err.error?.message || res.status}`, 'clave');
  }
  if (!res.ok) throw new AIError(`Gemini respondió ${res.status}.`, 'http');
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
  if (!text) throw new AIError('Gemini no devolvió contenido (puede que lo haya bloqueado por seguridad).', 'vacio');
  return text;
}

// ---------- Ollama ----------
export async function listOllamaModels(baseUrl) {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/tags`);
  if (!res.ok) throw new AIError(`Ollama respondió ${res.status}.`, 'http');
  const data = await res.json();
  return (data.models || []).map(m => m.name);
}

async function ollamaGenerate(ajustes, { system, parts, json = true, temperature = 0.4 }) {
  const text = parts.filter(p => p.text).map(p => p.text).join('\n\n');
  const images = parts.filter(p => p.inline_data && p.inline_data.mime_type.startsWith('image/')).map(p => p.inline_data.data);
  const res = await fetch(`${ajustes.ollamaUrl.replace(/\/$/, '')}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: ajustes.ollamaModelo,
      stream: false,
      ...(json ? { format: 'json' } : {}),
      options: { temperature, num_ctx: 16384 },
      messages: [
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: text, ...(images.length ? { images } : {}) },
      ],
    }),
  });
  if (!res.ok) throw new AIError(`Ollama respondió ${res.status}.`, 'http');
  const data = await res.json();
  return data.message?.content || '';
}

export function parseJSON(text) {
  const clean = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(clean); } catch { /* sigue */ }
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(clean.slice(start, end + 1)); } catch { /* sigue */ }
  }
  throw new AIError('La IA devolvió un formato que no se puede leer. Vuelve a intentarlo.', 'formato');
}

export async function generate(ajustes, request) {
  const run = ajustes.proveedor === 'gemini' ? geminiGenerate : ollamaGenerate;
  const raw = await run(ajustes, request);
  return request.json === false ? raw : parseJSON(raw);
}

export const textPart = text => ({ text });
export const filePart = (mime, base64) => ({ inline_data: { mime_type: mime, data: base64 } });

export async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < buf.length; i += 0x8000) binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(binary);
}
