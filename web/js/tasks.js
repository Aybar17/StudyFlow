// Tareas de estudio que se piden a la IA: analizar la asignatura, preparar apuntes, crear actividades y corregir.
import { generate, textPart, filePart } from './ai.js';
import { SUBJECT_TYPES } from './core.js';

const SYSTEM = `Eres un profesor universitario del Grado en Ciencia de Datos e Inteligencia Artificial (Universidad de Granada).
Preparas material de repaso para estudiantes de primer curso que tienen el examen pronto.
Escribe en español de España, claro y directo. Usa SOLO la información de los apuntes que te pasan; si algo no está, no lo inventes.
Responde siempre con JSON válido, sin texto fuera del JSON.`;

const TYPES = Object.keys(SUBJECT_TYPES);
const clip = (text, max = 60000) => (text.length > max ? `${text.slice(0, max)}\n[...apuntes recortados...]` : text);
const str = v => (typeof v === 'string' ? v.trim() : '');
const strList = v => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

// Contenido del tema: texto extraído y, si el proveedor lo admite, los PDF originales (mejor para fórmulas y figuras).
function contentParts(material) {
  const parts = [];
  for (const pdf of material.pdfs || []) parts.push(filePart('application/pdf', pdf));
  parts.push(textPart(`APUNTES (texto extraído):\n${clip(material.texto)}`));
  return parts;
}

// ---------- 1. Analizar la asignatura ----------
export async function analyzeSubject(ajustes, { nombre, texto, instrucciones }) {
  const prompt = `Asignatura: «${nombre}».
${instrucciones ? `Preferencias del estudiante: ${instrucciones}\n` : ''}
Analiza los apuntes y decide qué tipo de práctica le sirve más para preparar el examen.
Tipos posibles: ${TYPES.map(t => `"${t}" (${SUBJECT_TYPES[t].nombre})`).join(', ')}.
- "programacion-python" o "programacion-r": el examen pide escribir código.
- "matematicas": el examen pide resolver ejercicios y dar resultados.
- "teoria": el examen pide definiciones, conceptos y relacionar ideas.

Devuelve:
{"tipo": "...", "justificacion": "1-2 frases", "mezcla": {"test": n, "corta": n, "codigo": n, "ejercicio": n},
 "consejos": ["3 consejos concretos para repasar ESTA asignatura"]}
"mezcla" son porcentajes que suman 100; pon 0 en los que no tengan sentido (por ejemplo, "codigo" en teoría).

${clip(texto, 20000)}`;
  const r = await generate(ajustes, { system: SYSTEM, parts: [textPart(prompt)], temperature: 0.2 });
  const tipo = TYPES.includes(r.tipo) ? r.tipo : 'teoria';
  const mezcla = {};
  for (const k of ['test', 'corta', 'codigo', 'ejercicio']) mezcla[k] = Math.max(0, Number(r.mezcla?.[k]) || 0);
  const total = Object.values(mezcla).reduce((a, b) => a + b, 0);
  return {
    tipo,
    justificacion: str(r.justificacion),
    mezcla: total ? mezcla : SUBJECT_TYPES[tipo].mezcla,
    consejos: strList(r.consejos).slice(0, 5),
    fecha: new Date().toISOString(),
  };
}

