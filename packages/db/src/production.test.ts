import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it } from 'vitest';

import {
  OperationsConflictError,
  PostgresOperationsService,
} from './repositories/postgres-operations-service.js';
import type { Database } from './index.js';
import * as schema from './schema/index.js';

/**
 * Production reporting (CHAT-3-adjacent slice: "informar producción real", snapshots) and
 * excedente (coefficient, tracking, write-offs, opportunity-sale stock) against a real Postgres
 * engine. `demanda confirmada` comes from confirmed/ready/delivered orders whose source is not
 * `opportunity_sale`; opportunity sales draw from the excedente instead of adding to demand.
 */

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

async function migratedDatabase(): Promise<{
  client: PGlite;
  close: () => Promise<void>;
  db: Database;
}> {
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

  return {
    client,
    close: () => client.close(),
    db: drizzle(client, { schema }) as unknown as Database,
  };
}

const SITE = 'a0000000-0000-4000-8000-000000000009';
const CUSTOMER = 'c0000000-0000-4000-8000-000000000001';
const CYCLE = 'd0000000-0000-4000-8000-000000000001';
const MENU = 'e0000000-0000-4000-8000-000000000001';
const FAMILY = 'f0000000-0000-4000-8000-000000000001';
const SIZE = 'f1000000-0000-4000-8000-000000000001';
const VARIANT = 'f2000000-0000-4000-8000-000000000001';
const OFFERING = 'f3000000-0000-4000-8000-000000000001';

// One confirmed order for 4 units of Keto 250 — the only demand the cycle has — plus a published
// Keto 250 offering so a Keto 250 order (including an opportunity-sale one) can be created in the
// same cycle.
const seed = `
  insert into operating_sites (id, slug, display_name, order_prefix)
  values ('${SITE}', 'cipolletti', 'Cipolletti', 'CIP');
  insert into customers (id, display_name) values ('${CUSTOMER}', 'María Pérez');
  insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at)
  values ('${CYCLE}', 'Semana 34', '2026-08-20T12:00:00Z', '2026-08-25T23:00:00Z',
          '2026-08-26T22:00:00Z');
  insert into weekly_menus (id, sales_cycle_id, status)
  values ('${MENU}', '${CYCLE}', 'PUBLISHED');

  insert into product_families (id, code, display_name, kind)
  values ('${FAMILY}', 'keto', 'Keto', 'FIXED');
  -- resolveOrderItems always resolves the composable family, even for a FIXED order.
  insert into product_families (code, display_name, kind)
  values ('intuitivo', 'Intuitivo', 'COMPOSABLE');
  insert into product_sizes (id, code, display_name)
  values ('${SIZE}', '250', '250');
  insert into product_variants (id, product_family_id, product_size_id, code, display_name)
  values ('${VARIANT}', '${FAMILY}', '${SIZE}', 'keto-250', '250');
  insert into weekly_menu_prices (weekly_menu_id, product_size_id, unit_price_minor)
  values ('${MENU}', '${SIZE}', 25000);
  insert into weekly_menu_offerings (id, weekly_menu_id, product_variant_id)
  values ('${OFFERING}', '${MENU}', '${VARIANT}');
  insert into weekly_menu_items (offering_id, slot, dish_name)
  values
    ('${OFFERING}', 1, 'Plato A'), ('${OFFERING}', 2, 'Plato B'), ('${OFFERING}', 3, 'Plato C'),
    ('${OFFERING}', 4, 'Plato D'), ('${OFFERING}', 5, 'Plato E');

  insert into orders (id, public_number, customer_id, sales_cycle_id, weekly_menu_id, source,
                      status, delivery_date, delivery_address_snapshot, payment_expectation,
                      total_minor, operating_site_id, created_at)
  values
    ('0a000000-0000-4000-8000-000000000001', 'CIP-00001', '${CUSTOMER}', '${CYCLE}', '${MENU}',
     'manual', 'CONFIRMED', '2026-08-26', 'Calle 1', 'transferencia', 100000, '${SITE}',
     '2026-08-20T10:00:00Z');

  insert into order_items (id, order_id, product_name_snapshot, variant_snapshot, quantity_units,
                           unit_price_minor, total_minor)
  values
    ('0b000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
     'Keto', '250', 4, 25000, 100000);

  -- The seeded order above claimed CIP-00001 by hand; the counter has to know that so a
  -- service-created order does not collide with it.
  insert into operating_site_order_counters (operating_site_id, last_order_number)
  values ('${SITE}', 1);
`;

