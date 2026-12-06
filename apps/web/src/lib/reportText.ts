/**
 * El texto de un reporte inteligente (2026-12-05), en bloques para pintar sin `innerHTML`.
 *
 * La IA escribe un markdown chico: "## Título", viñetas con "- " y **negrita**. Lo que no es eso
 * queda como párrafo, tal cual. Nunca se interpreta HTML: un "<b>" llega como texto.
 */
export type ReportSpan = { bold: boolean; text: string };
export type ReportBlock =
  | { kind: 'heading'; spans: ReportSpan[] }
  | { kind: 'list'; items: ReportSpan[][] }
  | { kind: 'paragraph'; spans: ReportSpan[] };

/** "**$ 80.000** vendidos" → negrita y texto. */
export function reportSpans(text: string): ReportSpan[] {
  const spans: ReportSpan[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*)/);
  for (const part of parts) {
    if (!part) continue;
    const bold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    spans.push({ bold, text: bold ? part.slice(2, -2) : part });
  }
  return spans;
}

export function parseReport(text: string): ReportBlock[] {
  const blocks: ReportBlock[] = [];
  let paragraph: string[] = [];
  let list: ReportSpan[][] | null = null;

  const flushParagraph = () => {
    if (paragraph.length)
      blocks.push({ kind: 'paragraph', spans: reportSpans(paragraph.join(' ')) });
    paragraph = [];
  };
  const flushList = () => {
    if (list?.length) blocks.push({ items: list, kind: 'list' });
    list = null;
  };

  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({
        kind: 'heading',
        spans: reportSpans((heading[1] ?? '').replace(/\s+—.*$/, '')),
      });
      continue;
    }
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) {
      flushParagraph();
      list ??= [];
      list.push(reportSpans(item[1] ?? ''));
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}