// ---------- 2. Apuntes prácticos ----------
export async function buildNotes(ajustes, { tema, materia, tipo, instrucciones, material }) {
  const extra = {
    'programacion-python': 'Incluye fragmentos de código Python comentados (```python) y la salida que producen. Señala errores típicos de sintaxis y de lógica.',
    'programacion-r': 'Incluye fragmentos de código R comentados (```r) y su salida. Señala errores típicos.',
    matematicas: 'Escribe las fórmulas en LaTeX entre $...$ (en línea) o $$...$$ (en bloque). Incluye al menos dos ejercicios resueltos paso a paso.',
    teoria: 'Incluye tablas comparativas cuando haya conceptos parecidos y ejemplos de la vida real.',
  }[tipo] || '';
  const prompt = `Tema: «${tema}» de la asignatura «${materia}».
${instrucciones ? `Preferencias del estudiante: ${instrucciones}\n` : ''}
Convierte los apuntes en un resumen PRÁCTICO para repasar antes del examen, en Markdown:
1. Empieza con "## Índice" y una lista numerada de las secciones.
2. Secciones con "##" y subsecciones con "###". Conceptos clave en **negrita**.
3. Cada concepto importante con un ejemplo corto.
4. Cuando ayude a entender un proceso, una clasificación o una relación, añade un diagrama Mermaid (\`\`\`mermaid, tipo flowchart TD). Escribe SIEMPRE las etiquetas entre comillas dobles, por ejemplo A["Matriz cuadrada"] --> B{"¿det = 0?"}; dentro de las etiquetas no uses | ni comillas dobles. Máximo 10 nodos.
5. Termina con "## Errores frecuentes" y "## Repaso de última hora" (lista de comprobación con - [ ]).
${extra}

Devuelve: {"markdown": "...", "flashcards": [{"frente": "pregunta o concepto", "dorso": "respuesta breve"}]}
Haz entre 10 y 20 flashcards.`;
  const r = await generate(ajustes, { system: SYSTEM, parts: [textPart(prompt), ...contentParts(material)], temperature: 0.3 });
  const markdown = str(r.markdown);
  if (markdown.length < 200) throw new Error('La IA devolvió unos apuntes demasiado cortos.');
  return {
    markdown,
    flashcards: (Array.isArray(r.flashcards) ? r.flashcards : [])
      .map(c => ({ frente: str(c?.frente), dorso: str(c?.dorso) }))
      .filter(c => c.frente && c.dorso)
      .slice(0, 25),
  };
}

// ---------- 3. Actividades ----------
function plan(mezcla, cantidad) {
  const entries = Object.entries(mezcla).filter(([, v]) => v > 0);
  const total = entries.reduce((a, [, v]) => a + v, 0) || 1;
  const out = {};
  let assigned = 0;
  for (const [k, v] of entries) { out[k] = Math.floor((v / total) * cantidad); assigned += out[k]; }
  const sorted = entries.sort((a, b) => b[1] - a[1]);
  for (let i = 0; assigned < cantidad; i = (i + 1) % sorted.length) { out[sorted[i][0]]++; assigned++; }
  return out;
}

const FORMATS = {
  test: '{"tipo":"test","enunciado":"...","opciones":["a","b","c","d"],"correcta":0,"explicacion":"por qué es la correcta"}',
  corta: '{"tipo":"corta","enunciado":"pregunta de respuesta corta","respuestaModelo":"respuesta ideal en 1-3 frases","ideasClave":["idea 1","idea 2","idea 3"],"explicacion":"..."}',
  codigo: '{"tipo":"codigo","lenguaje":"python|r","enunciado":"qué debe hacer el programa","plantilla":"código inicial opcional","solucion":"una solución correcta","pruebas":[{"descripcion":"...","entrada":"líneas que se escriben por teclado, separadas por \\n (o vacío)","salidaContiene":["textos o números que DEBEN aparecer en la salida"],"comprobacion":"expresión opcional que debe ser verdadera tras ejecutar, p. ej. suma(2,3) == 5 (en R: identical(suma(2,3), 5))"}],"pistas":["pista pequeña","pista mayor"]}',
  ejercicio: '{"tipo":"ejercicio","enunciado":"ejercicio con LaTeX entre $...$","resultado":"resultado final en sintaxis de math.js: número, fracción (3/4), expresión (2*x+1) o matriz ([[1,2],[3,4]])","variables":["x"],"solucion":"resolución paso a paso en Markdown con LaTeX","pistas":["..."]}',
};

