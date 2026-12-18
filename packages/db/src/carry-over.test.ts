import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Database } from './index.js';
import { PostgresOperationsService } from './repositories/postgres-operations-service.js';
import * as schema from './schema/index.js';

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const SITE = 'a0000000-0000-4000-8000-000000000009';
const CUSTOMER = 'c0000000-0000-4000-8000-000000000001';
const CYCLE = 'd0000000-0000-4000-8000-000000000001';
const MENU = 'e0000000-0000-4000-8000-000000000001';
const FAMILY = 'f0000000-0000-4000-8000-000000000001';
const SIZE = 'f1000000-0000-4000-8000-000000000001';
const VARIANT = 'f2000000-0000-4000-8000-000000000001';
const OFFERING = 'f3000000-0000-4000-8000-000000000001';

// El período cierra el domingo 18 de octubre de 2026 a las 23:15 en Argentina.
const seed = `
  insert into operating_sites (id, slug, display_name, order_prefix)
  values ('${SITE}', 'caba', 'CABA', 'CABA');
  insert into customers (id, display_name) values ('${CUSTOMER}', 'Ana Prueba');
  insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at)
  values ('${CYCLE}', 'Octubre 3', '2026-10-12T12:00:00Z', '2026-10-17T12:00:00Z',
          '2026-10-19T02:15:00Z');
  insert into weekly_menus (id, sales_cycle_id, status) values ('${MENU}', '${CYCLE}', 'PUBLISHED');
  insert into product_families (id, code, display_name, kind)
  values ('${FAMILY}', 'keto', 'Keto', 'FIXED');
  insert into product_families (code, display_name, kind) values ('intuitivo', 'Intuitivo', 'COMPOSABLE');
  insert into product_sizes (id, code, display_name) values ('${SIZE}', '250', '250');
  insert into product_variants (id, product_family_id, product_size_id, code, display_name)
  values ('${VARIANT}', '${FAMILY}', '${SIZE}', 'keto-250', '250');
  insert into weekly_menu_prices (weekly_menu_id, product_size_id, unit_price_minor)
  values ('${MENU}', '${SIZE}', 7000000);
  insert into weekly_menu_offerings (id, weekly_menu_id, product_variant_id)
  values ('${OFFERING}', '${MENU}', '${VARIANT}');
  insert into weekly_menu_items (offering_id, slot, dish_name) values
    ('${OFFERING}', 1, 'A'), ('${OFFERING}', 2, 'B'), ('${OFFERING}', 3, 'C'),
    ('${OFFERING}', 4, 'D'), ('${OFFERING}', 5, 'E');
`;

let close: (() => Promise<void>) | null = null;
/*
 * Los lotes viven 30 días desde el cierre del período (19/10/2026): con el reloj real, desde el
 * 18/11/2026 todos los lotes de este archivo nacían vencidos y seis tests fallaban sin que nada
 * cambiara. Se fija sólo la fecha de JavaScript, a una semana del cierre, y sólo en los tests de
 * lotes: los que comparan con el now() de la base necesitan el reloj real.
 */
function relojDeLote() {
  vi.useFakeTimers({ now: new Date('2026-10-26T12:00:00Z'), toFake: ['Date'] });
}

afterEach(() => {
  vi.useRealTimers();
});

afterEach(async () => {
  await close?.();
  close = null;
});

async function base() {
  const client = new PGlite();
  await client.waitReady;
  for (const file of readdirSync(migrationsFolder)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of readFileSync(join(migrationsFolder, file), 'utf8')
      .split('--> statement-breakpoint')
      .map((part) => part.trim())
      .filter((part) => part.length > 0 && !/^(--[^\n]*\n?)*$/.test(part))) {
      await client.exec(statement);
    }
  }
  await client.exec(seed);
  close = () => client.close();
  const db = drizzle(client, { schema }) as unknown as Database;
  return {
    client,
    service: new PostgresOperationsService(db, { geocode: () => Promise.resolve([]), key: 'x' }),
  };
}

