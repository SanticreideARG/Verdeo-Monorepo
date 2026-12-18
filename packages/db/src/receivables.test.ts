import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it } from 'vitest';

import { PostgresOperationsService } from './repositories/postgres-operations-service.js';
import type { Database } from './index.js';
import * as schema from './schema/index.js';

/**
 * No cobrados (NO_COBRADOS_PLAN.md, 2026-12-05): una sola definición de deuda, la fecha de corte,
 * y dar de baja sin tocar los pedidos.
 */

const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

const SITE = 'a0000000-0000-4000-8000-000000000001';
const ANA = 'c0000000-0000-4000-8000-000000000001';
const BETO = 'c0000000-0000-4000-8000-000000000002';
const STOCK = 'c0000000-0000-4000-8000-000000000003';
const PRUEBA = 'd0000000-0000-4000-8000-000000000001';
const NOVIEMBRE = 'd0000000-0000-4000-8000-000000000002';
const ABIERTO = 'd0000000-0000-4000-8000-000000000003';
const order = (n: number) => `0a000000-0000-4000-8000-00000000000${String(n)}`;

const seed = `
  insert into operating_sites (id, slug, display_name, order_prefix)
  values ('${SITE}', 'cordoba', 'Córdoba', 'CBA');
  insert into customers (id, display_name) values
    ('${ANA}', 'Ana Pérez'), ('${BETO}', 'Beto Gómez'), ('${STOCK}', 'Stock');
  insert into sales_cycles (id, alias, open_at, partial_kitchen_cutoff_at, close_at, status) values
    ('${PRUEBA}', 'Octubre de prueba', '2026-10-01T12:00:00Z', '2026-10-05T12:00:00Z',
     '2026-10-06T12:00:00Z', 'CLOSED'),
    ('${NOVIEMBRE}', 'Noviembre 1', '2026-11-01T12:00:00Z', '2026-11-05T12:00:00Z',
     '2026-11-06T12:00:00Z', 'CLOSED'),
    ('${ABIERTO}', 'Diciembre 1', '2026-12-01T12:00:00Z', '2026-12-05T12:00:00Z',
     '2099-12-06T12:00:00Z', 'OPEN');
  insert into weekly_menus (id, sales_cycle_id, status) values
    ('e0000000-0000-4000-8000-000000000001', '${PRUEBA}', 'PUBLISHED'),
    ('e0000000-0000-4000-8000-000000000002', '${NOVIEMBRE}', 'PUBLISHED'),
    ('e0000000-0000-4000-8000-000000000003', '${ABIERTO}', 'PUBLISHED');

  insert into orders (id, public_number, customer_id, sales_cycle_id, weekly_menu_id, source, status,
                      delivery_date, delivery_address_snapshot, payment_expectation, total_minor,
                      operating_site_id)
  values
    -- El de prueba: nadie lo cobró nunca.
    ('${order(1)}', 'CBA-1', '${ANA}', '${PRUEBA}', 'e0000000-0000-4000-8000-000000000001', 'manual',
     'DELIVERED', '2026-10-07', 'Calle 1', 'Transferencia', 10000, '${SITE}'),
    -- Noviembre: una deuda real de Ana y otra de Beto.
    ('${order(2)}', 'CBA-2', '${ANA}', '${NOVIEMBRE}', 'e0000000-0000-4000-8000-000000000002', 'manual',
     'DELIVERED', '2026-11-07', 'Calle 1', 'Transferencia', 20000, '${SITE}'),
    ('${order(3)}', 'CBA-3', '${BETO}', '${NOVIEMBRE}', 'e0000000-0000-4000-8000-000000000002', 'manual',
     'CONFIRMED', '2026-11-07', 'Calle 2', 'Transferencia', 30000, '${SITE}'),
    -- Un borrador que nunca se confirmó: no es deuda.
    ('${order(4)}', 'CBA-4', '${BETO}', '${NOVIEMBRE}', 'e0000000-0000-4000-8000-000000000002', 'manual',
     'DRAFT', '2026-11-07', 'Calle 2', 'Transferencia', 40000, '${SITE}'),
    -- El cliente Stock no debe.
    ('${order(5)}', 'CBA-5', '${STOCK}', '${NOVIEMBRE}', 'e0000000-0000-4000-8000-000000000002', 'manual',
     'DELIVERED', '2026-11-07', 'Cocina', 'Transferencia', 50000, '${SITE}'),
    -- Del período abierto: todavía no es deuda.
    ('${order(6)}', 'CBA-6', '${ANA}', '${ABIERTO}', 'e0000000-0000-4000-8000-000000000003', 'manual',
     'DELIVERED', '2026-12-03', 'Calle 1', 'Transferencia', 60000, '${SITE}');
`;

