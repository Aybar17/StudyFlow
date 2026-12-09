// Comparación flexible de la salida de un programa: busca cada valor esperado sin exigir el texto exacto del mensaje.
const fold = s => String(s).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
const NUM_COMMA_DECIMAL = /-?\d+(?:[.,]\d+)?(?:e-?\d+)?/gi;   // 2,5 es un número
const NUM_DOT_DECIMAL = /-?\d+(?:\.\d+)?(?:e-?\d+)?/gi;          // en listas, la coma separa: [1,2,3]

// Hay que decidir si «1,2» es un decimal o dos elementos: dentro de corchetes, paréntesis o con varias
// comas, se trata como lista.
const looksLikeList = text => /[[\]();]/.test(text) || (String(text).match(/,/g) || []).length > 1;

function numbersIn(text, { list = looksLikeList(text) } = {}) {
  return (String(text).match(list ? NUM_DOT_DECIMAL : NUM_COMMA_DECIMAL) || []).map(n => Number(n.replace(',', '.')));
}

function containsSequence(haystack, needle) {
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((n, j) => Math.abs(haystack[i + j] - n) < 1e-6)) return true;
  }
  return false;
}

export function outputContains(stdout, expected) {
  const out = fold(stdout);
  const e = fold(expected);
  if (!e) return true;
  if (out.includes(e)) return true;
  // valores numéricos: 3 == 3.0, 2,5 == 2.5, redondeos pequeños
  if (/^-?\d+(?:[.,]\d+)?$/.test(e)) {
    const target = Number(e.replace(',', '.'));
    const near = n => Math.abs(n - target) <= Math.max(1e-6, Math.abs(target) * 1e-3);
    return numbersIn(stdout, { list: false }).some(near) || numbersIn(stdout, { list: true }).some(near);
  }
  // listas/vectores: [1, 2, 3] == [1,2,3] == c(1, 2, 3) == 1 2 3
  const expNums = numbersIn(e);
  if (expNums.length > 1 && /^[\s\d.,;\-[\]()c]+$/.test(e)) {
    if (containsSequence(numbersIn(stdout, { list: true }), expNums) || containsSequence(numbersIn(stdout, { list: false }), expNums)) return true;
  }
  // True/TRUE, verdadero
  if (['true', 'false'].includes(e)) return out.includes(e) || out.includes(e === 'true' ? 'verdadero' : 'falso');
  return out.replace(/['"]/g, '').includes(e.replace(/['"]/g, ''));
}

export function judge(test, run) {
  if (run.error) return { ok: false, detalle: run.error };
  const missing = (test.salidaContiene || []).filter(x => !outputContains(run.stdout, x));
  if (missing.length) return { ok: false, detalle: `En la salida no aparece: ${missing.join(', ')}` };
  if (test.comprobacion && run.comprobacion !== true) {
    return { ok: false, detalle: run.comprobacionError ? `Al comprobar ${test.comprobacion}: ${run.comprobacionError}` : `No se cumple: ${test.comprobacion}` };
  }
  return { ok: true, detalle: '' };
}
