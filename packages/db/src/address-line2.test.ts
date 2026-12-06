import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, describe, expect, it } from 'vitest';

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

const ZONE = 'b0000000-0000-4000-8000-000000000009';
const ADDRESS = 'b1000000-0000-4000-8000-000000000001';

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

describe('el domicilio en dos líneas', () => {
  it('guarda la línea 2 escrita en el pedido y la deja editar o borrar', async () => {
    const { service } = await base();
    const order = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressLine2: '3° B, timbre 2, barrio Centro' },
      contexto,
    )) as { deliveryAddressLine2: string | null; id: string };
    expect(order.deliveryAddressLine2).toBe('3° B, timbre 2, barrio Centro');

    const edited = (await service.updateOrder(
      order.id,
      { deliveryAddressLine2: 'PB, portería' },
      false,
      contexto,
    )) as { deliveryAddressLine2: string | null };
    expect(edited.deliveryAddressLine2).toBe('PB, portería');

    const cleared = (await service.updateOrder(
      order.id,
      { deliveryAddressLine2: null },
      false,
      contexto,
    )) as { deliveryAddressLine2: string | null };
    expect(cleared.deliveryAddressLine2).toBeNull();
  });

  it('al elegir un domicilio, la línea 2 sale del domicilio si no se escribió otra', async () => {
    const { client, service } = await base();
    await client.exec(`
      insert into geographic_zones (id, operating_site_id, slug, display_name)
      values ('${ZONE}', '${SITE}', 'centro', 'Centro');
      insert into customer_addresses (id, customer_id, label, written_address, unit, geographic_zone_id)
      values ('${ADDRESS}', '${CUSTOMER}', 'Casa', 'Mitre 100, Neuquén', '4° A', '${ZONE}');
    `);

    const heredada = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS },
      contexto,
    )) as { deliveryAddress: string; deliveryAddressLine2: string | null };
    expect(heredada).toMatchObject({
      deliveryAddress: 'Mitre 100, Neuquén',
      deliveryAddressLine2: '4° A',
    });

    const escrita = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS, deliveryAddressLine2: 'Timbre 3' },
      contexto,
    )) as { deliveryAddressLine2: string | null };
    expect(escrita.deliveryAddressLine2).toBe('Timbre 3');
  });

  it('al buscar en el mapa se manda sólo la línea 1', async () => {
    const consultas: string[] = [];
    const { client } = await base();
    await client.exec(`
      insert into geographic_zones (id, operating_site_id, slug, display_name)
      values ('${ZONE}', '${SITE}', 'centro', 'Centro');
      insert into customer_addresses (id, customer_id, label, written_address, unit, geographic_zone_id)
      values ('${ADDRESS}', '${CUSTOMER}', 'Casa', 'Mitre 100, Neuquén', '4° A, barrio Centro', '${ZONE}');
    `);
    const db = drizzle(client, { schema }) as unknown as Database;
    const service = new PostgresOperationsService(db, {
      geocode: (query: Record<string, unknown>) => {
        consultas.push(JSON.stringify(query));
        return Promise.resolve([]);
      },
      key: 'x',
    } as never);

    await service.requestAddressGeocoding(CUSTOMER, ADDRESS, { idempotencyKey: 'k' }, contexto);

    expect(consultas.length).toBeGreaterThan(0);
    for (const consulta of consultas) {
      expect(consulta).toContain('Mitre 100');
      expect(consulta).not.toContain('4° A');
      expect(consulta).not.toContain('barrio');
    }
  });
});