let close: (() => Promise<void>) | null = null;

afterEach(async () => {
  await close?.();
  close = null;
});

async function seededService(extra = ''): Promise<PostgresOperationsService> {
  const { client, close: closeDatabase, db } = await migratedDatabase();
  close = closeDatabase;
  await client.exec(seed);
  if (extra) await client.exec(extra);
  return new PostgresOperationsService(db, {
    key: 'test',
    resolve: () => Promise.resolve({ candidates: [], status: 'NO_MATCH' }),
  } as never);
}

const context = { correlationId: 'corr-1', requestId: 'req-1', source: 'test' };

describe('production actuals', () => {
  it('reports and re-reports (upserts) the same family/variant pair', async () => {
    const service = await seededService();

    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 5, variantName: '250' }],
      context,
    );
    const first = await service.listProductionActuals(CYCLE);
    expect(first).toHaveLength(1);
    expect(first[0]?.quantityUnits).toBe(5);

    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 6, variantName: '250' }],
      context,
    );
    const second = await service.listProductionActuals(CYCLE);
    expect(second).toHaveLength(1);
    expect(second[0]?.quantityUnits).toBe(6);
  });

  it('rejects an empty report', async () => {
    const service = await seededService();
    await expect(service.reportProduction(CYCLE, [], context)).rejects.toThrow(
      OperationsConflictError,
    );
  });
});

describe('production snapshots', () => {
  it('takes a partial snapshot and a final one carries the delta against it', async () => {
    const service = await seededService();
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 5, variantName: '250' }],
      context,
    );

    const partial = await service.generateProductionSnapshot(CYCLE, 'partial', null, context);
    expect(partial.kind).toBe('partial');

    // More came out by the final snapshot.
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 7, variantName: '250' }],
      context,
    );
    const final = await service.generateProductionSnapshot(CYCLE, 'final', null, context);

    const payload = final.payload as {
      delta: { deltaUnits: number; familyName: string; variantName: string }[];
    };
    expect(payload.delta).toEqual([
      expect.objectContaining({ deltaUnits: 0, familyName: 'Keto', variantName: '250' }),
    ]);
  });

  it('overwrites the row for the same (cycle, kind) instead of accumulating', async () => {
    const service = await seededService();
    await service.generateProductionSnapshot(CYCLE, 'partial', null, context);
    await service.generateProductionSnapshot(CYCLE, 'partial', null, context);

    const snapshots = await service.listProductionSnapshots(CYCLE);
    expect(snapshots.filter((snapshot) => snapshot.kind === 'partial')).toHaveLength(1);
  });
});

