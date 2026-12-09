// Utilidades compartidas por las pruebas.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// math.js está en web/vendor como script UMD (en el navegador se carga con <script>). Aquí se evalúa como
// CommonJS para no depender del "type" del package.json.
let math = null;
export function loadVendoredMath() {
  if (math) return math;
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'mathjs', 'math.js');
  const module = { exports: {} };
  new Function('module', 'exports', readFileSync(file, 'utf8'))(module, module.exports);
  math = module.exports;
  return math;
}

// Generador pseudoaleatorio reproducible (mulberry32) para fijar el azar en las pruebas.
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Respuesta mínima compatible con fetch.
export function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}