describe('la dirección del pedido queda en la ficha del cliente', () => {
  const ZONA = `insert into geographic_zones (id, operating_site_id, slug, display_name)
    values ('${ZONE}', '${SITE}', 'centro', 'Centro');`;

  async function domicilios(client: PGlite) {
    const { rows } = await client.query<{ primary: boolean; unit: string | null; written: string }>(
      `select "primary", unit, written_address as written from customer_addresses
       where customer_id = '${CUSTOMER}' order by created_at`,
    );
    return rows;
  }

  it('crea el domicilio con la única zona de la ciudad y ata el pedido a él', async () => {
    const { client, service } = await base();
    await client.exec(ZONA);

    const order = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddress: 'Mitre 100', deliveryAddressLine2: '4° A' },
      contexto,
    )) as { deliveryAddressId: string | null };

    expect(await domicilios(client)).toEqual([
      { primary: true, unit: '4° A', written: 'Mitre 100' },
    ]);
    expect(order.deliveryAddressId).not.toBeNull();
  });

  it('si el cliente ya tiene esa dirección la reusa, y una distinta es un domicilio más', async () => {
    const { client, service } = await base();
    await client.exec(ZONA);

    await service.createOrder({ ...pedido('2026-10-18'), deliveryAddress: 'Mitre 100' }, contexto);
    await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddress: ' mitre  100 ' },
      contexto,
    );
    const otra = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddress: 'Roca 50' },
      contexto,
    )) as { deliveryAddress: string };

    expect(await domicilios(client)).toEqual([
      { primary: true, unit: null, written: 'Mitre 100' },
      { primary: false, unit: null, written: 'Roca 50' },
    ]);
    // El pedido va a la dirección que se escribió, no a la principal.
    expect(otra.deliveryAddress).toBe('Roca 50');
  });

  it('sin zonas en la ciudad, el pedido se guarda igual y sin domicilio', async () => {
    const { client, service } = await base();

    await service.createOrder({ ...pedido('2026-10-18'), deliveryAddress: 'Mitre 100' }, contexto);

    expect(await domicilios(client)).toEqual([]);
  });

  it('no acepta una zona de otra ciudad', async () => {
    const { client, service } = await base();
    await client.exec(`
      insert into operating_sites (id, slug, display_name, order_prefix)
      values ('a0000000-0000-4000-8000-000000000010', 'otra', 'Otra', 'OTR');
      insert into geographic_zones (id, operating_site_id, slug, display_name)
      values ('${ZONE}', 'a0000000-0000-4000-8000-000000000010', 'lejos', 'Lejos');
    `);

    await expect(
      service.createOrder(
        { ...pedido('2026-10-18'), deliveryAddress: 'Mitre 100', geographicZoneId: ZONE },
        contexto,
      ),
    ).rejects.toThrow(/no es de la ciudad del pedido/);
  });
});

describe('script addresses-from-orders.sql (pedidos viejos)', () => {
  it('crea el domicilio en la ficha, lo hace principal y ata los pedidos', async () => {
    const { client } = await base();
    await client.exec(`
      insert into geographic_zones (id, operating_site_id, slug, display_name)
      values ('${ZONE}', '${SITE}', 'centro', 'Centro');
      insert into orders (id, public_number, customer_id, sales_cycle_id, weekly_menu_id,
        operating_site_id, status, source, delivery_date, delivery_address_snapshot,
        delivery_address_line2, payment_expectation, total_minor, currency)
      values
        ('0a000000-0000-4000-8000-000000000001', 'CABA-1', '${CUSTOMER}', '${CYCLE}', '${MENU}',
         '${SITE}', 'CONFIRMED', 'manual', '2026-10-18', 'Mitre 100', '4° A', 'Efectivo', 0, 'ARS'),
        ('0a000000-0000-4000-8000-000000000002', 'CABA-2', '${CUSTOMER}', '${CYCLE}', '${MENU}',
         '${SITE}', 'DRAFT', 'manual', '2026-10-18', ' mitre 100 ', null, 'Efectivo', 0, 'ARS');
    `);

    const script = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'addresses-from-orders.sql'),
      'utf8',
    );
    await client.exec(script);

    const addresses = await client.query<{
      primary: boolean;
      unit: string | null;
      written: string;
    }>(
      `select "primary", unit, written_address as written from customer_addresses
       where customer_id = '${CUSTOMER}'`,
    );
    expect(addresses.rows).toEqual([{ primary: true, unit: '4° A', written: 'Mitre 100' }]);
    const linked = await client.query<{ n: number }>(
      `select count(*)::int as n from orders where delivery_address_id is not null`,
    );
    expect(linked.rows[0]?.n).toBe(2);
  });
});

