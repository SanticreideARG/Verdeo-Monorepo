import { describe, expect, it } from 'vitest';

import {
  byDelivery,
  debtAge,
  inPeriod,
  isOldDebt,
  periodSummaries,
  receivableWhere,
  reminderText,
  type DeliveryFilter,
  type Receivable,
  type ReceivableOrder,
} from './ReceivablesPage.js';

function order(overrides: Partial<ReceivableOrder> = {}): ReceivableOrder {
  return {
    addressLine1: 'Belgrano 123, Neuquén',
    addressLine2: null,
    createdAt: '2026-10-01T15:00:00.000Z',
    currency: 'ARS',
    cycleAlias: 'Octubre 2',
    cycleCloseAt: '2026-10-05T02:00:00.000Z',
    cycleId: 'cycle-oct-2',
    deliveryDate: '2026-10-07',
    deliveryTimeSlot: null,
    id: 'o',
    items: 'Keto 400 × 1',
    notes: null,
    orderTotalMinor: 8_500_000,
    paymentExpectation: 'Transferencia',
    publicNumber: 'NQN-00012',
    siteName: 'Neuquén',
    source: 'WHATSAPP',
    status: 'DELIVERED',
    totalMinor: 8_500_000,
    units: 1,
    zoneName: null,
    ...overrides,
  };
}

const ana: Receivable = {
  customer: { displayName: 'Ana Pérez', id: 'c', phone: null, whatsapp: '2994000000' },
  oldestDeliveryDate: '2026-10-07',
  orders: [order()],
  totalMinor: 8_500_000,
};

describe('Por cobrar', () => {
  it('dice desde cuándo se debe', () => {
    expect(debtAge('2026-10-20', '2026-10-21')).toBe('desde esta semana');
    expect(debtAge('2026-10-16', '2026-10-21')).toBe('hace 5 días');
    expect(debtAge('2026-10-07', '2026-10-21')).toBe('hace 2 semanas');
    expect(debtAge(null, '2026-10-21')).toBe('');
  });

  it('arma el aviso con cada pedido y el total', () => {
    const text = reminderText(ana);

    expect(text).toContain('¡Hola Ana!');
    expect(text).not.toContain('NQN-00012');
    expect(text).toContain('Keto 400 × 1');
    expect(text).toMatch(/Total: \$\s?85\.000/);
  });

  // El texto del Panel de control → Cobros (2026-12-05).
  it('usa el texto del Panel de control, con nombre, detalle y total', () => {
    const text = reminderText(ana, 'Hola {nombre}, debés {total}:\n{detalle}');
    expect(text).toMatch(/^Hola Ana, debés \$\s?85\.000(,00)?:\n• /);
    expect(text).toContain('Keto 400 × 1');
    expect(reminderText(ana, '   ')).toContain('Te escribimos de Verdeo');
  });

  it('marca la deuda vieja según las semanas elegidas', () => {
    expect(isOldDebt('2026-10-07', '2026-11-18', 6)).toBe(true);
    expect(isOldDebt('2026-10-07', '2026-11-17', 6)).toBe(false);
    expect(isOldDebt(null, '2026-11-18', 6)).toBe(false);
  });
});

describe('Por cobrar por período (2026-12-05)', () => {
  const beto: Receivable = {
    customer: { displayName: 'Beto', id: 'b', phone: null, whatsapp: null },
    oldestDeliveryDate: '2026-10-07',
    orders: [
      order({ id: 'b1', totalMinor: 1_000 }),
      order({
        cycleAlias: 'Noviembre 1',
        cycleCloseAt: '2026-11-02T02:00:00.000Z',
        cycleId: 'cycle-nov-1',
        deliveryDate: '2026-11-04',
        id: 'b2',
        totalMinor: 2_000,
      }),
    ],
    totalMinor: 3_000,
  };

  it('suma por período, del más reciente al más viejo', () => {
    expect(periodSummaries([ana, beto])).toEqual([
      expect.objectContaining({ alias: 'Noviembre 1', customers: 1, orders: 1, totalMinor: 2_000 }),
      expect.objectContaining({
        alias: 'Octubre 2',
        customers: 2,
        orders: 2,
        totalMinor: 8_501_000,
      }),
    ]);
  });

  it('dice de qué ciudad y período es, sin repetir (2026-12-05)', () => {
    const mixed: Receivable = {
      ...beto,
      orders: [...beto.orders, order({ id: 'b3', siteName: 'Mendoza' })],
    };
    expect(receivableWhere(mixed)).toEqual({
      periods: ['Octubre 2', 'Noviembre 1'],
      sites: ['Neuquén', 'Mendoza'],
    });
  });

  it('filtra un período y rehace el total de cada cliente', () => {
    const november = inPeriod([ana, beto], 'cycle-nov-1');
    expect(november.map((item) => [item.customer.displayName, item.totalMinor])).toEqual([
      ['Beto', 2_000],
    ]);
    expect(november[0]?.oldestDeliveryDate).toBe('2026-11-04');
    expect(inPeriod([ana, beto], '')).toHaveLength(2);
  });

  it('separa lo entregado de lo que falta entregar (2026-12-16)', () => {
    const carla: Receivable = {
      ...ana,
      customer: { ...ana.customer, displayName: 'Carla' },
      orders: [
        order({ id: 'c1', status: 'DELIVERED', totalMinor: 1_000 }),
        order({ id: 'c2', status: 'READY', totalMinor: 2_000 }),
      ],
    };
    const total = (delivery: DeliveryFilter) =>
      byDelivery([carla], delivery).map((item) => item.totalMinor);
    expect(total('delivered')).toEqual([1_000]);
    expect(total('pending')).toEqual([2_000]);
    expect(byDelivery([carla], '')[0]?.orders).toHaveLength(2);
  });
});
