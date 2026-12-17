import type { LabelData } from '@verdeo/labels';
import { describe, expect, it } from 'vitest';

import {
  adjustGroup,
  fillerLabels,
  looseLabels,
  menuGroups,
  plateGroups,
  type KitchenLabelRow,
} from './productionLabels.js';

const plate = (
  dish: string,
  abbreviation = 'KETO',
  side: string | null = null,
): KitchenLabelRow => ({
  abbreviation,
  composable: false,
  customerName: null,
  dish,
  side,
  sizeName: null,
});

const unit = (overrides: Partial<LabelData>): LabelData => ({
  composable: false,
  customerDisplayName: 'Ana Pérez',
  deliveryDate: '2026-10-24',
  deliveryZone: null,
  dietaryInstructions: [],
  dishIndex: 1,
  dishName: null,
  dishTotal: 5,
  dishes: [],
  familyName: 'Menú Nuevo Keto',
  orderPublicNumber: 'NQN-00001',
  unitIndex: 1,
  unitTotal: 1,
  variantName: '400',
  ...overrides,
});

describe('plateGroups', () => {
  it('agrupa por variedad, separa el acompañamiento y arma el pie con la fecha', () => {
    const groups = plateGroups(
      [plate('Lomo | Frittata'), plate('Lomo | Frittata'), plate('Curry', 'VEGETARIANO')],
      '2026-10-15',
    );

    expect(groups.map((group) => [group.title, group.labels.length])).toEqual([
      ['Platos KETO', 2],
      ['Platos VEGETARIANO', 1],
    ]);
    expect(groups[0]?.labels[0]).toEqual({
      dish: 'Lomo',
      footer: 'KETO ELAB # 15-10',
      key: 'plato:KETO::Lomo|Frittata:0',
      kind: 'plato',
      side: 'Frittata',
    });
    // La segunda del mismo plato tiene su propia clave.
    expect(groups[0]?.labels[1]?.key).toBe('plato:KETO::Lomo|Frittata:1');
  });

  it('la clave no cambia con la fecha de elaboración', () => {
    const a = plateGroups([plate('Lomo')], '2026-10-15')[0]?.labels[0]?.key;
    const b = plateGroups([plate('Lomo')], '2026-10-16')[0]?.labels[0]?.key;
    expect(a).toBe(b);
  });
});

describe('plateGroups del Intuitivo', () => {
  it('un grupo por pedido, con el menú de cada plato en el pie', () => {
    const groups = plateGroups(
      [
        plate('Lomo'),
        { ...plate('Curry', 'REAL'), composable: true, orderCustomer: 'Clara', orderKey: 'k1' },
        { ...plate('Wok', 'KETO'), composable: true, orderCustomer: 'Clara', orderKey: 'k1' },
      ],
      '2026-10-15',
    );
    expect(groups.map((group) => [group.title, group.labels.length])).toEqual([
      ['Platos KETO', 1],
      ['Platos de Clara', 2],
    ]);
    expect(groups[1]?.labels.map((label) => label.kind === 'plato' && label.footer)).toEqual([
      'REAL ELAB # 15-10',
      'KETO ELAB # 15-10',
    ]);
  });
});

describe('menuGroups', () => {
  it('una por vianda, por variedad y tamaño; el Intuitivo con el nombre del cliente', () => {
    const groups = menuGroups([
      unit({ unitIndex: 1, unitTotal: 2 }),
      unit({ unitIndex: 2, unitTotal: 2 }),
      unit({
        composable: true,
        customerDisplayName: 'Juan Manuel Brandan',
        familyName: 'Intuitivo',
        orderPublicNumber: 'NQN-00002',
      }),
    ]);

    expect(groups.map((group) => [group.title, group.labels.length, group.featured])).toEqual([
      ['KETO 400', 2, true],
      ['Juan Manuel Brandan · Menú especial 400', 1, true],
    ]);
    // Sólo el nombre y el tamaño: nunca la palabra Intuitivo.
    expect(groups[1]?.labels[0]).toMatchObject({ line: 'Juan Manuel Brandan', size: '400' });
  });

  it('las demás verticales no se imprimen siempre (van en Mostrar más)', () => {
    const groups = menuGroups([
      unit({ variantName: '250' }),
      unit({ familyName: 'Menú Real', orderPublicNumber: 'NQN-3' }),
    ]);
    expect(groups.map((group) => group.featured)).toEqual([false, false]);
  });

  it('no repite la vianda cuando llega una vez por plato', () => {
    const groups = menuGroups([unit({ dishIndex: 1 }), unit({ dishIndex: 2 })]);
    expect(groups[0]?.labels).toHaveLength(1);
  });

  const especial = (dishes: number, overrides: Partial<LabelData> = {}) =>
    unit({
      composable: true,
      dishes: Array.from({ length: dishes }, (_, index) => `Plato ${String(index)}`),
      familyName: 'Intuitivo',
      ...overrides,
    });

  it('dos Intuitivos iguales en un pedido son dos etiquetas, con claves distintas', () => {
    const labels = menuGroups([especial(5), especial(5)])[0]?.labels ?? [];
    expect(labels.map((label) => label.key)).toEqual([
      // La primera, con la clave de siempre: lo ya impreso se sigue reconociendo.
      'menu:NQN-00001:Intuitivo:400:1',
      'menu:NQN-00001:Intuitivo:400:2',
    ]);
  });

  it('dos renglones de la misma variedad fija también', () => {
    expect(menuGroups([unit({}), unit({})])[0]?.labels).toHaveLength(2);
  });

  it('un Intuitivo grande lleva una etiqueta por bolsa, de hasta seis platos', () => {
    const count = (...rows: LabelData[]) => menuGroups(rows)[0]?.labels.length;
    expect([6, 7, 12, 13, 18, 20].map((dishes) => count(especial(dishes)))).toEqual([
      1, 2, 2, 3, 3, 4,
    ]);
    // Partido a mano en 5, 5 y 3 da lo mismo que entero.
    expect(count(especial(5), especial(5), especial(3))).toBe(3);
  });
});