const contexto = { correlationId: 'c', requestId: 'r', source: 'test' };
const pedido = (deliveryDate: string) => ({
  customerId: CUSTOMER,
  deliveryAddress: 'Calle 1',
  deliveryDate,
  dietaryInstructions: [],
  items: [{ offeringId: OFFERING, quantityUnits: 1 }],
  menuId: MENU,
  operatingSiteId: SITE,
  paymentExpectation: 'Efectivo',
  source: 'manual',
});

const CYCLE_B = 'd0000000-0000-4000-8000-000000000002';
const MENU_B = 'e0000000-0000-4000-8000-000000000002';
const OFFERING_B = 'f3000000-0000-4000-8000-000000000002';

// El período B, el siguiente, con el mismo Keto 250 en su menú.
const seedB = `
  insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at)
  values ('${CYCLE_B}', 'Octubre 4', '2126-10-19T12:00:00Z', '2126-10-24T12:00:00Z',
          '2126-10-26T02:15:00Z');
  insert into weekly_menus (id, sales_cycle_id, status) values ('${MENU_B}', '${CYCLE_B}', 'PUBLISHED');
  insert into weekly_menu_prices (weekly_menu_id, product_size_id, unit_price_minor)
  values ('${MENU_B}', '${SIZE}', 7500000);
  insert into weekly_menu_offerings (id, weekly_menu_id, product_variant_id)
  values ('${OFFERING_B}', '${MENU_B}', '${VARIANT}');
`;

