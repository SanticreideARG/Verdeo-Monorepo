import { describe, expect, it } from 'vitest';

import { recentPeriods } from './recentPeriods.js';

const menu = (id: string, openAt: string) => ({ cycle: { openAt }, id });

describe('Los períodos de Nuevo pedido (2026-12-08)', () => {
  const menus = Array.from({ length: 10 }, (_, index) =>
    menu(`p${String(index + 1)}`, `2026-${String(index + 1).padStart(2, '0')}-01`),
  );

  it('muestra los 8 más recientes, el último arriba', () => {
    expect(recentPeriods(menus, 'p10', 8).map((item) => item.id)).toEqual([
      'p10',
      'p9',
      'p8',
      'p7',
      'p6',
      'p5',
      'p4',
      'p3',
    ]);
  });

  it('el elegido está aunque sea más viejo', () => {
    expect(
      recentPeriods(menus, 'p1', 8)
        .map((item) => item.id)
        .at(-1),
    ).toBe('p1');
    expect(recentPeriods(menus, 'p1', 8)).toHaveLength(9);
  });
});
