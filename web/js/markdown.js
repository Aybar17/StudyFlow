// Convierte Markdown (de la IA o del generador local) en HTML seguro, con fórmulas y diagramas.
import { marked } from '../vendor/marked/marked.esm.js';
import DOMPurify from '../vendor/dompurify/purify.es.mjs';
import katex from '../vendor/katex/katex.mjs';

const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs';
let mermaidPromise = null;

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
  let text = md.replace(/```[\s\S]*?```|`[^`\n]+`/g, m => `\u0000C${codeBlocks.push(m) - 1}\u0000`);
  text = text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => keep(renderMath(tex.trim(), true)))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => keep(renderMath(tex.trim(), true)))
    .replace(/\\\((.+?)\\\)/g, (_, tex) => keep(renderMath(tex.trim(), false)))
    .replace(/(^|[^\\$\w])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\w)/g, (_, pre, tex) => pre + keep(renderMath(tex, false)));
  text = text.replace(/\u0000C(\d+)\u0000/g, (_, i) => codeBlocks[i]);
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
        m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', fontFamily: 'inherit' });
        return m.default;
      });
    }
    const mermaid = await mermaidPromise;
    for (const [i, code] of blocks.entries()) {
      const source = code.textContent;
      const holder = document.createElement('figure');
      holder.className = 'diagram';
      try {
        const { svg } = await mermaid.render(`mmd-${Date.now()}-${i}`, source);
        holder.innerHTML = DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'], HTML_INTEGRATION_POINTS: { foreignobject: true } });
      } catch {
        holder.innerHTML = `<pre><code>${source.replace(/</g, '&lt;')}</code></pre><figcaption>No se pudo dibujar este diagrama.</figcaption>`;
      }
      code.parentElement.replaceWith(holder);
    }
  } catch {
    blocks.forEach(code => code.parentElement.classList.add('diagram-offline'));
  }
}
