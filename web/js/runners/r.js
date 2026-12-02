// Ejecuta R en el navegador con webR (se descarga de su CDN oficial la primera vez que se usa).
import { judge } from './compare.js';

const WEBR_URL = 'https://webr.r-wasm.org/v0.6.1/';
let webRPromise = null;

async function getWebR() {
  if (!webRPromise) {
    webRPromise = (async () => {
      const { WebR } = await import(`${WEBR_URL}webr.mjs`);
      const webR = new WebR({ baseUrl: WEBR_URL });
      await webR.init();
      return webR;
    })().catch(e => { webRPromise = null; throw e; });
  }
  return webRPromise;
}

const rString = s => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

async function runOne(webR, code, caso, timeout) {
  const lines = (caso.entrada || '').split('\n').filter((l, i, arr) => l !== '' || i < arr.length - 1);
  const prelude = `rm(list = ls(all.names = TRUE))
.sf_lines <- c(${lines.map(rString).join(', ')})
.sf_i <- 0
readline <- function(prompt = "") { cat(prompt); .sf_i <<- .sf_i + 1
  if (.sf_i > length(.sf_lines)) stop("El programa pide más datos de los que tiene la prueba")
  .sf_lines[.sf_i] }
`;
  const shelter = await new webR.Shelter();
  const timer = new Promise((_, reject) => setTimeout(() => reject(new Error(`El programa tardó más de ${Math.round(timeout / 1000)} s (¿hay un bucle infinito?).`)), timeout));
  try {
    const exec = shelter.captureR(`${prelude}\n${code}`, { withAutoprint: true, captureStreams: true, captureConditions: false })
      .then(r => {
        const err = r.output.find(o => o.type === 'stderr' && /^Error/.test(o.data));
        return {
          stdout: r.output.filter(o => o.type === 'stdout').map(o => o.data).join('\n'),
          error: err ? err.data.replace(/^Error( in [^:]*)?:\s*/, 'Error: ') : null,
        };
      })
      .catch(e => ({ stdout: '', error: String(e.message || e).replace(/^Error in .*?:\s*/, '') }));
    const res = await Promise.race([exec, timer]);
    if (caso.comprobacion && !res.error) {
      try {
        const check = await shelter.captureR(`cat(isTRUE(${caso.comprobacion}))`, { captureStreams: true });
        res.comprobacion = check.output.map(o => o.data).join('').trim() === 'TRUE';
      } catch (e) { res.comprobacionError = String(e.message || e); }
    }
    return res;
  } finally {
    shelter.purge();
  }
}

export async function testR(code, pruebas, { firstRun = false } = {}) {
  const webR = await getWebR();
  const out = [];
  for (const t of pruebas) {
    let run;
    try { run = await runOne(webR, code, t, firstRun ? 60000 : 10000); }
    catch (e) { webRPromise = null; run = { stdout: '', error: e.message }; }
    out.push({ descripcion: t.descripcion, ...judge(t, run), stdout: run.stdout });
  }
  return out;
}

export async function runR(code, entrada = '') {
  const webR = await getWebR();
  return runOne(webR, code, { entrada }, 60000);
}