describe('stock de períodos anteriores (lotes)', () => {
  beforeEach(relojDeLote);

  async function cerrarConSobrante() {
    const { client, service } = await base();
    await client.exec(seedB);
    // El menú de A es de CABA: de ahí es lo que sobra si no se vendió nada.
    await client.exec(`update weekly_menus set operating_site_id = '${SITE}'`);
    // A cocinó 4 Keto 250 de más y no los vendió.
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 4, variantName: '250' }],
      contexto,
    );
    const closed = await service.setCycleClosed(CYCLE, true, contexto);
    const [lot] = await service.listStockLots({ onlyAvailable: true, operatingSiteId: SITE });
    return { client, closed, lot, service };
  }

  it('al cerrar A, lo que sobró queda solo como lote de A en su ciudad', async () => {
    const { closed, lot, service } = await cerrarConSobrante();
    expect(closed.stockLots).toEqual([
      { familyName: 'Keto', operatingSiteName: 'CABA', quantityUnits: 4, variantName: '250' },
    ]);
    // En A no queda nada disponible: salió como baja con ese motivo.
    const reportA = await service.surplusReport(CYCLE);
    expect(reportA.items.find((item) => item.familyName === 'Keto')?.disponible).toBe(0);
    expect(lot).toMatchObject({ available: 4, cycleAlias: 'Octubre 3', soldUnits: 0 });
  });

  it('las planillas de B muestran lo de A aparte: lo vendido y lo que queda (2026-12-18)', async () => {
    const { lot, service } = await cerrarConSobrante();
    const renglon = { cycleAlias: 'Octubre 3', familyName: 'Keto', variantName: '250' };
    expect(await service.previousStock(CYCLE_B, SITE)).toMatchObject([
      { ...renglon, remaining: 4, soldInCycle: 0 },
    ]);
    await service.createOrder(
      {
        ...pedido('2126-10-26'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING_B, quantityUnits: 3, stockLotId: lot?.id }],
        menuId: MENU_B,
      },
      contexto,
    );
    expect(await service.previousStock(CYCLE_B, SITE)).toMatchObject([
      { ...renglon, remaining: 1, soldInCycle: 3 },
    ]);
    // En la planilla de A no va: ya está en lo que A cocinó.
    expect(await service.previousStock(CYCLE, SITE)).toEqual([]);
  });

  it('se vende en B desde el lote: no se cocina, conserva el origen y no deja vender de más', async () => {
    const { lot, service } = await cerrarConSobrante();
    const order = await service.createOrder(
      {
        ...pedido('2126-10-26'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING_B, quantityUnits: 3, stockLotId: lot?.id }],
        menuId: MENU_B,
        source: 'whatsapp',
      },
      contexto,
    );
    // El pedido conserva por dónde entró y la vianda dice de qué período es.
    expect(order).toMatchObject({ source: 'whatsapp' });
    expect(order.items[0]?.stockLot).toMatchObject({ cycleAlias: 'Octubre 3' });
    // Ya está cocinada: no suma a lo que hay que cocinar en B.
    expect((await service.kitchenSummary(CYCLE_B)).base).toEqual([]);
    await expect(
      service.createOrder(
        {
          ...pedido('2126-10-26'),
          items: [{ offeringId: OFFERING_B, quantityUnits: 2, stockLotId: lot?.id }],
          menuId: MENU_B,
        },
        contexto,
      ),
    ).rejects.toThrow(/queda 1/);
    const [after] = await service.listStockLots({ operatingSiteId: SITE });
    expect(after).toMatchObject({ available: 1, soldUnits: 3 });
  });

  it('a un pedido ya cargado se le suma stock, también con el período cerrado (2026-12-17)', async () => {
    const { client, lot, service } = await cerrarConSobrante();
    const cooked = { offeringId: OFFERING_B, quantityUnits: 1 };
    const order = await service.createOrder(
      {
        ...pedido('2126-10-26'),
        initialStatus: 'CONFIRMED' as const,
        items: [cooked],
        menuId: MENU_B,
      },
      contexto,
    );
    await client.exec(`update sales_cycles set status = 'CLOSED' where id = '${CYCLE_B}'`);

    const edit = (items: Parameters<typeof service.updateOrder>[1]['items']) =>
      service.updateOrder(order.id, { items }, false, contexto);
    const edited = await edit([cooked, { ...cooked, quantityUnits: 2, stockLotId: lot?.id }]);
    expect(edited.items).toHaveLength(2);
    expect(edited.totalMinor).toBe(order.totalMinor * 3);
    expect((await service.listStockLots({ operatingSiteId: SITE }))[0]).toMatchObject({
      available: 2,
      soldUnits: 2,
    });

    // No más de lo que queda: las suyas no cuentan como vendidas a otro.
    await edit([cooked, { ...cooked, quantityUnits: 4, stockLotId: lot?.id }]);
    await expect(
      edit([cooked, { ...cooked, quantityUnits: 5, stockLotId: lot?.id }]),
    ).rejects.toThrow(/quedan 4/);
    // Lo que se cocina sigue trabado.
    await expect(edit([{ ...cooked, quantityUnits: 2 }])).rejects.toThrow(/ya cerró/);
    // Sacar el stock lo devuelve.
    await edit([cooked]);
    expect((await service.listStockLots({ operatingSiteId: SITE }))[0]).toMatchObject({
      available: 4,
    });
  });

  it('un lote vencido (más de un mes) no se vende', async () => {
    const { client, lot, service } = await cerrarConSobrante();
    await client.exec(`update stock_lots set expires_at = '2020-01-01T00:00:00Z'`);
    expect(await service.listStockLots({ onlyAvailable: true, operatingSiteId: SITE })).toEqual([]);
    await expect(
      service.createOrder(
        {
          ...pedido('2126-10-26'),
          items: [{ offeringId: OFFERING_B, quantityUnits: 1, stockLotId: lot?.id }],
          menuId: MENU_B,
        },
        contexto,
      ),
    ).rejects.toThrow(/venció/);
  });

  it('se corrige: no menos de lo vendido, y se da de baja lo que queda', async () => {
    const { lot, service } = await cerrarConSobrante();
    await service.createOrder(
      {
        ...pedido('2126-10-26'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING_B, quantityUnits: 2, stockLotId: lot?.id }],
        menuId: MENU_B,
      },
      contexto,
    );
    await expect(
      service.updateStockLot(lot?.id ?? '', { quantityUnits: 1 }, contexto),
    ).rejects.toThrow(/ya se vendieron 2/);
    await service.updateStockLot(lot?.id ?? '', { writeOffRemaining: true }, contexto);
    const [after] = await service.listStockLots({ operatingSiteId: SITE });
    expect(after).toMatchObject({ available: 0, soldUnits: 2, writtenOffUnits: 2 });
  });
});

