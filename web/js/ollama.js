// Generación opcional con un modelo local de Ollama. Si no está disponible, la app usa su generador propio.
export async function listModels(baseUrl) {
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/tags`);
  if (!res.ok) throw new Error(`Ollama respondió ${res.status}`);
  const data = await res.json();
  return (data.models || []).map(m => m.name);
}

export async function generateWithOllama(baseUrl, model, text, temaNombre) {
  const prompt = `Eres un profesor que prepara material de estudio en español de España.
A partir de los apuntes del tema "${temaNombre}", devuelve SOLO un JSON con esta forma:
{"resumen": ["frase", "..."], "preguntas": [{"enunciado": "...", "opciones": ["a","b","c","d"], "correcta": 0}]}
- "resumen": entre 4 y 8 frases breves con las ideas principales.
- "preguntas": 8 preguntas tipo test con 4 opciones y una sola correcta; "correcta" es el índice (0-3).
- Usa solo información de los apuntes.

APUNTES:
${text.slice(0, 12000)}`;
  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, prompt, format: 'json', stream: false }),
  });
  if (!res.ok) throw new Error(`Ollama respondió ${res.status}`);
  const data = await res.json();
  const parsed = JSON.parse(data.response);
  const resumen = Array.isArray(parsed.resumen) ? parsed.resumen.filter(s => typeof s === 'string') : [];
  const preguntas = (parsed.preguntas || [])
    .filter(q => q && typeof q.enunciado === 'string' && Array.isArray(q.opciones) && q.opciones.length === 4
      && Number.isInteger(q.correcta) && q.correcta >= 0 && q.correcta < 4)
    .map((q, i) => ({ id: `ollama-${Date.now()}-${i}`, enunciado: q.enunciado, opciones: q.opciones.map(String), correcta: q.correcta, fuente: '' }));
  if (!resumen.length && !preguntas.length) throw new Error('El modelo no devolvió material válido.');
  return { resumen, preguntas };
}