describe('cancelar y borrar pedidos', () => {
  it('cancela con el motivo elegido de la lista, sin texto aparte', async () => {
    const { client, service } = await base();
    await client.exec(`insert into cancellation_reasons (id, code, display_name)
      values ('0c000000-0000-4000-8000-000000000001', 'sin_stock', 'Sin stock');`);
    const order = (await service.createOrder(pedido('2026-10-18'), contexto)) as { id: string };

    // El período del ejemplo ya cerró: se cancela con la autorización de período cerrado.
    await service.transitionOrder(order.id, 'CANCELLED', undefined, false, true, contexto, {
      reasonId: '0c000000-0000-4000-8000-000000000001',
    });

    const { rows } = await client.query<{ status: string }>(
      `select status from orders where id = '${order.id}'`,
    );
    expect(rows[0]?.status).toBe('CANCELLED');
  });

  it('sin ningún motivo, lo dice en castellano', async () => {
    const { service } = await base();
    const order = (await service.createOrder(pedido('2026-10-18'), contexto)) as { id: string };

    await expect(
      service.transitionOrder(order.id, 'CANCELLED', undefined, false, false, contexto, {}),
    ).rejects.toThrow(/hace falta un motivo/);
  });

  it('borra un pedido sin pedir motivo', async () => {
    const { client, service } = await base();
    const order = (await service.createOrder(pedido('2026-10-18'), contexto)) as { id: string };

    await service.deleteOrder(order.id, '', contexto);

    const { rows } = await client.query<{ n: number }>(`select count(*)::int as n from orders`);
    expect(rows[0]?.n).toBe(0);
  });
});

describe('por cobrar', () => {
  it('lista lo impago de períodos cerrados, por cliente, y lo saca al cobrarlo', async () => {
    const { client, service } = await base();
    const abierto = (await service.createOrder(pedido('2026-10-18'), contexto)) as { id: string };
    const otro = (await service.createOrder(pedido('2026-10-18'), contexto)) as { id: string };
    const cancelado = (await service.createOrder(pedido('2026-10-18'), contexto)) as { id: string };

    // Mientras el período está abierto, nada se debe todavía.
    expect((await service.listReceivables({})).items).toEqual([]);

    // Los borradores no son deuda (2026-12-05): los pedidos se confirmaron.
    await client.exec(`update sales_cycles set status = 'CLOSED';
      update orders set status = 'CONFIRMED';
      update orders set status = 'CANCELLED' where id = '${cancelado.id}';`);
    const deuda = await service.listReceivables({});
    expect(deuda.items).toHaveLength(1);
    expect(deuda.items[0]?.customer.displayName).toBe('Ana Prueba');
    expect(deuda.items[0]?.orders.map((order) => order.id).sort()).toEqual(
      [abierto.id, otro.id].sort(),
    );
    expect(deuda.items[0]?.totalMinor).toBe(14_000_000);

    // Lo mismo que el tilde de "Cobrado".
    await client.exec(`update orders set paid_at = now() where id = '${abierto.id}'`);
    const despues = await service.listReceivables({});
    expect(despues.items[0]?.orders.map((order) => order.id)).toEqual([otro.id]);
  });
});

describe('el cliente STOCK', () => {
  it('no genera deuda ni cuenta en las estadísticas', async () => {
    const { client, service } = await base();
    await client.exec(`insert into customers (id, display_name)
      values ('c0000000-0000-4000-8000-000000000099', 'STOCK');`);
    await service.createOrder(pedido('2026-10-18'), contexto);
    await service.createOrder(
      { ...pedido('2026-10-18'), customerId: 'c0000000-0000-4000-8000-000000000099' },
      contexto,
    );
    await client.exec(
      `update sales_cycles set status = 'CLOSED'; update orders set status = 'CONFIRMED';`,
    );

    const deuda = await service.listReceivables({});
    expect(deuda.items.map((item) => item.customer.displayName)).toEqual(['Ana Prueba']);

    // Dos pedidos cargados, uno de STOCK: las estadísticas cuentan uno solo.
    const stats = await service.getStatsOverview({});
    expect(stats.byDay.reduce((sum, day) => sum + day.orderCount, 0)).toBe(1);
  });
});

describe('NUEVO', () => {
  it('es nuevo en su primera compra, deja de serlo después y se puede forzar a mano', async () => {
    const { service } = await base();
    const first = (await service.createOrder(pedido('2026-10-18'), contexto)) as {
      customer: { isNew: boolean };
    };
    expect(first.customer.isNew).toBe(true);
    expect((await service.getCustomer(CUSTOMER, false)).isNew).toBe(true);

    await service.createOrder(pedido('2026-10-18'), contexto);
    expect((await service.getCustomer(CUSTOMER, false)).isNew).toBe(false);

    await service.updateCustomer(CUSTOMER, { isNewOverride: true }, true, contexto);
    const forced = await service.getCustomer(CUSTOMER, true);
    expect(forced).toMatchObject({ isNew: true, isNewOverride: true });

    await service.updateCustomer(CUSTOMER, { isNewOverride: null }, true, contexto);
    expect((await service.getCustomer(CUSTOMER, false)).isNew).toBe(false);
  });

  it('se crea como "no nuevo" si ya era cliente antes del sistema', async () => {
    const { service } = await base();
    const created = (await service.createCustomer(
      { displayName: 'Bruno Cartera', isNewOverride: false, operatingSiteId: SITE },
      contexto,
    )) as { id: string };
    expect(await service.getCustomer(created.id, false)).toMatchObject({
      isNew: false,
      isNewOverride: false,
    });
    // Sin decir nada, se calcula: sin pedidos, es nuevo.
    const otro = (await service.createCustomer(
      { displayName: 'Carla Nueva', operatingSiteId: SITE },
      contexto,
    )) as {
      id: string;
    };
    expect((await service.getCustomer(otro.id, false)).isNew).toBe(true);
  });
});