export async function buildActivities(ajustes, { tema, materia, tipo, mezcla, cantidad = 10, instrucciones, material, fallos = [] }) {
  const reparto = plan(mezcla, cantidad);
  const lenguaje = tipo === 'programacion-r' ? 'r' : 'python';
  const prompt = `Tema: «${tema}» de «${materia}» (tipo: ${SUBJECT_TYPES[tipo]?.nombre || tipo}).
${instrucciones ? `Preferencias del estudiante (respétalas): ${instrucciones}\n` : ''}${fallos.length ? `El estudiante falló antes en: ${fallos.slice(-8).join(' | ')}. Refuerza esos puntos.\n` : ''}
Crea exactamente estas actividades de repaso tipo examen: ${Object.entries(reparto).map(([k, v]) => `${v} de tipo "${k}"`).join(', ')}.
Reglas:
- Varía la dificultad: algunas directas y otras que obliguen a relacionar ideas.
- "test": 4 opciones plausibles, una sola correcta.
- "corta": se debe poder responder en 1-3 frases; las "ideasClave" son lo mínimo para darla por buena, aunque se diga con otras palabras.
- "codigo" (lenguaje ${lenguaje}): ejercicios como los de clase (variables, condicionales, bucles, listas, diccionarios o funciones). Si el programa lee datos, usa input() en Python o readline() en R. Las pruebas NO deben exigir textos exactos de los mensajes, solo los valores clave, para que valgan varias soluciones correctas. Incluye 2-4 pruebas.
- "ejercicio": el "resultado" debe ser comprobable automáticamente. Si hay varias respuestas equivalentes, da la más simple.
Formatos:
${Object.keys(reparto).map(k => FORMATS[k]).join('\n')}

Devuelve: {"actividades": [ ... ]}`;
  const r = await generate(ajustes, { system: SYSTEM, parts: [textPart(prompt), ...contentParts(material)], temperature: 0.5 });
  return sanitizeActivities(r.actividades, lenguaje);
}

const SAFE_ID = /^[\w-]{1,100}$/;
const ORIGENES = new Set(['ia', 'local', 'banco']);

// Valida actividades que vienen de fuera (la IA o una copia importada) y descarta las mal formadas.
// Con keepIds se conservan los identificadores válidos y los metadatos (origen, fuente, nivel) de una copia.
export function sanitizeActivities(list, lenguajePorDefecto = 'python', { keepIds = false } = {}) {
  const out = [];
  const stamp = Date.now().toString(36);
  for (const [i, a] of (Array.isArray(list) ? list : []).entries()) {
    const id = keepIds && typeof a?.id === 'string' && SAFE_ID.test(a.id) ? a.id : `ia-${stamp}-${i}`;
    let item = null;
    if (a?.tipo === 'test') {
      const opciones = strList(a.opciones);
      const correcta = Number(a.correcta);
      if (str(a.enunciado) && opciones.length === 4 && new Set(opciones).size === 4 && Number.isInteger(correcta) && correcta >= 0 && correcta < 4) {
        item = { id, tipo: 'test', enunciado: str(a.enunciado), opciones, correcta, explicacion: str(a.explicacion) };
        if (keepIds && str(a.fuente)) item.fuente = str(a.fuente);
      }
    } else if (a?.tipo === 'corta') {
      if (str(a.enunciado) && str(a.respuestaModelo)) {
        item = { id, tipo: 'corta', enunciado: str(a.enunciado), respuestaModelo: str(a.respuestaModelo), ideasClave: strList(a.ideasClave).slice(0, 6), explicacion: str(a.explicacion) };
      }
    } else if (a?.tipo === 'codigo') {
      const pruebas = (Array.isArray(a.pruebas) ? a.pruebas : []).map(p => ({
        descripcion: str(p?.descripcion) || 'Prueba',
        entrada: typeof p?.entrada === 'string' ? p.entrada : '',
        salidaContiene: strList(p?.salidaContiene),
        comprobacion: str(p?.comprobacion),
      })).filter(p => p.salidaContiene.length || p.comprobacion);
      if (str(a.enunciado) && pruebas.length) {
        const lenguaje = /^r$/i.test(str(a.lenguaje)) ? 'r' : (/python/i.test(str(a.lenguaje)) ? 'python' : lenguajePorDefecto);
        item = { id, tipo: 'codigo', lenguaje, enunciado: str(a.enunciado), plantilla: str(a.plantilla), solucion: str(a.solucion), pruebas, pistas: strList(a.pistas) };
      }
    } else if (a?.tipo === 'ejercicio') {
      if (str(a.enunciado) && str(a.resultado)) {
        item = { id, tipo: 'ejercicio', enunciado: str(a.enunciado), resultado: str(a.resultado), variables: strList(a.variables), solucion: str(a.solucion), pistas: strList(a.pistas) };
      }
    }
    if (!item) continue;
    if (keepIds && ORIGENES.has(a.origen)) item.origen = a.origen;
    if (keepIds && Number.isInteger(a.nivel) && a.nivel >= 1 && a.nivel <= 5) item.nivel = a.nivel;
    out.push(item);
  }
  return out;
}

