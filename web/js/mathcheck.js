// Comprueba resultados matemáticos aceptando formas equivalentes: 0,5 = 1/2, 2x+2 = 2(x+1), matrices, conjuntos de soluciones.
let mathLib = null;

export function setMath(lib) { mathLib = lib; }

export async function loadMath() {
  if (mathLib) return mathLib;
  if (globalThis.math) return (mathLib = globalThis.math);
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/mathjs/math.js', import.meta.url).href;
    s.onload = resolve;
    s.onerror = () => reject(new Error('No se pudo cargar math.js'));
    document.head.appendChild(s);
  });
  return (mathLib = globalThis.math);
}

export function normalizeMath(input) {
  let s = String(input ?? '').trim();
  s = s.replace(/^[a-zA-Z]\s*=\s*(?!=)/, '');                 // "x = 3" -> "3"
  s = s.replace(/[·×]/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  s = s.replace(/√\s*\(/g, 'sqrt(').replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)');
  s = s.replace(/π/g, 'pi').replace(/∞/g, 'Infinity');
  s = s.replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)').replace(/\\cdot/g, '*').replace(/\\sqrt\{([^}]*)\}/g, 'sqrt($1)');
  s = s.replace(/\\left|\\right/g, '').replace(/[{}]/g, m => (m === '{' ? '(' : ')')).replace(/\\/g, '');
  // coma decimal española cuando no hay vectores ni listas
  if (!/[[\];]/.test(s)) s = s.replace(/(\d),(\d)/g, '$1.$2');
  return s;
}

function splitSet(s) {
  return s.split(/;|\s+[oy]\s+/i).map(x => x.trim()).filter(Boolean);
}

function toPlain(value) {
  const m = mathLib;
  if (value && typeof value.toArray === 'function') return value.toArray();
  if (value && value.isFraction) return m.number(value);
  if (value && value.isComplex) return value;
  return value;
}

function closeEnough(a, b) {
  const m = mathLib;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => closeEnough(x, b[i]));
  }
  if (a?.isComplex || b?.isComplex) {
    const ca = m.complex(a), cb = m.complex(b);
    return closeEnough(ca.re, cb.re) && closeEnough(ca.im, cb.im);
  }
  const x = Number(a), y = Number(b);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return x === y;
  return Math.abs(x - y) <= Math.max(1e-6, 1e-4 * Math.max(Math.abs(x), Math.abs(y)));
}

function symbolsOf(node) {
  const names = new Set();
  node.traverse(n => {
    if (n.isSymbolNode && !(n.name in mathLib) && !['e', 'pi', 'i', 'Infinity'].includes(n.name)) names.add(n.name);
  });
  return [...names];
}

function equivalent(expected, given) {
  const m = mathLib;
  const ne = m.parse(expected);
  const ng = m.parse(given);
  const vars = [...new Set([...symbolsOf(ne), ...symbolsOf(ng)])];
  if (!vars.length) return closeEnough(toPlain(ne.evaluate()), toPlain(ng.evaluate()));
  // expresiones con variables: se comparan en varios puntos al azar
  for (let k = 0; k < 6; k++) {
    const scope = Object.fromEntries(vars.map(v => [v, 0.37 + k * 1.13 + vars.indexOf(v) * 0.71]));
    let a, b;
    try { a = toPlain(ne.evaluate(scope)); b = toPlain(ng.evaluate(scope)); } catch { return false; }
    if (!closeEnough(a, b)) return false;
  }
  return true;
}

export function checkMath(expectedRaw, givenRaw) {
  if (!mathLib) throw new Error('math.js no está cargado');
  const expected = normalizeMath(expectedRaw);
  const given = normalizeMath(givenRaw);
  if (!given) return { ok: false, motivo: 'Escribe un resultado.' };
  try {
    // Cada solución se normaliza por separado: «x = -2 o x = 2» -> ["-2", "2"].
    const expSet = splitSet(expected).map(normalizeMath);
    const givSet = splitSet(given).map(normalizeMath);
    if (expSet.length > 1 || givSet.length > 1) {
      if (expSet.length !== givSet.length) return { ok: false, motivo: `Se esperaban ${expSet.length} soluciones y has dado ${givSet.length}.` };
      const remaining = [...givSet];
      for (const e of expSet) {
        const idx = remaining.findIndex(g => { try { return equivalent(e, g); } catch { return false; } });
        if (idx < 0) return { ok: false, motivo: 'Alguna de las soluciones no es correcta.' };
        remaining.splice(idx, 1);
      }
      return { ok: true, motivo: 'Todas las soluciones son correctas.' };
    }
    return equivalent(expected, given)
      ? { ok: true, motivo: 'El resultado es equivalente al correcto.' }
      : { ok: false, motivo: 'El resultado no coincide.' };
  } catch {
    return { ok: false, motivo: 'No entiendo el formato. Usa, por ejemplo, 3/4, 2*x+1, sqrt(2) o [[1,2],[3,4]].' };
  }
}