describe('excedente', () => {
  it('reports zero disponible before any actual production is reported', async () => {
    const service = await seededService();
    const report = await service.surplusReport(CYCLE);
    const keto = report.items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    expect(keto?.disponible).toBe(0);
  });

  it('computes excedente efectivo as producción real minus demanda confirmada', async () => {
    const service = await seededService();
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 6, variantName: '250' }],
      context,
    );

    const report = await service.surplusReport(CYCLE);
    const keto = report.items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    expect(keto?.demandaConfirmada).toBe(4);
    expect(keto?.produccionReal).toBe(6);
    expect(keto?.excedenteEfectivo).toBe(2);
    expect(keto?.disponible).toBe(2);
  });

  it('al cerrar el período, el remanente sin vender pasa al stock de períodos anteriores', async () => {
    const service = await seededService();
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 6, variantName: '250' }],
      context,
    );

    const closed = await service.setCycleClosed(CYCLE, true, context);

    // Dos unidades producidas de más que nadie pidió: salen del período y quedan como lote.
    expect(closed.stockLots.reduce((sum, lot) => sum + lot.quantityUnits, 0)).toBe(2);
    expect(closed.status).toBe('CLOSED');
    const keto = (await service.surplusReport(CYCLE)).items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    expect(keto?.bajaMerma).toBe(2);
    expect(keto?.disponible).toBe(0);
  });

  it('cerrar dos veces no duplica la baja', async () => {
    const service = await seededService();
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 6, variantName: '250' }],
      context,
    );
    await service.setCycleClosed(CYCLE, true, context);

    // Reabrir no borra la baja —es un hecho, no un estado— y al volver a cerrar ya no queda nada
    // disponible, así que la segunda vez no da de baja de nuevo.
    await service.setCycleClosed(CYCLE, false, context);
    const again = await service.setCycleClosed(CYCLE, true, context);

    expect(again.stockLots.reduce((sum, lot) => sum + lot.quantityUnits, 0)).toBe(0);
    const keto = (await service.surplusReport(CYCLE)).items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    expect(keto?.bajaMerma).toBe(2);
  });

  it('cerrar sin remanente no da de baja nada', async () => {
    const service = await seededService();
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 4, variantName: '250' }],
      context,
    );

    // Producido exactamente lo pedido: no hay excedente que dar de baja.
    expect(
      (await service.setCycleClosed(CYCLE, true, context)).stockLots.reduce(
        (sum, lot) => sum + lot.quantityUnits,
        0,
      ),
    ).toBe(0);
  });

  it('produccion planificada applies the configured coefficient over demand', async () => {
    const service = await seededService();
    await service.setSurplusConfig(25, context);

    const report = await service.surplusReport(CYCLE);
    const keto = report.items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    // 4 confirmed * 1.25 = 5, rounded up.
    expect(keto?.produccionPlanificada).toBe(5);
  });

  it('a write-off reduces disponible and is rejected past what is available', async () => {
    const service = await seededService();
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 6, variantName: '250' }],
      context,
    );

    await service.writeOffSurplus(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 1, reason: 'Vencimiento', variantName: '250' }],
      context,
    );
    const afterWriteoff = await service.surplusReport(CYCLE);
    const keto = afterWriteoff.items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    expect(keto?.disponible).toBe(1);

    await expect(
      service.writeOffSurplus(
        CYCLE,
        SITE,
        [{ familyName: 'Keto', quantityUnits: 5, reason: 'Otra baja', variantName: '250' }],
        context,
      ),
    ).rejects.toThrow(OperationsConflictError);
  });
});

describe('kitchen labels', () => {
  it('expands the seeded order into one label per physical unit', async () => {
    const service = await seededService();
    const labels = await service.cycleLabels(CYCLE, null);
    expect(labels).toHaveLength(4);
    expect(
      labels.every((label) => label.familyName === 'Keto' && label.variantName === '250'),
    ).toBe(true);
    // Todas llevan el nombre, no sólo las del Intuitivo: la etiqueta impresa muestra al cliente y
    // el tamaño, y sin nombre no sirve para repartir.
    expect(labels.every((label) => label.customerDisplayName !== null)).toBe(true);
  });

  it('labels a single order the same way, scoped to just that order', async () => {
    const service = await seededService();
    const labels = await service.orderLabels('0a000000-0000-4000-8000-000000000001');
    expect(labels).toHaveLength(4);
  });

  it('defaults label settings to 8 per page with no background, then upserts on save', async () => {
    const service = await seededService();
    expect(await service.getLabelSettings()).toMatchObject({
      backgroundImageUrl: null,
      labelsPerPage: 8,
    });

    await service.setLabelSettings({ labelsPerPage: 6 }, context);
    expect(await service.getLabelSettings()).toMatchObject({ labelsPerPage: 6 });

    await service.setLabelSettings(
      { backgroundImageUrl: 'https://blob.example/bg.png', labelsPerPage: 4 },
      context,
    );
    const settings = await service.getLabelSettings();
    expect(settings).toMatchObject({
      backgroundImageUrl: 'https://blob.example/bg.png',
      labelsPerPage: 4,
    });
  });
});

