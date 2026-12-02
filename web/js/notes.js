// Apuntes de repaso sin IA: ideas principales, tabla de conceptos y lista de comprobación.
import { summarize, quickFlashcards } from './core.js';

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

export function localNotes(tema, text) {
  const ideas = summarize(text, 8);
  const cards = quickFlashcards(text, 10);
  const lines = [
    `## Índice`,
    `1. [Ideas principales](#ideas-principales)`,
    `2. [Conceptos clave](#conceptos-clave)`,
    `3. [Repaso de última hora](#repaso-de-ultima-hora)`,
    ``,
    `## Ideas principales`,
    ...ideas.map(s => `- ${s}`),
    ``,
    `## Conceptos clave`,
    `| Concepto | En tus apuntes |`,
    `| --- | --- |`,
    ...cards.map(c => `| **${cell(c.frente)}** | ${cell(c.dorso)} |`),
    ``,
    `## Repaso de última hora`,
    ...cards.map(c => `- [ ] Sé explicar **${c.frente.toLowerCase()}** sin mirar.`),
    ``,
    `> Generado en tu navegador a partir de «${tema}». Con IA (Ajustes) tendrás secciones, ejemplos resueltos, diagramas y fórmulas.`,
  ];
  return { markdown: lines.join('\n'), flashcards: cards, origen: 'local' };
}
