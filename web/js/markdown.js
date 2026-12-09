// Convierte Markdown (de la IA o del generador local) en HTML seguro, con fórmulas y diagramas.
import { marked } from '../vendor/marked/marked.esm.js';
import DOMPurify from '../vendor/dompurify/purify.es.mjs';
import katex from '../vendor/katex/katex.mjs';

const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs';
let mermaidPromise = null;
let diagramCounter = 0;
let mermaidQueue = Promise.resolve();   // Mermaid no admite dibujos simultáneos

const slug = s => String(s).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');

function renderMath(tex, display) {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'html', strict: 'ignore' });
  } catch {
    return `<code>${tex.replace(/</g, '&lt;')}</code>`;
  }
}

// Saca las fórmulas antes de pasar por Markdown para que no se rompan los guiones bajos ni los asteriscos.
function protectMath(md) {
  const store = [];
  const keep = html => `ⓜ${store.push(html) - 1}ⓜ`;
  const codeBlocks = [];
  // Marcador de uso privado (U+E000): no aparece en apuntes reales y no es un carácter de control.
  let text = md.replace(/```[\s\S]*?```|`[^`\n]+`/g, m => `C${codeBlocks.push(m) - 1}`);
  text = text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => keep(renderMath(tex.trim(), true)))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => keep(renderMath(tex.trim(), true)))
    .replace(/\\\((.+?)\\\)/g, (_, tex) => keep(renderMath(tex.trim(), false)))
    .replace(/(^|[^\\$\w])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\w)/g, (_, pre, tex) => pre + keep(renderMath(tex, false)));
  text = text.replace(/C(\d+)/g, (_, i) => codeBlocks[i]);
  return { text, store };
}

export function renderMarkdown(md) {
  const { text, store } = protectMath(String(md || ''));
  const headings = [];
  const renderer = new marked.Renderer();
  renderer.heading = function heading({ tokens, depth }) {
    const inner = this.parser.parseInline(tokens);
    const plain = inner.replace(/<[^>]+>/g, '');
    let id = slug(plain) || `seccion-${headings.length}`;
    while (headings.some(h => h.id === id)) id += '-2';
    if (depth >= 2 && depth <= 3) headings.push({ id, text: plain, depth });
    return `<h${depth} id="${id}">${inner}</h${depth}>`;
  };
  let html = marked.parse(text, { renderer, gfm: true, breaks: false });
  html = DOMPurify.sanitize(html, { ADD_ATTR: ['id', 'checked', 'disabled', 'type'], FORBID_TAGS: ['style', 'iframe', 'form'] });
  html = html.replace(/ⓜ(\d+)ⓜ/g, (_, i) => store[i]);
  return { html, headings };
}

export function renderInline(md) {
  const { html } = renderMarkdown(md);
  return html.replace(/^<p>([\s\S]*)<\/p>\s*$/, '$1');
}

// Mermaid deja elementos sueltos en <body> cuando falla; se borran.
export function removeMermaidLeftovers() {
  document.querySelectorAll('body > [id^="dmmd-"], body > svg[id^="mmd-"], body > [id^="mermaid-"]').forEach(el => el.remove());
}

export function cleanupMermaid(id) {
  document.querySelectorAll(`body > #${id}, body > #d${id}, body > [id^="dmmd-"], body > svg[id^="mmd-"], body > [id^="mermaid-"]`).forEach(el => el.remove());
}

// Arreglos habituales en diagramas escritos por la IA: etiquetas con caracteres especiales sin comillas.
// Recorre cada línea, encuentra nodos como A[...], B(...), C{...} (con paréntesis anidados) y pone la etiqueta entre comillas.
export function repairMermaid(src) {
  const OPEN = { '[': ']', '(': ')', '{': '}' };
  // Solo se quitan las comillas que envuelven toda la etiqueta; las internas pasan a simples.
  const unwrap = s => (/^".*"$/s.test(s) && s.length >= 2 ? s.slice(1, -1) : s);
  const clean = label => `"${unwrap(label.trim()).replace(/"/g, "'").replace(/\|/g, '/').replace(/[<>]/g, ' ')}"`;
  const fixLine = line => {
    if (/^\s*(flowchart|graph|%%|classDef|class |style |linkStyle|subgraph|end\b|direction)/.test(line)) return line;
    let out = '';
    let i = 0;
    while (i < line.length) {
      const m = /^[A-Za-z_][\w-]*/.exec(line.slice(i));
      const prevOk = i === 0 || /[\s;&>-]/.test(line[i - 1]);
      if (m && prevOk && OPEN[line[i + m[0].length]]) {
        const id = m[0];
        const j = i + id.length;
        const open = line[j];
        const close = OPEN[open];
        let depth = 0;
        let k = j;
        for (; k < line.length; k++) {
          if (line[k] === open) depth++;
          else if (line[k] === close) { depth--; if (depth === 0) break; }
        }
        if (k >= line.length) { out += line.slice(i); break; }
        const n = line[j + 1] === open && line[k - 1] === close ? 2 : 1;   // formas dobles: (( )) o {{ }}
        const label = line.slice(j + n, k - n + 1);
        out += `${id}${open.repeat(n)}${clean(label)}${close.repeat(n)}`;
        const end = k;
        i = end + 1;
        continue;
      }
      out += line[i];
      i++;
    }
    return out.replace(/\|([^|\n]*)\|/g, (_, l) => `|${l.replace(/"/g, "'")}|`);
  };
  return String(src).split('\n').map(fixLine).join('\n');
}

// Tras insertar el HTML: diagramas Mermaid, casillas de repaso clicables y enlaces internos del índice.
export async function enhance(root) {
  root.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.disabled = false; });
  root.querySelectorAll('a[href^="#"]').forEach(a => {
    const target = a.getAttribute('href').slice(1);
    a.addEventListener('click', e => {
      const el = root.querySelector(`#${CSS.escape(slug(decodeURIComponent(target)))}`) || root.querySelector(`#${CSS.escape(target)}`);
      if (el) { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });
  const blocks = [...root.querySelectorAll('pre > code.language-mermaid')];
  if (!blocks.length) return;
  try {
    if (!mermaidPromise) {
      mermaidPromise = import(MERMAID_URL).then(m => {
        m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', fontFamily: 'inherit', suppressErrorRendering: true });
        return m.default;
      });
    }
    const mermaid = await mermaidPromise;
    for (const [i, code] of blocks.entries()) {
      if (!root.isConnected) return;          // la pantalla ya cambió
      const original = code.textContent;
      const holder = document.createElement('figure');
      holder.className = 'diagram';
      const id = `mmd-${++diagramCounter}-${i}`;
      try {
        const svg = await (mermaidQueue = mermaidQueue.catch(() => {}).then(async () => {
          let source = original;
          if (!(await mermaid.parse(source, { suppressErrors: true }))) source = repairMermaid(original);
          if (!(await mermaid.parse(source, { suppressErrors: true }))) throw new Error('diagrama no válido');
          return (await mermaid.render(id, source)).svg;
        }));
        holder.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'], HTML_INTEGRATION_POINTS: { foreignobject: true } });
      } catch {
        holder.innerHTML = `<pre><code>${original.replace(/</g, '&lt;')}</code></pre><figcaption>La IA escribió este diagrama con un error y no se puede dibujar.</figcaption>`;
      } finally {
        cleanupMermaid(id);
      }
      code.parentElement.replaceWith(holder);
    }
  } catch {
    blocks.forEach(code => code.parentElement.classList.add('diagram-offline'));
  }
}
