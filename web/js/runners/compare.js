// Comparación flexible de la salida de un programa: busca cada valor esperado sin exigir el texto exacto del mensaje.
const fold = s => String(s).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();
const NUM = /-?\d+(?:[.,]\d+)?(?:e-?\d+)?/gi;

function numbersIn(text) {
  return (String(text).match(NUM) || []).map(n => Number(n.replace(',', '.')));
}

export function outputContains(stdout, expected) {
  const out = fold(stdout);
  const e = fold(expected);
  if (!e) return true;
  if (out.includes(e)) return true;
  // valores numéricos: 3 == 3.0, 2,5 == 2.5, redondeos pequeños
  if (/^-?\d+(?:[.,]\d+)?$/.test(e)) {
    const target = Number(e.replace(',', '.'));
    return numbersIn(stdout).some(n => Math.abs(n - target) <= Math.max(1e-6, Math.abs(target) * 1e-3));
  }
  // listas/vectores: [1, 2, 3] == [1,2,3] == 1 2 3
  const expNums = numbersIn(e);
  if (expNums.length > 1 && /^[\s\d.,;\-[\]()c]+$/.test(e)) {
    const outNums = numbersIn(stdout);
    for (let i = 0; i + expNums.length <= outNums.length; i++) {
      if (expNums.every((n, j) => Math.abs(outNums[i + j] - n) < 1e-6)) return true;
    }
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