describe('informe del período', () => {
  it('resume lo vendido, la plata por medio de pago, quién debe y el stock', async () => {
    const { client, service } = await base();
    await client.exec(seedB);
    const pagado = (await service.createOrder(
      { ...pedido('2026-10-18'), initialStatus: 'CONFIRMED' },
      contexto,
    )) as { id: string };
    await service.createOrder(
      { ...pedido('2026-10-18'), initialStatus: 'CONFIRMED', paymentExpectation: 'Transferencia' },
      contexto,
    );
    const cancelado = (await service.createOrder(pedido('2026-10-18'), contexto)) as {
      id: string;
    };
    await client.exec(`update orders set paid_at = now() where id = '${pagado.id}';
      update orders set status = 'CANCELLED' where id = '${cancelado.id}';`);
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 4, variantName: '250' }],
      contexto,
    );
    await service.setCycleClosed(CYCLE, true, contexto);

    const report = await service.cycleReport(CYCLE);

    expect(report.totals).toMatchObject({
      orderCount: 2,
      paidMinor: 7_000_000,
      pendingMinor: 7_000_000,
      totalMinor: 14_000_000,
    });
    expect(report.cancelled).toMatchObject({ cookedCount: 0, count: 1, totalMinor: 7_000_000 });
    expect(report.receivables).toHaveLength(1);
    expect(report.receivables[0]?.orders[0]?.paymentExpectation).toBe('Transferencia');
    // El stock: 4 de la semana, que pasaron al período siguiente.
    expect(report.stock).toEqual([
      {
        carriedIn: 0,
        carriedOut: 4,
        familyName: 'Keto',
        planned: 4,
        sold: 0,
        variantName: '250',
        writtenOff: 0,
      },
    ]);
  });
});

describe('etiquetas impresas', () => {
  it('recuerda lo impreso y cuenta las veces', async () => {
    const { service } = await base();
    await service.recordPrintedLabels(
      CYCLE,
      [
        { key: 'menu:A-1:Keto:250:0', kind: 'menu' },
        { key: 'plato:KETO:Lomo:0', kind: 'plato' },
      ],
      contexto,
    );
    await service.recordPrintedLabels(
      CYCLE,
      [{ key: 'menu:A-1:Keto:250:0', kind: 'menu' }],
      contexto,
    );

    const printed = await service.listPrintedLabels(CYCLE);
    expect(
      printed
        .map(({ key, printCount }) => ({ key, printCount }))
        .sort((a, b) => a.key.localeCompare(b.key)),
    ).toEqual([
      { key: 'menu:A-1:Keto:250:0', printCount: 2 },
      { key: 'plato:KETO:Lomo:0', printCount: 1 },
    ]);
  });
});