describe('separar el detalle de los domicilios viejos', () => {
  it('propone la separación y, al aplicarla, la guarda en el domicilio y en sus pedidos abiertos', async () => {
    const { client, service } = await base();
    await client.exec(`
      insert into geographic_zones (id, operating_site_id, slug, display_name)
      values ('${ZONE}', '${SITE}', 'centro', 'Centro');
      insert into customer_addresses (id, customer_id, label, written_address, geographic_zone_id)
      values ('${ADDRESS}', '${CUSTOMER}', 'Casa', 'Santa Rosa 31 Piso 12 Dpto C', '${ZONE}');
    `);
    const order = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS },
      contexto,
    )) as { id: string };

    expect(await service.listAddressDetailProposals(SITE)).toEqual([
      expect.objectContaining({
        addressId: ADDRESS,
        line1: 'Santa Rosa 31',
        line2: 'Piso 12 Dpto C',
      }),
    ]);

    expect(await service.applyAddressDetailSplit([ADDRESS], contexto)).toEqual({
      addresses: 1,
      orders: 1,
    });
    const after = (await service.getOrder(order.id)) as {
      deliveryAddress: string;
      deliveryAddressLine2: string | null;
    };
    expect(after).toMatchObject({
      deliveryAddress: 'Santa Rosa 31',
      deliveryAddressLine2: 'Piso 12 Dpto C',
    });
    // Ya separado, no se vuelve a proponer.
    expect(await service.listAddressDetailProposals(SITE)).toEqual([]);
  });
});

describe('la zona en las planillas', () => {
  it('sale la "Zona" escrita en el pedido, no la vacía del domicilio', async () => {
    const { client, service } = await base();
    await service.createOrder({ ...pedido('2026-10-18'), deliveryDayText: 'Palermo' }, contexto);
    await service.createOrder(pedido('2026-10-18'), contexto);
    await client.exec(`update orders set status = 'CONFIRMED'`);

    const exported = await service.exportOrders({ cycleId: CYCLE }, contexto, 'xlsx');
    expect(exported.rows.map((row) => row.deliveryZone).sort()).toEqual(['Palermo', null]);

    const report = await service.periodOrdersReport({ cycleId: CYCLE });
    expect(report.orders.map((order) => order.zone).sort()).toEqual(['Palermo', null]);
  });
});

