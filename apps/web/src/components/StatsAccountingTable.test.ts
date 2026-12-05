import { describe, expect, it } from 'vitest';

import { groupBySite } from './StatsAccountingTable.js';

describe('Análisis contable agrupado por ciudad (2026-12-05)', () => {
  it('junta las filas de cada ciudad, en el orden en que aparecen', () => {
    const rows = [
      { id: 1, operatingSiteId: 'nqn', operatingSiteName: 'Neuquén' },
      { id: 2, operatingSiteId: 'mza', operatingSiteName: 'Mendoza' },
      { id: 3, operatingSiteId: 'nqn', operatingSiteName: 'Neuquén' },
    ];
    expect(
      groupBySite(rows).map((group) => [group.siteName, group.rows.map((row) => row.id)]),
    ).toEqual([
      ['Neuquén', [1, 3]],
      ['Mendoza', [2]],
    ]);
    expect(groupBySite([])).toEqual([]);
  });
});