describe('cancelado después de cocinarse: pasa a stock', () => {
  const INT_VARIANT = 'f2000000-0000-4000-8000-000000000009';
  const INT_A = 'f3000000-0000-4000-8000-000000000008';
  const INT_B = 'f3000000-0000-4000-8000-000000000009';
  // El Intuitivo 250 en los menús de A y de B.
  const seedIntuitivo = `
    insert into product_variants (id, product_family_id, product_size_id, code, display_name)
    values ('${INT_VARIANT}', (select id from product_families where code = 'intuitivo'),
            '${SIZE}', 'intuitivo-250', '250');
    insert into weekly_menu_offerings (id, weekly_menu_id, product_variant_id)
    values ('${INT_A}', '${MENU}', '${INT_VARIANT}'), ('${INT_B}', '${MENU_B}', '${INT_VARIANT}');
  `;

  async function conB() {
    const { client, service } = await base();
    await client.exec(seedB);
    await client.exec(seedIntuitivo);
    await client.exec(`update weekly_menus set operating_site_id = '${SITE}'`);
    return { client, service };
  }

  const cancelar = (service: PostgresOperationsService, orderId: string, toStock: boolean) =>
    service.transitionOrder(orderId, 'CANCELLED', 'No lo quiso', false, true, contexto, {
      toStock,
    });

  it('lo fijo se suma al lote de su variedad y no sobra dos veces en el período', async () => {
    const { service } = await conB();
    const order = await service.createOrder(
      {
        ...pedido('2026-10-19'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING, quantityUnits: 2 }],
      },
      contexto,
    );
    await cancelar(service, order.id, true);
    const [lot] = await service.listStockLots({ operatingSiteId: SITE });
    expect(lot).toMatchObject({
      available: 2,
      cycleAlias: 'Octubre 3',
      dishes: [],
      familyName: 'Keto',
    });
    // En el período no aparece como sobrante: ya está en el lote.
    const report = await service.surplusReport(CYCLE);
    expect(report.items.find((item) => item.familyName === 'Keto')?.disponible ?? 0).toBe(0);
    // Al cerrar con 4 más de sobrante, se suman al mismo lote.
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 4, variantName: '250' }],
      contexto,
    );
    await service.setCycleClosed(CYCLE, true, contexto);
    const lots = await service.listStockLots({ operatingSiteId: SITE });
    expect(lots).toHaveLength(1);
    expect(lots[0]).toMatchObject({ available: 6 });
  });

  it('sin la casilla, no pasa nada al stock', async () => {
    const { service } = await conB();
    const order = await service.createOrder(
      { ...pedido('2026-10-19'), initialStatus: 'CONFIRMED' as const },
      contexto,
    );
    await cancelar(service, order.id, false);
    expect(await service.listStockLots({ operatingSiteId: SITE })).toEqual([]);
  });

  it('el Intuitivo abre su lote con sus platos y se vende en B con esos platos', async () => {
    relojDeLote();
    const { service } = await conB();
    const order = await service.createOrder(
      {
        ...pedido('2026-10-19'),
        initialStatus: 'CONFIRMED' as const,
        items: [
          {
            offeringId: INT_A,
            quantityUnits: 1,
            selectedDishes: ['A', 'B', 'C', 'D', 'E', 'A'].map((dishName) => ({
              dishName,
              familyName: 'Keto',
            })),
          },
        ],
      },
      contexto,
    );
    await cancelar(service, order.id, true);
    const [lot] = await service.listStockLots({ onlyAvailable: true, operatingSiteId: SITE });
    expect(lot?.familyName).toBe('Intuitivo');
    expect(lot?.dishes.map((dish) => dish.dishName)).toEqual(['A', 'B', 'C', 'D', 'E', 'A']);
    expect(lot?.dishes[1]).toMatchObject({ familyName: 'Keto', slot: 2 });

    // B no tiene esos platos en su menú: igual se vende, con los platos del lote.
    const sold = await service.createOrder(
      {
        ...pedido('2126-10-26'),
        items: [{ offeringId: INT_B, quantityUnits: 1, stockLotId: lot?.id }],
        menuId: MENU_B,
      },
      contexto,
    );
    expect(sold.items[0]?.stockLot).toMatchObject({ cycleAlias: 'Octubre 3' });
    expect(sold.items[0]?.dishSelections).toEqual(['A', 'B', 'C', 'D', 'E', 'A']);
    // No se cocina en B.
    expect((await service.kitchenSummary(CYCLE_B)).base).toEqual([]);
    // Ya no queda: no se vende dos veces.
    await expect(
      service.createOrder(
        {
          ...pedido('2126-10-26'),
          items: [{ offeringId: INT_B, quantityUnits: 1, stockLotId: lot?.id }],
          menuId: MENU_B,
        },
        contexto,
      ),
    ).rejects.toThrow(/ya se vendió/);
    // Y el pedido original ya no se puede reactivar.
    await expect(
      service.transitionOrder(order.id, 'CONFIRMED', 'Lo quiso', true, true, contexto),
    ).rejects.toThrow(/ya se vendió/);
  });

  it('sigue contando en la producción de su período, y venderlo no lo suma ni lo resta (2026-11-14)', async () => {
    relojDeLote();
    const { service } = await conB();
    const order = await service.createOrder(
      {
        ...pedido('2026-10-19'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING, quantityUnits: 2 }],
      },
      contexto,
    );
    const keto = async () =>
      (await service.kitchenSummary(CYCLE)).base.find((row) => row.familyName === 'Keto')
        ?.quantityUnits ?? 0;
    expect(await keto()).toBe(2);
    await cancelar(service, order.id, true);
    // Se cocina igual: sólo cambió para quién.
    expect(await keto()).toBe(2);
    const [lot] = await service.listStockLots({ onlyAvailable: true, operatingSiteId: SITE });
    await service.createOrder(
      {
        ...pedido('2026-10-19'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING, quantityUnits: 1, stockLotId: lot?.id }],
      },
      contexto,
    );
    expect(await keto()).toBe(2);
    // Cancelado sin pasar a stock, sí deja de cocinarse.
    const other = await service.createOrder(
      { ...pedido('2026-10-19'), initialStatus: 'CONFIRMED' as const },
      contexto,
    );
    expect(await keto()).toBe(3);
    await cancelar(service, other.id, false);
    expect(await keto()).toBe(2);
  });

  it('cerrado, la producción queda como estaba al cerrar; reabierto, vuelve a moverse', async () => {
    const { service } = await conB();
    const order = await service.createOrder(
      {
        ...pedido('2026-10-19'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING, quantityUnits: 2 }],
      },
      contexto,
    );
    await service.setCycleClosed(CYCLE, true, contexto);
    await cancelar(service, order.id, false);
    const frozen = await service.kitchenSummary(CYCLE);
    expect(frozen.frozenAt).not.toBeNull();
    expect(frozen.base.map((row) => [row.familyName, row.quantityUnits])).toEqual([['Keto', 2]]);
    // También por ciudad.
    expect((await service.kitchenSummary(CYCLE, SITE)).base[0]?.quantityUnits).toBe(2);

    await service.setCycleClosed(CYCLE, false, contexto);
    const live = await service.kitchenSummary(CYCLE);
    expect(live.frozenAt).toBeNull();
    expect(live.base).toEqual([]);

    await service.setCycleClosed(CYCLE, true, contexto);
    expect((await service.kitchenSummary(CYCLE)).base).toEqual([]);
  });

  it('reactivar un pedido que pasó a stock saca sus viandas del lote', async () => {
    const { service } = await conB();
    const order = await service.createOrder(
      {
        ...pedido('2026-10-19'),
        initialStatus: 'CONFIRMED' as const,
        items: [{ offeringId: OFFERING, quantityUnits: 2 }],
      },
      contexto,
    );
    await cancelar(service, order.id, true);
    await service.transitionOrder(order.id, 'CONFIRMED', 'Lo quiso', true, true, contexto);
    const [lot] = await service.listStockLots({ operatingSiteId: SITE });
    expect(lot).toMatchObject({ available: 0, quantityUnits: 0 });
  });
});