// ---------- 4. Corrección abierta ----------
export async function gradeShort(ajustes, { pregunta, respuesta }) {
  const prompt = `Corrige la respuesta de un estudiante. Acepta cualquier forma correcta de decirlo, aunque no use las mismas palabras que la respuesta modelo. Sé justo: no exijas detalles que la pregunta no pide.
Pregunta: ${pregunta.enunciado}
Respuesta modelo: ${pregunta.respuestaModelo}
Ideas clave: ${(pregunta.ideasClave || []).join('; ')}
Respuesta del estudiante: ${respuesta}

Devuelve: {"nota": 0-10, "correcta": true|false, "comentario": "qué está bien y qué falta, en 1-3 frases", "ideasPresentes": [...], "ideasFaltan": [...]}`;
  const r = await generate(ajustes, { system: SYSTEM, parts: [textPart(prompt)], temperature: 0.1 });
  const nota = Math.max(0, Math.min(10, Math.round(Number(r.nota) || 0)));
  return { nota, correcta: typeof r.correcta === 'boolean' ? r.correcta : nota >= 5, comentario: str(r.comentario), ideasPresentes: strList(r.ideasPresentes), ideasFaltan: strList(r.ideasFaltan) };
}

export async function reviewCode(ajustes, { actividad, codigo, resultados }) {
  const prompt = `Un estudiante ha resuelto este ejercicio de ${actividad.lenguaje === 'r' ? 'R' : 'Python'}. Su solución puede ser distinta de la de referencia y aun así ser correcta.
Enunciado: ${actividad.enunciado}
Su código:
${codigo}
Resultado de las pruebas automáticas: ${resultados.map(r => `${r.ok ? 'OK' : 'FALLO'} ${r.descripcion}${r.detalle ? ` (${r.detalle})` : ''}`).join('; ')}
Solución de referencia (solo para ti, no la copies entera en la respuesta): ${actividad.solucion}

Devuelve: {"comentario": "2-4 frases: si es correcto, qué podría mejorar; si falla, en qué línea o idea está el error y una pista sin dar la solución completa"}`;
  const r = await generate(ajustes, { system: SYSTEM, parts: [textPart(prompt)], temperature: 0.2 });
  return str(r.comentario);
}

export async function gradePhoto(ajustes, { actividad, imagen, mime }) {
  const prompt = `Corrige la resolución a mano de este ejercicio (foto adjunta). Acepta cualquier método correcto, no solo el de la solución de referencia.
Enunciado: ${actividad.enunciado}
Resultado correcto: ${actividad.resultado}
Solución de referencia: ${actividad.solucion}

Devuelve: {"nota": 0-10, "correcta": true|false, "resultadoLeido": "resultado final que ves en la foto", "comentario": "qué está bien y dónde está el primer error, si lo hay (2-4 frases)", "legible": true|false}`;
  const r = await generate(ajustes, { system: SYSTEM, parts: [textPart(prompt), filePart(mime, imagen)], temperature: 0.1 });
  const nota = Math.max(0, Math.min(10, Math.round(Number(r.nota) || 0)));
  return { nota, correcta: typeof r.correcta === 'boolean' ? r.correcta : nota >= 5, comentario: str(r.comentario), resultadoLeido: str(r.resultadoLeido), legible: r.legible !== false };
}
