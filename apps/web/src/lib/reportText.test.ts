import { describe, expect, it } from 'vitest';

import { parseReport, reportSpans } from './reportText.js';

describe('El texto de un reporte inteligente (2026-12-05)', () => {
  it('separa títulos, viñetas y párrafos', () => {
    const blocks = parseReport(
      [
        '## Resumen',
        'Se vendieron **$ 80.000** en la semana.',
        'Subió contra la anterior.',
        '',
        '## Lo que muestran los números',
        '- Keto lleva el **66,7%** de las unidades.',
        '* Faltan cobrar $ 10.000.',
        '1. Neuquén vende más.',
      ].join('\n'),
    );

    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'paragraph', 'heading', 'list']);
    expect(blocks[1]).toEqual({
      kind: 'paragraph',
      spans: [
        { bold: false, text: 'Se vendieron ' },
        { bold: true, text: '$ 80.000' },
        { bold: false, text: ' en la semana. Subió contra la anterior.' },
      ],
    });
    expect(blocks[3]?.kind === 'list' ? blocks[3].items.length : 0).toBe(3);
  });

  it('si la IA copia la guía del formato en el título, la saca', () => {
    expect(parseReport('## Resumen — dos o tres oraciones')[0]).toEqual({
      kind: 'heading',
      spans: [{ bold: false, text: 'Resumen' }],
    });
  });

  it('nunca interpreta HTML: llega como texto', () => {
    expect(reportSpans('<b>hola</b>')).toEqual([{ bold: false, text: '<b>hola</b>' }]);
  });
});
