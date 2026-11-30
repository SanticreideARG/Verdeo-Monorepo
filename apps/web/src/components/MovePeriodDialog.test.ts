import { describe, expect, it } from 'vitest';

import type { WeeklyMenu } from '../lib/operations.js';
import { periodChoices } from './MovePeriodDialog.js';

const menu = (id: string, cycle: string, openAt: string, operatingSiteId: string | null) =>
  ({
    cycle: {
      alias: cycle,
      closeAt: openAt,
      id: cycle,
      openAt,
      partialKitchenCutoffAt: openAt,
      status: 'OPEN',
    },
    id,
    operatingSiteId,
  }) as unknown as WeeklyMenu;

describe('periodChoices (2026-11-30)', () => {
  it('los de la ciudad del pedido (o generales), sin el suyo, con a cuántos queda', () => {
    const menus = [
      menu('m1', 'S1', '2026-11-01T12:00:00Z', null),
      menu('m2', 'S2', '2026-11-08T12:00:00Z', null),
      menu('m3', 'S3', '2026-11-15T12:00:00Z', 'mza'),
      menu('m4', 'S4', '2026-11-22T12:00:00Z', null),
      menu('m5', 'S5', '2026-11-29T12:00:00Z', 'nqn'),
      menu('m6', 'S6', '2026-12-06T12:00:00Z', null),
    ];
    expect(
      periodChoices(menus, 'm4', 'mza').map((period) => [period.alias, period.offset]),
    ).toEqual([
      ['S6', -1],
      ['S3', 1],
      ['S2', 2],
      ['S1', 3],
    ]);
  });
});