// El pedido sembrado es de un período ya cerrado: sirve para probar que la dirección se puede
// cambiar hasta el reparto aunque el pedido esté listo y el período cerrado.
describe('editar un pedido listo', () => {
  const ORDER = '0a000000-0000-4000-8000-000000000001';

  async function listo() {
    const { client, close: closeDatabase, db } = await migratedDatabase();
    close = closeDatabase;
    await client.exec(seed);
    await client.exec(`update orders set status = 'READY' where id = '${ORDER}'`);
    return new PostgresOperationsService(db, {
      key: 'test',
      resolve: () => Promise.resolve({ candidates: [], status: 'NO_MATCH' }),
    } as never);
  }

  it('deja cambiar la dirección, las notas y el pago sin autorización', async () => {
    const service = await listo();
    const order = await service.updateOrder(
      ORDER,
      { deliveryAddress: 'Calle 2', notes: 'Timbre B', paymentExpectation: 'efectivo' },
      false,
      context,
    );
    expect(order).toMatchObject({ deliveryAddress: 'Calle 2', notes: 'Timbre B' });
  });

  it('guarda el día de reparto y la franja horaria como texto, y los deja borrar', async () => {
    const service = await listo();
    const order = await service.updateOrder(
      ORDER,
      { deliveryDayText: 'martes', deliveryTimeSlot: '9 a 12 hs' },
      false,
      context,
    );
    expect(order).toMatchObject({ deliveryDayText: 'martes', deliveryTimeSlot: '9 a 12 hs' });

    const cleared = await service.updateOrder(
      ORDER,
      { deliveryDayText: null, deliveryTimeSlot: null },
      false,
      context,
    );
    expect(cleared).toMatchObject({ deliveryDayText: null, deliveryTimeSlot: null });
  });

  it('rechaza en español cambiar lo que se cocina', async () => {
    const service = await listo();
    await expect(
      service.updateOrder(ORDER, { dietaryInstructions: ['Sin sal'] }, true, context),
    ).rejects.toThrow(/borrador o confirmado/);
    await expect(
      service.updateOrder(ORDER, { dietaryInstructions: ['Sin sal'] }, false, context),
    ).rejects.toThrow(/período ya cerró/);
  });
});

describe('opportunity sale stock', () => {
  it('rejects an opportunity-sale order requesting more than disponible', async () => {
    const service = await seededService();
    // No production reported yet, so disponible is 0.
    await expect(
      service.createOrder(
        {
          customerId: CUSTOMER,
          operatingSiteId: SITE,
          deliveryAddress: 'Calle 9',
          deliveryDate: '2026-08-26',
          dietaryInstructions: [],
          items: [{ offeringId: OFFERING, quantityUnits: 1 }],
          menuId: MENU,
          paymentExpectation: 'efectivo',
          source: 'opportunity_sale',
        },
        context,
      ),
    ).rejects.toThrow(OperationsConflictError);
  });

  it('allows an opportunity-sale order within disponible, and it counts as vendido afterwards', async () => {
    const service = await seededService();
    // 6 real - 4 confirmed demand = 2 disponible.
    await service.reportProduction(
      CYCLE,
      [{ familyName: 'Keto', quantityUnits: 6, variantName: '250' }],
      context,
    );

    const order = await service.createOrder(
      {
        customerId: CUSTOMER,
        operatingSiteId: SITE,
        deliveryAddress: 'Calle 9',
        deliveryDate: '2026-08-26',
        dietaryInstructions: [],
        initialStatus: 'CONFIRMED',
        items: [{ offeringId: OFFERING, quantityUnits: 2 }],
        menuId: MENU,
        paymentExpectation: 'efectivo',
        source: 'opportunity_sale',
      },
      context,
    );
    expect(order.status).toBe('CONFIRMED');

    const report = await service.surplusReport(CYCLE);
    const keto = report.items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );
    expect(keto?.vendidoOportunidad).toBe(2);
    expect(keto?.disponible).toBe(0);

    // A second opportunity sale now has nothing left to draw from.
    await expect(
      service.createOrder(
        {
          customerId: CUSTOMER,
          operatingSiteId: SITE,
          deliveryAddress: 'Calle 10',
          deliveryDate: '2026-08-26',
          dietaryInstructions: [],
          initialStatus: 'CONFIRMED',
          items: [{ offeringId: OFFERING, quantityUnits: 1 }],
          menuId: MENU,
          paymentExpectation: 'efectivo',
          source: 'opportunity_sale',
        },
        context,
      ),
    ).rejects.toThrow(OperationsConflictError);
  });

  it('does not require any surplus check for a regular (non-opportunity) order', async () => {
    const service = await seededService();
    const order = await service.createOrder(
      {
        customerId: CUSTOMER,
        operatingSiteId: SITE,
        deliveryAddress: 'Calle 9',
        deliveryDate: '2026-08-26',
        dietaryInstructions: [],
        items: [{ offeringId: OFFERING, quantityUnits: 100 }],
        menuId: MENU,
        paymentExpectation: 'efectivo',
        source: 'manual',
      },
      context,
    );
    expect(order.id).toBeDefined();
  });
});