describe('la zona geográfica del domicilio (2026-11-18)', () => {
  /*
   * En Valle la zona de cada domicilio es su zona geográfica (Neuquén Centro, Plottier…), asignada
   * al importar la base; el texto viejo `operational_zone` está vacío. La columna Zona de Pedidos
   * leía sólo ese texto y salía en "—".
   */
  it('el pedido sin "Zona" escrita muestra la zona geográfica del domicilio, y se filtra por ella', async () => {
    const { client, service } = await base();
    await client.exec(`
      insert into geographic_zones (id, operating_site_id, slug, display_name)
      values ('${ZONE}', '${SITE}', 'plottier', 'Plottier');
      insert into customer_addresses (id, customer_id, label, written_address, geographic_zone_id)
      values ('${ADDRESS}', '${CUSTOMER}', 'Casa', 'Mitre 100', '${ZONE}');
    `);
    await service.createOrder({ ...pedido('2026-10-18'), deliveryAddressId: ADDRESS }, contexto);
    await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS, deliveryDayText: 'Izq' },
      contexto,
    );
    await client.exec(`update orders set status = 'CONFIRMED'`);

    const listed = await service.listOrders({ limit: 10 });
    expect(
      (listed.items as { deliveryDayText: string | null; deliveryZone: string | null }[])
        .map((order) => order.deliveryDayText?.trim() || order.deliveryZone)
        .sort(),
    ).toEqual(['Izq', 'Plottier']);

    const report = await service.periodOrdersReport({ cycleId: CYCLE, zone: 'Plottier' });
    expect(report.orders.map((order) => order.zone).sort()).toEqual(['Izq', 'Plottier']);
  });

  // Nombre corto (2026-12-05): "SUR" en vez de "Neuquén Sur", también en pedidos ya cargados.
  it('con nombre corto, la Zona se lee corta aunque el pedido tenga copiado el nombre completo', async () => {
    const { client, service } = await base();
    await client.exec(`
      insert into geographic_zones (id, operating_site_id, slug, display_name, short_name)
      values ('${ZONE}', '${SITE}', 'neuquen-sur', 'Neuquén Sur', 'SUR');
      insert into customer_addresses (id, customer_id, label, written_address, geographic_zone_id)
      values ('${ADDRESS}', '${CUSTOMER}', 'Casa', 'Mitre 100', '${ZONE}');
    `);
    await service.createOrder({ ...pedido('2026-10-18'), deliveryAddressId: ADDRESS }, contexto);
    const copiado = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS },
      contexto,
    )) as { id: string };
    await client.exec(`update orders set delivery_day_text = 'Neuquén Sur' where id = '${copiado.id}';
      update orders set status = 'CONFIRMED'`);

    const listed = await service.listOrders({ limit: 10 });
    expect(
      (listed.items as { deliveryDayText: string | null; deliveryZone: string | null }[])
        .map((order) => order.deliveryDayText?.trim() || order.deliveryZone)
        .sort(),
    ).toEqual(['SUR', 'SUR']);
  });
});

describe('la Zona del pedido sale del domicilio (2026-11-18)', () => {
  const OTRA_ZONA = 'b0000000-0000-4000-8000-000000000010';
  const OTRO_DOMICILIO = 'b1000000-0000-4000-8000-000000000002';
  const zonas = (prendida: boolean) => `
    insert into geographic_zones (id, operating_site_id, slug, display_name) values
      ('${ZONE}', '${SITE}', 'plottier', 'Plottier'),
      ('${OTRA_ZONA}', '${SITE}', 'neuquen-oeste', 'Neuquén Oeste');
    insert into customer_addresses (id, customer_id, label, written_address, geographic_zone_id) values
      ('${ADDRESS}', '${CUSTOMER}', 'Casa', 'Mitre 100', '${ZONE}'),
      ('${OTRO_DOMICILIO}', '${CUSTOMER}', 'Trabajo', 'Roca 50', '${OTRA_ZONA}');
    insert into site_delivery_settings (operating_site_id, order_zone_from_address)
    values ('${SITE}', ${String(prendida)});
  `;
  type Creado = { deliveryDayText: string | null; id: string };

  it('prendido: sin Zona escrita va la del domicilio, y la escrita gana', async () => {
    const { client, service } = await base();
    await client.exec(zonas(true));

    const solo = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS },
      contexto,
    )) as Creado;
    expect(solo.deliveryDayText).toBe('Plottier');

    const escrita = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS, deliveryDayText: 'Izq' },
      contexto,
    )) as Creado;
    expect(escrita.deliveryDayText).toBe('Izq');
  });

  it('prendido: al cambiar de domicilio la Zona lo sigue, salvo que se haya escrito otra', async () => {
    const { client, service } = await base();
    await client.exec(zonas(true));
    const order = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS },
      contexto,
    )) as Creado;

    const movido = (await service.updateOrder(
      order.id,
      { deliveryAddressId: OTRO_DOMICILIO },
      true,
      contexto,
    )) as Creado;
    expect(movido.deliveryDayText).toBe('Neuquén Oeste');

    await service.updateOrder(order.id, { deliveryDayText: 'Izq' }, true, contexto);
    const aMano = (await service.updateOrder(
      order.id,
      { deliveryAddressId: ADDRESS },
      true,
      contexto,
    )) as Creado;
    expect(aMano.deliveryDayText).toBe('Izq');
  });

  it('apagado: la Zona queda como se escribió', async () => {
    const { client, service } = await base();
    await client.exec(zonas(false));

    const order = (await service.createOrder(
      { ...pedido('2026-10-18'), deliveryAddressId: ADDRESS },
      contexto,
    )) as Creado;
    expect(order.deliveryDayText).toBeNull();
    expect(await service.getDeliverySettings(SITE)).toMatchObject({ orderZoneFromAddress: false });
  });
});