let close: (() => Promise<void>) | null = null;

afterEach(async () => {
  await close?.();
  close = null;
});

async function setup() {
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
  close = () => client.close();
  await client.exec(seed);
  const db = drizzle(client, { schema }) as unknown as Database;
  const service = new PostgresOperationsService(db, {
    key: 'test',
    resolve: () => Promise.resolve({ candidates: [], status: 'NO_MATCH' }),
  } as never);
  return { client, service };
}

const context = { correlationId: 'c', requestId: 'r', source: 'test' };

async function owed(service: PostgresOperationsService) {
  const { items } = await service.listReceivables({ operatingSiteId: SITE });
  return items
    .flatMap((item) => item.orders.map((entry) => [entry.publicNumber, entry.totalMinor]))
    .sort();
}

async function reasonId(service: PostgresOperationsService, label: string) {
  const { items } = await service.listReceivableWriteoffReasons();
  const found = items.find((item) => item.label === label);
  if (!found) throw new Error(`No está el motivo ${label}`);
  return found.id;
}

describe('no cobrados', () => {
  it('es deuda lo confirmado o entregado de un período cerrado; no borradores, Stock ni lo abierto', async () => {
    const { service } = await setup();
    expect(await owed(service)).toEqual([
      ['CBA-1', 10000],
      ['CBA-2', 20000],
      ['CBA-3', 30000],
    ]);
  });

  it('cada pedido dice su ciudad, cuántas viandas y dónde se entrega (2026-12-05)', async () => {
    const { service } = await setup();
    const { items } = await service.listReceivables({ operatingSiteId: SITE });
    const first = items[0]?.orders[0];
    expect(first?.siteName).toEqual(expect.any(String));
    expect(first?.siteName.length).toBeGreaterThan(0);
    expect(first?.units).toEqual(expect.any(Number));
    expect(typeof first?.addressLine1).toBe('string');
    expect(first?.createdAt).toBeInstanceOf(Date);
  });

  it('la fecha de corte saca los períodos de prueba sin tocar nada', async () => {
    const { client, service } = await setup();
    await service.saveReceivableSettings(
      [SITE],
      {
        alertDaysBeforeClose: 2,
        alertIncludesCash: false,
        countFromCycleId: NOVIEMBRE,
        debtAfterDays: null,
        oldDebtWeeks: 6,
        reminderTemplate: null,
      },
      context,
    );
    expect((await owed(service)).map(([number]) => number)).toEqual(['CBA-2', 'CBA-3']);
    // El pedido de prueba sigue igual: sin cobrar y con su total.
    const result = await client.query<{ paid_at: string | null; total_minor: number }>(
      `select paid_at, total_minor from orders where id = '${order(1)}'`,
    );
    expect(result.rows[0]).toEqual({ paid_at: null, total_minor: 10000 });
  });

  it('con "días después de la entrega", lo del período abierto también es deuda', async () => {
    const { service } = await setup();
    await service.saveReceivableSettings(
      'all',
      {
        alertDaysBeforeClose: 2,
        alertIncludesCash: false,
        countFromCycleId: null,
        debtAfterDays: 0,
        oldDebtWeeks: 6,
        reminderTemplate: null,
      },
      context,
    );
    expect((await owed(service)).map(([number]) => number)).toEqual([
      'CBA-1',
      'CBA-2',
      'CBA-3',
      'CBA-6',
    ]);
  });

  it('lo del período en curso se lista aparte, y un pedido nunca está en las dos (2026-12-16)', async () => {
    const { client, service } = await setup();
    const upcoming = async () =>
      (await service.listReceivables({ operatingSiteId: SITE, stage: 'upcoming' })).items.flatMap(
        (item) => item.orders.map((entry) => entry.publicNumber),
      );
    // Sólo el del período abierto: ni los cerrados, ni el borrador, ni Stock.
    expect(await upcoming()).toEqual(['CBA-6']);

    // Al cerrar el período pasa solo a deuda.
    await client.exec(`update sales_cycles set status = 'CLOSED' where id = '${ABIERTO}'`);
    expect(await upcoming()).toEqual([]);
    expect((await owed(service)).map(([number]) => number)).toContain('CBA-6');

    // Cobrado, no está en ninguna.
    await client.exec(`
      update sales_cycles set status = 'OPEN' where id = '${ABIERTO}';
      update orders set paid_at = now() where id = '${order(6)}';
    `);
    expect(await upcoming()).toEqual([]);
    expect((await owed(service)).map(([number]) => number)).not.toContain('CBA-6');
  });

  it('cerrado pero sin repartir sigue en Pendientes; es deuda al día siguiente de la entrega (2026-12-18)', async () => {
    const { client, service } = await setup();
    const upcoming = async () =>
      (await service.listReceivables({ operatingSiteId: SITE, stage: 'upcoming' })).items.flatMap(
        (item) => item.orders.map((entry) => entry.publicNumber),
      );
    const entrega = (offset: number) =>
      client.exec(`update orders set delivery_date =
        (now() at time zone 'America/Argentina/Buenos_Aires')::date + (${String(offset)})
        where id = '${order(6)}'`);
    await client.exec(`update sales_cycles set status = 'CLOSED' where id = '${ABIERTO}'`);

    for (const offset of [3, 0]) {
      await entrega(offset);
      expect(await upcoming()).toEqual(['CBA-6']);
      expect((await owed(service)).map(([number]) => number)).not.toContain('CBA-6');
    }
    // Dar de baja el período entero tampoco alcanza lo que todavía no se entregó.
    const preview = await service.writeOffReceivables(
      {
        cycleId: ABIERTO,
        operatingSiteId: SITE,
        preview: true,
        reasonId: await reasonId(service, 'Período de prueba'),
      },
      context,
    );
    expect(preview.orders).toBe(0);

    await entrega(-1);
    expect(await upcoming()).toEqual([]);
    expect((await owed(service)).map(([number]) => number)).toContain('CBA-6');
  });

  it('un pago dividido debe sólo lo que falta', async () => {
    const { client, service } = await setup();
    await client.exec(`
      insert into order_payment_parts (order_id, position, method, amount_minor, paid_at) values
        ('${order(3)}', 0, 'Efectivo', 12000, now()),
        ('${order(3)}', 1, 'Transferencia', 18000, null);
    `);
    const { items } = await service.listReceivables({ operatingSiteId: SITE });
    const beto = items.find((item) => item.customer.displayName === 'Beto Gómez');
    expect(beto?.orders[0]).toMatchObject({ orderTotalMinor: 30000, totalMinor: 18000 });
    expect(beto?.totalMinor).toBe(18000);
  });

  it('dar de baja un período: primero cuenta, después saca la deuda sin tocar el pedido', async () => {
    const { client, service } = await setup();
    const reason = await reasonId(service, 'Período de prueba');

    const preview = await service.writeOffReceivables(
      { cycleId: PRUEBA, operatingSiteId: SITE, preview: true, reasonId: reason },
      context,
    );
    expect(preview).toEqual({ customers: 1, orders: 1, preview: true, totalMinor: 10000 });
    expect((await owed(service)).map(([number]) => number)).toContain('CBA-1');

    await service.writeOffReceivables(
      { cycleId: PRUEBA, note: 'Pruebas', operatingSiteId: SITE, reasonId: reason },
      context,
    );
    expect((await owed(service)).map(([number]) => number)).toEqual(['CBA-2', 'CBA-3']);
    const untouched = await client.query<{ paid_at: string | null; total_minor: number }>(
      `select paid_at, total_minor from orders where id = '${order(1)}'`,
    );
    expect(untouched.rows[0]).toEqual({ paid_at: null, total_minor: 10000 });

    const { items } = await service.listReceivableWriteoffs({ operatingSiteId: SITE });
    expect(items).toEqual([
      expect.objectContaining({
        cycleAlias: 'Octubre de prueba',
        note: 'Pruebas',
        publicNumber: 'CBA-1',
        reason: 'Período de prueba',
        totalMinor: 10000,
      }),
    ]);
    const audit = await client.query<{ action: string }>(
      `select action from audit_events where entity_id = '${order(1)}'`,
    );
    expect(audit.rows.map((row) => row.action)).toContain('receivable.written_off');

    // Y vuelve.
    await service.restoreReceivable(order(1), context);
    expect((await owed(service)).map(([number]) => number)).toContain('CBA-1');
  });

  it('"hasta un período" alcanza ése y los anteriores, nunca el abierto', async () => {
    const { service } = await setup();
    const reason = await reasonId(service, 'Incobrable');
    const result = await service.writeOffReceivables(
      { operatingSiteId: SITE, reasonId: reason, upToCycleId: ABIERTO },
      context,
    );
    expect(result).toMatchObject({ customers: 2, orders: 3, totalMinor: 60000 });
    expect(await owed(service)).toEqual([]);
  });

  it('no acepta un motivo desactivado', async () => {
    const { service } = await setup();
    const reason = await reasonId(service, 'Error de carga');
    await service.saveReceivableWriteoffReason(
      reason,
      { active: false, label: 'Error de carga' },
      context,
    );
    await expect(
      service.writeOffReceivables({ orderIds: [order(2)], reasonId: reason }, context),
    ).rejects.toThrow(/motivo/);
  });
});