describe('stock para la venta (STOCK_PLAN.md)', () => {
  const keto = async (service: PostgresOperationsService) =>
    (await service.surplusReport(CYCLE)).items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );

  it('suma el stock a lo que hay que producir y a lo disponible, antes de informar lo real', async () => {
    const service = await seededService();
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 3, variantName: '250' }],
      context,
    );

    const row = await keto(service);
    // 4 pedidos + 3 de stock.
    expect(row?.stockPlanificado).toBe(3);
    expect(row?.produccionPlanificada).toBe(7);
    expect(row?.disponible).toBe(3);

    const summary = await service.kitchenSummary(CYCLE);
    expect(summary.stock).toEqual([{ familyName: 'Keto', quantityUnits: 3, variantName: '250' }]);
    // El stock no es un pedido: no suma a los totales de pedidos.
    expect(summary.totalUnits).toBe(4);
  });

  it('se vende del stock como venta de oportunidad, hasta lo que hay', async () => {
    const service = await seededService();
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 2, variantName: '250' }],
      context,
    );
    const sale = (quantityUnits: number) =>
      service.createOrder(
        {
          customerId: CUSTOMER,
          operatingSiteId: SITE,
          deliveryAddress: 'Calle 9',
          deliveryDate: '2026-08-26',
          dietaryInstructions: [],
          initialStatus: 'CONFIRMED',
          items: [{ offeringId: OFFERING, quantityUnits }],
          menuId: MENU,
          paymentExpectation: 'efectivo',
          source: 'opportunity_sale',
        },
        context,
      );

    await sale(2);
    expect((await keto(service))?.disponible).toBe(0);
    await expect(sale(1)).rejects.toThrow('No queda stock de Keto 250');

    // Lo vendido del stock ya está en el stock: cocina no lo vuelve a sumar como pedido.
    const summary = await service.kitchenSummary(CYCLE);
    expect(summary.totalUnits).toBe(4);
    expect(summary.stock).toEqual([{ familyName: 'Keto', quantityUnits: 2, variantName: '250' }]);
  });

  it('guardar reemplaza el stock entero, suma repetidos y con cero lo saca', async () => {
    const service = await seededService();
    await service.setProductionStock(
      CYCLE,
      SITE,
      [
        { familyName: 'Keto', quantityUnits: 2, variantName: '250' },
        { familyName: 'Keto', quantityUnits: 1, variantName: '250' },
        { familyName: 'Veggie', quantityUnits: 5, variantName: '300' },
      ],
      context,
    );
    expect(
      (await service.listProductionStock(CYCLE)).map((row) => [row.familyName, row.quantityUnits]),
    ).toEqual([
      ['Keto', 3],
      ['Veggie', 5],
    ]);

    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Veggie', quantityUnits: 0, variantName: '300' }],
      context,
    );
    expect(await service.listProductionStock(CYCLE)).toEqual([]);
  });

  it('al cerrar el período, el stock que no se vendió pasa a un lote', async () => {
    const service = await seededService();
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 3, variantName: '250' }],
      context,
    );

    expect(
      (await service.setCycleClosed(CYCLE, true, context)).stockLots.reduce(
        (sum, lot) => sum + lot.quantityUnits,
        0,
      ),
    ).toBe(3);
  });
});

/*
 * Stock por ciudad (STOCK_POR_CIUDAD_PLAN.md, 2026-10-29): el stock cargado en una ciudad aparecía,
 * se cocinaba y se vendía en las otras.
 */
