// Ejecuta Python en un hilo aparte; si tarda demasiado (bucle infinito) se corta y se vuelve a crear.
import { judge } from './compare.js';

let worker = null;
let counter = 0;
const pending = new Map();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./python-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    clearTimeout(p.timer);
    data.ok ? p.resolve(data.resultados) : p.reject(new Error(data.error));
  };
  worker.onerror = e => {
    for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error(e.message || 'Error al cargar Python')); }
    pending.clear();
    worker = null;
  };
  return worker;
}

export function warmUpPython() {
  return runCases('pass', [{ entrada: '' }], 120000).catch(() => {});
}

export function runCases(code, casos, timeout = 8000) {
  const w = getWorker();
  const id = ++counter;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      w.terminate();
      worker = null;
      reject(new Error(`El programa tardó más de ${Math.round(timeout / 1000)} s (¿hay un bucle infinito?).`));
    }, timeout);
    pending.set(id, { resolve, reject, timer });
    w.postMessage({ id, code, casos });
  });
}

// Ejecuta el código contra las pruebas del ejercicio. La primera vez también descarga Python (unos segundos).
export async function testPython(code, pruebas, { firstRun = false } = {}) {
  const runs = await runCases(code, pruebas, firstRun ? 120000 : 8000);
  return pruebas.map((t, i) => ({ descripcion: t.descripcion, ...judge(t, runs[i]), stdout: runs[i].consola || runs[i].stdout }));
}

export async function runPython(code, entrada = '', opts = {}) {
  const [r] = await runCases(code, [{ entrada }], opts.firstRun ? 120000 : 8000);
  return r;
}