describe('menuGroups: stock con nombre (2026-11-28)', () => {
  it('una vertical con el nombre de quien la compra, a la vista y aparte de las fijas', () => {
    const groups = menuGroups([
      unit({
        customerDisplayName: 'Cristian',
        familyName: 'Menú Nuevo Keto',
        variantName: '250',
      }),
      unit({
        customerDisplayName: 'Cristian',
        familyName: 'Menú Nuevo Keto',
        orderPublicNumber: 'CIP-9',
        stockLabel: 'Noviembre 2',
        variantName: '250',
      }),
    ]);
    const stock = groups.find((group) => group.id.startsWith('menu:stock:'));
    expect(stock).toMatchObject({ featured: true });
    expect(stock?.title).toBe('Cristian · 250 Kcal · stock');
    // Sin fecha de elaboración (2026-12-04): se hace como un Intuitivo.
    expect(stock?.labels[0]).toEqual({
      key: expect.any(String) as string,
      kind: 'menu',
      line: 'Cristian',
      size: '250',
    });
    expect(groups.filter((group) => !group.id.startsWith('menu:stock:'))).toHaveLength(1);
  });
});

describe('looseLabels', () => {
  it('repite una etiqueta con claves propias que siguen la cuenta', () => {
    const template = {
      dish: 'Lomo',
      footer: 'KETO',
      key: 'plato:KETO::Lomo|:0',
      kind: 'plato' as const,
      side: null,
    };
    const first = looseLabels(template, 2, []);
    const more = looseLabels(template, 1, first);

    expect(first.map((label) => label.key)).toEqual([
      'suelta:plato:KETO::Lomo|:0',
      'suelta:plato:KETO::Lomo|:1',
    ]);
    expect(more[0]?.key).toBe('suelta:plato:KETO::Lomo|:2');
  });
});

describe('adjustGroup', () => {
  const group = plateGroups([plate('Lomo'), plate('Curry')], '2026-10-15')[0];

  it('saca del final y agrega repitiendo, como sueltas', () => {
    if (!group) throw new Error('sin grupo');
    expect(adjustGroup(group, -1).map((label) => label.key)).toEqual(['plato:KETO::Lomo|:0']);
    expect(adjustGroup(group, -5)).toEqual([]);
    const more = adjustGroup(group, 3);
    expect(more).toHaveLength(5);
    expect(more.slice(2).map((label) => label.kind === 'plato' && label.dish)).toEqual([
      'Lomo',
      'Curry',
      'Lomo',
    ]);
    expect(more[2]?.key).toBe('suelta:plato:KETO:0');
  });
});

describe('platos por tamaño', () => {
  it('el 250 y el 400 van en grupos separados', () => {
    const groups = plateGroups(
      [
        { ...plate('Lomo'), sizeName: '400' },
        { ...plate('Lomo'), sizeName: '250' },
        { ...plate('Curry'), sizeName: '400' },
      ],
      '2026-10-15',
    );
    expect(groups.map((group) => [group.title, group.labels.length])).toEqual([
      ['Platos KETO 400', 2],
      ['Platos KETO 250', 1],
    ]);
  });
});

describe('fillerLabels', () => {
  it('verticales Keto 400 para los lugares libres, como sueltas', () => {
    const labels = fillerLabels(3);
    expect(labels).toHaveLength(3);
    expect(labels[0]).toMatchObject({ kind: 'menu', line: 'KETO', size: '400' });
    expect(labels.every((label) => label.key.startsWith('suelta:'))).toBe(true);
    expect(fillerLabels(-1)).toEqual([]);
  });

  it('también con Keto 250', () => {
    const labels = fillerLabels(2, '250');
    expect(labels).toHaveLength(2);
    expect(labels[0]).toMatchObject({ kind: 'menu', line: 'KETO', size: '250' });
    expect(labels[0]?.key).toBe('suelta:relleno:keto-250:0');
  });
});