describe('stock por ciudad', () => {
  const OTHER = 'a0000000-0000-4000-8000-000000000010';
  const twoCities = () =>
    seededService(`
      insert into operating_sites (id, slug, display_name, order_prefix)
      values ('${OTHER}', 'salta', 'Salta', 'SLA');
    `);
  const ketoIn = async (service: PostgresOperationsService, site: string | null) =>
    (await service.surplusReport(CYCLE, site)).items.find(
      (item) => item.familyName === 'Keto' && item.variantName === '250',
    );

  it('el stock de una ciudad no aparece en otra; sin ciudad se ve la suma', async () => {
    const service = await twoCities();
    await service.setProductionStock(
      CYCLE,
      OTHER,
      [{ familyName: 'Keto', quantityUnits: 3, variantName: '250' }],
      context,
    );
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 1, variantName: '250' }],
      context,
    );

    expect((await service.listProductionStock(CYCLE, SITE))[0]?.quantityUnits).toBe(1);
    expect((await service.listProductionStock(CYCLE, OTHER))[0]?.quantityUnits).toBe(3);
    expect((await service.listProductionStock(CYCLE))[0]?.quantityUnits).toBe(4);

    // Guardar en una ciudad no pisa la otra.
    await service.setProductionStock(CYCLE, SITE, [], context);
    expect(await service.listProductionStock(CYCLE, SITE)).toEqual([]);
    expect((await service.listProductionStock(CYCLE, OTHER))[0]?.quantityUnits).toBe(3);

    // Cocina de cada ciudad cocina sólo su stock.
    expect((await service.kitchenSummary(CYCLE, SITE)).stock).toEqual([]);
    expect((await service.kitchenSummary(CYCLE, OTHER)).stock).toEqual([
      { familyName: 'Keto', quantityUnits: 3, variantName: '250' },
    ]);
    expect((await ketoIn(service, SITE))?.disponible ?? 0).toBe(0);
    expect((await ketoIn(service, OTHER))?.disponible).toBe(3);
  });

  it('no se vende del stock de otra ciudad, y la baja es de una sola', async () => {
    const service = await twoCities();
    await service.setProductionStock(
      CYCLE,
      OTHER,
      [{ familyName: 'Keto', quantityUnits: 2, variantName: '250' }],
      context,
    );

    await expect(
      service.createOrder(
        {
          customerId: CUSTOMER,
          operatingSiteId: SITE,
          deliveryAddress: 'Calle 9',
          deliveryDate: '2026-08-26',
          dietaryInstructions: [],
          initialStatus: 'CONFIRMED',
          items: [{ offeringId: OFFERING, quantityUnits: 1 }],
          menuId: MENU,
          paymentExpectation: 'efectivo',
          source: 'opportunity_sale',
        },
        context,
      ),
    ).rejects.toThrow('No queda stock de Keto 250 en esta ciudad');

    await expect(
      service.writeOffSurplus(
        CYCLE,
        SITE,
        [{ familyName: 'Keto', quantityUnits: 1, reason: 'Vencimiento', variantName: '250' }],
        context,
      ),
    ).rejects.toThrow(OperationsConflictError);
    await service.writeOffSurplus(
      CYCLE,
      OTHER,
      [{ familyName: 'Keto', quantityUnits: 1, reason: 'Vencimiento', variantName: '250' }],
      context,
    );
    expect((await ketoIn(service, OTHER))?.disponible).toBe(1);
  });

  it('al cerrar, el stock de cada ciudad pasa a un lote en esa ciudad', async () => {
    const service = await twoCities();
    await service.setProductionStock(
      CYCLE,
      OTHER,
      [{ familyName: 'Keto', quantityUnits: 2, variantName: '250' }],
      context,
    );
    await service.setProductionStock(
      CYCLE,
      SITE,
      [{ familyName: 'Keto', quantityUnits: 1, variantName: '250' }],
      context,
    );

    const closed = await service.setCycleClosed(CYCLE, true, context);
    expect(closed.stockLots).toHaveLength(2);
    expect(closed.stockLots).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ operatingSiteName: 'Salta', quantityUnits: 2 }),
      ]),
    );
    // El período de prueba cerró en agosto: el lote ya figura vencido, pero está en Salta.
    const lots = await service.listStockLots({ onlyAvailable: false, operatingSiteId: OTHER });
    expect(lots.map((lot) => lot.quantityUnits)).toEqual([2]);
  });
});

