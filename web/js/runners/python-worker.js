// Hilo aparte con Pyodide. Ejecuta el código del estudiante con una entrada simulada por teclado.
import { loadPyodide } from '../../vendor/pyodide/pyodide.mjs';

let pyodidePromise = null;
const HARNESS = `
import sys, io, json, builtins, traceback

def __sf_run(code, entrada, comprobacion):
    lines = entrada.split("\\n") if entrada else []
    pos = {"i": 0}
    out = io.StringIO()
    transcript = []
    class Tee(io.StringIO):
        def write(self, s):
            transcript.append(s)
            return out.write(s)
    tee = Tee()
    def fake_input(prompt=""):
        tee.write(str(prompt))
        if pos["i"] >= len(lines):
            raise EOFError("El programa pide más datos de los que tiene la prueba")
        value = lines[pos["i"]]
        pos["i"] += 1
        transcript.append(value + "\\n")
        return value
    ns = {"__name__": "__main__"}
    old_stdout, old_input = sys.stdout, builtins.input
    sys.stdout = tee
    builtins.input = fake_input
    result = {"stdout": "", "consola": "", "error": None, "comprobacion": None, "comprobacionError": None}
    try:
        exec(compile(code, "tu_codigo.py", "exec"), ns)
    except BaseException as e:
        tb = traceback.extract_tb(e.__traceback__)
        line = next((f.lineno for f in reversed(tb) if f.filename == "tu_codigo.py"), None)
        result["error"] = f"{type(e).__name__}: {e}" + (f" (línea {line})" if line else "")
    finally:
        sys.stdout = old_stdout
        builtins.input = old_input
    result["stdout"] = out.getvalue()
    result["consola"] = "".join(transcript)
    if comprobacion and not result["error"]:
        try:
            result["comprobacion"] = bool(eval(comprobacion, ns))
        except BaseException as e:
            result["comprobacionError"] = f"{type(e).__name__}: {e}"
    return json.dumps(result, ensure_ascii=False)
`;

async function getPyodide() {
  if (!pyodidePromise) {
    pyodidePromise = loadPyodide({ indexURL: new URL('../../vendor/pyodide/', import.meta.url).href }).then(async py => {
      await py.runPythonAsync(HARNESS);
      return py;
    });
  }
  return pyodidePromise;
}

self.onmessage = async ({ data }) => {
  const { id, code, casos } = data;
  try {
    const py = await getPyodide();
    const run = py.globals.get('__sf_run');
    const resultados = casos.map(c => JSON.parse(run(code, c.entrada || '', c.comprobacion || '')));
    run.destroy();
    self.postMessage({ id, ok: true, resultados });
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e?.message || e) });
  }
};