describe('Intuitivo de un período anterior cargado a mano', () => {
  const lote = {
    dishes: [
      { dishName: 'A', familyName: 'Keto', slot: 1 },
      { dishName: 'C', familyName: 'Keto', slot: 3 },
    ],
    name: 'Intuitivo sin lácteos',
    operatingSiteId: SITE,
    quantityUnits: 2,
    salesCycleId: CYCLE,
    variantName: '250',
  };

  it('queda como stock con su nombre y sus platos, y vence un mes después de cargarlo', async () => {
    const { service } = await base();

    await service.createIntuitivoLot(lote, contexto);

    const [lot] = await service.listStockLots({ operatingSiteId: SITE });
    expect(lot).toMatchObject({
      available: 2,
      cycleAlias: 'Octubre 3',
      dishes: lote.dishes,
      expired: false,
      familyName: 'Intuitivo',
      notes: 'Intuitivo sin lácteos',
      variantName: '250',
    });
    expect(new Date(lot?.expiresAt ?? 0).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  it('no acepta un plato que no estaba en el menú de ese período', async () => {
    const { service } = await base();

    await expect(
      service.createIntuitivoLot(
        { ...lote, dishes: [{ dishName: 'Z', familyName: 'Keto', slot: null }] },
        contexto,
      ),
    ).rejects.toThrow('no está en el menú');
  });

  it('no acepta un período de hace más de cuatro meses', async () => {
    const { client, service } = await base();
    const viejo = 'd0000000-0000-4000-8000-000000000099';
    const desde = new Date();
    desde.setMonth(desde.getMonth() - 5);
    const dia = (n: number) => new Date(desde.getTime() + n * 86_400_000).toISOString();
    await client.exec(`
      insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at)
      values ('${viejo}', 'Viejo', '${desde.toISOString()}', '${dia(5)}', '${dia(6)}');
    `);

    await expect(
      service.createIntuitivoLot({ ...lote, salesCycleId: viejo }, contexto),
    ).rejects.toThrow('últimos 4 meses');
  });
});

describe('planilla de cocina enviada y cancelado después (2026-10-28)', () => {
  const cancelarSinStock = (service: PostgresOperationsService, orderId: string) =>
    service.transitionOrder(orderId, 'CANCELLED', 'No lo quiso', false, true, contexto, {
      toStock: false,
    });

  it('anota la planilla, avisa el cancelado, lo pasa a stock después y el informe lo separa', async () => {
    const { service } = await base();
    const ana = await service.createOrder(
      { ...pedido('2026-10-19'), initialStatus: 'CONFIRMED' as const },
      contexto,
    );
    // La planilla sale con el pedido de Ana.
    await service.recordKitchenSheet(CYCLE, null, 'xlsx', { totalUnits: 1 }, contexto);
    expect((await service.orderKitchenStatus(ana.id)).sentToKitchenAt).not.toBeNull();

    // Se cancela sin pasar a stock: la próxima planilla ya no lo trae, y el aviso lo marca.
    await cancelarSinStock(service, ana.id);
    const sheets = await service.listKitchenSheets(CYCLE, null);
    expect(sheets.items).toHaveLength(1);
    expect(sheets.changes?.removed).toMatchObject([
      { cancelledToStock: false, customerName: 'Ana Prueba', status: 'CANCELLED' },
    ]);

    // Después se sabe que estaba cocinado: pasa a stock, una sola vez.
    await service.cancelledOrderToStockLater(ana.id, contexto);
    expect(await service.listStockLots({ operatingSiteId: SITE })).toMatchObject([
      { available: 1, cycleAlias: 'Octubre 3', familyName: 'Keto' },
    ]);
    await expect(service.cancelledOrderToStockLater(ana.id, contexto)).rejects.toThrow(
      'ya están en el stock',
    );

    // El informe no lo suma como venta, y dice que se cocinó y pasó al stock.
    const report = await service.cycleReport(CYCLE);
    expect(report.totals.orderCount).toBe(0);
    expect(report.cancelled).toMatchObject({ cookedCount: 1, count: 1 });
    expect(report.cancelled.orders).toMatchObject([
      { customerName: 'Ana Prueba', sentToKitchen: true, toStock: true },
    ]);
  });

  it('el pie de la lista suma todo lo filtrado, sin cancelados', async () => {
    const { service } = await base();
    for (let index = 0; index < 3; index += 1)
      await service.createOrder(
        { ...pedido('2026-10-19'), initialStatus: 'CONFIRMED' as const },
        contexto,
      );
    const cancelado = await service.createOrder(
      { ...pedido('2026-10-19'), initialStatus: 'CONFIRMED' as const },
      contexto,
    );
    await cancelarSinStock(service, cancelado.id);

    const page = await service.listOrders({ cycleId: CYCLE, limit: 2 });
    expect(page.items).toHaveLength(2);
    expect(page.summary).toMatchObject({ orderCount: 4, units: 3, totalMinor: 3 * 7000000 });
  });
});