/* Cada cocina cierra en su momento (2026-12-17): cerrar una trababa los pedidos de todas. */
describe('cerrar el período por ciudad', () => {
  const OTHER = 'a0000000-0000-4000-8000-000000000010';
  const MENU_SITE = 'e0000000-0000-4000-8000-000000000002';
  const MENU_OTHER = 'e0000000-0000-4000-8000-000000000003';
  const ORDER_SITE = '0a000000-0000-4000-8000-000000000001';
  const ORDER_OTHER = '0a000000-0000-4000-8000-000000000002';
  const twoCities = () =>
    seededService(`
      update sales_cycles set status = 'OPEN', close_at = '2099-08-26T22:00:00Z';
      insert into operating_sites (id, slug, display_name, order_prefix)
      values ('${OTHER}', 'salta', 'Salta', 'SLA');
      -- Una ciudad que no usa este período: no tiene que cerrarlo para que la semana termine.
      insert into operating_sites (id, slug, display_name, order_prefix)
      values ('a0000000-0000-4000-8000-000000000011', 'jujuy', 'Jujuy', 'JUJ');
      insert into weekly_menus (id, sales_cycle_id, operating_site_id, status) values
        ('${MENU_SITE}', '${CYCLE}', '${SITE}', 'PUBLISHED'),
        ('${MENU_OTHER}', '${CYCLE}', '${OTHER}', 'PUBLISHED');
      insert into orders (id, public_number, customer_id, sales_cycle_id, weekly_menu_id, source,
                          status, delivery_date, delivery_address_snapshot, payment_expectation,
                          total_minor, operating_site_id)
      values ('${ORDER_OTHER}', 'SLA-00001', '${CUSTOMER}', '${CYCLE}', '${MENU_OTHER}', 'manual',
              'CONFIRMED', '2026-08-26', 'Calle 2', 'transferencia', 100000, '${OTHER}');
    `);
  const statuses = async (service: PostgresOperationsService) =>
    new Map((await service.listMenus()).map((menu) => [menu.id, menu.cycle.status]));
  const editKitchen = (service: PostgresOperationsService, orderId: string) =>
    service.updateOrder(orderId, { dietaryInstructions: ['sin sal'] }, false, context);
  const debt = async (service: PostgresOperationsService) =>
    (await service.listReceivables({ operatingSiteId: null })).items
      .flatMap((item) => item.orders.map((entry) => entry.publicNumber))
      .sort();

  it('cerrar una ciudad no traba los pedidos, la planilla ni la deuda de otra', async () => {
    const service = await twoCities();
    const closed = await service.setCycleClosed(CYCLE, true, context, SITE);
    expect(closed.status).toBe('CLOSED');

    const seen = await statuses(service);
    expect(seen.get(MENU_SITE)).toBe('CLOSED');
    expect(seen.get(MENU_OTHER)).toBe('OPEN');
    expect(seen.get(MENU)).toBe('OPEN');
    const menu = (await service.listMenus()).find((item) => item.id === MENU_OTHER);
    expect(menu?.cycle.closedSites).toEqual([{ id: SITE, name: 'Cipolletti' }]);

    await expect(editKitchen(service, ORDER_SITE)).rejects.toThrow('El período ya cerró');
    await editKitchen(service, ORDER_OTHER);

    expect((await service.kitchenSummary(CYCLE, SITE)).frozenAt).not.toBeNull();
    expect((await service.kitchenSummary(CYCLE, OTHER)).frozenAt).toBeNull();
    expect((await service.kitchenSummary(CYCLE)).frozenAt).toBeNull();
    expect((await service.cycleReport(CYCLE, SITE)).cycle.status).toBe('CLOSED');
    expect((await service.cycleReport(CYCLE, OTHER)).cycle.status).toBe('OPEN');
    expect(await debt(service)).toEqual(['CIP-00001']);
  });

  it('sólo pasa a stock lo de la ciudad que cierra; al cerrar la última termina la semana', async () => {
    const service = await twoCities();
    for (const site of [SITE, OTHER])
      await service.setProductionStock(
        CYCLE,
        site,
        [{ familyName: 'Keto', quantityUnits: 2, variantName: '250' }],
        context,
      );

    const first = await service.setCycleClosed(CYCLE, true, context, SITE);
    expect(first.stockLots.map((lot) => [lot.operatingSiteName, lot.quantityUnits])).toEqual([
      ['Cipolletti', 2],
    ]);
    const second = await service.setCycleClosed(CYCLE, true, context, OTHER);
    expect(second.stockLots.map((lot) => [lot.operatingSiteName, lot.quantityUnits])).toEqual([
      ['Salta', 2],
    ]);

    expect((await statuses(service)).get(MENU)).toBe('CLOSED');
    expect((await service.kitchenSummary(CYCLE)).frozenAt).not.toBeNull();
    expect(await debt(service)).toEqual(['CIP-00001', 'SLA-00001']);
  });

  it('reabrir una ciudad de una semana cerrada entera deja cerradas las demás', async () => {
    const service = await twoCities();
    await service.setCycleClosed(CYCLE, true, context);
    await service.setCycleClosed(CYCLE, false, context, OTHER);

    const seen = await statuses(service);
    expect(seen.get(MENU_SITE)).toBe('CLOSED');
    expect(seen.get(MENU_OTHER)).toBe('OPEN');
    await editKitchen(service, ORDER_OTHER);
    await expect(editKitchen(service, ORDER_SITE)).rejects.toThrow('El período ya cerró');

    // Sin ciudad, se reabren todas.
    await service.setCycleClosed(CYCLE, false, context);
    expect([...(await statuses(service)).values()]).toEqual(['OPEN', 'OPEN', 'OPEN']);
  });

  it('una ciudad que no existe no cierra nada', async () => {
    const service = await twoCities();
    await expect(
      service.setCycleClosed(CYCLE, true, context, 'a0000000-0000-4000-8000-0000000000ff'),
    ).rejects.toThrow('No se encontró la ciudad');
  });
});

