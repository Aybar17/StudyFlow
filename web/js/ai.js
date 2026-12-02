// Proveedores de IA. Cada usuario usa su propia clave de Gemini (gratis en Google AI Studio) o su Ollama local.
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

export class AIError extends Error {
  constructor(message, code, status) { super(message); this.code = code; this.status = status; }
}

// Quien muestra la carga puede escuchar los reintentos para avisar al usuario.
let statusListener = () => {};
export function onAIStatus(fn) { statusListener = fn || (() => {}); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TRANSIENT = new Set([500, 502, 503, 504]);
const saturatedUntil = new Map();     // modelo -> momento hasta el que se evita
export let lastModelUsed = '';

export function providerReady(ajustes) {
  if (ajustes.proveedor === 'gemini') return Boolean(ajustes.geminiClave && ajustes.geminiModelo);
  if (ajustes.proveedor === 'ollama') return Boolean(ajustes.ollamaModelo);
  return false;
}

export function providerLabel(ajustes, { used = false } = {}) {
  if (ajustes.proveedor === 'gemini') return `Gemini · ${(used && lastModelUsed) || ajustes.geminiModelo || 'sin modelo'}`;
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
    const score = n => version(n) * 10 + (/flash/.test(n) ? 5 : 0) - (/lite/.test(n) ? 3 : 0) - (/(preview|exp|latest)/.test(n) ? 25 : 0) + (/pro/.test(n) ? -2 : 0) - (/-\d{2,}$/.test(n) ? 1 : 0);
    return score(b) - score(a);
  });
  return ranked[0] || '';
}

// Orden de modelos a probar: el elegido y, si está saturado, otros Flash disponibles.
export function fallbackModels(ajustes) {
  const all = (ajustes.geminiModelos || []).filter(n => /flash/.test(n) && n !== ajustes.geminiModelo);
  const ranked = [...all].sort((a, b) => (pickDefaultModel([a, b]) === a ? -1 : 1));
  return [ajustes.geminiModelo, ...ranked].filter(Boolean).slice(0, 4);
}

async function geminiGenerate(ajustes, request) {
  const now = Date.now();
  const all = fallbackModels(ajustes);
  const models = [...all.filter(m => !(saturatedUntil.get(m) > now)), ...all.filter(m => saturatedUntil.get(m) > now)];
  let lastError = null;
  for (const [mi, model] of models.entries()) {
    if (mi > 0) statusListener(`Gemini está saturado; pruebo con ${model}…`);
    const attempts = saturatedUntil.get(model) > now ? 1 : 3;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const text = await geminiOnce({ ...ajustes, geminiModelo: model }, request);
        saturatedUntil.delete(model);
        lastModelUsed = model;
        return text;
      } catch (e) {
        lastError = e;
        if (TRANSIENT.has(e.status)) saturatedUntil.set(model, Date.now() + 3 * 60000);
        if (e.status === 429 && attempt === 0) { statusListener('Límite por minuto de Gemini; espero 20 s…'); await sleep(20000); continue; }
        if (!TRANSIENT.has(e.status)) break;
        if (attempt < attempts - 1) { statusListener(`Gemini está saturado (error ${e.status}); reintento ${attempt + 2}/3…`); await sleep([3000, 8000][attempt]); }
      }
    }
    if (lastError && !TRANSIENT.has(lastError.status) && lastError.status !== 429) throw lastError;
  }
  throw lastError?.status && TRANSIENT.has(lastError.status)
    ? new AIError('Gemini está saturado ahora mismo (error 503); vuelve a intentarlo en unos minutos.', 'saturado', lastError.status)
    : lastError;
}

async function geminiOnce(ajustes, { system, parts, json = true, temperature = 0.4 }) {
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
  if (res.status === 429) throw new AIError('Has llegado al límite gratuito de Gemini. Espera un minuto y vuelve a intentarlo.', 'limite', 429);
  if (res.status === 400 || res.status === 403) {
    const err = await res.json().catch(() => ({}));
    throw new AIError(`Gemini rechazó la petición: ${err.error?.message || res.status}`, 'clave', res.status);
  }
  if (res.status === 404) throw new AIError(`El modelo ${ajustes.geminiModelo} ya no está disponible. Pulsa «Conectar y probar» en Ajustes.`, 'modelo', 404);
  if (!res.ok) throw new AIError(`Gemini respondió ${res.status}.`, 'http', res.status);
  const data = await res.json();
  const finish = data.candidates?.[0]?.finishReason;
  const text = data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
  if (!text) throw new AIError('Gemini no devolvió contenido (puede que lo haya bloqueado por seguridad).', 'vacio');
  if (finish === 'MAX_TOKENS' && json) throw new AIError('La respuesta de Gemini se cortó por larga. Vuelve a intentarlo o divide el PDF.', 'largo');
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