describe('la ficha del cliente', () => {
  it('trae lo que llevó cada pedido, con su período', async () => {
    const service = await seededService();

    const detail = await service.getCustomer(CUSTOMER, false);

    expect(detail.orders[0]).toMatchObject({
      items: [{ dishes: [], familyName: 'Keto', quantityUnits: 4, variantName: '250' }],
      source: 'manual',
    });
    expect(detail.orders[0]?.cycleAlias).toEqual(expect.any(String));
  });
});

describe('ajustes de etiquetas: logo, marcas, frase y campos nuevos', () => {
  it('arrancan con el logo arriba, las marcas de recorte y el diseño de siempre', async () => {
    const service = await seededService();

    expect(await service.getLabelSettings()).toMatchObject({
      backgroundImageUrl: null,
      customPhrase: null,
      layout: 'clasica',
      logoHeightMm: 10,
      logoPaddingBottomMm: 2,
      showCutLines: true,
      showLogo: true,
    });
  });

  it('guarda lo nuevo y conserva el campo plato, que antes se descartaba al guardar', async () => {
    const service = await seededService();

    await service.setLabelSettings(
      {
        customPhrase: '  Calentar 3 minutos  ',
        fields: ['plato', 'tamano', 'platos', 'produccion', 'frase', 'inventado'],
        labelsPerPage: 8,
        layout: 'protagonista',
        logoHeightMm: 14,
        logoPaddingBottomMm: 4,
        showCutLines: false,
      },
      context,
    );

    expect(await service.getLabelSettings()).toMatchObject({
      customPhrase: 'Calentar 3 minutos',
      // El campo que ya no existe se ignora; los demás, en el orden guardado.
      fields: ['plato', 'tamano', 'platos', 'produccion', 'frase'],
      layout: 'protagonista',
      logoHeightMm: 14,
      logoPaddingBottomMm: 4,
      showCutLines: false,
    });
  });

  it('un diseño que no existe no pisa el guardado, y una frase vacía la borra', async () => {
    const service = await seededService();
    await service.setLabelSettings(
      { customPhrase: 'Hola', labelsPerPage: 8, layout: 'compacta' },
      context,
    );

    await service.setLabelSettings(
      { customPhrase: '   ', labelsPerPage: 8, layout: 'otro' },
      context,
    );

    expect(await service.getLabelSettings()).toMatchObject({
      customPhrase: null,
      layout: 'compacta',
    });
  });

  it('las etiquetas traen los platos de la vianda', async () => {
    const service = await seededService();

    const labels = await service.cycleLabels(CYCLE);

    expect(labels[0]?.dishes).toEqual(expect.any(Array));
  });
});
